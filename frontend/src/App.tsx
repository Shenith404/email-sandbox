import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import axios from "axios";
import PostalMime from "postal-mime";
import "./App.css";

type ApiResponse<T> = {
  success: boolean;
  data: T;
  error?: { message: string };
  meta?: {
    page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
};

type Project = {
  id: number;
  name: string;
  smtp_user: string;
  smtp_pass: string;
  created_at: string;
};

type Email = {
  id: number;
  project_id: number;
  mail_from: string;
  rcpt_to: string;
  subject: string;
  html_body: string;
  text_body: string;
  raw_message: string;
  is_read: boolean;
  received_at: string;
};

type Toast = {
  id: string;
  message: string;
  tone: "info" | "success" | "danger";
};

type PreviewTab = "html" | "text" | "headers" | "source";
type DevicePreview = "mobile" | "tablet" | "desktop";
type MobilePanel = "projects" | "list" | "preview";

const api = axios.create({ baseURL: "/api/v1" });
const EMAILS_PER_PAGE = 100;
const EMAIL_POLL_MS = 3000;
const relativeTime = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const SMTP_HOST = import.meta.env.VITE_SMTP_HOST || window.location.hostname;
const SMTP_PORT = import.meta.env.VITE_SMTP_PORT || "2525";

function formatRelativeTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "just now";
  }
  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  const absSeconds = Math.abs(diffSeconds);
  if (absSeconds < 60) {
    return relativeTime.format(diffSeconds, "second");
  }
  const diffMinutes = Math.round(diffSeconds / 60);
  if (Math.abs(diffMinutes) < 60) {
    return relativeTime.format(diffMinutes, "minute");
  }
  const diffHours = Math.round(diffMinutes / 60);
  if (Math.abs(diffHours) < 24) {
    return relativeTime.format(diffHours, "hour");
  }
  const diffDays = Math.round(diffHours / 24);
  return relativeTime.format(diffDays, "day");
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const precision = value < 10 ? 1 : 0;
  return `${value.toFixed(precision)} ${units[unitIndex]}`;
}

