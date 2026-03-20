import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { ArtifactNodeData } from "../graphData";
import { TYPE_COLORS } from "../graphData";

const TYPE_ICONS: Record<string, string> = {
  skill: "⚡",
  agent: "🤖",
  command: "⌘",
  mcp: "🔌",
};

export default function ArtifactNode({ data }: NodeProps) {
  const d = data as ArtifactNodeData;
  const colors = TYPE_COLORS[d.type] || TYPE_COLORS.skill;

  return (
    <div
      className="glass-card rounded-lg px-3 py-2 min-w-[140px] cursor-pointer transition-all hover:shadow-md"
      style={{ borderColor: colors.border, borderWidth: 1 }}
    >
      <Handle type="target" position={Position.Left} className="!w-1.5 !h-1.5" style={{ background: colors.border }} />

      <div className="flex items-center gap-1.5">
        <span className="text-xs">{TYPE_ICONS[d.type]}</span>
        <span className="text-xs font-medium text-text-primary truncate max-w-[120px]">
          {d.label}
        </span>
      </div>

      {(d.source || d.mcpType || (d.skillCount != null && d.skillCount > 0)) && (
        <div className="mt-1 flex gap-1">
          {d.source && (
            <span className="text-[9px] px-1 py-0.5 rounded bg-surface-tertiary text-text-muted">
              {d.source}
            </span>
          )}
          {d.mcpType && (
            <span className="text-[9px] px-1 py-0.5 rounded bg-surface-tertiary text-text-muted">
              {d.mcpType}
            </span>
          )}
          {d.skillCount != null && d.skillCount > 0 && (
            <span className="text-[9px] px-1 py-0.5 rounded bg-purple-500/20 text-purple-300">
              {d.skillCount} skills
            </span>
          )}
        </div>
      )}

      <Handle type="source" position={Position.Right} className="!w-1.5 !h-1.5" style={{ background: colors.border }} />
    </div>
  );
}
