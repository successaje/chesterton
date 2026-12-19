# Bitbucket merge check

`apps/bitbucket` is a small companion Forge app. On every push to a pull request, and again at merge time, it checks the pull request against the repository's fences and blocks or warns.

It is a separate app because Forge can't combine Jira (site) scopes and Bitbucket (workspace) scopes in one app.

## How it works

1. Reads the pull request: target commit, description and repository name.
2. Reads `.chesterton/fences.json` **from the target branch**. Reading it from the source branch would let a pull request delete a fence and pass its own check.
3. Reads the pull request diff and runs every guard:

   | Guard | Trips when the pull request… |
   |---|---|
   | `removal` | removes a line matching a pattern (moved or re-indented lines don't count) |
   | `addition` | adds a line matching a pattern |
   | `dependency` | adds a dependency (npm, PyPI, Go, Cargo, Bundler, Maven). Version bumps don't count |
   | `path` | changes, adds, deletes or renames a file matching a glob |

4. Returns the verdict:
   - **Blocked**: a `block` guard tripped on a standing or under-review fence. The message names the fence, says why it exists, and explains how to override.
   - **Passed with a warning**: only `warn` guards tripped, or a block was overridden.
   - **Passed**: nothing touched, or only fences that are *safe to remove*.

## Overrides

Sometimes going ahead is right. Add a line to the pull request description:

```text
chesterton-override: FENCE-1 Only the sandbox payment provider is affected
```

The block becomes a warning and the reason is shown in the check result. A reason is required: `chesterton-override: FENCE-1` alone does nothing.

## Set up

1. **Export the fences.** In Jira, open **Chesterton settings → Fences as code**, enter the repository (for example `acme/checkout`) and click **Export**. Commit the file as `.chesterton/fences.json`. Re-export whenever fences change. The file holds only keys, titles, reasons, statuses and guards.
2. **Deploy the app:**

   ```bash
   cd apps/bitbucket
   npm install
   npx forge register
   npx forge deploy -e development
   npx forge install --product bitbucket
   ```

3. **Turn it on.** A workspace admin enables **Custom merge checks** in workspace settings, then turns on **Chesterton fences** for the repository, project or workspace, with a branch pattern (for example `main`). Make it **Required** to enforce blocks.

   > **Plans.** On Bitbucket **Free** you can add the check to a single repository, and it runs on every pull request as a *recommended* check: it shows the block and the reason, but doesn't stop the merge. Making it **Required**, and adding it at the project or workspace level, needs **Premium**. This was checked on a live Free workspace, `chesterton-demo/shop`, in December 2026.

## Example result

> ✖ Chesterton: Removing "withRetry" in src/checkout/payment.ts breaks FENCE-1 "Keep the payment retry loop". Why it exists: INC-231: a single failed call to the payment provider dropped 4% of orders. To go ahead, ask the owner or add "chesterton-override: FENCE-1 <reason>" to the description.

## Tests

`test/bitbucket.test.ts` runs the whole check against a fake Bitbucket API: blocking, overrides, a missing file, a corrupt file (fails closed), a pull request that edits the fences file, and rejection of unsafe ids and hashes.