function formatDateTime(value: string) {
  if (!value) return "Unknown";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function splitRaw(raw: string) {
  const parts = raw.split(/\r?\n\r?\n/);
  const header = parts.shift() ?? "";
  const body = parts.join("\n\n");
  return { header, body };
}

function parseHeaders(raw: string) {
  if (!raw) return [] as Array<{ key: string; value: string }>;
  const headerBlock = raw.split(/\r?\n\r?\n/)[0] ?? "";
  const lines = headerBlock.split(/\r?\n/);
  const headers: Array<{ key: string; value: string }> = [];
  let currentKey = "";
  let currentValue = "";
  for (const line of lines) {
    if (!line) continue;
    if (/^\s/.test(line) && currentKey) {
      currentValue += ` ${line.trim()}`;
      continue;
    }
    if (currentKey) {
      headers.push({ key: currentKey, value: currentValue });
    }
    const index = line.indexOf(":");
    if (index === -1) {
      currentKey = line.trim();
      currentValue = "";
    } else {
      currentKey = line.slice(0, index).trim();
      currentValue = line.slice(index + 1).trim();
    }
  }
  if (currentKey) {
    headers.push({ key: currentKey, value: currentValue });
  }
  return headers;
}

function getHeaderValue(
  headers: Array<{ key: string; value: string }>,
  key: string,
) {
  const match = headers.find(
    (header) => header.key.toLowerCase() === key.toLowerCase(),
  );
  return match?.value ?? "";
}

function looksLikeHtml(body: string) {
  return /<\/?(html|body|table|div|span|p|img|a|style|head)\b/i.test(body);
}

function buildHtmlDocument(body: string) {
  const safeBody =
    body ||
    '<div style="font-family: Arial, sans-serif; color: #111; padding: 24px;">No HTML content available.</div>';
  return `<!doctype html><html><head><meta charset="utf-8"/><base target="_blank"/><style>body{margin:0;background:#fff;}</style></head><body>${safeBody}</body></html>`;
}

function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [emails, setEmails] = useState<Email[]>([]);
  const [emailsLoading, setEmailsLoading] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(
    null,
  );
  const [selectedEmailId, setSelectedEmailId] = useState<number | null>(null);
  const [selectedEmail, setSelectedEmail] = useState<Email | null>(null);
  const [activeTab, setActiveTab] = useState<PreviewTab>("html");
  const [devicePreview, setDevicePreview] = useState<DevicePreview>("desktop");
  const [smtpExpanded, setSmtpExpanded] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [creatingProject, setCreatingProject] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>("projects");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [unreadCounts, setUnreadCounts] = useState<Record<number, number>>({});
  const [iframeHeight, setIframeHeight] = useState(480);

  // Email list pagination state
  const [emailPage, setEmailPage] = useState(1);
  const [emailTotalPages, setEmailTotalPages] = useState(1);

  const lastCountRef = useRef<Record<number, number>>({});
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const selectedProject = useMemo(
    () => projects.find((project) => project.id === selectedProjectId) ?? null,
    [projects, selectedProjectId],
  );

  const pushToast = useCallback(
    (message: string, tone: Toast["tone"] = "info") => {
      const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      setToasts((prev) => [...prev, { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((toast) => toast.id !== id));
      }, 3200);
    },
    [],
  );

  const loadUnreadCounts = useCallback(
    async (items: Project[]) => {
      const entries = await Promise.all(
        items.map(async (project) => {
          try {
            const { data } = await api.get<ApiResponse<Email[]>>(
              `/projects/${project.id}/emails`,
              { params: { page: 1, per_page: EMAILS_PER_PAGE } },
            );
            const list = data.data ?? [];
            const unread = list.filter((email) => !email.is_read).length;
            lastCountRef.current[project.id] = list.length;
            return [project.id, unread] as const;
          } catch {
            return [project.id, 0] as const;
          }
        }),
      );
      setUnreadCounts((prev) => ({
        ...prev,
        ...Object.fromEntries(entries),
      }));
    },
    [setUnreadCounts],
  );

  const loadProjects = useCallback(async () => {
    setProjectsLoading(true);
    try {
      const { data } = await api.get<ApiResponse<Project[]>>("/projects");
      const items = data.data ?? [];
      setProjects(items);
      if (items.length === 0) {
        setSelectedProjectId(null);
        setEmails([]);
        setSelectedEmailId(null);
        setSelectedEmail(null);
        setMobilePanel("projects");
      }
      await loadUnreadCounts(items);
    } catch {
      pushToast("Failed to load projects", "danger");
    } finally {
      setProjectsLoading(false);
    }
  }, [loadUnreadCounts, pushToast]);

  const refreshProject = useCallback(async (projectId: number) => {
    try {
      const { data } = await api.get<ApiResponse<Project>>(
        `/projects/${projectId}`,
      );
      const updated = data.data;
      setProjects((prev) => {
        // Only update if something actually changed to prevent render loops
        const existing = prev.find((p) => p.id === projectId);
        if (existing && JSON.stringify(existing) === JSON.stringify(updated)) {
          return prev;
        }
        return prev.map((project) =>
          project.id === projectId ? updated : project,
        );
      });
    } catch {
      // ignore refresh errors
    }
  }, []);

  const projectsRef = useRef<Project[]>([]);
  useEffect(() => {
    projectsRef.current = projects;
  }, [projects]);

  const loadEmails = useCallback(
    async (
      projectId: number,
      options: { silent?: boolean; targetPage?: number } = {},
    ) => {
      const { silent, targetPage = 1 } = options;
      if (!silent) setEmailsLoading(true);
      try {
        const { data } = await api.get<ApiResponse<Email[]>>(
          `/projects/${projectId}/emails`,
          { params: { page: targetPage, per_page: EMAILS_PER_PAGE } },
        );
        const list = data.data ?? [];
        const unread = list.filter((email) => !email.is_read).length;
        setEmails(list);
        setEmailPage(data.meta?.page ?? 1);
        setEmailTotalPages(data.meta?.total_pages ?? 1);

        // Unread counts logic can remain, but note it might only reflect the current page.
        setUnreadCounts((prev) => ({ ...prev, [projectId]: unread }));

        const prevCount = lastCountRef.current[projectId];
        const projectName =
          projectsRef.current.find((project) => project.id === projectId)
            ?.name ?? "Inbox";
        if (
          silent &&
          prevCount !== undefined &&
          list.length > prevCount &&
          targetPage === 1
        ) {
          pushToast(`New email received in ${projectName}`, "success");
        }
        if (targetPage === 1) {
          lastCountRef.current[projectId] = list.length;
        }
      } catch {
        if (!silent) {
          pushToast("Failed to load emails", "danger");
        }
      } finally {
        if (!silent) setEmailsLoading(false);
      }
    },
    [pushToast],
  );

  const handleCreateProject = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      const name = newProjectName.trim();
      if (!name) return;
      setCreatingProject(true);
      try {
        const { data } = await api.post<ApiResponse<Project>>("/projects", {
          name,
        });
        const created = data.data;
        setProjects((prev) => [created, ...prev]);
        setUnreadCounts((prev) => ({ ...prev, [created.id]: 0 }));
        setSelectedProjectId(created.id);
        setNewProjectName("");
        pushToast("Project created", "success");
      } catch {
        pushToast("Failed to create project", "danger");
      } finally {
        setCreatingProject(false);
      }
    },
    [newProjectName, pushToast],
  );

  const handleDeleteProject = useCallback(
    async (projectId: number) => {
      const project = projects.find((item) => item.id === projectId);
      if (!project) return;
      if (!window.confirm(`Delete project ${project.name}?`)) return;
      try {
        await api.delete(`/projects/${projectId}`);
        const remaining = projects.filter((item) => item.id !== projectId);
        setProjects(remaining);
        setUnreadCounts((prev) => {
          const next = { ...prev };
          delete next[projectId];
          return next;
        });
        if (selectedProjectId === projectId) {
          const nextProject = remaining[0];
          setSelectedProjectId(nextProject ? nextProject.id : null);
          setSelectedEmailId(null);
          setSelectedEmail(null);
        }
        pushToast("Project deleted", "success");
      } catch {
        pushToast("Failed to delete project", "danger");
      }
    },
    [projects, selectedProjectId, pushToast],
  );

  const handleClearInbox = useCallback(async () => {
    if (!selectedProjectId) return;
    try {
      await api.delete(`/projects/${selectedProjectId}/emails`);
      setEmails([]);
      setSelectedEmailId(null);
      setSelectedEmail(null);
      setUnreadCounts((prev) => ({ ...prev, [selectedProjectId]: 0 }));
      lastCountRef.current[selectedProjectId] = 0;
      pushToast("Inbox cleared", "success");
    } catch {
      pushToast("Failed to clear inbox", "danger");
    }
  }, [selectedProjectId, pushToast]);

  const handleDeleteEmail = useCallback(
    async (emailId: number) => {
      if (!selectedProjectId) return;
      const target = emails.find((email) => email.id === emailId);
      try {
        await api.delete(`/projects/${selectedProjectId}/emails/${emailId}`);
        const remaining = emails.filter((email) => email.id !== emailId);
        setEmails(remaining);
        if (target && !target.is_read) {
          setUnreadCounts((prev) => ({
            ...prev,
            [selectedProjectId]: Math.max(
              (prev[selectedProjectId] ?? 0) - 1,
              0,
            ),
          }));
        }
        if (selectedEmailId === emailId) {
          const fallback = remaining[0];
          setSelectedEmailId(fallback ? fallback.id : null);
          setSelectedEmail(fallback ?? null);
        }
      } catch {
        pushToast("Failed to delete email", "danger");
      }
    },
    [emails, selectedEmailId, selectedProjectId, pushToast],
  );

  const openEmail = useCallback(
    async (email: Email) => {
      setSelectedEmailId(email.id);
      setSelectedEmail(email);
      setActiveTab("html");
      setPreviewLoading(true);
      setMobilePanel("preview");
      try {
        const { data } = await api.get<ApiResponse<Email>>(
          `/projects/${email.project_id}/emails/${email.id}`,
        );
        const item = data.data ?? email;
        setSelectedEmail(item);
        if (!item.is_read) {
          await api.patch(
            `/projects/${email.project_id}/emails/${email.id}/read`,
          );
          setEmails((prev) =>
            prev.map((entry) =>
              entry.id === email.id ? { ...entry, is_read: true } : entry,
            ),
          );
          setSelectedEmail((prev) =>
            prev ? { ...prev, is_read: true } : prev,
          );
          setUnreadCounts((prev) => ({
            ...prev,
            [email.project_id]: Math.max((prev[email.project_id] ?? 0) - 1, 0),
          }));
        }
      } catch {
        pushToast("Failed to load email", "danger");
      } finally {
        setPreviewLoading(false);
      }
    },
    [pushToast],
  );

  const handleVerifySmtpUser = useCallback(async () => {
    if (!selectedProject?.smtp_user) return;
    try {
      const { data } = await api.get<ApiResponse<Project>>(
        `/projects/smtp/${selectedProject.smtp_user}`,
      );
      const project = data.data;
      setProjects((prev) =>
        prev.map((item) => (item.id === project.id ? project : item)),
      );
      pushToast(`SMTP user maps to ${project.name}`, "success");
    } catch {
      pushToast("SMTP user lookup failed", "danger");
    }
  }, [selectedProject, pushToast]);

  const copyToClipboard = useCallback(
    async (value: string, label: string) => {
      if (!value) return;
      try {
        await navigator.clipboard.writeText(value);
        pushToast(`${label} copied`, "success");
      } catch {
        pushToast("Copy failed", "danger");
      }
    },
    [pushToast],
  );

  const updateIframeHeight = useCallback(() => {
    const frame = iframeRef.current;
    if (!frame || !frame.contentDocument) return;
    const doc = frame.contentDocument;

    // Attempt to get the accurate height
    const height = Math.max(
      doc.body?.scrollHeight || 0,
      doc.documentElement?.scrollHeight || 0,
      doc.body?.offsetHeight || 0,
      doc.documentElement?.offsetHeight || 0,
    );
    if (height) {
      setIframeHeight(Math.max(400, height + 40));
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    if (projects.length && selectedProjectId === null) {
      setSelectedProjectId(projects[0].id);
    }
  }, [projects, selectedProjectId]);

  useEffect(() => {
    if (!selectedProjectId) return;
    refreshProject(selectedProjectId);
    setSelectedEmailId(null);
    setSelectedEmail(null);
    setActiveTab("html");
    setDevicePreview("desktop");
    loadEmails(selectedProjectId, { targetPage: 1 });
    setEmailPage(1);
    setMobilePanel("list");
  }, [selectedProjectId, loadEmails, refreshProject]);

  useEffect(() => {
    if (!selectedProjectId || emailPage !== 1) return;
    const timer = window.setInterval(() => {
      loadEmails(selectedProjectId, { silent: true, targetPage: 1 });
    }, EMAIL_POLL_MS);
    return () => window.clearInterval(timer);
  }, [selectedProjectId, emailPage, loadEmails]);

  useEffect(() => {
    if (!selectedEmailId) return;
    if (!emails.find((email) => email.id === selectedEmailId)) {
      setSelectedEmailId(null);
      setSelectedEmail(null);
    }
  }, [emails, selectedEmailId]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA"].includes(target.tagName)) return;
      if (!emails.length || !selectedProjectId) return;
      if (event.key === "j") {
        event.preventDefault();
        const index = emails.findIndex((email) => email.id === selectedEmailId);
        const nextIndex =
          index === -1 ? 0 : Math.min(emails.length - 1, index + 1);
        const nextEmail = emails[nextIndex];
        if (nextEmail) openEmail(nextEmail);
      }
      if (event.key === "k") {
        event.preventDefault();
        const index = emails.findIndex((email) => email.id === selectedEmailId);
        const nextIndex =
          index === -1 ? emails.length - 1 : Math.max(0, index - 1);
        const nextEmail = emails[nextIndex];
        if (nextEmail) openEmail(nextEmail);
      }
      if (event.key === "d" && selectedEmailId) {
        event.preventDefault();
        handleDeleteEmail(selectedEmailId);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [
    emails,
    selectedEmailId,
    selectedProjectId,
    openEmail,
    handleDeleteEmail,
  ]);

  const { body: rawBody } = useMemo(() => {
    return splitRaw(selectedEmail?.raw_message ?? "");
  }, [selectedEmail]);

  const [parsedHtmlBody, setParsedHtmlBody] = useState("");
  const [parsedTextBody, setParsedTextBody] = useState("");

  useEffect(() => {
    if (!selectedEmail?.raw_message) {
      setParsedHtmlBody("");
      setParsedTextBody("");
      return;
    }

    const parse = async () => {
      try {
        const parser = new PostalMime();
        const parsed = await parser.parse(selectedEmail.raw_message);
        setParsedHtmlBody(parsed.html || "");
        setParsedTextBody(parsed.text || "");
      } catch (err) {
        console.error("PostalMime Error:", err);
      }
    };
    parse();
  }, [selectedEmail?.raw_message]);

  const htmlBody = useMemo(() => {
    if (!selectedEmail) return "";
    if (selectedEmail.html_body) return selectedEmail.html_body;
    if (parsedHtmlBody) return parsedHtmlBody;
    if (looksLikeHtml(rawBody)) return rawBody;
    return "";
  }, [selectedEmail, parsedHtmlBody, rawBody]);

  const textBody = useMemo(() => {
    if (!selectedEmail) return "";
    if (selectedEmail.text_body) return selectedEmail.text_body;
    if (parsedTextBody) return parsedTextBody;
    if (!htmlBody) return rawBody;
    return "";
  }, [selectedEmail, parsedTextBody, htmlBody, rawBody]);

  const headers = useMemo(
    () => parseHeaders(selectedEmail?.raw_message ?? ""),
    [selectedEmail],
  );
  const headerDate = useMemo(() => getHeaderValue(headers, "Date"), [headers]);
  const htmlDocument = useMemo(() => buildHtmlDocument(htmlBody), [htmlBody]);

  // Update iframe height whenever active tab changes to HTML,
  // or dev preview changes, or document updates.
  useEffect(() => {
    if (activeTab === "html") {
      const timer = window.setTimeout(updateIframeHeight, 150);
      return () => window.clearTimeout(timer);
    }
  }, [htmlDocument, activeTab, devicePreview, updateIframeHeight]);

  const emailSize = useMemo(
    () => formatBytes(new Blob([selectedEmail?.raw_message ?? ""]).size),
    [selectedEmail],
  );

  const smtpConfig = useMemo(
    () => ({
      host: SMTP_HOST,
      port: SMTP_PORT,
      username: selectedProject?.smtp_user ?? "",
      password: selectedProject?.smtp_pass ?? "",
    }),
    [selectedProject],
  );

  const previewWidth =
    devicePreview === "mobile"
      ? 375
      : devicePreview === "tablet"
        ? 768
        : "100%";

  return (
    <div className="app-shell" data-panel={mobilePanel}>
      <aside className="panel sidebar">
        <div className="panel-header">
          <div className="brand">
            <div className="brand-mark"></div>
            <div>
              <p className="brand-title">MailSandbox</p>
              <p className="brand-sub">Self-hosted email inspection</p>
            </div>
          </div>
          <button
            className="icon-btn"
            onClick={loadProjects}
            aria-label="Refresh"
          >
            Refresh
          </button>
        </div>
        <div className="panel-body">
          <div className="sidebar-section">
            <div className="section-header">
              <h3>Projects</h3>
              <span className="muted">{projects.length}</span>
            </div>
            <form className="new-project" onSubmit={handleCreateProject}>
              <input
                value={newProjectName}
                onChange={(event) => setNewProjectName(event.target.value)}
                placeholder="New project name"
                aria-label="Project name"
              />
              <button
                type="submit"
                className="primary-btn"
                disabled={creatingProject}
              >
                {creatingProject ? "Creating..." : "Create"}
              </button>
            </form>
            <div className="project-list">
              {projectsLoading ? (
                <div className="skeleton-stack">
                  {Array.from({ length: 4 }).map((_, index) => (
                    <div key={index} className="skeleton-card"></div>
                  ))}
                </div>
              ) : (
                projects.map((project, index) => {
                  const unread = unreadCounts[project.id] ?? 0;
                  return (
                    <div
                      key={project.id}
                      className={`project-item ${
                        project.id === selectedProjectId ? "active" : ""
                      }`}
                      style={{ "--i": index } as CSSProperties}
                      onClick={() => setSelectedProjectId(project.id)}
                      role="button"
                      tabIndex={0}
                    >
                      <div>
                        <p className="project-name">{project.name}</p>
                        <p className="project-meta">SMTP {project.smtp_user}</p>
                      </div>
                      <div className="project-actions">
                        {unread > 0 ? (
                          <span className="badge">{unread}</span>
                        ) : (
                          <span className="badge muted">0</span>
                        )}
                        <button
                          className="icon-btn subtle"
                          onClick={(event) => {
                            event.stopPropagation();
                            handleDeleteProject(project.id);
                          }}
                          aria-label="Delete project"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
          <div className="sidebar-section">
            <button
              className="section-toggle"
              onClick={() => setSmtpExpanded((prev) => !prev)}
            >
              SMTP credentials
              <span className={`chevron ${smtpExpanded ? "open" : ""}`}></span>
            </button>
            {selectedProject ? (
              <div className={`smtp-card ${smtpExpanded ? "open" : ""}`}>
                <div className="smtp-field">
                  <span>Host</span>
                  <div className="smtp-value">
                    <code>{smtpConfig.host}</code>
                    <button
                      className="icon-btn"
                      onClick={() => copyToClipboard(smtpConfig.host, "Host")}
                    >
                      Copy
                    </button>
                  </div>
                </div>
                <div className="smtp-field">
                  <span>Port</span>
                  <div className="smtp-value">
                    <code>{smtpConfig.port}</code>
                    <button
                      className="icon-btn"
                      onClick={() => copyToClipboard(smtpConfig.port, "Port")}
                    >
                      Copy
                    </button>
                  </div>
                </div>
                <div className="smtp-field">
                  <span>Username</span>
                  <div className="smtp-value">
                    <code>{smtpConfig.username}</code>
                    <button
                      className="icon-btn"
                      onClick={() =>
                        copyToClipboard(smtpConfig.username, "Username")
                      }
                    >
                      Copy
                    </button>
                  </div>
                </div>
                <div className="smtp-field">
                  <span>Password</span>
                  <div className="smtp-value">
                    <code>{showPassword ? smtpConfig.password : "••••••"}</code>
                    <button
                      className="icon-btn"
                      onClick={() => setShowPassword((prev) => !prev)}
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                    <button
                      className="icon-btn"
                      onClick={() =>
                        copyToClipboard(smtpConfig.password, "Password")
                      }
                    >
                      Copy
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="empty-hint">
                Select a project to view credentials.
              </div>
            )}
          </div>
        </div>
      </aside>

      <section className="panel list-panel">
        <div className="panel-header">
          <div className="mobile-nav">
            <button
              className="back-btn"
              onClick={() => setMobilePanel("projects")}
            >
              Back to projects
            </button>
          </div>
          <div className="panel-title">
            <h2>{selectedProject?.name ?? "Inbox"}</h2>
            <span className="muted">
              {emails.length} email{emails.length === 1 ? "" : "s"}
            </span>
          </div>
          <div className="panel-actions">
            <button
              className="secondary-btn"
              onClick={handleClearInbox}
              disabled={!selectedProjectId || emails.length === 0}
            >
              Clear all
            </button>
          </div>
        </div>
        <div className="panel-body">
          {selectedProject ? (
            <>
              <div className="banner">
                <div>
                  <p className="banner-title">How to connect</p>
                  <p className="banner-sub">
                    Use these SMTP settings in your app or local dev server.
                  </p>
                </div>
                <div className="banner-grid">
                  <div className="banner-item">
                    <span>Host</span>
                    <button
                      className="ghost-btn"
                      onClick={() => copyToClipboard(smtpConfig.host, "Host")}
                    >
                      {smtpConfig.host}
                    </button>
                  </div>
                  <div className="banner-item">
                    <span>Port</span>
                    <button
                      className="ghost-btn"
                      onClick={() => copyToClipboard(smtpConfig.port, "Port")}
                    >
                      {smtpConfig.port}
                    </button>
                  </div>
                  <div className="banner-item">
                    <span>User</span>
                    <button
                      className="ghost-btn"
                      onClick={() =>
                        copyToClipboard(smtpConfig.username, "Username")
                      }
                    >
                      {smtpConfig.username}
                    </button>
                  </div>
                  <div className="banner-item">
                    <span>Pass</span>
                    <button
                      className="ghost-btn"
                      onClick={() =>
                        copyToClipboard(smtpConfig.password, "Password")
                      }
                    >
                      {showPassword ? smtpConfig.password : "••••••"}
                    </button>
                  </div>
                </div>
                <button
                  className="secondary-btn"
                  onClick={handleVerifySmtpUser}
                >
                  Verify SMTP user
                </button>
              </div>

              {emailsLoading ? (
                <div className="skeleton-stack">
                  {Array.from({ length: 6 }).map((_, index) => (
                    <div key={index} className="skeleton-card"></div>
                  ))}
                </div>
              ) : emails.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-illustration"></div>
                  <h3>No emails yet</h3>
                  <p>
                    Send a test email using the SMTP credentials and it will
                    show up here.
                  </p>
                </div>
              ) : (
                <div className="email-list">
                  {emails.map((email, index) => (
                    <div
                      key={email.id}
                      className={`email-item ${
                        email.id === selectedEmailId ? "active" : ""
                      }`}
                      style={{ "--i": index } as CSSProperties}
                      onClick={() => openEmail(email)}
                      role="button"
                      tabIndex={0}
                    >
                      <div className="email-item-top">
                        <div className="email-sender">
                          <span
                            className={`unread-dot ${
                              email.is_read ? "read" : ""
                            }`}
                          ></span>
                          <span>{email.mail_from || "Unknown sender"}</span>
                        </div>
                        <span className="email-time">
                          {formatRelativeTime(email.received_at)}
                        </span>
                      </div>
                      <p className="email-subject">
                        {email.subject || "(no subject)"}
                      </p>
                      <p className="email-to">
                        To: {email.rcpt_to || "Unknown"}
                      </p>
                      <button
                        className="icon-btn list-delete"
                        onClick={(event) => {
                          event.stopPropagation();
                          handleDeleteEmail(email.id);
                        }}
                        aria-label="Delete email"
                      >
                        Delete
                      </button>
                    </div>
                  ))}

                  {emailTotalPages > 1 && (
                    <div className="pagination">
                      <button
                        className="icon-btn"
                        onClick={() =>
                          selectedProjectId &&
                          loadEmails(selectedProjectId, {
                            targetPage: emailPage - 1,
                          })
                        }
                        disabled={emailPage <= 1}
                      >
                        Previous
                      </button>
                      <span className="muted">
                        Page {emailPage} of {emailTotalPages}
                      </span>
                      <button
                        className="icon-btn"
                        onClick={() =>
                          selectedProjectId &&
                          loadEmails(selectedProjectId, {
                            targetPage: emailPage + 1,
                          })
                        }
                        disabled={emailPage >= emailTotalPages}
                      >
                        Next
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="empty-state">
              <div className="empty-illustration"></div>
              <h3>Create a project to start</h3>
              <p>New inboxes appear in the sidebar. Select one to begin.</p>
            </div>
          )}
        </div>
      </section>

      <section className="panel preview-panel">
        <div className="panel-header">
          <div className="mobile-nav">
            <button className="back-btn" onClick={() => setMobilePanel("list")}>
              Back to inbox
            </button>
          </div>
          <div className="panel-title">
            <h2>Email preview</h2>
            <span className="muted">
              {selectedEmail
                ? selectedEmail.subject || "Untitled"
                : "Select an email"}
            </span>
          </div>
          <div className="panel-actions">
            {selectedEmail ? (
              <button
                className="secondary-btn danger"
                onClick={() => handleDeleteEmail(selectedEmail.id)}
              >
                Delete
              </button>
            ) : null}
          </div>
        </div>
        <div className="panel-body preview-body">
          {previewLoading ? (
            <div className="skeleton-stack">
              {Array.from({ length: 5 }).map((_, index) => (
                <div key={index} className="skeleton-card"></div>
              ))}
            </div>
          ) : selectedEmail ? (
            <>
              <div className="email-meta">
                <div className="meta-item">
                  <span>From</span>
                  <strong>{selectedEmail.mail_from || "Unknown"}</strong>
                </div>
                <div className="meta-item">
                  <span>To</span>
                  <strong>{selectedEmail.rcpt_to || "Unknown"}</strong>
                </div>
                <div className="meta-item">
                  <span>Subject</span>
                  <strong>{selectedEmail.subject || "(no subject)"}</strong>
                </div>
                <div className="meta-item">
                  <span>Date</span>
                  <strong>
                    {formatDateTime(headerDate || selectedEmail.received_at)}
                  </strong>
                </div>
                <div className="meta-item">
                  <span>Size</span>
                  <strong>{emailSize}</strong>
                </div>
              </div>
              <div className="tabs">
                {(
                  [
                    { key: "html", label: "HTML Preview" },
                    { key: "text", label: "Plain Text" },
                    { key: "headers", label: "Raw Headers" },
                    { key: "source", label: "Source" },
                  ] as Array<{ key: PreviewTab; label: string }>
                ).map((tab) => (
                  <button
                    key={tab.key}
                    className={`tab ${activeTab === tab.key ? "active" : ""}`}
                    onClick={() => setActiveTab(tab.key)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="tab-panel">
                {activeTab === "html" && (
                  <>
                    <div className="device-toolbar">
                      <span>Device preview</span>
                      <div className="device-buttons">
                        {(
                          [
                            { key: "mobile", label: "Mobile 375px" },
                            { key: "tablet", label: "Tablet 768px" },
                            { key: "desktop", label: "Desktop" },
                          ] as Array<{ key: DevicePreview; label: string }>
                        ).map((option) => (
                          <button
                            key={option.key}
                            className={`device-btn ${
                              devicePreview === option.key ? "active" : ""
                            }`}
                            onClick={() => setDevicePreview(option.key)}
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="iframe-shell">
                      <div
                        className="iframe-frame"
                        style={{ width: previewWidth }}
                      >
                        <iframe
                          ref={iframeRef}
                          title="HTML email  preview"
                          sandbox="allow-same-origin"
                          srcDoc={htmlDocument}
                          style={{ minHeight: "600px", height: iframeHeight }}
                          onLoad={updateIframeHeight}
                          scrolling="no"
                        />
                      </div>
                    </div>
                  </>
                )}
                {activeTab === "text" && (
                  <pre className="code-block">
                    {textBody || "No text content."}
                  </pre>
                )}
                {activeTab === "headers" && (
                  <div className="headers-table">
                    {headers.length === 0 ? (
                      <p className="muted">No headers parsed.</p>
                    ) : (
                      headers.map((header) => (
                        <div
                          key={`${header.key}-${header.value}`}
                          className="header-row"
                        >
                          <span>{header.key}</span>
                          <span>{header.value || "-"}</span>
                        </div>
                      ))
                    )}
                  </div>
                )}
                {activeTab === "source" && (
                  <pre className="code-block">
                    
                    {htmlBody || "No HTML source."}
                  </pre>
                )}
              </div>
            </>
          ) : (
            <div className="empty-state">
              <div className="empty-illustration"></div>
              <h3>Select an email to inspect</h3>
              <p>Choose an email from the inbox list to view its content.</p>
            </div>
          )}
        </div>
      </section>

      <div className="toast-stack">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast ${toast.tone}`}>
            {toast.message}
          </div>
        ))}
      </div>
    </div>
  );
}

export default App;
