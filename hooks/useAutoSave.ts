import { useEffect, useRef, useState } from 'react';

export type AutoSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

/**
 * Watches `data` and silently calls `saveFn` after `delay` ms of inactivity.
 * Skip on first render (avoids saving the initial load state).
 *
 * @param data        - Serialisable value to watch (JSON.stringify compared)
 * @param saveFn      - Async function that persists the data
 * @param delay       - Debounce delay in ms (default 2 000)
 */
function useAutoSave<T>(
    data: T,
    saveFn: (data: T) => Promise<void>,
    delay = 2000,
): AutoSaveStatus {
    const [status, setStatus] = useState<AutoSaveStatus>('idle');
    const isFirstRender = useRef(true);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const saveFnRef = useRef(saveFn);

    // Keep saveFn ref fresh without re-triggering the effect
    useEffect(() => { saveFnRef.current = saveFn; }, [saveFn]);

    useEffect(() => {
        // Skip saving on the initial mount
        if (isFirstRender.current) {
            isFirstRender.current = false;
            return;
        }

        if (timerRef.current) clearTimeout(timerRef.current);
        setStatus('saving');

        timerRef.current = setTimeout(async () => {
            try {
                await saveFnRef.current(data);
                setStatus('saved');
                // Reset to idle after 4 s
                setTimeout(() => setStatus('idle'), 4000);
            } catch {
                setStatus('error');
                setTimeout(() => setStatus('idle'), 5000);
            }
        }, delay);

        return () => { if (timerRef.current) clearTimeout(timerRef.current); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [JSON.stringify(data), delay]);

    return status;
}

export default useAutoSave;
