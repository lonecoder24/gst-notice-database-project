import React, { useState, useEffect } from 'react';
import { db } from '../../db';
import { Calculator } from 'lucide-react';

const MaintenanceView: React.FC = () => {
    const [reminderDays, setReminderDays] = useState(3);
    const [interestRate, setInterestRate] = useState(18);

    useEffect(() => {
        db.appConfig.get({ key: 'notification_reminder_days' }).then(config => {
            if (config && config.value) setReminderDays(Number(config.value));
        });
    }, []);

    const handleSaveReminderSettings = async () => {
        const config = await db.appConfig.get({ key: 'notification_reminder_days' });
        if (config) {
            await db.appConfig.update(config.id!, { value: reminderDays });
        } else {
            await db.appConfig.add({ key: 'notification_reminder_days', value: reminderDays });
        }
        alert('Settings Saved');
    };

    return (
        <div className="animate-in fade-in slide-in-from-right-4 duration-300 max-w-lg">
            <h3 className="font-black text-slate-800 text-xl mb-6 flex items-center gap-3"><Calculator className="text-slate-600" /> System Maintenance</h3>
            <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-6">
                <div>
                    <h4 className="font-bold text-slate-800 mb-2">Notification Settings</h4>
                    <div className="flex items-center gap-3">
                        <input type="number" className="w-20 p-2 border border-slate-200 rounded-lg text-center font-bold outline-none focus:ring-2 focus:ring-blue-500" value={reminderDays} onChange={e => setReminderDays(parseInt(e.target.value))} />
                        <span className="text-sm text-slate-500">Days before deadline to trigger alert</span>
                    </div>
                    <button onClick={handleSaveReminderSettings} className="mt-3 text-xs font-bold text-blue-600 bg-blue-50 px-3 py-1.5 rounded-lg hover:bg-blue-100 transition-colors">Save Setting</button>
                </div>

                <div className="pt-6 border-t border-slate-100">
                    <h4 className="font-bold text-slate-800 mb-2">Global Interest Rate</h4>
                    <p className="text-xs text-slate-500 mb-3">Default interest rate for calculators.</p>
                    <div className="flex items-center gap-3">
                        <input type="number" className="w-20 p-2 border border-slate-200 rounded-lg text-center font-bold outline-none focus:ring-2 focus:ring-blue-500" value={interestRate} onChange={e => setInterestRate(parseFloat(e.target.value))} />
                        <span className="font-bold text-slate-700">%</span>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default MaintenanceView;
