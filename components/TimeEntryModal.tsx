import React, { useState, useEffect } from 'react';
import { X, Clock, Save, Calculator, AlertCircle } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { useAuth } from '../contexts/AuthContext';
import SearchableSelect from './SearchableSelect';

interface TimeEntryModalProps {
    isOpen: boolean;
    onClose: () => void;
    noticeId?: number; // Optional: If provided, locks specific notice
    onSave?: () => void; // Optional callback after save
}

export default function TimeEntryModal({ isOpen, onClose, noticeId, onSave }: TimeEntryModalProps) {
    const { user } = useAuth();
    const [formData, setFormData] = useState({
        noticeId: noticeId || 0,
        defectId: 0,
        date: new Date().toISOString().split('T')[0],
        startTime: '',
        endTime: '',
        hoursSpent: 0,
        description: ''
    });

    const notices = useLiveQuery(() => db.notices.where('status').notEqual('Closed').toArray()) || [];
    const taxpayers = useLiveQuery(() => db.taxpayers.toArray()) || [];
    const defects = useLiveQuery(() => db.defects.toArray()) || [];

    // Hierarchical Selection State
    const [selectedTaxpayer, setSelectedTaxpayer] = useState('');

    // Filter notices based on selected taxpayer
    const filteredNotices = React.useMemo(() => {
        if (!selectedTaxpayer) return notices;
        return notices.filter(n => n.gstin === selectedTaxpayer);
    }, [notices, selectedTaxpayer]);

    // Filter defects based on selected notice
    const filteredDefects = React.useMemo(() => {
        if (!formData.noticeId) return [];
        return defects.filter(d => d.noticeId === formData.noticeId);
    }, [defects, formData.noticeId]);

    // Auto-lock taxpayer if noticeId is provided
    useEffect(() => {
        if (noticeId) {
            const linkedNotice = notices.find(n => n.id === noticeId);
            if (linkedNotice) {
                setSelectedTaxpayer(linkedNotice.gstin);
            }
        }
    }, [noticeId, notices]);

    // Auto-calculate duration when times change
    useEffect(() => {
        if (formData.startTime && formData.endTime) {
            const start = new Date(`2000-01-01T${formData.startTime}`);
            const end = new Date(`2000-01-01T${formData.endTime}`);

            if (end > start) {
                const diffMs = end.getTime() - start.getTime();
                const diffHrs = diffMs / (1000 * 60 * 60);
                setFormData(prev => ({ ...prev, hoursSpent: parseFloat(diffHrs.toFixed(2)) }));
            }
        }
    }, [formData.startTime, formData.endTime]);

    // Update form if noticeId prop changes
    useEffect(() => {
        if (noticeId) setFormData(prev => ({ ...prev, noticeId }));
    }, [noticeId]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.noticeId || !formData.date || !formData.hoursSpent) {
            alert("Please fill all required fields");
            return;
        }

        try {
            await db.timeSheets.add({
                noticeId: formData.noticeId,
                defectId: formData.defectId || undefined,
                teamMember: user?.username || 'System',
                date: formData.date,
                startTime: formData.startTime,
                endTime: formData.endTime,
                hoursSpent: formData.hoursSpent,
                description: formData.description || 'Logged via Quick Entry'
            });

            await db.auditLogs.add({
                entityType: 'TimeSheet',
                entityId: 'LOG',
                action: 'Create',
                timestamp: new Date().toISOString(),
                user: user?.username || 'System',
                details: `Logged ${formData.hoursSpent}h for Notice #${formData.noticeId}`
            });

            alert('Time logged successfully!');
            onSave?.();
            onClose();
            // Reset form partly
            setFormData(prev => ({ ...prev, description: '', startTime: '', endTime: '', hoursSpent: 0, defectId: 0 }));
            setSelectedTaxpayer(''); // Reset selection
        } catch (error) {
            console.error("Failed to save log:", error);
            alert("Failed to save time entry.");
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-md animate-in zoom-in-95 overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                    <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                        <Clock className="text-blue-600" size={20} />
                        Add Time Entry
                    </h3>
                    <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors">
                        <X size={20} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    {/* Notice Selection (if not locked) */}
                    {!noticeId && (
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">Select Client</label>
                                <SearchableSelect
                                    options={taxpayers.map(t => ({ label: `${t.tradeName} (${t.gstin})`, value: t.gstin }))}
                                    value={selectedTaxpayer}
                                    onChange={(val) => { setSelectedTaxpayer(val as string); setFormData({ ...formData, noticeId: 0, defectId: 0 }); }}
                                    placeholder="Search Client..."
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">Select Case ARN <span className="text-red-500">*</span></label>
                                <SearchableSelect
                                    options={filteredNotices.map(n => ({ label: `${n.arn || n.noticeNumber} - ${n.caseType || n.noticeType}`, value: n.id! }))}
                                    value={formData.noticeId}
                                    onChange={(val) => setFormData({ ...formData, noticeId: Number(val), defectId: 0 })}
                                    placeholder="Search Case ARN..."
                                    disabled={!selectedTaxpayer && notices.length > 100}
                                />
                                {selectedTaxpayer && filteredNotices.length === 0 && <p className="text-xs text-red-500 mt-1">No active cases found for this client.</p>}
                            </div>
                        </div>
                    )}

                    {/* Defect Selection (Optional) - Only if Notice is Selected */}
                    {formData.noticeId > 0 && (
                        <div>
                            <label className="block text-sm font-bold text-slate-700 mb-1 flex justify-between">
                                <span>Select Defect <span className="text-slate-400 font-normal">(Optional)</span></span>
                                {filteredDefects.length === 0 && <span className="text-xs text-slate-400 italic">No defects linked</span>}
                            </label>
                            <SearchableSelect
                                options={filteredDefects.map(d => ({ label: `${d.defectType} - ${d.section}`, value: d.id! }))}
                                value={formData.defectId}
                                onChange={(val) => setFormData({ ...formData, defectId: Number(val) })}
                                placeholder="Link to specific defect..."
                                disabled={filteredDefects.length === 0}
                            />
                        </div>
                    )}

                    <div>
                        <label className="block text-sm font-bold text-slate-700 mb-1">Date</label>
                        <input
                            type="date"
                            required
                            value={formData.date}
                            onChange={e => setFormData({ ...formData, date: e.target.value })}
                            className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-600 mb-1">From Time</label>
                            <input
                                type="time"
                                value={formData.startTime}
                                onChange={e => setFormData({ ...formData, startTime: e.target.value })}
                                className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-600 mb-1">To Time</label>
                            <input
                                type="time"
                                value={formData.endTime}
                                onChange={e => setFormData({ ...formData, endTime: e.target.value })}
                                className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                        </div>
                    </div>

                    <div className="bg-blue-50 p-3 rounded-lg border border-blue-100 flex items-center justify-between">
                        <span className="text-sm text-blue-800 font-medium flex items-center gap-2"><Calculator size={16} /> Calculated Duration:</span>
                        <input
                            type="number"
                            step="0.1"
                            min="0"
                            required
                            value={formData.hoursSpent}
                            onChange={e => setFormData({ ...formData, hoursSpent: parseFloat(e.target.value) })}
                            className="w-24 p-1 text-right font-bold text-blue-700 bg-white border border-blue-200 rounded focus:outline-none"
                        />
                        <span className="text-sm text-blue-600 ml-1">Hrs</span>
                    </div>

                    <div>
                        <label className="block text-sm font-bold text-slate-700 mb-1">Description</label>
                        <textarea
                            rows={3}
                            placeholder="Brief description of work done..."
                            value={formData.description}
                            onChange={e => setFormData({ ...formData, description: e.target.value })}
                            className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                        />
                    </div>

                    <div className="pt-2">
                        <button
                            type="submit"
                            className="w-full bg-blue-600 text-white py-2.5 rounded-lg hover:bg-blue-700 font-bold shadow-sm flex items-center justify-center gap-2 transition-transform active:scale-95"
                        >
                            <Save size={18} /> Save Time Entry
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
