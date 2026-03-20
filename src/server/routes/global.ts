import { Router } from 'express';
import type { Request, Response } from 'express';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { discoverInstances } from '../discovery/correlator.js';
import { Cache } from '../services/cache.js';
import type { ClaudeInstance } from '../models/types.js';

const router = Router();

const cache = new Cache(60_000);

/**
 * GET /api/global/stats
 * Reads and returns the stats cache from ~/.claude/stats-cache.json.
 */
router.get('/stats', async (_req: Request, res: Response) => {
  try {
    const statsPath = join(homedir(), '.claude', 'stats-cache.json');
    const raw = await readFile(statsPath, 'utf-8');
    const stats = JSON.parse(raw);
    res.json(stats);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      res.json({});
      return;
    }
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * GET /api/global/overview
 * Returns an aggregated summary across all instances.
 */
router.get('/overview', async (_req: Request, res: Response) => {
  try {
    // Get instances from cache or discover
    let instances = cache.get<ClaudeInstance[]>('instances');
    if (!instances) {
      const result = await discoverInstances();
      instances = result.instances;
      cache.set('instances', instances, 60_000);
    }

    let totalSkills = 0;
    let totalAgents = 0;
    let totalCommands = 0;
    let totalSessions = 0;

    for (const inst of instances) {
      totalSkills += inst.skills.length;
      totalAgents += inst.agents.length;
      totalCommands += inst.commands.length;
      totalSessions += inst.sessions.length;
    }

    // Aggregate models used from stats
    const modelsUsed: string[] = [];
    try {
      const statsPath = join(homedir(), '.claude', 'stats-cache.json');
      const raw = await readFile(statsPath, 'utf-8');
      const stats = JSON.parse(raw);
      if (stats.models && typeof stats.models === 'object') {
        modelsUsed.push(...Object.keys(stats.models));
      } else if (stats.model) {
        modelsUsed.push(stats.model);
      }
    } catch {
      // Stats file may not exist
    }

    res.json({
      totalInstances: instances.length,
      totalSkills,
      totalAgents,
      totalCommands,
      totalSessions,
      modelsUsed,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * GET /api/global/history
 * Reads ~/.claude/history.jsonl and returns the last N entries.
 * Query params: limit (default 100)
 */
router.get('/history', async (req: Request, res: Response) => {
  try {
    const limit = Math.max(1, parseInt(req.query.limit as string, 10) || 100);
    const historyPath = join(homedir(), '.claude', 'history.jsonl');

    let raw: string;
    try {
      raw = await readFile(historyPath, 'utf-8');
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        res.json([]);
        return;
      }
      throw err;
    }

    const lines = raw.split('\n').filter((line) => line.trim());
    // Take the last `limit` entries
    const recentLines = lines.slice(-limit);
    const entries: any[] = [];
    for (const line of recentLines) {
      try {
        entries.push(JSON.parse(line));
      } catch {
        // Skip malformed lines
      }
    }

    res.json(entries);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * GET /api/global/plugins
 * Reads and returns ~/.claude/plugins/installed_plugins.json.
 */
router.get('/plugins', async (_req: Request, res: Response) => {
  try {
    const pluginsPath = join(
      homedir(),
      '.claude',
      'plugins',
      'installed_plugins.json',
    );
    const raw = await readFile(pluginsPath, 'utf-8');
    const plugins = JSON.parse(raw);
    res.json(plugins);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      res.json([]);
      return;
    }
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
