import React from 'react';

// ── Shimmer base ───────────────────────────────────────────────────────────
const Shimmer: React.FC<{ className?: string }> = ({ className = '' }) => (
    <div className={`animate-pulse bg-slate-200 dark:bg-slate-700 rounded ${className}`} />
);

// ── Stats Card skeleton ────────────────────────────────────────────────────
export const SkeletonCard: React.FC<{ count?: number }> = ({ count = 4 }) => (
    <div className={`grid gap-4 grid-cols-2 md:grid-cols-${Math.min(count, 4)}`}>
        {Array.from({ length: count }).map((_, i) => (
            <div key={i} className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 space-y-3 shadow-sm">
                <div className="flex items-center justify-between">
                    <Shimmer className="h-3 w-24" />
                    <Shimmer className="h-8 w-8 rounded-lg" />
                </div>
                <Shimmer className="h-8 w-20" />
                <Shimmer className="h-3 w-32" />
            </div>
        ))}
    </div>
);

// ── Table Row skeleton ─────────────────────────────────────────────────────
export const SkeletonRow: React.FC<{ count?: number; cols?: number }> = ({ count = 6, cols = 6 }) => (
    <div className="space-y-2">
        {Array.from({ length: count }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-4 py-3 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-lg">
                {Array.from({ length: cols }).map((_, j) => (
                    <Shimmer key={j} className={`h-4 flex-1 ${j === 0 ? 'max-w-[120px]' : j === cols - 1 ? 'max-w-[80px]' : ''}`} />
                ))}
            </div>
        ))}
    </div>
);

// ── Full page skeleton (used as Suspense fallback) ─────────────────────────
export const SkeletonPage: React.FC = () => (
    <div className="space-y-6 p-8 animate-in fade-in duration-300">
        <div className="flex items-end justify-between">
            <div className="space-y-2">
                <Shimmer className="h-8 w-48" />
                <Shimmer className="h-4 w-64" />
            </div>
            <Shimmer className="h-10 w-28 rounded-xl" />
        </div>
        <SkeletonCard count={4} />
        <SkeletonRow count={8} />
    </div>
);

export default SkeletonPage;
