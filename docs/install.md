# Install and configure

## Requirements

- An Atlassian Cloud site with Jira where you can install apps. A free [developer site](https://go.atlassian.com/cloud-dev) works.
- Node.js **22.23+** or **24.22+** (the Forge CLI 16 requirement). `.nvmrc` pins 24.22.
- For the Bitbucket merge check: a Bitbucket Cloud workspace where you are an admin.

## 1. Build

```bash
git clone https://github.com/successaje/chesterton.git
cd chesterton
npm install
npm --prefix static/app install
npm --prefix static/app run build
npm test
```

## 2. Deploy to Jira

```bash
npx forge login                 # uses your Atlassian API token
npx forge register              # writes your app id into manifest.yml
npx forge deploy -e development
npx forge install --product jira --site your-site.atlassian.net
```

On install, Chesterton creates its Forge SQL tables. No other configuration is needed.

## 3. First steps in Jira

| Where | What you'll see |
|---|---|
| Any work item → apps button → **Chesterton** | The panel: fences guarding the work item, contradictions, "Record a decision" |
| **Apps → Chesterton** | Decision Weather and the fence registry |
| **Jira settings → Apps → Chesterton settings** | Comment behaviour, demo data, fences-as-code export, agent setup |
| **Rovo chat → Agents → Chesterton** | Ask why something exists, check a plan, record a decision |

## 4. Settings

| Setting | Default | Effect |
|---|---|---|
| Warn on new work items | On | Comments when a new work item looks like it goes against a fence |
| Announce when a fence wakes up | On | Comments on linked work items when a fence goes under review or becomes safe to remove |
| How sure before commenting | 60% | Matches below this are shown in the panel but don't produce a comment |

## 5. Optional extras

- Coding agents over MCP: [mcp.md](mcp.md)
- Bitbucket merge check: [bitbucket.md](bitbucket.md)
- Teamwork Graph checks: [teamwork-graph.md](teamwork-graph.md)

## Sharing an install link

For a production install link (used for the Codegeist submission):

```bash
npx forge deploy -e production
```

Then go to the [Developer console](https://developer.atlassian.com/console/myapps/) → Chesterton → **Distribution**, turn on sharing, and copy the installation link.

## Uninstall

Uninstalling from **Manage apps** removes the app. Forge deletes its SQL and KVS data according to the platform's retention policy.
