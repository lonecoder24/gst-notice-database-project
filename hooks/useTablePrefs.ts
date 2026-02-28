import { useState, useCallback } from 'react';

/**
 * Manages which table columns are visible.
 * Preferences are persisted to localStorage under `tablePrefs_${tableKey}`.
 */
function useTablePrefs(tableKey: string, defaultColumns: string[]) {
    const storageKey = `tablePrefs_${tableKey}`;

    const [visible, setVisible] = useState<Set<string>>(() => {
        try {
            const stored = localStorage.getItem(storageKey);
            if (stored) {
                const parsed: string[] = JSON.parse(stored);
                return new Set(parsed);
            }
        } catch { /* ignore */ }
        return new Set(defaultColumns);
    });

    const toggle = useCallback((key: string) => {
        setVisible(prev => {
            const next = new Set(prev);
            if (next.has(key)) {
                next.delete(key);
            } else {
                next.add(key);
            }
            localStorage.setItem(storageKey, JSON.stringify([...next]));
            return next;
        });
    }, [storageKey]);

    const reset = useCallback(() => {
        const def = new Set(defaultColumns);
        setVisible(def);
        localStorage.setItem(storageKey, JSON.stringify(defaultColumns));
    }, [storageKey, defaultColumns]);

    return { visible, toggle, reset };
}

export default useTablePrefs;
