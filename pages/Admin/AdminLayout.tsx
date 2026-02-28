import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db';
import { Shield, Users, ClipboardCheck, Settings2, Bell, CloudCog, Calculator, Database, Network } from 'lucide-react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';

const AdminLayout: React.FC = () => {
    // We only need the pending requests count here for the badge
    const pendingRequests = useLiveQuery(() => db.changeRequests.where('status').equals('Pending').toArray());
    const location = useLocation();

    const tabs = [
        { path: '/admin/users', label: 'Users', icon: Users },
        { path: '/admin/approvals', label: 'Approvals', icon: ClipboardCheck, count: pendingRequests?.length },
        { path: '/admin/config', label: 'Configuration', icon: Settings2 },
        { path: '/admin/alerts', label: 'Alerts', icon: Bell },
        { path: '/admin/integration', label: 'API Integration', icon: CloudCog },
        { path: '/admin/maintenance', label: 'Maintenance', icon: Calculator },
        { path: '/admin/data', label: 'Data', icon: Database }
    ];

    return (
        <div className="max-w-7xl mx-auto space-y-6 pb-12 animate-in fade-in duration-300">
            <div className="flex items-center gap-4 mb-6">
                <div className="p-3 bg-slate-900 text-white rounded-2xl shadow-xl">
                    <Shield size={32} />
                </div>
                <div>
                    <h2 className="text-3xl font-black text-slate-800 tracking-tight">System Admin</h2>
                    <p className="text-slate-500 font-bold uppercase text-[10px] tracking-widest">Global settings & maintenance</p>
                </div>
            </div>

            <div className="bg-white rounded-3xl shadow-2xl shadow-slate-200/50 border border-slate-200 overflow-hidden min-h-[650px] flex flex-col md:flex-row">
                {/* Side Navigation */}
                <div className="w-full md:w-64 bg-slate-50 border-r border-slate-100 flex-shrink-0 p-4">
                    <div className="space-y-1">
                        {tabs.map(tab => {
                            const isActive = location.pathname.startsWith(tab.path);
                            return (
                                <NavLink
                                    key={tab.path}
                                    to={tab.path}
                                    className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-bold transition-all ${isActive ? 'bg-white text-blue-600 shadow-lg shadow-blue-100 border border-blue-50' : 'text-slate-400 hover:text-slate-600 hover:bg-slate-100'}`}
                                >
                                    <span className="flex items-center gap-3"><tab.icon size={18} /> {tab.label}</span>
                                    {tab.count ? <span className="bg-amber-500 text-white text-[10px] px-2 py-0.5 rounded-full">{tab.count}</span> : null}
                                </NavLink>
                            );
                        })}
                    </div>
                </div>

                {/* Content Area */}
                <div className="flex-1 p-8 overflow-y-auto max-h-[750px] bg-slate-50/30">
                    <Outlet />
                </div>
            </div>
        </div>
    );
};

export default AdminLayout;
