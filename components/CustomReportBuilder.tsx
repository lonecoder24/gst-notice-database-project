import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import * as XLSX from 'xlsx';
import { ChevronDown, ChevronUp, Download, Eye, X, Search, Settings2, GripVertical } from 'lucide-react';
import { formatDate } from '../utils/formatting';

// ── Column definitions ────────────────────────────────────────────────────────
export interface ColumnDef {
    key: string;
    label: string;
    group: string;
    numeric?: boolean;
}

export const ALL_COLUMNS: ColumnDef[] = [
    // Notices
    { key: 'arn', label: 'ARN', group: 'Notice' },
    { key: 'noticeNumber', label: 'Notice No', group: 'Notice' },
    { key: 'noticeType', label: 'Notice Type', group: 'Notice' },
    { key: 'period', label: 'Period / FY', group: 'Notice' },
    { key: 'dateOfIssue', label: 'Date of Issue', group: 'Notice' },
    { key: 'dueDate', label: 'Due Date', group: 'Notice' },
    { key: 'extendedDueDate', label: 'Extended Due Date', group: 'Notice' },
    { key: 'status', label: 'Status', group: 'Notice' },
    { key: 'riskLevel', label: 'Risk Level', group: 'Notice' },
    { key: 'assignedTo', label: 'Assigned To', group: 'Notice' },
    { key: 'tags', label: 'Tags', group: 'Notice' },
    { key: 'description', label: 'Description', group: 'Notice' },
    { key: 'caseType', label: 'Case Track', group: 'Notice' },
    { key: 'section', label: 'Section', group: 'Notice' },
    { key: 'demandAmount', label: 'Demand Amount', group: 'Notice', numeric: true },
    { key: 'budgetedHours', label: 'Budgeted Hours', group: 'Notice', numeric: true },
    { key: 'isNonBillable', label: 'Non-Billable', group: 'Notice' },
    { key: 'amountWaived', label: 'Amount Waived', group: 'Notice', numeric: true },

    // Taxpayer
    { key: 'tradeName', label: 'Client Name', group: 'Taxpayer' },
    { key: 'gstin', label: 'GSTIN', group: 'Taxpayer' },
    { key: 'incharge', label: 'GST Incharge', group: 'Taxpayer' },
    { key: 'stateCircle', label: 'Jurisdiction', group: 'Taxpayer' },
    { key: 'centralRange', label: 'Central Range', group: 'Taxpayer' },
    { key: 'mobile', label: 'Client Mobile', group: 'Taxpayer' },

    // Defects
    { key: 'defectsSummary', label: 'Defects Summary', group: 'Defects' },
    { key: 'defectCount', label: 'Defect Count', group: 'Defects', numeric: true },
    { key: 'defectDemand', label: 'Total Defect Demand', group: 'Defects', numeric: true },

    // Timesheets
    { key: 'totalHours', label: 'Total Hours Logged', group: 'Timesheet', numeric: true },
    { key: 'timeEntryCount', label: 'Time Entries Count', group: 'Timesheet', numeric: true },

    // Payments
    { key: 'amountPaid', label: 'Amount Paid', group: 'Payment', numeric: true },
    { key: 'outstanding', label: 'Outstanding', group: 'Payment', numeric: true },
    { key: 'lastPaymentDate', label: 'Last Payment Date', group: 'Payment' },
    { key: 'challanNumbers', label: 'Challan Numbers', group: 'Payment' },

    // Waivers
    { key: 'waiverDate', label: 'Waiver Date', group: 'Waiver' },
    { key: 'waiverReason', label: 'Waiver Reason', group: 'Waiver' },
    { key: 'waiverAmount', label: 'Waiver Amount', group: 'Waiver', numeric: true },

    // Billing
    { key: 'billed', label: 'Billed?', group: 'Billing' },
    { key: 'invoiceNumber', label: 'Invoice Number', group: 'Billing' },
    { key: 'invoiceStatus', label: 'Invoice Status', group: 'Billing' },
];

const GROUP_COLORS: Record<string, string> = {
    Notice: 'bg-blue-100 text-blue-700',
    Taxpayer: 'bg-purple-100 text-purple-700',
    Defects: 'bg-red-100 text-red-700',
    Timesheet: 'bg-amber-100 text-amber-700',
    Payment: 'bg-green-100 text-green-700',
    Waiver: 'bg-orange-100 text-orange-700',
    Billing: 'bg-indigo-100 text-indigo-700',
};

