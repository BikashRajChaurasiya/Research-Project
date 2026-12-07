"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { api, type AcademicDocumentType } from "@/lib/api";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { errorMessage } from "@/lib/errors";

interface ProjectDetail {
  id: string;
  topic: string;
  status: string;
  author: string | null;
  department: string | null;
  university: string | null;
  yearFrom: number | null;
  yearTo: number | null;
  literatureCount: number;
  fetchLimit: number | null;
  keywordsJson: string | null;
}

interface ReportVersion {
  id: string;
  version: number;
  contentMarkdown: string;
  createdAt: string;
  estimatedTokenCost: number | null;
}

interface AcademicDocument extends ReportVersion {
  type: AcademicDocumentType;
}

interface Source {
  id: string;
  title: string;
  authors: string | null;
  year: number | null;
  journal: string | null;
  doi: string | null;
  abstract: string | null;
  origin: string;
  isOpenAccess: boolean;
  relevancyScore: number | null;
  isFinalKept: boolean;
}

const STATUS_COLORS: Record<string, { bg: string; fg: string }> = {
  DRAFT: { bg: "#f3f4f6", fg: "#4b5563" },
  KEYWORDS_READY: { bg: "#eff6ff", fg: "#1d4ed8" },
  FETCHING: { bg: "#fef3c7", fg: "#92400e" },
  FILTERED: { bg: "#e0e7ff", fg: "#3730a3" },
  REPORT_READY: { bg: "#ecfdf5", fg: "#065f46" },
  ARCHIVED: { bg: "#f3f4f6", fg: "#9ca3af" },
};

