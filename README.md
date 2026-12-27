# AINS Brain SDKs, MCP Server & Agent Skill

[![AINS Brain MCP server](https://glama.ai/mcp/servers/union-mate/ains-brain-sdk/badges/score.svg)](https://glama.ai/mcp/servers/union-mate/ains-brain-sdk)
[![npm ains-brain-mcp](https://img.shields.io/npm/v/ains-brain-mcp?label=ains-brain-mcp)](https://www.npmjs.com/package/ains-brain-mcp)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

Official TypeScript, Python, Go, and Rust clients, **MCP server (`ains-brain-mcp`)**, runnable sample app, and Agent Skill (`SKILL.md`) for the [AINS Brain API](https://brain.ai-no-te.io) — dated long-term memory for AI agents.

## Official MCP Server (`ains-brain-mcp`)

**Claude Code** (asks for your key, adds the server and the skill):

```
/plugin install ains-brain --marketplace union-mate/ains-brain-sdk
```

**Gemini CLI:**

```bash
gemini extensions install https://github.com/union-mate/ains-brain-sdk
```

**Claude Desktop, Cursor, Windsurf, Antigravity and others:** add this to the MCP settings:

```json
{
  "mcpServers": {
    "ains-brain": {
      "command": "npx",
      "args": ["-y", "ains-brain-mcp"],
      "env": {
        "AINS_BRAIN_API_KEY": "ainsb_test_..."
      }
    }
  }
}
```

A test key is a sandbox for trying the calls: it stores each sentence as given, so a newer fact doesn't replace an older one, `occurred_at` is ignored, and what you store is cleared after 24 hours. To see facts change over time on your own data, use a live key. New accounts get US$10 of live credit, with no card.

The server runs on your computer through `npx` and sends the text, questions and user IDs you give its tools to `https://api-brain.ai-no-te.io`. See the [privacy policy](https://dev-brain.ai-no-te.io/docs/privacy).

- **Official MCP Registry:** `io.github.union-mate/ains-brain` ([`mcp/server.json`](./mcp/server.json))
- **npm:** [`ains-brain-mcp`](https://www.npmjs.com/package/ains-brain-mcp)
- **Details & all 8 tools:** [`mcp/README.md`](./mcp/README.md)

### Inspect on Glama

You can view [AINS Brain on Glama](https://glama.ai/mcp/servers/union-mate/ains-brain-sdk) before installing it to:

- browse the server's 8 memory tools and check its quality score
- test the server online using [MCP Inspector](https://glama.ai/mcp/inspector)

## Install SDKs

- **TypeScript / JavaScript (Node 18+):**
  ```bash
  npm install ains-brain
  ```
  Published on [npm (`ains-brain`)](https://www.npmjs.com/package/ains-brain) with SLSA v1 build provenance.

- **Python (3.11+):**
  ```bash
  pip install --pre ains-brain
  ```
  Published on [PyPI (`ains-brain`)](https://pypi.org/project/ains-brain/) via Trusted Publishing with PEP 740 attestations.

- **Go (1.22+, zero external dependencies):**
  ```bash
  go get github.com/union-mate/ains-brain-sdk/go@v0.1.0-beta.1
  ```
  Source & quickstart: [`go/`](./go/README.md).

- **Rust (2021 edition, async `tokio` + `rustls`):**
  ```toml
  [dependencies]
  ains-brain = { git = "https://github.com/union-mate/ains-brain-sdk", tag = "rust/v0.1.0-beta.1" }
  ```
  Source & quickstart: [`rust/`](./rust/README.md).

## Add the Agent Skill (`SKILL.md`)

Give your coding agent full instructions and best practices for integrating AINS Brain:

```bash
npx skills add union-mate/ains-brain-sdk
```

Skill source: [`skills/ains-brain/SKILL.md`](./skills/ains-brain/SKILL.md).

## Framework Integrations & n8n Template

Ready-to-copy adapters for **Vercel AI SDK**, **LangGraph**, **OpenAI Agents SDK**, **Google ADK**, **CrewAI**, and an importable **n8n workflow**:

- [`integrations/`](./integrations/README.md)

## Runnable Sample App (`examples/concierge`)

Run the **Remembering Concierge** demo in 30 seconds (Node 22.6+, works with a free `ainsb_test_...` key or live key):

```bash
cd examples/concierge
npm install
AINS_BRAIN_API_KEY=ainsb_test_... npm start
```

## Documentation & Spec

- Docs & Quickstart: https://dev-brain.ai-no-te.io/docs/quickstart
- OpenAPI 3.0 spec: [`openapi/v1.json`](./openapi/v1.json)
- Correction test, for any memory service: [`bench/correction-test/`](./bench/correction-test/README.md)
- Security policy: [`SECURITY.md`](./SECURITY.md)
- License: MIT ([`LICENSE`](./LICENSE))
