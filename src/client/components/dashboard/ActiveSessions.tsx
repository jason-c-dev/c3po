import { useNavigate } from "react-router-dom";
import type { ActiveSession, ClaudeInstance } from "../../api/client";

// ---- Helpers --------------------------------------------------------------

function formatDuration(startedAt: string): string {
  const now = Date.now();
  const start = new Date(startedAt).getTime();
  const diffMs = now - start;

  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  if (hours < 24) return `${hours}h ${remainingMinutes}m`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h`;
}

function truncateId(id: string, len = 8): string {
  if (id.length <= len) return id;
  return id.slice(0, len) + "...";
}

function findInstanceForSession(
  session: ActiveSession,
  instances: ClaudeInstance[],
): ClaudeInstance | undefined {
  let best: ClaudeInstance | undefined;
  for (const inst of instances) {
    if (
      session.cwd === inst.projectPath ||
      session.cwd.startsWith(inst.projectPath + "/")
    ) {
      if (!best || inst.projectPath.length > best.projectPath.length) {
        best = inst;
      }
    }
  }
  return best;
}

function projectNameFromCwd(cwd: string): string {
  const parts = cwd.split("/");
  for (let i = parts.length - 1; i >= 0; i--) {
    if (parts[i] && !parts[i].startsWith(".")) return parts[i];
  }
  return cwd;
}

// ---- Component ------------------------------------------------------------

interface ActiveSessionsProps {
  sessions: ActiveSession[];
  instances?: ClaudeInstance[];
}

export default function ActiveSessions({
  sessions,
  instances = [],
}: ActiveSessionsProps) {
  const navigate = useNavigate();

  if (sessions.length === 0) {
    return null;
  }

  return (
    <div className="glass-card rounded-xl p-5 shadow-[0_0_15px_rgba(34,197,94,0.08)]">
      <div className="mb-4 flex items-center gap-2">
        <span className="relative flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-500" />
        </span>
        <h2 className="text-sm font-semibold text-text-primary">
          Active Sessions
        </h2>
        <span className="rounded-full bg-green-500/10 px-2 py-0.5 text-xs font-medium text-green-400">
          {sessions.length}
        </span>
      </div>

      <div className="space-y-2">
        {sessions.map((session) => {
          const matchedInstance = findInstanceForSession(session, instances);
          const displayName = matchedInstance
            ? matchedInstance.name
            : projectNameFromCwd(session.cwd);

          return (
            <button
              key={session.sessionId}
              onClick={() => {
                if (matchedInstance) {
                  navigate(`/instance/${matchedInstance.id}`);
                }
              }}
              className={`flex w-full items-center gap-4 rounded-lg border border-border-primary bg-surface-tertiary/40 px-4 py-3 text-left transition-colors ${
                matchedInstance
                  ? "cursor-pointer hover:border-border-secondary hover:bg-surface-tertiary/70"
                  : "cursor-default"
              }`}
            >
              {/* Pulse dot */}
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
              </span>

              {/* Session info */}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-text-primary">
                  {displayName}
                </p>
                <p className="truncate text-xs text-text-muted">{session.cwd}</p>
              </div>

              {/* PID */}
              <div className="text-right">
                <p className="text-xs text-text-muted">PID</p>
                <p className="text-xs font-mono text-text-secondary">
                  {session.pid}
                </p>
              </div>

              {/* Duration */}
              <div className="text-right">
                <p className="text-xs text-text-muted">Duration</p>
                <p className="text-xs font-mono text-text-secondary">
                  {formatDuration(session.startedAt)}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
