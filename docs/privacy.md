# Chesterton privacy policy

_Last updated 19 December 2026_

Chesterton is an Atlassian Forge app. It **runs on Atlassian**: its code, storage and processing stay on Atlassian's Forge platform, inside your Atlassian site. Chesterton has no servers of its own and sends nothing to anyone else.

## What Chesterton stores

In your site's Forge SQL database and Forge key-value storage:

- **Fences**: the decisions your team records, with reasons, rejected alternatives, assumptions, guards, linked work item keys and status.
- **History**: a hash-chained log of what happened to each fence (created, confirmed, overridden, status changed), with the **Atlassian account ID** of the person who did it.
- **Owners**: the Atlassian account ID of each fence's owner.
- **People in checks**: if an assumption watches a person ("Lee is still on the team"), their account ID and the display name typed in.
- **Settings**: the admin's comment and threshold settings.

Chesterton doesn't store emails, passwords, tokens or work item content. It reads work item titles and descriptions when it needs to (for example, to spot a contradiction) and doesn't keep them.

## Who can see it

Fences are shared on the site, like a team decision log. Anyone who can use Chesterton on the site can read them. Work item content shown by Chesterton is read with the viewer's own permissions. See [security.md](security.md) for details.

## Bitbucket

The Bitbucket merge check reads the pull request, its diff and `.chesterton/fences.json` from the target branch. It stores nothing.

## Coding agents (MCP)

If an admin exposes Chesterton's tools over Atlassian's MCP endpoint, agents use them with the signed-in person's own Atlassian identity and permissions, through Atlassian.

## Deleting data

Uninstalling Chesterton removes its storage under Forge's data retention rules. To remove a single person's data, contact us (below) and we'll remove or anonymise their account ID from fences and history.

## Contact

Open an issue at https://github.com/successaje/chesterton/issues.
