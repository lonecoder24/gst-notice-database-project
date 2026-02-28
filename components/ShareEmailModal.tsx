
import React, { useState, useEffect } from 'react';
import { X, Mail, FileText, Plus, Save, Trash2, Paperclip, Check } from 'lucide-react';
import { db } from '../db';
import { EmailTemplate, Notice, Taxpayer, DocumentMeta } from '../types';
import { useLiveQuery } from 'dexie-react-hooks';

interface ShareEmailModalProps {
    isOpen: boolean;
    onClose: () => void;
    notice: Notice;
    taxpayer?: Taxpayer;
    documents?: DocumentMeta[];
}

const ShareEmailModal: React.FC<ShareEmailModalProps> = ({ isOpen, onClose, notice, taxpayer, documents = [] }) => {
    const templates = useLiveQuery(() => db.emailTemplates.toArray());
    const [selectedTemplateId, setSelectedTemplateId] = useState<number | 'new'>('new');

    const [emailData, setEmailData] = useState({
        subject: '',
        body: '',
        attachments: [] as number[] // IDs of selected documents
    });

    const [newTemplateName, setNewTemplateName] = useState('');
    const [isSavingTemplate, setIsSavingTemplate] = useState(false);

    // Load template when checking selectedTemplateId
    useEffect(() => {
        if (selectedTemplateId === 'new') {
            // Default blank or simple
            setEmailData(prev => ({ ...prev, subject: `Regarding Notice ${notice.noticeNumber}`, body: `Dear ${taxpayer?.tradeName || 'Sir/Madam'},\n\nPlease find attached the notice details.\n\nRegards,` }));
        } else if (templates) {
            const tmpl = templates.find(t => t.id === selectedTemplateId);
            if (tmpl) {
                // Replace variables
                let subject = tmpl.subject.replace(/{noticeNumber}/g, notice.noticeNumber);
                let body = tmpl.body
                    .replace(/{taxpayerName}/g, taxpayer?.tradeName || '')
                    .replace(/{noticeNumber}/g, notice.noticeNumber)
                    .replace(/{dueDate}/g, notice.dueDate);

                setEmailData(prev => ({ ...prev, subject, body }));
            }
        }
    }, [selectedTemplateId, templates, notice, taxpayer]);

    const handleSend = () => {
        const mailtoLink = `mailto:${taxpayer?.email || ''}?subject=${encodeURIComponent(emailData.subject)}&body=${encodeURIComponent(emailData.body)}`;

        // Logic for attachments: We cannot attach via mailto.
        // We will copy file paths to clipboard or show a message
        if (emailData.attachments.length > 0) {
            const selectedDocs = documents.filter(d => emailData.attachments.includes(d.id!));
            const fileList = selectedDocs.map(d => d.fileName).join(', ');
            alert(`Opening email client...\n\nPlease manually attach these files:\n${fileList}`);
        }

        window.open(mailtoLink, '_blank');
        onClose();
    };

    const handleSaveTemplate = async () => {
        if (!newTemplateName) return alert("Enter template name");
        await db.emailTemplates.add({
            name: newTemplateName,
            subject: emailData.subject, // Save raw or with placeholders? ideally placeholders if user typed them. 
            // For now, simple save of CURRENT text. 
            // To be advanced, would need to revert replacements, but that's hard.
            // Let's assume user is creating a template from scratch in "New" mode with placeholders
            body: emailData.body
        });
        setNewTemplateName('');
        setIsSavingTemplate(false);
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto flex flex-col">
                <div className="flex justify-between items-center p-4 border-b">
                    <h3 className="font-bold text-lg flex items-center gap-2">
                        <Mail size={20} className="text-blue-600" /> Compose Email
                    </h3>
                    <button onClick={onClose}><X size={24} /></button>
                </div>

                <div className="p-6 space-y-4 flex-1 overflow-y-auto">
                    {/* Template Selection */}
                    <div>
                        <label className="block text-sm font-bold text-slate-700 mb-1">Load Template</label>
                        <select
                            className="w-full border p-2 rounded"
                            value={selectedTemplateId}
                            onChange={e => setSelectedTemplateId(e.target.value === 'new' ? 'new' : Number(e.target.value))}
                        >
                            <option value="new">Start Fresh / Custom</option>
                            {templates?.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                        </select>
                    </div>

                    {/* Subject */}
                    <div>
                        <label className="block text-sm font-bold text-slate-700 mb-1">Subject</label>
                        <input
                            className="w-full border p-2 rounded"
                            value={emailData.subject}
                            onChange={e => setEmailData({ ...emailData, subject: e.target.value })}
                        />
                    </div>

                    {/* Body */}
                    <div>
                        <label className="block text-sm font-bold text-slate-700 mb-1">Message Body</label>
                        <textarea
                            className="w-full border p-2 rounded h-40 resize-none font-mono text-sm"
                            value={emailData.body}
                            onChange={e => setEmailData({ ...emailData, body: e.target.value })}
                        />
                        <p className="text-xs text-slate-500 mt-1">
                            Available variables for templates: {'{taxpayerName}'}, {'{noticeNumber}'}, {'{dueDate}'}
                        </p>
                    </div>

                    {/* Attachments */}
                    <div>
                        <label className="block text-sm font-bold text-slate-700 mb-2 flex justify-between">
                            <span>Attachments ({emailData.attachments.length})</span>
                            <span className="text-xs font-normal text-slate-500">*Cannot auto-attach to mail client</span>
                        </label>
                        <div className="border rounded-lg max-h-40 overflow-y-auto p-2 space-y-1">
                            {documents.length === 0 && <p className="text-sm text-slate-400 text-center py-2">No documents available.</p>}
                            {documents.map(doc => (
                                <div key={doc.id} className="flex items-center gap-2 p-2 hover:bg-slate-50 rounded">
                                    <input
                                        type="checkbox"
                                        checked={emailData.attachments.includes(doc.id!)}
                                        onChange={e => {
                                            if (e.target.checked) setEmailData(prev => ({ ...prev, attachments: [...prev.attachments, doc.id!] }));
                                            else setEmailData(prev => ({ ...prev, attachments: prev.attachments.filter(id => id !== doc.id!) }));
                                        }}
                                    />
                                    <FileText size={16} className="text-slate-400" />
                                    <span className="text-sm truncate flex-1">{doc.fileName}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Save Template Option */}
                    {selectedTemplateId === 'new' && (
                        <div className="flex items-center gap-2 pt-2 border-t mt-4">
                            {!isSavingTemplate ? (
                                <button onClick={() => setIsSavingTemplate(true)} className="text-blue-600 text-sm hover:underline flex items-center gap-1">
                                    <Save size={14} /> Save as new template
                                </button>
                            ) : (
                                <div className="flex gap-2 items-center w-full">
                                    <input
                                        placeholder="Template Name..."
                                        className="border p-1.5 rounded text-sm flex-1"
                                        value={newTemplateName}
                                        onChange={e => setNewTemplateName(e.target.value)}
                                    />
                                    <button onClick={handleSaveTemplate} className="bg-green-600 text-white px-3 py-1.5 rounded text-sm">Save</button>
                                    <button onClick={() => setIsSavingTemplate(false)} className="text-slate-500 text-sm">Cancel</button>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <div className="p-4 border-t flex justify-end gap-3 bg-slate-50 rounded-b-xl">
                    <button onClick={onClose} className="px-4 py-2 text-slate-600 hover:bg-slate-200 rounded-lg">Cancel</button>
                    <button onClick={handleSend} className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-bold flex items-center gap-2">
                        <Mail size={18} /> Open Mail Client
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ShareEmailModal;
