"use client";

import { Suspense, useState } from "react";
import { useRouter } from "next/navigation";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { api, setToken } from "@/lib/api";
import { errorMessage } from "@/lib/errors";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.login(email, password);
      setToken(res.accessToken);
      router.push("/");
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* ── Header ── */}
      <header
        className="w-full border-b"
        style={{ borderColor: "var(--border, #e5e7eb)", background: "#ffffff" }}
      >
        <div className="max-w-6xl mx-auto flex items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-2">
            <div
              className="w-8 h-8 rounded-md flex items-center justify-center text-white font-bold"
              style={{ background: "var(--petrol)" }}
            >
              L
            </div>
            <span className="font-semibold text-lg tracking-tight">
              LitReview
            </span>
          </Link>
          <Link
            href="/"
            className="text-sm hover:opacity-80"
            style={{ color: "#4b5563" }}
          >
            Home
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <Link
              href="/register"
              className="px-3 py-1.5 rounded-md border"
              style={{ borderColor: "var(--petrol)", color: "var(--petrol)" }}
            >
              Register
            </Link>
          </div>
        </div>
      </header>

      {/* ── Main Content ── */}
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="card w-full max-w-sm p-8">
          <p className="eyebrow mb-1">Literature Review Generator</p>
          <h1 className="text-2xl mb-6">Sign in</h1>
          {searchParams.get("verified") === "1" && (
            <p
              className="text-sm p-3 rounded mb-4"
              role="status"
              style={{ background: "#ecfdf5", color: "#065f46" }}
            >
              Email verified. Sign in to continue.
            </p>
          )}
          {searchParams.get("verified") === "0" && (
            <p
              className="text-sm p-3 rounded mb-4"
              role="alert"
              style={{ background: "#fef2f2", color: "var(--danger)" }}
            >
              That verification link is invalid or expired. Request a new code
              from the registration screen.
            </p>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <input
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            {/* ── Forgot Password ── */}
            <div className="flex justify-end -mt-1">
              <Link
                href="/forgot-password"
                className="text-xs hover:underline"
                style={{ color: "var(--petrol)" }}
              >
                Forgot password?
              </Link>
            </div>

            {error && (
              <p className="text-sm" style={{ color: "var(--danger)" }}>
                {error}
              </p>
            )}

            <button
              type="submit"
              className="btn-primary mt-2"
              disabled={loading}
            >
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <p className="text-sm mt-5" style={{ color: "#6b7280" }}>
            No account yet?{" "}
            <Link href="/register" style={{ color: "var(--petrol)" }}>
              Register
            </Link>
          </p>
        </div>
      </main>

      {/* ── Footer ── */}
      <footer
        className="w-full border-t"
        style={{ borderColor: "var(--border, #e5e7eb)", background: "#fafafa" }}
      >
        <div
          className="max-w-6xl mx-auto px-6 py-6 flex flex-col md:flex-row items-center justify-between gap-4 text-sm"
          style={{ color: "#6b7280" }}
        >
          <div className="flex flex-col md:flex-row items-center gap-2 md:gap-4">
            <span>
              © {new Date().getFullYear()} LitReview. All rights reserved.
            </span>
            <span className="hidden md:inline">·</span>
            <span>
              AI Tools by{" "}
              <span
                className="font-semibold"
                style={{ color: "var(--petrol)" }}
              >
                Aatma Prakash Adhikari
              </span>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          Loading…
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
