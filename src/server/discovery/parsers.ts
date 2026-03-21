import { readdir, readFile, stat, lstat } from 'node:fs/promises';
import { join, basename } from 'node:path';
import { homedir } from 'node:os';
import matter from 'gray-matter';
import type {
  InstanceSettings,
  Skill,
  Agent,
  Command,
  McpServer,
  SessionIndexEntry,
} from '../models/types.js';

/**
 * Parse shared and local settings for a project.
 * Reads .claude/settings.json and .claude/settings.local.json,
 * merges their permissions arrays.
 */
export async function parseSettings(
  projectPath: string,
): Promise<InstanceSettings | undefined> {
  const claudeDir = join(projectPath, '.claude');
  let shared: Record<string, any> | undefined;
  let local: Record<string, any> | undefined;

  try {
    const raw = await readFile(join(claudeDir, 'settings.json'), 'utf-8');
    shared = JSON.parse(raw);
  } catch {
    // No shared settings
  }

  try {
    const raw = await readFile(
      join(claudeDir, 'settings.local.json'),
      'utf-8',
    );
    local = JSON.parse(raw);
  } catch {
    // No local settings
  }

  if (!shared && !local) return undefined;

  const sharedPerms: string[] = Array.isArray(shared?.permissions)
    ? shared.permissions
    : [];
  const localPerms: string[] = Array.isArray(local?.permissions)
    ? local.permissions
    : [];
  const mergedPermissions = [...new Set([...sharedPerms, ...localPerms])];

  return { shared, local, mergedPermissions };
}

/**
 * Parse skills from .claude/skills/<skillName>/SKILL.md files.
 * Uses gray-matter to extract frontmatter (name, description, argumentHint).
 */
export async function parseSkills(claudeDir: string): Promise<Skill[]> {
  const skillsDir = join(claudeDir, 'skills');
  const skills: Skill[] = [];

  let skillDirs: string[];
  try {
    skillDirs = await readdir(skillsDir);
  } catch {
    return skills;
  }

  for (const dirName of skillDirs) {
    const filePath = join(skillsDir, dirName, 'SKILL.md');
    try {
      const raw = await readFile(filePath, 'utf-8');
      const { data, content } = matter(raw);

      // Determine if the skill file is a symlink (marketplace or symlink source)
      let source: Skill['source'] = 'local';
      try {
        const lstats = await lstat(filePath);
        if (lstats.isSymbolicLink()) {
          source = 'symlink';
        }
      } catch {
        // keep as local
      }

      skills.push({
        name: (data.name as string) || dirName,
        description: (data.description as string) || '',
        argumentHint: data.argumentHint as string | undefined,
        filePath,
        content: content.trim(),
        source,
      });
    } catch {
      // Unreadable skill — skip
      continue;
    }
  }

  return skills;
}

/**
 * Parse agents from .claude/agents/*.md files.
 * Extracts title from the first `# Heading` line and purpose from the body.
 */
export async function parseAgents(claudeDir: string): Promise<Agent[]> {
  const agentsDir = join(claudeDir, 'agents');
  const agents: Agent[] = [];

  let files: string[];
  try {
    files = await readdir(agentsDir);
  } catch {
    return agents;
  }

  for (const file of files) {
    if (!file.endsWith('.md')) continue;
    const filePath = join(agentsDir, file);
    try {
      const raw = await readFile(filePath, 'utf-8');
      const lines = raw.split('\n');

      // Extract title from first heading
      let title = basename(file, '.md');
      const headingLine = lines.find((l) => l.startsWith('# '));
      if (headingLine) {
        title = headingLine.replace(/^#\s+/, '').trim();
      }

      // Extract purpose/description: first non-empty prose paragraph in the file
      // (skip headings, look across all sections until we find a real sentence)
      let purpose = '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('-') || trimmed.startsWith('*') || trimmed.startsWith('|')) continue;
        // Found a prose line — use it as the description
        purpose = trimmed;
        break;
      }

      const skillsUsed: string[] = [];

      agents.push({
        name: basename(file, '.md'),
        title,
        purpose,
        skillsUsed,
        filePath,
        content: raw,
      });
    } catch {
      continue;
    }
  }

  return agents;
}

/**
 * Parse commands from .claude/commands/*.md files.
 * The filename (without extension) becomes the /slashName.
 * Description is extracted from the first line of content.
 */
export async function parseCommands(claudeDir: string): Promise<Command[]> {
  const commandsDir = join(claudeDir, 'commands');
  const commands: Command[] = [];

  let files: string[];
  try {
    files = await readdir(commandsDir);
  } catch {
    return commands;
  }

  for (const file of files) {
    if (!file.endsWith('.md')) continue;
    const filePath = join(commandsDir, file);
    try {
      const raw = await readFile(filePath, 'utf-8');
      const name = basename(file, '.md');
      const { data, content } = matter(raw);

      // Description from frontmatter, or first prose line after heading
      let description = (data.description as string) || '';
      if (!description) {
        for (const line of content.split('\n')) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) continue;
          description = trimmed;
          break;
        }
      }

      commands.push({
        name,
        slashName: `/${name}`,
        description,
        filePath,
        content: content.trim(),
      });
    } catch {
      continue;
    }
  }

  return commands;
}

