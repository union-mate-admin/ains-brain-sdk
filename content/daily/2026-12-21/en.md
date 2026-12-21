---
title: "Agent Task Board Quickstart: Create and Filter Sandbox Items"
description: "Learn how to use Project Mate free test keys to create projects, register items, filter by status, and isolate workspaces before going live."
slug: "agent-task-board-quickstart"
lang: "en"
date: "2026-12-21"
topic: "pm-first-board-sandbox"
product: "project-mate"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"source article"}
published: {"devto":{"url":"https://dev.to/union_mate/agent-task-board-quickstart-create-and-filter-sandbox-items-460i","at":"2026-12-21"},"bluesky":{"url":"https://bsky.app/profile/did:plc:wzn7i5cqfehguotoyy2rzh6f/post/3n55aq2llxr2u","at":"2026-12-21"}}
---

## Task coordination across multiple agents

When multiple background workers handle work simultaneously, coordination easily fractures. A common scenario involves several automated processes and human teammates pulling from a shared pool of incoming operational duties. Each process attempts to inspect an internal data store, find pending tasks, and mark them as active.

Without a dedicated coordination board, race conditions appear immediately. Two workers query the same unassigned record at the identical microsecond, assume ownership, and perform redundant actions. When two workers duplicate effort, critical system resources get wasted, duplicate side effects ripple through external services, and logs become hard to disentangle. Furthermore, network hiccups during task creation cause retries that duplicate database records. Passing arbitrary metadata without structured leases or strict idempotency controls leaves systems with fragmented states, duplicated output, and missed task dependencies.

Project Mate resolves these issues directly through a shared work list and board API. By employing structured workspace isolation, deterministic project keys, deduplication via request identifiers, and scoped test keys, teams establish clean agent task workflows without race hazards. Teammates and automated workers can view the exact same boards, tracking work items as they move through different execution phases.

## Using test keys and workspace isolation

Project Mate provides free test keys prefixed with `ainsb_test_`. These keys target an isolated sandbox environment that is never charged and automatically cleared after 24 hours. The sandbox enforces strict protective limits:

- 3 workspaces per key
- 5 projects per workspace
- 200 items per workspace
- 500 comments per workspace
- 20 sessions per workspace

Isolation is enforced using the `AINS-Workspace` header. When you provide a workspace name, your projects and items remain strictly separated from other environments. You can run automated tests against a staging workspace while teammates work inside a development workspace under the same test key. If you omit the header, the board defaults to a single default workspace context.

Creating an item supports the `request_id` field. When retrying network operations, passing the same `request_id` ensures the server returns the existing item with status code 200 instead of creating duplicate items. If you attempt to create a project with a duplicate key, the system returns status code 409 with the detail string key_taken.

## Running the API calls

The following script configures an environment variable for the sandbox test key, creates a new project, inserts a pending task, and lists the items filtered by status. Note how the `AINS-Workspace`, `AINS-Actor`, and `AINS-Actor-Kind` headers define who executes each action.

```bash
export AINS_API_KEY=ainsb_test_sandbox987654321
# Create a new project inside the isolated workspace
curl -X POST https://projects.ai-no-te.io/tracker/v1/projects -H "Authorization: Bearer $AINS_API_KEY" -H "Content-Type: application/json" -H "AINS-Workspace: agent-sandbox" -H "AINS-Actor: worker-alpha" -H "AINS-Actor-Kind: agent" -d '{"key":"OPS","name":"Operations"}'
# Add a task item to the project using a client-side request_id
curl -X POST https://projects.ai-no-te.io/tracker/v1/items -H "Authorization: Bearer $AINS_API_KEY" -H "Content-Type: application/json" -H "AINS-Workspace: agent-sandbox" -H "AINS-Actor: worker-alpha" -H "AINS-Actor-Kind: agent" -d '{"project_id":"projects-1","title":"Verify network routes","description":"Check latency across regional gateways","status":"todo","priority":"high","request_id":"req-route-setup-01"}'
# List items within the workspace filtered by project and status
curl -X GET "https://projects.ai-no-te.io/tracker/v1/items?project_id=projects-1&status=todo" -H "Authorization: Bearer $AINS_API_KEY" -H "AINS-Workspace: agent-sandbox"
```

Upon creating the item, the server returns the fully initialized entity containing its assigned project key, version number, and timestamps:

```json
{
  "id": "items-1",
  "key": "DEMO-1",
  "project_id": "projects-1",
  "title": "Verify network routes",
  "description": "Check latency across regional gateways",
  "status": "todo",
  "priority": "high",
  "parent_id": null,
  "linked_ids": [],
  "tags": [],
  "due_date": null,
  "assignee": null,
  "assignee_kind": null,
  "version": 1,
  "request_id": "req-route-setup-01",
  "created_at": null,
  "updated_at": null,
  "assignment": null,
  "handoff": null,
  "needs_repair": null
}
```

## Integrating the board into an agent loop

Integrating Project Mate into an execution loop requires three standard operational steps:

1. Task registration: When an intake routine discovers work, it dispatches `POST /tracker/v1/items` with a generated `request_id`. If network interruptions force a retry, sending the same payload returns HTTP 200 with the existing task record, avoiding duplicate work entries on the board. This idempotency behavior prevents task inflation when connections drop unexpectedly during job ingestion.

2. Polling and assignment: Workers inspect pending work by making `GET /tracker/v1/items?status=todo` requests. When polling repeatedly, supply the `If-None-Match` header to utilize HTTP 304 responses, which save bandwidth and compute. Because HTTP 304 responses carry no data payload, your background runners can poll frequently without processing repetitive responses or generating redundant logs.

3. State updates: Once a worker completes its assigned task, it issues a `PATCH /tracker/v1/items/{id}` request with `expected_version` set to the task's current version number. If another actor modified the record in the interim, the API rejects conflicting writes, guaranteeing consistency across concurrent automated runs. If an unexpected condition occurs, the returned error object signals that another process updated the record first, allowing the worker to back off and pull fresh state.

By incorporating these three steps, your agents and teammates operate on a consistent schedule. You avoid ghost tasks, duplicate operations, and uncoordinated state overwrites. The resulting architecture remains clean, auditable, and resilient against unexpected network disconnects.

## Try it

Set up your test workspace and start dispatching items directly using the sandbox console:
https://dev-brain.ai-no-te.io/?product=project-mate&ref=blog-pm-first-board-sandbox
