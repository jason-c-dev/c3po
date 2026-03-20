import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

/** Directories to skip during tree walking. */
const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '__pycache__',
  '.venv',
  '.tox',
  '.cache',
  '.npm',
]);

/**
 * Walk a directory tree up to `maxDepth` levels, looking for directories
 * that contain a `.claude/` subdirectory or a `CLAUDE.md` file.
 * Returns an array of discovered project paths (the parent directories).
 */
export async function scanDirectory(
  root: string,
  maxDepth: number = 4,
): Promise<string[]> {
  const discovered: string[] = [];
  await walk(root, 0, maxDepth, discovered);
  return discovered;
}

async function walk(
  dir: string,
  depth: number,
  maxDepth: number,
  results: string[],
): Promise<void> {
  if (depth > maxDepth) return;

  let entries: import('node:fs').Dirent[];
  try {
    entries = await readdir(dir, { withFileTypes: true }) as unknown as import('node:fs').Dirent[];
  } catch {
    // Permission denied or unreadable directory — skip
    return;
  }

  let hasClaudeDir = false;
  let hasClaudeMd = false;
  const subdirs: string[] = [];

  for (const entry of entries) {
    const name = entry.name;

    if (entry.isDirectory()) {
      if (name === '.claude') {
        hasClaudeDir = true;
      } else if (!SKIP_DIRS.has(name) && !name.startsWith('.')) {
        // Queue non-hidden, non-skipped directories for deeper traversal
        subdirs.push(join(dir, name));
      }
    } else if (entry.isFile() && name === 'CLAUDE.md') {
      hasClaudeMd = true;
    }
  }

  if (hasClaudeDir || hasClaudeMd) {
    results.push(dir);
  }

  // Recurse into subdirectories
  for (const subdir of subdirs) {
    await walk(subdir, depth + 1, maxDepth, results);
  }
}
