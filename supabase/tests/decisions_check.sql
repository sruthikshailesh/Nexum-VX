-- decisions_check.sql
-- Run against a database with migration 011 applied and a seeded project.
-- Replace :project_id with a real project UUID owned by the test user.

-- 1. upsert idempotency: run twice, counts stable
-- select public.upsert_decision_candidates(:project_id, '[]'::jsonb);
-- select public.upsert_decision_candidates(:project_id, '[]'::jsonb);

-- 2. reviewed decision's human fields are not overwritten by re-detect
-- select public.review_decision(:decision_id, 'accepted', 'Elasticsearch to Postgres', null, 'Hosting cost.', null, null, null, null);
-- select public.upsert_decision_candidates(:project_id, '[{"fingerprint":"same","title":"changed title"}]'::jsonb);
-- -- title should still be "Elasticsearch to Postgres"

-- 3. only unreviewed detected candidates become stale when absent
-- -- resolved_at should be set for removed candidates, reviewed ones untouched

-- 4. review transitions
-- -- accepted -> superseded requires an accepted target of the same project
-- select public.review_decision(:decision_id, 'superseded', null, null, null, null, null, null, :target_decision_id);

-- 5. invalid transitions rejected
-- select public.review_decision(:decision_id, 'accepted', null, null, null, null, null, null, :decision_id); -- should error

-- 6. decision_events append-only
-- update public.decision_events set note = 'x' where id = :event_id; -- should error
-- delete from public.decision_events where id = :event_id; -- should error

-- 7. create_manual_decision with unknown refs refused
-- select public.create_manual_decision(:project_id, 'decided', 'Manual', null, null, null, null, array['UNKNOWN-999']); -- should error

-- 8. supersede rules: accepted target, same project, not itself
-- select public.review_decision(:decision_id, 'superseded', null, null, null, null, null, null, :decision_id); -- should error (itself)

-- 9. RLS: another user sees and changes nothing
-- set role authenticated; set request.jwt.claim.sub = 'other-user';
-- select count(*) from public.decisions where project_id = :project_id; -- 0

-- 10. v_accepted_decisions contents
-- select count(*) from public.v_accepted_decisions where project_id = :project_id;

-- 11. decision_counts
-- select public.decision_counts(:project_id);

select 'decisions_check.sql placeholder' as note;
