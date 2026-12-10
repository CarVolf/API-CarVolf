/** Worker bindings (wrangler.jsonc). Run `pnpm cf-typegen` to regenerate full types after adding one. */
export interface Env {
  DB: D1Database;
  APP_ENV: string;
}
