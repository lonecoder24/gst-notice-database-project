import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../../db';
import { Activity, Clock } from 'lucide-react';
import { formatDate } from '../../../utils/formatting';

const AuditTab: React.FC<{ noticeId: number }> = ({ noticeId }) => {
    const auditLogs = useLiveQuery(() => db.auditLogs.where('entityId').equals(noticeId)
        .and(log => log.entityType === 'Notice' && log.details !== 'Auto-saved changes')
        .reverse().sortBy('timestamp'), [noticeId]);

    const formatLogDetails = (details: string | object) => {
        if (typeof details === 'string') return details;
        try { return JSON.stringify(details); } catch (e) { return 'Complex Data Update'; }
    };

    return (
        <div className="animate-in fade-in duration-300 pb-12">
            <div className="flex justify-between items-center bg-white p-6 rounded-xl border border-slate-200 shadow-sm mb-6">
                <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                    <Activity size={20} className="text-blue-600" /> Audit Trail
                </h3>
                <div className="text-sm font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
                    {auditLogs?.length || 0} entries
                </div>
            </div>

            <div className="space-y-3">
                {auditLogs && auditLogs.length > 0 ? (
                    auditLogs.map(log => {
                        const actionColors: Record<string, string> = {
                            'Create': 'bg-green-100 text-green-800 border-green-200',
                            'Update': 'bg-blue-100 text-blue-800 border-blue-200',
                            'Delete': 'bg-red-100 text-red-800 border-red-200'
                        };
                        return (
                            <div key={log.id} className="border border-slate-200 rounded-xl p-5 bg-white hover:shadow-md transition-all shadow-sm">
                                <div className="flex justify-between items-start">
                                    <div className="flex-1">
                                        <div className="flex items-center gap-3 mb-2">
                                            <span className={`text-xs px-2.5 py-1 rounded-full font-bold uppercase tracking-wide border ${actionColors[log.action] || 'bg-slate-100 text-slate-700'}`}>
                                                {log.action}
                                            </span>
                                            <span className="text-sm font-bold text-slate-700">{log.entityType}</span>
                                        </div>
                                        <div className="text-sm text-slate-700 leading-relaxed font-medium">{formatLogDetails(log.details)}</div>
                                        <div className="flex items-center gap-4 mt-4 pt-3 border-t border-slate-100 text-xs font-medium text-slate-500">
                                            <span className="flex items-center gap-1.5"><Activity size={14} className="text-blue-500" /> {log.user}</span>
                                            <span className="flex items-center gap-1.5"><Clock size={14} className="text-slate-400" /> {formatDate(log.timestamp)}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })
                ) : (
                    <div className="text-center py-16 bg-white border border-slate-200 rounded-xl">
                        <Activity size={48} className="mx-auto mb-4 opacity-30 text-slate-400" />
                        <p className="font-bold text-slate-600 text-lg">No audit logs yet</p>
                        <p className="text-sm text-slate-500 mt-1">System-level changes and updates will be tracked securely here.</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default AuditTab;
