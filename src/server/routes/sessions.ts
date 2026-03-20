import { Router } from 'express';
import type { Request, Response } from 'express';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { detectActiveSessions } from '../services/process-detector.js';
import { discoverInstances } from '../discovery/correlator.js';
import { Cache } from '../services/cache.js';
import type { ClaudeInstance, SessionMessage } from '../models/types.js';

const router = Router();

const cache = new Cache(60_000);

/**
 * Find a single instance by ID from the cached instance list.
 */
async function getInstanceById(id: string): Promise<ClaudeInstance | undefined> {
  let instances = cache.get<ClaudeInstance[]>('instances');
  if (!instances) {
    const result = await discoverInstances();
    instances = result.instances;
    cache.set('instances', instances, 60_000);
  }
  return instances.find((inst) => inst.id === id);
}

/**
 * Encode a project path to the directory name used under ~/.claude/projects/.
 * `/Users/alice/dev/myproject` -> `-Users-alice-dev-myproject`
 */
function encodeProjectPath(projectPath: string): string {
  return projectPath.replace(/\//g, '-');
}

/**
 * GET /api/sessions/active
 * Returns all currently active Claude sessions.
 */
router.get('/active', async (_req: Request, res: Response) => {
  try {
    const sessions = await detectActiveSessions();
    res.json(sessions);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * GET /api/sessions/:instanceId
 * Returns session index entries for a given instance.
 */
router.get('/:instanceId', async (req: Request, res: Response) => {
  try {
    const instance = await getInstanceById(req.params.instanceId as string);
    if (!instance) {
      res.status(404).json({ error: 'Instance not found' });
      return;
    }
    res.json(instance.sessions);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * GET /api/sessions/:instanceId/:sessionId
 * Reads the JSONL conversation file and returns paginated messages.
 * Query params: offset (default 0), limit (default 50)
 */
router.get('/:instanceId/:sessionId', async (req: Request, res: Response) => {
  try {
    const instance = await getInstanceById(req.params.instanceId as string);
    if (!instance) {
      res.status(404).json({ error: 'Instance not found' });
      return;
    }

    const sessionId = req.params.sessionId as string;

    // Try to find the JSONL path from the session entry's fullPath first
    const sessionEntry = instance.sessions.find((s) => s.sessionId === sessionId);
    let jsonlPath = sessionEntry?.fullPath;

    // Fallback: construct path from encoded project path
    if (!jsonlPath) {
      const encodedPath = encodeProjectPath(instance.projectPath);
      jsonlPath = join(
        homedir(),
        '.claude',
        'projects',
        encodedPath,
        `${sessionId}.jsonl`,
      );
    }

    let raw: string;
    try {
      raw = await readFile(jsonlPath, 'utf-8');
    } catch {
      res.status(404).json({ error: 'Session conversation file not found' });
      return;
    }

    // Filter out noise: progress updates, file-history-snapshot, and other
    // non-conversational message types that clutter the session view
    const SKIP_TYPES = new Set(['progress', 'file-history-snapshot', 'summary']);

    const lines = raw.split('\n').filter((line) => line.trim());
    const allMessages: SessionMessage[] = [];
    for (const line of lines) {
      try {
        const parsed = JSON.parse(line) as SessionMessage;
        if (SKIP_TYPES.has(parsed.type)) continue;
        allMessages.push(parsed);
      } catch {
        // Skip malformed lines
      }
    }

    // Paginate from the END (newest first). `page` is 0-indexed from the newest.
    // Page 0 = last N messages, page 1 = the N before that, etc.
    const page = Math.max(0, parseInt(req.query.page as string, 10) || 0);
    const limit = Math.max(1, parseInt(req.query.limit as string, 10) || 50);
    const total = allMessages.length;

    // Calculate slice from end
    const endIdx = total - (page * limit);
    const startIdx = Math.max(0, endIdx - limit);
    const messages = allMessages.slice(startIdx, endIdx);
    const hasMore = startIdx > 0;

    res.json({ messages, total, hasMore });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
