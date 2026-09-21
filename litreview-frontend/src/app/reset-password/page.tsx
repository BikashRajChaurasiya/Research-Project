'use client';

import { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';

function ResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState(params.get('email') || '');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirm) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await api.resetPassword(email, code, newPassword);
      setSuccess(true);
      setTimeout(() => router.push('/login'), 1800);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header
        className="w-full border-b"
        style={{ borderColor: 'var(--border, #e5e7eb)', background: '#ffffff' }}
      >
        <div className="max-w-6xl mx-auto flex items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-2">
            <div
              className="w-8 h-8 rounded-md flex items-center justify-center text-white font-bold"
              style={{ background: 'var(--petrol)' }}
            >
              L
            </div>
            <span className="font-semibold text-lg tracking-tight">LitReview</span>
          </Link>
          <nav className="hidden md:flex items-center gap-6 text-sm" style={{ color: '#4b5563' }}>
            <Link href="/" className="hover:opacity-80">Home</Link>
            <Link href="/about" className="hover:opacity-80">About</Link>
            <Link href="/docs" className="hover:opacity-80">Docs</Link>
            <Link href="/contact" className="hover:opacity-80">Contact</Link>
          </nav>
          <div className="flex items-center gap-3 text-sm">
            <Link
              href="/register"
              className="px-3 py-1.5 rounded-md border"
              style={{ borderColor: 'var(--petrol)', color: 'var(--petrol)' }}
            >
              Register
            </Link>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="card w-full max-w-sm p-8">
          <p className="eyebrow mb-1">Account Recovery</p>
          <h1 className="text-2xl mb-2">Reset password</h1>
          <p className="text-sm mb-6" style={{ color: '#6b7280' }}>
            Enter the 6-digit code sent to your email, then choose a new password.
          </p>

          {success ? (
            <div
              className="p-4 rounded-md text-sm"
              style={{ background: '#ecfdf5', color: '#065f46' }}
            >
              ✅ Password reset successfully. Redirecting to sign in…
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <input
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <input
                type="text"
                inputMode="numeric"
                placeholder="6-digit code"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                required
                maxLength={6}
              />
              <input
                type="password"
                placeholder="New password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
              <input
                type="password"
                placeholder="Confirm new password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
              />

              {error && (
                <p className="text-sm" style={{ color: 'var(--danger)' }}>
                  {error}
                </p>
              )}

              <button type="submit" className="btn-primary mt-2" disabled={loading}>
                {loading ? 'Resetting…' : 'Reset password'}
              </button>
            </form>
          )}

          <p className="text-sm mt-5" style={{ color: '#6b7280' }}>
            Didn&apos;t get the code?{' '}
            <Link href="/forgot-password" style={{ color: 'var(--petrol)' }}>
              Resend
            </Link>
          </p>
        </div>
      </main>

      {/* Footer */}
      <footer
        className="w-full border-t"
        style={{ borderColor: 'var(--border, #e5e7eb)', background: '#fafafa' }}
      >
        <div
          className="max-w-6xl mx-auto px-6 py-6 flex flex-col md:flex-row items-center justify-between gap-4 text-sm"
          style={{ color: '#6b7280' }}
        >
          <div className="flex flex-col md:flex-row items-center gap-2 md:gap-4">
            <span>© {new Date().getFullYear()} LitReview. All rights reserved.</span>
            <span className="hidden md:inline">·</span>
            <span>
              AI Tools by{' '}
              <span className="font-semibold" style={{ color: 'var(--petrol)' }}>
                Aatma Prakash Adhikari
              </span>
            </span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/privacy" className="hover:opacity-80">Privacy</Link>
            <Link href="/terms" className="hover:opacity-80">Terms</Link>
            <Link href="/contact" className="hover:opacity-80">Contact</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading…</div>}>
      <ResetPasswordForm />
    </Suspense>
  );
}