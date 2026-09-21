'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { clearToken } from '@/lib/api';

interface Props {
  isAuthenticated?: boolean;
}

export default function SiteHeader({ isAuthenticated = false }: Props) {
  const router = useRouter();

  function handleLogout() {
    clearToken();
    router.push('/login');
  }

  return (
    <header
      className="w-full border-b sticky top-0 z-40 backdrop-blur"
      style={{
        borderColor: 'var(--border, #e5e7eb)',
        background: 'rgba(255,255,255,0.85)',
      }}
    >
      <div className="max-w-6xl mx-auto flex items-center justify-between px-6 py-4">
        <Link href={isAuthenticated ? '/' : '/'} className="flex items-center gap-2">
          <div
            className="w-8 h-8 rounded-md flex items-center justify-center text-white font-bold"
            style={{ background: 'var(--petrol)' }}
          >
            L
          </div>
          <span className="font-semibold text-lg tracking-tight">LitReview</span>
        </Link>

        <nav
          className="hidden md:flex items-center gap-6 text-sm"
          style={{ color: '#4b5563' }}
        >
          <Link href="/" className="hover:opacity-80">Home</Link>
          <Link href="/about" className="hover:opacity-80">About</Link>
          <Link href="/docs" className="hover:opacity-80">Docs</Link>
          <Link href="/contact" className="hover:opacity-80">Contact</Link>
        </nav>

        <div className="flex items-center gap-3 text-sm">
          {isAuthenticated ? (
            <button
              onClick={handleLogout}
              className="px-3 py-1.5 rounded-md border transition-colors"
              style={{ borderColor: 'var(--petrol)', color: 'var(--petrol)' }}
            >
              Sign out
            </button>
          ) : (
            <>
              <Link
                href="/login"
                className="hidden sm:inline hover:opacity-80"
                style={{ color: '#4b5563' }}
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="px-3 py-1.5 rounded-md border"
                style={{ borderColor: 'var(--petrol)', color: 'var(--petrol)' }}
              >
                Register
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}