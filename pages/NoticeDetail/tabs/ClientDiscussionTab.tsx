import React, { useState, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../../db';
import { ClientDiscussion } from '../../../types';
import { useAuth } from '../../../contexts/AuthContext';
import { MessageCircle, Phone, Mail, Users, Clock, Send, Paperclip, CheckCircle, AlertCircle, Calendar, FileIcon, X, Download } from 'lucide-react';
import { formatDate } from '../../../utils/formatting';

const ClientDiscussionTab: React.FC<{ noticeId: number }> = ({ noticeId }) => {
    const { user, checkPermission } = useAuth();
    const canEdit = checkPermission('edit_notices');
    const discussions = useLiveQuery(() => db.clientDiscussions.where('noticeId').equals(noticeId).reverse().sortBy('timestamp'), [noticeId]);

    const [type, setType] = useState<'Call' | 'Email' | 'WhatsApp' | 'Meeting'>('WhatsApp');
    const [summary, setSummary] = useState('');
    const [nextSteps, setNextSteps] = useState('');
    const [clientPending, setClientPending] = useState(false);
    const [reminderDate, setReminderDate] = useState('');
    const [attachments, setAttachments] = useState<{ fileName: string; fileType: string; size: number; fileData: Blob }[]>([]);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!e.target.files) return;
        Array.from(e.target.files).forEach(file => {
            setAttachments(prev => [...prev, {
                fileName: file.name,
                fileType: file.type || 'application/octet-stream',
                size: file.size,
                fileData: file.slice(0, file.size, file.type)
            }]);
        });
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const removeAttachment = (index: number) => {
        setAttachments(prev => prev.filter((_, i) => i !== index));
    };

    const handleDownload = (attachment: { fileName: string; fileData: Blob }) => {
        const url = URL.createObjectURL(attachment.fileData);
        const a = document.createElement('a');
        a.href = url;
        a.download = attachment.fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const getTypeIcon = (t: string) => {
        switch (t) {
            case 'Call': return <Phone size={14} />;
            case 'Email': return <Mail size={14} />;
            case 'WhatsApp': return <MessageCircle size={14} />;
            case 'Meeting': return <Users size={14} />;
            default: return <MessageCircle size={14} />;
        }
    };

    const getTypeColor = (t: string) => {
        switch (t) {
            case 'Call': return 'bg-indigo-100 text-indigo-700 border-indigo-200';
            case 'Email': return 'bg-blue-100 text-blue-700 border-blue-200';
            case 'WhatsApp': return 'bg-green-100 text-green-700 border-green-200';
            case 'Meeting': return 'bg-purple-100 text-purple-700 border-purple-200';
            default: return 'bg-slate-100 text-slate-700 border-slate-200';
        }
    };

    const handleAddDiscussion = async () => {
        if (!summary.trim()) return alert("Summary cannot be empty");

        try {
            const timestamp = new Date().toISOString();
            await db.clientDiscussions.add({
                noticeId,
                timestamp,
                type,
                summary,
                nextSteps,
                clientPending,
                reminderDate: reminderDate || undefined,
                attachments: attachments.length > 0 ? attachments : undefined,
                createdBy: user?.username || 'Unknown'
            });

            // If reminderDate is set, hook into Notification system
            if (reminderDate) {
                // Determine if the reminder date is strictly in the future
                const targetTimestamp = new Date(reminderDate).getTime();
                // We add a notification for the scheduled date.
                // Normally a cron checks this, but for Dexie we just schedule a future notification payload
                await db.notifications.add({
                    title: `Follow-up Required: Client ${type}`,
                    message: `Scheduled follow-up regarding: "${summary.substring(0, 50)}..."`,
                    type: 'warning',
                    isRead: false,
                    createdAt: new Date(reminderDate).toISOString(), // It will appear at this time
                    link: `/notices/${noticeId}`
                });
            }

            // Reset form
            setSummary('');
            setNextSteps('');
            setClientPending(false);
            setReminderDate('');
            setAttachments([]);
        } catch (error) {
            console.error("Error saving discussion:", error);
            alert("Failed to save discussion");
        }
    };

    return (
        <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in duration-300 pb-12">

            {/* NEW ENTRY HEADER & FORM */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
                    <h3 className="font-bold text-slate-800 flex items-center gap-2">
                        <MessageCircle size={18} className="text-blue-600" /> Log Client Communication
                    </h3>
                </div>

                {canEdit ? (
                    <div className="p-6 space-y-4">
                        <div className="flex gap-4">
                            {/* Type Selector (Pills) */}
                            <div className="flex bg-slate-100 p-1 rounded-lg">
                                {['Call', 'Email', 'WhatsApp', 'Meeting'].map(t => (
                                    <button
                                        key={t}
                                        onClick={() => setType(t as any)}
                                        className={`flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-semibold transition-all ${type === t ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                                    >
                                        {getTypeIcon(t)} {t}
                                    </button>
                                ))}
                            </div>

                            {/* Flags */}
                            <label className={`flex items-center gap-2 px-4 py-2 rounded-lg border cursor-pointer border-slate-200 hover:bg-slate-50 transition-colors ${clientPending ? 'bg-orange-50 border-orange-200 text-orange-700' : 'text-slate-600'}`}>
                                <input type="checkbox" checked={clientPending} onChange={(e) => setClientPending(e.target.checked)} className="rounded text-orange-500 focus:ring-orange-500" />
                                <span className="text-sm font-bold flex items-center gap-1"><AlertCircle size={14} /> Waiting on Client</span>
                            </label>
                        </div>

                        <div>
                            <textarea
                                value={summary}
                                onChange={(e) => setSummary(e.target.value)}
                                placeholder={`What was discussed during the ${type.toLowerCase()}...?`}
                                className="w-full p-4 border border-slate-300 rounded-lg h-24 resize-none focus:ring-2 focus:ring-blue-500 outline-none text-sm placeholder:text-slate-400"
                            />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Next Steps / Action Items</label>
                                <input
                                    type="text"
                                    value={nextSteps}
                                    onChange={(e) => setNextSteps(e.target.value)}
                                    placeholder="e.g. Awaiting GSTR-3B copy"
                                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase mb-1 flex items-center gap-1.5"><Calendar size={12} /> Follow-Up Reminder Date</label>
                                <input
                                    type="date"
                                    value={reminderDate}
                                    onChange={(e) => setReminderDate(e.target.value)}
                                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                                />
                            </div>
                        </div>

                        {attachments.length > 0 && (
                            <div className="flex flex-wrap gap-2 mt-3">
                                {attachments.map((file, idx) => (
                                    <div key={idx} className="flex items-center gap-1.5 bg-blue-50 text-blue-700 px-2.5 py-1 rounded-md border border-blue-200 text-xs font-semibold">
                                        <FileIcon size={12} />
                                        <span className="max-w-[150px] truncate" title={file.fileName}>{file.fileName}</span>
                                        <button onClick={() => removeAttachment(idx)} className="ml-1 text-blue-400 hover:text-red-500 transition-colors">
                                            <X size={14} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="flex justify-between items-center pt-2 border-t border-slate-100 mt-4">
                            <input type="file" ref={fileInputRef} onChange={handleFileSelect} className="hidden" multiple />
                            <button onClick={() => fileInputRef.current?.click()} className="text-sm text-slate-500 hover:text-slate-800 flex items-center gap-1.5 font-medium px-3 py-1.5 rounded hover:bg-slate-100">
                                <Paperclip size={16} /> Attach File
                            </button>
                            <button
                                onClick={handleAddDiscussion}
                                disabled={!summary.trim()}
                                className="flex items-center gap-2 bg-blue-600 text-white px-6 py-2.5 rounded-lg hover:bg-blue-700 font-bold disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                            >
                                <Send size={16} /> Log Discussion
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="p-6 text-center text-slate-500 text-sm">
                        You do not have permission to add discussion entries.
                    </div>
                )}
            </div>

            {/* TIMELINE FEED */}
            <div className="relative pl-6">
                <div className="absolute left-[31px] top-6 bottom-0 w-0.5 bg-slate-200"></div>

                {discussions && discussions.length > 0 ? (
                    <div className="space-y-6">
                        {discussions.map(log => (
                            <div key={log.id} className="relative pl-8">
                                {/* Timeline Dot */}
                                <div className={`absolute left-[-13px] top-4 w-7 h-7 rounded-full border-4 border-white flex items-center justify-center shadow-sm ${getTypeColor(log.type)}`}>
                                    {getTypeIcon(log.type)}
                                </div>

                                {/* Timeline Card */}
                                <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm hover:shadow-md transition-shadow">
                                    <div className="flex justify-between items-start mb-3">
                                        <div className="flex items-center gap-3">
                                            <span className="font-bold text-slate-800 text-sm">{log.createdBy}</span>
                                            <span className="text-xs text-slate-400 flex items-center gap-1"><Clock size={12} /> {formatDate(log.timestamp)}</span>
                                        </div>
                                        <div className="flex gap-2">
                                            {log.clientPending && (
                                                <span className="bg-orange-100 text-orange-700 text-xs px-2.5 py-1 rounded-full font-bold flex items-center gap-1">
                                                    <AlertCircle size={12} /> Waiting on Client
                                                </span>
                                            )}
                                            {log.reminderDate && (
                                                <span className="bg-blue-50 border border-blue-100 text-blue-700 text-xs px-2.5 py-1 rounded-full font-medium flex items-center gap-1">
                                                    <Calendar size={12} className="text-blue-500" /> Reminder: {formatDate(log.reminderDate)}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <p className="text-slate-700 text-sm whitespace-pre-wrap leading-relaxed">{log.summary}</p>

                                    {log.nextSteps && (
                                        <div className="mt-4 bg-slate-50 border border-slate-200 rounded-lg p-3 flex gap-3">
                                            <div className="mt-0.5 text-blue-500"><CheckCircle size={16} /></div>
                                            <div>
                                                <p className="text-xs font-bold text-slate-500 uppercase">Next Steps</p>
                                                <p className="text-sm text-slate-800 font-medium mt-0.5">{log.nextSteps}</p>
                                            </div>
                                        </div>
                                    )}

                                    {log.attachments && log.attachments.length > 0 && (
                                        <div className="mt-4 flex flex-wrap gap-2">
                                            {log.attachments.map((file, idx) => (
                                                <button
                                                    key={idx}
                                                    onClick={() => handleDownload(file as any)}
                                                    className="flex items-center gap-2 bg-white border border-slate-200 text-slate-700 hover:border-blue-300 hover:text-blue-600 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors shadow-sm"
                                                    title={`Download ${file.fileName}`}
                                                >
                                                    <FileIcon size={14} className="text-slate-400" />
                                                    <span className="max-w-[200px] truncate">{file.fileName}</span>
                                                    <Download size={12} className="opacity-50 ml-1" />
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="text-center py-16 text-slate-400">
                        <MessageCircle size={48} className="mx-auto mb-4 opacity-30 text-slate-400" />
                        <p className="font-bold text-slate-600 text-lg">No discussions logged yet</p>
                        <p className="text-sm mt-1 max-w-sm mx-auto">Track all your client communications, phone calls, and WhatsApp messages here.</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ClientDiscussionTab;
