import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../../db';
import { Notice } from '../../../types';
import { History, FileDown, AlertCircle } from 'lucide-react';
import { formatDate, formatCurrency } from '../../../utils/formatting';

const TimelineTab: React.FC<{ noticeId: number, notice: Notice }> = ({ noticeId, notice }) => {
    const [timelineFilter, setTimelineFilter] = useState<'ALL' | 'MAJOR'>('ALL');
    const timelineEvents = useLiveQuery(async () => {
        const logs = await db.auditLogs.where('entityType').equals('Notice')
            .and(log => log.entityId === noticeId && log.details !== 'Auto-saved changes').toArray();
        const discussions = await db.clientDiscussions.where('noticeId').equals(noticeId).toArray();

        const mappedDiscussions = discussions.map(d => ({
            id: `disc_${d.id}`,
            action: 'Discussion',
            timestamp: d.timestamp,
            user: d.createdBy,
            details: `[${d.type}] ${d.summary}`
        }));

        return [...logs, ...mappedDiscussions].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    }, [noticeId]);

    const exportHistoryPDF = () => {
        alert("PDF export to be implemented");
    };

    return (
        <div className="animate-in fade-in duration-300 pb-12">
            <div className="mb-6 flex justify-between items-center bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                    <History size={20} className="text-blue-600" /> Unified Case History
                </h3>
                <div className="flex gap-2">
                    <div className="bg-slate-100 p-1 rounded-lg flex text-xs font-medium">
                        <button onClick={() => setTimelineFilter('ALL')} className={`px-3 py-1.5 rounded-md transition-all ${timelineFilter === 'ALL' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                            All Events
                        </button>
                        <button onClick={() => setTimelineFilter('MAJOR')} className={`px-3 py-1.5 rounded-md transition-all ${timelineFilter === 'MAJOR' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                            Major Only
                        </button>
                    </div>
                    <button onClick={exportHistoryPDF} className="text-sm bg-white border border-slate-300 px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-slate-50 font-bold transition-colors">
                        <FileDown size={16} /> Export PDF
                    </button>
                </div>
            </div>

            {!notice?.arn ? (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-8 text-center text-amber-800">
                    <AlertCircle size={32} className="mx-auto mb-2 opacity-50" />
                    <p className="font-bold">Case ID (ARN) Missing</p>
                    <p className="text-sm mt-1">Events cannot be linked without a valid Case ID / ARN.</p>
                </div>
            ) : (
                <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
                    {timelineEvents && timelineEvents.length > 0 ? (
                        <div className="relative border-l-2 border-slate-100 ml-4 space-y-8 py-4">
                            {timelineEvents.filter(e => timelineFilter === 'ALL' || e.action !== 'Update').map((item) => (
                                <div key={item.id} className="relative pl-8">
                                    <div className={`absolute -left-[11px] top-0 w-6 h-6 rounded-full border-4 border-white shadow-sm flex items-center justify-center ${item.action === 'Create' ? 'bg-blue-600' :
                                        item.action === 'Update' ? 'bg-amber-500' :
                                            item.action === 'Discussion' ? 'bg-purple-500' : 'bg-slate-400'
                                        }`}></div>
                                    <div className="rounded-xl border border-slate-200 p-5 bg-white shadow-sm hover:shadow-md transition-shadow">
                                        <div className="flex justify-between mb-1">
                                            <span className="text-xs font-bold uppercase text-slate-500 tracking-wide">{item.action}</span>
                                            <span className="text-xs font-bold text-slate-600 bg-slate-100 px-2 py-1 rounded-full">{formatDate(item.timestamp)}</span>
                                        </div>
                                        <h4 className="font-bold text-slate-800 text-base mt-2">{item.user}</h4>
                                        <p className="text-sm text-slate-600 mt-3 bg-slate-50 p-3 rounded-lg border border-slate-100 leading-relaxed whitespace-pre-wrap">{item.details}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="text-center py-16 text-slate-400">
                            <History size={48} className="mx-auto mb-4 opacity-30 text-slate-400" />
                            <p className="font-bold text-slate-600 text-lg">No timeline events found</p>
                            <p className="text-sm text-slate-500 mt-1">Events linked to ARN {notice.arn} will appear here.</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default TimelineTab;
