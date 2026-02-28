import React, { useEffect, useState, useCallback } from 'react';
import { Command } from 'cmdk';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import {
    LayoutDashboard, Calendar, FileText, BookOpen, ClipboardCheck,
    Clock, BarChart3, Receipt, Users, Scale, Activity, FileSpreadsheet,
    Network, Settings, ArrowRight, Search, Building2, AlertCircle,
    BarChart2, PieChart,
} from 'lucide-react';

interface CommandPaletteProps {
    open: boolean;
    onClose: () => void;
}

const PAGES = [
    { label: 'Dashboard', path: '/', icon: LayoutDashboard },
    { label: 'Calendar', path: '/calendar', icon: Calendar },
    { label: 'Notices', path: '/notices', icon: FileText },
    { label: 'Reference Library', path: '/references', icon: BookOpen },
    { label: 'Status Tracker', path: '/client-status', icon: ClipboardCheck },
    { label: 'Time Sheet', path: '/timesheets', icon: Clock },
    { label: 'Returns', path: '/returns', icon: BarChart3 },
    { label: 'Billing', path: '/billing', icon: Receipt },
    { label: 'Taxpayers', path: '/taxpayers', icon: Users },
    { label: 'Reconciliation', path: '/reconciliation', icon: Scale },
    { label: 'Audit Logs', path: '/audit-logs', icon: Activity },
    { label: 'Reports', path: '/reports', icon: FileSpreadsheet },
    { label: 'LAN Sync', path: '/lan-sync', icon: Network },
    { label: 'Admin Panel', path: '/admin', icon: Settings },
];

const REPORT_LINKS = [
    { label: 'Custom Report Builder', path: '/reports?tab=custom', icon: BarChart2 },
    { label: 'Management Summary', path: '/reports?tab=mgmt', icon: PieChart },
    { label: 'Debtor Ageing Report', path: '/reports?tab=ageing', icon: AlertCircle },
];

