// ---------------------------------------------------------------------------
// C3PO API Client – typed fetch wrapper for the Project Observatory REST API
// ---------------------------------------------------------------------------

const BASE_URL = "/api";

// ---- Server Types ---------------------------------------------------------
// Mirrors src/server/models/types.ts exactly.

export interface ClaudeInstance {
  id: string;
  name: string;
  projectPath: string;
  discoverySource: "home" | "scan" | "both";
  settings?: InstanceSettings;
  skills: Skill[];
  agents: Agent[];
  commands: Command[];
  claudeMd?: string;
  mcpServers: McpServer[];
  memory?: string;
  sessions: SessionIndexEntry[];
  activeSessions: ActiveSession[];
}

export interface Skill {
  name: string;
  description: string;
  argumentHint?: string;
  filePath: string;
  content: string;
  source: "local" | "symlink" | "marketplace";
}

export interface Agent {
  name: string;
  title: string;
  purpose: string;
  skillsUsed: string[];
  filePath: string;
  content: string;
}

export interface Command {
  name: string;
  slashName: string;
  description: string;
  filePath: string;
  content: string;
}

export interface McpServer {
  name: string;
  type: string;
  command: string;
  args: string[];
  env?: Record<string, string>;
}

export interface InstanceSettings {
  shared?: Record<string, any>;
  local?: Record<string, any>;
  mergedPermissions: string[];
}

export interface SessionIndexEntry {
  sessionId: string;
  firstPrompt?: string;
  summary?: string;
  messageCount?: number;
  created: string;
  modified: string;
  gitBranch?: string;
  isSidechain?: boolean;
}

export interface ActiveSession {
  pid: number;
  sessionId: string;
  cwd: string;
  startedAt: string;
  isAlive: boolean;
}

export interface SessionMessage {
  type: string;
  uuid?: string;
  timestamp: string;
  message: any;
  model?: string;
}

// ---- Response Types -------------------------------------------------------

export interface PaginatedMessages {
  messages: SessionMessage[];
  total: number;
  hasMore: boolean;
}

export interface ClaudeMdResponse {
  content: string | null;
}

export interface MemoryResponse {
  content: string | null;
}

// ---- Helper Types ---------------------------------------------------------

/** Lightweight summary derived from a full ClaudeInstance. */
export interface InstanceSummary {
  id: string;
  name: string;
  projectPath: string;
  discoverySource: "home" | "scan" | "both";
  skillCount: number;
  agentCount: number;
  commandCount: number;
  sessionCount: number;
  activeSessionCount: number;
  mcpServerCount: number;
  hasClaudeMd: boolean;
  hasMemory: boolean;
}

/** Extract a lightweight summary from a full ClaudeInstance. */
export function getInstanceSummary(instance: ClaudeInstance): InstanceSummary {
  return {
    id: instance.id,
    name: instance.name,
    projectPath: instance.projectPath,
    discoverySource: instance.discoverySource,
    skillCount: instance.skills.length,
    agentCount: instance.agents.length,
    commandCount: instance.commands.length,
    sessionCount: instance.sessions.length,
    activeSessionCount: instance.activeSessions.length,
    mcpServerCount: instance.mcpServers.length,
    hasClaudeMd: instance.claudeMd != null,
    hasMemory: instance.memory != null,
  };
}

// ---- Error Handling -------------------------------------------------------

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// ---- Fetch Wrapper --------------------------------------------------------

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const url = `${BASE_URL}${path}`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };

  const response = await fetch(url, { ...options, headers });

  if (!response.ok) {
    let message = `Request failed: ${response.status} ${response.statusText}`;
    try {
      const body = await response.json();
      if (body?.error) {
        message = body.error;
      }
    } catch {
      // ignore parse error
    }
    throw new ApiError(response.status, message);
  }

  // Handle 204 No Content
  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

// ---- Instances ------------------------------------------------------------

export interface DiscoveryResult {
  instances: ClaudeInstance[];
  homeIndexCount: number;
  scanCount: number;
  totalCount: number;
  scanDurationMs: number;
}

/** GET /api/instances/discover – triggers fresh discovery, returns full list. */
export async function discoverInstances(): Promise<ClaudeInstance[]> {
  const result = await request<DiscoveryResult>("/instances/discover");
  return result.instances;
}

