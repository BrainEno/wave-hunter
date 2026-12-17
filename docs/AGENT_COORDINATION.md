# Multi-Agent Coordination Protocol

This protocol is designed for concurrent work by multiple Arena.ai agents or other coding agents.

## Core rule

**One Issue = one accountable owner = one isolated branch = one PR.**

An agent may work on multiple Issues only when each has a separate worktree and branch. Two agents must not edit the same working directory.

## 1. Task selection and claim

Before editing, an agent must:

1. Read `AGENTS.md`.
2. Inspect open Issues and PRs.
3. Select one Issue with acceptance criteria.
4. Check existing claims and active branches.
5. Add an Issue comment using the claim format below.
6. Wait for the maintainer or coordinator to resolve any overlapping ownership.

### Claim comment format

```markdown
## Agent Claim

- **Agent:** <stable-agent-id>
- **Issue:** #<number>
- **Branch:** agent/<agent-id>/<issue-number>-<slug>
- **Planned scope:** <short description>
- **Files/components:** <explicit paths or component names>
- **Dependencies:** <issues, PRs, or none>
- **Conflict check:** <known overlapping work or none>
- **Status:** CLAIMED
- **Started:** YYYY-MM-DD
```

A claim is not exclusive permission to modify shared infrastructure. The coordinator may reject or narrow overlapping claims.

## 2. Ownership states

Use these states in Issue comments:

- `CLAIMED` — agent owns the scoped task.
- `IN_PROGRESS` — implementation has started.
- `BLOCKED` — waiting for a decision or dependency.
- `READY_FOR_REVIEW` — PR opened and checks requested.
- `HANDED_OFF` — another named agent or maintainer accepted ownership.
- `RELEASED` — work stopped; ownership is available again.

Agents must update the state when it changes. A claim should include a planned expiry/review date for long-running work. The coordinator may release stale claims after checking with the owner.

## 3. File collision rules

- Each claim must list intended files or components.
- Shared files require explicit ownership in the Issue: API schemas, database migrations, package manifests, CI workflows, global configuration, and architecture contracts.
- If two tasks need the same shared file, split the work into sequential tasks or assign one integration owner.
- Prefer new isolated files and modules over editing central files.
- Never resolve a conflict by discarding another agent's changes without explicit maintainer approval.

## 4. Branch and worktree rules

Branch format:

`agent/<agent-id>/<issue-number>-<short-kebab-slug>`

Examples:

- `agent/arena-claude/31-opportunity-catalog`
- `agent/arena-gpt/32-source-verification`

Use a separate Git worktree or checkout for each agent. Never work on `main`. Do not force-push or rewrite published history.

## 5. Integration sequence

1. Prefer merging foundational contracts before dependent implementation.
2. Keep PRs small and independently reviewable.
3. Rebase or merge the latest base branch only in the owning agent's branch.
4. Run tests after conflict resolution.
5. A designated maintainer/integrator reviews and merges.
6. Dependent agents must refresh their branches after upstream changes.

## 6. Handoff format

```markdown
## Agent Handoff

- **Issue:** #<number>
- **Agent:** <stable-agent-id>
- **Status:** READY_FOR_REVIEW | BLOCKED | HANDED_OFF
- **PR:** #<number or URL>
- **Implemented:** <concise list>
- **Files changed:** <paths>
- **Validation:** <commands and observed results>
- **Known limitations:** <list or none>
- **Open risks:** <list or none>
- **Next action:** <specific action and owner>
```

## 7. Conflict escalation

If ownership is unclear, stop editing the overlapping area. Post an English comment describing the conflicting Issues, branches, files, and the decision needed. The maintainer decides whether to sequence, split, or reassign the work.

## 8. Arena.ai orchestration recommendation

When launching a batch of agents, give each agent a different Issue and a unique stable agent ID. Do not ask multiple agents to implement the same feature in parallel unless the task is explicitly a benchmark; benchmark branches must remain isolated and must not be merged automatically. Assign one integrator to review contracts and combine work only after independent PRs are ready.
