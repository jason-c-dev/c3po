import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import {
  getInstance,
  updateInstanceSettings,
  launchSession,
  focusSession,
  removeInstance,
  updateSkill,
  updateAgent,
  updateCommand,
  updateMemory,
  updateClaudeMd,
} from "../../api/client";
import MarkdownEditor from "../editors/MarkdownEditor";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useTheme } from "../../contexts/ThemeContext";

// ---------------------------------------------------------------------------
// Types – ClaudeInstance shape from the full API
// ---------------------------------------------------------------------------

interface ClaudeInstanceSkill {
  name: string;
  description: string;
  argumentHint?: string;
  filePath: string;
  content: string;
  source: string;
}

interface ClaudeInstanceAgent {
  name: string;
  title: string;
  purpose: string;
  skillsUsed: string[];
  filePath: string;
  content: string;
}

interface ClaudeInstanceCommand {
  name: string;
  slashName: string;
  description: string;
  filePath: string;
  content: string;
}

interface McpServer {
  name: string;
  type: string;
  command: string;
  args: string[];
  env?: Record<string, string>;
}

interface InstanceSession {
  sessionId: string;
  firstPrompt?: string;
  summary?: string;
  messageCount?: number;
  created: string;
  modified: string;
  gitBranch?: string;
  isSidechain?: boolean;
}

interface ActiveSession {
  pid: number;
  sessionId: string;
  cwd: string;
  startedAt: string;
  isAlive: boolean;
}

interface ClaudeInstance {
  id: string;
  name: string;
  projectPath: string;
  discoverySource: "home" | "scan" | "both";
  settings?: {
    shared?: Record<string, any>;
    local?: Record<string, any>;
    mergedPermissions: string[];
  };
  skills: ClaudeInstanceSkill[];
  agents: ClaudeInstanceAgent[];
  commands: ClaudeInstanceCommand[];
  claudeMd?: string;
  mcpServers: McpServer[];
  memory?: string;
  sessions: InstanceSession[];
  activeSessions: ActiveSession[];
}

// ---------------------------------------------------------------------------
// Tab definitions
// ---------------------------------------------------------------------------

const TABS = [
  "Overview",
  "Settings",
  "Skills",
  "Agents",
  "Commands",
  "CLAUDE.md",
  "MCP",
  "Memory",
  "Sessions",
] as const;

type TabName = (typeof TABS)[number];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function timeAgo(dateStr: string | null | undefined): string {
  if (!dateStr) return "never";
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diffMs = now - then;
  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function truncate(str: string, len: number): string {
  if (str.length <= len) return str;
  return str.slice(0, len) + "\u2026";
}

/** Simple JSON syntax highlighter returning HTML string */
function highlightJson(obj: unknown): string {
  const json = JSON.stringify(obj, null, 2);
  if (!json) return "";
  return json.replace(
    /("(?:\\.|[^"\\])*")\s*:/g,
    '<span class="text-blue-400">$1</span>:',
  )
    .replace(
      /:\s*("(?:\\.|[^"\\])*")/g,
      ': <span class="text-green-400">$1</span>',
    )
    .replace(
      /:\s*(\d+\.?\d*)/g,
      ': <span class="text-amber-400">$1</span>',
    )
    .replace(
      /:\s*(true|false)/g,
      ': <span class="text-purple-400">$1</span>',
    )
    .replace(
      /:\s*(null)/g,
      ': <span class="text-text-muted">$1</span>',
    );
}

/** Determine permission badge color by prefix/type */
function permissionColor(perm: string): string {
  const lower = perm.toLowerCase();
  if (lower.startsWith("bash") || lower.includes("bash"))
    return "bg-amber-500/20 text-amber-300 border-amber-500/30";
  if (lower.startsWith("mcp") || lower.includes("mcp"))
    return "bg-blue-500/20 text-blue-300 border-blue-500/30";
  if (lower.includes("webfetch") || lower.includes("web_fetch") || lower.includes("fetch"))
    return "bg-green-500/20 text-green-300 border-green-500/30";
  if (lower.includes("websearch") || lower.includes("web_search") || lower.includes("search"))
    return "bg-purple-500/20 text-purple-300 border-purple-500/30";
  return "bg-surface-tertiary/50 text-text-secondary border-border-secondary";
}

/** Source badge for skills */
function sourceBadgeClasses(source: string): string {
  switch (source.toLowerCase()) {
    case "local":
      return "bg-surface-tertiary/50 text-text-secondary border-border-secondary";
    case "symlink":
      return "bg-blue-500/20 text-blue-300 border-blue-500/30";
    case "marketplace":
      return "bg-purple-500/20 text-purple-300 border-purple-500/30";
    default:
      return "bg-surface-tertiary/50 text-text-secondary border-border-secondary";
  }
}

/** Discovery source badge */
function discoveryBadge(source: "home" | "scan" | "both"): {
  label: string;
  classes: string;
} {
  switch (source) {
    case "home":
      return {
        label: "Home",
        classes: "bg-blue-500/20 text-blue-300 border-blue-500/30",
      };
    case "scan":
      return {
        label: "Scan",
        classes: "bg-amber-500/20 text-amber-300 border-amber-500/30",
      };
    case "both":
      return {
        label: "Home + Scan",
        classes: "bg-green-500/20 text-green-300 border-green-500/30",
      };
  }
}

