const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3005";

export type AcademicDocumentType = "TERM_PAPER" | "THESIS";

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

export function setToken(token: string) {
  localStorage.setItem("token", token);
}

export function clearToken() {
  localStorage.removeItem("token");
}

async function request(path: string, options: RequestInit = {}) {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: options.signal ?? AbortSignal.timeout(180_000),
      headers: {
        ...(options.body !== undefined
          ? { "Content-Type": "application/json" }
          : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  } catch (error: unknown) {
    if (error instanceof Error && error.name === "TimeoutError")
      throw new Error(
        "This request took too long. Check your connection and try again.",
      );
    throw new Error(
      "Could not reach the LitReview API. Check that the backend is running and NEXT_PUBLIC_API_URL is correct.",
    );
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      message = body.message || message;
    } catch {}
    throw new Error(message);
  }

  const contentType = res.headers.get("content-type");
  if (contentType?.includes("application/json")) return res.json();
  return res.blob();
}

export const api = {
  // ── Auth ──
  register: (email: string, password: string, name?: string) =>
    request("/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password, name }),
    }),
  verifyEmail: (email: string, code: string) =>
    request("/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ email, code }),
    }),
  resendVerification: (email: string) =>
    request("/auth/resend-verification", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  login: (email: string, password: string) =>
    request("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  forgotPassword: (email: string) =>
    request("/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  resetPassword: (email: string, code: string, newPassword: string) =>
    request("/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ email, code, newPassword }),
    }),

  // ── Projects ──
  listProjects: () => request("/projects"),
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
  }) => request("/projects", { method: "POST", body: JSON.stringify(data) }),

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
      yearFrom?: number | null;
      yearTo?: number | null;
    },
  ) =>
    request(`/projects/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  archiveProject: (id: string) =>
    request(`/projects/${id}/archive`, { method: "PATCH" }),
  unarchiveProject: (id: string) =>
    request(`/projects/${id}/unarchive`, { method: "PATCH" }),
  deleteProject: (id: string) =>
    request(`/projects/${id}`, { method: "DELETE" }),

  // ── Keywords ──
  generateKeywords: (projectId: string) =>
    request(`/projects/${projectId}/keywords/generate`, { method: "POST" }),
  getKeywords: (projectId: string) =>
    request(`/projects/${projectId}/keywords`),
  updateKeywords: (projectId: string, keywords: Record<string, string[]>) =>
    request(`/projects/${projectId}/keywords`, {
      method: "PUT",
      body: JSON.stringify({ keywords }),
    }),

  // ── Search ──
  fetchPapers: (projectId: string) =>
    request(`/projects/${projectId}/search/fetch`, { method: "POST" }),

  // ── Filter / Triage ──
  runFilter: (projectId: string) =>
    request(`/projects/${projectId}/filter/run`, { method: "POST" }),
  getTriage: (projectId: string) => request(`/projects/${projectId}/triage`),
  updateTriage: (projectId: string, sourceId: string, isFinalKept: boolean) =>
    request(`/projects/${projectId}/triage/${sourceId}`, {
      method: "PATCH",
      body: JSON.stringify({ isFinalKept }),
    }),

  // ── Report ──
  generateReport: (projectId: string) =>
    request(`/projects/${projectId}/report/generate`, {
      method: "POST",
      // Free models can take several minutes to produce the full literature matrix.
      signal: AbortSignal.timeout(300_000),
    }),
  getLatestReport: (projectId: string) =>
    request(`/projects/${projectId}/report/latest`),
  listReportVersions: (projectId: string) =>
    request(`/projects/${projectId}/report/versions`),
  downloadReport: (projectId: string, version?: number) =>
    request(
      `/projects/${projectId}/report/export.docx${version ? `?version=${version}` : ""}`,
    ),
  downloadReportPdf: (projectId: string, version?: number) =>
    request(
      `/projects/${projectId}/report/export.pdf${version ? `?version=${version}` : ""}`,
    ),
  exportDocxUrl: (projectId: string) =>
    `${API_BASE}/projects/${projectId}/report/export.docx`,

  // ── Term paper / thesis drafts ──
  generateAcademicDocument: (projectId: string, type: AcademicDocumentType) =>
    request(`/projects/${projectId}/academic-documents/${type}/generate`, {
      method: "POST",
      signal: AbortSignal.timeout(300_000),
    }),
  getLatestAcademicDocument: (projectId: string, type: AcademicDocumentType) =>
    request(`/projects/${projectId}/academic-documents/${type}/latest`),
  listAcademicDocumentVersions: (
    projectId: string,
    type: AcademicDocumentType,
  ) => request(`/projects/${projectId}/academic-documents/${type}/versions`),
  downloadAcademicDocument: (
    projectId: string,
    type: AcademicDocumentType,
    version?: number,
  ) =>
    request(
      `/projects/${projectId}/academic-documents/${type}/export.docx${version ? `?version=${version}` : ""}`,
    ),
  downloadAcademicDocumentPdf: (
    projectId: string,
    type: AcademicDocumentType,
    version?: number,
  ) =>
    request(
      `/projects/${projectId}/academic-documents/${type}/export.pdf${version ? `?version=${version}` : ""}`,
    ),

  // ── Settings ──
  getApiKeyStatus: () => request("/settings/api-key"),
  setApiKey: (apiKey: string) =>
    request("/settings/api-key", {
      method: "PUT",
      body: JSON.stringify({ apiKey }),
    }),
  testApiKey: (apiKey: string) =>
    request("/settings/api-key/test", {
      method: "POST",
      body: JSON.stringify({ apiKey }),
    }),
  removeApiKey: () => request("/settings/api-key", { method: "DELETE" }),
  getModel: () => request("/settings/model"),
  getUsage: () => request("/settings/usage"),
  setModel: (model: string) =>
    request("/settings/model", {
      method: "PUT",
      body: JSON.stringify({ model }),
    }),

  // ── Sources ──
  importSourceManual: (
    projectId: string,
    item: {
      title: string;
      authors?: string;
      year?: number;
      doi?: string;
      abstract?: string;
    },
  ) =>
    request(`/projects/${projectId}/sources/import-structured`, {
      method: "POST",
      body: JSON.stringify({ items: [item] }),
    }),
  importSourcesFromText: (projectId: string, text: string) =>
    request(`/projects/${projectId}/sources/import-text`, {
      method: "POST",
      body: JSON.stringify({ text }),
    }),
};
