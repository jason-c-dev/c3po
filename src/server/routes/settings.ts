import { Router } from 'express';
import type { Request, Response } from 'express';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { safeWriteFile } from '../services/file-editor.js';
import { discoverInstances } from '../discovery/correlator.js';
import { Cache } from '../services/cache.js';
import type { ClaudeInstance } from '../models/types.js';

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
 * GET /api/settings/global
 * Reads and returns the global settings from ~/.claude/settings.json.
 */
router.get('/global', async (_req: Request, res: Response) => {
  try {
    const settingsPath = join(homedir(), '.claude', 'settings.json');
    const raw = await readFile(settingsPath, 'utf-8');
    const settings = JSON.parse(raw);
    res.json(settings);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      res.json({});
      return;
    }
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * PUT /api/settings/global
 * Writes the global settings to ~/.claude/settings.json.
 */
router.put('/global', async (req: Request, res: Response) => {
  try {
    const body = req.body;
    if (typeof body !== 'object' || body === null) {
      res.status(400).json({ error: 'Request body must be a valid JSON object' });
      return;
    }
    const content = JSON.stringify(body, null, 2);
    const settingsPath = join(homedir(), '.claude', 'settings.json');
    await safeWriteFile(settingsPath, content);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * GET /api/settings/:instanceId/:type
 * Reads the shared or local settings file for an instance.
 * :type must be 'shared' (settings.json) or 'local' (settings.local.json).
 */
router.get('/:instanceId/:type', async (req: Request, res: Response) => {
  try {
    const instanceId = req.params.instanceId as string;
    const type = req.params.type as string;
    if (type !== 'shared' && type !== 'local') {
      res.status(400).json({ error: 'Type must be "shared" or "local"' });
      return;
    }

    const instance = await getInstanceById(instanceId);
    if (!instance) {
      res.status(404).json({ error: 'Instance not found' });
      return;
    }

    const filename = type === 'shared' ? 'settings.json' : 'settings.local.json';
    const filePath = join(instance.projectPath, '.claude', filename);

    try {
      const raw = await readFile(filePath, 'utf-8');
      const settings = JSON.parse(raw);
      res.json(settings);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        res.json({});
        return;
      }
      throw err;
    }
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * PUT /api/settings/:instanceId/:type
 * Writes the shared or local settings file for an instance.
 * :type must be 'shared' (settings.json) or 'local' (settings.local.json).
 */
router.put('/:instanceId/:type', async (req: Request, res: Response) => {
  try {
    const instanceId = req.params.instanceId as string;
    const type = req.params.type as string;
    if (type !== 'shared' && type !== 'local') {
      res.status(400).json({ error: 'Type must be "shared" or "local"' });
      return;
    }

    const body = req.body;
    if (typeof body !== 'object' || body === null) {
      res.status(400).json({ error: 'Request body must be a valid JSON object' });
      return;
    }

    const instance = await getInstanceById(instanceId);
    if (!instance) {
      res.status(404).json({ error: 'Instance not found' });
      return;
    }

    const filename = type === 'shared' ? 'settings.json' : 'settings.local.json';
    const filePath = join(instance.projectPath, '.claude', filename);
    const content = JSON.stringify(body, null, 2);
    await safeWriteFile(filePath, content);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