/** Simple markdown-ish rendering: headers, bold, code blocks, paragraphs */
function renderMarkdown(md: string): React.ReactElement {
  const lines = md.split("\n");
  const elements: React.ReactElement[] = [];
  let inCodeBlock = false;
  let codeBuffer: string[] = [];
  let codeKey = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.startsWith("```")) {
      if (inCodeBlock) {
        elements.push(
          <pre
            key={`code-${codeKey++}`}
            className="my-2 overflow-x-auto rounded-lg bg-surface-primary p-3 text-sm text-text-secondary font-mono border border-border-primary"
          >
            {codeBuffer.join("\n")}
          </pre>,
        );
        codeBuffer = [];
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeBuffer.push(line);
      continue;
    }

    if (line.startsWith("### ")) {
      elements.push(
        <h3
          key={i}
          className="mt-4 mb-1 text-base font-semibold text-text-primary"
        >
          {line.slice(4)}
        </h3>,
      );
    } else if (line.startsWith("## ")) {
      elements.push(
        <h2
          key={i}
          className="mt-5 mb-1 text-lg font-bold text-text-primary"
        >
          {line.slice(3)}
        </h2>,
      );
    } else if (line.startsWith("# ")) {
      elements.push(
        <h1
          key={i}
          className="mt-6 mb-2 text-xl font-bold text-text-primary"
        >
          {line.slice(2)}
        </h1>,
      );
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      elements.push(
        <li key={i} className="ml-4 text-sm text-text-secondary list-disc">
          {line.slice(2)}
        </li>,
      );
    } else if (line.trim() === "") {
      elements.push(<div key={i} className="h-2" />);
    } else {
      elements.push(
        <p key={i} className="text-sm text-text-secondary leading-relaxed">
          {line}
        </p>,
      );
    }
  }

  // Close unclosed code block
  if (inCodeBlock && codeBuffer.length > 0) {
    elements.push(
      <pre
        key={`code-${codeKey}`}
        className="my-2 overflow-x-auto rounded-lg bg-surface-primary p-3 text-sm text-text-secondary font-mono border border-border-primary"
      >
        {codeBuffer.join("\n")}
      </pre>,
    );
  }

  return <div className="space-y-0.5">{elements}</div>;
}

// ---------------------------------------------------------------------------
// Loading skeleton
// ---------------------------------------------------------------------------

