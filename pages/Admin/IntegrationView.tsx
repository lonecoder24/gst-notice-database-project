import React, { useState, useEffect } from 'react';
import { db } from '../../db';
import { CloudCog } from 'lucide-react';

const IntegrationView: React.FC = () => {
    const [apiConfig, setApiConfig] = useState({
        baseUrl: 'https://api.gst.gov.in/v1',
        clientId: '',
        clientSecret: ''
    });

    useEffect(() => {
        db.appConfig.get({ key: 'api_config' }).then(config => {
            if (config && config.value) {
                setApiConfig({
                    baseUrl: config.value.baseUrl || 'https://api.gst.gov.in/v1',
                    clientId: config.value.clientId || '',
                    clientSecret: config.value.clientSecret || ''
                });
            }
        });
    }, []);

    const handleSaveApiConfig = async () => {
        const config = await db.appConfig.get({ key: 'api_config' });
        if (config) {
            await db.appConfig.update(config.id!, { value: apiConfig });
        } else {
            await db.appConfig.add({ key: 'api_config', value: apiConfig });
        }
        alert('API Configuration Saved');
    };

    return (
        <div className="animate-in fade-in slide-in-from-right-4 duration-300 max-w-lg">
            <h3 className="font-black text-slate-800 text-xl mb-6 flex items-center gap-3"><CloudCog className="text-indigo-600" /> API Integration</h3>
            <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-4">
                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">GST Portal API URL</label>
                    <input type="text" className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 font-mono text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-all" value={apiConfig.baseUrl} onChange={e => setApiConfig({ ...apiConfig, baseUrl: e.target.value })} />
                </div>
                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Client ID</label>
                    <input type="text" className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 font-mono text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-all" value={apiConfig.clientId} onChange={e => setApiConfig({ ...apiConfig, clientId: e.target.value })} />
                </div>
                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Client Secret</label>
                    <input type="password" className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 font-mono text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-all" value={apiConfig.clientSecret} onChange={e => setApiConfig({ ...apiConfig, clientSecret: e.target.value })} />
                </div>
                <button onClick={handleSaveApiConfig} className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-lg shadow-indigo-200 transition-all mt-2">Save Configuration</button>
            </div>
        </div>
    );
};

export default IntegrationView;
