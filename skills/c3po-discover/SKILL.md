---
name: c3po-discover
description: Discover all Claude Code instances on this machine and summarize their configuration
argument-hint: "[scan-root-path]"
---

# C3PO — Discover

Scan this machine for all Claude Code project instances and report a summary.

## Instructions

1. Read the home index at ~/.claude/projects/ to find all known project paths
2. For each subdirectory in ~/.claude/projects/:
   - Read sessions-index.json if it exists
   - The directory name encodes the original project path (leading `-` replaced with `/`)
3. Optionally scan from a root directory (the argument, or current working directory) looking for .claude/ directories
4. Report a markdown table with columns: Project Name | Path | Skills | Agents | Commands | Sessions | Last Active
5. Show summary counts at the bottom
6. Suggest running `npx c3po` for the full interactive dashboard

## Example Output

| Project | Path | Skills | Agents | Cmds | Sessions | Last Active |
|---------|------|--------|--------|------|----------|-------------|
| my-app | ~/dev/my-app | 3 | 1 | 2 | 15 | 2h ago |
| api-server | ~/dev/api | 0 | 0 | 1 | 8 | 1d ago |

**Total:** 2 instances, 3 skills, 1 agent, 3 commands, 23 sessions

> For the full interactive dashboard: `npx c3po`
