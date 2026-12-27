# Installing the AINS Brain MCP server

For an AI agent that is setting up this server for a user.

1. Check that Node.js 18 or later is installed (`node --version`).
2. Ask the user for an AINS Brain API key. They create one at https://dev-brain.ai-no-te.io. Never invent a key, and don't write it anywhere except the MCP settings.
   - `ainsb_test_...`: free sandbox, for trying the calls. Newer facts don't replace older ones, and stored data is cleared after 24 hours.
   - `ainsb_live_...`: real memory. New accounts get US$10 of live credit, with no card.
3. Add this to the client's MCP settings, keeping the servers that are already there:

```json
{
  "mcpServers": {
    "ains-brain": {
      "command": "npx",
      "args": ["-y", "ains-brain-mcp"],
      "env": {
        "AINS_BRAIN_API_KEY": "the user's key",
        "AINS_BRAIN_DEFAULT_USER_ID": "me"
      }
    }
  }
}
```

`AINS_BRAIN_DEFAULT_USER_ID` is any opaque ID for the person whose facts are stored. Never use an email address.

4. Restart or reload the client, then call `brain_status`. It needs no key and shows that the server runs.
5. Call `brain_list_facts`. If it returns without an error, the key works. An empty list is normal for a new user ID.

Don't call `brain_delete_user` as a test: it permanently deletes everything stored for that user.
