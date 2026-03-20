import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useShell } from "./Shell";
import { getInstances, discoverInstances, type ClaudeInstance } from "../../api/client";

// ---- Icon helpers (inline SVG to avoid extra deps) ------------------------

function HomeIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12l8.954-8.955a1.126 1.126 0 011.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" />
    </svg>
  );
}

function ChartIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
    </svg>
  );
}

function GraphIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z" />
    </svg>
  );
}

function ChevronIcon({
  className = "w-5 h-5",
  direction = "left",
}: {
  className?: string;
  direction?: "left" | "right";
}) {
  return (
    <svg
      className={`${className} transition-transform ${direction === "right" ? "rotate-180" : ""}`}
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
    </svg>
  );
}

function RefreshIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182M20.016 4.356v4.992" />
    </svg>
  );
}

// ---- Sidebar Component ----------------------------------------------------

export default function Sidebar() {
  const { collapsed, toggleCollapsed } = useShell();
  const location = useLocation();
  const navigate = useNavigate();

  const [instances, setInstances] = useState<ClaudeInstance[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);

  useEffect(() => {
    fetchInstances();
  }, []);

  async function fetchInstances() {
    try {
      setLoading(true);
      const data = await getInstances();
      setInstances(data);
    } catch {
      // silently fail, will show empty state
    } finally {
      setLoading(false);
    }
  }

  async function handleRescan() {
    try {
      setScanning(true);
      const result = await discoverInstances();
      setInstances(result);
    } catch {
      // ignore
    } finally {
      setScanning(false);
    }
  }

  function truncatePath(path: string, maxLen = 30): string {
    if (path.length <= maxLen) return path;
    return "..." + path.slice(path.length - maxLen + 3);
  }

  const isActive = (path: string) => location.pathname === path;
  const isInstanceActive = (id: string) =>
    location.pathname.startsWith(`/instance/${id}`);

  const navLinkClasses = (active: boolean) =>
    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      active
        ? "border-l-2 border-accent-gold bg-accent-gold-dim text-text-primary"
        : "text-text-secondary hover:bg-surface-tertiary hover:text-text-primary"
    }`;

  return (
    <aside
      className={`flex flex-col border-r border-border-primary bg-surface-secondary transition-all duration-250 ease-out ${
        collapsed ? "w-16" : "w-70"
      }`}
    >
      {/* Logo + collapse toggle */}
      <div className="flex h-14 items-center justify-between border-b border-border-primary px-4">
        <Link
          to="/"
          className="flex items-center gap-2 text-lg font-bold"
        >
          <span className="text-xl">⚡</span>
          {!collapsed && <span className="gold-gradient-text">C3PO</span>}
        </Link>
        <button
          onClick={toggleCollapsed}
          className="rounded p-1 text-text-secondary hover:bg-surface-tertiary hover:text-text-primary"
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <ChevronIcon direction={collapsed ? "right" : "left"} />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2 py-3">
        {/* Primary links */}
        <ul className="space-y-1">
          <li>
            <Link to="/" className={navLinkClasses(isActive("/"))}>
              <HomeIcon />
              {!collapsed && <span>Dashboard</span>}
            </Link>
          </li>
          <li>
            <Link to="/global/stats" className={navLinkClasses(isActive("/global/stats"))}>
              <ChartIcon />
              {!collapsed && <span>Global Stats</span>}
            </Link>
          </li>
          <li>
            <Link to="/graph" className={navLinkClasses(isActive("/graph"))}>
              <GraphIcon />
              {!collapsed && <span>Graph</span>}
            </Link>
          </li>
        </ul>

        {/* Divider */}
        <div className="my-4 border-t border-border-primary" />

        {/* User settings (home dir) */}
        {!loading && (() => {
          const userHome = instances.find((i: any) => i.instanceType === 'user-home');
          if (!userHome) return null;
          return (
            <>
              {!collapsed && (
                <h3 className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-text-muted">
                  User
                </h3>
              )}
              <button
                onClick={() => navigate(`/instance/${userHome.id}`)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                  isInstanceActive(userHome.id)
                    ? "border-l-2 border-accent-gold bg-accent-gold-dim text-text-primary"
                    : "text-text-secondary hover:bg-surface-tertiary hover:text-text-primary"
                }`}
                title={userHome.projectPath}
              >
                <svg className="h-4 w-4 shrink-0 text-accent-gold" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
                </svg>
                {!collapsed && (
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-accent-gold">
                      {userHome.name}
                    </div>
                    <div className="truncate text-xs text-text-muted">
                      Global settings & plugins
                    </div>
                  </div>
                )}
              </button>
              <div className="my-3 border-t border-border-primary" />
            </>
          );
        })()}

        {/* Projects section */}
        {!collapsed && (
          <h3 className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-text-muted">
            Projects
          </h3>
        )}

        {loading ? (
          <div className="space-y-2 px-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton h-12 w-full" />
            ))}
          </div>
        ) : instances.filter((i: any) => i.instanceType !== 'user-home').length === 0 ? (
          !collapsed && (
            <p className="px-3 text-xs text-text-muted">
              No projects found. Click rescan below.
            </p>
          )
        ) : (
          <ul className="space-y-1">
            {(() => {
              const projects = instances.filter((i: any) => i.instanceType !== 'user-home');
              // Build parent->children map
              const children = new Map<string, typeof projects>();
              const topLevel: typeof projects = [];
              for (const inst of projects) {
                if ((inst as any).parentProject) {
                  const parentPath = (inst as any).parentProject as string;
                  if (!children.has(parentPath)) children.set(parentPath, []);
                  children.get(parentPath)!.push(inst);
                } else {
                  topLevel.push(inst);
                }
              }

              function renderInstance(instance: typeof projects[0], nested = false) {
                const kids = children.get(instance.projectPath) || [];
                const orphaned = (instance as any).isOrphaned;
                return (
                  <li key={instance.id}>
                    <button
                      onClick={() => navigate(`/instance/${instance.id}`)}
                      className={`flex w-full items-center gap-3 rounded-lg py-2 text-left text-sm transition-colors ${
                        nested ? "pl-7 pr-3" : "px-3"
                      } ${
                        isInstanceActive(instance.id)
                          ? "border-l-2 border-accent-gold bg-accent-gold-dim text-text-primary"
                          : orphaned
                            ? "text-text-muted hover:bg-surface-tertiary/40 hover:text-text-secondary"
                            : "text-text-secondary hover:bg-surface-tertiary hover:text-text-primary"
                      }`}
                      title={orphaned ? `${instance.projectPath} (orphaned)` : instance.projectPath}
                    >
                      <span className="relative flex h-2 w-2 shrink-0">
                        {instance.activeSessions.length > 0 ? (
                          <>
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
                            <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
                          </>
                        ) : orphaned ? (
                          <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-500/50" />
                        ) : (
                          <span className="relative inline-flex h-2 w-2 rounded-full bg-text-muted" />
                        )}
                      </span>
                      {!collapsed && (
                        <div className="min-w-0 flex-1">
                          <div className={`truncate font-medium ${orphaned ? "text-text-muted italic" : nested ? "text-text-secondary" : "text-text-primary"}`}>
                            {nested ? "└ " : ""}{instance.name}
                          </div>
                          {!nested && (
                            <div className="truncate text-xs text-text-muted">
                              {truncatePath(instance.projectPath)}
                            </div>
                          )}
                        </div>
                      )}
                    </button>
                    {kids.length > 0 && (
                      <ul className="space-y-0.5">
                        {kids.map((child) => renderInstance(child, true))}
                      </ul>
                    )}
                  </li>
                );
              }

              return topLevel.map((inst) => renderInstance(inst));
            })()}
          </ul>
        )}
      </nav>

      {/* Rescan button at bottom */}
      <div className="border-t border-border-primary p-3">
        <button
          onClick={handleRescan}
          disabled={scanning}
          className={`flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
            scanning
              ? "cursor-not-allowed bg-surface-tertiary text-text-muted"
              : "bg-surface-tertiary text-text-secondary hover:bg-accent-gold-dim hover:text-accent-gold"
          }`}
        >
          <RefreshIcon
            className={`h-4 w-4 ${scanning ? "animate-spin" : ""}`}
          />
          {!collapsed && <span>{scanning ? "Scanning..." : "Rescan"}</span>}
        </button>
      </div>
    </aside>
  );
}
