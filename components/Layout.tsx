
import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, Navigate } from 'react-router-dom';
import {
    LayoutDashboard, FileText, Users, FileSpreadsheet, Settings, LogOut,
    Activity, Scale, Calendar, BarChart3, Clock, ClipboardCheck, Receipt,
    Plus, Moon, Sun, BookOpen, FilePlus, Home, RotateCcw, Menu, Network,
    UserPlus, ChevronDown, ChevronRight, Command,
} from 'lucide-react';

import { useAuth } from '../contexts/AuthContext';
import { checkAndGenerateNotifications } from '../db';
import NotificationCenter from './NotificationCenter';
import { UserRole } from '../types';
import CommandPalette from './CommandPalette';
import LanStatusDot from './LanStatusDot';

interface LayoutProps { children: React.ReactNode; }

// ── Nav structure ──────────────────────────────────────────────────────────
const NAV_GROUPS = [
    {
        label: 'Workspace',
        items: [
            { icon: LayoutDashboard, label: 'Dashboard', path: '/' },
            { icon: Calendar, label: 'Calendar', path: '/calendar' },
            { icon: FileText, label: 'Notices', path: '/notices' },
        ],
    },
    {
        label: 'Compliance',
        items: [
            { icon: ClipboardCheck, label: 'Status Tracker', path: '/client-status' },
            { icon: BarChart3, label: 'Returns', path: '/returns' },
            { icon: Scale, label: 'Reconciliation', path: '/reconciliation' },
        ],
    },
    {
        label: 'Practice',
        items: [
            { icon: Clock, label: 'Time Sheet', path: '/timesheets' },
            { icon: Receipt, label: 'Billing', path: '/billing' },
            { icon: Users, label: 'Taxpayers', path: '/taxpayers' },
            { icon: BookOpen, label: 'Reference Library', path: '/references' },
        ],
    },
    {
        label: 'Analytics',
        items: [
            { icon: FileSpreadsheet, label: 'Reports', path: '/reports', permission: 'view_reports' as const },
        ],
    },
    {
        label: 'System',
        adminOnly: false,
        items: [
            { icon: Activity, label: 'Audit Logs', path: '/audit-logs' },
            { icon: Network, label: 'LAN Sync', path: '/lan-sync', permission: 'manage_lan' as const },
        ],
    },
];

