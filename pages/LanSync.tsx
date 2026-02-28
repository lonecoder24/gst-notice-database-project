import React, { useState } from 'react';
import { useSync } from '../contexts/SyncContext';
import { Wifi, Server, Plug, Network, Copy, Check, RefreshCw, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { db } from '../db';
import { generateAccessKey } from '../utils/security';

const LanSync: React.FC = () => {
    const { config, setSyncConfig, status: syncStatus, startHost, stopHost, lastSyncTime, disconnect, connectError } = useSync();
    const [showKey, setShowKey] = useState(false);
    const [copied, setCopied] = useState(false);
    const [regenerating, setRegenerating] = useState(false);

    const copyKey = () => {
        if (!config.accessKey) return;
        navigator.clipboard.writeText(config.accessKey).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        });
    };

    const regenerateKey = async () => {
        if (!window.confirm('Regenerating the access key will disconnect all clients. Continue?')) return;
        setRegenerating(true);
        try {
            const newKey = generateAccessKey();
            const existing = await db.appConfig.get({ key: 'lan_access_key' });
            if (existing?.id) {
                await db.appConfig.update(existing.id, { value: newKey });
            } else {
                await db.appConfig.add({ key: 'lan_access_key', value: newKey });
            }
            setSyncConfig({ ...config, accessKey: newKey, mode: 'OFFLINE' });
            await stopHost();
        } finally {
            setRegenerating(false);
        }
    };

    const isHosting = config.mode === 'HOST';
    const isClient = config.mode === 'CLIENT';
    const isConnected = syncStatus === 'CONNECTED' || syncStatus === 'SYNCING';

    const statusColor = isConnected ? 'bg-green-50 border-green-200 text-green-800'
        : isHosting ? 'bg-purple-50 border-purple-200 text-purple-800'
            : 'bg-slate-50 border-slate-200 text-slate-500';

    const iconBg = isConnected ? 'bg-green-200 text-green-700'
        : isHosting ? 'bg-purple-200 text-purple-700'
            : 'bg-slate-200 text-slate-400';

    return (
        <div className="max-w-7xl mx-auto space-y-6 pb-12">
            <div className="flex items-center gap-4 mb-6">
                <div className="p-3 bg-slate-900 text-white rounded-2xl shadow-xl">
                    <Network size={32} />
                </div>
                <div>
                    <h2 className="text-3xl font-black text-slate-800 tracking-tight">LAN Synchronization</h2>
                    <p className="text-slate-500 font-bold uppercase text-[10px] tracking-widest">Connect devices on local network</p>
                </div>
            </div>

            {connectError && (
                <div className="flex items-center gap-3 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl text-sm font-medium">
                    <AlertCircle size={18} className="shrink-0" />
                    {connectError}
                </div>
            )}

            <div className="animate-in fade-in slide-in-from-right-4 duration-300 grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Network Status */}
                <div>
                    <h3 className="font-black text-slate-800 text-xl mb-6 flex items-center gap-3">
                        <Network className="text-blue-600" /> Network Status
                    </h3>
                    <div className={`p-6 rounded-3xl border-2 flex flex-col items-center justify-center text-center gap-4 h-64 ${statusColor}`}>
                        <div className={`p-4 rounded-full ${iconBg}`}>
                            <Wifi size={48} />
                        </div>
                        <div>
                            <h4 className="text-2xl font-black">
                                {isHosting ? 'HOSTING' : syncStatus}
                            </h4>
                            <p className="text-sm font-medium opacity-80">
                                {isHosting
                                    ? `Serving at ${config.hostIp}:${config.port}`
                                    : isClient
                                        ? `Connected to ${config.hostIp}`
                                        : 'Offline Mode'}
                            </p>
                        </div>
                        {lastSyncTime && (
                            <p className="text-xs font-bold uppercase tracking-wider bg-white/50 px-3 py-1 rounded-full">
                                Last Sync: {new Date(lastSyncTime).toLocaleTimeString()}
                            </p>
                        )}
                    </div>
                </div>

                <div className="space-y-6">
                    {/* Access Key */}
                    <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
                        <h4 className="font-bold text-slate-800 mb-1 text-sm uppercase tracking-wide">Access Key</h4>
                        <p className="text-xs text-slate-500 mb-3">Share this key with clients. Keep it secret — it authenticates all sync traffic.</p>
                        <div className="flex items-center gap-2">
                            <div className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono text-xs text-slate-700 truncate select-all">
                                {showKey ? (config.accessKey || '—') : '●'.repeat(32)}
                            </div>
                            <button onClick={() => setShowKey(v => !v)} className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors">
                                {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                            <button onClick={copyKey} className="p-2 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-blue-50 transition-colors">
                                {copied ? <Check size={16} className="text-green-500" /> : <Copy size={16} />}
                            </button>
                            <button onClick={regenerateKey} disabled={regenerating} title="Generate new key" className="p-2 text-slate-400 hover:text-amber-600 rounded-lg hover:bg-amber-50 transition-colors disabled:opacity-50">
                                <RefreshCw size={16} className={regenerating ? 'animate-spin' : ''} />
                            </button>
                        </div>
                    </div>

                    {/* Host Configuration */}
                    <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
                        <h4 className="font-bold text-slate-800 mb-4 flex items-center gap-2"><Server size={18} /> Host Configuration</h4>
                        <div className="mb-4">
                            <input
                                type="number"
                                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                                placeholder="Port (default: 4000)"
                                value={config.port || 4000}
                                onChange={e => setSyncConfig({ ...config, port: parseInt(e.target.value) })}
                                disabled={isHosting}
                            />
                        </div>
                        {isHosting ? (
                            <button onClick={stopHost} className="w-full py-3 bg-red-500 hover:bg-red-600 text-white rounded-xl font-bold shadow-lg shadow-red-200 transition-all">
                                Stop Server
                            </button>
                        ) : (
                            <button onClick={startHost} className="w-full py-3 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold shadow-lg shadow-purple-200 transition-all">
                                Start Host
                            </button>
                        )}
                    </div>

                    {/* Client Connection */}
                    <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
                        <h4 className="font-bold text-slate-800 mb-4 flex items-center gap-2"><Plug size={18} /> Client Connection</h4>
                        <div className="grid grid-cols-2 gap-3 mb-4">
                            <input
                                type="text"
                                className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                                placeholder="Host IP  e.g. 192.168.1.5"
                                value={config.hostIp || ''}
                                onChange={e => setSyncConfig({ ...config, hostIp: e.target.value })}
                                disabled={isClient}
                            />
                            <input
                                type="number"
                                className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                                placeholder="Port (4000)"
                                value={config.port || 4000}
                                onChange={e => setSyncConfig({ ...config, port: parseInt(e.target.value) })}
                                disabled={isClient}
                            />
                        </div>
                        {isClient ? (
                            <button onClick={disconnect} className="w-full py-3 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl font-bold transition-all">
                                Disconnect
                            </button>
                        ) : (
                            <button
                                onClick={() => setSyncConfig({ ...config, mode: 'CLIENT' })}
                                disabled={!config.hostIp?.trim() || !config.accessKey?.trim()}
                                className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-xl font-bold shadow-lg shadow-blue-200 transition-all"
                            >
                                Connect
                            </button>
                        )}
                        {(!config.hostIp?.trim()) && (
                            <p className="text-xs text-slate-400 mt-2 text-center">Enter the host's IP address to enable connect</p>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default LanSync;
