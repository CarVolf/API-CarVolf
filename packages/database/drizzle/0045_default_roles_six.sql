-- Default roles since 16 Dec 2026: Garage Admin, General Manager, Technician, Bodyshop Technician,
-- Inventory Manager, CCO (packages/config/src/role-templates.ts). Existing garages keep every role
-- they have, and the staff on them. This adds the three new system roles to each garage that lacks
-- one with that key, and renames the Garage Manager system role to General Manager where the
-- garage hasn't renamed it. Rights are copied from the templates as of this migration.
UPDATE "role" SET "name" = 'General Manager', "description" = 'Runs daily operations, including QC; views branches and settings.', "updated_at" = now()
WHERE "key" = 'manager' AND "is_system" = true AND "name" = 'Garage Manager';
--> statement-breakpoint
INSERT INTO "role" ("id", "garage_id", "key", "name", "description", "is_system", "permissions")
SELECT gen_random_uuid(), g."id", r."key", r."name", r."description", true, r."permissions"::jsonb
FROM "garage" g
CROSS JOIN (VALUES
  ('bodyshop_technician', 'Bodyshop Technician', 'Denting, painting and body repair on assigned job cards.', '{"job_sheets":["view","edit"],"inspections":["view","edit"],"vehicles":["view"],"inventory":["view"]}'),
  ('inventory_manager', 'Inventory Manager', 'Parts catalogue, stock, purchase orders and suppliers.', '{"inventory":["view","create","edit","export","delete"],"job_sheets":["view"],"reports":["view"]}'),
  ('cco', 'CCO', 'Customer care: check-in, job cards, estimates, customers, delivery, invoices and payments.', '{"check_in":["view","create","edit"],"inspections":["view","create","edit"],"estimates":["view","create","edit"],"rwr":["view","create","edit"],"vehicles":["view","create","edit"],"customers":["view","create","edit"],"appointments":["view","create","edit"],"pick_drop":["view","create","edit"],"leads":["view","create","edit"],"delivery":["view","create","edit"],"job_sheets":["view","create"],"invoices":["view","create","edit","export"],"payments":["view","create","edit","export"],"dashboard":["view"],"completed":["view"],"inventory":["view"],"reports":["view"]}')
) AS r("key", "name", "description", "permissions")
ON CONFLICT ("garage_id", "key") DO NOTHING;
