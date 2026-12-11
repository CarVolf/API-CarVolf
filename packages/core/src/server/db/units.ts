import "server-only";
import { db } from "./index";
import { createUnitRunner } from "./unit-of-work";

/**
 * The app's unit-of-work runners, on its own database (ADR 0002 §3.1). Business code calls these;
 * tests build their own with createUnitRunner(testDb). Separate from unit-of-work.ts because
 * server/db/index.ts imports that file.
 */
export const { runForGarage, runForPlatform } = createUnitRunner(db);
export { BusyError, UnitOfWorkError, type PlatformUnitOfWork, type UnitOfWork, type UnitOptions } from "./unit-of-work";
