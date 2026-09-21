import { Injectable } from '@nestjs/common';
import { Resend } from 'resend';

@Injectable()
export class MailService {
  private resend = process.env.RESEND_API_KEY
    ? new Resend(process.env.RESEND_API_KEY)
    : null;

  private baseUrl = `http://localhost:${process.env.PORT || 3000}`;

  async sendVerificationCode(email: string, code: string) {
    const link = `${this.baseUrl}/auth/verify-email-link?email=${encodeURIComponent(email)}&code=${code}`;
    if (!this.resend) {
      console.log(`\n[DEV MODE] Verification code for ${email}: ${code}`);
      console.log(`[DEV MODE] Verify link: ${link}\n`);
      return;
    }
    await this.resend.emails.send({
      from: 'noreply@yourdomain.com',
      to: email,
      subject: 'Verify your account',
      html: `<p>Your verification code is: <b>${code}</b></p><p>Or click: <a href="${link}">${link}</a></p><p>Expires in 10 minutes.</p>`,
    });
  }

  async sendResetCode(email: string, code: string) {
    if (!this.resend) {
      console.log(`\n[DEV MODE] Reset code for ${email}: ${code}\n`);
      return;
    }
    await this.resend.emails.send({
      from: 'noreply@yourdomain.com',
      to: email,
      subject: 'Password reset code',
      html: `<p>Your reset code is: <b>${code}</b></p><p>Expires in 10 minutes.</p>`,
    });
  }
}
