import { resolve, basename, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { discoverFromHomeIndex } from './home-index.js';
import { scanDirectory } from './scanner.js';
import {
  parseSettings,
  parseSkills,
  parseAgents,
  parseCommands,
  parseMcpConfig,
  parseClaudeMd,
  parseMemory,
} from './parsers.js';
import { detectActiveSessions } from '../services/process-detector.js';
import type { ClaudeInstance, ActiveSession, DiscoveryResult } from '../models/types.js';

export interface DiscoverOptions {
  /** Root directory for scanning (defaults to user home). */
  root?: string;
  /** Only use the home index, skip directory scanning. */
  homeOnly?: boolean;
  /** Only use directory scanning, skip the home index. */
  scanOnly?: boolean;
}

/**
 * Generate a stable ID for a project based on its resolved path.
 */
function makeId(projectPath: string): string {
  return createHash('sha256').update(projectPath).digest('hex').slice(0, 12);
}

/**
 * Encode a project path to the directory name used under ~/.claude/projects/.
 * `/Users/alice/dev/myproject` -> `-Users-alice-dev-myproject`
 */
function encodeProjectPath(projectPath: string): string {
  return projectPath.replace(/\//g, '-');
}

/**
 * Populate a ClaudeInstance with parsed data from the filesystem.
 */
async function populateInstance(
  instance: ClaudeInstance,
): Promise<ClaudeInstance> {
  const claudeDir = resolve(instance.projectPath, '.claude');
  const encodedPath = encodeProjectPath(instance.projectPath);

  const [settings, skills, agents, commands, mcpServers, claudeMd, memory] =
    await Promise.all([
      parseSettings(instance.projectPath),
      parseSkills(claudeDir),
      parseAgents(claudeDir),
      parseCommands(claudeDir),
      parseMcpConfig(instance.projectPath),
      parseClaudeMd(instance.projectPath),
      parseMemory(instance.projectPath),
    ]);

  instance.settings = settings;
  instance.skills = skills;
  instance.agents = agents;
  instance.commands = commands;
  instance.mcpServers = mcpServers;
  instance.claudeMd = claudeMd;
  instance.memory = memory;

  return instance;
}

/**
 * Resolve a working directory to its project root by walking up the tree
 * looking for a `.claude/` directory, or stopping at a known project path.
 */
async function resolveProjectRoot(
  cwd: string,
  knownPaths: Set<string>,
): Promise<string> {
  let dir = resolve(cwd);
  while (dir !== '/') {
    if (knownPaths.has(dir)) return dir;
    try {
      await access(join(dir, '.claude'));
      return dir;
    } catch {
      // no .claude here, walk up
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  // Fallback: return the original cwd
  return resolve(cwd);
}

/**
 * Discover all Claude instances by combining results from the home index
 * and directory scanning. Deduplicates by resolved absolute path.
 */
export async function discoverInstances(
  options: DiscoverOptions = {},
): Promise<DiscoveryResult> {
  const startTime = Date.now();
  const { root, homeOnly = false, scanOnly = false } = options;

  // Map of resolved path -> { instance, source }
  const pathMap = new Map<
    string,
    { instance: ClaudeInstance; source: 'home' | 'scan' }
  >();

  let homeIndexCount = 0;
  let scanCount = 0;

  // Step 1: Discover from home index
  if (!scanOnly) {
    const homeEntries = await discoverFromHomeIndex();
    homeIndexCount = homeEntries.length;

    for (const entry of homeEntries) {
      const resolvedPath = resolve(entry.projectPath);
      if (!pathMap.has(resolvedPath)) {
        pathMap.set(resolvedPath, {
          instance: {
            id: makeId(resolvedPath),
            name: resolvedPath === homedir() ? 'User Settings' : basename(resolvedPath),
            projectPath: resolvedPath,
            discoverySource: 'home',
            instanceType: resolvedPath === homedir() ? 'user-home' : 'project',
            skills: [],
            agents: [],
            commands: [],
            mcpServers: [],
            sessions: entry.sessions,
            activeSessions: [],
          },
          source: 'home',
        });
      }
    }
  }

  // Step 2: Discover from directory scanning
  if (!homeOnly && root) {
    const scannedPaths = await scanDirectory(root);
    scanCount = scannedPaths.length;

    for (const projectPath of scannedPaths) {
      const resolvedPath = resolve(projectPath);
      if (pathMap.has(resolvedPath)) {
        // Already found from home index — mark as both
        const existing = pathMap.get(resolvedPath)!;
        existing.instance.discoverySource = 'both';
      } else {
        pathMap.set(resolvedPath, {
          instance: {
            id: makeId(resolvedPath),
            name: basename(resolvedPath),
            projectPath: resolvedPath,
            discoverySource: 'scan',
            instanceType: 'project',
            skills: [],
            agents: [],
            commands: [],
            mcpServers: [],
            sessions: [],
            activeSessions: [],
          },
          source: 'scan',
        });
      }
    }
  }

  // Step 3: Integrate active sessions into discovery
  const activeSessions = await detectActiveSessions();
  const knownPaths = new Set(pathMap.keys());

  for (const session of activeSessions) {
    if (!session.cwd) continue;
    const projectRoot = await resolveProjectRoot(session.cwd, knownPaths);
    const resolvedRoot = resolve(projectRoot);

    if (!pathMap.has(resolvedRoot)) {
      // Active session's project not yet discovered — add it
      pathMap.set(resolvedRoot, {
        instance: {
          id: makeId(resolvedRoot),
          name: basename(resolvedRoot),
          projectPath: resolvedRoot,
          discoverySource: 'home',
          instanceType: 'project',
          skills: [],
          agents: [],
          commands: [],
          mcpServers: [],
          sessions: [],
          activeSessions: [],
        },
        source: 'home',
      });
      knownPaths.add(resolvedRoot);
    }

    // Attach the active session to the matching instance
    const entry = pathMap.get(resolvedRoot)!;
    entry.instance.activeSessions.push(session);
  }

  // Step 4: Populate all instances with parsed data
  const instances = Array.from(pathMap.values()).map((e) => e.instance);
  await Promise.all(instances.map(populateInstance));

  // Step 4b: Mark orphaned instances — no real project content
  // Note: mcpServers excluded — global MCP servers are inherited by all instances
  for (const inst of instances) {
    if (inst.instanceType === 'user-home') continue;
    const hasArtifacts = inst.skills.length > 0 || inst.agents.length > 0 ||
      inst.commands.length > 0;
    const hasContent = hasArtifacts || inst.claudeMd || inst.memory ||
      inst.sessions.length > 0 || inst.settings;
    if (!hasContent) {
      inst.isOrphaned = true;
    }
  }

  // Step 5: Detect nested projects (submodules, monorepo packages)
  // Only mark as nested if:
  //   1. The child is 2+ path segments deep inside the parent
  //   2. The parent is a real project (has CLAUDE.md, skills, agents, or commands)
  // This avoids treating ~/dev as a parent of everything inside it.
  const sortedPaths = instances
    .map((i) => i.projectPath)
    .sort((a, b) => b.length - a.length);

  const realProjectPaths = new Set(
    instances
      .filter((i) =>
        i.claudeMd || i.skills.length > 0 || i.agents.length > 0 || i.commands.length > 0,
      )
      .map((i) => i.projectPath),
  );

  for (const inst of instances) {
    for (const candidate of sortedPaths) {
      if (
        candidate !== inst.projectPath &&
        candidate.length < inst.projectPath.length &&
        inst.projectPath.startsWith(candidate + '/')
      ) {
        const relativePath = inst.projectPath.slice(candidate.length + 1);
        const depth = relativePath.split('/').length;
        if (depth >= 2 && realProjectPaths.has(candidate)) {
          inst.parentProject = candidate;
        }
        break;
      }
    }
  }

  const scanDurationMs = Date.now() - startTime;

  return {
    instances,
    homeIndexCount,
    scanCount,
    totalCount: instances.length,
    scanDurationMs,
  };
}
