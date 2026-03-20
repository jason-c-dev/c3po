import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { InstanceNodeData } from "../graphData";

export default function InstanceNode({ data }: NodeProps) {
  const d = data as InstanceNodeData;

  return (
    <div
      className="glass-card rounded-xl px-4 py-3 min-w-[180px] cursor-pointer transition-all hover:shadow-lg hover:shadow-amber-500/10"
      style={{ borderColor: "#d4a017", borderWidth: 2 }}
    >
      <Handle type="target" position={Position.Left} className="!bg-amber-500 !w-2 !h-2" />

      <div className="flex items-center gap-2 mb-2">
        {d.isActive && (
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-500" />
          </span>
        )}
        <span className="text-sm font-bold text-text-primary truncate gold-gradient-text">
          {d.label}
        </span>
      </div>

      <div className="flex gap-2 text-[10px]">
        {d.skillCount > 0 && (
          <span className="text-purple-400">{d.skillCount} skills</span>
        )}
        {d.agentCount > 0 && (
          <span className="text-blue-400">{d.agentCount} agents</span>
        )}
        {d.commandCount > 0 && (
          <span className="text-green-400">{d.commandCount} cmds</span>
        )}
        {d.mcpCount > 0 && (
          <span className="text-amber-400">{d.mcpCount} MCP</span>
        )}
      </div>

      <Handle type="source" position={Position.Right} className="!bg-amber-500 !w-2 !h-2" />
    </div>
  );
}
