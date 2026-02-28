import React from 'react';
import { ArrowLeft, MessageCircle, Mail, FileText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Notice } from '../../../types';

interface NoticeTopBarProps {
    isNew: boolean;
    notice?: Notice;
}

export default function NoticeTopBar({ isNew, notice }: NoticeTopBarProps) {
    const navigate = useNavigate();

    const handleWhatsAppShare = () => {
        if (!notice) return;
        const text = `GST Notice Update: Reference ${notice.noticeNumber} has been updated for GSTIN ${notice.gstin}. Current Status: ${notice.status}.`;
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
    };

    const handleEmailShare = () => {
        if (!notice) return;
        const subject = `GST Notice Update: ${notice.noticeNumber}`;
        const body = `Please find the latest update regarding Notice Reference: ${notice.noticeNumber}\n\nGSTIN: ${notice.gstin}\nStatus: ${notice.status}\n\nThis is a system-generated update.`;
        window.open(`mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`);
    };

    return (
        <div className="bg-white px-6 py-4 border-b border-slate-200 flex items-center justify-between shadow-sm z-10">
            <div className="flex items-center gap-4">
                <button onClick={() => navigate('/notices')} className="p-2 hover:bg-slate-100 rounded-full transition-colors text-slate-500">
                    <ArrowLeft size={20} />
                </button>
                <div>
                    <h1 className="text-xl font-bold text-slate-800 tracking-tight">
                        {isNew ? 'Create New Notice' : `Notice: ${notice?.noticeNumber || 'Unknown'}`}
                    </h1>
                    {!isNew && <p className="text-xs text-slate-500 mt-0.5">{notice?.gstin}</p>}
                </div>
            </div>
            {!isNew && (
                <div className="flex items-center gap-3">
                    <button onClick={handleWhatsAppShare} className="p-2.5 bg-green-500 text-white rounded-lg hover:bg-green-600 shadow-sm transition-all" title="Share via WhatsApp">
                        <MessageCircle size={18} />
                    </button>
                    <button onClick={handleEmailShare} className="p-2.5 bg-slate-500 text-white rounded-lg hover:bg-slate-600 shadow-sm transition-all" title="Share via Email">
                        <Mail size={18} />
                    </button>
                    <button onClick={() => navigate('/billing', { state: { createFromNotices: [notice] } })} className="flex items-center gap-2 bg-green-600 text-white px-4 py-2.5 rounded-lg hover:bg-green-700 shadow-sm transition-all font-medium" title="Create Invoice for this Notice">
                        <FileText size={18} /> Quick Invoice
                    </button>
                </div>
            )}
        </div>
    );
}
