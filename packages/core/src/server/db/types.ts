import type { Db } from "./index";

/** A transaction handle from db.transaction(); accepted anywhere a Db is. */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type DbOrTx = Db | Tx;
