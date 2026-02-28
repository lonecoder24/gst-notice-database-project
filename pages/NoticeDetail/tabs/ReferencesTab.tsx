import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../../db';
import { useAuth } from '../../../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { BookOpen, ScanText, Plus, FileText, Scale, AlertCircle, Eye, Trash2, Gavel, X, Save } from 'lucide-react';
import { formatDate } from '../../../utils/formatting';

const ReferencesTab: React.FC<{ noticeId: number }> = ({ noticeId }) => {
    const { user, checkPermission } = useAuth();
    const canEdit = checkPermission('edit_notices');
    const navigate = useNavigate();
    const taggedReferences = useLiveQuery(() => db.noticeReferenceTags.where('noticeId').equals(noticeId).toArray(), [noticeId]);

    const [showModal, setShowModal] = React.useState(false);
    const [formData, setFormData] = React.useState({
        referenceType: 'caselaw',
        referenceId: '',
        notes: ''
    });

    const handleSaveReference = async () => {
        if (!formData.referenceType || !formData.referenceId) return alert("Type and ID are required");
        await db.noticeReferenceTags.add({
            noticeId,
            referenceType: formData.referenceType,
            referenceId: formData.referenceId,
            notes: formData.notes,
            createdBy: user?.username || 'System',
            createdAt: new Date().toISOString()
        } as any);
        setShowModal(false);
        setFormData({ referenceType: 'caselaw', referenceId: '', notes: '' });
    };

    const handleScan = () => {
        alert("Text scanning to be implemented");
    };

    return (
        <div className="animate-in fade-in duration-300 space-y-6 pb-12">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
                <div className="flex justify-between items-center mb-6">
                    <div>
                        <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                            <BookOpen size={24} className="text-blue-600" /> Legal References
                        </h3>
                        <p className="text-sm text-slate-500 mt-1">Tag this notice to relevant Acts, Rules, Notifications, Circulars, and Case Laws</p>
                    </div>
                    <div className="flex gap-2">
                        <button onClick={handleScan} className="flex items-center gap-2 bg-white border border-slate-300 text-slate-700 px-4 py-2 rounded-lg hover:bg-slate-50 font-medium text-sm transition-colors">
                            <ScanText size={16} /> Scan Text
                        </button>
                        {canEdit && (
                            <button onClick={() => setShowModal(true)} className="flex items-center gap-2 bg-white border border-slate-300 text-slate-700 px-4 py-2 rounded-lg hover:bg-slate-50 font-medium text-sm transition-colors">
                                <Plus size={16} /> Link Reference
                            </button>
                        )}
                        <button onClick={() => navigate('/references')} className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 font-medium text-sm transition-colors shadow-sm">
                            <BookOpen size={16} /> Browse Library
                        </button>
                    </div>
                </div>

                {taggedReferences && taggedReferences.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
                        {taggedReferences.map((tag) => {
                            const getRefIcon = () => {
                                switch (tag.referenceType) {
                                    case 'act': return <BookOpen size={18} className="text-blue-600" />;
                                    case 'section': return <FileText size={18} className="text-green-600" />;
                                    case 'rule': return <Scale size={18} className="text-purple-600" />;
                                    case 'notification': return <AlertCircle size={18} className="text-amber-600" />;
                                    case 'circular': return <FileText size={18} className="text-cyan-600" />;
                                    case 'caselaw': return <Gavel size={18} className="text-indigo-600" />;
                                    default: return <FileText size={18} />;
                                }
                            };

                            const getRefLabel = () => {
                                switch (tag.referenceType) {
                                    case 'act': return 'Act';
                                    case 'section': return 'Section';
                                    case 'rule': return 'Rule';
                                    case 'notification': return 'Notification';
                                    case 'circular': return 'Circular';
                                    case 'caselaw': return 'Case Law';
                                    default: return 'Reference';
                                }
                            };

                            return (
                                <div key={tag.id} className="p-5 bg-white border border-slate-200 rounded-xl hover:shadow-md transition-shadow group flex flex-col justify-between">
                                    <div>
                                        <div className="flex items-start gap-4">
                                            <div className="mt-1 p-2.5 bg-slate-50 border border-slate-100 rounded-lg">{getRefIcon()}</div>
                                            <div className="flex-1">
                                                <div className="flex items-center gap-2 mb-2">
                                                    <span className="px-2.5 py-1 bg-slate-100 text-slate-600 rounded-md text-[10px] font-bold uppercase tracking-wide">
                                                        {getRefLabel()}
                                                    </span>
                                                </div>
                                                <span className="font-bold text-slate-800 text-base">
                                                    Ref ID: {tag.referenceId}
                                                </span>
                                                {tag.notes && (
                                                    <p className="text-sm text-slate-600 mt-3 p-3 bg-slate-50 border border-slate-100 rounded-lg leading-relaxed">{tag.notes}</p>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between mt-5 pt-4 border-t border-slate-100">
                                        <p className="text-xs font-semibold text-slate-400">
                                            Added by {tag.createdBy} <span className="mx-1">•</span> {formatDate(tag.createdAt)}
                                        </p>
                                        <div className="flex gap-2">
                                            <button onClick={() => navigate(`/references?ref=${tag.referenceType}-${tag.referenceId}`)} className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="View Reference">
                                                <Eye size={16} />
                                            </button>
                                            {canEdit && (
                                                <button onClick={async () => {
                                                    if (confirm('Remove this reference tag?')) {
                                                        await db.noticeReferenceTags.delete(tag.id!);
                                                    }
                                                }} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Remove Tag">
                                                    <Trash2 size={16} />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <div className="text-center py-16 bg-slate-50 border border-slate-200 rounded-xl mt-4">
                        <BookOpen size={48} className="mx-auto mb-4 opacity-30 text-slate-400" />
                        <p className="font-bold text-slate-600 text-lg">No references tagged yet</p>
                        <p className="text-sm text-slate-500 mt-1">Browse the Reference Library to map sections and circulars to this case.</p>
                        <button onClick={() => navigate('/references')} className="mt-6 flex items-center gap-2 bg-white border border-slate-300 text-slate-700 px-6 py-2.5 rounded-xl hover:bg-slate-100 font-bold text-sm mx-auto shadow-sm transition-all">
                            <BookOpen size={16} className="text-blue-500" /> Open Reference Library
                        </button>
                    </div>
                )}
            </div>

            {/* LINK REFERENCE MODAL */}
            {showModal && (
                <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                        <div className="flex justify-between items-center p-5 border-b border-slate-100 bg-slate-50">
                            <h3 className="text-lg font-bold flex items-center gap-2 text-slate-800">
                                <BookOpen className="text-blue-600" size={18} /> Link External Reference
                            </h3>
                            <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 bg-white hover:bg-slate-100 p-2 rounded-full border border-slate-200 transition-colors">
                                <X size={16} />
                            </button>
                        </div>
                        <div className="p-5 space-y-4">
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">Reference Type <span className="text-red-500">*</span></label>
                                <select value={formData.referenceType} onChange={(e) => setFormData({ ...formData, referenceType: e.target.value })} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500 outline-none bg-white">
                                    <option value="act">Act</option>
                                    <option value="section">Section</option>
                                    <option value="rule">Rule</option>
                                    <option value="notification">Notification</option>
                                    <option value="circular">Circular</option>
                                    <option value="caselaw">Case Law</option>
                                    <option value="other">Other Reference</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">Reference ID / Name <span className="text-red-500">*</span></label>
                                <input type="text" value={formData.referenceId} onChange={(e) => setFormData({ ...formData, referenceId: e.target.value })} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500 outline-none" placeholder="e.g. S. 73, N. 10/2023, etc." />
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">Notes regarding applicability</label>
                                <textarea value={formData.notes} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500 min-h-[80px] outline-none" placeholder="Why is this reference applicable here?" />
                            </div>
                        </div>
                        <div className="p-5 border-t border-slate-100 bg-slate-50 flex justify-end gap-3 rounded-b-xl">
                            <button onClick={() => setShowModal(false)} className="px-4 py-2 text-sm text-slate-600 font-bold hover:bg-slate-200 bg-white border border-slate-300 rounded-lg transition-colors">
                                Cancel
                            </button>
                            <button onClick={handleSaveReference} className="flex items-center gap-2 bg-blue-600 text-white px-5 py-2 rounded-lg text-sm hover:bg-blue-700 shadow-md font-bold transition-all">
                                <Save size={16} /> Link Reference
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ReferencesTab;
