import { Injectable, UnauthorizedException, BadRequestException, ConflictException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { RegisterDto } from './dto/register.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { LoginDto } from './dto/login.dto';

function generateCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private mail: MailService,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) throw new ConflictException('Email already registered');

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const code = generateCode();

    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        passwordHash,
        name: dto.name,
        verificationCode: code,
        verificationExpiry: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    await this.mail.sendVerificationCode(dto.email, code);
    return { message: 'Verification code sent to email', userId: user.id };
  }

  async verifyEmail(dto: VerifyEmailDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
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
      where: { email: dto.email },
      data: { isVerified: true, verificationCode: null, verificationExpiry: null },
    });

    return { message: 'Email verified successfully' };
  }

  async verifyEmailByLink(email: string, code: string) {
    return this.verifyEmail({ email, code });
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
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
      const lockedUntil = attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null;
      await this.prisma.user.update({
        where: { email: dto.email },
        data: { failedLoginAttempts: attempts, lockedUntil },
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.prisma.user.update({
      where: { email: dto.email },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });

    const token = this.jwt.sign({ sub: user.id, email: user.email });
    return { accessToken: token, user: { id: user.id, email: user.email, name: user.name } };
  }

  async forgotPassword(email: string) {
    console.log(`\n[FORGOT] ━━━ Request: "${email}" ━━━`);
  
    const user = await this.prisma.user.findUnique({ where: { email } });
  
    if (!user) {
      console.log(`[FORGOT] ❌ NO USER FOUND for "${email}"`);
      console.log(`[FORGOT] Hint: check case sensitivity (lowercase?)`);
      return { message: 'If the email exists, a reset code was sent' };
    }
  
    console.log(`[FORGOT] ✅ User found: ${user.email}`);
  
    const code = generateCode();
    await this.prisma.user.update({
      where: { email },
      data: { resetCode: code, resetCodeExpiry: new Date(Date.now() + 10 * 60 * 1000) },
    });
  
    console.log(`[FORGOT] 📧 Calling mail.sendResetCode()...`);
    await this.mail.sendResetCode(email, code);
    console.log(`[FORGOT] ✅ Completed\n`);
  
    return { message: 'If the email exists, a reset code was sent' };
  }

  async resetPassword(email: string, code: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.resetCode !== code || !user.resetCodeExpiry || user.resetCodeExpiry < new Date()) {
      throw new BadRequestException('Invalid or expired reset code');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({
      where: { email },
      data: { passwordHash, resetCode: null, resetCodeExpiry: null },
    });
    return { message: 'Password reset successfully' };
  }
}
