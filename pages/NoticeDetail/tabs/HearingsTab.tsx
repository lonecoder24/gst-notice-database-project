import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../../db';
import { useAuth } from '../../../contexts/AuthContext';
import { Hearing, HearingStatus } from '../../../types';
import { Plus, Gavel, X, Save } from 'lucide-react';
import HearingRow from '../components/HearingRow';

const HearingsTab: React.FC<{ noticeId: number }> = ({ noticeId }) => {
    const { user, checkPermission } = useAuth();
    const canEdit = checkPermission('edit_notices');
    const hearings = useLiveQuery(() => db.hearings.where('noticeId').equals(noticeId).reverse().sortBy('date'), [noticeId]);
    const notice = useLiveQuery(() => db.notices.get(noticeId));

    const [showModal, setShowModal] = useState(false);
    const [formData, setFormData] = useState<Partial<Hearing>>({});

    const handleEditHearing = (hearing: Hearing) => {
        setFormData(hearing);
        setShowModal(true);
    };

    const handleAddHearing = () => {
        setFormData({
            noticeId,
            date: new Date().toISOString().split('T')[0],
            time: '11:00 AM',
            venue: 'Virtual Hearing',
            type: 'Personal Hearing',
            status: HearingStatus.SCHEDULED,
            officerName: notice?.issuingAuthority || ''
        });
        setShowModal(true);
    };

    const handleSaveHearing = async () => {
        if (!formData.date || !formData.type) {
            return alert("Date and Type are required");
        }

        if (formData.id) {
            await db.hearings.update(formData.id, formData as Hearing);
        } else {
            await db.hearings.add(formData as Hearing);
        }
        setShowModal(false);
    };

    const handleDeleteHearing = async (id: number) => {
        if (confirm("Delete this hearing?")) {
            await db.hearings.delete(id);
        }
    };

    return (
        <div className="animate-in fade-in duration-300 space-y-6 pb-12">
            <div className="flex justify-between items-center bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                    <Gavel size={20} className="text-blue-600" /> Hearings & Proceedings
                </h3>
                {canEdit && (
                    <button onClick={handleAddHearing} className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 font-medium transition-colors shadow-sm">
                        <Plus size={16} /> Schedule Hearing
                    </button>
                )}
            </div>

            <div className="space-y-4">
                {hearings && hearings.length > 0 ? (
                    hearings.map(hearing => (
                        <HearingRow
                            key={hearing.id}
                            hearing={hearing}
                            canEdit={canEdit}
                            onEdit={handleEditHearing}
                            onDelete={handleDeleteHearing}
                        />
                    ))
                ) : (
                    <div className="text-center py-16 bg-white border border-slate-200 rounded-xl">
                        <Gavel size={48} className="mx-auto mb-4 opacity-30 text-slate-400" />
                        <p className="font-bold text-slate-600 text-lg">No hearings scheduled</p>
                        <p className="text-sm text-slate-500 mt-1">Track upcoming and past proceedings here.</p>
                    </div>
                )}
            </div>

            {/* SCHEDULE/EDIT HEARING MODAL */}
            {showModal && (
                <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                        <div className="flex justify-between items-center p-5 border-b border-slate-100 bg-slate-50">
                            <h3 className="text-lg font-bold flex items-center gap-2 text-slate-800">
                                <Gavel className="text-purple-600" size={18} /> {formData.id ? 'Edit Hearing' : 'Schedule New Hearing'}
                            </h3>
                            <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 bg-white hover:bg-slate-100 p-2 rounded-full border border-slate-200 transition-colors">
                                <X size={16} />
                            </button>
                        </div>
                        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1">Hearing Date <span className="text-red-500">*</span></label>
                                    <input type="date" value={formData.date || ''} onChange={(e) => setFormData({ ...formData, date: e.target.value })} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500 outline-none" />
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1">Time</label>
                                    <input type="time" value={formData.time || ''} onChange={(e) => setFormData({ ...formData, time: e.target.value })} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500 outline-none" />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1">Hearing Type <span className="text-red-500">*</span></label>
                                    <select value={formData.type || ''} onChange={(e) => setFormData({ ...formData, type: e.target.value as any })} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500 outline-none bg-white">
                                        <option value="Personal Hearing">Personal Hearing</option>
                                        <option value="Virtual Hearing">Virtual Hearing</option>
                                        <option value="Adjournment">Adjournment</option>
                                        <option value="Final Hearing">Final Hearing</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1">Status</label>
                                    <select value={formData.status || ''} onChange={(e) => setFormData({ ...formData, status: e.target.value as any })} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500 outline-none bg-white">
                                        <option value={HearingStatus.SCHEDULED}>{HearingStatus.SCHEDULED}</option>
                                        <option value={HearingStatus.HEARD}>{HearingStatus.HEARD}</option>
                                        <option value={HearingStatus.ADJOURNED}>{HearingStatus.ADJOURNED}</option>
                                        <option value={HearingStatus.CONCLUDED}>{HearingStatus.CONCLUDED}</option>
                                        <option value={HearingStatus.CANCELLED}>{HearingStatus.CANCELLED}</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">Venue / Link</label>
                                <input type="text" value={formData.venue || ''} onChange={(e) => setFormData({ ...formData, venue: e.target.value })} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500 outline-none" placeholder="e.g. Room 402, GST Bhavan OR Zoom Link" />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1">Officer Name</label>
                                    <input type="text" value={formData.officerName || ''} onChange={(e) => setFormData({ ...formData, officerName: e.target.value })} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500 outline-none" placeholder="Officer conducting hearing" />
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1">Attendees (Staff/Client)</label>
                                    <input type="text" value={formData.attendees || ''} onChange={(e) => setFormData({ ...formData, attendees: e.target.value })} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500 outline-none" placeholder="e.g. John Doe, CA" />
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">Minutes / Notes</label>
                                <textarea value={formData.minutes || ''} onChange={(e) => setFormData({ ...formData, minutes: e.target.value })} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500 min-h-[80px] outline-none" placeholder="Summary of what was discussed..." />
                            </div>
                        </div>
                        <div className="p-5 border-t border-slate-100 bg-slate-50 flex justify-end gap-3 rounded-b-xl">
                            <button onClick={() => setShowModal(false)} className="px-4 py-2 text-sm text-slate-600 font-bold hover:bg-slate-200 bg-white border border-slate-300 rounded-lg transition-colors">
                                Cancel
                            </button>
                            <button onClick={handleSaveHearing} className="flex items-center gap-2 bg-blue-600 text-white px-5 py-2 rounded-lg text-sm hover:bg-blue-700 shadow-md font-bold transition-all">
                                <Save size={16} /> {formData.id ? 'Save Changes' : 'Schedule Hearing'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default HearingsTab;
