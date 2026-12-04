-- Every garage gets each active Service Master service its live plan offers and doesn't have yet,
-- the same rule as syncGarageCopies (apps/garage/src/features/platform/masters/garage-sync.ts).
-- Until now a new garage held only the services ticked in the Add Garage wizard. Safe to run twice.
INSERT INTO "garage_service" ("id", "garage_id", "service_master_id", "name", "category", "sac_code", "price", "minutes", "tax_rate")
SELECT DISTINCT ON (g.id, sm.id) gen_random_uuid(), g.id, sm.id, sm.name, sc.name, sm.sac_code, sm.default_price, sm.default_minutes, sm.tax_rate
FROM "service_master" sm
LEFT JOIN "service_category" sc ON sc.id = sm.category_id
JOIN "garage_subscription" s ON s.status IN ('trialing', 'active', 'past_due')
JOIN "garage" g ON g.id = s.garage_id AND g.deleted_at IS NULL
WHERE sm.status = 'active'
  AND (NOT EXISTS (SELECT 1 FROM "plan_service" ps WHERE ps.plan_id = s.plan_id)
       OR EXISTS (SELECT 1 FROM "plan_service" ps WHERE ps.plan_id = s.plan_id AND ps.service_id = sm.id))
  AND NOT EXISTS (SELECT 1 FROM "garage_service" x WHERE x.garage_id = g.id AND x.service_master_id = sm.id)
ON CONFLICT DO NOTHING;
