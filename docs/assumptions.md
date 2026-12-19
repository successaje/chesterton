# Assumptions and the compiler

An assumption is a sentence that must stay true for a decision to hold. Chesterton tries to check each one automatically and is honest when it can't.

## Tiers

| Tier | Badge | Meaning |
|---|---|---|
| `auto` | 🟢 Checked automatically | Chesterton has a check it can run itself |
| `source` | 🟡 Needs a data source | The truth lives outside Atlassian (finance data, contracts, metrics). A person confirms on a cadence |
| `manual` | ⚪ Confirmed by a person | Judgement. A named person is asked every N days (30 by default) |

## Checks

| Check | Example sentence | What runs |
|---|---|---|
| `jql_count` | "Fewer than 3 mobile clients" | `POST /rest/api/3/search/approximate-count` with your JQL, compared with `<`, `<=`, `>`, `>=`, `==` or `!=` |
| `issue_status` | "PAY-88, the provider's timeout bug, is not fixed yet" | The work item's status category: open (not Done) or done |
| `issue_exists` | "SHOP-12 exists" | The work item can be read |
| `user_active` | "Lee still owns the refunds policy" | The Atlassian account is still active |
| `date` | "Until 2027-03-31" | Today is before or after the date |
| `graph` | "Team Payments owns checkout-service" | A persisted Teamwork Graph query returns rows. See [teamwork-graph.md](teamwork-graph.md) |

## The compiler

`compileAssumption` (in `src/core/compile.ts`) reads the sentence and proposes a tier, a role and a check. Its rules, in order:

1. **A work item key** (`INC-231`): `issue_status`, or `issue_exists` for "exists".
2. **A date** ("until 2027-03-31", "before 31 March 2027"): `date`.
3. **A person** (an @mention, "still on the team", "still leads"): `user_active`.
4. **Ownership** ("X owns Y"): the `team_owns_component` graph query.
5. **Data that lives elsewhere** (contracts, revenue, fraud rate, compliance, metrics): the `source` tier, confirmed every 30 days.
6. **A count** ("fewer than 5", "at most", "no open P1 incidents in SHOP"): `jql_count`, using `project = KEY` when a project is named. Otherwise it asks you for the JQL.
7. **Anything else**: `manual`. Where it can, it offers a measurable **stand-in** (for "the team has capacity", count the team's open work).

The wizard shows the proposal as you type. When a field is missing (usually the JQL), you fill it in on the proposal card, and the check runs **right now** so you can see "3 work items match (needs < 5) ✓" before you save.

## Roles

- **Reason**: why the fence exists. When every reason is broken, the fence is **safe to remove**.
- **Condition**: must stay true. When any condition breaks, the fence goes **under review**.

The compiler guesses the role from the wording ("because", "as long as", "until", "while") and you can change it.

## Writing good assumptions

- Prefer something you can count: "fewer than 3 mobile clients" beats "not many clients".
- Point at the root cause, not the incident: "PAY-88, the provider's timeout bug, is not fixed yet" keeps the fence up until the cause is gone. An incident ticket closes as soon as the fire is out, which says nothing about whether the fix is still needed.
- Give every fence at least one reason. Without one it can never become safe to remove.
- For judgement calls, name the person who should be asked and pick a cadence that matches how fast things change.
