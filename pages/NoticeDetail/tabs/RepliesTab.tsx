import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../../db';
import { useAuth } from '../../../contexts/AuthContext';
import { Send, Plus, Eye, Download, X, Save } from 'lucide-react';
import { NoticeReply } from '../../../types';
import { formatDate } from '../../../utils/formatting';

const RepliesTab: React.FC<{ noticeId: number }> = ({ noticeId }) => {
    const { user, checkPermission } = useAuth();
    const canEdit = checkPermission('edit_notices');
    const replies = useLiveQuery(() => db.replies.where('noticeId').equals(noticeId).reverse().sortBy('filingDate'), [noticeId]);

    const [showModal, setShowModal] = useState(false);
    const [formData, setFormData] = useState<Partial<NoticeReply>>({
        filingDate: new Date().toISOString().split('T')[0],
        acknowledgementNumber: '',
        notes: ''
    });

    const handleAddReply = () => {
        setFormData({
            filingDate: new Date().toISOString().split('T')[0],
            acknowledgementNumber: '',
            notes: ''
        });
        setShowModal(true);
    };

    const handleSave = async () => {
        if (!formData.filingDate || !formData.acknowledgementNumber) {
            return alert('Filing Date and Acknowledgement Number are required');
        }
        await db.replies.add({
            noticeId,
            filingDate: formData.filingDate,
            acknowledgementNumber: formData.acknowledgementNumber,
            notes: formData.notes,
            createdBy: user?.fullName || user?.username || 'System'
        } as NoticeReply);
        setShowModal(false);
    };

    return (
        <div className="animate-in fade-in duration-300 pb-12 space-y-6">
            <div className="flex justify-between items-center bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                <div>
                    <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                        <Send size={20} className="text-blue-600" /> Replies & Submissions
                    </h3>
                    <p className="text-sm text-slate-500 mt-1">Track replies, appeals, and official responses filed for this notice.</p>
                </div>
                {canEdit && (
                    <button onClick={handleAddReply} className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 font-medium transition-colors shadow-sm">
                        <Plus size={16} /> File / Draft Reply
                    </button>
                )}
            </div>

            <div className="space-y-4">
                {replies && replies.length > 0 ? (
                    replies.map(reply => (
                        <div key={reply.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden hover:shadow-md transition-shadow">
                            <div className="p-5 flex justify-between items-start bg-slate-50 border-b border-slate-100">
                                <div>
                                    <div className="font-bold text-slate-800 flex items-center gap-3 text-lg">
                                        Reply filed on {formatDate(reply.filingDate)}
                                    </div>
                                    <div className="text-sm text-slate-500 font-medium mt-1">
                                        ACK No: {reply.acknowledgementNumber || 'Pending'}
                                    </div>
                                </div>
                                <div className="flex bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
                                    <button className="flex items-center gap-2 px-3 py-2 text-blue-600 hover:bg-blue-50 font-medium text-sm border-r border-slate-200 transition-colors">
                                        <Eye size={14} /> View Draft
                                    </button>
                                    <button className="flex items-center gap-2 px-3 py-2 text-slate-600 hover:bg-slate-50 font-medium text-sm transition-colors">
                                        <Download size={14} /> Download PDF
                                    </button>
                                </div>
                            </div>

                            <div className="p-5">
                                <h4 className="text-sm font-bold text-slate-700 uppercase tracking-widest mb-2">Notes</h4>
                                <p className="text-sm text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-100">{reply.notes || 'No additional notes provided'}</p>
                            </div>
                        </div>
                    ))
                ) : (
                    <div className="text-center py-16 bg-white border border-slate-200 rounded-xl">
                        <Send size={48} className="mx-auto mb-4 opacity-30 text-slate-400" />
                        <p className="font-bold text-slate-600 text-lg">No replies filed</p>
                        <p className="text-sm text-slate-500 mt-1">Draft or record an official response to this notice.</p>
                    </div>
                )}
            </div>

            {/* ADD REPLY MODAL */}
            {showModal && (
                <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                        <div className="flex justify-between items-center p-5 border-b border-slate-100 bg-slate-50">
                            <h3 className="text-lg font-bold flex items-center gap-2 text-slate-800">
                                <Send className="text-blue-600" size={18} /> File New Reply
                            </h3>
                            <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 bg-white hover:bg-slate-100 p-2 rounded-full border border-slate-200 transition-colors">
                                <X size={16} />
                            </button>
                        </div>
                        <div className="p-5 space-y-4">
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">Filing Date <span className="text-red-500">*</span></label>
                                <input type="date" value={formData.filingDate || ''} onChange={(e) => setFormData({ ...formData, filingDate: e.target.value })} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500 outline-none" />
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">Acknowledgement Number <span className="text-red-500">*</span></label>
                                <input type="text" value={formData.acknowledgementNumber || ''} onChange={(e) => setFormData({ ...formData, acknowledgementNumber: e.target.value })} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500 outline-none" placeholder="e.g. ARN or Reference No" />
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">Notes / Remarks</label>
                                <textarea value={formData.notes || ''} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500 min-h-[100px] outline-none" placeholder="Brief summary of the submission..." />
                            </div>
                        </div>
                        <div className="p-5 border-t border-slate-100 bg-slate-50 flex justify-end gap-3">
                            <button onClick={() => setShowModal(false)} className="px-4 py-2 text-sm text-slate-600 font-bold hover:bg-slate-200 bg-white border border-slate-300 rounded-lg transition-colors">
                                Cancel
                            </button>
                            <button onClick={handleSave} className="flex items-center gap-2 bg-blue-600 text-white px-5 py-2 rounded-lg text-sm hover:bg-blue-700 shadow-md font-bold transition-all">
                                <Save size={16} /> Save Record
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default RepliesTab;
