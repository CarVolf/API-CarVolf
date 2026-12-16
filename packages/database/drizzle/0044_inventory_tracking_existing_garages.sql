-- Track Stock Quantity (garage_setting "inventory") is off by default. Garages that were already
-- counting stock before this setting existed keep counting: any garage with ledger rows or a
-- non-zero level gets trackQuantity = true. A setting the garage has already saved is left alone.
INSERT INTO "garage_setting" ("garage_id", "key", "value")
SELECT g.id, 'inventory', '{"trackQuantity": true}'::jsonb
FROM "garage" g
WHERE EXISTS (SELECT 1 FROM "stock_movement" m WHERE m.garage_id = g.id)
   OR EXISTS (SELECT 1 FROM "stock_level" l WHERE l.garage_id = g.id AND (l.on_hand <> 0 OR l.reserved <> 0))
ON CONFLICT ("garage_id", "key") DO NOTHING;
