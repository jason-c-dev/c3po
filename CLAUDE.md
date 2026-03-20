# C3PO — Claude Control Center: Project Observatory

A local desktop dashboard for managing Claude Code projects, CLAUDE.md files, sessions, and costs.

**Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full design document** — covers how Claude Code stores data, the discovery engine, API reference, session viewer design, and key lessons learned.

## Architecture

- **Server**: Express 5 API on port 3141 (`src/server/`), binds to 127.0.0.1 only
- **Client**: React 19 + Tailwind CSS v4 SPA (`src/client/`), served via Vite in dev
- **Entry point**: `bin/c3.ts` launches the server and opens the browser
- **Discovery**: Reads `~/.claude/projects/` home index + filesystem scan, merges and deduplicates

## Critical conventions

- **Never decode encoded directory names** (e.g. `-Users-jason-dev-my-second-brain`) by replacing `-` with `/` — real paths contain hyphens. Always recover the real path from `originalPath` in sessions-index.json or `cwd` in JSONL system messages.
- **Sessions-index.json** uses `entries` as the key (not `sessions`). The index can be stale — always cross-reference with actual JSONL files on disk.
- **Memory** lives in `~/.claude/projects/<encoded>/memory/MEMORY.md`, NOT in the project's `.claude/` directory.
- **MCP servers** come from 3 sources: `<project>/.mcp.json`, `~/.claude.json → mcpServers` (global), `~/.claude.json → projects[path].mcpServers` (project-scoped).
- **Commands** use YAML frontmatter (parsed with `gray-matter`). **Agents** use markdown headings.
- **JSONL message types** to filter out: `progress`, `file-history-snapshot`, `summary`. Thinking blocks exist but content is always redacted (empty string).
- **Express 5** uses `{*splat}` for wildcard routes, not `*`.

## Development

```bash
npm install
npm run dev        # Starts server (tsx watch) + client (vite) concurrently
```

Server runs at http://localhost:3141, client at http://localhost:5173 (proxied API).

## Build & Run

```bash
npm run build      # Compiles server (tsc) + client (vite build)
npm start          # Runs production build via dist/bin/c3.js
```

## Project structure

```
src/
  server/
    discovery/     # Home index reader, scanner, correlator, parsers
    routes/        # Express API routes
    services/      # Cache, file editor, process detector
    models/        # TypeScript interfaces
  client/
    api/           # Typed fetch wrapper
    components/
      layout/      # Shell, Sidebar, Header
      dashboard/   # Dashboard, InstanceCard, GlobalStats, ActiveSessions
      instance/    # Tabbed InstanceDetail (9 tabs)
      sessions/    # SessionViewer with reverse-chronological pagination
      editors/     # JsonEditor, MarkdownEditor
      shared/      # Badge, Tooltip, CollapsibleSection, SearchBar
bin/               # CLI entry point
docs/              # Architecture documentation
dist/              # Build output (gitignored)
```

## Conventions

- TypeScript strict mode everywhere
- ES modules (`"type": "module"`)
- Server: NodeNext module resolution (`.js` extensions in imports)
- Client: Bundler module resolution (no extensions needed)
- Dark-first UI design with Tailwind utility classes
