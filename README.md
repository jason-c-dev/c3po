# C3PO — Claude Control Center: Project Observatory

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-22+-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Claude Code](https://img.shields.io/badge/Claude_Code-compatible-d4a017?logo=anthropic&logoColor=white)](https://claude.ai)

A standalone web dashboard that discovers every Claude Code instance on your machine and gives you a single place to browse their configuration, sessions, and usage stats.

<table>
  <tr>
    <td><img src="docs/dashboard.png" alt="Dashboard" width="100%"></td>
    <td><img src="docs/projectoverview.png" alt="Project Overview" width="100%"></td>
  </tr>
  <tr>
    <td><img src="docs/editclaudemd.png" alt="Edit CLAUDE.md" width="100%"></td>
    <td><img src="docs/globalstats.png" alt="Global Stats" width="100%"></td>
  </tr>
</table>

## The problem

If you use Claude Code across multiple projects, configuration sprawls fast. Skills, agents, custom commands, MCP servers, permissions, CLAUDE.md system prompts, session history — all scattered across dozens of `.claude/` directories and `~/.claude/`. There's no way to see what you've got, compare configurations across projects, or quickly find that skill you wrote three weeks ago.

## What C3PO does

C3PO reads the well-documented Claude Code filesystem conventions (`.claude/` directories, `~/.claude/` home, standard file formats) and presents everything through a local web UI.

**Discovery** finds every project Claude has touched using two complementary strategies:

- **Home index** — Reads `~/.claude/projects/*/sessions-index.json`. Each entry contains an `originalPath` pointing to the real project directory. This instantly finds every project Claude has ever been used in, without scanning the filesystem.
- **Directory scan** — Walks a directory tree (default depth 4) looking for `.claude/` dirs and `CLAUDE.md` files. Catches projects that have config but no session history yet.

Both run by default and deduplicate by resolved path.

**Dashboard** shows all instances at a glance — project name, artifact counts (skills, agents, commands, MCP servers), session count, last active time, and a green dot for any project with a currently running Claude session.

**Instance detail** is a tabbed deep-dive into each project:

| Tab | What it shows |
|-----|--------------|
| Overview | Project path, discovery source, quick stats |
| Settings | `settings.json` and `settings.local.json` with syntax-highlighted JSON, merged permissions as categorized badges |
| Skills | Card list with name, description, source badge — click to expand full SKILL.md |
| Agents | Card list with title, purpose, skills-used tags — click to expand |
| Commands | Card list with `/slashName` and description — click to expand |
| CLAUDE.md | Full rendered markdown of the project system prompt |
| MCP | Server cards showing name, transport type, command, args, env vars (masked by default) |
| Memory | Rendered MEMORY.md index |
| Sessions | Session list sorted by last modified, with message counts and git branch |

**Session viewer** opens any session's JSONL conversation with paginated loading, color-coded message types (user/assistant/system/tool use), collapsible tool call panels, and in-conversation search.

**Global stats** aggregates `~/.claude/stats-cache.json` into a daily activity chart, model usage pie chart, and hour-of-day heatmap.

**Settings editor** provides a Monaco JSON editor for `settings.json` files (global and per-project) with backup-before-save and atomic writes.

**CLAUDE.md editor** offers a split-pane view with source editing on the left and live rendered preview on the right.

## Quick start

```bash
# Zero-install via npx
npx c3po

# Or install globally
npm install -g c3po
c3po
```

The dashboard opens at `http://localhost:3141`. Discovery runs automatically on launch.

### CLI options

```
c3po                              # Combined discovery, open browser
c3po --root ~/projects            # Scan from a specific directory
c3po --home-only                  # Only use ~/.claude/projects/ (fastest)
c3po --scan-only ~/dev            # Only scan the filesystem
c3po --port 8080                  # Custom port
c3po --no-open                    # Don't auto-open browser
c3po install-skill .              # Install discover skill into current project
c3po install-skill ~/dev/my-app   # Install discover skill into specific project
```

### Portable skill

`c3po install-skill` copies a `c3po-discover` skill into a project's `.claude/skills/` directory. From within a Claude Code session in that project, you can invoke it to get a quick summary table of all instances on the machine without leaving the terminal.

## Architecture

Single-process Node.js app. Express serves the REST API and the built React SPA. Binds to `127.0.0.1` only — nothing leaves your machine.

```
bin/c3.ts                       CLI entry point
src/
  server/
    index.ts                    Express app
    discovery/
      home-index.ts             ~/.claude/projects/ reader
      scanner.ts                Directory tree walker
      correlator.ts             Merge + deduplicate both sources
      parsers.ts                All file format parsers (settings, skills, agents, etc.)
    routes/
      instances.ts              Discovery + instance endpoints
      sessions.ts               Session listing + JSONL conversation loading
      settings.ts               Read/write settings files
      artifacts.ts              Skills, agents, commands, CLAUDE.md, MCP, memory
      global.ts                 Stats, history, plugins, overview
    services/
      cache.ts                  In-memory cache with per-key TTL
      file-editor.ts            Safe write: validate, backup, atomic rename
      process-detector.ts       Active session detection via PID liveness
  client/
    App.tsx                     React Router (Dashboard, Instance, Session, Stats)
    api/client.ts               Typed fetch wrapper for all API endpoints
    components/
      layout/                   Shell, Sidebar, Header
      dashboard/                Dashboard, InstanceCard, GlobalStats, ActiveSessions
      instance/                 Tabbed InstanceDetail (9 tabs)
      sessions/                 SessionViewer with pagination and search
      editors/                  JsonEditor (Monaco), MarkdownEditor (split pane)
      shared/                   Badge, Tooltip, CollapsibleSection, SearchBar
skills/
  c3po-discover/SKILL.md        Portable skill installed per-project
```

**No database.** Reads directly from `.claude/` directories and `~/.claude/`. Parsed data is held in an in-memory cache with a 60-second TTL.

**Stack:** Node.js, Express 5, React 19, Vite, Tailwind CSS v4, Recharts, Monaco Editor, React Markdown.

## File formats C3PO reads

| File | What C3PO extracts |
|------|-----------------|
| `~/.claude/settings.json` | Global settings (plugins, effort level, auto-updates) |
| `<project>/.claude/settings.json` | Shared project settings and permissions |
| `<project>/.claude/settings.local.json` | Local project settings and permissions |
| `<project>/.claude/skills/*/SKILL.md` | Skill name, description, argument hint (YAML frontmatter) |
| `<project>/.claude/agents/*.md` | Agent title, purpose, skills used |
| `<project>/.claude/commands/*.md` | Command slash-name and description |
| `<project>/CLAUDE.md` | Project system prompt |
| `<project>/.mcp.json` | MCP server definitions (name, command, args, env) |
| `~/.claude/projects/*/sessions-index.json` | Session metadata (ID, summary, message count, git branch) |
| `~/.claude/projects/*/*.jsonl` | Full session conversations |
| `~/.claude/sessions/*.json` | Active session PIDs |
| `~/.claude/stats-cache.json` | Usage statistics (daily activity, model usage, hour counts) |
| `~/.claude/history.jsonl` | Command history |
| `~/.claude/plugins/installed_plugins.json` | Installed plugins |

**Path encoding:** Claude Code stores project data in `~/.claude/projects/` using encoded directory names where `/` becomes `-`. For example, `/Users/alice/dev/myproject` maps to `~/.claude/projects/-Users-alice-dev-myproject/`.

## Development

```bash
git clone <repo>
cd claude-control-center
npm install
npm run dev          # Starts server (tsx watch) + client (vite) concurrently
```

Server runs at http://localhost:3141, client dev server at http://localhost:5173 (API requests proxied to the server).

```bash
npm run build        # Compile server (tsc) + client (vite build)
npm start            # Run production build
npm run typecheck    # Type-check both server and client
```

## How it's different from similar projects

| Project | What it does | How C3PO differs |
|---------|-------------|----------------|
| yurman/claude-cockpit | VS Code extension for session history search/tagging | C3PO is standalone, covers configuration + sessions, not VS Code-only |
| shmuelix/claude-cockpit | MCP server for kanban task management | C3PO is configuration-first, not task management |
| MCPMarket cockpit-task-planning | Task planning tool | Same distinction as above |

C3PO is configuration-first (skills, agents, commands, MCP, permissions), multi-instance, includes a settings editor, and works as a standalone web app with combined discovery.

## License

MIT
