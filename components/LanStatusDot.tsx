import React, { useState, useRef, useEffect } from 'react';
import { Wifi, WifiOff, Server, RefreshCw, X } from 'lucide-react';
import { useSync } from '../contexts/SyncContext';

const LanStatusDot: React.FC = () => {
    const { status, config, disconnect, connectError } = useSync();
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    // Close on outside click
    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
        };
        if (open) document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, [open]);

    const dotStyle = {
        CONNECTED: config.mode === 'HOST'
            ? 'bg-blue-500 shadow-blue-400/50'
            : 'bg-emerald-500 shadow-emerald-400/50',
        SYNCING: 'bg-amber-400 shadow-amber-400/50',
        DISCONNECTED: 'bg-slate-400',
        OFFLINE: 'bg-slate-400',
    }[status] ?? 'bg-slate-400';

    const label = {
        CONNECTED: config.mode === 'HOST' ? `Host (${config.hostIp})` : `Client → ${config.hostIp}`,
        SYNCING: 'Syncing…',
        DISCONNECTED: 'Disconnected',
        OFFLINE: 'Offline Mode',
    }[status] ?? 'Offline';

    const Icon = status === 'CONNECTED'
        ? (config.mode === 'HOST' ? Server : Wifi)
        : status === 'SYNCING' ? RefreshCw : WifiOff;

    return (
        <div ref={ref} className="relative flex items-center">
            <button
                onClick={() => setOpen(o => !o)}
                title={`LAN Sync: ${label}`}
                className="flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
                {/* Dot */}
                <span className={`w-2.5 h-2.5 rounded-full shadow-md flex-shrink-0 ${dotStyle} ${status === 'CONNECTED' ? 'animate-pulse' : ''}`} />
                <Icon
                    size={14}
                    className={`${status === 'SYNCING' ? 'animate-spin' : ''} text-slate-500 dark:text-slate-400`}
                />
            </button>

            {open && (
                <div className="absolute right-0 top-full mt-2 w-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 p-4 animate-in fade-in slide-in-from-top-2 duration-150">
                    <div className="flex items-start justify-between mb-3">
                        <div>
                            <p className="text-sm font-bold text-slate-800 dark:text-white">LAN Sync</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{label}</p>
                        </div>
                        <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                            <X size={14} />
                        </button>
                    </div>

                    {connectError && (
                        <div className="mb-3 p-2 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg text-xs text-red-600 dark:text-red-400">
                            {connectError}
                        </div>
                    )}

                    <div className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
                        <div className="flex justify-between">
                            <span>Mode</span><span className="font-medium text-slate-800 dark:text-white">{config.mode}</span>
                        </div>
                        {config.hostIp && (
                            <div className="flex justify-between">
                                <span>Host IP</span><span className="font-mono text-slate-800 dark:text-white">{config.hostIp}:{config.port}</span>
                            </div>
                        )}
                        <div className="flex justify-between">
                            <span>Status</span>
                            <span className={`font-semibold ${status === 'CONNECTED' ? 'text-emerald-600' : status === 'SYNCING' ? 'text-amber-500' : 'text-slate-500'}`}>
                                {status}
                            </span>
                        </div>
                    </div>

                    {(status === 'CONNECTED' || status === 'SYNCING') && config.mode !== 'OFFLINE' && (
                        <button
                            onClick={() => { disconnect(); setOpen(false); }}
                            className="mt-3 w-full py-2 text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-900/50 border border-red-200 dark:border-red-800 rounded-lg transition-colors"
                        >
                            Disconnect
                        </button>
                    )}

                    <a
                        href="#/lan-sync"
                        onClick={() => setOpen(false)}
                        className="mt-2 block text-center text-xs text-blue-600 dark:text-blue-400 hover:underline"
                    >
                        Open LAN Sync Settings →
                    </a>
                </div>
            )}
        </div>
    );
};

export default LanStatusDot;
