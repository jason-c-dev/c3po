import { useNavigate } from "react-router-dom";
import type { ClaudeInstance } from "../../api/client";

// ---- Helpers --------------------------------------------------------------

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
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

function truncatePath(path: string, maxLen = 35): string {
  if (path.length <= maxLen) return path;
  return "..." + path.slice(path.length - maxLen + 3);
}

// ---- Badge ----------------------------------------------------------------

interface BadgeProps {
  label: string;
  count: number;
  color: string;
  bgColor: string;
}

function Badge({ label, count, color, bgColor }: BadgeProps) {
  if (count === 0) return null;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${color} ${bgColor}`}
    >
      {count} {label}
    </span>
  );
}

// ---- InstanceCard Component -----------------------------------------------

interface InstanceCardProps {
  instance: ClaudeInstance;
}

export default function InstanceCard({ instance }: InstanceCardProps) {
  const navigate = useNavigate();
  const hasActive = instance.activeSessions.length > 0;
  const isOrphaned = (instance as any).isOrphaned;
  const lastModified = instance.sessions[0]?.modified ?? null;

  return (
    <button
      onClick={() => navigate(`/instance/${instance.id}`)}
      className={`group flex h-full w-full flex-col rounded-lg px-4 py-3 text-left transition-all duration-200 hover:-translate-y-0.5 ${
        isOrphaned
          ? "border border-amber-500/20 bg-amber-500/5 hover:border-amber-500/30"
          : "glass-card hover:shadow-lg hover:shadow-amber-500/5"
      }`}
    >
      {/* Header row */}
      <div className="flex items-start justify-between">
        <div className="min-w-0 flex-1">
          <h3 className={`truncate text-sm font-semibold ${isOrphaned ? "text-text-secondary italic" : "text-text-primary group-hover:text-accent-gold"}`}>
            {instance.name}
          </h3>
          <p
            className="mt-0.5 truncate text-xs text-text-muted"
            title={instance.projectPath}
          >
            {truncatePath(instance.projectPath)}
          </p>
        </div>

        {/* Status indicator */}
        <span className="relative ml-2 mt-1 flex h-2.5 w-2.5 shrink-0">
          {hasActive ? (
            <>
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-500" />
            </>
          ) : isOrphaned ? (
            <>
              <span className="absolute inline-flex h-full w-full animate-pulse rounded-full bg-amber-400 opacity-50" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-500" />
            </>
          ) : (
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-text-muted" />
          )}
        </span>
      </div>

      {/* Badges or orphaned label */}
      {isOrphaned ? (
        <div className="mt-3">
          <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-amber-400 bg-amber-500/10">
            orphaned
          </span>
        </div>
      ) : (
        <div className="mt-3 flex gap-1.5 overflow-hidden">
          <Badge
            label="skills"
            count={instance.skills.length}
            color="text-purple-300"
            bgColor="bg-purple-500/10"
          />
          <Badge
            label="agents"
            count={instance.agents.length}
            color="text-blue-300"
            bgColor="bg-blue-500/10"
          />
          <Badge
            label="cmds"
            count={instance.commands.length}
            color="text-green-300"
            bgColor="bg-green-500/10"
          />
          <Badge
            label="MCP"
            count={instance.mcpServers.length}
            color="text-amber-300"
            bgColor="bg-amber-500/10"
          />
        </div>
      )}

      {/* Footer */}
      <div className="mt-auto flex items-center justify-between border-t border-border-primary pt-2">
        <span className="text-xs text-text-muted">
          {instance.sessions.length} session{instance.sessions.length !== 1 ? "s" : ""}
        </span>
        <span className="text-xs text-text-muted">
          {timeAgo(lastModified)}
        </span>
      </div>
    </button>
  );
}
