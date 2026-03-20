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

/**
 * PUT /api/artifacts/:instanceId/skills/:skillName
 * Writes a skill file for an instance.
 * Expects { content: string } in the request body.
 */
router.put('/:instanceId/skills/:skillName', async (req: Request, res: Response) => {
  try {
    const instance = await getInstanceById(req.params.instanceId as string);
    if (!instance) {
      res.status(404).json({ error: 'Instance not found' });
      return;
    }

    const skillName = req.params.skillName as string;
    const skill = instance.skills.find((s) => s.name === skillName);
    if (!skill) {
      res.status(404).json({ error: 'Skill not found' });
      return;
    }

    const { content } = req.body;
    if (typeof content !== 'string') {
      res.status(400).json({ error: 'Request body must include a "content" string field' });
      return;
    }

    await safeWriteFile(skill.filePath, content);
    cache.clear();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * PUT /api/artifacts/:instanceId/agents/:agentName
 * Writes an agent file for an instance.
 * Expects { content: string } in the request body.
 */
router.put('/:instanceId/agents/:agentName', async (req: Request, res: Response) => {
  try {
    const instance = await getInstanceById(req.params.instanceId as string);
    if (!instance) {
      res.status(404).json({ error: 'Instance not found' });
      return;
    }

    const agentName = req.params.agentName as string;
    const agent = instance.agents.find((a) => a.name === agentName);
    if (!agent) {
      res.status(404).json({ error: 'Agent not found' });
      return;
    }

    const { content } = req.body;
    if (typeof content !== 'string') {
      res.status(400).json({ error: 'Request body must include a "content" string field' });
      return;
    }

    await safeWriteFile(agent.filePath, content);
    cache.clear();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * PUT /api/artifacts/:instanceId/commands/:commandName
 * Writes a command file for an instance.
 * Expects { content: string } in the request body.
 */
router.put('/:instanceId/commands/:commandName', async (req: Request, res: Response) => {
  try {
    const instance = await getInstanceById(req.params.instanceId as string);
    if (!instance) {
      res.status(404).json({ error: 'Instance not found' });
      return;
    }

    const commandName = req.params.commandName as string;
    const command = instance.commands.find((c) => c.name === commandName);
    if (!command) {
      res.status(404).json({ error: 'Command not found' });
      return;
    }

    const { content } = req.body;
    if (typeof content !== 'string') {
      res.status(400).json({ error: 'Request body must include a "content" string field' });
      return;
    }

    await safeWriteFile(command.filePath, content);
    cache.clear();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * PUT /api/artifacts/:instanceId/memory
 * Writes the memory file for an instance.
 * Expects { content: string } in the request body.
 */
router.put('/:instanceId/memory', async (req: Request, res: Response) => {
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

    // Memory lives in ~/.claude/projects/<encoded>/memory/MEMORY.md
    const homedir = (await import('node:os')).homedir();
    const encodedPath = instance.projectPath.replace(/\//g, '-');
    const memoryPath = join(homedir, '.claude', 'projects', encodedPath, 'memory', 'MEMORY.md');
    await safeWriteFile(memoryPath, content);
    cache.clear();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
