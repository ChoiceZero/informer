---
sidebar_position: 3
---
# Connect an agent

Informer is an MCP server. Any agent that speaks MCP over HTTP can search, read and propose changes.

## Add a connection

1. Open **Settings**, then **Agents**.
2. Name the agent and create a token. The token is shown once.
3. Copy the command for your client.

```sh
claude mcp add --transport http informer https://docs.example.com/mcp \
  --header "Authorization: Bearer inf_..."
```

## What agents can do

| Tool | Use |
| --- | --- |
| `list_docs`, `read_doc`, `search_docs` | Read any branch |
| `doc_history`, `diff_branch`, `list_branches` | Follow what changed, and see broken links |
| `list_comments`, `add_comment` | Read and answer reviewers |
| `write_doc`, `edit_doc`, `delete_doc` | Change files on a branch |

Agents cannot write to `main` or merge. Their versions carry the agent's name and a square mark in the version tree.
