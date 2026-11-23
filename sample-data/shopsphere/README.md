# ShopSphere demo dataset

Synthetic e-commerce project data for NEXUM. Every record is invented; names, dates and events do
not refer to a real company. The dataset has 11 records: 1 document, 1 meeting, 3 issues,
3 tasks, 2 pull requests and 1 commit.

| File              | Records                                                          |
| ----------------- | ---------------------------------------------------------------- |
| `architecture.md` | DOC-001                                                          |
| `meetings.md`     | MEETING-002                                                      |
| `issues.csv`      | ISSUE-005, ISSUE-009, ISSUE-007                                   |
| `tasks.csv`       | TASK-009, TASK-010, TASK-007                                     |
| `prs.json`        | PR-005, PR-008                                                   |
| `commits.json`    | COMMIT-005                                                       |

## Planted scenarios (for detection in Phase 4)

1. **Outdated doc** — DOC-001 states that Elasticsearch is part of the architecture and powers
   product search, while MEETING-002, ISSUE-005, PR-005 and COMMIT-005 show it was removed. The
   removal's deployment is not evidenced by any record, so deployment must not be claimed.
2. **Owner mismatch** — ISSUE-007 is owned by Rohan, while the task that tracks it, TASK-007, is
   owned by Kavya.
3. **Blocked dependency** — TASK-009 is blocked by TASK-010 (webhook signature verification).
4. **Undocumented rationale** — PR-008 changes payment validation, but no record explains why.
5. **Incomplete work** — ISSUE-009 is open and PR-008 is a draft, so the Stripe webhook cannot be
   confirmed as complete.
6. **Verified resolution** — ISSUE-005 is closed and PR-005 is merged.

## Conventions

- Records reference each other by ID in their body text, for example "tracked in ISSUE-005".
- Markdown records use `## REF-ID: Title` headings followed by `Status:`, `Owner:` and `Date:` lines.
- CSV records use the columns `ref_id,title,body,status,owner,date,blocked_by`.
- JSON records follow the pull request and commit shapes used by the demo seed module.
