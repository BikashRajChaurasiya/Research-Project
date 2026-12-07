import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { JwtService } from '@nestjs/jwt';
import { randomInt } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { RegisterDto } from './dto/register.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { LoginDto } from './dto/login.dto';

function generateCode(): string {
  return randomInt(100000, 1_000_000).toString();
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private mail: MailService,
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('Email already registered');

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const code = generateCode();

    let user: { id: string };
    try {
      user = await this.prisma.user.create({
        data: {
          email,
          passwordHash,
          name: dto.name?.trim() || null,
          verificationCode: code,
          verificationExpiry: new Date(Date.now() + 10 * 60 * 1000),
        },
      });
    } catch (error) {
      // The initial lookup improves the common path; the unique index handles
      // two concurrent registration requests safely.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Email already registered');
      }
      this.logger.error('Could not create account', error);
      throw error;
    }

    try {
      await this.mail.sendVerificationCode(email, code);
    } catch (error) {
      // Keep the unverified account so delivery can be retried via
      // /auth/resend-verification. Never delete data because email is down.
      this.logger.error(
        `Verification email delivery failed for ${email}`,
        error,
      );
      throw error;
    }
    return { message: 'Verification code sent to email', userId: user.id };
  }

  async resendVerification(emailInput: string) {
    const email = emailInput.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.isVerified)
      return {
        message: 'If the account needs verification, a new code was sent.',
      };
    const sentAt = user.verificationExpiry
      ? user.verificationExpiry.getTime() - 10 * 60 * 1000
      : 0;
    if (Date.now() - sentAt < 60 * 1000) {
      return {
        message: 'If the account needs verification, a new code was sent.',
      };
    }
    const code = generateCode();
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        verificationCode: code,
        verificationExpiry: new Date(Date.now() + 10 * 60 * 1000),
      },
    });
    await this.mail.sendVerificationCode(email, code);
    return {
      message: 'If the account needs verification, a new code was sent.',
    };
  }

  async verifyEmail(dto: VerifyEmailDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new BadRequestException('User not found');
    if (user.isVerified) return { message: 'Already verified' };

    if (
      user.verificationCode !== dto.code ||
      !user.verificationExpiry ||
      user.verificationExpiry < new Date()
    ) {
      throw new BadRequestException('Invalid or expired code');
    }

    await this.prisma.user.update({
      where: { email },
      data: {
        isVerified: true,
        verificationCode: null,
        verificationExpiry: null,
      },
    });

    return { message: 'Email verified successfully' };
  }

  async verifyEmailByLink(email: string, code: string) {
    return this.verifyEmail({ email, code });
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new UnauthorizedException('Invalid credentials');

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new UnauthorizedException('Account locked. Try again later.');
    }

    if (!user.isVerified) {
      throw new UnauthorizedException('Please verify your email first');
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      const attempts = user.failedLoginAttempts + 1;
      const lockedUntil =
        attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null;
      await this.prisma.user.update({
        where: { email },
        data: { failedLoginAttempts: attempts, lockedUntil },
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.prisma.user.update({
      where: { email },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });

    const token = this.jwt.sign({ sub: user.id, email: user.email });
    return {
      accessToken: token,
      user: { id: user.id, email: user.email, name: user.name },
    };
  }

  async forgotPassword(email: string) {
    email = email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) return { message: 'If the email exists, a reset code was sent' };
    const resetSentAt = user.resetCodeExpiry
      ? user.resetCodeExpiry.getTime() - 10 * 60 * 1000
      : 0;
    if (Date.now() - resetSentAt < 60 * 1000)
      return { message: 'If the email exists, a reset code was sent' };

    const code = generateCode();
    await this.prisma.user.update({
      where: { email },
      data: {
        resetCode: code,
        resetCodeExpiry: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    await this.mail.sendResetCode(email, code);

    return { message: 'If the email exists, a reset code was sent' };
  }

  async resetPassword(email: string, code: string, newPassword: string) {
    email = email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (
      !user ||
      user.resetCode !== code ||
      !user.resetCodeExpiry ||
      user.resetCodeExpiry < new Date()
    ) {
      throw new BadRequestException('Invalid or expired reset code');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({
      where: { email },
      data: {
        passwordHash,
        resetCode: null,
        resetCodeExpiry: null,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
    return { message: 'Password reset successfully' };
  }
}