const Layout: React.FC<LayoutProps> = ({ children }) => {
    const location = useLocation();
    const navigate = useNavigate();
    const { user, logout, isLoading, checkPermission } = useAuth();

    const [isDarkMode, setIsDarkMode] = useState(() => localStorage.getItem('theme') === 'dark');
    const [isSidebarOpen, setIsSidebarOpen] = useState(true);
    const [showFabMenu, setShowFabMenu] = useState(false);
    const [cmdOpen, setCmdOpen] = useState(false);

    // Collapsed groups — persisted per user/session
    const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() => {
        try { return JSON.parse(localStorage.getItem('sidebarCollapsed') || '{}'); }
        catch { return {}; }
    });

    const toggleGroup = (label: string) => {
        setCollapsed(prev => {
            const next = { ...prev, [label]: !prev[label] };
            localStorage.setItem('sidebarCollapsed', JSON.stringify(next));
            return next;
        });
    };

    useEffect(() => { checkAndGenerateNotifications(); }, []);

    useEffect(() => {
        if (isDarkMode) {
            document.documentElement.classList.add('dark');
            localStorage.setItem('theme', 'dark');
        } else {
            document.documentElement.classList.remove('dark');
            localStorage.setItem('theme', 'light');
        }
    }, [isDarkMode]);

    // ── Ctrl/Cmd+K global shortcut ──────────────────────────────────────────
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
                e.preventDefault();
                setCmdOpen(o => !o);
            }
        };
        document.addEventListener('keydown', handler);
        return () => document.removeEventListener('keydown', handler);
    }, []);

    if (isLoading) return <div className="flex h-screen items-center justify-center text-slate-500 font-medium dark:text-slate-400">Loading GST Nexus...</div>;
    if (location.pathname === '/login') return <>{children}</>;
    if (!user) return <Navigate to="/login" replace />;

    const handleLogout = () => { logout(); navigate('/login'); };

    return (
        <div className="flex flex-col h-screen w-screen bg-slate-50 dark:bg-slate-950 overflow-hidden font-sans transition-colors duration-200">

            {/* ── SYSTEM MENU BAR ─────────────────────────────────────────── */}
            <div className="h-8 bg-slate-800 text-slate-300 flex items-center justify-between px-3 text-xs select-none z-30 flex-shrink-0">
                <div className="flex items-center gap-4">
                    <span className="font-bold text-slate-100 tracking-wide">GST Nexus</span>
                    <div className="h-4 w-px bg-slate-600" />
                    <button onClick={() => navigate(-1)} className="hover:text-white flex items-center gap-1 transition-colors"><ChevronRight size={12} className="rotate-180" /> Back</button>
                    <button onClick={() => window.location.reload()} className="hover:text-white flex items-center gap-1 transition-colors" title="Reload App"><RotateCcw size={12} /> Reload</button>
                </div>
                <div className="flex items-center gap-3">
                    {/* Cmd+K hint */}
                    <button
                        onClick={() => setCmdOpen(true)}
                        className="flex items-center gap-1.5 hover:text-white transition-colors"
                        title="Open Command Palette (Ctrl+K)"
                    >
                        <Command size={11} />
                        <span className="opacity-60">Ctrl+K</span>
                    </button>
                    <div className="h-4 w-px bg-slate-600" />
                    <span className="opacity-50">v1.0 Offline</span>
                    <div className="h-4 w-px bg-slate-600" />
                    <button onClick={() => setIsDarkMode(!isDarkMode)} className="hover:text-white transition-colors" title="Toggle Theme">
                        {isDarkMode ? <Sun size={12} /> : <Moon size={12} />}
                    </button>
                </div>
            </div>

            <div className="flex flex-1 overflow-hidden">
                {/* ── SIDEBAR ──────────────────────────────────────────────────── */}
                <aside className={`${isSidebarOpen ? 'w-64' : 'w-0'} bg-slate-900 text-white flex flex-col shadow-xl z-20 dark:bg-slate-950 dark:border-r dark:border-slate-800 transition-all duration-300 overflow-hidden`}>
                    <div className="p-5 border-b border-slate-800 flex items-center gap-3 min-w-max">
                        <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center font-bold shadow-lg shadow-blue-900/50">G</div>
                        <span className="text-lg font-bold tracking-tight text-slate-100">GST Nexus</span>
                    </div>

                    <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-1">
                        {NAV_GROUPS.map(group => {
                            const isCollapsed = !!collapsed[group.label];
                            const visibleItems = group.items.filter(item => {
                                if ((item as any).permission) {
                                    return checkPermission((item as any).permission);
                                }
                                return true;
                            });
                            if (visibleItems.length === 0) return null;

                            return (
                                <div key={group.label} className="mb-1">
                                    {/* Group header */}
                                    <button
                                        onClick={() => toggleGroup(group.label)}
                                        className="w-full flex items-center justify-between px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-500 hover:text-slate-300 transition-colors rounded-md hover:bg-slate-800/50"
                                    >
                                        {group.label}
                                        {isCollapsed
                                            ? <ChevronRight size={11} />
                                            : <ChevronDown size={11} />}
                                    </button>

                                    {/* Group items */}
                                    {!isCollapsed && (
                                        <div className="space-y-0.5 ml-1">
                                            {visibleItems.map(item => {
                                                const Icon = item.icon;
                                                const isActive = location.pathname === item.path
                                                    || (item.path !== '/' && location.pathname.startsWith(item.path));
                                                return (
                                                    <Link
                                                        key={item.path}
                                                        to={item.path}
                                                        className={`flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-all ${isActive
                                                            ? 'bg-blue-600 text-white shadow shadow-blue-600/30'
                                                            : 'text-slate-400 hover:text-white hover:bg-slate-800'
                                                            }`}
                                                    >
                                                        <Icon size={16} />
                                                        {item.label}
                                                    </Link>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </nav>

                    {/* Bottom actions */}
                    <div className="p-3 border-t border-slate-800 space-y-1 bg-slate-900/50 dark:bg-slate-950 min-w-max">
                        {user.role === UserRole.ADMIN && (
                            <Link to="/admin" className="flex items-center gap-3 px-4 py-2 w-full text-sm font-medium text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors">
                                <Settings size={16} /> Admin Panel
                            </Link>
                        )}
                        <button
                            onClick={handleLogout}
                            className="flex items-center gap-3 px-4 py-2 w-full text-sm font-medium text-rose-400 hover:text-rose-300 hover:bg-slate-800 rounded-lg transition-colors"
                        >
                            <LogOut size={16} /> Logout
                        </button>
                    </div>
                </aside>

                {/* ── MAIN ─────────────────────────────────────────────────────── */}
                <main className="flex-1 flex flex-col h-full overflow-hidden relative bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-200">
                    {/* Header */}
                    <header className="h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-6 shadow-sm z-10 transition-colors flex-shrink-0">
                        <div className="flex items-center gap-3">
                            <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors">
                                <Menu size={18} />
                            </button>
                            <h1 className="text-lg font-bold text-slate-800 dark:text-white tracking-tight">
                                {NAV_GROUPS.flatMap(g => g.items).find(i => i.path === location.pathname)?.label ||
                                    (location.pathname.startsWith('/admin') ? 'Administration' :
                                        location.pathname.startsWith('/notices/') ? 'Notice Detail' :
                                            location.pathname.startsWith('/taxpayers/') ? 'Taxpayer Detail' : 'GST Nexus')}
                            </h1>
                        </div>

                        <div className="flex items-center gap-3">
                            {/* Cmd+K Search trigger */}
                            <button
                                onClick={() => setCmdOpen(true)}
                                className="hidden md:flex items-center gap-2 text-sm text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 hover:border-slate-300 dark:hover:border-slate-600 transition-colors"
                            >
                                <Command size={13} />
                                <span>Search…</span>
                                <kbd className="text-xs border border-slate-300 dark:border-slate-600 rounded px-1 font-mono">Ctrl K</kbd>
                            </button>

                            <Link to="/" className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 transition-colors" title="Dashboard">
                                <Home size={18} />
                            </Link>

                            {/* LAN Status Dot (improvement #7) */}
                            <LanStatusDot />

                            <NotificationCenter />

                            <div className="h-6 w-px bg-slate-200 dark:bg-slate-700" />

                            <div className="flex items-center gap-2">
                                <div className="text-right hidden sm:block">
                                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{user.fullName}</p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">{user.role}</p>
                                </div>
                                <div className="w-8 h-8 bg-gradient-to-br from-blue-100 to-blue-50 text-blue-700 rounded-full flex items-center justify-center font-bold border border-blue-200 shadow-sm dark:bg-slate-800 dark:border-slate-700 dark:text-blue-400">
                                    {user.fullName.charAt(0)}
                                </div>
                            </div>
                        </div>
                    </header>

                    {/* Content */}
                    <div className="flex-1 overflow-y-auto p-8 scroll-smooth">
                        {children}
                    </div>

                    {/* FAB */}
                    <div className="fixed bottom-8 right-8 z-50 flex flex-col items-end gap-3">
                        {showFabMenu && (
                            <div className="flex flex-col gap-3 animate-in slide-in-from-bottom-4 fade-in duration-200 mb-2">
                                <Link to="/admin" onClick={() => setShowFabMenu(false)} className="flex items-center gap-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-lg shadow-lg border border-slate-200 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap">
                                    Configure Tracks <Settings size={16} className="text-amber-600" />
                                </Link>
                                <Link to="/references" onClick={() => setShowFabMenu(false)} className="flex items-center gap-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-lg shadow-lg border border-slate-200 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap">
                                    Reference Library <BookOpen size={16} className="text-purple-600" />
                                </Link>
                                <Link to="/taxpayers/new" onClick={() => setShowFabMenu(false)} className="flex items-center gap-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-lg shadow-lg border border-slate-200 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap">
                                    Add Taxpayer <UserPlus size={16} className="text-green-600" />
                                </Link>
                                <Link to="/notices/new" onClick={() => setShowFabMenu(false)} className="flex items-center gap-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-lg shadow-lg border border-slate-200 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap">
                                    New Notice <FilePlus size={16} className="text-blue-600" />
                                </Link>
                            </div>
                        )}
                        <button
                            onClick={() => setShowFabMenu(!showFabMenu)}
                            className={`w-14 h-14 rounded-full shadow-xl flex items-center justify-center transition-all duration-300 ${showFabMenu ? 'bg-slate-800 rotate-45' : 'bg-blue-600 hover:scale-110'}`}
                        >
                            <Plus size={28} className="text-white" />
                        </button>
                    </div>
                </main>
            </div>

            {/* ── COMMAND PALETTE (improvement #1) ──────────────────────────── */}
            <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
        </div>
    );
};

export default Layout;
