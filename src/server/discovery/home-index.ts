import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';
import type { SessionIndexEntry } from '../models/types.js';

export interface HomeIndexEntry {
  projectPath: string;
  encodedName: string;
  sessions: SessionIndexEntry[];
}

/**
 * Try to recover the original project path from JSONL session files
 * in the project directory. Each JSONL entry may contain a `cwd` or
 * `projectPath` field with the real path.
 */
async function recoverPathFromJsonl(projectDir: string): Promise<string | null> {
  const { open } = await import('node:fs/promises');
  try {
    const files = await readdir(projectDir);
    for (const file of files) {
      if (!file.endsWith('.jsonl')) continue;
      try {
        // Read only the last 32KB to find system messages with cwd (avoids reading huge files)
        const filePath = join(projectDir, file);
        const fstat = await stat(filePath);
        const readSize = Math.min(fstat.size, 32768);
        const fh = await open(filePath, 'r');
        const buf = Buffer.alloc(readSize);
        await fh.read(buf, 0, readSize, Math.max(0, fstat.size - readSize));
        await fh.close();

        const chunk = buf.toString('utf-8');
        const lines = chunk.split('\n');
        for (const line of lines) {
          if (!line.includes('"cwd"') && !line.includes('"projectPath"')) continue;
          try {
            const parsed = JSON.parse(line);
            if (parsed.cwd && typeof parsed.cwd === 'string') return parsed.cwd;
            if (parsed.projectPath && typeof parsed.projectPath === 'string') return parsed.projectPath;
          } catch {
            continue;
          }
        }
      } catch {
        continue;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Discover Claude instances from the home index at ~/.claude/projects/.
 * Each subdirectory corresponds to a project. The directory name encodes
 * the original project path (/ replaced with -), but since real paths
 * can contain hyphens, we ONLY trust:
 *   1. originalPath from sessions-index.json
 *   2. projectPath/cwd recovered from JSONL session files
 * We never blindly decode the directory name.
 */
export async function discoverFromHomeIndex(): Promise<HomeIndexEntry[]> {
  const projectsDir = join(homedir(), '.claude', 'projects');
  const entries: HomeIndexEntry[] = [];

  let dirEntries: string[];
  try {
    dirEntries = await readdir(projectsDir);
  } catch {
    return entries;
  }

  for (const dirName of dirEntries) {
    // Skip non-directories (e.g., .DS_Store)
    try {
      const s = await stat(join(projectsDir, dirName));
      if (!s.isDirectory()) continue;
    } catch {
      continue;
    }

    // Skip directories that look like temp/test paths
    if (dirName.includes('pytest') || dirName.includes('private-var-folders')) {
      continue;
    }

    // Skip recursive references (Claude launched from inside ~/.claude/projects/)
    if (dirName.includes('-claude-projects-')) {
      continue;
    }

    let projectPath: string | null = null;
    let sessions: SessionIndexEntry[] = [];

    // Try reading sessions-index.json for authoritative originalPath
    try {
      const indexPath = join(projectsDir, dirName, 'sessions-index.json');
      const raw = await readFile(indexPath, 'utf-8');
      const parsed = JSON.parse(raw);

      if (parsed.originalPath && typeof parsed.originalPath === 'string') {
        projectPath = parsed.originalPath;
      }

      if (Array.isArray(parsed.entries)) {
        sessions = parsed.entries;
      } else if (Array.isArray(parsed.sessions)) {
        sessions = parsed.sessions;
      } else if (Array.isArray(parsed)) {
        sessions = parsed;
      }

      // If sessions have projectPath, use it as fallback
      if (!projectPath && sessions.length > 0) {
        const sp = (sessions[0] as any).projectPath;
        if (sp && typeof sp === 'string') {
          projectPath = sp;
        }
      }
    } catch {
      // No sessions-index.json — try recovering from JSONL files
    }

    // If we still don't have a path, try JSONL files
    if (!projectPath) {
      projectPath = await recoverPathFromJsonl(join(projectsDir, dirName));
    }

    // Skip if we couldn't determine the path
    if (!projectPath) continue;

    // Verify the project directory actually exists on disk
    try {
      const s2 = await stat(projectPath);
      if (!s2.isDirectory()) continue;
    } catch {
      // Directory was deleted — skip this stale entry
      continue;
    }

    // Merge sessions index with actual JSONL files on disk.
    // The index can be stale (missing active/recent sessions, listing deleted ones).
    const projectDir = join(projectsDir, dirName);
    sessions = await mergeSessionsWithDisk(projectDir, sessions);

    entries.push({
      projectPath,
      encodedName: dirName,
      sessions,
    });
  }

  return entries;
}

/**
 * Merge sessions-index entries with actual JSONL files on disk.
 * - Adds sessions that exist on disk but aren't in the index.
 * - Removes sessions that are in the index but no longer have JSONL files.
 */
async function mergeSessionsWithDisk(
  projectDir: string,
  indexSessions: SessionIndexEntry[],
): Promise<SessionIndexEntry[]> {
  let files: string[];
  try {
    files = await readdir(projectDir);
  } catch {
    return indexSessions;
  }

  const jsonlFiles = files.filter((f) => f.endsWith('.jsonl'));
  const onDiskIds = new Set(jsonlFiles.map((f) => f.replace('.jsonl', '')));
  const indexedIds = new Set(indexSessions.map((s) => s.sessionId));

  // Keep only index entries whose JSONL still exists
  const validSessions = indexSessions.filter((s) => onDiskIds.has(s.sessionId));

  // Add sessions found on disk but missing from the index
  for (const file of jsonlFiles) {
    const sessionId = file.replace('.jsonl', '');
    if (indexedIds.has(sessionId)) continue;

    // Get basic metadata from file stats
    const filePath = join(projectDir, file);
    try {
      const fstat = await stat(filePath);
      validSessions.push({
        sessionId,
        fullPath: filePath,
        created: fstat.birthtime.toISOString(),
        modified: fstat.mtime.toISOString(),
      });
    } catch {
      continue;
    }
  }

  return validSessions;
}
