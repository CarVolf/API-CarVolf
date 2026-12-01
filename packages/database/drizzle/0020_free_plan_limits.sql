-- Free plan: 1 branch, 5 staff (Garage Admins not counted), 30 vehicles a month.
UPDATE "plan" SET "max_branches" = 1, "max_staff" = 5, "max_vehicles_per_month" = 30, "updated_at" = now() WHERE "code" = 'free';
