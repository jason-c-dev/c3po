# C3PO Architecture & Design

## Overview

C3PO (Claude Control Center: Project Observatory) is a local web dashboard that discovers all Claude Code instances on a machine and provides a unified view of their configuration, sessions, and usage. It runs as an Express server bound to `127.0.0.1` (localhost only) and serves a React SPA that visualizes every project Claude Code has touched -- their settings, skills, agents, commands, MCP servers, CLAUDE.md files, memory, and full conversation history.

The system is read-heavy and discovery-driven: it reconstructs a complete picture of Claude Code usage by scanning the filesystem (`~/.claude/` and project directories), cross-referencing multiple data sources, and presenting them through a tabbed project detail view.

**Tech stack**: Express 5, React 19, TypeScript (strict, ES modules), Vite, Tailwind CSS v4, React Router 7, Monaco Editor, Recharts, Fuse.js.

## How Claude Code Stores Data

### Global Home Directory: `~/.claude/`

| Path | Contents |
|------|----------|
| `settings.json` | Global settings (`enabledPlugins`, `effortLevel`, `autoUpdatesChannel`, etc.) |
| `sessions/*.json` | Active session PID files: `{pid, sessionId, cwd, startedAt}` |
| `stats-cache.json` | Usage statistics (models used, token counts) |
| `history.jsonl` | Command history (JSONL format, one entry per line) |
| `plugins/installed_plugins.json` | Installed plugins list |
| `.claude.json` | **Not inside** `~/.claude/` -- lives at `~/.claude.json`. Contains global MCP servers (`mcpServers`), per-project MCP servers (`projects[path].mcpServers`), and project trust settings. |

### Per-Project Data: `~/.claude/projects/<encoded-path>/`

The `<encoded-path>` is the project's absolute path with `/` replaced by `-`. For example, `/Users/jason/dev/myproject` becomes `-Users-jason-dev-myproject`.

| Path | Contents |
|------|----------|
| `sessions-index.json` | `{version, entries[], originalPath}`. Each entry has: `sessionId`, `fullPath`, `fileMtime`, `firstPrompt`, `messageCount`, `created`, `modified`, `gitBranch`, `projectPath`, `isSidechain`. |
| `<session-id>.jsonl` | Conversation JSONL files. Message types: `user`, `assistant`, `system`, `progress`, `file-history-snapshot`, `summary`. The `progress`, `file-history-snapshot`, and `summary` types are noise and are filtered out by C3PO. Thinking blocks exist in assistant messages but their content is redacted (empty string) by Claude Code. |
| `memory/MEMORY.md` | Per-project memory file. **Important**: this lives under `~/.claude/projects/<encoded>/memory/`, NOT in the project's own `.claude/` directory. |

**Path encoding pitfall**: The encoded directory name `-Users-jason-dev-my-second-brain` CANNOT be reliably decoded back to a filesystem path by replacing `-` with `/`, because real directory names contain hyphens. There is no way to know which hyphens are path separators and which are literal. C3PO **never** decodes directory names -- it always recovers the real path from:
1. `originalPath` in `sessions-index.json`, or
2. `cwd` / `projectPath` fields in JSONL system messages

### Project-Local Config: `<project>/.claude/`

| Path | Contents |
|------|----------|
| `settings.json` | Shared project settings (committed to git) |
| `settings.local.json` | Local project settings (gitignored) |
| `skills/*/SKILL.md` | Skills with YAML frontmatter (`name`, `description`, `argument-hint`) parsed by gray-matter. Symlinked skills detected via `lstat()`. |
| `agents/*.md` | Agent definitions with `# Title` heading and prose body. Title extracted from first `# ` line; purpose from first non-heading prose paragraph. |
| `commands/*.md` | Commands with YAML frontmatter (`description`, etc.) parsed by gray-matter. Filename (without `.md`) becomes the `/slashName`. |

### Other Project-Level Files

| Path | Contents |
|------|----------|
| `<project>/.mcp.json` | Project-local MCP server configuration |
| `<project>/CLAUDE.md` | Project system prompt |

### MCP Server Aggregation

MCP servers are aggregated from **three** sources, deduplicated by name (first occurrence wins):

1. **`<project>/.mcp.json`** -- project-local (highest priority)
2. **`~/.claude.json` -> `mcpServers`** -- global user-level (available to all projects)
3. **`~/.claude.json` -> `projects[projectPath].mcpServers`** -- project-scoped in global config

## Discovery Engine

The discovery engine (`src/server/discovery/correlator.ts`) combines multiple data sources to find every Claude Code project on the machine. Here is the full pipeline:

### Step 1: Home Index Discovery

`discoverFromHomeIndex()` in `src/server/discovery/home-index.ts`:

