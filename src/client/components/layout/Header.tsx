import { useEffect, useState, useCallback } from "react";
import { useLocation } from "react-router-dom";
import { getActiveSessions, discoverInstances, type ActiveSession } from "../../api/client";

// ---- Icon helpers ---------------------------------------------------------

function SearchIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
      />
    </svg>
  );
}

function RefreshIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182M20.016 4.356v4.992"
      />
    </svg>
  );
}

// ---- Breadcrumb builder ---------------------------------------------------

function buildBreadcrumb(pathname: string): string[] {
  if (pathname === "/") return ["Dashboard"];
  if (pathname === "/global/stats") return ["Global Stats"];
  const segments = pathname.split("/").filter(Boolean);
  const crumbs: string[] = [];
  if (segments[0] === "instance") {
    crumbs.push("Instance");
    if (segments[1]) crumbs.push(segments[1]);
    if (segments[2] === "sessions" && segments[3]) {
      crumbs.push("Session");
      crumbs.push(segments[3].slice(0, 8) + "...");
    }
  }
  return crumbs.length > 0 ? crumbs : [pathname];
}

// ---- Header Component -----------------------------------------------------

export default function Header() {
  const location = useLocation();
  const [activeSessions, setActiveSessions] = useState<ActiveSession[]>([]);
  const [scanning, setScanning] = useState(false);

  const fetchActiveSessions = useCallback(async () => {
    try {
      const sessions = await getActiveSessions();
      setActiveSessions(sessions);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchActiveSessions();
    const interval = setInterval(fetchActiveSessions, 15_000);
    return () => clearInterval(interval);
  }, [fetchActiveSessions]);

  async function handleRescan() {
    try {
      setScanning(true);
      await discoverInstances();
    } catch {
      // ignore
    } finally {
      setScanning(false);
    }
  }

  const breadcrumb = buildBreadcrumb(location.pathname);

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-gray-800 bg-gray-900/50 px-6 backdrop-blur-sm">
      {/* Left: Breadcrumb */}
      <div className="flex items-center gap-2 text-sm">
        {breadcrumb.map((crumb, i) => (
          <span key={i} className="flex items-center gap-2">
            {i > 0 && <span className="text-gray-600">/</span>}
            <span
              className={
                i === breadcrumb.length - 1
                  ? "font-medium text-gray-100"
                  : "text-gray-400"
              }
            >
              {crumb}
            </span>
          </span>
        ))}
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-3">
        {/* Search */}
        <div className="relative">
          <SearchIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
          <input
            type="text"
            placeholder="Search..."
            className="h-8 w-56 rounded-lg border border-gray-700 bg-gray-800 pl-9 pr-12 text-sm text-gray-300 placeholder-gray-500 outline-none transition-colors focus:border-gray-600 focus:ring-1 focus:ring-gray-600"
          />
          <kbd className="absolute right-2 top-1/2 -translate-y-1/2 rounded border border-gray-700 bg-gray-800 px-1.5 py-0.5 text-[10px] font-medium text-gray-500">
            ⌘K
          </kbd>
        </div>

        {/* Active sessions badge */}
        {activeSessions.length > 0 && (
          <div className="flex items-center gap-1.5 rounded-full bg-green-500/10 px-3 py-1 text-xs font-medium text-green-400">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
            </span>
            {activeSessions.length} active
          </div>
        )}

        {/* Rescan button */}
        <button
          onClick={handleRescan}
          disabled={scanning}
          className="flex items-center gap-1.5 rounded-lg border border-gray-700 px-3 py-1.5 text-xs font-medium text-gray-400 transition-colors hover:border-gray-600 hover:text-gray-200 disabled:cursor-not-allowed disabled:opacity-50"
          title="Rescan instances"
        >
          <RefreshIcon
            className={`h-3.5 w-3.5 ${scanning ? "animate-spin" : ""}`}
          />
          Rescan
        </button>
      </div>
    </header>
  );
}
