import { useEffect, useState, useCallback, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getActiveSessions, getInstances, discoverInstances, type ActiveSession, type ClaudeInstance } from "../../api/client";
import { useTheme } from "../../contexts/ThemeContext";

// ---- Icon helpers ---------------------------------------------------------

function SearchIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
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

function SunIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z" />
    </svg>
  );
}

function MoonIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z" />
    </svg>
  );
}

// ---- Breadcrumb builder ---------------------------------------------------

function buildBreadcrumb(pathname: string): string[] {
  if (pathname === "/") return ["Dashboard"];
  if (pathname === "/global/stats") return ["Global Stats"];
  if (pathname === "/graph") return ["Graph"];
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
  const navigate = useNavigate();
  const { resolvedTheme, toggleTheme } = useTheme();
  const [activeSessions, setActiveSessions] = useState<ActiveSession[]>([]);
  const [scanning, setScanning] = useState(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [instances, setInstances] = useState<ClaudeInstance[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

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

  // Fetch instances for search
  useEffect(() => {
    getInstances().then(setInstances).catch(() => {});
  }, []);

  // Cmd+K to focus search
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        setSearchOpen(true);
      }
      if (e.key === "Escape") {
        setSearchOpen(false);
        setSearchQuery("");
        inputRef.current?.blur();
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  // Close dropdown on click outside
  useEffect(() => {
    if (!searchOpen) return;
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node) &&
          inputRef.current && !inputRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [searchOpen]);

  // Filter instances
  const filtered = searchQuery.trim()
    ? instances.filter((inst) => {
        const q = searchQuery.toLowerCase();
        return inst.name.toLowerCase().includes(q) ||
               inst.projectPath.toLowerCase().includes(q);
      })
    : [];

  // Reset selection when results change
  useEffect(() => {
    setSelectedIndex(0);
  }, [searchQuery]);

  function handleSearchKeyDown(e: React.KeyboardEvent) {
    if (!searchOpen || filtered.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const inst = filtered[selectedIndex];
      if (inst) {
        navigate(`/instance/${inst.id}`);
        setSearchOpen(false);
        setSearchQuery("");
        inputRef.current?.blur();
      }
    }
  }

  function selectInstance(inst: ClaudeInstance) {
    navigate(`/instance/${inst.id}`);
    setSearchOpen(false);
    setSearchQuery("");
    inputRef.current?.blur();
  }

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
    <header className="relative z-50 flex h-14 shrink-0 items-center justify-between border-b border-border-primary bg-surface-secondary/50 px-6 backdrop-blur-sm">
      {/* Left: Breadcrumb */}
      <div className="flex items-center gap-2 text-sm">
        {breadcrumb.map((crumb, i) => (
          <span key={i} className="flex items-center gap-2">
            {i > 0 && <span className="text-text-muted">/</span>}
            <span
              className={
                i === breadcrumb.length - 1
                  ? "font-medium text-text-primary"
                  : "text-text-secondary"
              }
            >
              {crumb}
            </span>
          </span>
        ))}
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-3">
        {/* Search with dropdown */}
        <div className="relative">
          <SearchIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
          <input
            ref={inputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (e.target.value) setSearchOpen(true);
            }}
            onFocus={() => { if (searchQuery) setSearchOpen(true); }}
            onKeyDown={handleSearchKeyDown}
            placeholder="Search instances..."
            className="h-8 w-56 rounded-lg border border-border-secondary bg-surface-tertiary pl-9 pr-12 text-sm text-text-primary placeholder-text-muted outline-none transition-colors focus:border-accent-gold focus:ring-1 focus:ring-accent-gold"
          />
          <kbd className="absolute right-2 top-1/2 -translate-y-1/2 rounded border border-border-secondary bg-surface-tertiary px-1.5 py-0.5 text-[10px] font-medium text-text-muted">
            ⌘K
          </kbd>

          {/* Search results dropdown */}
          {searchOpen && filtered.length > 0 && (
            <div
              ref={dropdownRef}
              className="absolute right-0 top-full mt-1 w-80 max-h-64 overflow-y-auto rounded-lg border border-border-secondary bg-surface-secondary shadow-xl z-50"
            >
              {filtered.map((inst, i) => (
                <button
                  key={inst.id}
                  onClick={() => selectInstance(inst)}
                  className={`flex w-full items-center gap-3 px-3 py-2 text-left text-sm transition-colors ${
                    i === selectedIndex
                      ? "bg-accent-gold-dim text-text-primary"
                      : "text-text-secondary hover:bg-surface-tertiary"
                  }`}
                >
                  <span className="relative flex h-2 w-2 shrink-0">
                    {inst.activeSessions.length > 0 ? (
                      <span className="inline-flex h-2 w-2 rounded-full bg-green-500" />
                    ) : (
                      <span className="inline-flex h-2 w-2 rounded-full bg-text-muted" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{inst.name}</div>
                    <div className="truncate text-xs text-text-muted">{inst.projectPath}</div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* No results */}
          {searchOpen && searchQuery.trim() && filtered.length === 0 && (
            <div
              ref={dropdownRef}
              className="absolute right-0 top-full mt-1 w-80 rounded-lg border border-border-secondary bg-surface-secondary shadow-xl z-50 p-3"
            >
              <p className="text-sm text-text-muted text-center">No instances found</p>
            </div>
          )}
        </div>

        {/* Theme toggle */}
        <button
          onClick={toggleTheme}
          className="rounded-lg p-2 text-text-secondary transition-colors hover:bg-surface-tertiary hover:text-accent-gold"
          title={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} mode`}
        >
          {resolvedTheme === "dark" ? <SunIcon /> : <MoonIcon />}
        </button>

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
          className="flex items-center gap-1.5 rounded-lg border border-border-secondary px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:border-accent-gold/50 hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-50"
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