const CommandPalette: React.FC<CommandPaletteProps> = ({ open, onClose }) => {
    const navigate = useNavigate();
    const [query, setQuery] = useState('');

    // Live queries
    const notices = useLiveQuery(
        () => db.notices.orderBy('id').reverse().limit(12).toArray(),
        [], []
    );
    const taxpayers = useLiveQuery(
        () => db.taxpayers.orderBy('tradeName').limit(12).toArray(),
        [], []
    );
    const invoices = useLiveQuery(
        () => db.invoices.orderBy('id').reverse().limit(12).toArray(),
        [], []
    );

    // Reset query when closed
    useEffect(() => { if (!open) setQuery(''); }, [open]);

    const go = useCallback((path: string) => {
        navigate(path);
        onClose();
    }, [navigate, onClose]);

    if (!open) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh]">
            {/* Backdrop */}
            <div
                className="absolute inset-0 bg-black/40 backdrop-blur-sm animate-in fade-in duration-150"
                onClick={onClose}
            />

            {/* Panel */}
            <div className="relative w-full max-w-xl mx-4 animate-in fade-in slide-in-from-top-4 duration-200">
                <Command
                    className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden"
                    shouldFilter
                    filter={(value, search) => {
                        if (value.toLowerCase().includes(search.toLowerCase())) return 1;
                        return 0;
                    }}
                >
                    {/* Search Input */}
                    <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-slate-700">
                        <Search size={18} className="text-slate-400 flex-shrink-0" />
                        <Command.Input
                            autoFocus
                            value={query}
                            onValueChange={setQuery}
                            placeholder="Search pages, notices, taxpayers, invoices…"
                            className="flex-1 bg-transparent text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 outline-none"
                        />
                        <kbd className="text-xs text-slate-400 border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5 font-mono">Esc</kbd>
                    </div>

                    {/* Results */}
                    <Command.List className="max-h-[420px] overflow-y-auto px-2 py-2">
                        <Command.Empty className="py-10 text-center text-sm text-slate-400">
                            No results found for &ldquo;{query}&rdquo;
                        </Command.Empty>

                        {/* Pages */}
                        <Command.Group heading="Navigation" className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:text-slate-400 [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider">
                            {PAGES.map(p => {
                                const Icon = p.icon;
                                return (
                                    <Command.Item
                                        key={p.path}
                                        value={`page-${p.label}`}
                                        onSelect={() => go(p.path)}
                                        className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-slate-700 dark:text-slate-200 cursor-pointer data-[selected=true]:bg-blue-50 dark:data-[selected=true]:bg-blue-950/50 data-[selected=true]:text-blue-700 dark:data-[selected=true]:text-blue-300 transition-colors"
                                    >
                                        <Icon size={16} className="text-slate-400 data-[selected=true]:text-blue-500 flex-shrink-0" />
                                        {p.label}
                                        <ArrowRight size={12} className="ml-auto text-slate-300" />
                                    </Command.Item>
                                );
                            })}
                        </Command.Group>

                        {/* Reports */}
                        <Command.Group heading="Reports" className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:text-slate-400 [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider mt-1">
                            {REPORT_LINKS.map(r => {
                                const Icon = r.icon;
                                return (
                                    <Command.Item
                                        key={r.path}
                                        value={`report-${r.label}`}
                                        onSelect={() => go(r.path)}
                                        className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-slate-700 dark:text-slate-200 cursor-pointer data-[selected=true]:bg-blue-50 dark:data-[selected=true]:bg-blue-950/50 data-[selected=true]:text-blue-700 dark:data-[selected=true]:text-blue-300 transition-colors"
                                    >
                                        <Icon size={16} className="text-purple-400 flex-shrink-0" />
                                        {r.label}
                                        <ArrowRight size={12} className="ml-auto text-slate-300" />
                                    </Command.Item>
                                );
                            })}
                        </Command.Group>

                        {/* Notices */}
                        {notices && notices.length > 0 && (
                            <Command.Group heading="Notices" className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:text-slate-400 [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider mt-1">
                                {notices.map(n => (
                                    <Command.Item
                                        key={n.id}
                                        value={`notice-${n.noticeNumber}-${n.gstin}-${n.arn || ''}`}
                                        onSelect={() => go(`/notices/${n.id}`)}
                                        className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-slate-700 dark:text-slate-200 cursor-pointer data-[selected=true]:bg-blue-50 dark:data-[selected=true]:bg-blue-950/50 data-[selected=true]:text-blue-700 dark:data-[selected=true]:text-blue-300 transition-colors"
                                    >
                                        <FileText size={15} className="text-blue-400 flex-shrink-0" />
                                        <span className="flex-1 truncate">
                                            <span className="font-medium">{n.noticeNumber}</span>
                                            <span className="ml-2 text-xs text-slate-400">{n.gstin}</span>
                                        </span>
                                        <span className="text-xs text-slate-400 flex-shrink-0">{n.status}</span>
                                    </Command.Item>
                                ))}
                            </Command.Group>
                        )}

                        {/* Taxpayers */}
                        {taxpayers && taxpayers.length > 0 && (
                            <Command.Group heading="Taxpayers" className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:text-slate-400 [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider mt-1">
                                {taxpayers.map(t => (
                                    <Command.Item
                                        key={t.id}
                                        value={`taxpayer-${t.tradeName}-${t.gstin}`}
                                        onSelect={() => go(`/taxpayers/${t.id}`)}
                                        className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-slate-700 dark:text-slate-200 cursor-pointer data-[selected=true]:bg-blue-50 dark:data-[selected=true]:bg-blue-950/50 data-[selected=true]:text-blue-700 dark:data-[selected=true]:text-blue-300 transition-colors"
                                    >
                                        <Building2 size={15} className="text-emerald-400 flex-shrink-0" />
                                        <span className="flex-1 truncate">
                                            <span className="font-medium">{t.tradeName}</span>
                                        </span>
                                        <span className="font-mono text-xs text-slate-400 flex-shrink-0">{t.gstin}</span>
                                    </Command.Item>
                                ))}
                            </Command.Group>
                        )}

                        {/* Invoices */}
                        {invoices && invoices.length > 0 && (
                            <Command.Group heading="Billing / Invoices" className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:text-slate-400 [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider mt-1">
                                {invoices.map(inv => (
                                    <Command.Item
                                        key={inv.id}
                                        value={`invoice-${inv.invoiceNumber}-${inv.taxpayerName || inv.gstin}`}
                                        onSelect={() => go(`/billing`)}
                                        className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-slate-700 dark:text-slate-200 cursor-pointer data-[selected=true]:bg-blue-50 dark:data-[selected=true]:bg-blue-950/50 data-[selected=true]:text-blue-700 dark:data-[selected=true]:text-blue-300 transition-colors"
                                    >
                                        <Receipt size={15} className="text-amber-400 flex-shrink-0" />
                                        <span className="flex-1 truncate">
                                            <span className="font-medium">{inv.invoiceNumber}</span>
                                            <span className="ml-2 text-xs text-slate-400">{inv.taxpayerName}</span>
                                        </span>
                                        <span className={`text-xs flex-shrink-0 ${inv.status === 'Paid' ? 'text-emerald-500' : 'text-amber-500'}`}>{inv.status}</span>
                                    </Command.Item>
                                ))}
                            </Command.Group>
                        )}
                    </Command.List>

                    {/* Footer hint */}
                    <div className="flex items-center gap-4 px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-400">
                        <span><kbd className="font-mono border border-slate-200 dark:border-slate-700 rounded px-1">↑↓</kbd> navigate</span>
                        <span><kbd className="font-mono border border-slate-200 dark:border-slate-700 rounded px-1">↵</kbd> open</span>
                        <span><kbd className="font-mono border border-slate-200 dark:border-slate-700 rounded px-1">Esc</kbd> close</span>
                    </div>
                </Command>
            </div>
        </div>
    );
};

export default CommandPalette;
