"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, setToken } from "@/lib/api";
import { errorMessage } from "@/lib/errors";

export default function RegisterPage() {
  const router = useRouter();
  const [step, setStep] = useState<"register" | "verify">("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [resendMessage, setResendMessage] = useState<string | null>(null);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api.register(email, password, name);
      setNote(
        "Check your email for a 6-digit code (or the backend console, in dev mode).",
      );
      setStep("verify");
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api.verifyEmail(email, code);
      const loginRes = await api.login(email, password);
      setToken(loginRes.accessToken);
      router.push("/");
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleResendCode() {
    setError(null);
    setResendMessage(null);
    setLoading(true);
    try {
      const result = await api.resendVerification(email);
      setResendMessage(result.message);
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-4">
      <div className="card w-full max-w-sm p-8">
        <p className="eyebrow mb-1">Literature Review Generator</p>
        <h1 className="text-2xl mb-6">
          {step === "register" ? "Create account" : "Verify email"}
        </h1>

        {step === "register" ? (
          <form onSubmit={handleRegister} className="flex flex-col gap-3">
            <input
              type="text"
              placeholder="Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <input
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <input
              type="password"
              placeholder="Password (min 8 characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
            />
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
              {loading ? "Creating…" : "Create account"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerify} className="flex flex-col gap-3">
            {note && (
              <p className="text-sm" style={{ color: "#6b7280" }}>
                {note}
              </p>
            )}
            <p className="text-sm" style={{ color: "#6b7280" }}>
              Code sent to {email}
            </p>
            <input
              type="text"
              placeholder="6-digit code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              maxLength={6}
              minLength={6}
              inputMode="numeric"
              autoComplete="one-time-code"
              required
            />
            {error && (
              <p className="text-sm" style={{ color: "var(--danger)" }}>
                {error}
              </p>
            )}
            {resendMessage && (
              <p className="text-sm" style={{ color: "#065f46" }}>
                {resendMessage}
              </p>
            )}
            <button
              type="submit"
              className="btn-primary mt-2"
              disabled={loading}
            >
              {loading ? "Verifying…" : "Verify & sign in"}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={handleResendCode}
              disabled={loading}
            >
              {loading ? "Sending…" : "Resend verification code"}
            </button>
          </form>
        )}

        <p className="text-sm mt-5" style={{ color: "#6b7280" }}>
          Already have an account?{" "}
          <Link href="/login" style={{ color: "var(--petrol)" }}>
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
