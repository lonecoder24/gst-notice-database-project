import React, { useState } from 'react';
import { db } from '../../db';
import { Bell } from 'lucide-react';

const AlertsView: React.FC = () => {
    const [alertForm, setAlertForm] = useState<{ title: string; message: string; type: 'info' | 'warning' | 'critical' }>({ title: '', message: '', type: 'info' });

    const handleBroadcastAlert = async (e: React.FormEvent) => {
        e.preventDefault();
        await db.notifications.add({
            title: alertForm.title,
            message: alertForm.message,
            type: alertForm.type,
            isRead: false,
            createdAt: new Date().toISOString()
            // System wide (no userId)
        });
        setAlertForm({ title: '', message: '', type: 'info' });
        alert('Alert Broadcasted');
    };

    return (
        <div className="animate-in fade-in slide-in-from-right-4 duration-300 max-w-lg">
            <h3 className="font-black text-slate-800 text-xl mb-6 flex items-center gap-3"><Bell className="text-amber-500" /> Broadcast Alert</h3>
            <form onSubmit={handleBroadcastAlert} className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-4">
                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Title</label>
                    <input required type="text" className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:ring-2 focus:ring-amber-500 outline-none" value={alertForm.title} onChange={e => setAlertForm({ ...alertForm, title: e.target.value })} />
                </div>
                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Message</label>
                    <textarea required className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 h-24 resize-none focus:ring-2 focus:ring-amber-500 outline-none" value={alertForm.message} onChange={e => setAlertForm({ ...alertForm, message: e.target.value })} />
                </div>
                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Severity Level</label>
                    <div className="flex gap-4">
                        {['info', 'warning', 'critical'].map(t => (
                            <label key={t} className={`flex-1 p-3 rounded-xl border-2 cursor-pointer text-center font-bold text-sm capitalize transition-all ${alertForm.type === t ? (t === 'critical' ? 'border-red-500 bg-red-50 text-red-700' : t === 'warning' ? 'border-amber-500 bg-amber-50 text-amber-700' : 'border-blue-500 bg-blue-50 text-blue-700') : 'border-slate-100 bg-white text-slate-400 hover:border-slate-300'}`}>
                                <input type="radio" name="type" className="hidden" checked={alertForm.type === t} onChange={() => setAlertForm({ ...alertForm, type: t as any })} />
                                {t}
                            </label>
                        ))}
                    </div>
                </div>
                <button type="submit" className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold shadow-lg shadow-amber-200 transition-all mt-4">Send Broadcast</button>
            </form>
        </div>
    );
};

export default AlertsView;
