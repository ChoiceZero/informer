# Tutorials

## Change a document and have it reviewed

1. Open any document and choose **Edit**. The text is on the left, the result on the right.
2. Change a sentence, then choose **Save**.
3. Say what you changed. Under **Save to**, choose **New branch** and give it a name, for example `docs/first-change`.
4. Save. You are now in the review: green lines are new, red lines are gone. Your colleagues find it under [Reviews](#/reviews).
5. Choose **Merge into main**. The [Version tree](#/tree) opens and shows your branch joining `main`.

## Let an agent propose a change

1. Go to [Settings, Agents](#/settings/agents), type a name such as `Claude` and choose **Create token**.
2. Copy the command for Claude Code and run it in a terminal. For other clients, copy the second text into their MCP settings. The token is shown only once.
3. Ask the agent: “Read the Welcome document in Informer and propose a clearer first paragraph.”
4. A number appears next to **Reviews**. Open the review to see the change. A square mark means an agent made it, a round one means a person.
5. Not right yet? Write what you want under **Comments** and ask the agent to read them. When it is right, choose **Merge into main**.

## Publish a site and keep a version

1. Go to [Settings, Site](#/settings/site) and choose **Publish**. Everyone who can reach the server can now read `main` without signing in.
2. Open the address that ends in `/docs` to see the site.
3. Back in the settings, under **Versions**, type `1.0` and choose **Save main as a version**.
4. Change a document on `main`. The site shows the new text, and `/docs/@1.0` still shows the old one.
5. To take the site down, choose **Unpublish**.
