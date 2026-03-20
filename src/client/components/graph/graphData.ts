import type { Node, Edge } from "@xyflow/react";
import dagre from "dagre";
import type { ClaudeInstance } from "../../api/client";

// ---- Node data types ------------------------------------------------------

export interface InstanceNodeData {
  label: string;
  projectPath: string;
  isActive: boolean;
  skillCount: number;
  agentCount: number;
  commandCount: number;
  mcpCount: number;
  instanceId: string;
  [key: string]: unknown;
}

export interface ArtifactNodeData {
  label: string;
  type: "skill" | "agent" | "command" | "mcp";
  source?: string;
  skillCount?: number;
  mcpType?: string;
  [key: string]: unknown;
}

// ---- Color config ---------------------------------------------------------

const TYPE_COLORS = {
  instance: { border: "#d4a017", bg: "rgba(212, 160, 23, 0.1)" },
  skill: { border: "#a855f7", bg: "rgba(168, 85, 247, 0.1)" },
  agent: { border: "#3b82f6", bg: "rgba(59, 130, 246, 0.1)" },
  command: { border: "#22c55e", bg: "rgba(34, 197, 94, 0.1)" },
  mcp: { border: "#f59e0b", bg: "rgba(245, 158, 11, 0.1)" },
} as const;

const EDGE_STYLES = {
  skill: { stroke: "#a855f7", strokeDasharray: "5 5" },
  agent: { stroke: "#3b82f6", strokeDasharray: "5 5" },
  command: { stroke: "#22c55e", strokeDasharray: "5 5" },
  mcp: { stroke: "#f59e0b", strokeDasharray: "5 5" },
  parent: { stroke: "#d4a017", strokeDasharray: undefined },
  agentSkill: { stroke: "#3b82f6", strokeDasharray: undefined },
} as const;

// ---- Transform instances to graph -----------------------------------------

export function transformToGraph(instances: ClaudeInstance[]): {
  nodes: Node[];
  edges: Edge[];
} {
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  const seenNodes = new Set<string>();

  for (const inst of instances) {
    const instNodeId = `inst-${inst.id}`;

    // Instance node
    nodes.push({
      id: instNodeId,
      type: "instanceNode",
      position: { x: 0, y: 0 },
      data: {
        label: inst.name,
        projectPath: inst.projectPath,
        isActive: inst.activeSessions.length > 0,
        skillCount: inst.skills.length,
        agentCount: inst.agents.length,
        commandCount: inst.commands.length,
        mcpCount: inst.mcpServers.length,
        instanceId: inst.id,
      } satisfies InstanceNodeData,
    });

    // Skill nodes
    for (const skill of inst.skills) {
      const skillNodeId = `skill-${inst.id}-${skill.name}`;
      if (!seenNodes.has(skillNodeId)) {
        seenNodes.add(skillNodeId);
        nodes.push({
          id: skillNodeId,
          type: "artifactNode",
          position: { x: 0, y: 0 },
          data: {
            label: skill.name,
            type: "skill",
            source: skill.source,
          } satisfies ArtifactNodeData,
        });
      }
      edges.push({
        id: `e-${instNodeId}-${skillNodeId}`,
        source: instNodeId,
        target: skillNodeId,
        label: "has skill",
        style: EDGE_STYLES.skill,
        type: "smoothstep",
      });
    }

    // Agent nodes
    for (const agent of inst.agents) {
      const agentNodeId = `agent-${inst.id}-${agent.name}`;
      if (!seenNodes.has(agentNodeId)) {
        seenNodes.add(agentNodeId);
        nodes.push({
          id: agentNodeId,
          type: "artifactNode",
          position: { x: 0, y: 0 },
          data: {
            label: agent.title || agent.name,
            type: "agent",
            skillCount: agent.skillsUsed.length,
          } satisfies ArtifactNodeData,
        });
      }
      edges.push({
        id: `e-${instNodeId}-${agentNodeId}`,
        source: instNodeId,
        target: agentNodeId,
        label: "has agent",
        style: EDGE_STYLES.agent,
        type: "smoothstep",
      });

      // Agent → Skill edges
      for (const skillName of agent.skillsUsed) {
        const skillNodeId = `skill-${inst.id}-${skillName}`;
        if (seenNodes.has(skillNodeId)) {
          edges.push({
            id: `e-${agentNodeId}-${skillNodeId}`,
            source: agentNodeId,
            target: skillNodeId,
            label: "uses",
            style: EDGE_STYLES.agentSkill,
            type: "smoothstep",
          });
        }
      }
    }

    // Command nodes
    for (const cmd of inst.commands) {
      const cmdNodeId = `cmd-${inst.id}-${cmd.name}`;
      if (!seenNodes.has(cmdNodeId)) {
        seenNodes.add(cmdNodeId);
        nodes.push({
          id: cmdNodeId,
          type: "artifactNode",
          position: { x: 0, y: 0 },
          data: {
            label: cmd.slashName,
            type: "command",
          } satisfies ArtifactNodeData,
        });
      }
      edges.push({
        id: `e-${instNodeId}-${cmdNodeId}`,
        source: instNodeId,
        target: cmdNodeId,
        label: "has command",
        style: EDGE_STYLES.command,
        type: "smoothstep",
      });
    }

    // MCP server nodes — deduplicate by name across instances
    for (const mcp of inst.mcpServers) {
      const mcpNodeId = `mcp-${mcp.name}`;
      if (!seenNodes.has(mcpNodeId)) {
        seenNodes.add(mcpNodeId);
        nodes.push({
          id: mcpNodeId,
          type: "artifactNode",
          position: { x: 0, y: 0 },
          data: {
            label: mcp.name,
            type: "mcp",
            mcpType: mcp.type,
          } satisfies ArtifactNodeData,
        });
      }
      edges.push({
        id: `e-${instNodeId}-${mcpNodeId}`,
        source: instNodeId,
        target: mcpNodeId,
        label: "uses MCP",
        style: EDGE_STYLES.mcp,
        type: "smoothstep",
      });
    }

    // Parent→child edges
    if ((inst as any).parentProject) {
      const parentPath = (inst as any).parentProject as string;
      const parent = instances.find((i) => i.projectPath === parentPath);
      if (parent) {
        edges.push({
          id: `e-parent-${parent.id}-${inst.id}`,
          source: `inst-${parent.id}`,
          target: instNodeId,
          label: "parent of",
          style: EDGE_STYLES.parent,
          type: "smoothstep",
        });
      }
    }
  }

  // Auto-layout with dagre
  return applyDagreLayout(nodes, edges);
}

// ---- Dagre layout ---------------------------------------------------------

function applyDagreLayout(
  nodes: Node[],
  edges: Edge[],
): { nodes: Node[]; edges: Edge[] } {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: "LR", nodesep: 60, ranksep: 120 });

  for (const node of nodes) {
    const width = node.type === "instanceNode" ? 200 : 160;
    const height = node.type === "instanceNode" ? 100 : 60;
    g.setNode(node.id, { width, height });
  }

  for (const edge of edges) {
    g.setEdge(edge.source, edge.target);
  }

  dagre.layout(g);

  const layoutedNodes = nodes.map((node) => {
    const nodeWithPosition = g.node(node.id);
    const width = node.type === "instanceNode" ? 200 : 160;
    const height = node.type === "instanceNode" ? 100 : 60;
    return {
      ...node,
      position: {
        x: nodeWithPosition.x - width / 2,
        y: nodeWithPosition.y - height / 2,
      },
    };
  });

  return { nodes: layoutedNodes, edges };
}

export { TYPE_COLORS };
