import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db';
import { Notice } from '../../types';
import { ArrowLeft, FileText, IndianRupee, Gavel, FolderOpen, History, Target, Activity, Clock, MessageCircle, Scale } from 'lucide-react';

// Tabs
import OverviewTab from './tabs/OverviewTab';
import DefectsTab from './tabs/DefectsTab';
import HearingsTab from './tabs/HearingsTab';
import DocumentsTab from './tabs/DocumentsTab';
import TimelineTab from './tabs/TimelineTab';
import AuditTab from './tabs/AuditTab';
import TimeTab from './tabs/TimeTab';
import RepliesTab from './tabs/RepliesTab';
import ReferencesTab from './tabs/ReferencesTab';
import ClientDiscussionTab from './tabs/ClientDiscussionTab';
import NoticeTopBar from './components/NoticeTopBar';

const NoticeDetailShell: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const isNew = id === 'new';
    const noticeId = (id && !isNaN(Number(id))) ? Number(id) : undefined;

    const [activeTab, setActiveTab] = useState<'info' | 'defects' | 'hearings' | 'documents' | 'history' | 'audit' | 'time' | 'replies' | 'references' | 'discussions'>('info');

    // Shell only fetches the core Notice object. Tabs fetch their own related data.
    const notice = useLiveQuery(() => noticeId ? db.notices.get(noticeId) : undefined, [noticeId]);

    // If not new, and we don't have notice yet (loading or 404)
    if (!isNew && noticeId && notice === undefined) {
        return <div className="p-8 text-center text-slate-500">Loading notice data...</div>;
    }

    const tabs = [
        { id: 'info', label: 'Notice Details', icon: FileText },
        ...(!isNew ? [
            { id: 'discussions', label: 'Client Discussion', icon: MessageCircle },
            { id: 'defects', label: 'Demand', icon: IndianRupee },
            { id: 'replies', label: 'Replies & Action', icon: Target },
            { id: 'documents', label: 'Documents', icon: FolderOpen },
            { id: 'hearings', label: 'Hearing & Status', icon: Gavel },
            { id: 'references', label: 'References', icon: Scale },
            { id: 'history', label: 'Timeline', icon: History },
            { id: 'audit', label: 'Audit Logs', icon: Activity },
            { id: 'time', label: 'Time Tracking', icon: Clock }
        ] : [])
    ];

    return (
        <div className="flex flex-col h-full bg-slate-50">
            <NoticeTopBar isNew={isNew} notice={notice} />

            {/* Tab Navigation */}
            <div className="bg-white border-b border-slate-200 px-6 flex overflow-x-auto hide-scrollbar z-10 shadow-sm">
                {tabs.map(tab => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id as any)}
                        className={`flex items-center gap-2 py-4 px-4 border-b-2 font-medium text-sm whitespace-nowrap transition-colors ${activeTab === tab.id ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50'}`}
                    >
                        <tab.icon size={16} className={activeTab === tab.id ? 'text-blue-600' : 'text-slate-400'} />
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* Content Area */}
            <div className="flex-1 overflow-y-auto p-6 scroll-smooth relative">
                {activeTab === 'info' && <OverviewTab notice={notice} isNew={isNew} />}
                {activeTab === 'discussions' && noticeId && <ClientDiscussionTab noticeId={noticeId} />}
                {activeTab === 'defects' && noticeId && <DefectsTab noticeId={noticeId} />}
                {activeTab === 'hearings' && noticeId && <HearingsTab noticeId={noticeId} />}
                {activeTab === 'documents' && noticeId && <DocumentsTab noticeId={noticeId} />}
                {activeTab === 'history' && noticeId && notice && <TimelineTab noticeId={noticeId} notice={notice} />}
                {activeTab === 'audit' && noticeId && <AuditTab noticeId={noticeId} />}
                {activeTab === 'time' && noticeId && <TimeTab noticeId={noticeId} />}
                {activeTab === 'replies' && noticeId && <RepliesTab noticeId={noticeId} />}
                {activeTab === 'references' && noticeId && <ReferencesTab noticeId={noticeId} />}
            </div>
        </div>
    );
};

export default NoticeDetailShell;