const DEFAULT_COLUMNS = ['tradeName', 'gstin', 'arn', 'noticeType', 'period', 'status', 'demandAmount', 'amountPaid', 'outstanding'];

const GROUP_BY_OPTIONS = [
    { value: '', label: 'No Grouping' },
    { value: 'tradeName', label: 'Client Name' },
    { value: 'period', label: 'Financial Year (Period)' },
    { value: 'status', label: 'Status' },
    { value: 'assignedTo', label: 'Assigned To' },
    { value: 'incharge', label: 'GST Incharge' },
    { value: 'riskLevel', label: 'Risk Level' },
    { value: 'caseType', label: 'Case Track' },
    { value: 'noticeType', label: 'Notice Type' },
];

const formatINR = (v: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v);

// ── Main Component ────────────────────────────────────────────────────────────
const CustomReportBuilder: React.FC = () => {
    const [selectedColumns, setSelectedColumns] = useState<string[]>(DEFAULT_COLUMNS);
    const [groupBy, setGroupBy] = useState('');
    const [columnSearch, setColumnSearch] = useState('');
    const [showColumnPanel, setShowColumnPanel] = useState(true);

    // Filters
    const [filterStatus, setFilterStatus] = useState('');
    const [filterFY, setFilterFY] = useState('');
    const [filterAssignedTo, setFilterAssignedTo] = useState('');
    const [filterIncharge, setFilterIncharge] = useState('');
    const [filterRisk, setFilterRisk] = useState('');
    const [filterSearch, setFilterSearch] = useState('');

    // Data
    const notices = useLiveQuery(() => db.notices.toArray(), []) || [];
    const taxpayers = useLiveQuery(() => db.taxpayers.toArray(), []) || [];
    const defects = useLiveQuery(() => db.defects.toArray(), []) || [];
    const payments = useLiveQuery(() => db.payments.toArray(), []) || [];
    const timesheets = useLiveQuery(() => db.timeSheets.toArray(), []) || [];
    const invoices = useLiveQuery(() => db.invoices.toArray(), []) || [];
    const statuses = useLiveQuery(() => db.appConfig.get({ key: 'notice_statuses' }));
    const statusOptions = statuses?.value || [];
    const fyOptions = [...new Set(notices.map(n => n.period).filter(Boolean))].sort();
    const assignedToOptions = [...new Set(notices.map(n => n.assignedTo).filter(Boolean))].sort();
    const inchargeOptions = [...new Set(taxpayers.map(t => t.incharge).filter(Boolean))].sort();

    // ── Build flat joined rows ────────────────────────────────────────────────
    const allRows = useMemo(() => {
        const taxpayerMap = new Map(taxpayers.map(t => [t.gstin, t]));

        // Payment map by noticeId
        const paymentsByNotice = payments.reduce((acc, p) => {
            if (!acc[p.noticeId]) acc[p.noticeId] = [];
            acc[p.noticeId].push(p);
            return acc;
        }, {} as Record<number, typeof payments>);

        // Defects map by noticeId
        const defectsByNotice = defects.reduce((acc, d) => {
            if (!acc[d.noticeId]) acc[d.noticeId] = [];
            acc[d.noticeId].push(d);
            return acc;
        }, {} as Record<number, typeof defects>);

        // Timesheets map by noticeId
        const timesheetsByNotice = timesheets.reduce((acc, t) => {
            if (!acc[t.noticeId]) acc[t.noticeId] = [];
            acc[t.noticeId].push(t);
            return acc;
        }, {} as Record<number, typeof timesheets>);

        // Invoice map by noticeId (check items array)
        const invoiceByNotice: Record<number, typeof invoices[0]> = {};
        invoices.forEach(inv => {
            if (inv.items) {
                inv.items.forEach((item: any) => {
                    if (item.noticeId && !invoiceByNotice[item.noticeId]) {
                        invoiceByNotice[item.noticeId] = inv;
                    }
                });
            }
        });

        return notices.map(notice => {
            const tp = taxpayerMap.get(notice.gstin);
            const nDefects = defectsByNotice[notice.id!] || [];
            const nPayments = paymentsByNotice[notice.id!] || [];
            const nSheets = timesheetsByNotice[notice.id!] || [];
            const inv = invoiceByNotice[notice.id!];

            const amountPaid = nPayments.reduce((s, p) => s + (p.amount || 0), 0);
            const outstanding = (notice.demandAmount || 0) - amountPaid;
            const lastPayment = nPayments.sort((a, b) => b.paymentDate > a.paymentDate ? 1 : -1)[0];

            // Waivers = defects with status 'Waived'
            const waivedDefects = nDefects.filter((d: any) => d.status === 'Waived');
            const getDefectTotal = (d: any) => {
                const head = (h: any) => h ? ((h.tax || 0) + (h.interest || 0) + (h.penalty || 0) + (h.lateFee || 0) + (h.others || 0)) : 0;
                return head(d.igst) + head(d.cgst) + head(d.sgst) + head(d.cess);
            };
            const defectDemand = nDefects.reduce((s: number, d: any) => s + getDefectTotal(d), 0);
            const waiverAmount = waivedDefects.reduce((s: number, d: any) => s + getDefectTotal(d), 0);
            const waiverReasons = waivedDefects.map((d: any) => d.waiverReason).filter(Boolean).join('; ');
            const waiverDates = waivedDefects.map((d: any) => d.waiverDate).filter(Boolean).sort().reverse()[0] || '';

            return {
                // Notice fields
                arn: notice.arn || '',
                noticeNumber: notice.noticeNumber || '',
                noticeType: notice.noticeType || '',
                period: notice.period || '',
                dateOfIssue: notice.dateOfIssue ? formatDate(notice.dateOfIssue) : '',
                dueDate: notice.dueDate ? formatDate(notice.dueDate) : '',
                extendedDueDate: notice.extendedDueDate ? formatDate(notice.extendedDueDate) : '',
                status: notice.status || '',
                riskLevel: notice.riskLevel || '',
                assignedTo: notice.assignedTo || '',
                tags: (notice.tags || []).join(', '),
                description: notice.description || '',
                caseType: notice.caseType || '',
                section: notice.section || '',
                demandAmount: notice.demandAmount || 0,
                budgetedHours: notice.budgetedHours || 0,
                isNonBillable: notice.isNonBillable ? 'Yes' : 'No',
                amountWaived: notice.amountWaived || 0,

                // Taxpayer fields
                tradeName: tp?.tradeName || '',
                gstin: notice.gstin || '',
                incharge: tp?.incharge || '',
                stateCircle: tp?.stateCircle || '',
                centralRange: tp?.centralRange || '',
                mobile: tp?.mobile || '',

                // Defect fields
                defectsSummary: nDefects.map((d: any) => d.defectType).join(', '),
                defectCount: nDefects.length,
                defectDemand: defectDemand,

                // Timesheet fields
                totalHours: nSheets.reduce((s, t) => s + (t.hoursSpent || 0), 0),
                timeEntryCount: nSheets.length,

                // Payment fields
                amountPaid: amountPaid,
                outstanding: outstanding,
                lastPaymentDate: lastPayment ? formatDate(lastPayment.paymentDate) : '',
                challanNumbers: nPayments.map(p => p.challanNumber).filter(Boolean).join(', '),

                // Waiver fields
                waiverDate: waiverDates,
                waiverReason: waiverReasons,
                waiverAmount: waiverAmount,

                // Billing fields
                billed: inv ? 'Yes' : 'No',
                invoiceNumber: inv?.invoiceNumber || '',
                invoiceStatus: inv?.status || '',
            };
        });
    }, [notices, taxpayers, defects, payments, timesheets, invoices]);

    // ── Apply filters ─────────────────────────────────────────────────────────
    const filteredRows = useMemo(() => {
        return allRows.filter(row => {
            if (filterStatus && row.status !== filterStatus) return false;
            if (filterFY && row.period !== filterFY) return false;
            if (filterAssignedTo && row.assignedTo !== filterAssignedTo) return false;
            if (filterIncharge && row.incharge !== filterIncharge) return false;
            if (filterRisk && row.riskLevel !== filterRisk) return false;
            if (filterSearch) {
                const q = filterSearch.toLowerCase();
                if (!(row.tradeName.toLowerCase().includes(q) || row.gstin.toLowerCase().includes(q) || row.arn.toLowerCase().includes(q) || row.noticeNumber.toLowerCase().includes(q))) return false;
            }
            return true;
        });
    }, [allRows, filterStatus, filterFY, filterAssignedTo, filterIncharge, filterRisk, filterSearch]);

    // ── Group rows ────────────────────────────────────────────────────────────
    const groupedRows = useMemo(() => {
        if (!groupBy) return [{ key: '__all__', rows: filteredRows }];
        const groups = new Map<string, typeof filteredRows>();
        filteredRows.forEach(row => {
            const k = (row as any)[groupBy] || '(Blank)';
            if (!groups.has(k)) groups.set(k, []);
            groups.get(k)!.push(row);
        });
        return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, rows]) => ({ key, rows }));
    }, [filteredRows, groupBy]);

    // ── Column management ─────────────────────────────────────────────────────
    const toggleColumn = (key: string) => {
        setSelectedColumns(prev =>
            prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
        );
    };

    const moveColumn = (index: number, dir: -1 | 1) => {
        setSelectedColumns(prev => {
            const next = [...prev];
            const swap = index + dir;
            if (swap < 0 || swap >= next.length) return prev;
            [next[index], next[swap]] = [next[swap], next[index]];
            return next;
        });
    };

    const colDefs = selectedColumns.map(k => ALL_COLUMNS.find(c => c.key === k)).filter(Boolean) as ColumnDef[];

    const filteredColumnOptions = useMemo(() =>
        ALL_COLUMNS.filter(c => !columnSearch || c.label.toLowerCase().includes(columnSearch.toLowerCase()) || c.group.toLowerCase().includes(columnSearch.toLowerCase())),
        [columnSearch]
    );

    const columnGroups = useMemo(() => {
        const groups = new Map<string, ColumnDef[]>();
        filteredColumnOptions.forEach(c => {
            if (!groups.has(c.group)) groups.set(c.group, []);
            groups.get(c.group)!.push(c);
        });
        return groups;
    }, [filteredColumnOptions]);

    // ── Export ────────────────────────────────────────────────────────────────
    const exportToExcel = () => {
        const wb = XLSX.utils.book_new();
        const headers = ['S.No', ...colDefs.map(c => c.label)];
        const wsData: any[][] = [headers];

        let rowNum = 1;
        groupedRows.forEach(group => {
            if (groupBy && group.key !== '__all__') {
                const groupLabel = GROUP_BY_OPTIONS.find(o => o.value === groupBy)?.label || groupBy;
                wsData.push([`${groupLabel}: ${group.key}`, ...new Array(colDefs.length).fill('')]);
            }
            group.rows.forEach(row => {
                wsData.push([rowNum++, ...colDefs.map(c => (row as any)[c.key] ?? '')]);
            });
            if (groupBy && group.key !== '__all__') {
                // subtotal row for numeric columns
                const subtotalRow: any[] = ['Subtotal', ...colDefs.map(c =>
                    c.numeric ? group.rows.reduce((s, r) => s + (Number((r as any)[c.key]) || 0), 0) : ''
                )];
                wsData.push(subtotalRow);
                wsData.push([]); // spacer
            }
        });

        const ws = XLSX.utils.aoa_to_sheet(wsData);
        XLSX.utils.book_append_sheet(wb, ws, 'Custom Report');
        XLSX.writeFile(wb, `Custom_Report_${new Date().toISOString().split('T')[0]}.xlsx`);
    };

    const PREVIEW_LIMIT = 100;

    return (
        <div className="flex gap-5 h-full min-h-0">
            {/* Left: Column Picker */}
            {showColumnPanel && (
                <div className="w-72 flex-shrink-0 bg-white border border-slate-200 rounded-xl shadow-sm flex flex-col overflow-hidden">
                    <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                        <span className="font-bold text-slate-700 flex items-center gap-2"><Settings2 size={16} /> Columns</span>
                        <button onClick={() => setShowColumnPanel(false)} className="text-slate-400 hover:text-slate-600"><X size={16} /></button>
                    </div>
                    <div className="p-3 border-b border-slate-100">
                        <div className="relative">
                            <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
                            <input className="w-full pl-8 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" placeholder="Search columns..." value={columnSearch} onChange={e => setColumnSearch(e.target.value)} />
                        </div>
                    </div>
                    <div className="overflow-y-auto flex-1 p-3 space-y-4">
                        {[...columnGroups.entries()].map(([group, cols]) => (
                            <div key={group}>
                                <div className={`text-[10px] font-bold uppercase px-2 py-1 rounded mb-1 inline-block ${GROUP_COLORS[group] || 'bg-slate-100 text-slate-600'}`}>{group}</div>
                                <div className="space-y-0.5">
                                    {cols.map(col => (
                                        <label key={col.key} className={`flex items-center gap-2.5 px-2 py-1.5 rounded cursor-pointer hover:bg-slate-50 transition-colors ${selectedColumns.includes(col.key) ? 'text-blue-700 font-semibold' : 'text-slate-600'}`}>
                                            <input type="checkbox" className="accent-blue-600" checked={selectedColumns.includes(col.key)} onChange={() => toggleColumn(col.key)} />
                                            <span className="text-sm">{col.label}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                    {/* Selected column order */}
                    {selectedColumns.length > 0 && (
                        <div className="border-t border-slate-100 p-3">
                            <div className="text-xs font-bold text-slate-500 uppercase mb-2">Column Order</div>
                            <div className="space-y-1 max-h-40 overflow-y-auto">
                                {selectedColumns.map((key, i) => {
                                    const def = ALL_COLUMNS.find(c => c.key === key);
                                    return (
                                        <div key={key} className="flex items-center gap-1.5 bg-slate-50 rounded px-2 py-1">
                                            <GripVertical size={12} className="text-slate-400" />
                                            <span className="text-xs text-slate-700 flex-1 truncate">{def?.label}</span>
                                            <button onClick={() => moveColumn(i, -1)} disabled={i === 0} className="text-slate-400 hover:text-slate-700 disabled:opacity-20"><ChevronUp size={12} /></button>
                                            <button onClick={() => moveColumn(i, 1)} disabled={i === selectedColumns.length - 1} className="text-slate-400 hover:text-slate-700 disabled:opacity-20"><ChevronDown size={12} /></button>
                                            <button onClick={() => toggleColumn(key)} className="text-slate-400 hover:text-red-500"><X size={12} /></button>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Right: Filters + Preview */}
            <div className="flex-1 min-w-0 flex flex-col gap-4">
                {/* Toolbar */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-wrap items-center gap-3">
                    {!showColumnPanel && (
                        <button onClick={() => setShowColumnPanel(true)} className="flex items-center gap-1.5 px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-600 hover:bg-slate-50 transition-colors">
                            <Settings2 size={14} /> Columns
                        </button>
                    )}
                    <div className="relative">
                        <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
                        <input className="pl-8 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none w-52" placeholder="Search client / ARN..." value={filterSearch} onChange={e => setFilterSearch(e.target.value)} />
                    </div>
                    <select className="py-2 px-3 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white" value={filterFY} onChange={e => setFilterFY(e.target.value)}>
                        <option value="">All FYs</option>
                        {fyOptions.map(fy => <option key={fy} value={fy}>{fy}</option>)}
                    </select>
                    <select className="py-2 px-3 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
                        <option value="">All Statuses</option>
                        {statusOptions.map((s: string) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <select className="py-2 px-3 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white" value={filterAssignedTo} onChange={e => setFilterAssignedTo(e.target.value)}>
                        <option value="">All Assignees</option>
                        {assignedToOptions.map((u: any) => <option key={u} value={u}>{u}</option>)}
                    </select>
                    <select className="py-2 px-3 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white" value={filterIncharge} onChange={e => setFilterIncharge(e.target.value)}>
                        <option value="">All Incharges</option>
                        {inchargeOptions.map((i: any) => <option key={i} value={i}>{i}</option>)}
                    </select>
                    <select className="py-2 px-3 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white" value={filterRisk} onChange={e => setFilterRisk(e.target.value)}>
                        <option value="">All Risks</option>
                        {['Low', 'Medium', 'High', 'Critical'].map(r => <option key={r} value={r}>{r}</option>)}
                    </select>
                    <div className="ml-auto flex items-center gap-3">
                        <select className="py-2 px-3 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white" value={groupBy} onChange={e => setGroupBy(e.target.value)}>
                            {GROUP_BY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                        <button onClick={exportToExcel} className="flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-sm font-bold transition-colors shadow-sm">
                            <Download size={16} /> Export Excel
                        </button>
                    </div>
                </div>

                {/* Summary bar */}
                <div className="flex items-center gap-4 text-sm text-slate-500">
                    <span className="flex items-center gap-1.5"><Eye size={14} /> Showing {Math.min(filteredRows.length, PREVIEW_LIMIT)} of {filteredRows.length} rows</span>
                    <span>·</span>
                    <span>{selectedColumns.length} columns selected</span>
                    {groupBy && <><span>·</span><span>Grouped by <strong>{GROUP_BY_OPTIONS.find(o => o.value === groupBy)?.label}</strong></span></>}
                    {filteredRows.length > PREVIEW_LIMIT && <span className="text-amber-600 font-medium">· Preview limited to {PREVIEW_LIMIT} rows — export for full data</span>}
                </div>

                {/* Table Preview */}
                <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-auto flex-1">
                    {colDefs.length === 0 ? (
                        <div className="py-24 text-center text-slate-400">
                            <Settings2 size={48} className="mx-auto mb-4 opacity-30" />
                            <p className="font-semibold">Select columns from the left panel to build your report</p>
                        </div>
                    ) : (
                        <table className="w-full text-xs text-left">
                            <thead className="bg-slate-800 text-white sticky top-0 z-10">
                                <tr>
                                    <th className="px-3 py-3 font-bold whitespace-nowrap w-12">S.No</th>
                                    {colDefs.map(c => (
                                        <th key={c.key} className={`px-3 py-3 font-bold whitespace-nowrap ${c.numeric ? 'text-right' : ''}`}>
                                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded mr-1 opacity-70 ${GROUP_COLORS[c.group] || ''}`}>{c.group[0]}</span>
                                            {c.label}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {(() => {
                                    const rows: React.ReactNode[] = [];
                                    let sno = 1;
                                    let count = 0;
                                    for (const group of groupedRows) {
                                        if (count >= PREVIEW_LIMIT) break;
                                        if (groupBy && group.key !== '__all__') {
                                            const groupLabel = GROUP_BY_OPTIONS.find(o => o.value === groupBy)?.label || groupBy;
                                            rows.push(
                                                <tr key={`h-${group.key}`} className="bg-slate-100">
                                                    <td colSpan={colDefs.length + 1} className="px-3 py-2 font-bold text-slate-700 text-xs">
                                                        {groupLabel}: {group.key} <span className="ml-2 text-slate-500 font-normal">({group.rows.length} records)</span>
                                                    </td>
                                                </tr>
                                            );
                                        }
                                        for (const row of group.rows) {
                                            if (count >= PREVIEW_LIMIT) break;
                                            rows.push(
                                                <tr key={`${group.key}-${count}`} className="hover:bg-blue-50/40 transition-colors">
                                                    <td className="px-3 py-2.5 text-slate-400 font-mono">{sno++}</td>
                                                    {colDefs.map(c => {
                                                        const val = (row as any)[c.key];
                                                        return (
                                                            <td key={c.key} className={`px-3 py-2.5 text-slate-700 max-w-[200px] truncate ${c.numeric ? 'text-right font-mono tabular-nums' : ''}`}>
                                                                {c.numeric && typeof val === 'number' ? formatINR(val) : String(val ?? '')}
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                            );
                                            count++;
                                        }
                                        if (groupBy && group.key !== '__all__') {
                                            // Subtotal row
                                            rows.push(
                                                <tr key={`sub-${group.key}`} className="bg-slate-50 font-semibold border-t border-slate-200">
                                                    <td className="px-3 py-2 text-slate-500 text-xs">Subtotal</td>
                                                    {colDefs.map(c => {
                                                        const total = c.numeric ? group.rows.reduce((s, r) => s + (Number((r as any)[c.key]) || 0), 0) : '';
                                                        return <td key={c.key} className={`px-3 py-2 text-xs ${c.numeric ? 'text-right font-mono tabular-nums text-slate-700' : ''}`}>{c.numeric && total !== '' ? formatINR(total as number) : ''}</td>;
                                                    })}
                                                </tr>
                                            );
                                        }
                                    }
                                    return rows;
                                })()}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>
        </div>
    );
};

export default CustomReportBuilder;
