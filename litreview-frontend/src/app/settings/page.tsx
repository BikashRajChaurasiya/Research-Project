"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { errorMessage } from "@/lib/errors";

const DEFAULT_FREE_MODEL = "openrouter/free";

export default function SettingsPage() {
  const router = useRouter();
  const [hasKey, setHasKey] = useState(false);
  const [keyPreview, setKeyPreview] = useState<string | null>(null);
  const [newKey, setNewKey] = useState("");
  const [model, setModel] = useState("");
  const [urls, setUrls] = useState<{
    browseModelsUrl: string;
    freeModelsUrl: string;
  } | null>(null);
  const [usage, setUsage] = useState<{
    used: number;
    limit: number;
    remaining: number;
    cycleResetsAt: string;
  } | null>(null);
  const [savingKey, setSavingKey] = useState(false);
  const [savingModel, setSavingModel] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [keyMessage, setKeyMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [modelMessage, setModelMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const keyStatus = await api.getApiKeyStatus();
      setHasKey(keyStatus.hasKey);
      setKeyPreview(keyStatus.keyPreview);

      const modelStatus = await api.getModel();
      const m = modelStatus.preferredModel;
      setModel(
        !m || m === "meta-llama/llama-3.2-3b-instruct:free"
          ? DEFAULT_FREE_MODEL
          : m,
      );
      setUrls(modelStatus);
      setUsage(await api.getUsage());
    } catch (err: unknown) {
      const message = errorMessage(err);
      if (/401|unauthorized/i.test(message)) router.push("/login");
      else setLoadError(message);
    }
  }, [router]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  async function handleSaveKey(e: React.FormEvent) {
    e.preventDefault();
    setSavingKey(true);
    setKeyMessage(null);
    try {
      const connection = await api.testApiKey(newKey.trim());
      await api.setApiKey(newKey.trim());
      setNewKey("");
      setKeyMessage({
        type: "ok",
        text: `Connection verified with ${connection.model}; key saved. Estimated test cost: $${connection.estimatedCost.toFixed(6)}.`,
      });
      await load();
    } catch (err: unknown) {
      setKeyMessage({ type: "err", text: errorMessage(err) });
    } finally {
      setSavingKey(false);
    }
  }

  async function handleRemoveKey() {
    if (
      !confirm(
        "Remove your API key? AI features will be disabled until a key is added again.",
      )
    )
      return;
    setSavingKey(true);
    setKeyMessage(null);
    try {
      await api.removeApiKey();
      setKeyMessage({ type: "ok", text: "API key removed." });
      await load();
    } catch (err: unknown) {
      setKeyMessage({ type: "err", text: errorMessage(err) });
    } finally {
      setSavingKey(false);
    }
  }

  async function handleSaveModel(e: React.FormEvent) {
    e.preventDefault();
    setSavingModel(true);
    setModelMessage(null);
    try {
      await api.setModel(model.trim());
      setModelMessage({ type: "ok", text: "✅ Model preference saved." });
      await load();
    } catch (err: unknown) {
      setModelMessage({ type: "err", text: errorMessage(err) });
    } finally {
      setSavingModel(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader isAuthenticated />

      <main className="flex-1 max-w-2xl w-full mx-auto px-6 py-10">
        <Link
          href="/"
          className="text-sm inline-flex items-center gap-1 mb-4 hover:opacity-80"
          style={{ color: "#6b7280" }}
        >
          ← Back to projects
        </Link>

        <h1 className="text-2xl font-semibold tracking-tight mb-1">
          AI settings
        </h1>
        <p className="text-sm mb-8" style={{ color: "#6b7280" }}>
          Connect an OpenRouter key to enable keyword generation, source
          extraction, and research paper drafting.
        </p>

        {loadError && (
          <div
            className="mb-6 p-3 rounded text-sm"
            role="alert"
            style={{ background: "#fef2f2", color: "var(--danger)" }}
          >
            <div className="flex items-center justify-between gap-3">
              <span>{loadError}</span>
              <button className="btn-secondary" onClick={load}>
                Try again
              </button>
            </div>
          </div>
        )}

        {usage && (
          <section
            className="card p-5 mb-6"
            aria-label="Monthly AI budget usage"
          >
            <div className="flex items-center justify-between gap-3 mb-2">
              <h2 className="font-medium">Monthly AI usage estimate</h2>
              <span className="text-sm">
                ${usage.used.toFixed(4)} / ${usage.limit.toFixed(2)}
              </span>
            </div>
            <div
              className="h-2 rounded-full overflow-hidden"
              style={{ background: "#e5e7eb" }}
            >
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.min(100, usage.limit ? (usage.used / usage.limit) * 100 : 0)}%`,
                  background:
                    usage.used >= usage.limit
                      ? "var(--danger)"
                      : "var(--petrol)",
                }}
              />
            </div>
            <p className="text-xs mt-2" style={{ color: "#6b7280" }}>
              ${usage.remaining.toFixed(4)} estimated remaining · resets{" "}
              {new Date(usage.cycleResetsAt).toLocaleDateString()}. This is an
              application estimate, not your provider invoice.
            </p>
          </section>
        )}

        {/* ── Connection status banner ── */}
        <div
          className="mb-6 p-4 rounded-md flex items-center gap-3"
          style={{
            background: hasKey ? "#ecfdf5" : "#fef3c7",
            border: `1px solid ${hasKey ? "#a7f3d0" : "#fde68a"}`,
          }}
        >
          <div
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{
              background: hasKey ? "#059669" : "#d97706",
              boxShadow: hasKey
                ? "0 0 0 4px rgba(5,150,105,0.15)"
                : "0 0 0 4px rgba(217,119,6,0.15)",
            }}
          />
          <div className="flex-1 text-sm">
            <p
              className="font-medium"
              style={{ color: hasKey ? "#065f46" : "#92400e" }}
            >
              {hasKey
                ? "Connected — AI features enabled"
                : "Not connected — add a key to enable AI features"}
            </p>
            <p
              className="text-xs mt-0.5"
              style={{ color: hasKey ? "#047857" : "#a16207" }}
            >
              {hasKey
                ? `Key: ${keyPreview ?? "set"}`
                : "Add an OpenRouter API key below to enable keyword generation, source extraction, and paper drafting."}
            </p>
          </div>
        </div>

        {/* ── API Key section ── */}
        <section
          className="card p-6 mb-4 border"
          style={{ borderColor: "var(--border, #e5e7eb)" }}
        >
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-lg font-medium">API key</h2>
            <span
              className="text-xs font-medium px-2 py-0.5 rounded-full"
              style={{
                background: hasKey ? "#d1fae5" : "#f3f4f6",
                color: hasKey ? "#065f46" : "#6b7280",
              }}
            >
              {hasKey ? "● Connected" : "○ Not set"}
            </span>
          </div>
          <p className="text-sm mb-4" style={{ color: "#6b7280" }}>
            {hasKey
              ? `Current key: ${keyPreview ?? "(hidden)"}`
              : "Paste your OpenRouter API key (starts with sk-or-v1-)."}
          </p>

          <form
            onSubmit={handleSaveKey}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="password"
              placeholder="sk-or-v1-..."
              value={newKey}
              onChange={(e) => setNewKey(e.target.value)}
              className="flex-1"
              required
              minLength={20}
              autoComplete="off"
            />
            <button type="submit" className="btn-primary" disabled={savingKey}>
              {savingKey
                ? "Checking connection…"
                : hasKey
                  ? "Test & replace key"
                  : "Test & save key"}
            </button>
          </form>

          {keyMessage && (
            <p
              className="text-sm mt-3"
              style={{
                color:
                  keyMessage.type === "ok"
                    ? "#065f46"
                    : "var(--danger, #b91c1c)",
              }}
            >
              {keyMessage.text}
            </p>
          )}

          <div className="flex items-center justify-between mt-3 flex-wrap gap-2">
            <p className="text-xs" style={{ color: "#6b7280" }}>
              Get a free key at{" "}
              <a
                href="https://openrouter.ai/keys"
                target="_blank"
                rel="noreferrer"
                className="hover:underline"
                style={{ color: "var(--petrol)" }}
              >
                openrouter.ai/keys
              </a>
            </p>
            {hasKey && (
              <button
                type="button"
                onClick={handleRemoveKey}
                className="text-xs hover:underline"
                style={{ color: "var(--danger, #b91c1c)" }}
              >
                Remove key
              </button>
            )}
          </div>
        </section>

        {/* ── Model section ── */}
        <section
          className="card p-6 border"
          style={{ borderColor: "var(--border, #e5e7eb)" }}
        >
          <h2 className="text-lg font-medium mb-2">Model</h2>
          <p className="text-sm mb-4" style={{ color: "#6b7280" }}>
            OpenRouter&apos;s dynamic free router is selected by default. You
            can also enter a model ID from the current catalog.
          </p>

          <form
            onSubmit={handleSaveModel}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="flex-1 font-mono text-sm"
              placeholder={DEFAULT_FREE_MODEL}
              required
              minLength={3}
            />
            <button
              type="submit"
              className="btn-primary"
              disabled={savingModel}
            >
              {savingModel ? "Saving…" : "Save"}
            </button>
          </form>

          {modelMessage && (
            <p
              className="text-sm mt-3"
              style={{
                color:
                  modelMessage.type === "ok"
                    ? "#065f46"
                    : "var(--danger, #b91c1c)",
              }}
            >
              {modelMessage.text}
            </p>
          )}

          {/* The provider's free model catalog changes frequently. */}
          <div className="mt-4">
            <button
              type="button"
              onClick={() => setModel(DEFAULT_FREE_MODEL)}
              className="btn-secondary text-xs"
            >
              Use dynamic free router
            </button>
          </div>

          {urls && (
            <p className="text-xs mt-4" style={{ color: "#6b7280" }}>
              <a
                href={urls.freeModelsUrl}
                target="_blank"
                rel="noreferrer"
                className="hover:underline"
                style={{ color: "var(--petrol)" }}
              >
                Browse free models
              </a>{" "}
              ·{" "}
              <a
                href={urls.browseModelsUrl}
                target="_blank"
                rel="noreferrer"
                className="hover:underline"
                style={{ color: "var(--petrol)" }}
              >
                Browse all models
              </a>
            </p>
          )}
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
