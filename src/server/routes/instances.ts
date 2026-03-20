import { Router } from 'express';
import type { Request, Response } from 'express';
import { discoverInstances } from '../discovery/correlator.js';
import { Cache } from '../services/cache.js';
import type { ClaudeInstance, DiscoveryResult } from '../models/types.js';

const router = Router();

const cache = new Cache(60_000); // 60s TTL

/**
 * Find a single instance by ID from the cached instance list.
 */
function findInstanceById(id: string): ClaudeInstance | undefined {
  const instances = cache.get<ClaudeInstance[]>('instances');
  if (!instances) return undefined;
  return instances.find((inst) => inst.id === id);
}

/**
 * GET /api/instances/discover
 * Triggers a fresh discovery scan, caches the result, and returns it.
 */
router.get('/discover', async (req: Request, res: Response) => {
  try {
    const { root, homeOnly, scanOnly } = req.query;
    const result: DiscoveryResult = await discoverInstances({
      root: root as string | undefined,
      homeOnly: homeOnly === 'true',
      scanOnly: scanOnly === 'true',
    });
    cache.set('instances', result.instances, 60_000);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * GET /api/instances
 * Returns the cached instance list. Runs discovery if the cache is empty.
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    let instances = cache.get<ClaudeInstance[]>('instances');
    if (!instances) {
      const { root, homeOnly, scanOnly } = req.query;
      const result = await discoverInstances({
        root: root as string | undefined,
        homeOnly: homeOnly === 'true',
        scanOnly: scanOnly === 'true',
      });
      instances = result.instances;
      cache.set('instances', instances, 60_000);
    }
    res.json(instances);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * GET /api/instances/:id
 * Returns a single instance by ID with all populated artifacts.
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    let instance = findInstanceById(id);
    if (!instance) {
      // Try running discovery first
      const result = await discoverInstances();
      cache.set('instances', result.instances, 60_000);
      instance = result.instances.find((inst) => inst.id === id);
    }
    if (!instance) {
      res.status(404).json({ error: 'Instance not found' });
      return;
    }
    res.json(instance);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
