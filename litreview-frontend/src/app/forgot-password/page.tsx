'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api.forgotPassword(email);
      // Redirect to reset page, prefill email
      router.push(`/reset-password?email=${encodeURIComponent(email)}`);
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
          <h1 className="text-2xl mb-2">Forgot password?</h1>
          <p className="text-sm mb-6" style={{ color: '#6b7280' }}>
            Enter your email and we&apos;ll send you a 6-digit reset code.
          </p>

          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <input
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
            />

            {error && (
              <p className="text-sm" style={{ color: 'var(--danger)' }}>
                {error}
              </p>
            )}

            <button type="submit" className="btn-primary mt-2" disabled={loading}>
              {loading ? 'Sending…' : 'Send reset code'}
            </button>
          </form>

          <p className="text-sm mt-5" style={{ color: '#6b7280' }}>
            Remembered it?{' '}
            <Link href="/login" style={{ color: 'var(--petrol)' }}>
              Back to sign in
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