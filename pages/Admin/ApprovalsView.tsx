import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db';
import { ChangeRequest } from '../../types';
import { CheckCircle } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

const ApprovalsView: React.FC = () => {
    const pendingRequests = useLiveQuery(() => db.changeRequests.where('status').equals('Pending').toArray());
    const { user: currentUser } = useAuth();

    const handleApproveRequest = async (req: ChangeRequest) => {
        try {
            // Dynamic Table Mapping
            let table: any;
            if (req.entityType === 'Notice') table = db.notices;
            else if (req.entityType === 'Taxpayer') table = db.taxpayers;
            else if (req.entityType === 'Defect') table = db.defects;

            if (!table) return alert('Unknown entity type');

            if (req.action === 'Update' && req.entityId) {
                await table.update(req.entityId, req.payload);
            } else if (req.action === 'Create') {
                await table.add(req.payload);
            }

            await db.changeRequests.update(req.id!, { status: 'Approved' });
            await db.auditLogs.add({
                entityType: 'System', entityId: 'APPROVAL', action: 'Approve', timestamp: new Date().toISOString(),
                user: currentUser?.username || 'System', details: `Approved request #${req.id}: ${req.summary}`
            });
        } catch (e) {
            console.error(e);
            alert('Error approving request');
        }
    };

    const handleRejectRequest = async (id: number) => {
        if (confirm('Reject this request?')) {
            await db.changeRequests.update(id, { status: 'Rejected' });
        }
    };

    return (
        <div className="animate-in fade-in slide-in-from-right-4 duration-300 space-y-6">
            <div>
                <h3 className="font-black text-slate-800 text-xl tracking-tight mb-2">Pending Change Requests</h3>
                <p className="text-sm text-slate-500">Review edits made by Associates.</p>
            </div>
            {pendingRequests && pendingRequests.length > 0 ? (
                <div className="grid grid-cols-1 gap-4">
                    {pendingRequests.map(req => (
                        <div key={req.id} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm hover:shadow-md transition-shadow">
                            <div className="flex justify-between items-start">
                                <div>
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className={`px-2 py-0.5 rounded-full text-xs font-bold uppercase ${req.action === 'Create' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'}`}>{req.action}</span>
                                        <span className="text-sm font-bold text-slate-700">{req.entityType}</span>
                                    </div>
                                    <h4 className="font-bold text-slate-800 text-lg">{req.summary}</h4>
                                    <p className="text-xs text-slate-500 mt-1">Requested by <b>{req.requestedBy}</b> on {new Date(req.timestamp).toLocaleString()}</p>
                                </div>
                                <div className="flex gap-2">
                                    <button onClick={() => handleApproveRequest(req)} className="bg-green-600 text-white px-4 py-2 rounded-xl text-sm font-bold shadow-md hover:bg-green-700 transition-all">Approve</button>
                                    <button onClick={() => handleRejectRequest(req.id!)} className="bg-white border border-slate-300 text-slate-600 px-4 py-2 rounded-xl text-sm font-bold hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition-all">Reject</button>
                                </div>
                            </div>
                            <div className="mt-4 bg-slate-50 p-3 rounded-lg text-xs font-mono text-slate-600 overflow-x-auto border border-slate-200">
                                {JSON.stringify(req.payload, null, 2)}
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="text-center py-20 text-slate-400 bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200">
                    <CheckCircle size={48} className="mx-auto mb-4 text-slate-300" />
                    <p>No pending approvals.</p>
                </div>
            )}
        </div>
    );
};

export default ApprovalsView;
