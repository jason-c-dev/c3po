import { useEffect, useState } from "react";
import {
  getInstances,
  getGlobalOverview,
  getActiveSessions,
  type ClaudeInstance,
  type ActiveSession,
} from "../../api/client";
import InstanceCard from "./InstanceCard";
import ActiveSessionsPanel from "./ActiveSessions";

// ---- Stat Card ------------------------------------------------------------

interface StatCardProps {
  label: string;
  value: number | string;
  color?: string;
}

function StatCard({ label, value, color = "text-text-primary" }: StatCardProps) {
  return (
    <div className="glass-card rounded-xl p-5 gold-border-top">
      <p className="text-sm font-medium text-text-secondary">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${color}`}>{value}</p>
    </div>
  );
}

// ---- Skeleton loaders -----------------------------------------------------

function StatCardSkeleton() {
  return (
    <div className="rounded-xl border border-border-primary bg-surface-secondary p-5">
      <div className="skeleton h-4 w-24 mb-2" />
      <div className="skeleton h-8 w-16" />
    </div>
  );
}

function InstanceCardSkeleton() {
  return (
    <div className="rounded-xl border border-border-primary bg-surface-secondary p-5">
      <div className="skeleton h-5 w-36 mb-2" />
      <div className="skeleton h-3 w-48 mb-4" />
      <div className="flex gap-2 mb-3">
        <div className="skeleton h-5 w-16 rounded-full" />
        <div className="skeleton h-5 w-16 rounded-full" />
        <div className="skeleton h-5 w-16 rounded-full" />
      </div>
      <div className="skeleton h-3 w-24" />
    </div>
  );
}

// ---- Dashboard Component --------------------------------------------------

interface OverviewData {
  totalInstances: number;
  totalSkills: number;
  totalAgents: number;
  totalCommands: number;
  totalSessions: number;
}

export default function Dashboard() {
  const [instances, setInstances] = useState<ClaudeInstance[]>([]);
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [activeSessions, setActiveSessions] = useState<ActiveSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchData() {
      try {
        setLoading(true);
        setError(null);
        const [instancesData, overviewData, sessionsData] = await Promise.all([
          getInstances(),
          getGlobalOverview(),
          getActiveSessions(),
        ]);
        setInstances(instancesData);
        setOverview(overviewData as OverviewData);
        setActiveSessions(sessionsData);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load dashboard data",
        );
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  // Sort: active sessions pinned to top, then by last modified session
  const sortedInstances = [...instances].sort((a, b) => {
    const aActive = a.activeSessions.length > 0 ? 1 : 0;
    const bActive = b.activeSessions.length > 0 ? 1 : 0;
    if (aActive !== bActive) return bActive - aActive;
    const aLast = a.sessions[0]?.modified ?? "";
    const bLast = b.sessions[0]?.modified ?? "";
    return bLast.localeCompare(aLast);
  });

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-8 text-center">
          <h2 className="text-lg font-semibold text-red-400">
            Failed to load dashboard
          </h2>
          <p className="mt-2 text-sm text-text-secondary">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="mt-4 rounded-lg bg-surface-tertiary px-4 py-2 text-sm text-text-secondary hover:bg-surface-secondary"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page title */}
      <div>
        <h1 className="text-2xl font-bold text-text-primary">Dashboard</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Overview of all Claude Code instances
        </p>
      </div>

      {/* Summary stat cards */}
      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {[1, 2, 3, 4, 5].map((i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
      ) : overview ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <StatCard
            label="Total Instances"
            value={overview.totalInstances}
          />
          <StatCard
            label="Skills"
            value={overview.totalSkills}
            color="text-purple-400"
          />
          <StatCard
            label="Agents"
            value={overview.totalAgents}
            color="text-blue-400"
          />
          <StatCard
            label="Commands"
            value={overview.totalCommands}
            color="text-green-400"
          />
          <StatCard
            label="Sessions"
            value={overview.totalSessions}
            color="text-amber-400"
          />
        </div>
      ) : null}

      {/* Active sessions panel */}
      {!loading && activeSessions.length > 0 && (
        <ActiveSessionsPanel sessions={activeSessions} instances={instances} />
      )}

      {/* Instance grid */}
      <div>
        <h2 className="mb-4 text-lg font-semibold text-text-primary">
          Instances
        </h2>

        {loading ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <InstanceCardSkeleton key={i} />
            ))}
          </div>
        ) : instances.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-border-primary bg-surface-secondary py-16">
            <p className="text-lg font-medium text-text-secondary">
              No instances found
            </p>
            <p className="mt-1 text-sm text-text-muted">
              Click "Rescan" to discover Claude Code instances on this machine
            </p>
          </div>
        ) : (
          <div
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
            style={{ gridAutoRows: '120px' }}
          >
            {sortedInstances.map((instance, i) => (
              <div
                key={instance.id}
                className="animate-card-enter h-full"
                style={{ animationDelay: `${i * 50}ms` }}
              >
                <InstanceCard instance={instance} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