export default function ProjectPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const projectId = params.id;

  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [loadingProject, setLoadingProject] = useState(true);
  const [editingDetails, setEditingDetails] = useState(false);
  const [detailsDraft, setDetailsDraft] = useState({
    topic: "",
    author: "",
    department: "",
    university: "",
    yearFrom: "",
    yearTo: "",
    literatureCount: 20,
  });
  const [keywords, setKeywords] = useState<Record<string, string[]> | null>(
    null,
  );
  const [sources, setSources] = useState<Source[] | null>(null);
  const [report, setReport] = useState<ReportVersion | null>(null);
  const [reportVersions, setReportVersions] = useState<ReportVersion[]>([]);
  const [termPaper, setTermPaper] = useState<AcademicDocument | null>(null);
  const [thesis, setThesis] = useState<AcademicDocument | null>(null);
  const [termPaperVersions, setTermPaperVersions] = useState<
    AcademicDocument[]
  >([]);
  const [thesisVersions, setThesisVersions] = useState<AcademicDocument[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [updatingSourceId, setUpdatingSourceId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Keyword edit mode
  const [editingKeywords, setEditingKeywords] = useState(false);
  const [editBuffer, setEditBuffer] = useState<Record<string, string[]>>({});

  // Fetch limit edit
  const [editingFetchLimit, setEditingFetchLimit] = useState(false);
  const [fetchLimitBuffer, setFetchLimitBuffer] = useState(100);

  // Manual add
  const [showManualAdd, setShowManualAdd] = useState(false);
  const [manualTitle, setManualTitle] = useState("");
  const [manualAuthors, setManualAuthors] = useState("");
  const [manualYear, setManualYear] = useState("");
  const [manualDoi, setManualDoi] = useState("");
  const [manualAbstract, setManualAbstract] = useState("");
  const [pasteText, setPasteText] = useState("");

  const loadAll = useCallback(async () => {
    setError(null);
    setLoadingProject(true);
    try {
      const p = await api.getProject(projectId);
      setProject(p);
      if (p.keywordsJson) setKeywords(JSON.parse(p.keywordsJson));
      setFetchLimitBuffer(p.fetchLimit ?? 100);

      const triage = await api.getTriage(projectId);
      setSources(triage);
      const [
        latest,
        versions,
        latestTermPaper,
        latestThesis,
        termVersions,
        thesisDocumentVersions,
      ] = await Promise.all([
        api.getLatestReport(projectId).catch(() => null),
        api.listReportVersions(projectId).catch(() => []),
        api
          .getLatestAcademicDocument(projectId, "TERM_PAPER")
          .catch(() => null),
        api.getLatestAcademicDocument(projectId, "THESIS").catch(() => null),
        api
          .listAcademicDocumentVersions(projectId, "TERM_PAPER")
          .catch(() => []),
        api.listAcademicDocumentVersions(projectId, "THESIS").catch(() => []),
      ]);
      setReport(latest);
      setReportVersions(versions);
      setTermPaper(latestTermPaper);
      setThesis(latestThesis);
      setTermPaperVersions(termVersions);
      setThesisVersions(thesisDocumentVersions);
    } catch (err: unknown) {
      const message = errorMessage(err);
      if (/401|unauthorized/i.test(message)) router.push("/login");
      else setError(message);
    } finally {
      setLoadingProject(false);
    }
  }, [projectId, router]);

  useEffect(() => {
    void Promise.resolve().then(loadAll);
  }, [loadAll]);

  async function run(action: string, fn: () => Promise<unknown>) {
    setBusy(action);
    setError(null);
    setNotice(null);
    try {
      await fn();
      await loadAll();
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function handleGenerateKeywords() {
    await run("keywords", async () => {
      const res = await api.generateKeywords(projectId);
      setKeywords(res.keywords);
      setEditingKeywords(false);
    });
  }

  async function handleSaveKeywords() {
    setBusy("saveKeywords");
    setError(null);
    try {
      await api.updateKeywords(projectId, editBuffer);
      setKeywords(editBuffer);
      setEditingKeywords(false);
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function handleSaveFetchLimit() {
    setBusy("saveFetchLimit");
    setError(null);
    try {
      // Adjust the api method name if yours differs
      await api.updateProject(projectId, { fetchLimit: fetchLimitBuffer });
      setProject((current) =>
        current ? { ...current, fetchLimit: fetchLimitBuffer } : current,
      );
      setEditingFetchLimit(false);
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function handleSaveDetails(event: React.FormEvent) {
    event.preventDefault();
    await run("saveDetails", async () => {
      await api.updateProject(projectId, {
        topic: detailsDraft.topic.trim(),
        author: detailsDraft.author.trim() || undefined,
        department: detailsDraft.department.trim() || undefined,
        university: detailsDraft.university.trim() || undefined,
        yearFrom: detailsDraft.yearFrom ? Number(detailsDraft.yearFrom) : null,
        yearTo: detailsDraft.yearTo ? Number(detailsDraft.yearTo) : null,
        literatureCount: detailsDraft.literatureCount,
      });
      setEditingDetails(false);
      setNotice(
        "Project details saved. Rerun search and filters if you changed the topic or year range.",
      );
    });
  }

  async function handleSearch() {
    await run("search", async () => {
      const result = await api.fetchPapers(projectId);
      setNotice(
        `OpenAlex added ${result.fetched} records${result.failedQueries ? `; ${result.failedQueries} search queries were unavailable` : ""}.`,
      );
    });
  }

  async function handleFilter() {
    await run("filter", async () => {
      const summary = await api.runFilter(projectId);
      const triage = await api.getTriage(projectId);
      setSources(triage);
      setNotice(
        `Filtering complete: ${summary.finalKept} sources selected from ${summary.totalRawFetched} records. No records were deleted.`,
      );
    });
  }

  async function loadTriage() {
    try {
      const triage = await api.getTriage(projectId);
      setSources(triage);
    } catch (err: unknown) {
      setError(errorMessage(err));
    }
  }

  async function toggleKeep(sourceId: string, current: boolean) {
    setUpdatingSourceId(sourceId);
    setError(null);
    try {
      await api.updateTriage(projectId, sourceId, !current);
      await loadTriage();
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setUpdatingSourceId(null);
    }
  }

  async function handleGenerateReport() {
    await run("report", async () => {
      const res = await api.generateReport(projectId);
      setReport(res);
      try {
        await savePdf(res.version, res.createdAt);
      } catch (err: unknown) {
        throw new Error(
          `Report generated, but its PDF could not be downloaded. Use Download PDF to try again. ${errorMessage(err)}`,
        );
      }
    });
  }

  async function handleGenerateAcademicDocument(type: AcademicDocumentType) {
    const label = type === "TERM_PAPER" ? "term paper" : "thesis";
    await run(type.toLowerCase(), async () => {
      const result = await api.generateAcademicDocument(projectId, type);
      if (type === "TERM_PAPER") setTermPaper(result);
      else setThesis(result);
      setNotice(
        `${label[0].toUpperCase()}${label.slice(1)} draft generated. Check citations, source metadata, and every missing-information note before use.`,
      );
    });
  }

  async function handleDownloadAcademicDocument(
    type: AcademicDocumentType,
    format: "docx" | "pdf",
    version?: number,
  ) {
    const label = type === "TERM_PAPER" ? "term-paper" : "thesis";
    const action = `${type.toLowerCase()}-${format}`;
    setBusy(action);
    setError(null);
    try {
      const blob = (
        format === "docx"
          ? await api.downloadAcademicDocument(projectId, type, version)
          : await api.downloadAcademicDocumentPdf(projectId, type, version)
      ) as Blob;
      const valid =
        format === "docx"
          ? blob.type.includes("wordprocessingml.document")
          : blob.type === "application/pdf";
      if (!blob.size || !valid)
        throw new Error(
          `The server returned an invalid ${format.toUpperCase()} file.`,
        );
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${label}-v${version ?? "latest"}.${format}`;
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err: unknown) {
      setError(`${format.toUpperCase()} download failed: ${errorMessage(err)}`);
    } finally {
      setBusy(null);
    }
  }

  function academicDocumentPanel(
    type: AcademicDocumentType,
    label: string,
    document: AcademicDocument | null,
    versions: AcademicDocument[],
  ) {
    const selected = type === "TERM_PAPER" ? setTermPaper : setThesis;
    return (
      <section className="card p-5 mb-5" aria-labelledby={`${type}-title`}>
        <div className="flex items-start justify-between gap-3 flex-wrap mb-3">
          <div>
            <h3 id={`${type}-title`} className="text-lg font-semibold">
              {label}
            </h3>
            <p className="text-sm mt-1" style={{ color: "#6b7280" }}>
              Generated from up to 60 of this project’s highest-ranked kept
              sources. Verify APA metadata and complete all missing information
              before submission.
            </p>
          </div>
          <button
            className="btn-primary"
            onClick={() => void handleGenerateAcademicDocument(type)}
            disabled={busy !== null || keptCount === 0}
          >
            {busy === type.toLowerCase()
              ? "Generating draft…"
              : document
                ? `Regenerate ${label.toLowerCase()}`
                : `Generate ${label.toLowerCase()}`}
          </button>
        </div>
        {type === "THESIS" && (
          <p
            className="text-sm mb-3 p-3 rounded"
            style={{ background: "#fef3c7", color: "#92400e" }}
          >
            No field data are stored in this project. The generated thesis must
            mark findings as pending and must not invent results.
          </p>
        )}
        {!document && keptCount === 0 && (
          <p className="text-sm" style={{ color: "#6b7280" }}>
            Keep at least one source in the literature review first.
          </p>
        )}
        {document && (
          <>
            <div className="flex gap-2 flex-wrap items-center mb-3">
              <button
                className="btn-secondary"
                disabled={busy !== null}
                onClick={() =>
                  void handleDownloadAcademicDocument(
                    type,
                    "docx",
                    document.version,
                  )
                }
              >
                Download .docx
              </button>
              <button
                className="btn-secondary"
                disabled={busy !== null}
                onClick={() =>
                  void handleDownloadAcademicDocument(
                    type,
                    "pdf",
                    document.version,
                  )
                }
              >
                Download PDF
              </button>
              {versions.length > 1 && (
                <label
                  className="flex items-center gap-2 text-sm"
                  style={{ color: "#6b7280" }}
                >
                  Version
                  <select
                    value={document.id}
                    onChange={(event) => {
                      const version = versions.find(
                        (item) => item.id === event.target.value,
                      );
                      if (version) selected(version);
                    }}
                    aria-label={`${label} version`}
                  >
                    {versions.map((version) => (
                      <option key={version.id} value={version.id}>
                        v{version.version} ·{" "}
                        {new Date(version.createdAt).toLocaleString()}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <div
              className="text-xs p-2 rounded mb-3"
              style={{ background: "#fef3c7", color: "#92400e" }}
            >
              AI-assisted draft. References use available source metadata;
              verify APA details and all claims before submission.
            </div>
            <div
              className="markdown-content max-w-none p-5 rounded-md max-h-[600px] overflow-y-auto"
              style={{
                background: "#fafafa",
                border: "1px solid var(--border, #e5e7eb)",
              }}
            >
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {document.contentMarkdown}
              </ReactMarkdown>
            </div>
          </>
        )}
      </section>
    );
  }

  async function savePdf(version?: number, generatedAt?: string) {
    const blob = (await api.downloadReportPdf(projectId, version)) as Blob;
    if (!blob.size || blob.type !== "application/pdf") {
      throw new Error("The server returned an invalid PDF file.");
    }
    const safeTopic = (project?.topic ?? "research-report")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/gi, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 60);
    const now = generatedAt ? new Date(generatedAt) : new Date();
    const date = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
    ].join("-");
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Report_${safeTopic || "Research_Report"}_${date}.pdf`;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  async function handleDownloadPdf() {
    setBusy("pdf");
    setError(null);
    try {
      await savePdf(report?.version, report?.createdAt);
    } catch (err: unknown) {
      setError(`PDF download failed: ${errorMessage(err)}`);
    } finally {
      setBusy(null);
    }
  }

  async function handleManualAdd(e: React.FormEvent) {
    e.preventDefault();
    await run("manualAdd", async () => {
      const result = await api.importSourceManual(projectId, {
        title: manualTitle,
        authors: manualAuthors || undefined,
        year: manualYear ? Number(manualYear) : undefined,
        doi: manualDoi || undefined,
        abstract: manualAbstract || undefined,
      });
      setManualTitle("");
      setManualAuthors("");
      setManualYear("");
      setManualDoi("");
      setManualAbstract("");
      setNotice(`Added ${result.imported} source.`);
      loadTriage();
    });
  }

  async function handlePasteImport() {
    await run("pasteImport", async () => {
      const result = await api.importSourcesFromText(projectId, pasteText);
      setPasteText("");
      setNotice(`Imported ${result.imported} sources from the pasted text.`);
      loadTriage();
    });
  }

  async function handleDownloadDocx() {
    try {
      const blob = (await api.downloadReport(
        projectId,
        report?.version,
      )) as Blob;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      const safeTopic = (project?.topic ?? "research-paper")
        .replace(/[^a-z0-9]+/gi, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 48);
      link.download = `${safeTopic || "research-paper"}-v${report?.version ?? "latest"}.docx`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err: unknown) {
      setError(errorMessage(err));
    }
  }

  // ── Loading ──
  if (!project) {
    return (
      <div className="min-h-screen flex flex-col">
        <SiteHeader isAuthenticated />
        <main className="flex-1 max-w-4xl w-full mx-auto px-6 py-10">
          {loadingProject ? (
            <p style={{ color: "#6b7280" }}>Loading project…</p>
          ) : (
            <div className="card p-6">
              <h1 className="text-xl mb-2">Project unavailable</h1>
              <p className="text-sm mb-4" style={{ color: "#6b7280" }}>
                {error || "This project could not be loaded."}
              </p>
              <div className="flex gap-2">
                <button className="btn-secondary" onClick={loadAll}>
                  Try again
                </button>
                <Link
                  href="/"
                  className="btn-primary"
                  style={{ textDecoration: "none" }}
                >
                  Back to projects
                </Link>
              </div>
            </div>
          )}
        </main>
        <SiteFooter />
      </div>
    );
  }

  const keptCount = sources?.filter((s) => s.isFinalKept).length ?? 0;
  const statusColors = STATUS_COLORS[project.status] ?? STATUS_COLORS.DRAFT;
  const hasKeywords = !!keywords && Object.keys(keywords).length > 0;
  const hasSources = !!sources && sources.length > 0;
  const hasReport = !!report;
  const fetchLimit = project.fetchLimit ?? 100;

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader isAuthenticated />

      <main className="flex-1 max-w-4xl w-full mx-auto px-6 py-10">
        <Link
          href="/"
          className="text-sm inline-flex items-center gap-1 mb-4 hover:opacity-80"
          style={{ color: "#6b7280" }}
        >
          ← All projects
        </Link>

        {/* ── Title block ── */}
        <div className="mb-8">
          <div className="flex items-start justify-between gap-3 flex-wrap mb-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              {project.topic}
            </h1>
            <button
              className="btn-secondary text-sm"
              onClick={() => {
                setDetailsDraft({
                  topic: project.topic,
                  author: project.author ?? "",
                  department: project.department ?? "",
                  university: project.university ?? "",
                  yearFrom: project.yearFrom?.toString() ?? "",
                  yearTo: project.yearTo?.toString() ?? "",
                  literatureCount: project.literatureCount,
                });
                setEditingDetails((current) => !current);
              }}
            >
              {editingDetails
                ? "Close project settings"
                : "Edit project settings"}
            </button>
          </div>
          <div
            className="flex flex-wrap items-center gap-3 text-sm"
            style={{ color: "#6b7280" }}
          >
            <span>
              {project.yearFrom ?? "—"}–{project.yearTo ?? "—"}
            </span>
            <span>·</span>
            <span>fetch up to {fetchLimit}</span>
            <span>·</span>
            <span>keep {project.literatureCount} sources</span>
            {sources && (
              <>
                <span>·</span>
                <span>
                  {keptCount}/{sources.length} kept
                </span>
              </>
            )}
            <span
              className="text-xs font-medium px-2 py-0.5 rounded-full"
              style={{ background: statusColors.bg, color: statusColors.fg }}
            >
              {project.status.replace(/_/g, " ")}
            </span>
          </div>
        </div>

        {editingDetails && (
          <form
            onSubmit={handleSaveDetails}
            className="card p-5 mb-6 flex flex-col gap-3"
          >
            <h2 className="text-lg">Project settings</h2>
            <input
              value={detailsDraft.topic}
              minLength={3}
              maxLength={500}
              required
              onChange={(event) =>
                setDetailsDraft({ ...detailsDraft, topic: event.target.value })
              }
              aria-label="Research topic"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                value={detailsDraft.author}
                maxLength={150}
                placeholder="Author"
                onChange={(event) =>
                  setDetailsDraft({
                    ...detailsDraft,
                    author: event.target.value,
                  })
                }
              />
              <input
                value={detailsDraft.department}
                maxLength={150}
                placeholder="Department"
                onChange={(event) =>
                  setDetailsDraft({
                    ...detailsDraft,
                    department: event.target.value,
                  })
                }
              />
              <input
                value={detailsDraft.university}
                maxLength={200}
                placeholder="University"
                onChange={(event) =>
                  setDetailsDraft({
                    ...detailsDraft,
                    university: event.target.value,
                  })
                }
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="text-sm flex flex-col gap-1">
                From year
                <input
                  type="number"
                  min={1900}
                  max={detailsDraft.yearTo || new Date().getFullYear() + 2}
                  value={detailsDraft.yearFrom}
                  onChange={(event) =>
                    setDetailsDraft({
                      ...detailsDraft,
                      yearFrom: event.target.value,
                    })
                  }
                />
              </label>
              <label className="text-sm flex flex-col gap-1">
                To year
                <input
                  type="number"
                  min={detailsDraft.yearFrom || 1900}
                  max={new Date().getFullYear() + 2}
                  value={detailsDraft.yearTo}
                  onChange={(event) =>
                    setDetailsDraft({
                      ...detailsDraft,
                      yearTo: event.target.value,
                    })
                  }
                />
              </label>
              <label className="text-sm flex flex-col gap-1">
                Target sources
                <input
                  type="number"
                  min={5}
                  max={100}
                  value={detailsDraft.literatureCount}
                  onChange={(event) =>
                    setDetailsDraft({
                      ...detailsDraft,
                      literatureCount: Number(event.target.value),
                    })
                  }
                />
              </label>
            </div>
            <div className="flex gap-2">
              <button className="btn-primary" disabled={busy === "saveDetails"}>
                {busy === "saveDetails" ? "Saving…" : "Save settings"}
              </button>
              <button
                className="btn-secondary"
                type="button"
                onClick={() => setEditingDetails(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {error && (
          <div
            className="mb-6 p-3 rounded-md text-sm"
            style={{ background: "#fef2f2", color: "var(--danger, #b91c1c)" }}
          >
            {error}
          </div>
        )}
        {notice && (
          <p
            className="mb-6 rounded p-3 text-sm"
            role="status"
            style={{ background: "#ecfdf5", color: "#065f46" }}
          >
            {notice}
          </p>
        )}

        <div className="flex flex-col gap-4">
          {/* ── STEP 1: Keywords ── */}
          <StepCard
            number={1}
            title="Keywords"
            description="AI-generated search terms for OpenAlex. Edit as needed."
            done={hasKeywords}
            active={project.status === "DRAFT"}
          >
            <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
              <button
                className={hasKeywords ? "btn-secondary" : "btn-primary"}
                onClick={handleGenerateKeywords}
                disabled={busy === "keywords"}
              >
                {busy === "keywords"
                  ? "Generating…"
                  : hasKeywords
                    ? "Regenerate keywords"
                    : "Generate keywords"}
              </button>

              {keywords && !editingKeywords && (
                <button
                  className="btn-secondary text-sm"
                  onClick={() => {
                    setEditBuffer(JSON.parse(JSON.stringify(keywords)));
                    setEditingKeywords(true);
                  }}
                >
                  ✎ Edit keywords
                </button>
              )}

              {editingKeywords && (
                <div className="flex gap-2">
                  <button
                    className="btn-secondary text-sm"
                    onClick={() => setEditingKeywords(false)}
                    disabled={busy === "saveKeywords"}
                  >
                    Cancel
                  </button>
                  <button
                    className="btn-primary text-sm"
                    onClick={handleSaveKeywords}
                    disabled={busy === "saveKeywords"}
                  >
                    {busy === "saveKeywords" ? "Saving…" : "Save changes"}
                  </button>
                </div>
              )}
            </div>

            {/* VIEW MODE */}
            {keywords && !editingKeywords && (
              <div className="flex flex-col gap-3">
                {Object.entries(keywords).map(([category, terms]) => (
                  <div key={category}>
                    <p
                      className="text-xs uppercase tracking-wide font-medium mb-2"
                      style={{ color: "#6b7280" }}
                    >
                      {category}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {terms.map((t, i) => (
                        <span
                          key={i}
                          className="text-xs px-2 py-1 rounded-full"
                          style={{ background: "#eef2ff", color: "#3730a3" }}
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* EDIT MODE */}
            {keywords && editingKeywords && (
              <div className="flex flex-col gap-4">
                {Object.entries(editBuffer).map(([category, terms]) => (
                  <div key={category}>
                    <p
                      className="text-xs uppercase tracking-wide font-medium mb-2"
                      style={{ color: "#6b7280" }}
                    >
                      {category}
                    </p>

                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {terms.length === 0 && (
                        <span
                          className="text-xs italic"
                          style={{ color: "#9ca3af" }}
                        >
                          (no keywords in this category)
                        </span>
                      )}
                      {terms.map((t, i) => (
                        <span
                          key={i}
                          className="text-xs px-2 py-1 rounded-full inline-flex items-center gap-1.5"
                          style={{ background: "#eef2ff", color: "#3730a3" }}
                        >
                          {t}
                          <button
                            type="button"
                            onClick={() => {
                              const copy = { ...editBuffer };
                              copy[category] = terms.filter(
                                (_, idx) => idx !== i,
                              );
                              setEditBuffer(copy);
                            }}
                            className="hover:opacity-60 font-bold text-sm"
                            style={{ lineHeight: 1 }}
                            aria-label={`Remove ${t}`}
                            title="Remove"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>

                    <input
                      type="text"
                      placeholder={`Add ${category.toLowerCase()} keyword… (press Enter)`}
                      className="w-full text-sm p-2 border rounded"
                      style={{ borderColor: "var(--border, #e5e7eb)" }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          const val = (
                            e.currentTarget as HTMLInputElement
                          ).value.trim();
                          if (!val) return;
                          if (terms.includes(val)) {
                            (e.currentTarget as HTMLInputElement).value = "";
                            return;
                          }
                          const copy = { ...editBuffer };
                          copy[category] = [...terms, val];
                          setEditBuffer(copy);
                          (e.currentTarget as HTMLInputElement).value = "";
                        }
                      }}
                    />
                  </div>
                ))}
              </div>
            )}

            {!keywords && (
              <p className="text-sm" style={{ color: "#6b7280" }}>
                Click &quot;Generate keywords&quot; to get started.
              </p>
            )}
          </StepCard>

          {/* ── STEP 2: Search ── */}
          <StepCard
            number={2}
            title="Search papers"
            description="Fetch scholarly records from OpenAlex using the keywords above."
            active={hasKeywords && !hasSources}
          >
            {/* Fetch limit row */}
            <div
              className="flex items-center gap-3 mb-4 flex-wrap p-3 rounded-md"
              style={{ background: "#f9fafb" }}
            >
              <span className="text-sm font-medium">Fetch limit:</span>

              {!editingFetchLimit ? (
                <>
                  <span
                    className="text-sm font-semibold"
                    style={{ color: "var(--petrol)" }}
                  >
                    {fetchLimit} papers
                  </span>
                  <button
                    className="text-xs hover:underline"
                    style={{ color: "var(--petrol)" }}
                    onClick={() => {
                      setFetchLimitBuffer(fetchLimit);
                      setEditingFetchLimit(true);
                    }}
                  >
                    ✎ Change
                  </button>
                </>
              ) : (
                <>
                  <input
                    type="number"
                    min={20}
                    max={100}
                    value={fetchLimitBuffer}
                    onChange={(e) =>
                      setFetchLimitBuffer(Number(e.target.value))
                    }
                    className="w-24 text-sm p-1 border rounded"
                    style={{ borderColor: "var(--border, #e5e7eb)" }}
                  />
                  <span className="text-xs" style={{ color: "#6b7280" }}>
                    (20–100)
                  </span>
                  <button
                    className="btn-primary text-xs"
                    onClick={handleSaveFetchLimit}
                    disabled={busy === "saveFetchLimit"}
                  >
                    {busy === "saveFetchLimit" ? "Saving…" : "Save"}
                  </button>
                  <button
                    className="btn-secondary text-xs"
                    onClick={() => setEditingFetchLimit(false)}
                    disabled={busy === "saveFetchLimit"}
                  >
                    Cancel
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center gap-3 flex-wrap mb-4">
              <button
                className="btn-primary"
                onClick={handleSearch}
                disabled={busy === "search" || !hasKeywords}
                title={!hasKeywords ? "Generate keywords first" : ""}
              >
                {busy === "search" ? "Fetching…" : "Fetch papers"}
              </button>
              {!hasKeywords && (
                <span className="text-sm" style={{ color: "#6b7280" }}>
                  Generate keywords first.
                </span>
              )}
            </div>

            <details
              className="mt-4 border-t pt-4"
              style={{ borderColor: "var(--border, #e5e7eb)" }}
            >
              <summary
                className="cursor-pointer text-sm font-medium select-none"
                style={{ color: "var(--petrol)" }}
              >
                Add your own sources (optional)
              </summary>

              <div className="mt-4 flex flex-col gap-3">
                <button
                  className="btn-secondary w-fit text-sm"
                  onClick={() => setShowManualAdd((s) => !s)}
                >
                  {showManualAdd ? "Close manual add" : "+ Add manually"}
                </button>

                {showManualAdd && (
                  <form
                    onSubmit={handleManualAdd}
                    className="flex flex-col gap-2 p-4 rounded-md"
                    style={{ background: "#f9fafb" }}
                  >
                    <input
                      type="text"
                      placeholder="Title"
                      value={manualTitle}
                      onChange={(e) => setManualTitle(e.target.value)}
                      required
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Authors"
                        value={manualAuthors}
                        onChange={(e) => setManualAuthors(e.target.value)}
                      />
                      <input
                        type="number"
                        placeholder="Year"
                        value={manualYear}
                        onChange={(e) => setManualYear(e.target.value)}
                      />
                    </div>
                    <input
                      type="text"
                      placeholder="DOI (optional)"
                      value={manualDoi}
                      onChange={(e) => setManualDoi(e.target.value)}
                    />
                    <textarea
                      placeholder="Summary / abstract / main point"
                      value={manualAbstract}
                      onChange={(e) => setManualAbstract(e.target.value)}
                      rows={2}
                      className="p-2 border rounded"
                      style={{ borderColor: "var(--border, #e5e7eb)" }}
                    />
                    <button
                      type="submit"
                      className="btn-primary w-fit"
                      disabled={busy === "manualAdd"}
                    >
                      {busy === "manualAdd" ? "Adding…" : "Add source"}
                    </button>
                  </form>
                )}

                <div>
                  <p className="text-sm mb-2" style={{ color: "#6b7280" }}>
                    Or paste a whole reference list / matrix — AI will extract
                    each entry:
                  </p>
                  <textarea
                    placeholder="Paste your existing literature matrix or reference list here..."
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    rows={4}
                    className="w-full p-2 border rounded mb-2"
                    style={{ borderColor: "var(--border, #e5e7eb)" }}
                  />
                  <button
                    className="btn-secondary"
                    onClick={handlePasteImport}
                    disabled={busy === "pasteImport" || !pasteText}
                  >
                    {busy === "pasteImport"
                      ? "Importing…"
                      : "Import from pasted text"}
                  </button>
                </div>
              </div>
            </details>
          </StepCard>

          {/* ── STEP 3: Filter & review ── */}
          <StepCard
            number={3}
            title="Filter & review"
            description="Screen duplicate DOIs and publication years, rank by local text similarity, then review each record."
            active={hasSources}
            done={keptCount > 0}
          >
            <div className="flex gap-2 flex-wrap mb-4">
              <button className="btn-secondary" onClick={loadTriage}>
                Refresh list
              </button>
              <button
                className="btn-primary"
                onClick={handleFilter}
                disabled={busy === "filter"}
              >
                {busy === "filter" ? "Filtering…" : "Run filters"}
              </button>
            </div>

            {sources && sources.length > 0 && (
              <>
                <p className="text-sm mb-3" style={{ color: "#6b7280" }}>
                  <span
                    className="font-medium"
                    style={{ color: "var(--petrol)" }}
                  >
                    {keptCount}
                  </span>{" "}
                  of {sources.length} sources kept
                </p>
                <div
                  className="flex flex-col gap-1 max-h-96 overflow-y-auto rounded-md border"
                  style={{ borderColor: "var(--border, #e5e7eb)" }}
                >
                  {sources.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-start gap-3 text-sm p-3 transition-colors hover:bg-[#f9fafb]"
                      style={{
                        background: s.isFinalKept ? "#f0f7f6" : "transparent",
                        borderBottom: "1px solid var(--border, #f3f4f6)",
                      }}
                    >
                      <label className="mt-1 shrink-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={s.isFinalKept}
                          onChange={() => toggleKeep(s.id, s.isFinalKept)}
                          aria-label={`${s.isFinalKept ? "Exclude" : "Include"} ${s.title}`}
                          disabled={updatingSourceId === s.id}
                        />
                      </label>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium leading-snug">{s.title}</p>
                        <p
                          className="text-xs mt-1"
                          style={{ color: "#9ca3af" }}
                        >
                          {s.authors || "Unknown authors"} · {s.year ?? "n.d."}{" "}
                          · score {s.relevancyScore?.toFixed(2) ?? "—"}
                          {s.journal && ` · ${s.journal}`}
                          {s.origin === "MANUAL_IMPORT" &&
                            " · manually imported"}
                          {s.isOpenAccess && " · open access"}
                        </p>
                        <div className="flex items-center gap-4 mt-2">
                          {s.doi && (
                            <a
                              href={`https://doi.org/${s.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs hover:underline"
                              style={{ color: "var(--petrol)" }}
                            >
                              DOI ↗
                            </a>
                          )}
                          {s.abstract && (
                            <details className="text-xs">
                              <summary
                                className="cursor-pointer"
                                style={{ color: "#6b7280" }}
                              >
                                Abstract / summary
                              </summary>
                              <p
                                className="mt-2 leading-relaxed"
                                style={{ color: "#4b5563" }}
                              >
                                {s.abstract}
                              </p>
                            </details>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {(!sources || sources.length === 0) && (
              <p className="text-sm" style={{ color: "#6b7280" }}>
                No sources yet — fetch or import papers above, then run filters.
              </p>
            )}
          </StepCard>

          {/* ── STEP 4: Report ── */}
          <StepCard
            number={4}
            title="Generate report"
            description="AI drafts Tier 1/2/3 review with citations. Always verify before use."
            active={keptCount > 0}
            done={hasReport}
          >
            <div className="flex gap-2 flex-wrap mb-4">
              <button
                className="btn-primary"
                onClick={handleGenerateReport}
                disabled={busy !== null || keptCount === 0}
              >
                {busy === "report"
                  ? "Writing and preparing PDF…"
                  : hasReport
                    ? "Regenerate report"
                    : "Generate report"}
              </button>
              {hasReport && (
                <>
                  <button
                    className="btn-secondary"
                    onClick={handleDownloadPdf}
                    disabled={busy !== null}
                  >
                    {busy === "pdf" ? "Preparing PDF…" : "⬇ Download PDF"}
                  </button>
                  <button
                    className="btn-secondary"
                    onClick={handleDownloadDocx}
                    disabled={busy !== null}
                  >
                    ⬇ Download .docx
                  </button>
                </>
              )}
            </div>

            {reportVersions.length > 1 && (
              <label
                className="flex items-center gap-2 text-sm mb-3"
                style={{ color: "#6b7280" }}
              >
                Version history
                <select
                  className="border rounded px-2 py-1"
                  style={{ borderColor: "var(--border, #e5e7eb)" }}
                  value={report?.id ?? ""}
                  onChange={(event) => {
                    const selected = reportVersions.find(
                      (version) => version.id === event.target.value,
                    );
                    if (selected) setReport(selected);
                  }}
                >
                  {reportVersions.map((version) => (
                    <option key={version.id} value={version.id}>
                      Version {version.version} ·{" "}
                      {new Date(version.createdAt).toLocaleString()}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {keptCount === 0 && (
              <p className="text-sm" style={{ color: "#6b7280" }}>
                Filter and keep sources first.
              </p>
            )}

            {report && (
              <>
                <div
                  className="text-xs p-2 rounded mb-3"
                  style={{ background: "#fef3c7", color: "#92400e" }}
                >
                  ⚠️ AI-generated draft — verify all citations before
                  submission.
                </div>
                <div
                  className="markdown-content max-w-none p-5 rounded-md mt-3 max-h-[500px] overflow-y-auto"
                  style={{
                    background: "#fafafa",
                    border: "1px solid var(--border, #e5e7eb)",
                  }}
                >
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {report.contentMarkdown}
                  </ReactMarkdown>
                </div>
              </>
            )}
          </StepCard>
          <StepCard
            number={5}
            title="Term paper and thesis"
            description="Generate separate APA-cited academic drafts from the sources you kept. Missing research details stay marked for completion."
            active={keptCount > 0}
            done={!!termPaper && !!thesis}
          >
            <p className="text-sm mb-4" style={{ color: "#6b7280" }}>
              Drafts use up to 60 of the highest-ranked kept sources. Check
              author, year, DOI, and any missing journal details before using
              the documents.
            </p>
            {academicDocumentPanel(
              "TERM_PAPER",
              "Term paper",
              termPaper,
              termPaperVersions,
            )}
            {academicDocumentPanel("THESIS", "Thesis", thesis, thesisVersions)}
          </StepCard>
        </div>

        {/* Bottom actions */}
        <div className="flex gap-2 mt-8">
          <Link
            href="/settings"
            className="btn-secondary"
            style={{ textDecoration: "none" }}
          >
            AI settings
          </Link>
          <Link
            href="/"
            className="btn-secondary"
            style={{ textDecoration: "none" }}
          >
            All projects
          </Link>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}

/* ── Reusable step card ── */
function StepCard({
  number,
  title,
  description,
  active = false,
  done = false,
  children,
}: {
  number: number;
  title: string;
  description?: string;
  active?: boolean;
  done?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      className="card p-5 border transition-all"
      style={{
        borderColor:
          active && !done ? "var(--petrol)" : "var(--border, #e5e7eb)",
      }}
    >
      <div className="flex items-start gap-3 mb-4">
        <div
          className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0"
          style={{
            background: done ? "#059669" : active ? "var(--petrol)" : "#9ca3af",
          }}
        >
          {done ? "✓" : number}
        </div>
        <div className="flex-1">
          <h2 className="font-medium">{title}</h2>
          {description && (
            <p className="text-sm mt-0.5" style={{ color: "#6b7280" }}>
              {description}
            </p>
          )}
        </div>
      </div>
      <div className="pl-10">{children}</div>
    </section>
  );
}
