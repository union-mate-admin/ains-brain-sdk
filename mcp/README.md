# AINS Brain MCP Server (`ains-brain-mcp`)

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-union-mate-ains-brain-sdk-718c3730/badge.svg)](https://www.tensorblock.co/mcp/servers/github-union-mate-ains-brain-sdk-718c3730)

[![AINS Brain MCP server](https://glama.ai/mcp/servers/union-mate/ains-brain-sdk/badges/score.svg)](https://glama.ai/mcp/servers/union-mate/ains-brain-sdk)

Official **Model Context Protocol (MCP)** server for [AINS Brain](https://brain.ai-no-te.io) — dated long-term memory for AI agents with verbatim sources, point-in-time `as_of` recall, explicit corrections (`update` vs `never_true`), and 1-call GDPR export/delete.

Start in 30 seconds with a **free sandbox key** (`ainsb_test_...`, no card required) from [dev-brain.ai-no-te.io](https://dev-brain.ai-no-te.io).

### Inspect on Glama

Visit [AINS Brain on Glama](https://glama.ai/mcp/servers/union-mate/ains-brain-sdk) to browse the server's tools, check its quality score, or test it online using [MCP Inspector](https://glama.ai/mcp/inspector).

A test key is a sandbox for trying the calls: it stores each sentence as given, so a newer fact doesn't replace an older one, `occurred_at` is ignored, and what you store is cleared after 24 hours. To see facts change over time on your own data, use a live key. New accounts get US$10 of live credit, with no card.

## Quick Setup

### Claude Desktop / Cursor / Windsurf / Antigravity (`mcpServers`)

```json
{
  "mcpServers": {
    "ains-brain": {
      "command": "npx",
      "args": ["-y", "ains-brain-mcp"],
      "env": {
        "AINS_BRAIN_API_KEY": "ainsb_test_...",
        "AINS_BRAIN_DEFAULT_USER_ID": "user-1"
      }
    }
  }
}
```

### Claude Code

```bash
claude mcp add ains-brain \
  -e AINS_BRAIN_API_KEY=ainsb_test_... \
  -e AINS_BRAIN_DEFAULT_USER_ID=user-1 \
  -- npx -y ains-brain-mcp
```

## Available Tools

| Tool | Endpoint | Description |
|---|---|---|
| `brain_retain` | `POST /v1/memories` | Store what a user said/did as dated, sourced facts |
| `brain_recall` | `POST /v1/recall` | Recall facts answering a question (supports `as_of` time-travel) |
| `brain_correct` | `POST /v1/corrections` | Mark a fact `update` (superseded) or `never_true` (hidden everywhere) |
| `brain_list_facts` | `GET /v1/users/{id}/facts` | Page through a user's facts (supports `as_of`) |
| `brain_fact_history` | `GET /v1/users/{id}/history` | Inspect the full change history of one fact |
| `brain_export_user` | `GET /v1/users/{id}/export` | Export all stored data for one user as JSON (free) |
| `brain_delete_user` | `DELETE /v1/users/{id}` | Permanently delete one user's memory with receipt (free, requires `confirm: true`) |
| `brain_status` | `GET /v1/status` | Check service health (no API key required) |

## Environment Variables

- `AINS_BRAIN_API_KEY` *(required for keyed tools)*: Your `ainsb_test_...` (free sandbox) or `ainsb_live_...` key.
- `AINS_BRAIN_DEFAULT_USER_ID` *(optional)*: Default opaque user ID when `user_id` is omitted in a tool call. Never use an email address.
- `AINS_BRAIN_BASE_URL` *(optional)*: Defaults to `https://api-brain.ai-no-te.io`.

## Safety & Reliability

- Automatically attaches a fresh `Idempotency-Key` on every keyed request and retries transient `429` / `5xx` errors while respecting `Retry-After`.
- Validates opaque `user_id` format and ISO-8601 timezone offsets client-side before sending requests.
- `brain_delete_user` requires explicit `confirm: true` to prevent accidental wipes.

## Links

- Home: https://brain.ai-no-te.io
- Developer Portal & Docs: https://dev-brain.ai-no-te.io/docs/quickstart
- Registry manifest: [`server.json`](./server.json)
- License: MIT