/** GET /api/instances – returns cached instance list. */
export function getInstances(): Promise<ClaudeInstance[]> {
  return request<ClaudeInstance[]>("/instances");
}

/** GET /api/instances/:id – returns a single instance by id. */
export function getInstance(id: string, refresh = false): Promise<ClaudeInstance> {
  const qs = refresh ? '?refresh=true' : '';
  return request<ClaudeInstance>(`/instances/${encodeURIComponent(id)}${qs}`);
}

/** POST /api/instances/:id/launch – launch a Claude Code session in a new terminal. */
export function launchSession(instanceId: string, resume = false): Promise<{ success: boolean }> {
  return request<{ success: boolean }>(`/instances/${encodeURIComponent(instanceId)}/launch`, {
    method: 'POST',
    body: JSON.stringify({ resume }),
  });
}

/** DELETE /api/instances/:id – remove an orphaned instance from ~/.claude/projects/. */
export function removeInstance(instanceId: string): Promise<{ success: boolean }> {
  return request<{ success: boolean }>(`/instances/${encodeURIComponent(instanceId)}`, {
    method: 'DELETE',
  });
}

/** POST /api/instances/:id/focus – focus the terminal running this project's session. */
export function focusSession(instanceId: string): Promise<{ success: boolean }> {
  return request<{ success: boolean }>(`/instances/${encodeURIComponent(instanceId)}/focus`, {
    method: 'POST',
  });
}

// ---- Sessions -------------------------------------------------------------

/** GET /api/sessions/active – returns all active sessions across instances. */
export function getActiveSessions(): Promise<ActiveSession[]> {
  return request<ActiveSession[]>("/sessions/active");
}

/** GET /api/sessions/:instanceId – returns session index for an instance. */
export function getSessionIndex(instanceId: string): Promise<SessionIndexEntry[]> {
  return request<SessionIndexEntry[]>(
    `/sessions/${encodeURIComponent(instanceId)}`,
  );
}

/** GET /api/sessions/:instanceId/:sessionId – returns paginated messages. */
export function getSessionMessages(
  instanceId: string,
  sessionId: string,
  options?: { offset?: number; limit?: number },
): Promise<PaginatedMessages> {
  const params = new URLSearchParams();
  if (options?.offset !== undefined) params.set("offset", String(options.offset));
  if (options?.limit !== undefined) params.set("limit", String(options.limit));
  const qs = params.toString();
  return request<PaginatedMessages>(
    `/sessions/${encodeURIComponent(instanceId)}/${encodeURIComponent(sessionId)}${qs ? `?${qs}` : ""}`,
  );
}

// ---- Settings -------------------------------------------------------------

/** GET /api/settings/global – returns global settings. */
export function getGlobalSettings(): Promise<Record<string, any>> {
  return request<Record<string, any>>("/settings/global");
}

