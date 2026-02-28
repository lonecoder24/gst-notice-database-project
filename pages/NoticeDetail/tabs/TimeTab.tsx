import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../../db';
import { useAuth } from '../../../contexts/AuthContext';
import { Notice } from '../../../types';
import { Clock, Plus, Hourglass } from 'lucide-react';
import { formatDate } from '../../../utils/formatting';
import TimeEntryModal from '../../../components/TimeEntryModal';

const TimeTab: React.FC<{ noticeId: number }> = ({ noticeId }) => {
    const { user, checkPermission } = useAuth();
    const canEdit = checkPermission('edit_notices');
    const notice = useLiveQuery(() => db.notices.get(noticeId));
    const timeLogs = useLiveQuery(() => db.timeSheets.where('noticeId').equals(noticeId).reverse().sortBy('date'), [noticeId]);
    const [showModal, setShowModal] = useState(false);

    const totalHoursWorked = timeLogs?.reduce((acc, log) => acc + log.hoursSpent, 0) || 0;
    const progressPercent = notice?.budgetedHours ? Math.min(100, (totalHoursWorked / notice.budgetedHours) * 100) : 0;

    const handleAddQuickLog = () => {
        setShowModal(true);
    };

    return (
        <div className="animate-in fade-in duration-300 pb-12">
            <div className="flex justify-between items-center bg-white p-6 rounded-xl border border-slate-200 shadow-sm mb-6">
                <div>
                    <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                        <Hourglass size={20} className="text-blue-600" /> Time Tracking
                    </h3>
                    <p className="text-sm text-slate-500 mt-1">Log hours and track progress against the budget.</p>
                </div>
                {canEdit && (
                    <button onClick={handleAddQuickLog} className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 font-medium transition-colors shadow-sm">
                        <Plus size={16} /> Add Time Entry
                    </button>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <div className="bg-blue-50 p-5 rounded-2xl border border-blue-100 shadow-sm">
                    <p className="text-blue-600 font-bold text-sm uppercase tracking-wider mb-1">Budgeted</p>
                    <p className="text-3xl font-bold text-blue-800">{notice?.budgetedHours || 0} h</p>
                </div>
                <div className="bg-green-50 p-5 rounded-2xl border border-green-100 shadow-sm">
                    <p className="text-green-600 font-bold text-sm uppercase tracking-wider mb-1">Worked</p>
                    <p className="text-3xl font-bold text-green-800">{totalHoursWorked.toFixed(1)} h</p>
                </div>
                <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 shadow-sm">
                    <p className="text-slate-600 font-bold text-sm uppercase tracking-wider mb-1">Progress</p>
                    <p className="text-3xl font-bold text-slate-800">{progressPercent.toFixed(0)}%</p>
                </div>
            </div>

            <div className="bg-slate-100 rounded-full h-3 pb-0 mb-8 overflow-hidden shadow-inner">
                <div className={`h-full transition-all duration-500 ${progressPercent > 100 ? 'bg-red-500' : progressPercent > 80 ? 'bg-orange-500' : 'bg-green-500'}`} style={{ width: `${Math.min(progressPercent, 100)}%` }}></div>
            </div>

            <div className="space-y-3">
                {timeLogs && timeLogs.length > 0 ? (
                    timeLogs.map(log => (
                        <div key={log.id} className="border border-slate-200 rounded-xl p-5 bg-white flex justify-between items-center hover:shadow-md transition-shadow shadow-sm">
                            <div className="flex-1">
                                <div className="font-bold text-slate-800 text-lg">{log.teamMember}</div>
                                <div className="flex items-center gap-3 mt-1.5">
                                    <span className="text-xs font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">{formatDate(log.date)}</span>
                                    <span className="text-sm font-medium text-slate-600">{log.description}</span>
                                </div>
                            </div>
                            <div className="text-right">
                                <div className="font-bold text-2xl text-blue-600 bg-blue-50 px-4 py-2 rounded-xl border border-blue-100">{log.hoursSpent}h</div>
                            </div>
                        </div>
                    ))
                ) : (
                    <div className="text-center py-16 bg-white border border-slate-200 rounded-xl">
                        <Clock size={48} className="mx-auto mb-4 opacity-30 text-slate-400" />
                        <p className="font-bold text-slate-600 text-lg">No time entries yet</p>
                        <p className="text-sm text-slate-500 mt-1">Track time spent on this notice to monitor team capacity.</p>
                    </div>
                )}
            </div>

            {/* Time Entry Modal */}
            <TimeEntryModal
                isOpen={showModal}
                onClose={() => setShowModal(false)}
                noticeId={noticeId}
            />
        </div>
    );
};

export default TimeTab;
