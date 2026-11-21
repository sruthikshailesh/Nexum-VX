# ShopSphere demo dataset

Synthetic e-commerce project data for NEXUM. Every record is invented; names, dates and events do
not refer to a real company. The dataset has 23 records: 2 documents, 3 meetings, 6 issues,
4 tasks, 4 pull requests and 4 commits.

| File              | Records                                                          |
| ----------------- | ---------------------------------------------------------------- |
| `architecture.md` | ARCH-001, ARCH-002                                               |
| `meetings.md`     | MEETING-001, MEETING-002, MEETING-003                            |
| `issues.csv`      | ISSUE-001, ISSUE-002, ISSUE-005, ISSUE-007, ISSUE-009, ISSUE-011 |
| `tasks.csv`       | TASK-007, TASK-009, TASK-010, TASK-013                           |
| `prs.json`        | PR-003, PR-005, PR-008, PR-010                                   |
| `commits.json`    | COMMIT-003, COMMIT-005, COMMIT-008, COMMIT-009                   |

## Planted scenarios (for detection in Phase 4)

1. **Outdated doc** — ARCH-001 states that Elasticsearch is part of the architecture and powers
   product search, while MEETING-002, ISSUE-005, PR-005 and COMMIT-005 show it was removed. The
   removal's deployment is not evidenced by any record, so deployment must not be claimed.
2. **Owner mismatch** — ISSUE-007 is owned by Ravi, while the task that fixes it, TASK-007, is owned
   by Karthik.
3. **Blocked dependency** — TASK-009 is blocked by TASK-010 (webhook signature verification).
4. **Undocumented rationale** — COMMIT-009 and PR-008 change payment validation, but no record
   explains why. MEETING-003 discusses the webhook work and is silent on the validation change.
5. **Incomplete work** — ISSUE-009 is open and PR-008 is open and marked WIP, so the Stripe webhook
   cannot be confirmed as complete.

## Conventions

- Records reference each other by ID in their body text, for example "tracked in ISSUE-005".
- Markdown records use `## REF-ID: Title` headings followed by `Status:`, `Owner:` and `Date:` lines.
- CSV records use the columns `ref_id,title,body,status,owner,date,blocked_by`.
- JSON records follow the pull request and commit shapes used by the demo seed module.
