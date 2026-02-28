
import React, { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { TeamTimeSheet, UserRole } from '../types';
import { Plus, Clock, Calendar, Briefcase, FileText, BarChart2, Trash2, X, Save, User, ArrowRight } from 'lucide-react';
import TimeEntryModal from '../components/TimeEntryModal';
import { useAuth } from '../contexts/AuthContext';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, PieChart, Pie, Cell } from 'recharts';

const TimeSheet: React.FC = () => {
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState<'my_logs' | 'team_logs' | 'reports'>('my_logs');
    const [showLogModal, setShowLogModal] = useState(false);

    // Data Fetching
    const notices = useLiveQuery(() => db.notices.where('status').notEqual('Closed').toArray()) || [];
    const myLogs = useLiveQuery(() => user ? db.timeSheets.where('teamMember').equals(user.username).reverse().toArray() : [], [user]);
    const allLogs = useLiveQuery(() => db.timeSheets.reverse().toArray()) || [];
    const allUsers = useLiveQuery(() => db.users.toArray()) || [];

    // Filter state for Team Logs
    const [teamFilter, setTeamFilter] = useState({ member: '', month: new Date().toISOString().slice(0, 7) });

    const filteredTeamLogs = allLogs.filter(log => {
        const matchMember = teamFilter.member ? log.teamMember === teamFilter.member : true;
        const matchMonth = log.date.startsWith(teamFilter.month);
        return matchMember && matchMonth;
    });

    // Report Data
    const executiveProductivity = React.useMemo(() => {
        const stats: Record<string, number> = {};
        allLogs.forEach(log => {
            stats[log.teamMember] = (stats[log.teamMember] || 0) + log.hoursSpent;
        });
        return Object.entries(stats).map(([name, hours]) => ({ name, hours }));
    }, [allLogs]);

    const clientAnalysis = React.useMemo(() => {
        // Need to join with Notices to get Taxpayer info (GSTIN)
        // Since this is client-side, we can do it inefficiently for small datasets or map it
        // Let's create a map of noticeId -> gstin first
        // Note: `notices` above only has OPEN notices. We need ALL notices for accurate historical reporting.
        // Ideally we should query all notices, but for now we might miss closed ones if we rely on `notices` var.
        // Let's fetch basic notice info for mapping.
        return []; // Placeholder until async load
    }, [allLogs]);

    // Async Effect for Client Analysis (requires notice lookup)
    const [clientChartData, setClientChartData] = useState<{ name: string, hours: number }[]>([]);
    useEffect(() => {
        const generateClientData = async () => {
            const stats: Record<string, number> = {};
            for (const log of allLogs) {
                const notice = await db.notices.get(log.noticeId);
                if (notice) {
                    const label = notice.gstin; // Or trade name if available
                    stats[label] = (stats[label] || 0) + log.hoursSpent;
                }
            }
            const data = Object.entries(stats)
                .map(([name, hours]) => ({ name, hours }))
                .sort((a, b) => b.hours - a.hours)
                .slice(0, 10); // Top 10
            setClientChartData(data);
        };
        if (activeTab === 'reports') generateClientData();
    }, [activeTab, allLogs]);

    const handleDeleteLog = async (id: number) => {
        if (confirm("Delete this entry?")) {
            await db.timeSheets.delete(id);
        }
    };

    const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8'];

    return (
        <div className="space-y-6 pb-10">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl font-bold text-slate-800">Time Sheet & Work Log</h2>
                    <p className="text-slate-500 text-sm">Track time spent on notices and compliance tasks</p>
                </div>
                <div className="flex gap-2">
                    <button onClick={() => setShowLogModal(true)} className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 shadow-sm transition-all font-medium">
                        <Plus size={18} /> Log Work
                    </button>
                </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden min-h-[600px]">
                <div className="flex border-b border-slate-200 bg-slate-50 overflow-x-auto">
                    <button onClick={() => setActiveTab('my_logs')} className={`px-6 py-4 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 ${activeTab === 'my_logs' ? 'border-blue-600 text-blue-600 bg-white' : 'border-transparent text-slate-500 hover:bg-slate-100'}`}>
                        <User size={16} /> My Logs
                    </button>
                    {(user?.role === UserRole.ADMIN || user?.role === UserRole.SENIOR_ASSOCIATE) && (
                        <button onClick={() => setActiveTab('team_logs')} className={`px-6 py-4 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 ${activeTab === 'team_logs' ? 'border-blue-600 text-blue-600 bg-white' : 'border-transparent text-slate-500 hover:bg-slate-100'}`}>
                            <Briefcase size={16} /> Team Logs
                        </button>
                    )}
                    <button onClick={() => setActiveTab('reports')} className={`px-6 py-4 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 ${activeTab === 'reports' ? 'border-blue-600 text-blue-600 bg-white' : 'border-transparent text-slate-500 hover:bg-slate-100'}`}>
                        <BarChart2 size={16} /> Reports
                    </button>
                </div>

                <div className="p-6">
                    {activeTab === 'my_logs' && (
                        <div className="space-y-4 animate-in fade-in">
                            <div className="flex items-center gap-4 mb-4 p-4 bg-blue-50 border border-blue-100 rounded-xl">
                                <div className="p-3 bg-blue-200 text-blue-700 rounded-full"><Clock size={24} /></div>
                                <div>
                                    <h3 className="text-lg font-bold text-blue-800">Total Hours Logged</h3>
                                    <p className="text-sm text-blue-600">You have logged <b>{myLogs?.reduce((acc, l) => acc + l.hoursSpent, 0).toFixed(1)} hours</b> in total.</p>
                                </div>
                            </div>

                            <div className="overflow-hidden border border-slate-200 rounded-xl">
                                <table className="w-full text-sm text-left">
                                    <thead className="bg-slate-50 text-slate-500 uppercase text-xs font-bold border-b border-slate-200">
                                        <tr>
                                            <th className="px-6 py-3">Date</th>
                                            <th className="px-6 py-3">Notice</th>
                                            <th className="px-6 py-3">Description</th>
                                            <th className="px-6 py-3 text-right">Hours</th>
                                            <th className="px-6 py-3 text-right">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {myLogs?.map(log => {
                                            const notice = notices.find(n => n.id === log.noticeId);
                                            return (
                                                <tr key={log.id} className="hover:bg-slate-50">
                                                    <td className="px-6 py-3 font-medium text-slate-700">{log.date}</td>
                                                    <td className="px-6 py-3">
                                                        {notice ? (
                                                            <div>
                                                                <div className="font-semibold text-slate-800">{notice.arn || notice.noticeNumber}</div>
                                                                <div className="text-xs text-slate-500">{notice.gstin}</div>
                                                            </div>
                                                        ) : <span className="text-slate-400 italic">Notice #{log.noticeId}</span>}
                                                    </td>
                                                    <td className="px-6 py-3 text-slate-600 max-w-xs truncate" title={log.description}>{log.description}</td>
                                                    <td className="px-6 py-3 text-right font-bold text-slate-700">{log.hoursSpent}</td>
                                                    <td className="px-6 py-3 text-right">
                                                        <button onClick={() => handleDeleteLog(log.id!)} className="text-slate-400 hover:text-red-500"><Trash2 size={16} /></button>
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                        {myLogs?.length === 0 && <tr><td colSpan={5} className="px-6 py-8 text-center text-slate-400">No logs found.</td></tr>}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {activeTab === 'team_logs' && (
                        <div className="space-y-6 animate-in fade-in">
                            <div className="flex gap-4 items-end bg-slate-50 p-4 rounded-xl border border-slate-200">
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 mb-1 uppercase">Team Member</label>
                                    <select className="p-2 border rounded text-sm min-w-[200px]" value={teamFilter.member} onChange={e => setTeamFilter({ ...teamFilter, member: e.target.value })}>
                                        <option value="">All Members</option>
                                        {allUsers.map(u => <option key={u.id} value={u.username}>{u.fullName}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 mb-1 uppercase">Month</label>
                                    <input type="month" className="p-2 border rounded text-sm" value={teamFilter.month} onChange={e => setTeamFilter({ ...teamFilter, month: e.target.value })} />
                                </div>
                            </div>

                            <div className="overflow-hidden border border-slate-200 rounded-xl">
                                <table className="w-full text-sm text-left">
                                    <thead className="bg-slate-50 text-slate-500 uppercase text-xs font-bold border-b border-slate-200">
                                        <tr>
                                            <th className="px-6 py-3">Date</th>
                                            <th className="px-6 py-3">Member</th>
                                            <th className="px-6 py-3">Notice</th>
                                            <th className="px-6 py-3">Time Range</th>
                                            <th className="px-6 py-3">Description</th>
                                            <th className="px-6 py-3 text-right">Hours</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {filteredTeamLogs.map(log => (
                                            <tr key={log.id} className="hover:bg-slate-50">
                                                <td className="px-6 py-3 text-slate-600">{log.date}</td>
                                                <td className="px-6 py-3 font-medium text-blue-700">{log.teamMember}</td>
                                                <td className="px-6 py-3 text-xs text-slate-500">
                                                    {(() => {
                                                        const n = notices.find(notice => notice.id === log.noticeId);
                                                        return n ? (n.arn || n.noticeNumber) : `Notice #${log.noticeId}`;
                                                    })()}
                                                </td>
                                                <td className="px-6 py-3 text-xs text-slate-500">
                                                    {log.startTime && log.endTime ? `${log.startTime} - ${log.endTime}` : '-'}
                                                </td>
                                                <td className="px-6 py-3 text-slate-600 max-w-xs truncate">{log.description}</td>
                                                <td className="px-6 py-3 text-right font-bold text-slate-700">{log.hoursSpent}</td>
                                            </tr>
                                        ))}
                                        {filteredTeamLogs.length === 0 && <tr><td colSpan={6} className="px-6 py-8 text-center text-slate-400">No logs found matching filters.</td></tr>}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {activeTab === 'reports' && (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 animate-in fade-in">
                            <div className="bg-white p-4 border border-slate-200 rounded-xl shadow-sm">
                                <h3 className="font-bold text-slate-700 mb-6 flex items-center gap-2"><BarChart2 size={18} /> Executive Productivity (Total Hours)</h3>
                                <div className="h-72">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart data={executiveProductivity} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                                            <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
                                            <XAxis type="number" />
                                            <YAxis dataKey="name" type="category" width={100} tick={{ fontSize: 12 }} />
                                            <Tooltip />
                                            <Bar dataKey="hours" fill="#3b82f6" radius={[0, 4, 4, 0]} barSize={24} name="Hours Worked" />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>

                            <div className="bg-white p-4 border border-slate-200 rounded-xl shadow-sm">
                                <h3 className="font-bold text-slate-700 mb-6 flex items-center gap-2"><Briefcase size={18} /> Client-wise Time Cost (Top 10)</h3>
                                <div className="h-72">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <PieChart>
                                            <Pie data={clientChartData} dataKey="hours" nameKey="name" cx="50%" cy="50%" outerRadius={80} fill="#8884d8" label>
                                                {clientChartData.map((entry, index) => (
                                                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                                ))}
                                            </Pie>
                                            <Tooltip />
                                            <Legend wrapperStyle={{ fontSize: '11px' }} />
                                        </PieChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* LOG WORK MODAL */}
            <TimeEntryModal
                isOpen={showLogModal}
                onClose={() => setShowLogModal(false)}
            />
        </div>
    );
};

export default TimeSheet;