1. Reads all directories in `~/.claude/projects/`.
2. For each directory, attempts to recover the real project path:
   - **Primary**: reads `sessions-index.json` and extracts `originalPath`.
   - **Fallback**: if no `originalPath`, checks the first session entry's `projectPath` field.
   - **Last resort**: reads the last 32KB of JSONL session files looking for `cwd` or `projectPath` fields in JSON lines.
3. Skips directories that look like temp/test paths (contains `pytest` or `private-var-folders`).
4. Verifies the recovered project directory actually exists on disk (filters stale entries for deleted projects).

### Step 2: Session Merging

`mergeSessionsWithDisk()` cross-references sessions-index entries with actual JSONL files on disk:

- **Removes** sessions listed in the index whose JSONL file no longer exists.
- **Adds** JSONL files found on disk that are missing from the index (using file stats for metadata).

This handles the case where `sessions-index.json` is stale -- sessions can exist without being indexed, and indexed sessions can reference deleted files.

### Step 3: Directory Scanning (Optional)

`scanDirectory()` in `src/server/discovery/scanner.ts`:

- Walks the filesystem from a root directory (up to 4 levels deep).
- Looks for directories containing `.claude/` subdirectories or `CLAUDE.md` files.
- Skips `node_modules`, `.git`, `dist`, `build`, `__pycache__`, `.venv`, `.tox`, `.cache`, `.npm`, and hidden directories.

### Step 4: Active Session Integration

`detectActiveSessions()` in `src/server/services/process-detector.ts`:

1. Reads PID files from `~/.claude/sessions/*.json`.
2. Each file contains `{pid, sessionId, cwd, startedAt}`.
3. Checks if each PID is alive using `process.kill(pid, 0)`.
4. Resolves each session's `cwd` to a project root by walking up the directory tree looking for `.claude/` directories or matching known project paths.
5. Attaches active sessions to their corresponding project instances.

### Step 5: Deduplication

All discovered paths are resolved to absolute paths and deduplicated via a `Map<resolvedPath, instance>`. If a project is found by both home index and directory scan, it is marked with `discoverySource: 'both'`.

### Step 6: Population

All instances are populated in parallel with parsed data: settings, skills, agents, commands, MCP servers, CLAUDE.md, and memory.

### Step 7: Nested Project Detection

Instances are sorted by path length (descending). For each instance, the engine finds the nearest parent project -- a discovered project whose path is a proper prefix. This identifies monorepo packages and git submodules. The parent is stored as `instance.parentProject`.

### Instance Types

- **`project`**: A normal Claude Code project directory.
- **`user-home`**: The user's home directory (`~`), which appears when Claude Code has been run from `~`. Named "User Settings" in the UI.

### Instance IDs

Each instance gets a stable ID: the first 12 hex characters of a SHA-256 hash of the resolved absolute path. This means IDs are deterministic and survive restarts.

## Server Architecture

### Express 5 on 127.0.0.1

The server (`src/server/index.ts`) binds exclusively to `127.0.0.1` for security -- it is never exposed to the network. Default port is 3141.

**Middleware**: CORS (permissive for local dev), JSON body parsing.

**SPA Fallback**: Uses Express 5's `{*splat}` wildcard syntax (not `*`) to serve `index.html` for all non-API routes.

### In-Memory Cache