/** PUT /api/settings/global – writes global settings. */
export function updateGlobalSettings(
  data: Record<string, any>,
): Promise<Record<string, any>> {
  return request<Record<string, any>>("/settings/global", {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

/** GET /api/settings/:instanceId/:type – returns instance settings (shared or local). */
export function getInstanceSettings(
  instanceId: string,
  type: "shared" | "local",
): Promise<Record<string, any>> {
  return request<Record<string, any>>(
    `/settings/${encodeURIComponent(instanceId)}/${encodeURIComponent(type)}`,
  );
}

/** PUT /api/settings/:instanceId/:type – writes instance settings (shared or local). */
export function updateInstanceSettings(
  instanceId: string,
  type: "shared" | "local",
  data: Record<string, any>,
): Promise<Record<string, any>> {
  return request<Record<string, any>>(
    `/settings/${encodeURIComponent(instanceId)}/${encodeURIComponent(type)}`,
    {
      method: "PUT",
      body: JSON.stringify(data),
    },
  );
}

// ---- Artifacts ------------------------------------------------------------

/** GET /api/artifacts/:instanceId/skills – returns skills for an instance. */
export function getSkills(instanceId: string): Promise<Skill[]> {
  return request<Skill[]>(
    `/artifacts/${encodeURIComponent(instanceId)}/skills`,
  );
}

/** GET /api/artifacts/:instanceId/agents – returns agents for an instance. */
export function getAgents(instanceId: string): Promise<Agent[]> {
  return request<Agent[]>(
    `/artifacts/${encodeURIComponent(instanceId)}/agents`,
  );
}

/** GET /api/artifacts/:instanceId/commands – returns commands for an instance. */
export function getCommands(instanceId: string): Promise<Command[]> {
  return request<Command[]>(
    `/artifacts/${encodeURIComponent(instanceId)}/commands`,
  );
}

/** GET /api/artifacts/:instanceId/claude-md – returns CLAUDE.md content. */
export function getClaudeMd(instanceId: string): Promise<ClaudeMdResponse> {
  return request<ClaudeMdResponse>(
    `/artifacts/${encodeURIComponent(instanceId)}/claude-md`,
  );
}

/** PUT /api/artifacts/:instanceId/claude-md – writes CLAUDE.md content. */
export function updateClaudeMd(
  instanceId: string,
  content: string,
): Promise<void> {
  return request<void>(
    `/artifacts/${encodeURIComponent(instanceId)}/claude-md`,
    {
      method: "PUT",
      body: JSON.stringify({ content }),
    },
  );
}

/** GET /api/artifacts/:instanceId/mcp – returns MCP servers for an instance. */
export function getMcpServers(instanceId: string): Promise<McpServer[]> {
  return request<McpServer[]>(
    `/artifacts/${encodeURIComponent(instanceId)}/mcp`,
  );
}

/** GET /api/artifacts/:instanceId/memory – returns memory content. */
export function getMemory(instanceId: string): Promise<MemoryResponse> {
  return request<MemoryResponse>(
    `/artifacts/${encodeURIComponent(instanceId)}/memory`,
  );
}

/** PUT /api/artifacts/:instanceId/skills/:skillName – writes skill content. */
export function updateSkill(
  instanceId: string,
  skillName: string,
  content: string,
): Promise<void> {
  return request<void>(
    `/artifacts/${encodeURIComponent(instanceId)}/skills/${encodeURIComponent(skillName)}`,
    {
      method: "PUT",
      body: JSON.stringify({ content }),
    },
  );
}

/** PUT /api/artifacts/:instanceId/agents/:agentName – writes agent content. */
export function updateAgent(
  instanceId: string,
  agentName: string,
  content: string,
): Promise<void> {
  return request<void>(
    `/artifacts/${encodeURIComponent(instanceId)}/agents/${encodeURIComponent(agentName)}`,
    {
      method: "PUT",
      body: JSON.stringify({ content }),
    },
  );
}

/** PUT /api/artifacts/:instanceId/commands/:commandName – writes command content. */
export function updateCommand(
  instanceId: string,
  commandName: string,
  content: string,
): Promise<void> {
  return request<void>(
    `/artifacts/${encodeURIComponent(instanceId)}/commands/${encodeURIComponent(commandName)}`,
    {
      method: "PUT",
      body: JSON.stringify({ content }),
    },
  );
}

/** PUT /api/artifacts/:instanceId/memory – writes memory content. */
export function updateMemory(
  instanceId: string,
  content: string,
): Promise<void> {
  return request<void>(
    `/artifacts/${encodeURIComponent(instanceId)}/memory`,
    {
      method: "PUT",
      body: JSON.stringify({ content }),
    },
  );
}

// ---- Global ---------------------------------------------------------------

/** GET /api/global/stats – returns aggregate statistics. */
export function getGlobalStats(): Promise<Record<string, any>> {
  return request<Record<string, any>>("/global/stats");
}

/** GET /api/global/overview – returns a high-level overview summary. */
export function getGlobalOverview(): Promise<Record<string, any>> {
  return request<Record<string, any>>("/global/overview");
}

/** GET /api/global/history – returns history entries with optional limit. */
export function getGlobalHistory(limit?: number): Promise<Record<string, any>[]> {
  const params = new URLSearchParams();
  if (limit !== undefined) params.set("limit", String(limit));
  const qs = params.toString();
  return request<Record<string, any>[]>(`/global/history${qs ? `?${qs}` : ""}`);
}

/** GET /api/global/plugins – returns plugins configuration. */
export function getGlobalPlugins(): Promise<Record<string, any>> {
  return request<Record<string, any>>("/global/plugins");
}
