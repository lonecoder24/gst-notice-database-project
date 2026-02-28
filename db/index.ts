/**
 * db/index.ts — barrel export
 * Re-exports the db singleton and all public helpers from the root db.ts.
 * Consumers import from '../db' (unchanged) — this barrel is the future home
 * for schema.ts / seed.ts / notifications.ts sub-modules (Step 6 of structural refactor).
 */
export { db, GSTDatabase, seedDatabase, seedReferenceLibrary, checkAndGenerateNotifications } from '../db';
