import { useState, useCallback, useMemo, useEffect } from "react";
import {
  ReactFlow,
  Controls,
  MiniMap,
  Background,
  BackgroundVariant,
  type Node,
  type Edge,
  type OnNodesChange,
  type OnEdgesChange,
  applyNodeChanges,
  applyEdgeChanges,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useNavigate } from "react-router-dom";
import { getInstances, type ClaudeInstance } from "../../api/client";
import { useTheme } from "../../contexts/ThemeContext";
import { transformToGraph } from "./graphData";
import InstanceNode from "./nodes/InstanceNode";
import ArtifactNode from "./nodes/ArtifactNode";

const nodeTypes = {
  instanceNode: InstanceNode,
  artifactNode: ArtifactNode,
};

type FilterType = "skill" | "agent" | "command" | "mcp";

export default function GraphView() {
  const navigate = useNavigate();
  const { resolvedTheme } = useTheme();
  const [instances, setInstances] = useState<ClaudeInstance[]>([]);
  const [loading, setLoading] = useState(true);
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const onNodesChange: OnNodesChange = useCallback(
    (changes) => setNodes((nds) => applyNodeChanges(changes, nds)),
    [setNodes],
  );
  const onEdgesChange: OnEdgesChange = useCallback(
    (changes) => setEdges((eds) => applyEdgeChanges(changes, eds)),
    [setEdges],
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [filters, setFilters] = useState<Record<FilterType, boolean>>({
    skill: true,
    agent: true,
    command: true,
    mcp: true,
  });

  useEffect(() => {
    async function fetchData() {
      try {
        setLoading(true);
        const data = await getInstances();
        setInstances(data);
        const { nodes: graphNodes, edges: graphEdges } = transformToGraph(data);
        setNodes(graphNodes);
        setEdges(graphEdges);
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  // Filter nodes and edges
  const { filteredNodes, filteredEdges } = useMemo(() => {
    const hiddenTypes = new Set<string>();
    if (!filters.skill) hiddenTypes.add("skill");
    if (!filters.agent) hiddenTypes.add("agent");
    if (!filters.command) hiddenTypes.add("command");
    if (!filters.mcp) hiddenTypes.add("mcp");

    let visibleNodes = nodes;
    if (hiddenTypes.size > 0) {
      visibleNodes = nodes.filter((n) => {
        if (n.type !== "artifactNode") return true;
        const data = n.data as any;
        return !hiddenTypes.has(data.type);
      });
    }

    // Search highlighting
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      visibleNodes = visibleNodes.map((n) => ({
        ...n,
        style: {
          ...n.style,
          opacity: (n.data as any).label?.toLowerCase().includes(q) ? 1 : 0.3,
        },
      }));
    }

    const visibleNodeIds = new Set(visibleNodes.map((n) => n.id));
    const visibleEdges = edges.filter(
      (e) => visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target),
    );

    return { filteredNodes: visibleNodes, filteredEdges: visibleEdges };
  }, [nodes, edges, filters, searchQuery]);

  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      const data = node.data as any;
      if (data.instanceId) {
        navigate(`/instance/${data.instanceId}`);
      }
    },
    [navigate],
  );

  const toggleFilter = (type: FilterType) => {
    setFilters((prev) => ({ ...prev, [type]: !prev[type] }));
  };

  const isDark = resolvedTheme === "dark";

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-8rem)]">
        <div className="text-center">
          <svg className="w-8 h-8 animate-spin text-accent-gold mx-auto mb-3" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
          <p className="text-sm text-text-secondary">Loading graph...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)]">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Graph View</h1>
          <p className="mt-1 text-sm text-text-secondary">
            Entity relationships across {instances.length} instance{instances.length !== 1 ? "s" : ""}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Search */}
          <div className="relative">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search nodes..."
              className="h-8 w-48 rounded-lg border border-border-secondary bg-surface-tertiary pl-9 pr-3 text-sm text-text-primary placeholder-text-muted outline-none focus:border-accent-gold focus:ring-1 focus:ring-accent-gold"
            />
          </div>

          {/* Filter toggles */}
          <div className="flex items-center gap-1.5">
            {(["skill", "agent", "command", "mcp"] as const).map((type) => {
              const colors: Record<FilterType, string> = {
                skill: "border-purple-500 text-purple-400 bg-purple-500/10",
                agent: "border-blue-500 text-blue-400 bg-blue-500/10",
                command: "border-green-500 text-green-400 bg-green-500/10",
                mcp: "border-amber-500 text-amber-400 bg-amber-500/10",
              };
              const isActive = filters[type];
              return (
                <button
                  key={type}
                  onClick={() => toggleFilter(type)}
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-all ${
                    isActive
                      ? colors[type]
                      : "border-border-secondary text-text-muted bg-transparent opacity-50"
                  }`}
                >
                  {type}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Graph */}
      <div className="flex-1 rounded-xl border border-border-primary overflow-hidden">
        <ReactFlow
          nodes={filteredNodes}
          edges={filteredEdges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeClick={onNodeClick}
          nodeTypes={nodeTypes}
          fitView
          minZoom={0.1}
          maxZoom={2}
          proOptions={{ hideAttribution: true }}
        >
          <Controls
            className="!bg-surface-secondary !border-border-primary !shadow-lg"
            style={{ button: { backgroundColor: isDark ? "#1a1a1f" : "#f0ece5" } } as any}
          />
          <MiniMap
            nodeColor={(node) => {
              if (node.type === "instanceNode") return "#d4a017";
              const d = node.data as any;
              const typeColors: Record<string, string> = {
                skill: "#a855f7",
                agent: "#3b82f6",
                command: "#22c55e",
                mcp: "#f59e0b",
              };
              return typeColors[d.type] || "#6b7280";
            }}
            maskColor={isDark ? "rgba(15, 15, 17, 0.7)" : "rgba(250, 248, 245, 0.7)"}
            className="!bg-surface-secondary !border-border-primary"
          />
          <Background
            variant={BackgroundVariant.Dots}
            gap={20}
            size={1}
            color={isDark ? "#2a2a30" : "#d4cfc4"}
          />
        </ReactFlow>
      </div>
    </div>
  );
}
