# Tutorials

## Change a document and have it reviewed

1. Open any document and choose **Edit**. Contributors see **Suggest a change** instead. The text is on the left, the result on the right.
2. Change a sentence, then choose **Save**.
3. Say what you changed. Under **How to save**, choose **Send for review**. Contributors have no choice on `main`: their changes always go to a review.
4. Choose **Send for review** below. You are now in the review: green lines are new, red lines are gone. Your colleagues find it under [Reviews](#/reviews).
5. An editor chooses **Merge into main**. The [Version tree](#/tree) opens and shows your branch joining `main`.

## Invite a colleague

1. As an admin, go to [Settings, Security](#/settings/security).
2. Under **Collaborators**, type a name, choose a role and choose **Add collaborator**. **Contributor** suits most people: they suggest, an editor merges.
3. Copy the link and send it to that person only. Whoever uses it first chooses a password, or connects an account such as Google if you turned that on.
4. To change what someone may do, pick another role in the list. It counts at once.

## Let an agent propose a change

1. Go to [Settings, Agents](#/settings/agents) and copy the command for Claude Code, or the text for other clients. Contributors, editors and admins can do this.
2. Start the agent and sign in to Informer from there. In Claude Code, type `/mcp`. A page opens here: check who asks, then choose **Allow**. Without `https` or a browser, use **Create token** instead.
3. Ask the agent: “Read the Welcome document in Informer and propose a clearer first paragraph.”
4. A number appears next to **Reviews**. Open the review to see the change. A square mark means an agent made it, a round one means a person.
5. Not right yet? Write what you want under **Comments** and ask the agent to read them. When it is right, choose **Merge into main**.

## Publish a site and keep a version

1. Go to [Settings, Site](#/settings/site), turn on **Public** next to `main` and choose **Publish**. Everyone who can reach the server can now read `main` without signing in.
2. Open the address that ends in `/docs` to see the site.
3. Back in the settings, under **Versions**, type `1.0` and choose **Save main as a version**.
4. Change a document on `main`. The site shows the new text, and `/docs/@1.0` still shows the old one.
5. To take the site down, turn off **Public** next to `main` and every other public branch.
6. To show a branch that is not merged yet, turn on **Public** next to it. **Preview** shows its pages first.
7. To host the site without Informer, type its address under **Static site**. **Export static site** downloads the files, and **Deploy static site** pushes them to a git branch that GitHub Pages can show.

## Give the published site your look

1. As an admin, go to [Settings, Preview](#/settings/preview). The sample at the top shows the site as it would look.
2. Under **Logo and name**, choose **Choose file** next to **Logo** and pick an image.
3. Under **Colors**, pick a **Color scheme**. Choose **Dark** below the sample to see the other mode.
4. Under **Bars**, set **Top bar** to the whole window and add a line under **Links in the top bar**, such as `Blog https://example.com/blog`.
5. Choose **Save**, then **Open preview**. Visitors see the new look at once if the site is published.

## Change the sidebar

1. As an admin, go to [Settings, Sidebar](#/settings/sidebar). The sidebar next to the page changes while you try things.
2. Under **Colors**, pick a **Background**. Text and lines change to what can be read on it. **Reset** brings a color back.
3. Under **Entries**, clear what you do not need and move the rest with the arrows.
4. Add addresses your team needs often under **Own links**, one per line.
5. Choose **Save**. Everyone gets the new sidebar.
