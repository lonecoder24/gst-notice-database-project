
import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { NoticeStatus, Notice, Taxpayer } from '../types';
import { Search, ChevronDown, ChevronRight, CheckCircle, AlertTriangle, Clock, ExternalLink, RefreshCw, AlertOctagon, Filter, FolderOpen, FileText, MinusCircle, UserCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const SLA_DAYS = 7; // SLA Rule: Review within 7 days

const ClientStatus: React.FC = () => {
    const navigate = useNavigate();
    const { user } = useAuth();
    const [search, setSearch] = useState('');
    const [showBreachesOnly, setShowBreachesOnly] = useState(false);
    const [expandedClients, setExpandedClients] = useState<number[]>([]);

    // New Filters & States
    const [inchargeFilter, setInchargeFilter] = useState('ALL');
    const [circleFilter, setCircleFilter] = useState('ALL');
    const [selectedClients, setSelectedClients] = useState<number[]>([]);

    // Fetch data
    const taxpayers = useLiveQuery(() => db.taxpayers.orderBy('tradeName').filter(t => t.status !== 'Dormant').toArray());
    const openNotices = useLiveQuery(() => db.notices.where('status').notEqual(NoticeStatus.CLOSED).toArray());

    // Helper to calculate days since a date
    const getDaysSince = (dateStr?: string | null) => {
        if (!dateStr) return Infinity; // Never checked
        const checked = new Date(dateStr);
        const today = new Date();
        const diffTime = Math.abs(today.getTime() - checked.getTime());
        return Math.floor(diffTime / (1000 * 60 * 60 * 24));
    };

    // Group data
    const clientData = React.useMemo(() => {
        if (!taxpayers || !openNotices) return [];

        const mapped = taxpayers.map(t => {
            const clientNotices = openNotices.filter(n => n.gstin === t.gstin);

            // Group by ARN
            const caseGroups: Record<string, { id: string, label: string, notices: Notice[], effectiveDate: string | null, daysSince: number }> = {};

            clientNotices.forEach(n => {
                const key = n.arn ? `CASE_${n.arn}` : `NOTICE_${n.id}`;
                const label = n.arn ? `Case ID: ${n.arn}` : `Notice: ${n.noticeNumber}`;

                if (!caseGroups[key]) {
                    caseGroups[key] = { id: key, label, notices: [], effectiveDate: null, daysSince: Infinity };
                }
                caseGroups[key].notices.push(n);
            });

            let maxDaysSinceForClient = 0;
            let slaBreachCount = 0;

            // Calculate effective status for each group
            const groupsArray = Object.values(caseGroups).map(group => {
                // Find the most recent check date in this group (Checking one notice implies checking the case)
                let latestDateStr: string | null = null;

                group.notices.forEach(n => {
                    if (n.lastCheckedDate) {
                        if (!latestDateStr || new Date(n.lastCheckedDate) > new Date(latestDateStr)) {
                            latestDateStr = n.lastCheckedDate;
                        }
                    }
                });

                group.effectiveDate = latestDateStr;
                group.daysSince = getDaysSince(latestDateStr);

                // Client level aggregation
                if (group.daysSince === Infinity) {
                    maxDaysSinceForClient = Infinity;
                } else if (maxDaysSinceForClient !== Infinity && group.daysSince > maxDaysSinceForClient) {
                    maxDaysSinceForClient = group.daysSince;
                }

                if (group.daysSince > SLA_DAYS) {
                    slaBreachCount++;
                }

                return group;
            }).sort((a, b) => b.daysSince - a.daysSince); // Sort groups by urgency

            // For clients with no active cases, use lastReviewedDate from taxpayer
            const clientReviewDays = getDaysSince(t.lastReviewedDate);
            const effectiveMaxDays = groupsArray.length === 0 ? clientReviewDays : maxDaysSinceForClient;
            const effectiveBreach = groupsArray.length === 0
                ? (clientReviewDays > SLA_DAYS)
                : slaBreachCount > 0;

            return {
                ...t,
                caseGroups: groupsArray,
                totalCases: groupsArray.length,
                noticeCount: clientNotices.length,
                maxDaysSince: effectiveMaxDays,
                slaBreachCount: groupsArray.length === 0 ? (clientReviewDays > SLA_DAYS ? 1 : 0) : slaBreachCount,
                hasBreach: effectiveBreach
            };
        });

        // Filter
        let filtered = mapped.filter(c =>
            c.tradeName.toLowerCase().includes(search.toLowerCase()) ||
            c.gstin.toLowerCase().includes(search.toLowerCase())
        );

        if (showBreachesOnly) {
            filtered = filtered.filter(c => c.hasBreach);
        }

        if (inchargeFilter !== 'ALL') {
            filtered = filtered.filter(c => (c.incharge || 'Unassigned') === inchargeFilter);
        }

        if (circleFilter !== 'ALL') {
            filtered = filtered.filter(c => (c.stateCircle || 'Unknown') === circleFilter);
        }

        // Sort: Breaches first, then Active Cases, then No Cases
        return filtered.sort((a, b) => {
            if (a.hasBreach && !b.hasBreach) return -1;
            if (!a.hasBreach && b.hasBreach) return 1;
            if (a.totalCases > 0 && b.totalCases === 0) return -1;
            if (a.totalCases === 0 && b.totalCases > 0) return 1;
            return 0;
        });

    }, [taxpayers, openNotices, search, showBreachesOnly, inchargeFilter, circleFilter]);

    // Calculate KPIs
    const kpis = React.useMemo(() => {
        let total = clientData.length;
        let pending = clientData.filter(c => c.hasBreach).length;
        let reviewed = total - pending;
        return { total, pending, reviewed };
    }, [clientData]);

    const uniqueIncharges = React.useMemo(() => {
        if (!taxpayers) return [];
        const set = new Set(taxpayers.map(t => t.incharge || 'Unassigned'));
        return Array.from(set).sort();
    }, [taxpayers]);

    const uniqueCircles = React.useMemo(() => {
        if (!taxpayers) return [];
        const set = new Set(taxpayers.map(t => t.stateCircle || 'Unknown'));
        return Array.from(set).sort();
    }, [taxpayers]);

    const toggleExpand = (id: number) => {
        setExpandedClients(prev => prev.includes(id) ? prev.filter(cid => cid !== id) : [...prev, id]);
    };

    const handleMarkGroupChecked = async (notices: Notice[]) => {
        const today = new Date().toISOString().split('T')[0];
        for (const n of notices) {
            await db.notices.update(n.id!, { lastCheckedDate: today });
        }
    };

    const handleMarkClientReviewed = async (client: Taxpayer) => {
        const today = new Date().toISOString().split('T')[0];
        await db.taxpayers.update(client.id!, { lastReviewedDate: today });
        await db.auditLogs.add({
            entityType: 'Taxpayer', entityId: client.id!, action: 'Update', timestamp: new Date().toISOString(),
            user: user?.username || 'System', details: `Marked client '${client.tradeName}' as reviewed`
        });
    };

    const handleBulkMarkNotReviewed = async () => {
        if (selectedClients.length === 0) return;
        if (confirm(`Mark ${selectedClients.length} clients as "Not Reviewed" (will flag as pending)?`)) {
            for (const id of selectedClients) {
                // We clear the lastReviewedDate to trigger a breach
                await db.taxpayers.update(id, { lastReviewedDate: '' });
                // We also need to clear lastCheckedDate for all notices belonging to this client to fully reset the tracker
                const client = taxpayers?.find(t => t.id === id);
                if (client) {
                    const clientNotices = openNotices?.filter(n => n.gstin === client.gstin) || [];
                    for (const n of clientNotices) {
                        await db.notices.update(n.id!, { lastCheckedDate: '' });
                    }
                }
            }
            await db.auditLogs.add({
                entityType: 'Taxpayer', entityId: 'BULK', action: 'Update', timestamp: new Date().toISOString(),
                user: user?.username || 'System', details: `Bulk marked ${selectedClients.length} clients as Not Reviewed`
            });
            setSelectedClients([]);
        }
    };

    const handleSelectAll = () => {
        if (selectedClients.length === clientData.length) {
            setSelectedClients([]);
        } else {
            setSelectedClients(clientData.map(c => c.id!));
        }
    };

    const toggleClientSelection = (id: number) => {
        setSelectedClients(prev => prev.includes(id) ? prev.filter(cid => cid !== id) : [...prev, id]);
    };

    const handleMarkAllClientChecked = async (gstin: string, clientId?: number) => {
        const today = new Date().toISOString().split('T')[0];
        const noticesToUpdate = openNotices?.filter(n => n.gstin === gstin) || [];

        if (noticesToUpdate.length === 0) {
            // No-case client: directly update taxpayer
            if (clientId) {
                await db.taxpayers.update(clientId, { lastReviewedDate: today });
                await db.auditLogs.add({
                    entityType: 'Taxpayer', entityId: clientId, action: 'Update', timestamp: new Date().toISOString(),
                    user: user?.username || 'System', details: `Marked client '${gstin}' as reviewed`
                });
            }
            return;
        }

        if (confirm(`Mark all active notices for ${gstin} as checked today?`)) {
            for (const n of noticesToUpdate) {
                await db.notices.update(n.id!, { lastCheckedDate: today });
            }
            await db.auditLogs.add({
                entityType: 'Notice', entityId: 'BULK', action: 'Update', timestamp: new Date().toISOString(),
                user: user?.username || 'System', details: `Bulk marked 'Last Checked' for ${gstin}`
            });
        }
    };

    const getStatusColor = (days: number) => {
        if (days === Infinity) return 'text-slate-500 bg-slate-100 border-slate-200'; // Never
        if (days > SLA_DAYS) return 'text-red-700 bg-red-50 border-red-200'; // Breach
        if (days > 3) return 'text-amber-700 bg-amber-50 border-amber-200'; // Warning
        return 'text-green-700 bg-green-50 border-green-200'; // Compliant
    };

    const getStatusText = (days: number) => {
        if (days === Infinity) return 'Never Reviewed';
        if (days === 0) return 'Checked Today';
        if (days === 1) return 'Checked Yesterday';
        return `${days} days ago`;
    };

    return (
        <div className="space-y-6 pb-10">
            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white border text-center p-4 rounded-xl border-slate-200 shadow-sm flex flex-col justify-center">
                    <p className="text-3xl font-black text-slate-800">{kpis.total}</p>
                    <p className="text-xs uppercase text-slate-500 font-bold mt-1 tracking-wider">Total Monitored</p>
                </div>
                <div className="bg-white border text-center p-4 rounded-xl border-slate-200 shadow-sm flex flex-col justify-center bg-gradient-to-br from-white to-green-50/50">
                    <p className="text-3xl font-black text-green-600">{kpis.reviewed}</p>
                    <p className="text-xs uppercase text-slate-500 font-bold mt-1 tracking-wider flex items-center justify-center gap-1"><CheckCircle size={12} /> Reviewed (Compliant)</p>
                </div>
                <div className="bg-white border text-center p-4 rounded-xl shadow-sm flex flex-col justify-center transition-colors bg-gradient-to-br from-white to-red-50/50 border-red-100">
                    <p className="text-3xl font-black text-red-600">{kpis.pending}</p>
                    <p className="text-xs uppercase text-slate-500 font-bold mt-1 tracking-wider flex items-center justify-center gap-1"><AlertTriangle size={12} /> Pending Review (Breach)</p>
                </div>
            </div>

            <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                <div>
                    <h2 className="text-2xl font-bold text-slate-800">Status Tracker</h2>
                    <p className="text-slate-500 text-sm">Monitor review frequency for all clients. <span className="font-semibold text-slate-700">SLA Rule: {SLA_DAYS} Days</span>.</p>
                </div>
                <div className="flex flex-col md:flex-row items-center gap-3 w-full md:w-auto overflow-x-auto pb-2 md:pb-0 custom-scrollbar">
                    <select
                        className="p-2 text-sm border border-slate-300 rounded-lg outline-none bg-white font-medium text-slate-600 min-w-[140px]"
                        value={inchargeFilter}
                        onChange={(e) => setInchargeFilter(e.target.value)}
                    >
                        <option value="ALL">All Incharges</option>
                        {uniqueIncharges.map(i => <option key={i} value={i}>{i}</option>)}
                    </select>

                    <select
                        className="p-2 text-sm border border-slate-300 rounded-lg outline-none bg-white font-medium text-slate-600 min-w-[140px]"
                        value={circleFilter}
                        onChange={(e) => setCircleFilter(e.target.value)}
                    >
                        <option value="ALL">All Jurisdictions</option>
                        {uniqueCircles.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>

                    <button
                        onClick={() => setShowBreachesOnly(!showBreachesOnly)}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border transition-colors whitespace-nowrap ${showBreachesOnly
                            ? 'bg-red-50 border-red-200 text-red-700'
                            : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                            }`}
                    >
                        <Filter size={16} />
                        {showBreachesOnly ? 'Showing Breaches' : 'Show Breaches Only'}
                    </button>
                    <div className="relative flex-1 min-w-[200px] w-full md:w-64">
                        <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
                        <input
                            type="text"
                            placeholder="Search Client..."
                            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                        />
                    </div>
                </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
                <div className="bg-slate-50 border-b border-slate-200 px-6 py-3 grid grid-cols-12 text-xs font-bold text-slate-500 uppercase items-center">
                    <div className="col-span-5 md:col-span-4 flex items-center gap-3">
                        <input type="checkbox" checked={selectedClients.length > 0 && selectedClients.length === clientData.length} onChange={handleSelectAll} className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500" />
                        Client Details
                    </div>
                    <div className="col-span-3 md:col-span-2 text-center">Active Cases</div>
                    <div className="col-span-4 md:col-span-4 text-left">Review Status</div>
                    <div className="hidden md:block md:col-span-2 text-right">
                        {selectedClients.length > 0 ? (
                            <button onClick={handleBulkMarkNotReviewed} className="bg-white text-slate-700 hover:text-red-600 border border-slate-300 hover:border-red-200 hover:bg-red-50 px-2 py-1.5 rounded text-[10px] transition-colors shadow-sm ml-auto flex items-center gap-1 font-bold">
                                <MinusCircle size={14} /> Mark Not Reviewed ({selectedClients.length})
                            </button>
                        ) : 'Actions'}
                    </div>
                </div>

                <div className="divide-y divide-slate-100">
                    {clientData.length === 0 ? (
                        <div className="p-10 text-center text-slate-400">
                            {showBreachesOnly ? (
                                <>
                                    <CheckCircle size={48} className="mx-auto mb-2 text-green-500 opacity-50" />
                                    <p className="text-slate-600 font-medium">No SLA breaches found.</p>
                                    <p className="text-sm">Great job! All notices are being reviewed on time.</p>
                                </>
                            ) : (
                                <>
                                    <MinusCircle size={48} className="mx-auto mb-2 opacity-20" />
                                    <p>No clients found matching your search.</p>
                                </>
                            )}
                        </div>
                    ) : (
                        clientData.map(client => {
                            const isExpanded = expandedClients.includes(client.id);
                            const hasCases = client.totalCases > 0;
                            const statusClass = getStatusColor(client.maxDaysSince);
                            const isBreach = client.maxDaysSince > SLA_DAYS;

                            return (
                                <div key={client.id} className="group">
                                    {/* Parent Row */}
                                    <div
                                        className={`grid grid-cols-12 px-6 py-4 items-center transition-colors cursor-pointer ${isExpanded ? 'bg-blue-50/30' : 'hover:bg-slate-50'} ${isBreach ? 'bg-red-50/10' : ''}`}
                                        onClick={() => toggleExpand(client.id)}
                                    >
                                        <div className="col-span-5 md:col-span-4 flex items-center gap-3">
                                            <div onClick={e => e.stopPropagation()}>
                                                <input
                                                    type="checkbox"
                                                    checked={selectedClients.includes(client.id!)}
                                                    onChange={(e) => { e.stopPropagation(); toggleClientSelection(client.id!); }}
                                                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                                                />
                                            </div>
                                            <button className="text-slate-400 transition-colors hover:text-blue-600">
                                                {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                                            </button>
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <h4 className="font-bold text-sm text-slate-800">{client.tradeName}</h4>
                                                    {client.hasBreach && (
                                                        <span className="text-[10px] bg-red-100 text-red-700 px-1.5 py-0.5 rounded font-bold border border-red-200">
                                                            {hasCases
                                                                ? `${client.slaBreachCount} Case${client.slaBreachCount > 1 ? 's' : ''} Overdue`
                                                                : 'Review Overdue'
                                                            }
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-xs text-slate-500 font-mono">{client.gstin}</p>
                                            </div>
                                        </div>
                                        <div className="col-span-3 md:col-span-2 text-center">
                                            <span className={`px-2.5 py-1 rounded-full text-xs font-bold border ${hasCases ? 'bg-slate-100 text-slate-700 border-slate-200' : 'bg-slate-50 text-slate-400 border-slate-200'}`} title={hasCases ? `${client.noticeCount} individual notices` : 'No active cases'}>
                                                {hasCases
                                                    ? `${client.totalCases} ${client.totalCases === 1 ? 'Case' : 'Cases'}`
                                                    : 'No Cases'
                                                }
                                            </span>
                                        </div>
                                        <div className="col-span-4 md:col-span-4">
                                            <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${statusClass}`}>
                                                {client.maxDaysSince > SLA_DAYS ? <AlertOctagon size={12} /> : <CheckCircle size={12} />}
                                                {getStatusText(client.maxDaysSince)}
                                            </div>
                                        </div>
                                        <div className="hidden md:block md:col-span-2 text-right">
                                            <button
                                                onClick={(e) => { e.stopPropagation(); hasCases ? handleMarkAllClientChecked(client.gstin) : handleMarkClientReviewed(client); }}
                                                className="text-xs bg-white border border-slate-300 text-slate-700 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 px-3 py-1.5 rounded transition-all opacity-0 group-hover:opacity-100 flex items-center gap-1 ml-auto"
                                            >
                                                {hasCases ? <><RefreshCw size={12} /> Review All</> : <><UserCheck size={12} /> Mark Reviewed</>}
                                            </button>
                                        </div>
                                    </div>

                                    {/* Child Rows - Expanded Content */}
                                    {isExpanded && (
                                        <div className="bg-slate-50/50 border-y border-slate-100 px-6 py-2">
                                            <div className="ml-8 space-y-3 my-2">
                                                {hasCases ? (
                                                    /* Active Cases Listing */
                                                    client.caseGroups.map((group: any) => {
                                                        const isCaseBreach = group.daysSince > SLA_DAYS;

                                                        return (
                                                            <div key={group.id} className={`bg-white p-3 rounded-lg border shadow-sm ${isCaseBreach ? 'border-red-200 ring-1 ring-red-50' : 'border-slate-200'}`}>
                                                                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-2">
                                                                    <div className="flex items-start gap-3">
                                                                        <div className={`mt-1 p-1.5 rounded-lg ${group.id.startsWith('CASE') ? 'bg-blue-50 text-blue-600' : 'bg-slate-100 text-slate-500'}`}>
                                                                            {group.id.startsWith('CASE') ? <FolderOpen size={16} /> : <FileText size={16} />}
                                                                        </div>
                                                                        <div>
                                                                            <div className="flex items-center gap-2">
                                                                                <span className="text-sm font-bold text-slate-800">{group.label}</span>
                                                                                {group.notices.length > 1 && (
                                                                                    <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 rounded">{group.notices.length} Notices</span>
                                                                                )}
                                                                            </div>
                                                                            <div className="flex flex-wrap gap-1 mt-1">
                                                                                {group.notices.map((n: Notice) => (
                                                                                    <span key={n.id} onClick={() => navigate(`/notices/${n.id}`)} className="cursor-pointer text-[10px] bg-white border border-slate-200 text-slate-600 px-1.5 py-0.5 rounded hover:border-blue-300 hover:text-blue-600 transition-colors flex items-center gap-1">
                                                                                        {n.noticeNumber} <ExternalLink size={8} />
                                                                                    </span>
                                                                                ))}
                                                                            </div>
                                                                        </div>
                                                                    </div>

                                                                    <div className="flex items-center gap-4 w-full md:w-auto justify-between md:justify-end border-t md:border-t-0 border-slate-100 pt-2 md:pt-0 mt-2 md:mt-0">
                                                                        <div className="text-right">
                                                                            <p className="text-[10px] text-slate-400 uppercase font-bold">Review Status</p>
                                                                            <p className={`text-xs font-medium ${isCaseBreach ? 'text-red-700 font-bold' : 'text-slate-700'}`}>
                                                                                {group.daysSince === Infinity ? 'Never Reviewed' : getStatusText(group.daysSince)}
                                                                            </p>
                                                                        </div>
                                                                        <button
                                                                            onClick={() => handleMarkGroupChecked(group.notices)}
                                                                            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded border border-blue-100 hover:border-blue-300 transition-colors bg-white shadow-sm flex items-center gap-1 text-xs px-2"
                                                                            title="Mark Case as Checked"
                                                                        >
                                                                            <CheckCircle size={14} /> Check
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        );
                                                    })
                                                ) : (
                                                    /* No Active Cases - Client Review Panel */
                                                    <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm">
                                                        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                                                            <div className="flex items-start gap-3">
                                                                <div className="mt-0.5 p-1.5 rounded-lg bg-slate-100 text-slate-500">
                                                                    <UserCheck size={16} />
                                                                </div>
                                                                <div>
                                                                    <p className="text-sm font-semibold text-slate-700">Client Profile Review</p>
                                                                    <p className="text-xs text-slate-500 mt-0.5">No active cases. Track periodic review of this client's status.</p>
                                                                    {client.lastReviewedDate && (
                                                                        <p className="text-[10px] text-slate-400 mt-1">Last reviewed: {new Date(client.lastReviewedDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                                                                    )}
                                                                </div>
                                                            </div>
                                                            <div className="flex items-center gap-4 w-full md:w-auto justify-between md:justify-end border-t md:border-t-0 border-slate-100 pt-2 md:pt-0 mt-2 md:mt-0">
                                                                <div className="text-right">
                                                                    <p className="text-[10px] text-slate-400 uppercase font-bold">Review Status</p>
                                                                    <p className={`text-xs font-medium ${client.maxDaysSince > SLA_DAYS ? 'text-red-700 font-bold' : 'text-slate-700'}`}>
                                                                        {getStatusText(client.maxDaysSince)}
                                                                    </p>
                                                                </div>
                                                                <button
                                                                    onClick={() => handleMarkClientReviewed(client)}
                                                                    className="p-1.5 text-blue-600 hover:bg-blue-50 rounded border border-blue-100 hover:border-blue-300 transition-colors bg-white shadow-sm flex items-center gap-1 text-xs px-2"
                                                                    title="Mark as Reviewed"
                                                                >
                                                                    <UserCheck size={14} /> Mark Reviewed
                                                                </button>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>
            </div>
        </div>
    );
};

export default ClientStatus;
