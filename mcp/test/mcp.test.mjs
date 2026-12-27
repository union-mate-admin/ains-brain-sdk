import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createAinsBrainMcpServer } from "../dist/index.js";

function startFakeApi() {
  const seen = [];
  let failOnce429 = true;
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const url = new URL(req.url, "http://127.0.0.1");
      const body = raw ? JSON.parse(raw) : null;
      seen.push({
        method: req.method,
        path: url.pathname,
        query: Object.fromEntries(url.searchParams.entries()),
        auth: req.headers.authorization,
        idem: req.headers["idempotency-key"],
        asUser: req.headers["ains-as-user"],
        body,
      });

      res.setHeader("Content-Type", "application/json");
      res.setHeader("X-Request-Id", "req_test_123");
      res.setHeader("AINS-Environment", "sandbox");

      if (url.pathname === "/v1/status") {
        res.end(JSON.stringify({ status: "ok", checked_at: "2026-12-07T00:00:00Z" }));
        return;
      }
      if (url.pathname === "/v1/memories") {
        if (failOnce429) {
          failOnce429 = false;
          res.statusCode = 429;
          res.setHeader("Retry-After", "0");
          res.end(JSON.stringify({ error: { code: "rate_limited", message: "Slow down" } }));
          return;
        }
        res.end(JSON.stringify({ stored: true, units: 5, facts: [{ id: "fact_1", fact: "Lives in Tokyo" }] }));
        return;
      }
      if (url.pathname === "/v1/recall") {
        res.end(JSON.stringify({ facts: [{ id: "fact_1", fact: "Lives in Tokyo", source_text: "I live in Tokyo." }], units: 3 }));
        return;
      }
      if (url.pathname === "/v1/corrections") {
        res.end(JSON.stringify({ fact_id: body.fact_id, kind: body.kind, corrected: true }));
        return;
      }
      if (url.pathname === "/v1/users/u-1/facts") {
        res.end(JSON.stringify({ facts: [{ id: "fact_1", fact: "Lives in Tokyo" }], next_cursor: null }));
        return;
      }
      if (url.pathname === "/v1/users/u-1/history") {
        res.end(JSON.stringify({ fact_id: url.searchParams.get("fact_id"), events: [{ kind: "recorded" }] }));
        return;
      }
      if (url.pathname === "/v1/users/u-1/export") {
        res.end(JSON.stringify({ user_id: "u-1", facts: [] }));
        return;
      }
      if (url.pathname === "/v1/users/u-1" && req.method === "DELETE") {
        res.end(JSON.stringify({ deleted: true, receipt_id: "del_1" }));
        return;
      }
      res.statusCode = 404;
      res.end(JSON.stringify({ error: { code: "not_found", message: "No route" } }));
    });
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        seen,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

test("all 8 MCP tools wire cleanly, retry 429 with same Idempotency-Key, and guard delete", async () => {
  const api = await startFakeApi();
  const mcpServer = createAinsBrainMcpServer({
    apiKey: "ainsb_test_fake_key",
    baseUrl: api.baseUrl,
    defaultUserId: "u-1",
  });
  const client = new Client({ name: "test-client", version: "0.0.1" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([mcpServer.connect(serverTransport), client.connect(clientTransport)]);

  try {
    const listed = await client.listTools();
    assert.equal(listed.tools.length, 8);

    // Directories and clients read these to tell reads from writes and to ask before a deletion.
    const readOnly = ["brain_recall", "brain_list_facts", "brain_fact_history", "brain_export_user", "brain_status"];
    for (const tool of listed.tools) {
      assert.ok(tool.annotations?.title, `${tool.name} has a title`);
      assert.equal(tool.annotations.readOnlyHint, readOnly.includes(tool.name), `${tool.name} readOnlyHint`);
    }
    const destructive = listed.tools.filter((t) => t.annotations.destructiveHint).map((t) => t.name).sort();
    assert.deepEqual(destructive, ["brain_correct", "brain_delete_user"]);

    const { version } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
    assert.equal(client.getServerVersion().version, version);

    // 1. status (no auth)
    const statusRes = await client.callTool({ name: "brain_status", arguments: {} });
    assert.equal(statusRes.isError, undefined);
    assert.equal(JSON.parse(statusRes.content[0].text).status, "ok");

    // 2. retain (hits 429 once and retries with the exact same Idempotency-Key)
    const retainRes = await client.callTool({
      name: "brain_retain",
      arguments: { text: "I live in Tokyo.", occurred_at: "2026-04-01T00:00:00Z" },
    });
    assert.equal(retainRes.isError, undefined);
    assert.equal(JSON.parse(retainRes.content[0].text).stored, true);
    const memCalls = api.seen.filter((r) => r.path === "/v1/memories");
    assert.equal(memCalls.length, 2);
    assert.equal(memCalls[0].idem, memCalls[1].idem, "retry must reuse Idempotency-Key");
    assert.equal(memCalls[0].body.user_id, "u-1");

    // 3. recall with as_of and as_user_id
    const recallRes = await client.callTool({
      name: "brain_recall",
      arguments: { query: "Where do they live?", as_of: "2026-04-02T00:00:00Z", as_user_id: "u-2", limit: 5 },
    });
    assert.equal(recallRes.isError, undefined);
    const recallReq = api.seen.find((r) => r.path === "/v1/recall");
    assert.equal(recallReq.asUser, "u-2");
    assert.equal(recallReq.body.limit, 5);

    // 4. invalid timestamp without timezone is refused client-side
    const badTz = await client.callTool({
      name: "brain_recall",
      arguments: { query: "city", as_of: "2026-04-02T00:00:00" },
    });
    assert.equal(badTz.isError, true);
    assert.match(badTz.content[0].text, /timezone/);

    // 5. correct, list_facts, history, export
    const corrRes = await client.callTool({ name: "brain_correct", arguments: { fact_id: "fact_1", kind: "update", note: "moved" } });
    assert.equal(JSON.parse(corrRes.content[0].text).corrected, true);

    const factsRes = await client.callTool({ name: "brain_list_facts", arguments: { limit: 10 } });
    assert.equal(JSON.parse(factsRes.content[0].text).facts.length, 1);

    const histRes = await client.callTool({ name: "brain_fact_history", arguments: { fact_id: "fact_1" } });
    assert.equal(JSON.parse(histRes.content[0].text).fact_id, "fact_1");

    const expRes = await client.callTool({ name: "brain_export_user", arguments: {} });
    assert.equal(JSON.parse(expRes.content[0].text).user_id, "u-1");

    // 6. delete requires confirm=true
    const delBlocked = await client.callTool({ name: "brain_delete_user", arguments: { confirm: false } });
    assert.equal(delBlocked.isError, true);

    const delOk = await client.callTool({ name: "brain_delete_user", arguments: { confirm: true } });
    assert.equal(JSON.parse(delOk.content[0].text).deleted, true);
  } finally {
    await client.close();
    await mcpServer.close();
    await api.close();
  }
});
