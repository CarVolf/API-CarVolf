import { config } from "dotenv";

// Load this app's env (DATABASE_URL) first; the schema and migrations live in @bms-carvolf/database.
config({ path: [".env.local", ".env"] });

export { default } from "@bms-carvolf/database/drizzle-config";
