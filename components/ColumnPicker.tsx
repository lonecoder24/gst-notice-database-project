import React, { useState, useRef, useEffect } from 'react';
import { Columns, Check, RotateCcw } from 'lucide-react';

export interface ColumnDef {
    key: string;
    label: string;
    /** If true, cannot be hidden */
    required?: boolean;
}

interface ColumnPickerProps {
    columns: ColumnDef[];
    visible: Set<string>;
    onToggle: (key: string) => void;
    onReset: () => void;
}

const ColumnPicker: React.FC<ColumnPickerProps> = ({ columns, visible, onToggle, onReset }) => {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
        };
        if (open) document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, [open]);

    return (
        <div ref={ref} className="relative">
            <button
                onClick={() => setOpen(o => !o)}
                title="Show / hide columns"
                className={`flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg border transition-colors ${open
                        ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
            >
                <Columns size={15} />
                <span className="hidden sm:inline">Columns</span>
            </button>

            {open && (
                <div className="absolute right-0 top-full mt-2 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 p-2 animate-in fade-in slide-in-from-top-2 duration-150">
                    <div className="flex items-center justify-between px-2 py-1.5 mb-1">
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Columns</span>
                        <button
                            onClick={onReset}
                            title="Reset to defaults"
                            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                        >
                            <RotateCcw size={12} />
                        </button>
                    </div>

                    {columns.map(col => {
                        const isVisible = visible.has(col.key);
                        return (
                            <button
                                key={col.key}
                                onClick={() => !col.required && onToggle(col.key)}
                                disabled={col.required}
                                className={`w-full flex items-center justify-between px-3 py-2 text-sm rounded-lg transition-colors ${col.required
                                        ? 'opacity-50 cursor-not-allowed'
                                        : 'hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer'
                                    }`}
                            >
                                <span className={isVisible ? 'text-slate-800 dark:text-slate-100 font-medium' : 'text-slate-400 dark:text-slate-500'}>
                                    {col.label}
                                </span>
                                {isVisible && <Check size={14} className="text-blue-500 flex-shrink-0" />}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default ColumnPicker;