`src/server/services/cache.ts` provides a `Cache` class with:
- Per-key TTL (default 60 seconds for instance discovery).
- Lazy expiration on access.
- Periodic background purge every 60 seconds (timer is `unref()`'d to not block process exit).
- All route modules maintain their own Cache instance with 60s TTL.

When a route needs instances and the cache is empty, it triggers a fresh discovery automatically.

### Safe File Editor

`src/server/services/file-editor.ts` provides `safeWriteFile()`:

1. **JSON validation**: If the file extension is `.json`, validates the content parses as JSON before writing.
2. **Timestamped backup**: Copies the existing file to `<path>.backup.<ISO-timestamp>`.
3. **Atomic write**: Writes to `<path>.tmp`, then `rename()` to the target (atomic on POSIX filesystems).

Used for all write operations (settings, CLAUDE.md).

### Session JSONL Reading

The session endpoint reads the full JSONL file, then:
1. **Filters noise**: Strips `progress`, `file-history-snapshot`, and `summary` message types.
2. **Paginates from the end**: Page 0 returns the last N messages (newest). Page 1 returns the N before that. This means the client loads newest messages first.
3. **Response shape**: `{ messages: SessionMessage[], total: number, hasMore: boolean }`.

## Client Architecture

### React 19 + Vite + Tailwind CSS v4

The client is a single-page application built with:
- **React 19** with hooks and functional components.
- **Vite** for development (HMR) and production builds.
- **Tailwind CSS v4** for styling (dark-first design).
- **React Router 7** for client-side routing.
- **Monaco Editor** for editing CLAUDE.md and settings files.
- **Recharts** for usage statistics visualization.
- **Fuse.js** for fuzzy search.
- **react-markdown + remark-gfm** for rendering markdown content.

### Routes

| Route | Component | Description |
|-------|-----------|-------------|
| `/` | `Dashboard` | Overview of all discovered instances |
| `/instance/:id` | `InstanceDetail` | Detailed view of a single project (tabbed interface) |
| `/instance/:id/sessions/:sessionId` | `SessionViewer` | Conversation viewer for a specific session |
| `/global/stats` | `GlobalStats` | Aggregate usage statistics |

### Layout

The `Shell` component provides a consistent layout with a sidebar and header. All routes render inside the Shell.

### API Client

`src/client/api/client.ts` provides:
- A typed `request<T>()` wrapper around `fetch()` that handles JSON serialization, error extraction, and 204 No Content responses.
- An `ApiError` class with HTTP status codes.
- Typed functions for every API endpoint (mirrors server routes exactly).
- An `InstanceSummary` helper type and `getInstanceSummary()` function for lightweight dashboard cards.
- Base URL is `/api` (proxied to the server in development via Vite config).

### Session Viewer Design

- Loads newest messages first (page 0 = last 50 messages from the JSONL file).
- Messages are reversed for chronological display (newest at top or bottom depending on scroll direction).
- "Load older messages" button fetches the next page (earlier messages).
- Noise types (`progress`, `file-history-snapshot`, `summary`) are filtered server-side before pagination.
- User messages containing `tool_result` content blocks are rendered as collapsible tool results, not as regular user chat bubbles.
- Thinking blocks: Claude Code redacts thinking content (empty string), so no expand/collapse UI is shown.
- Active session detection: a session is considered active if it matches a PID file OR its JSONL file was modified within the last 5 minutes.
- Search and thinking-block toggle are available in the viewer header.

### Instance Detail View

The `InstanceDetail` component displays a single project through a tabbed interface. It fetches the full `ClaudeInstance` object via `getInstance(id)` and renders tabs for:
- Overview / Summary
- CLAUDE.md (with Monaco editor for editing)
- Settings (shared and local, with editor)
- Skills list
- Agents list
- Commands list
- MCP Servers
- Sessions (list with links to SessionViewer)
- Memory (MEMORY.md content)

## API Reference

### Instances

| Method | Path | Query Params | Response |
|--------|------|-------------|----------|
| `GET` | `/api/instances` | `root?`, `homeOnly?`, `scanOnly?` | `ClaudeInstance[]` -- cached list, runs discovery if cache is empty |
| `GET` | `/api/instances/discover` | `root?`, `homeOnly?`, `scanOnly?` | `DiscoveryResult` -- `{instances, homeIndexCount, scanCount, totalCount, scanDurationMs}` |
| `GET` | `/api/instances/:id` | -- | `ClaudeInstance` -- single instance with all artifacts populated |

### Sessions

| Method | Path | Query Params | Response |
|--------|------|-------------|----------|
| `GET` | `/api/sessions/active` | -- | `ActiveSession[]` -- all active sessions across all projects |
| `GET` | `/api/sessions/:instanceId` | -- | `SessionIndexEntry[]` -- session index for a project |
| `GET` | `/api/sessions/:instanceId/:sessionId` | `page?` (default 0), `limit?` (default 50) | `{messages: SessionMessage[], total: number, hasMore: boolean}` |

### Settings

| Method | Path | Query Params | Body | Response |
|--------|------|-------------|------|----------|
| `GET` | `/api/settings/global` | -- | -- | Global settings object from `~/.claude/settings.json` |
| `PUT` | `/api/settings/global` | -- | JSON object | `{success: true}` -- writes via safeWriteFile |
| `GET` | `/api/settings/:instanceId/:type` | -- | -- | Settings object (`type` = `shared` or `local`) |
| `PUT` | `/api/settings/:instanceId/:type` | -- | JSON object | `{success: true}` -- writes via safeWriteFile |

### Artifacts

| Method | Path | Response |
|--------|------|----------|
| `GET` | `/api/artifacts/:instanceId/skills` | `Skill[]` |
| `GET` | `/api/artifacts/:instanceId/agents` | `Agent[]` |
| `GET` | `/api/artifacts/:instanceId/commands` | `Command[]` |
| `GET` | `/api/artifacts/:instanceId/claude-md` | `{content: string \| null}` |
| `PUT` | `/api/artifacts/:instanceId/claude-md` | `{success: true}` -- body: `{content: string}` |
| `GET` | `/api/artifacts/:instanceId/mcp` | `McpServer[]` |
| `GET` | `/api/artifacts/:instanceId/memory` | `{content: string \| null}` |

### Global

| Method | Path | Query Params | Response |
|--------|------|-------------|----------|
| `GET` | `/api/global/stats` | -- | Stats object from `~/.claude/stats-cache.json` |
| `GET` | `/api/global/overview` | -- | `{totalInstances, totalSkills, totalAgents, totalCommands, totalSessions, modelsUsed}` |
| `GET` | `/api/global/history` | `limit?` (default 100) | Array of history entries from `~/.claude/history.jsonl` (newest last) |
| `GET` | `/api/global/plugins` | -- | Plugins array from `~/.claude/plugins/installed_plugins.json` |

### Core Type Shapes

```typescript
interface ClaudeInstance {
  id: string;                          // SHA-256 hash prefix of resolved path
  name: string;                        // basename or "User Settings"
  projectPath: string;                 // resolved absolute path
  discoverySource: 'home' | 'scan' | 'both';
  instanceType: 'project' | 'user-home';
  settings?: InstanceSettings;
  skills: Skill[];
  agents: Agent[];
  commands: Command[];
  claudeMd?: string;
  mcpServers: McpServer[];
  memory?: string;
  sessions: SessionIndexEntry[];
  activeSessions: ActiveSession[];
  parentProject?: string;              // nearest parent project path
}

interface SessionIndexEntry {
  sessionId: string;
  fullPath?: string;
  firstPrompt?: string;
  summary?: string;
  messageCount?: number;
  created: string;
  modified: string;
  gitBranch?: string;
  isSidechain?: boolean;
}

interface ActiveSession {
  pid: number;
  sessionId: string;
  cwd: string;
  startedAt: string;
  isAlive: boolean;
}

interface SessionMessage {
  type: string;       // 'user' | 'assistant' | 'system' (after filtering)
  uuid?: string;
  timestamp: string;
  message: any;       // content varies by type
  model?: string;
}
```

## Key Design Decisions & Lessons Learned

### Never decode encoded directory names
The `~/.claude/projects/` directory names encode paths by replacing `/` with `-`, but since real directory names contain hyphens, this encoding is lossy and non-reversible. C3PO always recovers the original path from authoritative sources: `originalPath` in `sessions-index.json` or `cwd`/`projectPath` in JSONL session files. If neither source yields a path, the project is skipped entirely.

### sessions-index.json uses 'entries' key (not 'sessions')
The index file's session array is under the `entries` key. C3PO also checks for `sessions` and bare arrays as fallbacks for robustness, but `entries` is the canonical key.

### JSONL files can exist without being in the sessions-index (and vice versa)
The sessions-index can be stale. C3PO's `mergeSessionsWithDisk()` function reconciles the index with actual files on disk, removing phantom entries and adding unindexed sessions.

### Commands use YAML frontmatter, agents use markdown headings
Commands are parsed with `gray-matter` to extract YAML frontmatter fields like `description`. Agents use a simpler format: the title comes from the first `# Heading` line, and the purpose from the first prose paragraph. Skills also use YAML frontmatter via gray-matter.

### MCP servers must be aggregated from 3 sources
Project-local `.mcp.json`, global `~/.claude.json` mcpServers, and project-scoped entries in `~/.claude.json` projects map. Deduplication is by server name; first occurrence wins (project-local takes priority).

### Memory lives in ~/.claude/projects/ not in the project dir
Memory files (`MEMORY.md`) are stored at `~/.claude/projects/<encoded>/memory/MEMORY.md`, not inside the project's own `.claude/` directory. This is a user-level per-project store managed by Claude Code.

### Express 5 uses {*splat} not * for wildcard routes
Express 5 changed the wildcard route syntax. The SPA fallback route uses `/{*splat}` instead of the Express 4 `*` pattern.

### Instance IDs are deterministic hashes
IDs are the first 12 hex characters of `SHA-256(resolvedAbsolutePath)`. This means they are stable across server restarts and cache refreshes, enabling bookmarkable URLs.

### Cache-then-discover pattern
All route handlers check the in-memory cache first. If empty, they trigger a full discovery and cache the result for 60 seconds. This avoids redundant filesystem scans while keeping data reasonably fresh.

### Pagination reads from the end
Session messages are paginated from the newest end of the JSONL file. Page 0 is the last N messages, page 1 is the N before that, etc. This optimizes for the common case of viewing recent conversation activity.

### Safe file writes with backup and validation
All write operations go through `safeWriteFile()` which validates JSON content, creates timestamped backups, and uses atomic rename. This prevents data corruption from partial writes or invalid content.

### Localhost-only binding
The server binds to `127.0.0.1`, never `0.0.0.0`. This ensures the dashboard is only accessible from the local machine, which is appropriate since it exposes Claude Code configuration and conversation history.
