import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Resend } from 'resend';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private resend = process.env.RESEND_API_KEY
    ? new Resend(process.env.RESEND_API_KEY)
    : null;

  private baseUrl = (
    process.env.PUBLIC_API_URL || `http://localhost:${process.env.PORT || 3005}`
  ).replace(/\/+$/, '');
  private from =
    process.env.RESEND_FROM_EMAIL || 'LitReview <onboarding@resend.dev>';

  private requireDeliveryConfiguration() {
    if (
      (!this.resend || !process.env.RESEND_FROM_EMAIL) &&
      process.env.NODE_ENV === 'production'
    ) {
      throw new ServiceUnavailableException(
        'Email delivery is not configured. Set RESEND_API_KEY and RESEND_FROM_EMAIL.',
      );
    }
  }

  async sendVerificationCode(email: string, code: string) {
    this.requireDeliveryConfiguration();
    const link = `${this.baseUrl}/auth/verify-email-link?email=${encodeURIComponent(email)}&code=${code}`;
    if (!this.resend) {
      this.logger.warn(
        `[LOCAL DEV ONLY] Verification email queued for ${email}: ${code} (${link})`,
      );
      return;
    }
    const { error } = await this.resend.emails.send({
      from: this.from,
      to: email,
      subject: 'Verify your account',
      html: `<p>Your verification code is: <b>${code}</b></p><p>Or click: <a href="${link}">${link}</a></p><p>Expires in 10 minutes.</p>`,
    });
    if (error)
      throw new ServiceUnavailableException(
        'Could not deliver verification email. Check the configured sender and mail provider.',
      );
  }

  async sendResetCode(email: string, code: string) {
    this.requireDeliveryConfiguration();
    if (!this.resend) {
      this.logger.warn(
        `[LOCAL DEV ONLY] Password reset email queued for ${email}: ${code}`,
      );
      return;
    }
    const { error } = await this.resend.emails.send({
      from: this.from,
      to: email,
      subject: 'Password reset code',
      html: `<p>Your reset code is: <b>${code}</b></p><p>Expires in 10 minutes.</p>`,
    });
    if (error)
      throw new ServiceUnavailableException(
        'Could not deliver password reset email. Check the configured sender and mail provider.',
      );
  }
}
