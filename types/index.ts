/**
 * Barrel re-export — all types are still defined in ../types.ts.
 * Consumers can import from either '@/types' or '@/types/index' — identical.
 * Phase 5 of the structural refactor; individual domain subfiles will be
 * added incrementally as pages are split.
 */
export * from '../types';
