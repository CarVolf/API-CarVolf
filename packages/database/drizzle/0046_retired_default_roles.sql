-- The roles that stopped being defaults on 16 Dec 2026 (0045) become ordinary garage roles:
-- shown as Custom, renameable, and deletable once no staff hold them (deleteRole refuses while
-- anyone does). Their rights and their staff are unchanged.
UPDATE "role" SET "is_system" = false, "updated_at" = now()
WHERE "is_system" = true AND "key" IN ('service_advisor', 'qc_inspector', 'receptionist', 'store_keeper', 'accountant');