function DetailSkeleton() {
  return (
    <div className="min-h-screen bg-surface-primary p-6 space-y-6">
      {/* Header skeleton */}
      <div className="flex items-center gap-3">
        <div className="h-9 w-9 rounded-lg bg-surface-tertiary animate-pulse" />
        <div>
          <div className="h-7 w-56 rounded bg-surface-tertiary animate-pulse mb-1.5" />
          <div className="h-4 w-80 rounded bg-surface-tertiary animate-pulse" />
        </div>
      </div>
      {/* Tab bar skeleton */}
      <div className="flex gap-1">
        {Array.from({ length: 7 }).map((_, i) => (
          <div
            key={i}
            className="h-9 w-20 rounded-lg bg-surface-tertiary animate-pulse"
          />
        ))}
      </div>
      {/* Content skeleton */}
      <div className="rounded-xl border border-border-primary bg-surface-secondary p-6 space-y-4">
        <div className="h-5 w-40 rounded bg-surface-tertiary animate-pulse" />
        <div className="h-4 w-full rounded bg-surface-tertiary animate-pulse" />
        <div className="h-4 w-3/4 rounded bg-surface-tertiary animate-pulse" />
        <div className="grid grid-cols-4 gap-4 mt-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-20 rounded-lg bg-surface-tertiary animate-pulse"
            />
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Expandable Card component
// ---------------------------------------------------------------------------

function ExpandableCard({
  title,
  subtitle,
  badges,
  content,
  expanded,
  onToggle,
  editButton,
}: {
  title: string;
  subtitle?: string;
  badges?: Array<{ label: string; classes: string }>;
  content?: string;
  expanded: boolean;
  onToggle: () => void;
  editButton?: React.ReactNode;
}) {
  return (
    <div className={`glass-card rounded-xl overflow-hidden transition-all ${expanded ? "border border-accent-gold/30" : ""}`}>
      <div className="flex items-start">
        <button
          onClick={onToggle}
          className="flex flex-1 items-start gap-3 p-4 text-left hover:bg-surface-tertiary/50 transition-colors"
        >
          <svg
            className={`mt-0.5 h-4 w-4 shrink-0 text-text-muted transition-transform ${expanded ? "rotate-90" : ""}`}
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M8.25 4.5l7.5 7.5-7.5 7.5"
            />
          </svg>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-sm text-text-primary">
                {title}
              </span>
              {badges?.map((b, i) => (
                <span
                  key={i}
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${b.classes}`}
                >
                  {b.label}
                </span>
              ))}
            </div>
            {subtitle && (
              <p className="mt-0.5 text-xs text-text-secondary line-clamp-2">
                {subtitle}
              </p>
            )}
          </div>
        </button>
        {editButton && (
          <div className="p-4 shrink-0">
            {editButton}
          </div>
        )}
      </div>
      {expanded && content && (
        <div className="border-t border-border-primary bg-surface-primary p-4">
          <div className="markdown-preview prose prose-sm max-w-none">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// MCP Server Card with masked env vars
// ---------------------------------------------------------------------------

function McpServerCard({ server }: { server: McpServer }) {
  const [revealedVars, setRevealedVars] = useState<Set<string>>(new Set());

  const toggleReveal = (key: string) => {
    setRevealedVars((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const typeBadgeClasses = (() => {
    switch (server.type.toLowerCase()) {
      case "stdio":
        return "bg-blue-500/20 text-blue-300 border-blue-500/30";
      case "sse":
        return "bg-green-500/20 text-green-300 border-green-500/30";
      case "streamable-http":
        return "bg-purple-500/20 text-purple-300 border-purple-500/30";
      default:
        return "bg-surface-tertiary/50 text-text-secondary border-border-secondary";
    }
  })();

  return (
    <div className="glass-card rounded-xl p-4 space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-semibold text-sm text-text-primary">
          {server.name}
        </span>
        <span
          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${typeBadgeClasses}`}
        >
          {server.type}
        </span>
      </div>

      <div>
        <p className="text-xs text-text-muted mb-1">Command</p>
        <code className="text-sm text-text-secondary font-mono bg-surface-primary rounded px-2 py-1 inline-block">
          {server.command}
        </code>
      </div>

      {server.args.length > 0 && (
        <div>
          <p className="text-xs text-text-muted mb-1">Args</p>
          <div className="flex flex-wrap gap-1">
            {server.args.map((arg, i) => (
              <code
                key={i}
                className="text-xs text-text-secondary font-mono bg-surface-primary rounded px-1.5 py-0.5"
              >
                {arg}
              </code>
            ))}
          </div>
        </div>
      )}

      {server.env && Object.keys(server.env).length > 0 && (
        <div>
          <p className="text-xs text-text-muted mb-1">Environment Variables</p>
          <div className="space-y-1">
            {Object.entries(server.env).map(([key, value]) => (
              <div key={key} className="flex items-center gap-2">
                <code className="text-xs text-amber-300 font-mono">
                  {key}
                </code>
                <span className="text-text-muted">=</span>
                <button
                  onClick={() => toggleReveal(key)}
                  className="text-xs font-mono text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
                  title={
                    revealedVars.has(key) ? "Click to mask" : "Click to reveal"
                  }
                >
                  {revealedVars.has(key) ? value : "***"}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Edit toggle button (reused across tabs)
// ---------------------------------------------------------------------------

function EditToggleButton({
  editing,
  onToggle,
}: {
  editing: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      onClick={onToggle}
      className={`rounded-lg border px-3 py-1 text-xs font-medium transition-colors ${
        editing
          ? "border-accent-gold/50 bg-accent-gold/10 text-accent-gold hover:bg-accent-gold/20"
          : "border-border-secondary px-3 py-1 text-xs font-medium text-text-secondary hover:border-border-secondary hover:text-text-primary"
      }`}
    >
      {editing ? "Cancel" : "Edit"}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Tab content components
// ---------------------------------------------------------------------------

function OverviewTab({ instance, onRefresh }: { instance: ClaudeInstance; onRefresh?: (silent?: boolean) => void }) {
  const hasGit = instance.projectPath && !instance.projectPath.startsWith("~");
  const navigate = useNavigate();
  const [launchState, setLaunchState] = useState<"idle" | "launching" | "success">("idle");

  async function handleLaunch(resume: boolean) {
    setLaunchState("launching");
    try {
      await launchSession(instance.id, resume);
      setLaunchState("success");
      // Poll silently for the new session to appear (Claude takes a moment to start)
      if (onRefresh) {
        const poll = setInterval(() => onRefresh(true), 3000);
        setTimeout(() => clearInterval(poll), 30000);
      }
    } catch {
      setLaunchState("idle");
    }
  }

  return (
    <div className="space-y-6">
      {/* Orphaned notice */}
      {(instance as any).isOrphaned && (
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 flex items-start gap-3">
          <span className="text-amber-400 text-lg mt-0.5">?</span>
          <div className="flex-1">
            <p className="text-sm font-medium text-amber-300">Orphaned reference</p>
            <p className="text-xs text-text-secondary mt-1">
              It appears Claude was launched in this directory but it has no <code className="text-text-primary">.claude/</code> directory,
              no <code className="text-text-primary">CLAUDE.md</code>, no sessions on disk, and no artifacts.
              This is likely from a one-off session that was started and closed without any real work.
            </p>
            <button
              onClick={async () => {
                if (!confirm(`Remove orphaned reference for "${instance.name}"? This deletes the entry from ~/.claude/projects/ but does not touch your project files.`)) return;
                try {
                  await removeInstance(instance.id);
                  navigate('/');
                } catch (err) {
                  alert(err instanceof Error ? err.message : 'Failed to remove');
                }
              }}
              className="mt-3 rounded-lg border border-amber-500/30 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/10 transition-colors"
            >
              Remove orphaned reference
            </button>
          </div>
        </div>
      )}

      {/* Project info */}
      <div className="rounded-xl border border-border-primary bg-surface-secondary p-5 space-y-3">
        <h3 className="text-sm font-semibold text-text-secondary">Project Info</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <p className="text-xs text-text-muted">Project Path</p>
            <p className="text-sm text-text-primary font-mono mt-0.5">
              {instance.projectPath}
            </p>
          </div>
          <div>
            <p className="text-xs text-text-muted">Discovery Source</p>
            <div className="mt-1">
              {(() => {
                const badge = discoveryBadge(instance.discoverySource);
                return (
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${badge.classes}`}
                  >
                    {badge.label}
                  </span>
                );
              })()}
            </div>
          </div>
        </div>
        {hasGit && (
          <div>
            <p className="text-xs text-text-muted">Git Repository</p>
            <p className="text-sm text-blue-400 font-mono mt-0.5">
              {instance.projectPath}
            </p>
          </div>
        )}
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="glass-card rounded-xl p-5">
          <p className="text-sm font-medium text-text-secondary">Skills</p>
          <p className="mt-1 text-2xl font-bold text-purple-400">
            {instance.skills.length}
          </p>
        </div>
        <div className="glass-card rounded-xl p-5">
          <p className="text-sm font-medium text-text-secondary">Agents</p>
          <p className="mt-1 text-2xl font-bold text-blue-400">
            {instance.agents.length}
          </p>
        </div>
        <div className="glass-card rounded-xl p-5">
          <p className="text-sm font-medium text-text-secondary">Commands</p>
          <p className="mt-1 text-2xl font-bold text-green-400">
            {instance.commands.length}
          </p>
        </div>
        <div className="glass-card rounded-xl p-5">
          <p className="text-sm font-medium text-text-secondary">Sessions</p>
          <p className="mt-1 text-2xl font-bold text-amber-400">
            {instance.sessions.length}
          </p>
        </div>
      </div>

      {/* Active Sessions Section */}
      {instance.activeSessions.length > 0 ? (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-text-secondary">Active Sessions</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {instance.activeSessions.map((session) => (
              <div
                key={session.sessionId}
                className="rounded-xl border border-green-500/20 bg-green-500/5 p-4 space-y-3"
              >
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-500" />
                  </span>
                  <span className="text-sm font-medium text-green-300 font-mono">
                    {truncate(session.sessionId, 16)}
                  </span>
                </div>
                <div className="flex items-center gap-4 text-xs text-text-secondary">
                  <span>PID {session.pid}</span>
                  <span>{timeAgo(session.startedAt)}</span>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => focusSession(instance.id)}
                    className="rounded-lg border border-green-500/30 px-3 py-1.5 text-xs font-medium text-green-300 hover:bg-green-500/10 hover:border-green-500/50 transition-colors"
                  >
                    Focus Terminal
                  </button>
                  <button
                    onClick={() =>
                      navigate(
                        `/instance/${encodeURIComponent(instance.id)}/sessions/${encodeURIComponent(session.sessionId)}`
                      )
                    }
                    className="rounded-lg border border-border-secondary px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-surface-tertiary hover:border-border-secondary transition-colors"
                  >
                    View Log
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* Launch Session Section */
        <div className="rounded-xl border border-border-primary bg-surface-secondary p-5 space-y-4">
          <h3 className="text-sm font-semibold text-text-secondary">Launch Session</h3>
          {launchState === "success" ? (
            <div className="rounded-lg border border-green-500/20 bg-green-500/5 p-3">
              <p className="text-sm text-green-300">
                Session launched — check your terminal
              </p>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <button
                onClick={() => handleLaunch(false)}
                disabled={launchState === "launching"}
                className="rounded-lg bg-accent-gold px-4 py-2 text-sm font-medium text-white hover:bg-amber-600 disabled:opacity-50 transition-colors"
              >
                {launchState === "launching" ? "Launching..." : "New Session"}
              </button>
              {instance.sessions.length > 0 && (
                <button
                  onClick={() => handleLaunch(true)}
                  disabled={launchState === "launching"}
                  className="rounded-lg border border-border-secondary px-4 py-2 text-sm font-medium text-text-secondary hover:border-border-secondary hover:text-text-primary disabled:opacity-50 transition-colors"
                >
                  {launchState === "launching" ? "Launching..." : "Resume Latest"}
                </button>
              )}
            </div>
          )}
          <p className="text-xs text-text-muted">
            Opens Claude Code in a new terminal window at this project's directory.
          </p>
        </div>
      )}
    </div>
  );
}

function SettingsJsonPanel({
  instanceId,
  label,
  type,
  data,
}: {
  instanceId: string;
  label: string;
  type: "shared" | "local";
  data: Record<string, any> | undefined;
}) {
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [jsonError, setJsonError] = useState<string | null>(null);

  function startEdit() {
    setEditValue(JSON.stringify(data ?? {}, null, 2));
    setJsonError(null);
    setFeedback(null);
    setEditing(true);
  }

  function cancelEdit() {
    setEditing(false);
    setJsonError(null);
  }

  async function handleSave() {
    try {
      JSON.parse(editValue);
    } catch {
      setJsonError("Invalid JSON — please fix syntax errors before saving");
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await updateInstanceSettings(instanceId, type, JSON.parse(editValue));
      setFeedback({ ok: true, msg: "Settings saved" });
      setEditing(false);
    } catch (err) {
      setFeedback({ ok: false, msg: err instanceof Error ? err.message : "Save failed" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-xl border border-border-primary bg-surface-secondary p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-text-secondary">{label}</h3>
        {!editing && (
          <button
            onClick={startEdit}
            className="rounded-lg border border-border-secondary px-3 py-1 text-xs font-medium text-text-secondary hover:border-border-secondary hover:text-text-primary"
          >
            Edit
          </button>
        )}
      </div>

      {editing ? (
        <div className="space-y-3">
          <textarea
            value={editValue}
            onChange={(e) => {
              setEditValue(e.target.value);
              setJsonError(null);
            }}
            className="w-full h-64 rounded-lg bg-surface-primary border border-border-primary p-4 text-sm font-mono text-text-secondary focus:border-accent-gold focus:outline-none resize-y"
            spellCheck={false}
          />
          {jsonError && (
            <p className="text-xs text-red-400">{jsonError}</p>
          )}
          <div className="flex items-center gap-2">
            <button
              onClick={handleSave}
              disabled={saving}
              className="rounded-lg bg-accent-gold px-4 py-1.5 text-xs font-medium text-white hover:bg-amber-600 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save"}
            </button>
            <button
              onClick={cancelEdit}
              className="rounded-lg border border-border-secondary px-4 py-1.5 text-xs font-medium text-text-secondary hover:text-text-primary"
            >
              Cancel
            </button>
            {feedback && (
              <span className={`text-xs ${feedback.ok ? "text-green-400" : "text-red-400"}`}>
                {feedback.msg}
              </span>
            )}
          </div>
        </div>
      ) : data && Object.keys(data).length > 0 ? (
        <pre
          className="overflow-x-auto rounded-lg bg-surface-primary p-4 text-sm font-mono leading-relaxed border border-border-primary"
          dangerouslySetInnerHTML={{ __html: highlightJson(data) }}
        />
      ) : (
        <div className="py-4 text-center">
          <p className="text-sm text-text-muted">No {label.toLowerCase()} configured</p>
          <button
            onClick={startEdit}
            className="mt-2 text-xs text-accent-gold hover:text-amber-400"
          >
            Create settings
          </button>
        </div>
      )}
    </div>
  );
}

function SettingsTab({ instance }: { instance: ClaudeInstance }) {
  const [settingsTab, setSettingsTab] = useState<"shared" | "local" | "permissions">("shared");

  const permissions = instance.settings?.mergedPermissions ?? [];

  return (
    <div className="space-y-4">
      {/* Settings sub-tabs */}
      <div className="flex gap-1 rounded-lg bg-surface-secondary p-1 border border-border-primary">
        {(["shared", "local", "permissions"] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setSettingsTab(tab)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              settingsTab === tab
                ? "bg-surface-tertiary text-text-primary"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </div>

      {settingsTab === "shared" && (
        <SettingsJsonPanel
          instanceId={instance.id}
          label="Shared Settings"
          type="shared"
          data={instance.settings?.shared}
        />
      )}

      {settingsTab === "local" && (
        <SettingsJsonPanel
          instanceId={instance.id}
          label="Local Settings"
          type="local"
          data={instance.settings?.local}
        />
      )}

      {settingsTab === "permissions" && (
        <div className="rounded-xl border border-border-primary bg-surface-secondary p-4">
          <h3 className="text-sm font-semibold text-text-secondary mb-3">
            Merged Permissions
          </h3>
          {permissions.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {permissions.map((perm, i) => (
                <span
                  key={i}
                  className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${permissionColor(perm)}`}
                >
                  {perm}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-sm text-text-muted py-4 text-center">
              No permissions configured
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function SkillsTab({ instance, onRefresh }: { instance: ClaudeInstance; onRefresh?: () => void }) {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editContent, setEditContent] = useState("");
  const [saving, setSaving] = useState(false);

  function startEditing(index: number) {
    setEditingIndex(index);
    setEditContent(instance.skills[index].content);
    setExpandedIndex(index);
  }

  function cancelEditing() {
    setEditingIndex(null);
    setEditContent("");
  }

  async function handleSave() {
    if (editingIndex === null) return;
    const skill = instance.skills[editingIndex];
    setSaving(true);
    try {
      await updateSkill(instance.id, skill.name, editContent);
      setEditingIndex(null);
      setEditContent("");
      if (onRefresh) onRefresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  if (instance.skills.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-surface-tertiary p-4 mb-3">
          <svg
            className="h-8 w-8 text-text-muted"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z"
            />
          </svg>
        </div>
        <p className="text-sm text-text-secondary">No skills configured</p>
        <p className="text-xs text-text-muted mt-1">
          Skills extend Claude's capabilities with custom prompts
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {instance.skills.map((skill, i) => (
        <div key={i}>
          <ExpandableCard
            title={skill.name}
            subtitle={skill.description}
            badges={[
              {
                label: skill.source,
                classes: sourceBadgeClasses(skill.source),
              },
            ]}
            content={editingIndex === i ? undefined : skill.content}
            expanded={expandedIndex === i}
            onToggle={() =>
              setExpandedIndex(expandedIndex === i ? null : i)
            }
            editButton={
              <EditToggleButton
                editing={editingIndex === i}
                onToggle={() => editingIndex === i ? cancelEditing() : startEditing(i)}
              />
            }
          />
          {editingIndex === i && expandedIndex === i && (
            <div className="border border-accent-gold/20 border-t-0 rounded-b-xl bg-surface-primary p-4">
              <MarkdownEditor
                content={editContent}
                onChange={setEditContent}
                onSave={handleSave}
                saving={saving}
              />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function AgentsTab({ instance, onRefresh }: { instance: ClaudeInstance; onRefresh?: () => void }) {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editContent, setEditContent] = useState("");
  const [saving, setSaving] = useState(false);

  function startEditing(index: number) {
    setEditingIndex(index);
    setEditContent(instance.agents[index].content);
    setExpandedIndex(index);
  }

  function cancelEditing() {
    setEditingIndex(null);
    setEditContent("");
  }

  async function handleSave() {
    if (editingIndex === null) return;
    const agent = instance.agents[editingIndex];
    setSaving(true);
    try {
      await updateAgent(instance.id, agent.name, editContent);
      setEditingIndex(null);
      setEditContent("");
      if (onRefresh) onRefresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  if (instance.agents.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-surface-tertiary p-4 mb-3">
          <svg
            className="h-8 w-8 text-text-muted"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.198l.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.971 5.971 0 00-.941-3.197m0 0A5.995 5.995 0 0012 12.75a5.995 5.995 0 00-5.058 2.772m0 0a3 3 0 00-4.681 2.72 8.986 8.986 0 003.74.477m.94-3.197a5.971 5.971 0 00-.94 3.197M15 6.75a3 3 0 11-6 0 3 3 0 016 0zm6 3a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0zm-13.5 0a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0z"
            />
          </svg>
        </div>
        <p className="text-sm text-text-secondary">No agents found</p>
        <p className="text-xs text-text-muted mt-1">
          Agents are specialized sub-agents for specific tasks
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {instance.agents.map((agent, i) => (
        <div key={i}>
          <ExpandableCard
            title={agent.title}
            subtitle={agent.purpose}
            badges={agent.skillsUsed.map((s) => ({
              label: s,
              classes: "bg-purple-500/20 text-purple-300 border-purple-500/30",
            }))}
            content={editingIndex === i ? undefined : agent.content}
            expanded={expandedIndex === i}
            onToggle={() =>
              setExpandedIndex(expandedIndex === i ? null : i)
            }
            editButton={
              <EditToggleButton
                editing={editingIndex === i}
                onToggle={() => editingIndex === i ? cancelEditing() : startEditing(i)}
              />
            }
          />
          {editingIndex === i && expandedIndex === i && (
            <div className="border border-accent-gold/20 border-t-0 rounded-b-xl bg-surface-primary p-4">
              <MarkdownEditor
                content={editContent}
                onChange={setEditContent}
                onSave={handleSave}
                saving={saving}
              />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function CommandsTab({ instance, onRefresh }: { instance: ClaudeInstance; onRefresh?: () => void }) {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editContent, setEditContent] = useState("");
  const [saving, setSaving] = useState(false);

  function startEditing(index: number) {
    setEditingIndex(index);
    setEditContent(instance.commands[index].content);
    setExpandedIndex(index);
  }

  function cancelEditing() {
    setEditingIndex(null);
    setEditContent("");
  }

  async function handleSave() {
    if (editingIndex === null) return;
    const cmd = instance.commands[editingIndex];
    setSaving(true);
    try {
      await updateCommand(instance.id, cmd.name, editContent);
      setEditingIndex(null);
      setEditContent("");
      if (onRefresh) onRefresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  if (instance.commands.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-surface-tertiary p-4 mb-3">
          <svg
            className="h-8 w-8 text-text-muted"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M6.75 7.5l3 2.25-3 2.25m4.5 0h3m-9 8.25h13.5A2.25 2.25 0 0021 18V6a2.25 2.25 0 00-2.25-2.25H5.25A2.25 2.25 0 003 6v12a2.25 2.25 0 002.25 2.25z"
            />
          </svg>
        </div>
        <p className="text-sm text-text-secondary">No commands configured</p>
        <p className="text-xs text-text-muted mt-1">
          Commands are slash-invoked custom actions
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {instance.commands.map((cmd, i) => (
        <div key={i}>
          <ExpandableCard
            title={cmd.slashName}
            subtitle={cmd.description}
            content={editingIndex === i ? undefined : cmd.content}
            expanded={expandedIndex === i}
            onToggle={() =>
              setExpandedIndex(expandedIndex === i ? null : i)
            }
            editButton={
              <EditToggleButton
                editing={editingIndex === i}
                onToggle={() => editingIndex === i ? cancelEditing() : startEditing(i)}
              />
            }
          />
          {editingIndex === i && expandedIndex === i && (
            <div className="border border-accent-gold/20 border-t-0 rounded-b-xl bg-surface-primary p-4">
              <MarkdownEditor
                content={editContent}
                onChange={setEditContent}
                onSave={handleSave}
                saving={saving}
              />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function ClaudeMdTab({ instance, onRefresh }: { instance: ClaudeInstance; onRefresh?: () => void }) {
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState("");
  const [saving, setSaving] = useState(false);

  function startEditing() {
    setEditContent(instance.claudeMd ?? "");
    setEditing(true);
  }

  function cancelEditing() {
    setEditing(false);
    setEditContent("");
  }

  async function handleSave() {
    setSaving(true);
    try {
      await updateClaudeMd(instance.id, editContent);
      setEditing(false);
      setEditContent("");
      if (onRefresh) onRefresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  if (!instance.claudeMd && !editing) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-surface-tertiary p-4 mb-3">
          <svg
            className="h-8 w-8 text-text-muted"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
            />
          </svg>
        </div>
        <p className="text-sm text-text-secondary">No CLAUDE.md file found</p>
        <p className="text-xs text-text-muted mt-1">
          CLAUDE.md provides project context and instructions for Claude
        </p>
        <button
          onClick={startEditing}
          className="mt-3 rounded-lg bg-accent-gold px-4 py-2 text-sm font-medium text-white hover:bg-amber-600 transition-colors"
        >
          Create CLAUDE.md
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-text-secondary">CLAUDE.md</h3>
        <EditToggleButton editing={editing} onToggle={() => editing ? cancelEditing() : startEditing()} />
      </div>
      {editing ? (
        <MarkdownEditor
          content={editContent}
          onChange={setEditContent}
          onSave={handleSave}
          saving={saving}
        />
      ) : (
        <div className="rounded-xl border border-border-primary bg-surface-secondary p-5">
          <div className="markdown-preview prose prose-sm max-w-none">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{instance.claudeMd!}</ReactMarkdown>
          </div>
        </div>
      )}
    </div>
  );
}

function McpTab({ instance }: { instance: ClaudeInstance }) {
  if (instance.mcpServers.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-surface-tertiary p-4 mb-3">
          <svg
            className="h-8 w-8 text-text-muted"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m9.182-5.073a4.5 4.5 0 00-6.364 0l-4.5 4.5a4.5 4.5 0 001.242 7.244"
            />
          </svg>
        </div>
        <p className="text-sm text-text-secondary">No MCP servers configured</p>
        <p className="text-xs text-text-muted mt-1">
          MCP servers extend Claude with external tool integrations
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {instance.mcpServers.map((server, i) => (
        <McpServerCard key={i} server={server} />
      ))}
    </div>
  );
}

function MemoryTab({ instance, onRefresh }: { instance: ClaudeInstance; onRefresh?: () => void }) {
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState("");
  const [saving, setSaving] = useState(false);

  function startEditing() {
    setEditContent(instance.memory ?? "");
    setEditing(true);
  }

  function cancelEditing() {
    setEditing(false);
    setEditContent("");
  }

  async function handleSave() {
    setSaving(true);
    try {
      await updateMemory(instance.id, editContent);
      setEditing(false);
      setEditContent("");
      if (onRefresh) onRefresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  if (!instance.memory && !editing) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-surface-tertiary p-4 mb-3">
          <svg
            className="h-8 w-8 text-text-muted"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 18v-5.25m0 0a6.01 6.01 0 001.5-.189m-1.5.189a6.01 6.01 0 01-1.5-.189m3.75 7.478a12.06 12.06 0 01-4.5 0m3.75 2.383a14.406 14.406 0 01-3 0M14.25 18v-.192c0-.983.658-1.823 1.508-2.316a7.5 7.5 0 10-7.517 0c.85.493 1.509 1.333 1.509 2.316V18"
            />
          </svg>
        </div>
        <p className="text-sm text-text-secondary">No memory file found</p>
        <p className="text-xs text-text-muted mt-1">
          MEMORY.md stores persistent learnings across sessions
        </p>
        <button
          onClick={startEditing}
          className="mt-3 rounded-lg bg-accent-gold px-4 py-2 text-sm font-medium text-white hover:bg-amber-600 transition-colors"
        >
          Create Memory
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-text-secondary">MEMORY.md</h3>
        <EditToggleButton editing={editing} onToggle={() => editing ? cancelEditing() : startEditing()} />
      </div>
      {editing ? (
        <MarkdownEditor
          content={editContent}
          onChange={setEditContent}
          onSave={handleSave}
          saving={saving}
        />
      ) : (
        <div className="rounded-xl border border-border-primary bg-surface-secondary p-5">
          <div className="markdown-preview prose prose-sm max-w-none">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{instance.memory!}</ReactMarkdown>
          </div>
        </div>
      )}
    </div>
  );
}

function SessionsTab({
  instance,
  instanceId,
}: {
  instance: ClaudeInstance;
  instanceId: string;
}) {
  const navigate = useNavigate();

  const sortedSessions = useMemo(() => {
    return [...instance.sessions].sort(
      (a, b) =>
        new Date(b.modified).getTime() - new Date(a.modified).getTime(),
    );
  }, [instance.sessions]);

  if (sortedSessions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-surface-tertiary p-4 mb-3">
          <svg
            className="h-8 w-8 text-text-muted"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M20.25 8.511c.884.284 1.5 1.128 1.5 2.097v4.286c0 1.136-.847 2.1-1.98 2.193-.34.027-.68.052-1.02.072v3.091l-3-3c-1.354 0-2.694-.055-4.02-.163a2.115 2.115 0 01-.825-.242m9.345-8.334a2.126 2.126 0 00-.476-.095 48.64 48.64 0 00-8.048 0c-1.131.094-1.976 1.057-1.976 2.192v4.286c0 .837.46 1.58 1.155 1.951m9.345-8.334V6.637c0-1.621-1.152-3.026-2.76-3.235A48.455 48.455 0 0011.25 3c-2.115 0-4.198.137-6.24.402-1.608.209-2.76 1.614-2.76 3.235v6.226c0 1.621 1.152 3.026 2.76 3.235.577.075 1.157.14 1.74.194V21l4.155-4.155"
            />
          </svg>
        </div>
        <p className="text-sm text-text-secondary">No sessions recorded</p>
        <p className="text-xs text-text-muted mt-1">
          Sessions will appear here after Claude is used in this project
        </p>
      </div>
    );
  }

  const activeSessionIds = new Set(
    instance.activeSessions.filter((s) => s.isAlive).map((s) => s.sessionId),
  );

  return (
    <div className="space-y-2">
      {sortedSessions.map((session) => {
        // Active if PID matches OR if modified very recently (within 5 min)
        const recentlyModified = session.modified &&
          (Date.now() - new Date(session.modified).getTime()) < 5 * 60 * 1000;
        const isActive = activeSessionIds.has(session.sessionId) || recentlyModified;

        return (
          <button
            key={session.sessionId}
            onClick={() =>
              navigate(
                `/instance/${instanceId}/sessions/${session.sessionId}`,
              )
            }
            className="flex w-full items-center gap-4 rounded-xl border border-border-secondary bg-surface-secondary px-4 py-3 text-left transition-colors hover:border-border-secondary hover:bg-surface-tertiary/70"
          >
            {/* Active indicator */}
            <span className="flex h-2.5 w-2.5 shrink-0">
              {isActive ? (
                <span className="relative flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-500" />
                </span>
              ) : (
                <span className="inline-flex h-2.5 w-2.5 rounded-full bg-text-muted" />
              )}
            </span>

            {/* Session ID + prompt */}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium font-mono text-text-primary">
                  {truncate(session.sessionId, 12)}
                </span>
                {session.isSidechain && (
                  <span className="inline-flex items-center rounded-full border border-yellow-500/30 bg-yellow-500/20 px-1.5 py-0.5 text-[10px] font-medium text-yellow-300">
                    sidechain
                  </span>
                )}
                {session.gitBranch && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-border-secondary bg-surface-tertiary px-1.5 py-0.5 text-[10px] font-mono text-text-secondary">
                    <svg
                      className="h-2.5 w-2.5"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={2}
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m9.182-5.073a4.5 4.5 0 00-6.364 0l-4.5 4.5a4.5 4.5 0 001.242 7.244"
                      />
                    </svg>
                    {truncate(session.gitBranch, 20)}
                  </span>
                )}
              </div>
              {session.firstPrompt && (
                <p className="mt-0.5 text-xs text-text-secondary line-clamp-1">
                  {truncate(session.firstPrompt, 80)}
                </p>
              )}
            </div>

            {/* Message count */}
            {session.messageCount !== undefined && (
              <div className="text-right shrink-0">
                <p className="text-[10px] text-text-muted uppercase tracking-wider">
                  Messages
                </p>
                <p className="text-xs font-mono text-text-secondary">
                  {session.messageCount}
                </p>
              </div>
            )}

            {/* Dates */}
            <div className="text-right shrink-0 hidden sm:block">
              <p className="text-[10px] text-text-muted uppercase tracking-wider">
                Modified
              </p>
              <p className="text-xs text-text-secondary">
                {timeAgo(session.modified)}
              </p>
            </div>
            <div className="text-right shrink-0 hidden md:block">
              <p className="text-[10px] text-text-muted uppercase tracking-wider">
                Created
              </p>
              <p className="text-xs text-text-secondary">
                {formatDate(session.created)}
              </p>
            </div>

            {/* Chevron */}
            <svg
              className="h-4 w-4 shrink-0 text-text-muted"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={2}
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M8.25 4.5l7.5 7.5-7.5 7.5"
              />
            </svg>
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main InstanceDetail component
// ---------------------------------------------------------------------------

export default function InstanceDetail() {
  const { id } = useParams<{ id: string }>();
  const [instance, setInstance] = useState<ClaudeInstance | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabName>("Overview");

  // useTheme is imported but consumed by MarkdownEditor children — keep available
  useTheme();

  const fetchData = useCallback(async (silent = false) => {
    if (!id) return;
    try {
      if (!silent) setLoading(true);
      setError(null);
      const data = await getInstance(id, silent);
      setInstance(data as unknown as ClaudeInstance);
    } catch (err) {
      if (!silent) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load instance details",
        );
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [id]);

  const handleRefresh = useCallback(() => {
    fetchData(true);
  }, [fetchData]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Loading
  if (loading) return <DetailSkeleton />;

  // Error
  if (error) {
    return (
      <div className="min-h-screen bg-surface-primary p-6">
        <div className="mx-auto max-w-4xl">
          <div className="flex flex-col items-center justify-center py-20">
            <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-8 text-center">
              <svg
                className="mx-auto h-10 w-10 text-red-400 mb-3"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.5}
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
                />
              </svg>
              <h2 className="text-lg font-semibold text-red-400">
                Failed to load instance
              </h2>
              <p className="mt-2 text-sm text-text-secondary">{error}</p>
              <div className="mt-4 flex items-center justify-center gap-3">
                <button
                  onClick={() => fetchData()}
                  className="rounded-lg bg-red-500/20 px-4 py-2 text-sm font-medium text-red-300 hover:bg-red-500/30 transition-colors"
                >
                  Retry
                </button>
                <Link
                  to="/"
                  className="rounded-lg bg-surface-tertiary px-4 py-2 text-sm text-text-secondary hover:bg-surface-secondary transition-colors"
                >
                  Back to Dashboard
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!instance) return null;

  const discoveryBdg = discoveryBadge(instance.discoverySource);
  const hasActiveSessions =
    instance.activeSessions?.some((s) => s.isAlive) ?? false;

  return (
    <div className="min-h-screen bg-surface-primary">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {/* ---- Header ---- */}
        <div className="flex items-center gap-3 mb-6">
          <Link
            to="/"
            className="rounded-lg p-2 text-text-secondary hover:bg-surface-tertiary hover:text-text-primary transition-colors"
            title="Back to Dashboard"
          >
            <svg
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18"
              />
            </svg>
          </Link>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-text-primary truncate">
                {instance.name}
              </h1>
              <span
                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium shrink-0 ${discoveryBdg.classes}`}
              >
                {discoveryBdg.label}
              </span>
              {hasActiveSessions && (
                <span className="relative flex h-3 w-3 shrink-0" title="Active session">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
                  <span className="relative inline-flex h-3 w-3 rounded-full bg-green-500" />
                </span>
              )}
            </div>
            <p
              className="mt-0.5 text-sm text-text-secondary font-mono truncate"
              title={instance.projectPath}
            >
              {instance.projectPath}
            </p>
          </div>
        </div>

        {/* ---- Tab Bar ---- */}
        <div className="mb-6 -mx-4 px-4 overflow-x-auto scrollbar-none">
          <div className="flex gap-1 min-w-max border-b border-border-primary">
            {TABS.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`relative px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  activeTab === tab
                    ? "text-text-primary"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                {tab}
                {activeTab === tab && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-accent-gold rounded-full" />
                )}
              </button>
            ))}
          </div>
        </div>

        {/* ---- Tab Content ---- */}
        <div className="pb-12">
          {activeTab === "Overview" && <OverviewTab instance={instance} onRefresh={fetchData} />}
          {activeTab === "Settings" && <SettingsTab instance={instance} />}
          {activeTab === "Skills" && <SkillsTab instance={instance} onRefresh={handleRefresh} />}
          {activeTab === "Agents" && <AgentsTab instance={instance} onRefresh={handleRefresh} />}
          {activeTab === "Commands" && <CommandsTab instance={instance} onRefresh={handleRefresh} />}
          {activeTab === "CLAUDE.md" && <ClaudeMdTab instance={instance} onRefresh={handleRefresh} />}
          {activeTab === "MCP" && <McpTab instance={instance} />}
          {activeTab === "Memory" && <MemoryTab instance={instance} onRefresh={handleRefresh} />}
          {activeTab === "Sessions" && (
            <SessionsTab instance={instance} instanceId={id!} />
          )}
        </div>
      </div>
    </div>
  );
}
