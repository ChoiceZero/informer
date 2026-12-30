---
sidebar_position: 3
---
# Connect an agent

Informer is an MCP server. Any agent that speaks MCP over HTTP can search, read and propose changes.

## Allow it in the browser

1. Add the address of Informer to the agent. **Settings**, **Agents** shows it for your server.

   ```sh
   claude mcp add --transport http informer https://docs.example.com/mcp
   ```

2. Let the agent sign in. In Claude Code, type `/mcp`. A page of Informer opens.
3. Check who asks, set limits if you want, and choose **Allow**.

This needs an address with `https`, unless Informer runs on the same computer.

## Or use a token

For scripts, and for clients that cannot open a browser, name the agent under **Connect with a token** on the same page and choose **Create token**. The token is shown once.

```sh
claude mcp add --transport http informer https://docs.example.com/mcp \
  --header "Authorization: Bearer inf_..."
```

## What agents can do

| Tool | Use | Needs |
| --- | --- | --- |
| `list_docs`, `read_doc`, `search_docs` | Read any branch | Read only |
| `doc_history`, `diff_branch`, `list_branches` | Follow what changed, and see broken links | Read only |
| `list_comments` | Read what reviewers wrote | Read only |
| `add_comment` | Answer reviewers | Read and comment |
| `write_doc`, `edit_doc`, `delete_doc` | Change files on a branch | Suggest changes |

Agents cannot write to `main` or merge. Their versions carry the agent's name and a square mark in the version tree.

## Set limits

Open an agent under **Settings**, **Agents**. Changes count from its next request.

- **Access** decides which tools it gets.
- **Branches**: a new agent only writes to branches it started. You can open every branch that you may change yourself.
- **Folders it may read** and **Folders it may change** hide or protect the rest. Other documents do not show up in lists, searches, reviews or comments.
- **Requests per minute** slows down an agent that runs wild.
- **Addresses it may connect from** makes a stolen token useless elsewhere.

An agent never does more than the person who connected it. When that person gets a lower role or is removed, it counts for their agents too.

## Look after them

The page of an agent shows when it was last used, its open reviews and what it read, wrote and was refused in the last 30 days. Tools outside its access are not offered to it, so trying one is not listed. **Pause** stops it for a while. **New token** gives it another secret and more time, and keeps its name, limits and branches. Admins see the agents of everybody.

Admins can also write **Instructions for agents**, such as your style guide. Every agent gets them when it connects.
