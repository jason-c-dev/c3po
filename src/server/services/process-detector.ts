import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';
import type { ActiveSession } from '../models/types.js';

/**
 * Check whether a process with the given PID is still alive.
 * Uses `process.kill(pid, 0)` which sends no signal but throws
 * if the process does not exist.
 */
function isPidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/**
 * Detect active Claude sessions by reading session files from
 * ~/.claude/sessions/*.json.
 *
 * Each file is expected to contain:
 *   { pid: number, sessionId: string, cwd: string, startedAt: string }
 *
 * Returns an array of ActiveSession objects with an `isAlive` field
 * indicating whether the session's process is still running.
 */
export async function detectActiveSessions(): Promise<ActiveSession[]> {
  const sessionsDir = join(homedir(), '.claude', 'sessions');
  const activeSessions: ActiveSession[] = [];

  let files: string[];
  try {
    files = await readdir(sessionsDir);
  } catch {
    // ~/.claude/sessions/ does not exist or is unreadable
    return activeSessions;
  }

  for (const file of files) {
    if (!file.endsWith('.json')) continue;

    try {
      const filePath = join(sessionsDir, file);
      const raw = await readFile(filePath, 'utf-8');
      const data = JSON.parse(raw);

      if (typeof data.pid !== 'number' || typeof data.sessionId !== 'string') {
        continue;
      }

      activeSessions.push({
        pid: data.pid,
        sessionId: data.sessionId,
        cwd: data.cwd || '',
        startedAt: data.startedAt || '',
        isAlive: isPidAlive(data.pid),
      });
    } catch {
      // Corrupt or unreadable session file — skip
      continue;
    }
  }

  return activeSessions;
}
