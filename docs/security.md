# Security and privacy

## Where data lives

Chesterton runs entirely on Atlassian Forge:

- **Fences and history:** Forge SQL, provisioned per installation.
- **Settings:** Forge KVS.
- **No egress:** the manifest declares no external fetch domains. Nothing leaves Atlassian.

## Scopes

| Scope | Why |
|---|---|
| `read:jira-work` | Read work items for checks, contradictions and reason trails |
| `write:jira-work` | Post comments, and create demo work items when an admin asks |
| `read:jira-user` | Check that a person is still active |
| `storage:app` | Settings in KVS |
| `read:graph:issue:jira`, `read:graph:team:atlassian`, `read:graph:user:atlassian`, `read:graph:component:compass` | Teamwork Graph assumption checks, as the viewing user |

The Bitbucket companion requests only `read:pullrequest:bitbucket` and `read:repository:bitbucket`.

## Who sees what

- Resolvers and Rovo actions run with the calling user's identity, so Jira lookups made as the user respect their permissions.
- Teamwork Graph checks always run as the viewing user.
- Triggers and the nightly job run as the app, and post comments only on work items linked to or creating the event.

## Threat model highlights

| Risk | Mitigation |
|---|---|
| A pull request deletes the fence that blocks it | The merge check reads `.chesterton/fences.json` from the **target** branch |
| Path injection through event data | Bitbucket paths are built from encoded UUIDs, an integer id and a commit hash validated as hex |
| A corrupt fences file silently disables checks | The merge check **fails closed** on a file it can't parse |
| History edited to hide an override | Events are hash-chained, and the UI shows whether the chain is intact |
| Overrides with no explanation | An override needs a written reason, which is recorded |
| Noisy bot comments | Comments need a match above the admin threshold. `ignoreSelf` prevents loops |
| Bad regex in a guard | Invalid patterns are matched as literal text instead of throwing |

## Reporting a vulnerability

Please open a private security advisory on the GitHub repository rather than a public issue.
