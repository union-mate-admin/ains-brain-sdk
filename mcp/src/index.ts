import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  BrainApiError,
  BrainHttpClient,
  DEFAULT_BASE_URL,
  assertIsoWithTimezone,
  assertUserId,
} from "./client.js";

export { BrainApiError, BrainHttpClient, DEFAULT_BASE_URL } from "./client.js";

export interface AinsBrainMcpOptions {
  apiKey?: string;
  baseUrl?: string;
  defaultUserId?: string;
  maxRetries?: number;
  timeoutMs?: number;
}

function okResult(payload: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }],
  };
}

function errResult(err: unknown) {
  if (err instanceof BrainApiError) {
    return {
      isError: true,
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(
            { error: { status: err.status, code: err.code, message: err.message, request_id: err.requestId } },
            null,
            2
          ),
        },
      ],
    };
  }
  return {
    isError: true,
    content: [{ type: "text" as const, text: err instanceof Error ? err.message : String(err) }],
  };
}

export function createAinsBrainMcpServer(options: AinsBrainMcpOptions = {}): McpServer {
  const client = new BrainHttpClient({
    apiKey: options.apiKey ?? process.env.AINS_BRAIN_API_KEY,
    baseUrl: options.baseUrl ?? process.env.AINS_BRAIN_BASE_URL ?? DEFAULT_BASE_URL,
    maxRetries: options.maxRetries,
    timeoutMs: options.timeoutMs,
  });
  const defaultUserId = options.defaultUserId ?? process.env.AINS_BRAIN_DEFAULT_USER_ID;

  const resolveUserId = (provided?: string): string => {
    const uid = (provided ?? defaultUserId ?? "").trim();
    if (!uid) {
      throw new Error("user_id is required (pass user_id or set AINS_BRAIN_DEFAULT_USER_ID).");
    }
    return assertUserId(uid);
  };

  const server = new McpServer({
    name: "ains-brain",
    version: "0.1.2",
  });

  server.tool(
    "brain_retain",
    "Store what an end user said or did as dated, sourced facts in AINS Brain. Newer facts supersede older ones while keeping history.",
    {
      user_id: z.string().optional().describe("Opaque end-user ID (1-128 chars of A-Z, a-z, 0-9, . _ : -; never an email). Optional if AINS_BRAIN_DEFAULT_USER_ID is set."),
      text: z.string().min(1).max(32000).describe("What the user said or did (up to 32,000 UTF-8 bytes)."),
      occurred_at: z.string().optional().describe("Optional ISO-8601 timestamp with timezone (e.g. 2026-03-01T10:00:00Z) for when this happened."),
      as_user_id: z.string().optional().describe("Optional acting user ID when writing under a read_write sharing grant (AINS-As-User header)."),
    },
    { title: "Store a memory", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    async ({ user_id, text, occurred_at, as_user_id }) => {
      try {
        const uid = resolveUserId(user_id);
        const body: Record<string, unknown> = { user_id: uid, text };
        if (occurred_at) body.occurred_at = assertIsoWithTimezone(occurred_at, "occurred_at");
        const res = await client.request("POST", "/v1/memories", { body, asUserId: as_user_id });
        return okResult({ environment: res.environment, request_id: res.requestId, ...res.data });
      } catch (err) {
        return errResult(err);
      }
    }
  );

  server.tool(
    "brain_recall",
    "Recall facts that answer a natural-language question for an end user, with verbatim source sentences, timestamps, and optional point-in-time as_of filtering.",
    {
      user_id: z.string().optional().describe("Opaque end-user ID. Optional if AINS_BRAIN_DEFAULT_USER_ID is set."),
      query: z.string().min(1).max(1000).describe("Plain-language question to answer from stored facts."),
      limit: z.number().int().min(1).max(50).optional().describe("Max facts to return (1-50, default 10)."),
      as_of: z.string().optional().describe("Optional ISO-8601 timestamp with timezone to query what was true at a past date."),
      as_user_id: z.string().optional().describe("Optional acting user ID when reading under a sharing grant."),
    },
    { title: "Recall facts", readOnlyHint: true, openWorldHint: true },
    async ({ user_id, query, limit, as_of, as_user_id }) => {
      try {
        const uid = resolveUserId(user_id);
        const body: Record<string, unknown> = { user_id: uid, query };
        if (limit !== undefined) body.limit = limit;
        if (as_of) body.as_of = assertIsoWithTimezone(as_of, "as_of");
        const res = await client.request("POST", "/v1/recall", { body, asUserId: as_user_id });
        return okResult({ environment: res.environment, request_id: res.requestId, ...res.data });
      } catch (err) {
        return errResult(err);
      }
    }
  );

  server.tool(
    "brain_correct",
    "Correct a stored fact by fact_id: use kind='update' when it was true and no longer is (kept in history), or kind='never_true' when it was never right (hidden everywhere).",
    {
      user_id: z.string().optional().describe("Opaque end-user ID. Optional if AINS_BRAIN_DEFAULT_USER_ID is set."),
      fact_id: z.string().min(1).describe("The fact id returned by brain_retain, brain_recall, or brain_list_facts."),
      kind: z.enum(["update", "never_true"]).describe("'update' (no longer true; stays in history) or 'never_true' (was never right; owner only)."),
      note: z.string().max(2000).optional().describe("Optional explanation recorded on the fact's change history."),
      as_user_id: z.string().optional().describe("Optional acting user ID (only allowed for kind='update' under a read_write grant)."),
    },
    { title: "Correct a fact", readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    async ({ user_id, fact_id, kind, note, as_user_id }) => {
      try {
        const uid = resolveUserId(user_id);
        const body: Record<string, unknown> = { user_id: uid, fact_id, kind };
        if (note) body.note = note;
        const res = await client.request("POST", "/v1/corrections", { body, asUserId: as_user_id });
        return okResult({ environment: res.environment, request_id: res.requestId, ...res.data });
      } catch (err) {
        return errResult(err);
      }
    }
  );

  server.tool(
    "brain_list_facts",
    "List an end user's facts a page at a time, optionally as_of a past ISO-8601 timestamp.",
    {
      user_id: z.string().optional().describe("Opaque end-user ID. Optional if AINS_BRAIN_DEFAULT_USER_ID is set."),
      as_of: z.string().optional().describe("Optional ISO-8601 timestamp with timezone."),
      limit: z.number().int().min(1).max(200).optional().describe("Page size (1-200, default 50)."),
      cursor: z.string().optional().describe("Pagination cursor from a previous brain_list_facts response."),
      as_user_id: z.string().optional().describe("Optional acting user ID under a sharing grant."),
    },
    { title: "List a user's facts", readOnlyHint: true, openWorldHint: true },
    async ({ user_id, as_of, limit, cursor, as_user_id }) => {
      try {
        const uid = resolveUserId(user_id);
        const query: Record<string, string | number | undefined> = { limit, cursor };
        if (as_of) query.as_of = assertIsoWithTimezone(as_of, "as_of");
        const res = await client.request("GET", `/v1/users/${encodeURIComponent(uid)}/facts`, {
          query,
          asUserId: as_user_id,
        });
        return okResult({ environment: res.environment, request_id: res.requestId, ...res.data });
      } catch (err) {
        return errResult(err);
      }
    }
  );

  server.tool(
    "brain_fact_history",
    "Read the chronological change log (recorded, superseded, update, never_true) for one fact.",
    {
      user_id: z.string().optional().describe("Opaque end-user ID. Optional if AINS_BRAIN_DEFAULT_USER_ID is set."),
      fact_id: z.string().min(1).describe("The fact ID to inspect."),
      as_user_id: z.string().optional().describe("Optional acting user ID under a sharing grant."),
    },
    { title: "Read a fact's history", readOnlyHint: true, openWorldHint: true },
    async ({ user_id, fact_id, as_user_id }) => {
      try {
        const uid = resolveUserId(user_id);
        const res = await client.request("GET", `/v1/users/${encodeURIComponent(uid)}/history`, {
          query: { fact_id },
          asUserId: as_user_id,
        });
        return okResult({ environment: res.environment, request_id: res.requestId, ...res.data });
      } catch (err) {
        return errResult(err);
      }
    }
  );

  server.tool(
    "brain_export_user",
    "Export everything stored for one end user (facts, history, inputs, grants, access records) as JSON. Always free.",
    {
      user_id: z.string().optional().describe("Opaque end-user ID. Optional if AINS_BRAIN_DEFAULT_USER_ID is set."),
    },
    { title: "Export a user's memory", readOnlyHint: true, openWorldHint: true },
    async ({ user_id }) => {
      try {
        const uid = resolveUserId(user_id);
        const res = await client.request("GET", `/v1/users/${encodeURIComponent(uid)}/export`);
        return okResult({ environment: res.environment, request_id: res.requestId, ...res.data });
      } catch (err) {
        return errResult(err);
      }
    }
  );

  server.tool(
    "brain_delete_user",
    "Permanently delete everything stored for one end user and return a deletion receipt. Free and irreversible. Requires confirm=true.",
    {
      user_id: z.string().optional().describe("Opaque end-user ID. Optional if AINS_BRAIN_DEFAULT_USER_ID is set."),
      confirm: z.boolean().describe("Must be true to confirm irreversible deletion of this user's memory."),
    },
    { title: "Delete a user's memory", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
    async ({ user_id, confirm }) => {
      try {
        if (!confirm) {
          throw new Error("Refused: set confirm=true to permanently delete all memory for this user.");
        }
        const uid = resolveUserId(user_id);
        const res = await client.request("DELETE", `/v1/users/${encodeURIComponent(uid)}`);
        return okResult({ environment: res.environment, request_id: res.requestId, ...res.data });
      } catch (err) {
        return errResult(err);
      }
    }
  );

  server.tool(
    "brain_status",
    "Check whether the AINS Brain API is healthy and ready to serve memory.",
    {},
    { title: "Check service status", readOnlyHint: true, openWorldHint: true },
    async () => {
      try {
        const res = await client.request("GET", "/v1/status", { auth: false });
        return okResult({ request_id: res.requestId, ...res.data });
      } catch (err) {
        return errResult(err);
      }
    }
  );

  return server;
}
