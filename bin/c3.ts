#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { startServer } from '../src/server/index.js';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs/promises';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// When compiled, __dirname is dist/bin; package root is two levels up
// When running via tsx, __dirname is bin; package root is one level up
const packageRoot = path.resolve(
  __dirname,
  __dirname.includes('dist') ? '../..' : '..',
);

const { values, positionals } = parseArgs({
  options: {
    root: { type: 'string' },
    port: { type: 'string', default: '3141' },
    'home-only': { type: 'boolean', default: false },
    'scan-only': { type: 'boolean', default: false },
    'no-open': { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
  allowPositionals: true,
  strict: false,
});

// Handle subcommands
const subcommand = positionals[0];

if (values.help) {
  printHelp();
  process.exit(0);
}

if (subcommand === 'install-skill') {
  await installSkill(positionals[1] || '.');
  process.exit(0);
}

// Main: start server
const port = parseInt(values.port as string, 10) || 3141;
const root = (values.root as string) || (values['scan-only'] ? positionals[0] : undefined) || process.cwd();

// Store discovery options in process.env for the server to read
process.env.C3_ROOT = root;
process.env.C3_HOME_ONLY = values['home-only'] ? '1' : '';
process.env.C3_SCAN_ONLY = values['scan-only'] ? '1' : '';

const server = await startServer(port);

const url = `http://localhost:${port}`;
console.log(`\n  C3PO — Claude Control Center: Project Observatory`);
console.log(`  Dashboard: ${url}`);
console.log(`  Press Ctrl+C to stop\n`);

if (!values['no-open']) {
  const open = (await import('open')).default;
  await open(url);
}

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\nShutting down...');
  server.close();
  process.exit(0);
});

function printHelp(): void {
  console.log(`
  C3PO — Claude Control Center: Project Observatory

  Usage:
    c3po [options]                    Start the dashboard server
    c3po install-skill [target-path]  Install the c3po-discover skill into a project
    c3po --help, -h                   Show this help message

  Options:
    --root <path>       Root directory for project discovery (default: cwd)
    --port <number>     Port for the dashboard server (default: 3141)
    --home-only         Only discover projects from ~/.claude/projects/
    --scan-only [path]  Only scan the filesystem for .claude/ directories
    --no-open           Don't auto-open the browser

  Subcommands:
    install-skill [path]
      Copies the c3po-discover skill into the target project's
      .claude/skills/ directory. If no path is given, uses the
      current working directory.

  Examples:
    c3po                              Start dashboard on port 3141
    c3po --port 8080                  Start dashboard on port 8080
    c3po --root ~/projects            Discover projects under ~/projects
    c3po --home-only --no-open        Discover home projects, skip browser
    c3po --scan-only ~/dev            Only scan ~/dev for .claude/ dirs
    c3po install-skill .              Install skill in current project
    c3po install-skill ~/dev/my-app   Install skill in ~/dev/my-app
`);
}

async function installSkill(targetPath: string): Promise<void> {
  const resolvedTarget = path.resolve(targetPath);
  const skillSource = path.join(packageRoot, 'skills', 'c3po-discover', 'SKILL.md');
  const skillDestDir = path.join(resolvedTarget, '.claude', 'skills', 'c3po-discover');
  const skillDest = path.join(skillDestDir, 'SKILL.md');

  // Verify the source skill file exists
  try {
    await fs.access(skillSource);
  } catch {
    console.error(`Error: Could not find skill source at ${skillSource}`);
    process.exit(1);
  }

  // Verify the target path exists
  try {
    const stat = await fs.stat(resolvedTarget);
    if (!stat.isDirectory()) {
      console.error(`Error: Target path is not a directory: ${resolvedTarget}`);
      process.exit(1);
    }
  } catch {
    console.error(`Error: Target directory does not exist: ${resolvedTarget}`);
    process.exit(1);
  }

  // Create destination directory and copy
  await fs.mkdir(skillDestDir, { recursive: true });
  await fs.copyFile(skillSource, skillDest);

  console.log(`Installed c3po-discover skill to ${skillDest}`);
}
