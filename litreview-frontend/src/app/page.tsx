"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { errorMessage } from "@/lib/errors";

interface Project {
  id: string;
  topic: string;
  status: string;
  yearFrom: number | null;
  yearTo: number | null;
  literatureCount: number;
  createdAt: string;
}

const STATUS_COLORS: Record<string, { bg: string; fg: string }> = {
  DRAFT: { bg: "#f3f4f6", fg: "#4b5563" },
  KEYWORDS_READY: { bg: "#eff6ff", fg: "#1d4ed8" },
  FETCHING: { bg: "#fef3c7", fg: "#92400e" },
  FILTERED: { bg: "#e0e7ff", fg: "#3730a3" },
  REPORT_READY: { bg: "#ecfdf5", fg: "#065f46" },
  ARCHIVED: { bg: "#f3f4f6", fg: "#9ca3af" },
};

export default function DashboardPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  // create-form state
  const [topic, setTopic] = useState("");
  const [author, setAuthor] = useState("");
  const [department, setDepartment] = useState("");
  const [university, setUniversity] = useState("");
  const [yearFrom, setYearFrom] = useState(2019);
  const [yearTo, setYearTo] = useState(new Date().getFullYear());
  const [literatureCount, setLiteratureCount] = useState(20);
  const [creating, setCreating] = useState(false);
  const [projectActionId, setProjectActionId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await api.listProjects();
      setProjects(data);
    } catch (err: unknown) {
      const message = errorMessage(err);
      if (/401|unauthorized/i.test(message)) {
        router.push("/login");
        return;
      }
      setError(message);
    }
  }, [router]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const project = await api.createProject({
        topic,
        author: author || undefined,
        department: department || undefined,
        university: university || undefined,
        yearFrom,
        yearTo,
        literatureCount,
      });
      router.push(`/projects/${project.id}`);
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setCreating(false);
    }
  }

  async function handleProjectAction(
    project: Project,
    action: "archive" | "restore" | "delete",
  ) {
    if (
      action === "delete" &&
      !window.confirm(
        `Delete “${project.topic}”? This removes it from your project list.`,
      )
    )
      return;
    setProjectActionId(project.id);
    setError(null);
    try {
      if (action === "archive") await api.archiveProject(project.id);
      if (action === "restore") await api.unarchiveProject(project.id);
      if (action === "delete") await api.deleteProject(project.id);
      await load();
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setProjectActionId(null);
    }
  }

  const totalProjects = projects?.length ?? 0;
  const reportReady =
    projects?.filter((p) => p.status === "REPORT_READY").length ?? 0;
  const inProgress =
    projects?.filter((p) => !["REPORT_READY", "ARCHIVED"].includes(p.status))
      .length ?? 0;

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader isAuthenticated />

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10">
        {/* Page title */}
        <div className="flex items-center justify-between mb-8 flex-wrap gap-4">
          <div>
            <p className="eyebrow mb-1">Literature Review Generator</p>
            <h1 className="text-2xl font-semibold tracking-tight">
              My Projects
            </h1>
          </div>
          <button
            className="btn-primary"
            onClick={() => setShowForm((s) => !s)}
          >
            {showForm ? "Cancel" : "+ New Project"}
          </button>
        </div>

        {/* Stats */}
        {projects && projects.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-8">
            <StatCard label="Total projects" value={totalProjects} />
            <StatCard label="Reports ready" value={reportReady} accent />
            <StatCard label="In progress" value={inProgress} />
          </div>
        )}

        {error && (
          <div
            className="mb-6 p-3 rounded-md text-sm"
            style={{ background: "#fef2f2", color: "var(--danger, #b91c1c)" }}
          >
            <div className="flex items-center justify-between gap-3">
              <span>{error}</span>
              {projects === null && (
                <button className="btn-secondary" onClick={load}>
                  Try again
                </button>
              )}
            </div>
          </div>
        )}

        {/* Create form */}
        {showForm && (
          <form
            onSubmit={handleCreate}
            className="card p-6 mb-8 flex flex-col gap-3 border"
            style={{ borderColor: "var(--border, #e5e7eb)" }}
          >
            <h2 className="text-lg font-medium mb-1">New Literature Review</h2>

            <input
              type="text"
              placeholder="Research topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              minLength={3}
              maxLength={500}
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Author"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
              />
              <input
                type="text"
                placeholder="Department"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              />
              <input
                type="text"
                placeholder="University"
                value={university}
                onChange={(e) => setUniversity(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="text-sm flex flex-col gap-1">
                <span style={{ color: "#6b7280" }}>Year from</span>
                <input
                  type="number"
                  value={yearFrom}
                  min={1900}
                  max={yearTo}
                  onChange={(e) => setYearFrom(Number(e.target.value))}
                />
              </label>
              <label className="text-sm flex flex-col gap-1">
                <span style={{ color: "#6b7280" }}>Year to</span>
                <input
                  type="number"
                  value={yearTo}
                  min={yearFrom}
                  max={new Date().getFullYear() + 2}
                  onChange={(e) => setYearTo(Number(e.target.value))}
                />
              </label>
              <label className="text-sm flex flex-col gap-1">
                <span style={{ color: "#6b7280" }}>Paper count (5–100)</span>
                <input
                  type="number"
                  min={5}
                  max={100}
                  value={literatureCount}
                  onChange={(e) => setLiteratureCount(Number(e.target.value))}
                />
              </label>
            </div>

            <button
              type="submit"
              className="btn-primary mt-2 w-fit"
              disabled={creating}
            >
              {creating ? "Creating…" : "Create project"}
            </button>
          </form>
        )}

        {/* Loading skeleton */}
        {projects === null && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="card p-4 h-24 animate-pulse"
                style={{ background: "#f9fafb" }}
              />
            ))}
          </div>
        )}

        {/* Empty state */}
        {projects?.length === 0 && (
          <div className="card p-10 text-center">
            <div
              className="w-12 h-12 rounded-full mx-auto mb-4 flex items-center justify-center text-white text-xl font-bold"
              style={{ background: "var(--petrol)" }}
            >
              +
            </div>
            <h3 className="text-lg font-medium mb-1">No projects yet</h3>
            <p className="text-sm mb-5" style={{ color: "#6b7280" }}>
              Create your first literature review to get started.
            </p>
            <button className="btn-primary" onClick={() => setShowForm(true)}>
              + New Project
            </button>
          </div>
        )}

        {/* Projects grid */}
        {projects && projects.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {projects.map((p) => {
              const colors = STATUS_COLORS[p.status] ?? STATUS_COLORS.DRAFT;
              return (
                <div
                  key={p.id}
                  className="card p-5 flex flex-col gap-3 border transition-all hover:shadow-md"
                  style={{ borderColor: "var(--border, #e5e7eb)" }}
                >
                  <Link
                    href={`/projects/${p.id}`}
                    className="flex flex-col gap-3"
                    style={{ textDecoration: "none", color: "inherit" }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-medium leading-snug flex-1">
                        {p.topic}
                      </h3>
                      <span
                        className="text-xs font-medium px-2 py-1 rounded-full whitespace-nowrap"
                        style={{ background: colors.bg, color: colors.fg }}
                      >
                        {p.status.replace(/_/g, " ")}
                      </span>
                    </div>

                    <div
                      className="text-xs flex items-center gap-3"
                      style={{ color: "#6b7280" }}
                    >
                      <span>
                        {p.yearFrom ?? "—"}–{p.yearTo ?? "—"}
                      </span>
                      <span>·</span>
                      <span>{p.literatureCount} sources</span>
                      <span>·</span>
                      <span>
                        {new Date(p.createdAt).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </span>
                    </div>
                  </Link>
                  <div
                    className="flex gap-2 border-t pt-3"
                    style={{ borderColor: "var(--border, #e5e7eb)" }}
                  >
                    {p.status === "ARCHIVED" ? (
                      <button
                        className="btn-secondary text-xs"
                        disabled={projectActionId === p.id}
                        onClick={() => handleProjectAction(p, "restore")}
                      >
                        Restore
                      </button>
                    ) : (
                      <button
                        className="btn-secondary text-xs"
                        disabled={projectActionId === p.id}
                        onClick={() => handleProjectAction(p, "archive")}
                      >
                        Archive
                      </button>
                    )}
                    <button
                      className="btn-secondary text-xs"
                      style={{ color: "var(--danger)" }}
                      disabled={projectActionId === p.id}
                      onClick={() => handleProjectAction(p, "delete")}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}

function StatCard({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: number;
  accent?: boolean;
}) {
  return (
    <div
      className="card p-4 border"
      style={{ borderColor: "var(--border, #e5e7eb)" }}
    >
      <p
        className="text-xs uppercase tracking-wide mb-1"
        style={{ color: "#6b7280" }}
      >
        {label}
      </p>
      <p
        className="text-2xl font-semibold"
        style={{ color: accent ? "var(--petrol)" : "#111827" }}
      >
        {value}
      </p>
    </div>
  );
}
