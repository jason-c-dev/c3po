export interface ClaudeInstance {
  id: string;
  name: string;
  projectPath: string;
  discoverySource: 'home' | 'scan' | 'both';
  /** Whether this is a project or the user's home-level Claude config */
  instanceType: 'project' | 'user-home';
  settings?: InstanceSettings;
  skills: Skill[];
  agents: Agent[];
  commands: Command[];
  claudeMd?: string;
  mcpServers: McpServer[];
  memory?: string;
  sessions: SessionIndexEntry[];
  activeSessions: ActiveSession[];
  /** If this project is nested inside another discovered project (submodule, monorepo package) */
  parentProject?: string;
  /** True if the project has no .claude/ dir, no CLAUDE.md, no sessions, and no artifacts */
  isOrphaned?: boolean;
}

export interface Skill {
  name: string;
  description: string;
  argumentHint?: string;
  filePath: string;
  content: string;
  source: 'local' | 'symlink' | 'marketplace';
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
  fullPath?: string;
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

export interface GlobalState {
  settings: Record<string, any>;
  stats: any;
  plugins: any;
}

export interface DiscoveryResult {
  instances: ClaudeInstance[];
  homeIndexCount: number;
  scanCount: number;
  totalCount: number;
  scanDurationMs: number;
}
