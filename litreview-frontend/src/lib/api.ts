const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3005';

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('token');
}

export function setToken(token: string) {
  localStorage.setItem('token', token);
}

export function clearToken() {
  localStorage.removeItem('token');
}

async function request(path: string, options: RequestInit = {}) {
  const token = getToken();
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      message = body.message || message;
    } catch {}
    throw new Error(message);
  }

  const contentType = res.headers.get('content-type');
  if (contentType?.includes('application/json')) return res.json();
  return res.blob();
}

export const api = {
  // ── Auth ──
  register: (email: string, password: string, name?: string) =>
    request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, name }),
    }),
  verifyEmail: (email: string, code: string) =>
    request('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    }),
  login: (email: string, password: string) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  forgotPassword: (email: string) =>
    request('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  resetPassword: (email: string, code: string, newPassword: string) =>
    request('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email, code, newPassword }),
    }),

  // ── Projects ──
  listProjects: () => request('/projects'),
  getProject: (id: string) => request(`/projects/${id}`),
  createProject: (data: {
    topic: string;
    author?: string;
    department?: string;
    university?: string;
    literatureCount?: number;
    fetchLimit?: number;
    yearFrom?: number;
    yearTo?: number;
  }) =>
    request('/projects', { method: 'POST', body: JSON.stringify(data) }),

  // ⬇️ NEW — update project (e.g. fetchLimit)
  updateProject: (
    id: string,
    data: {
      topic?: string;
      author?: string;
      department?: string;
      university?: string;
      literatureCount?: number;
      fetchLimit?: number;
      yearFrom?: number;
      yearTo?: number;
    },
  ) =>
    request(`/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  archiveProject: (id: string) =>
    request(`/projects/${id}/archive`, { method: 'PATCH' }),
  deleteProject: (id: string) =>
    request(`/projects/${id}`, { method: 'DELETE' }),

  // ── Keywords ──
  generateKeywords: (projectId: string) =>
    request(`/projects/${projectId}/keywords/generate`, { method: 'POST' }),
  getKeywords: (projectId: string) =>
    request(`/projects/${projectId}/keywords`),
  updateKeywords: (projectId: string, keywords: Record<string, string[]>) =>
    request(`/projects/${projectId}/keywords`, {
      method: 'PUT',
      body: JSON.stringify({ keywords }),
    }),

  // ── Search ──
  fetchPapers: (projectId: string) =>
    request(`/projects/${projectId}/search/fetch`, { method: 'POST' }),

  // ── Filter / Triage ──
  runFilter: (projectId: string) =>
    request(`/projects/${projectId}/filter/run`, { method: 'POST' }),
  getTriage: (projectId: string) => request(`/projects/${projectId}/triage`),
  updateTriage: (projectId: string, sourceId: string, isFinalKept: boolean) =>
    request(`/projects/${projectId}/triage/${sourceId}`, {
      method: 'PATCH',
      body: JSON.stringify({ isFinalKept }),
    }),

  // ── Report ──
  generateReport: (projectId: string) =>
    request(`/projects/${projectId}/report/generate`, { method: 'POST' }),
  getLatestReport: (projectId: string) =>
    request(`/projects/${projectId}/report/latest`),
  exportDocxUrl: (projectId: string) =>
    `${API_BASE}/projects/${projectId}/report/export.docx`,

  // ── Settings ──
  getApiKeyStatus: () => request('/settings/api-key'),
  setApiKey: (apiKey: string) =>
    request('/settings/api-key', {
      method: 'PUT',
      body: JSON.stringify({ apiKey }),
    }),
  getModel: () => request('/settings/model'),
  setModel: (model: string) =>
    request('/settings/model', { method: 'PUT', body: JSON.stringify({ model }) }),

  // ── Sources ──
  importSourceManual: (
    projectId: string,
    item: { title: string; authors?: string; year?: number; doi?: string; abstract?: string },
  ) =>
    request(`/projects/${projectId}/sources/import-structured`, {
      method: 'POST',
      body: JSON.stringify({ items: [item] }),
    }),
  importSourcesFromText: (projectId: string, text: string) =>
    request(`/projects/${projectId}/sources/import-text`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),
};