import { Router } from 'express';
import type { Request, Response } from 'express';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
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
 * GET /api/artifacts/:instanceId/skills
 * Returns the skills array for an instance.
 */
router.get('/:instanceId/skills', async (req: Request, res: Response) => {
  try {
    const instance = await getInstanceById(req.params.instanceId as string);
    if (!instance) {
      res.status(404).json({ error: 'Instance not found' });
      return;
    }
    res.json(instance.skills);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * GET /api/artifacts/:instanceId/agents
 * Returns the agents array for an instance.
 */
router.get('/:instanceId/agents', async (req: Request, res: Response) => {
  try {
    const instance = await getInstanceById(req.params.instanceId as string);
    if (!instance) {
      res.status(404).json({ error: 'Instance not found' });
      return;
    }
    res.json(instance.agents);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * GET /api/artifacts/:instanceId/commands
 * Returns the commands array for an instance.
 */
router.get('/:instanceId/commands', async (req: Request, res: Response) => {
  try {
    const instance = await getInstanceById(req.params.instanceId as string);
    if (!instance) {
      res.status(404).json({ error: 'Instance not found' });
      return;
    }
    res.json(instance.commands);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * GET /api/artifacts/:instanceId/claude-md
 * Returns the CLAUDE.md content for an instance.
 */
router.get('/:instanceId/claude-md', async (req: Request, res: Response) => {
  try {
    const instance = await getInstanceById(req.params.instanceId as string);
    if (!instance) {
      res.status(404).json({ error: 'Instance not found' });
      return;
    }
    res.json({ content: instance.claudeMd ?? null });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * PUT /api/artifacts/:instanceId/claude-md
 * Writes the CLAUDE.md file for an instance.
 * Expects { content: string } in the request body.
 */
router.put('/:instanceId/claude-md', async (req: Request, res: Response) => {
  try {
    const instance = await getInstanceById(req.params.instanceId as string);
    if (!instance) {
      res.status(404).json({ error: 'Instance not found' });
      return;
    }

    const { content } = req.body;
    if (typeof content !== 'string') {
      res.status(400).json({ error: 'Request body must include a "content" string field' });
      return;
    }

    const filePath = join(instance.projectPath, 'CLAUDE.md');
    await safeWriteFile(filePath, content);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * GET /api/artifacts/:instanceId/mcp
 * Returns the MCP servers array for an instance.
 */
router.get('/:instanceId/mcp', async (req: Request, res: Response) => {
  try {
    const instance = await getInstanceById(req.params.instanceId as string);
    if (!instance) {
      res.status(404).json({ error: 'Instance not found' });
      return;
    }
    res.json(instance.mcpServers);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * GET /api/artifacts/:instanceId/memory
 * Returns the memory content for an instance.
 */
router.get('/:instanceId/memory', async (req: Request, res: Response) => {
  try {
    const instance = await getInstanceById(req.params.instanceId as string);
    if (!instance) {
      res.status(404).json({ error: 'Instance not found' });
      return;
    }
    res.json({ content: instance.memory ?? null });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