/**
 * Extract MCP servers from a servers map object.
 */
function extractServers(serversMap: Record<string, any>): McpServer[] {
  const servers: McpServer[] = [];
  for (const [name, config] of Object.entries<any>(serversMap)) {
    if (!config || typeof config !== 'object') continue;
    servers.push({
      name,
      type: config.type || 'stdio',
      command: config.command || '',
      args: Array.isArray(config.args) ? config.args : [],
      env: config.env,
    });
  }
  return servers;
}

/**
 * Parse MCP server configuration from multiple sources:
 * 1. <project>/.mcp.json — project-local MCP config
 * 2. ~/.claude.json → mcpServers — global user MCP servers
 * 3. ~/.claude.json → projects[projectPath].mcpServers — project-scoped servers in global config
 */
export async function parseMcpConfig(
  projectPath: string,
): Promise<McpServer[]> {
  const servers: McpServer[] = [];
  const seen = new Set<string>();

  // 1. Project-local .mcp.json
  try {
    const raw = await readFile(join(projectPath, '.mcp.json'), 'utf-8');
    const parsed = JSON.parse(raw);
    const map = parsed.mcpServers || parsed.servers || {};
    for (const s of extractServers(map)) {
      seen.add(s.name);
      servers.push(s);
    }
  } catch {
    // No .mcp.json
  }

  // 2 & 3. ~/.claude.json — global and project-scoped
  try {
    const raw = await readFile(join(homedir(), '.claude.json'), 'utf-8');
    const config = JSON.parse(raw);

    // Global MCP servers
    if (config.mcpServers && typeof config.mcpServers === 'object') {
      for (const s of extractServers(config.mcpServers)) {
        if (!seen.has(s.name)) {
          seen.add(s.name);
          servers.push(s);
        }
      }
    }

    // Project-scoped MCP servers
    if (config.projects && typeof config.projects === 'object') {
      const projectConfig = config.projects[projectPath];
      if (projectConfig?.mcpServers && typeof projectConfig.mcpServers === 'object') {
        for (const s of extractServers(projectConfig.mcpServers)) {
          if (!seen.has(s.name)) {
            seen.add(s.name);
            servers.push(s);
          }
        }
      }
    }

    // claude.ai OAuth-based MCP servers (Gmail, Google Calendar, etc.)
    if (Array.isArray(config.claudeAiMcpEverConnected)) {
      for (const name of config.claudeAiMcpEverConnected) {
        if (typeof name === 'string' && !seen.has(name)) {
          seen.add(name);
          servers.push({
            name,
            type: 'claude.ai',
            command: '',
            args: [],
          });
        }
      }
    }
  } catch {
    // No ~/.claude.json
  }

  // 4. Built-in plugin MCP servers from ~/.claude/plugins/installed_plugins.json
  try {
    const pluginsPath = join(homedir(), '.claude', 'plugins', 'installed_plugins.json');
    const raw = await readFile(pluginsPath, 'utf-8');
    const parsed = JSON.parse(raw);
    if (parsed.plugins && typeof parsed.plugins === 'object') {
      for (const [pluginId, installs] of Object.entries<any>(parsed.plugins)) {
        // pluginId format: "context-mode@context-mode" -> extract display name
        const displayName = `plugin:${pluginId.split('@')[0]}`;
        if (!seen.has(displayName)) {
          seen.add(displayName);
          const install = Array.isArray(installs) ? installs[0] : null;
          servers.push({
            name: displayName,
            type: 'plugin',
            command: install?.installPath ?? '',
            args: [],
          });
        }
      }
    }
  } catch {
    // No installed_plugins.json
  }

  return servers;
}

/**
 * Parse the session index for a project from ~/.claude/projects/<encodedPath>/sessions-index.json.
 */
export async function parseSessionIndex(
  encodedPath: string,
): Promise<SessionIndexEntry[]> {
  const indexPath = join(
    homedir(),
    '.claude',
    'projects',
    encodedPath,
    'sessions-index.json',
  );
  try {
    const raw = await readFile(indexPath, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.entries)) return parsed.entries;
    if (Array.isArray(parsed.sessions)) return parsed.sessions;
    if (Array.isArray(parsed)) return parsed;
    return [];
  } catch {
    return [];
  }
}

/**
 * Read the CLAUDE.md file from the project root, if it exists.
 */
export async function parseClaudeMd(
  projectPath: string,
): Promise<string | undefined> {
  try {
    return await readFile(join(projectPath, 'CLAUDE.md'), 'utf-8');
  } catch {
    return undefined;
  }
}

/**
 * Read the memory file from ~/.claude/projects/<encoded>/memory/MEMORY.md.
 * Memory is stored at the user level per-project, not inside the project directory.
 */
export async function parseMemory(
  projectPath: string,
): Promise<string | undefined> {
  const encoded = projectPath.replace(/\//g, '-');
  const memoryPath = join(
    homedir(),
    '.claude',
    'projects',
    encoded,
    'memory',
    'MEMORY.md',
  );
  try {
    return await readFile(memoryPath, 'utf-8');
  } catch {
    return undefined;
  }
}
