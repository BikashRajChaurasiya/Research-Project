'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';

const DEFAULT_FREE_MODEL = 'meta-llama/llama-3.2-3b-instruct:free';

export default function SettingsPage() {
  const router = useRouter();
  const [hasKey, setHasKey] = useState(false);
  const [keyPreview, setKeyPreview] = useState<string | null>(null);
  const [newKey, setNewKey] = useState('');
  const [model, setModel] = useState('');
  const [urls, setUrls] = useState<{ browseModelsUrl: string; freeModelsUrl: string } | null>(null);
  const [savingKey, setSavingKey] = useState(false);
  const [savingModel, setSavingModel] = useState(false);
  const [keyMessage, setKeyMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [modelMessage, setModelMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  async function load() {
    try {
      const keyStatus = await api.getApiKeyStatus();
      setHasKey(keyStatus.hasKey);
      setKeyPreview(keyStatus.keyPreview);

      const modelStatus = await api.getModel();
      // If backend returns invalid 'openrouter/free', replace with valid default
      const m = modelStatus.preferredModel;
      setModel(!m || m === 'openrouter/free' ? DEFAULT_FREE_MODEL : m);
      setUrls(modelStatus);
    } catch (err: any) {
      if (err.message.includes('401')) router.push('/login');
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleSaveKey(e: React.FormEvent) {
    e.preventDefault();
    setSavingKey(true);
    setKeyMessage(null);
    try {
      await api.setApiKey(newKey.trim());
      setNewKey('');
      setKeyMessage({ type: 'ok', text: '✅ API key saved — connected.' });
      await load();
    } catch (err: any) {
      setKeyMessage({ type: 'err', text: err.message });
    } finally {
      setSavingKey(false);
    }
  }

  async function handleRemoveKey() {
    if (!confirm('Remove your API key? AI features will use placeholder output.')) return;
    setSavingKey(true);
    setKeyMessage(null);
    try {
      // If your api.ts has a delete endpoint:
      // await api.deleteApiKey();
      // Otherwise, save empty string:
      await api.setApiKey('');
      setKeyMessage({ type: 'ok', text: 'API key removed.' });
      await load();
    } catch (err: any) {
      setKeyMessage({ type: 'err', text: err.message });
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
      setModelMessage({ type: 'ok', text: '✅ Model preference saved.' });
      await load();
    } catch (err: any) {
      setModelMessage({ type: 'err', text: err.message });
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
          style={{ color: '#6b7280' }}
        >
          ← Back to projects
        </Link>

        <h1 className="text-2xl font-semibold tracking-tight mb-1">AI settings</h1>
        <p className="text-sm mb-8" style={{ color: '#6b7280' }}>
          Bring your own OpenRouter key so keyword generation and report writing use real AI
          instead of placeholder output. Free, no card required.
        </p>

        {/* ── Connection status banner ── */}
        <div
          className="mb-6 p-4 rounded-md flex items-center gap-3"
          style={{
            background: hasKey ? '#ecfdf5' : '#fef3c7',
            border: `1px solid ${hasKey ? '#a7f3d0' : '#fde68a'}`,
          }}
        >
          <div
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{
              background: hasKey ? '#059669' : '#d97706',
              boxShadow: hasKey ? '0 0 0 4px rgba(5,150,105,0.15)' : '0 0 0 4px rgba(217,119,6,0.15)',
            }}
          />
          <div className="flex-1 text-sm">
            <p className="font-medium" style={{ color: hasKey ? '#065f46' : '#92400e' }}>
              {hasKey ? 'Connected — using real AI' : 'Not connected — using placeholder output'}
            </p>
            <p className="text-xs mt-0.5" style={{ color: hasKey ? '#047857' : '#a16207' }}>
              {hasKey
                ? `Key: ${keyPreview ?? 'set'}`
                : 'Add an OpenRouter API key below to enable real keyword + report generation.'}
            </p>
          </div>
        </div>

        {/* ── API Key section ── */}
        <section
          className="card p-6 mb-4 border"
          style={{ borderColor: 'var(--border, #e5e7eb)' }}
        >
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-lg font-medium">API key</h2>
            <span
              className="text-xs font-medium px-2 py-0.5 rounded-full"
              style={{
                background: hasKey ? '#d1fae5' : '#f3f4f6',
                color: hasKey ? '#065f46' : '#6b7280',
              }}
            >
              {hasKey ? '● Connected' : '○ Not set'}
            </span>
          </div>
          <p className="text-sm mb-4" style={{ color: '#6b7280' }}>
            {hasKey
              ? `Current key: ${keyPreview ?? '(hidden)'}`
              : 'Paste your OpenRouter API key (starts with sk-or-v1-).'}
          </p>

          <form onSubmit={handleSaveKey} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              placeholder="sk-or-v1-..."
              value={newKey}
              onChange={(e) => setNewKey(e.target.value)}
              className="flex-1"
              required
              minLength={20}
              autoComplete="off"
            />
            <button type="submit" className="btn-primary" disabled={savingKey}>
              {savingKey ? 'Saving…' : hasKey ? 'Replace key' : 'Save key'}
            </button>
          </form>

          {keyMessage && (
            <p
              className="text-sm mt-3"
              style={{ color: keyMessage.type === 'ok' ? '#065f46' : 'var(--danger, #b91c1c)' }}
            >
              {keyMessage.text}
            </p>
          )}

          <div className="flex items-center justify-between mt-3 flex-wrap gap-2">
            <p className="text-xs" style={{ color: '#6b7280' }}>
              Get a free key at{' '}
              <a
                href="https://openrouter.ai/keys"
                target="_blank"
                rel="noreferrer"
                className="hover:underline"
                style={{ color: 'var(--petrol)' }}
              >
                openrouter.ai/keys
              </a>
            </p>
            {hasKey && (
              <button
                type="button"
                onClick={handleRemoveKey}
                className="text-xs hover:underline"
                style={{ color: 'var(--danger, #b91c1c)' }}
              >
                Remove key
              </button>
            )}
          </div>
        </section>

        {/* ── Model section ── */}
        <section
          className="card p-6 border"
          style={{ borderColor: 'var(--border, #e5e7eb)' }}
        >
          <h2 className="text-lg font-medium mb-2">Model</h2>
          <p className="text-sm mb-4" style={{ color: '#6b7280' }}>
            Default is a free Llama model. Change only if you know the exact model ID.
          </p>

          <form onSubmit={handleSaveModel} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="flex-1 font-mono text-sm"
              placeholder={DEFAULT_FREE_MODEL}
            />
            <button type="submit" className="btn-primary" disabled={savingModel}>
              {savingModel ? 'Saving…' : 'Save'}
            </button>
          </form>

          {modelMessage && (
            <p
              className="text-sm mt-3"
              style={{ color: modelMessage.type === 'ok' ? '#065f46' : 'var(--danger, #b91c1c)' }}
            >
              {modelMessage.text}
            </p>
          )}

          {/* Recommended models */}
          <div className="mt-4">
            <p className="text-xs uppercase tracking-wide font-medium mb-2" style={{ color: '#6b7280' }}>
              Recommended free models
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                'meta-llama/llama-3.2-3b-instruct:free',
                'meta-llama/llama-3.1-8b-instruct:free',
                'google/gemini-flash-1.5-8b:free',
                'mistralai/mistral-7b-instruct:free',
                'qwen/qwen-2.5-7b-instruct:free',
              ].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setModel(m)}
                  className="text-xs px-2 py-1 rounded-full border transition-colors hover:bg-[#f3f4f6]"
                  style={{ borderColor: 'var(--border, #e5e7eb)', color: '#4b5563' }}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {urls && (
            <p className="text-xs mt-4" style={{ color: '#6b7280' }}>
              <a
                href={urls.freeModelsUrl}
                target="_blank"
                rel="noreferrer"
                className="hover:underline"
                style={{ color: 'var(--petrol)' }}
              >
                Browse free models
              </a>{' '}
              ·{' '}
              <a
                href={urls.browseModelsUrl}
                target="_blank"
                rel="noreferrer"
                className="hover:underline"
                style={{ color: 'var(--petrol)' }}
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