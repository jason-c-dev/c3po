import { Router } from 'express';
import type { Request, Response } from 'express';
import { exec } from 'node:child_process';
import { platform } from 'node:os';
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
    const forceRefresh = req.query.refresh === 'true';

    let instance = forceRefresh ? undefined : findInstanceById(id);
    if (!instance) {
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

/**
 * POST /api/instances/:id/launch
 * Launches a new Claude Code session in a terminal window.
 * Body: { resume?: boolean }
 */
router.post('/:id/launch', async (req: Request, res: Response) => {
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

    const { resume } = req.body as { resume?: boolean };
    const projectPath = instance.projectPath;
    const claudeCmd = resume ? 'claude --resume' : 'claude';
    const os = platform();

    if (os === 'darwin') {
      const escapedPath = projectPath.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      const cmd = `cd "${escapedPath}" && ${claudeCmd}`;
      // Try iTerm2 first, fall back to Terminal.app
      const script = `osascript \
        -e 'if application "iTerm" is running then' \
        -e '  tell application "iTerm"' \
        -e '    activate' \
        -e '    set newWindow to (create window with default profile)' \
        -e '    tell current session of newWindow' \
        -e '      write text "${cmd.replace(/"/g, '\\"')}"' \
        -e '    end tell' \
        -e '  end tell' \
        -e 'else' \
        -e '  tell application "Terminal"' \
        -e '    activate' \
        -e '    do script "${cmd.replace(/"/g, '\\"')}"' \
        -e '  end tell' \
        -e 'end if'`;
      exec(script, (err) => {
        if (err) {
          console.error('Failed to launch terminal:', err.message);
        }
      });
      res.json({ success: true });
    } else if (os === 'linux') {
      // Linux: try x-terminal-emulator
      exec(`x-terminal-emulator -e "cd ${projectPath} && ${claudeCmd}"`, (err) => {
        if (err) {
          console.error('Failed to launch terminal:', err.message);
        }
      });
      res.json({ success: true });
    } else {
      res.status(400).json({
        error: `Unsupported platform "${os}". Please launch Claude Code manually in your terminal.`,
      });
    }
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * POST /api/instances/:id/focus
 * Focuses the terminal window running a Claude session for this project.
 * Searches iTerm2/Terminal tabs by working directory.
 */
router.post('/:id/focus', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const instance = findInstanceById(id);
    if (!instance) {
      res.status(404).json({ error: 'Instance not found' });
      return;
    }

    const os = platform();
    if (os !== 'darwin') {
      res.status(400).json({ error: 'Focus is only supported on macOS' });
      return;
    }

    // Use the PID from the active session to find the right terminal tab
    const activePid = instance.activeSessions.find((s) => s.isAlive)?.pid;
    if (!activePid) {
      res.status(400).json({ error: 'No active session PID found' });
      return;
    }

    // Step 1: Find the tty for this PID via ps
    const { execSync } = await import('node:child_process');
    let tty: string;
    try {
      tty = execSync(`ps -o tty= -p ${activePid}`, { encoding: 'utf-8' }).trim();
    } catch {
      res.status(400).json({ error: 'Could not find terminal for this session' });
      return;
    }

    // Step 2: Simple AppleScript — match iTerm2 session by tty name
    const script = `osascript \
      -e 'tell application "iTerm"' \
      -e '  activate' \
      -e '  repeat with w in windows' \
      -e '    repeat with t in tabs of w' \
      -e '      repeat with s in sessions of t' \
      -e '        if tty of s contains "${tty}" then' \
      -e '          select t' \
      -e '          return "found"' \
      -e '        end if' \
      -e '      end repeat' \
      -e '    end repeat' \
      -e '  end repeat' \
      -e 'end tell'`;

    exec(script, (err, stdout) => {
      if (err) {
        console.error('Failed to focus terminal:', err.message);
      }
    });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * DELETE /api/instances/:id
 * Removes an orphaned instance by deleting its ~/.claude/projects/<encoded>/ directory.
 * Only allowed for orphaned instances.
 */
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const { rm, readdir, stat } = await import('node:fs/promises');
    const { join } = await import('node:path');
    const { homedir } = await import('node:os');

    // Try cache first, then fresh discovery
    let instance = findInstanceById(id);
    if (!instance) {
      const result = await discoverInstances();
      cache.set('instances', result.instances, 60_000);
      instance = result.instances.find((inst) => inst.id === id);
    }
    if (!instance) {
      res.status(404).json({ error: 'Instance not found' });
      return;
    }

    // Safety check: only allow deleting orphaned instances
    const hasArtifacts = instance.skills.length > 0 || instance.agents.length > 0 ||
      instance.commands.length > 0;
    const hasContent = hasArtifacts || instance.claudeMd || instance.memory ||
      instance.sessions.length > 0 || instance.settings;
    if (hasContent) {
      res.status(400).json({ error: 'Cannot remove an instance with content. Only orphaned instances can be removed.' });
      return;
    }

    // Find the matching directory in ~/.claude/projects/
    // Don't re-encode (hyphens make it unreliable) — scan for directories
    // whose content references this projectPath
    const projectsDir = join(homedir(), '.claude', 'projects');
    const dirs = await readdir(projectsDir);
    let removed = false;

    for (const dirName of dirs) {
      const dirPath = join(projectsDir, dirName);
      try {
        const s = await stat(dirPath);
        if (!s.isDirectory()) continue;
      } catch { continue; }

      // Quick check: the encoded name should at least end with the project's basename
      const basename = instance.projectPath.split('/').pop() || '';
      if (!dirName.endsWith(basename)) continue;

      // This could be the directory — remove it
      await rm(dirPath, { recursive: true, force: true });
      removed = true;
      break;
    }

    // Also try the direct encoding as a fallback
    if (!removed) {
      const encoded = instance.projectPath.replace(/\//g, '-');
      const projectDir = join(projectsDir, encoded);
      await rm(projectDir, { recursive: true, force: true });
    }

    cache.clear();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
