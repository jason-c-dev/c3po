import { useEffect, useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import { getGlobalStats } from "../../api/client";
import { useTheme } from "../../contexts/ThemeContext";

// ---- Stat Card ------------------------------------------------------------

function StatCard({
  label,
  value,
  color = "text-text-primary",
}: {
  label: string;
  value: string | number;
  color?: string;
}) {
  return (
    <div className="glass-card rounded-xl p-5 gold-border-top">
      <p className="text-sm font-medium text-text-secondary">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${color}`}>{value}</p>
    </div>
  );
}

// ---- Heatmap Grid ---------------------------------------------------------

function HourlyHeatmap({ data }: { data: Record<string, number> }) {
  const hours = Array.from({ length: 24 }, (_, i) => i);
  const values = hours.map((h) => data[String(h)] ?? 0);
  const max = Math.max(...values, 1);

  function getIntensity(value: number): string {
    const ratio = value / max;
    if (ratio === 0) return "bg-surface-tertiary";
    if (ratio < 0.25) return "bg-blue-900/40";
    if (ratio < 0.5) return "bg-blue-700/50";
    if (ratio < 0.75) return "bg-blue-500/60";
    return "bg-blue-400/70";
  }

  return (
    <div className="glass-card rounded-xl p-5">
      <h3 className="mb-4 text-sm font-semibold text-text-secondary">
        Activity by Hour of Day
      </h3>
      <div className="grid grid-cols-12 gap-1.5">
        {hours.map((hour) => (
          <div key={hour} className="flex flex-col items-center gap-1">
            <div
              className={`h-8 w-full rounded ${getIntensity(values[hour])}`}
              title={`${hour}:00 - ${values[hour]} messages`}
            />
            <span className="text-[10px] text-text-muted">
              {hour.toString().padStart(2, "0")}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-end gap-2 text-[10px] text-text-muted">
        <span>Less</span>
        <div className="flex gap-1">
          <div className="h-3 w-3 rounded bg-surface-tertiary" />
          <div className="h-3 w-3 rounded bg-blue-900/40" />
          <div className="h-3 w-3 rounded bg-blue-700/50" />
          <div className="h-3 w-3 rounded bg-blue-500/60" />
          <div className="h-3 w-3 rounded bg-blue-400/70" />
        </div>
        <span>More</span>
      </div>
    </div>
  );
}

// ---- PIE colors -----------------------------------------------------------

const PIE_COLORS = [
  "#818cf8", "#34d399", "#f59e0b", "#f472b6",
  "#60a5fa", "#a78bfa", "#fb923c", "#2dd4bf",
];

// ---- Skeleton loaders -----------------------------------------------------

function StatCardSkeleton() {
  return (
    <div className="rounded-xl border border-border-primary bg-surface-secondary p-5">
      <div className="skeleton h-4 w-24 mb-2" />
      <div className="skeleton h-8 w-20" />
    </div>
  );
}

function ChartSkeleton({ height = "h-72" }: { height?: string }) {
  return (
    <div
      className={`rounded-xl border border-border-primary bg-surface-secondary p-5 ${height}`}
    >
      <div className="skeleton h-4 w-40 mb-4" />
      <div className="skeleton h-full w-full rounded-lg" />
    </div>
  );
}

// ---- GlobalStats Component ------------------------------------------------

interface ModelUsageEntry {
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
  costUSD: number;
}

interface StatsData {
  totalSessions?: number;
  totalMessages?: number;
  totalCost?: number;
  dailyActivity?: Array<{ date: string; messageCount: number; sessionCount?: number; toolCallCount?: number }>;
  dailyModelTokens?: Array<Record<string, any>>;
  modelUsage?: Record<string, ModelUsageEntry | number>;
  hourCounts?: Record<string, number>;
}

export default function GlobalStats() {
  const { resolvedTheme } = useTheme();
  const [stats, setStats] = useState<StatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchStats() {
      try {
        setLoading(true);
        setError(null);
        const data = await getGlobalStats();
        setStats(data as StatsData);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load global stats",
        );
      } finally {
        setLoading(false);
      }
    }
    fetchStats();
  }, []);

  const isDark = resolvedTheme === "dark";
  const gridStroke = isDark ? "#2a2a30" : "#d4cfc4";
  const axisStroke = isDark ? "#6a6862" : "#8a8580";
  const tooltipBg = isDark ? "#1a1a1f" : "#faf8f5";
  const tooltipBorder = isDark ? "#3a3a42" : "#d4cfc4";
  const tooltipText = isDark ? "#ffffff" : "#1a1815";

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-8 text-center">
          <h2 className="text-lg font-semibold text-red-400">
            Failed to load stats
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

  // Build model usage pie data
  const modelUsagePie = stats?.modelUsage
    ? Object.entries(stats.modelUsage).map(([model, usage]) => {
        const totalTokens =
          typeof usage === "number"
            ? usage
            : (usage.inputTokens ?? 0) +
              (usage.outputTokens ?? 0) +
              (usage.cacheReadInputTokens ?? 0) +
              (usage.cacheCreationInputTokens ?? 0);
        const shortName = model
          .replace(/^claude-/, "")
          .replace(/-\d{8}$/, "");
        return { model: shortName, count: totalTokens };
      })
    : [];

  return (
    <div className="space-y-6">
      {/* Page title */}
      <div>
        <h1 className="text-2xl font-bold text-text-primary">Global Stats</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Aggregated statistics across all Claude Code instances
        </p>
      </div>

      {/* Stat cards */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
      ) : stats ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard
            label="Total Sessions"
            value={(stats.totalSessions ?? 0).toLocaleString()}
            color="text-blue-400"
          />
          <StatCard
            label="Total Messages"
            value={(stats.totalMessages ?? 0).toLocaleString()}
            color="text-purple-400"
          />
          <StatCard
            label="Estimated Cost"
            value={`$${(stats.totalCost ?? 0).toFixed(2)}`}
            color="text-amber-400"
          />
        </div>
      ) : null}

      {/* Charts */}
      {loading ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <ChartSkeleton />
          <ChartSkeleton />
        </div>
      ) : stats ? (
        <>
          {/* Daily Activity Chart */}
          <div className="glass-card rounded-xl p-5">
            <h3 className="mb-4 text-sm font-semibold text-text-secondary">
              Daily Activity
            </h3>
            {!stats.dailyActivity || stats.dailyActivity.length === 0 ? (
              <div className="flex h-64 items-center justify-center text-sm text-text-muted">
                No activity data available yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart data={stats.dailyActivity}>
                  <defs>
                    <linearGradient
                      id="colorMessages"
                      x1="0" y1="0" x2="0" y2="1"
                    >
                      <stop offset="5%" stopColor="#818cf8" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#818cf8" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis
                    dataKey="date"
                    stroke={axisStroke}
                    fontSize={11}
                    tickFormatter={(v: string) => {
                      const d = new Date(v);
                      return `${d.getMonth() + 1}/${d.getDate()}`;
                    }}
                  />
                  <YAxis stroke={axisStroke} fontSize={11} />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      const d = new Date(label);
                      const dateStr = `${d.getMonth() + 1}/${d.getDate()}`;
                      return (
                        <div style={{ backgroundColor: tooltipBg, border: `1px solid ${tooltipBorder}`, borderRadius: 8, padding: '8px 12px', fontSize: 12, color: tooltipText }}>
                          <div style={{ marginBottom: 4 }}>{dateStr}</div>
                          <div>{payload[0].value} messages</div>
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="messageCount"
                    stroke="#818cf8"
                    fillOpacity={1}
                    fill="url(#colorMessages)"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Model Usage + Heatmap row */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Model Usage Pie */}
            <div className="glass-card rounded-xl p-5">
              <h3 className="mb-4 text-sm font-semibold text-text-secondary">
                Model Usage
              </h3>
              {modelUsagePie.length === 0 ? (
                <div className="flex h-64 items-center justify-center text-sm text-text-muted">
                  No model usage data available yet
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart>
                    <Pie
                      data={modelUsagePie}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={100}
                      paddingAngle={2}
                      dataKey="count"
                      nameKey="model"
                    >
                      {modelUsagePie.map((_entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={PIE_COLORS[index % PIE_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const { name, value } = payload[0];
                        const v = value as number;
                        const formatted = v >= 1_000_000
                          ? `${(v / 1_000_000).toFixed(1)}M tokens`
                          : v >= 1_000
                            ? `${(v / 1_000).toFixed(1)}K tokens`
                            : `${v} tokens`;
                        return (
                          <div style={{ backgroundColor: tooltipBg, border: `1px solid ${tooltipBorder}`, borderRadius: 8, padding: '8px 12px', fontSize: 12, color: tooltipText }}>
                            {name} : {formatted}
                          </div>
                        );
                      }}
                    />
                    <Legend
                      formatter={(value: string) => (
                        <span className="text-xs text-text-secondary">{value}</span>
                      )}
                    />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* Hourly Heatmap */}
            {stats.hourCounts && (
              <HourlyHeatmap data={stats.hourCounts} />
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
