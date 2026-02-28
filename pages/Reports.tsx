
import React, { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { FileDown, PieChart, BarChart, FileText, Users, AlertCircle, Layers, ArrowUpDown, ChevronUp, ChevronDown, ListFilter, ArrowRight, User, Database, Link as LinkIcon, ExternalLink, Map, Search, FileSymlink, ChevronRight as ChevronRightIcon, SlidersHorizontal, BarChart2 } from 'lucide-react';
import * as XLSX from 'xlsx-js-style';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ResponsiveContainer, BarChart as ReBarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as ReTooltip, Legend, PieChart as RePieChart, Pie, Cell } from 'recharts';
import { useNavigate } from 'react-router-dom';
import { formatDate, formatCurrency } from '../utils/formatting';
import CustomReportBuilder from '../components/CustomReportBuilder';
import MgmtSummaryReport from '../components/MgmtSummaryReport';

interface ArnData { arn: string; count: number; demand: number; paid: number; statuses: Set<string>; }
interface DefectData { type: string; count: number; demand: number; }
interface CircleData { circle: string; clientCount: number; noticeCount: number; demand: number; paid: number; }
interface InchargeCase { clientName: string; gstin: string; arn: string; demand: number; paid: number; id: number; }
interface InchargeData extends CircleData { cases: InchargeCase[]; }

const Reports: React.FC = () => {
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState<'clients' | 'cases' | 'defects' | 'status' | 'powerbi' | 'jurisdiction' | 'incharge' | 'custom' | 'mgmt_summary'>('clients');
    const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(null);
    const [powerBiUrl, setPowerBiUrl] = useState('');
    const [searchTerm, setSearchTerm] = useState('');
    const [expandedInchargeRows, setExpandedInchargeRows] = useState<Set<string>>(new Set());

    const toggleInchargeRow = (circle: string) => {
        setExpandedInchargeRows(prev => {
            const newSet = new Set(prev);
            if (newSet.has(circle)) newSet.delete(circle);
            else newSet.add(circle);
            return newSet;
        });
    };

    const notices = useLiveQuery(() => db.notices.toArray()) || [];
    const payments = useLiveQuery(() => db.payments.toArray()) || [];
    const taxpayers = useLiveQuery(() => db.taxpayers.toArray()) || [];
    const defects = useLiveQuery(() => db.defects.toArray()) || [];

    useEffect(() => {
        const storedUrl = localStorage.getItem('powerbi_embed_url');
        if (storedUrl) setPowerBiUrl(storedUrl);
    }, []);

    const savePowerBiUrl = () => {
        localStorage.setItem('powerbi_embed_url', powerBiUrl);
        alert('URL Saved');
    };

    const paymentMap = React.useMemo(() => {
        return payments.reduce((acc, p) => { acc[p.noticeId] = (acc[p.noticeId] || 0) + p.amount; return acc; }, {} as Record<number, number>);
    }, [payments]);

    // --- REPORT GENERATION HELPERS ---

    // 1. Client Report
    const clientReport = React.useMemo(() => {
        let filtered = taxpayers.map(t => {
            const clientNotices = notices.filter(n => n.gstin === t.gstin);
            const totalDemand = clientNotices.reduce((sum, n) => sum + (n.demandAmount || 0), 0);
            const noticeIds = new Set(clientNotices.map(n => n.id));
            const totalPaid = payments.filter(p => noticeIds.has(p.noticeId)).reduce((sum, p) => sum + p.amount, 0);
            const statusMap = clientNotices.reduce((acc, n) => { acc[n.status] = (acc[n.status] || 0) + 1; return acc; }, {} as Record<string, number>);
            return { id: t.id, tradeName: t.tradeName, gstin: t.gstin, noticesCount: clientNotices.length, totalDemand, totalPaid, outstanding: totalDemand - totalPaid, statusStr: Object.entries(statusMap).map(([k, v]) => `${k} (${v})`).join(', ') };
        });

        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            filtered = filtered.filter(c => c.tradeName.toLowerCase().includes(lower) || c.gstin.toLowerCase().includes(lower));
        }

        if (sortConfig) {
            filtered.sort((a, b) => {
                const valA = (a as any)[sortConfig.key];
                const valB = (b as any)[sortConfig.key];
                if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
                if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
                return 0;
            });
        } else {
            filtered.sort((a, b) => b.outstanding - a.outstanding);
        }
        return filtered;
    }, [taxpayers, notices, payments, sortConfig, searchTerm]);

    // 2. ARN / Case Report
    const arnReport = React.useMemo(() => {
        const raw = Object.entries(notices.reduce((acc, n) => {
            const key = n.arn || 'No ARN';
            if (!acc[key]) acc[key] = { arn: key, count: 0, demand: 0, paid: 0, statuses: new Set<string>() };
            acc[key].count++; acc[key].demand += (n.demandAmount || 0); acc[key].statuses.add(n.status);
            return acc;
        }, {} as Record<string, ArnData>)).map(([key, val]: [string, ArnData]) => {
            const relatedNoticeIds = new Set(notices.filter(n => (n.arn || 'No ARN') === key).map(n => n.id));
            const paid = payments.filter(p => relatedNoticeIds.has(p.noticeId)).reduce((sum, p) => sum + p.amount, 0);
            return { ...val, paid, outstanding: val.demand - paid, statusStr: Array.from(val.statuses).join(', ') };
        });

        let filtered = raw;
        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            filtered = filtered.filter(r => r.arn.toLowerCase().includes(lower) || r.statusStr.toLowerCase().includes(lower));
        }

        if (sortConfig) {
            filtered.sort((a, b) => {
                const valA = (a as any)[sortConfig.key];
                const valB = (b as any)[sortConfig.key];
                if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
                if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
                return 0;
            });
        } else {
            filtered.sort((a, b) => b.demand - a.demand);
        }
        return filtered;
    }, [notices, payments, searchTerm, sortConfig]);

    // 3. Defect Report
    const defectReport = React.useMemo(() => {
        const raw = Object.entries(defects.reduce((acc, d) => {
            const key = d.defectType || 'Unknown';
            if (!acc[key]) acc[key] = { type: key, count: 0, demand: 0 };
            acc[key].count++;

            const getT = (head: any) => head ? ((Number(head.tax) || 0) + (Number(head.interest) || 0) + (Number(head.penalty) || 0) + (Number(head.lateFee) || 0) + (Number(head.others) || 0)) : 0;
            const detailedDemand = getT(d.igst) + getT(d.cgst) + getT(d.sgst) + getT(d.cess);
            const flatDemand = (Number(d.taxDemand) || 0) + (Number(d.interestDemand) || 0) + (Number(d.penaltyDemand) || 0);

            acc[key].demand += detailedDemand > 0 ? detailedDemand : flatDemand;

            return acc;
        }, {} as Record<string, DefectData>)).map(([_, val]: [string, DefectData]) => val);

        let filtered = raw;
        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            filtered = filtered.filter(d => d.type.toLowerCase().includes(lower));
        }

        if (sortConfig) {
            filtered.sort((a, b) => {
                const valA = (a as any)[sortConfig.key];
                const valB = (b as any)[sortConfig.key];
                if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
                if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
                return 0;
            });
        } else {
            filtered.sort((a, b) => b.count - a.count);
        }
        return filtered;
    }, [defects, searchTerm, sortConfig]);

    // 4. Status Report
    const statusReport = React.useMemo(() => {
        const stats = notices.reduce((acc, n) => {
            const key = n.status || 'Unknown';
            if (!acc[key]) acc[key] = { status: key, count: 0, demand: 0, paid: 0 };
            acc[key].count++; acc[key].demand += (n.demandAmount || 0); acc[key].paid += (paymentMap[n.id!] || 0);
            return acc;
        }, {} as Record<string, any>);
        let data = Object.values(stats).map((val: any) => ({ ...val, outstanding: val.demand - val.paid }));

        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            data = data.filter((s: any) => s.status.toLowerCase().includes(lower));
        }

        if (sortConfig) {
            data.sort((a: any, b: any) => {
                const valA = a[sortConfig.key];
                const valB = b[sortConfig.key];
                if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
                if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
                return 0;
            });
        } else {
            data.sort((a: any, b: any) => b.count - a.count);
        }
        return data;
    }, [notices, paymentMap, searchTerm, sortConfig]);

    // 5. Jurisdiction Report
    const circleReport = React.useMemo(() => {
        const stats: Record<string, CircleData> = {};
        taxpayers.forEach(t => {
            const circle = t.stateCircle || 'Unknown';
            if (!stats[circle]) stats[circle] = { circle, clientCount: 0, noticeCount: 0, demand: 0, paid: 0 };
            stats[circle].clientCount++;

            const clientNotices = notices.filter(n => n.gstin === t.gstin);
            stats[circle].noticeCount += clientNotices.length;
            stats[circle].demand += clientNotices.reduce((sum, n) => sum + (n.demandAmount || 0), 0);

            const noticeIds = new Set(clientNotices.map(n => n.id));
            const paid = payments.filter(p => noticeIds.has(p.noticeId)).reduce((sum, p) => sum + p.amount, 0);
            stats[circle].paid += paid;
        });

        let data = Object.values(stats).map(c => ({ ...c, outstanding: c.demand - c.paid }));

        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            data = data.filter(c => c.circle.toLowerCase().includes(lower));
        }

        if (sortConfig) {
            data.sort((a: any, b: any) => {
                const valA = a[sortConfig.key];
                const valB = b[sortConfig.key];
                if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
                if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
                return 0;
            });
        } else {
            data.sort((a, b) => b.clientCount - a.clientCount);
        }
        return data;
    }, [taxpayers, notices, payments, searchTerm, sortConfig]);

    // 6. Incharge Report
    const inchargeReport = React.useMemo(() => {
        const stats: Record<string, InchargeData> = {};

        taxpayers.forEach(t => {
            const incharge = t.incharge || 'Unassigned';
            if (!stats[incharge]) {
                stats[incharge] = { circle: incharge, clientCount: 0, noticeCount: 0, demand: 0, paid: 0, cases: [] };
            }
            stats[incharge].clientCount++;

            const clientNotices = notices.filter(n => n.gstin === t.gstin);
            stats[incharge].noticeCount += clientNotices.length;
            stats[incharge].demand += clientNotices.reduce((sum, n) => sum + (n.demandAmount || 0), 0);

            clientNotices.forEach(n => {
                const paidForNotice = payments.filter(p => p.noticeId === n.id).reduce((sum, p) => sum + p.amount, 0);
                stats[incharge].cases.push({
                    clientName: t.tradeName,
                    gstin: t.gstin,
                    arn: n.arn || n.noticeNumber,
                    demand: n.demandAmount || 0,
                    paid: paidForNotice,
                    id: n.id!
                });
            });

            const noticeIds = new Set(clientNotices.map(n => n.id));
            const paid = payments.filter(p => noticeIds.has(p.noticeId)).reduce((sum, p) => sum + p.amount, 0);
            stats[incharge].paid += paid;
        });

        let data = Object.values(stats).map(c => ({ ...c, outstanding: c.demand - c.paid }));

        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            data = data.filter(c => c.circle.toLowerCase().includes(lower));
        }

        if (sortConfig) {
            data.sort((a: any, b: any) => {
                const valA = a[sortConfig.key];
                const valB = b[sortConfig.key];
                if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
                if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
                return 0;
            });
        } else {
            data.sort((a: any, b: any) => b.demand - a.demand);
        }
        return data;
    }, [taxpayers, notices, payments, searchTerm, sortConfig]);

    const exportToExcel = () => {
        const wb = XLSX.utils.book_new();
        let ws;
        if (activeTab === 'clients') ws = XLSX.utils.json_to_sheet(clientReport);
        else if (activeTab === 'cases') ws = XLSX.utils.json_to_sheet(arnReport.map(r => ({ ...r, statuses: undefined, status: r.statusStr })));
        else if (activeTab === 'defects') ws = XLSX.utils.json_to_sheet(defectReport);
        else if (activeTab === 'jurisdiction') ws = XLSX.utils.json_to_sheet(circleReport);
        else if (activeTab === 'incharge') ws = XLSX.utils.json_to_sheet(inchargeReport.map(r => ({ Incharge: r.circle, Clients: r.clientCount, Notices: r.noticeCount, Demand: r.demand, Paid: r.paid, Outstanding: r.outstanding })));
        else ws = XLSX.utils.json_to_sheet(statusReport);
        XLSX.utils.book_append_sheet(wb, ws, "Report");
        XLSX.writeFile(wb, `GST_Nexus_Report_${activeTab}.xlsx`);
    };

    const exportToPDF = () => {
        const doc = new jsPDF('landscape');
        let head: any[] = [];
        let body: any[] = [];
        const title = `GST Nexus Report - ${activeTab.toUpperCase()}`;

        doc.setFontSize(22);
        doc.setTextColor(30, 41, 59); // slate-800
        doc.text(title, 14, 22);

        doc.setFontSize(10);
        doc.setTextColor(100, 116, 139); // slate-500
        doc.text(`Generated on: ${formatDate(new Date().toISOString())}`, 14, 30);

        // Define column alignments based on active tab
        let columnStyles: any = {};

        if (activeTab === 'clients') {
            head = [['Client', 'GSTIN', 'Notices', 'Statuses', 'Demand', 'Outstanding']];
            body = clientReport.map(c => [c.tradeName, c.gstin, c.noticesCount, c.statusStr, formatCurrency(c.totalDemand), formatCurrency(c.outstanding)]);
            columnStyles = { 4: { halign: 'right' }, 5: { halign: 'right' } };
        } else if (activeTab === 'cases') {
            head = [['Case ID (ARN)', 'Notices', 'Demand', 'Paid', 'Outstanding', 'Status']];
            body = arnReport.map(r => [r.arn, r.count, formatCurrency(r.demand), formatCurrency(r.paid), formatCurrency(r.outstanding), r.statusStr]);
            columnStyles = { 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' } };
        } else if (activeTab === 'defects') {
            head = [['Defect Type', 'Frequency', 'Total Demand']];
            body = defectReport.map(d => [d.type, d.count, formatCurrency(d.demand)]);
            columnStyles = { 1: { halign: 'center' }, 2: { halign: 'right' } };
        } else if (activeTab === 'jurisdiction') {
            head = [['Jurisdiction', 'Clients', 'Notices', 'Demand', 'Outstanding']];
            body = circleReport.map(c => [c.circle, c.clientCount, c.noticeCount, formatCurrency(c.demand), formatCurrency(c.outstanding)]);
            columnStyles = { 1: { halign: 'center' }, 2: { halign: 'center' }, 3: { halign: 'right' }, 4: { halign: 'right' } };
        } else if (activeTab === 'incharge') {
            head = [['Incharge', 'Clients', 'Cases', 'Demand', 'Outstanding']];
            body = inchargeReport.map(r => [r.circle, r.clientCount, r.noticeCount, formatCurrency(r.demand), formatCurrency(r.outstanding)]);
            columnStyles = { 1: { halign: 'center' }, 2: { halign: 'center' }, 3: { halign: 'right' }, 4: { halign: 'right' } };
        } else if (activeTab === 'status') {
            head = [['Status', 'Count', 'Demand', 'Collected', 'Pending']];
            body = statusReport.map(s => [s.status, s.count, formatCurrency(s.demand), formatCurrency(s.paid), formatCurrency(s.outstanding)]);
            columnStyles = { 1: { halign: 'center' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' } };
        }

        autoTable(doc, {
            startY: 40,
            head: head,
            body: body,
            theme: 'grid',
            headStyles: { fillColor: [79, 70, 229], textColor: 255, fontStyle: 'bold' }, // Indigo-600
            alternateRowStyles: { fillColor: [248, 250, 252] }, // slate-50
            styles: { fontSize: 10, cellPadding: 4, textColor: [51, 65, 85] }, // slate-700
            columnStyles: columnStyles,
            margin: { top: 40, right: 14, bottom: 20, left: 14 },
            didDrawPage: function (data) {
                // Footer page numbers
                doc.setFontSize(8);
                doc.setTextColor(148, 163, 184); // slate-400
                const str = 'Page ' + doc.getCurrentPageInfo().pageNumber;
                doc.text(str, data.settings.margin.left, doc.internal.pageSize.height - 10);
            }
        });

        doc.save(`GST_Nexus_Report_${activeTab}.pdf`);
    };

    const exportPowerBIData = () => {
        const data = {
            notices,
            defects,
            payments,
            taxpayers,
            generatedAt: new Date().toISOString()
        };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `GST_Nexus_PowerBI_Data_${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const handleSort = (key: string) => setSortConfig({ key, direction: sortConfig?.key === key && sortConfig.direction === 'desc' ? 'asc' : 'desc' });
    const SortIcon = ({ column }: { column: string }) => sortConfig?.key !== column ? <ArrowUpDown size={12} className="opacity-30 inline ml-1" /> : sortConfig.direction === 'asc' ? <ChevronUp size={12} className="inline ml-1" /> : <ChevronDown size={12} className="inline ml-1" />;
    const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#6366f1'];
    const formatCurrency = (val: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(val);

    return (
        <div className="space-y-6 pb-10">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div><h2 className="text-2xl font-bold text-slate-800">Reports & Analytics</h2><p className="text-slate-500 text-sm">Comprehensive compliance data</p></div>
                <div className="flex flex-col md:flex-row gap-2 w-full md:w-auto">
                    <div className="relative">
                        <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
                        <input
                            type="text"
                            placeholder="Search reports..."
                            className="pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 w-full md:w-64"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                    {activeTab !== 'powerbi' && (
                        <div className="flex gap-2">
                            <button onClick={exportToPDF} className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 shadow-sm transition-all whitespace-nowrap"><FileText size={18} /> Export PDF</button>
                            <button onClick={exportToExcel} className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 shadow-sm transition-all whitespace-nowrap"><FileDown size={18} /> Export Excel</button>
                        </div>
                    )}
                </div>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden min-h-[600px]">
                <div className="flex border-b border-slate-200 bg-slate-50 overflow-x-auto">
                    {[{ id: 'clients', label: 'Client Wise', icon: Users }, { id: 'jurisdiction', label: 'Jurisdiction', icon: Map }, { id: 'incharge', label: 'Team / Incharge', icon: User }, { id: 'status', label: 'Status Summary', icon: ListFilter }, { id: 'cases', label: 'Case / ARN Wise', icon: Layers }, { id: 'defects', label: 'Defect Analysis', icon: AlertCircle }, { id: 'powerbi', label: 'Power BI', icon: BarChart }, { id: 'mgmt_summary', label: 'Management Summary', icon: BarChart2 }, { id: 'custom', label: 'Custom Report', icon: SlidersHorizontal }].map((tab: any) => (
                        <button key={tab.id} onClick={() => setActiveTab(tab.id as any)} className={`flex-1 py-4 text-sm font-semibold border-b-2 transition-colors flex items-center justify-center gap-2 min-w-[140px] ${activeTab === tab.id ? 'border-blue-600 text-blue-600 bg-white' : 'border-transparent text-slate-500 hover:bg-slate-100'}`}><tab.icon size={16} /> {tab.label}</button>
                    ))}
                </div>

                <div className="p-6">
                    {activeTab === 'clients' && (
                        <div className="space-y-6 animate-in fade-in">
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                                <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                                    <h3 className="text-sm font-bold text-slate-700 mb-4 flex items-center gap-2"><BarChart size={16} /> Liability by Client <span className="text-xs font-normal text-slate-400 ml-2">(Click bar to view notices)</span></h3>
                                    <div className="h-64 cursor-pointer">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <ReBarChart data={clientReport.slice(0, 5)} layout="vertical" margin={{ top: 5, right: 30, left: 40, bottom: 5 }}>
                                                <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
                                                <XAxis type="number" hide />
                                                <YAxis dataKey="tradeName" type="category" width={100} tick={{ fontSize: 10 }} />
                                                <ReTooltip formatter={(value: number) => formatCurrency(value)} />
                                                <Bar dataKey="outstanding" fill="#ef4444" radius={[0, 4, 4, 0]} barSize={24} name="Outstanding" onClick={(data: any) => navigate('/notices', { state: { gstin: data.gstin } })} />
                                            </ReBarChart>
                                        </ResponsiveContainer>
                                    </div>
                                </div>
                                <div className="space-y-4">
                                    <div className="bg-blue-50 p-5 rounded-2xl border border-blue-100 text-center"><p className="text-blue-600 text-xs font-bold uppercase tracking-wider">Total Clients</p><p className="text-3xl font-bold text-blue-800 mt-2">{clientReport.length}</p></div>
                                    <div className="bg-amber-50 p-5 rounded-2xl border border-amber-100 text-center"><p className="text-amber-600 text-xs font-bold uppercase tracking-wider">Total Outstanding</p><p className="text-3xl font-bold text-amber-800 mt-2">{formatCurrency(clientReport.reduce((a, b) => a + b.outstanding, 0))}</p></div>
                                </div>
                            </div>
                            <div className="overflow-hidden border border-slate-200 rounded-xl shadow-sm">
                                <table className="w-full text-sm text-left">
                                    <thead className="bg-slate-50 text-slate-500 uppercase text-xs font-bold">
                                        <tr><th className="px-6 py-4 cursor-pointer hover:bg-slate-100" onClick={() => handleSort('tradeName')}>Client <SortIcon column="tradeName" /></th><th className="px-6 py-4 cursor-pointer hover:bg-slate-100 text-center" onClick={() => handleSort('noticesCount')}>Notices <SortIcon column="noticesCount" /></th><th className="px-6 py-4">Summary</th><th className="px-6 py-4 text-right cursor-pointer hover:bg-slate-100" onClick={() => handleSort('outstanding')}>Liability <SortIcon column="outstanding" /></th><th className="px-6 py-4 text-right">Actions</th></tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {clientReport.map(c => (
                                            <tr key={c.id} className="hover:bg-slate-50 transition-colors group">
                                                <td className="px-6 py-4"><div className="font-bold text-slate-800 cursor-pointer hover:text-blue-600" onClick={() => navigate('/notices', { state: { gstin: c.gstin } })}>{c.tradeName}</div><div className="text-xs font-mono text-slate-500 mt-0.5">{c.gstin}</div></td>
                                                <td className="px-6 py-4 text-center font-medium">{c.noticesCount}</td>
                                                <td className="px-6 py-4 text-xs text-slate-600 max-w-xs truncate" title={c.statusStr}>{c.statusStr}</td>
                                                <td className="px-6 py-4 text-right"><div className="font-bold text-red-600">{formatCurrency(c.outstanding)}</div><div className="text-[10px] text-slate-400">Total: {formatCurrency(c.totalDemand)}</div></td>
                                                <td className="px-6 py-4 text-right"><button onClick={() => navigate('/notices', { state: { gstin: c.gstin } })} className="text-xs bg-slate-100 hover:bg-blue-100 hover:text-blue-700 px-3 py-1.5 rounded transition-colors font-medium">View Cases</button></td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {activeTab === 'jurisdiction' && (
                        <div className="animate-in fade-in space-y-6">
                            <div className="overflow-hidden border border-slate-200 rounded-xl shadow-sm mb-6">
                                <table className="w-full text-sm text-left">
                                    <thead className="bg-slate-50 text-slate-500 uppercase text-xs font-bold">
                                        <tr>
                                            <th className="px-6 py-4 cursor-pointer hover:bg-slate-100" onClick={() => handleSort('circle')}>Jurisdiction / Circle <SortIcon column="circle" /></th>
                                            <th className="px-6 py-4 cursor-pointer hover:bg-slate-100 text-center" onClick={() => handleSort('clientCount')}>Clients <SortIcon column="clientCount" /></th>
                                            <th className="px-6 py-4 cursor-pointer hover:bg-slate-100 text-center" onClick={() => handleSort('noticeCount')}>Notices <SortIcon column="noticeCount" /></th>
                                            <th className="px-6 py-4 cursor-pointer hover:bg-slate-100 text-right" onClick={() => handleSort('demand')}>Total Demand <SortIcon column="demand" /></th>
                                            <th className="px-6 py-4 cursor-pointer hover:bg-slate-100 text-right" onClick={() => handleSort('outstanding')}>Outstanding <SortIcon column="outstanding" /></th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {circleReport.map((c, i) => (
                                            <tr key={i} className="hover:bg-slate-50 cursor-pointer" onClick={() => navigate('/taxpayers', { state: { search: c.circle } })}>
                                                <td className="px-6 py-4 font-bold text-slate-800">{c.circle}</td>
                                                <td className="px-6 py-4 text-center">{c.clientCount}</td>
                                                <td className="px-6 py-4 text-center">{c.noticeCount}</td>
                                                <td className="px-6 py-4 text-right font-medium">{formatCurrency(c.demand)}</td>
                                                <td className="px-6 py-4 text-right text-red-600 font-bold">{formatCurrency(c.outstanding)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                {circleReport.map((circle, idx) => (
                                    <div
                                        key={idx}
                                        className="bg-white border border-slate-200 rounded-xl p-5 hover:shadow-md transition-shadow relative overflow-hidden cursor-pointer group"
                                        onClick={() => navigate('/taxpayers', { state: { search: circle.circle } })}
                                    >
                                        <div className="absolute top-0 right-0 w-20 h-20 bg-slate-50 rounded-bl-full -mr-4 -mt-4 z-0 group-hover:bg-blue-50 transition-colors"></div>
                                        <div className="relative z-10">
                                            <h4 className="font-bold text-slate-800 mb-2 truncate flex items-center gap-2" title={circle.circle}>
                                                {circle.circle} <ExternalLink size={12} className="opacity-0 group-hover:opacity-100 transition-opacity text-blue-500" />
                                            </h4>
                                            <div className="grid grid-cols-2 gap-4 text-sm mb-4">
                                                <div><p className="text-slate-500 text-xs">Clients</p><p className="font-bold">{circle.clientCount}</p></div>
                                                <div><p className="text-slate-500 text-xs">Notices</p><p className="font-bold">{circle.noticeCount}</p></div>
                                            </div>
                                            <div className="border-t border-slate-100 pt-3">
                                                <p className="text-xs text-slate-500 uppercase font-bold">Total Demand</p>
                                                <p className="text-lg font-bold text-slate-700">{formatCurrency(circle.demand)}</p>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            {circleReport.length === 0 && <div className="text-center py-10 text-slate-400">No jurisdiction data found.</div>}
                        </div>
                    )}

                    {activeTab === 'incharge' && (
                        <div className="animate-in fade-in space-y-6">
                            <div className="overflow-hidden border border-slate-200 rounded-xl shadow-sm mb-6">
                                <table className="w-full text-sm text-left">
                                    <thead className="bg-slate-50 text-slate-500 uppercase text-xs font-bold">
                                        <tr>
                                            <th className="px-6 py-4 w-12 text-center"></th>
                                            <th className="px-6 py-4 cursor-pointer hover:bg-slate-100" onClick={() => handleSort('circle')}>Team Member / Incharge <SortIcon column="circle" /></th>
                                            <th className="px-6 py-4 cursor-pointer hover:bg-slate-100 text-center" onClick={() => handleSort('clientCount')}>Clients <SortIcon column="clientCount" /></th>
                                            <th className="px-6 py-4 cursor-pointer hover:bg-slate-100 text-center" onClick={() => handleSort('noticeCount')}>Cases <SortIcon column="noticeCount" /></th>
                                            <th className="px-6 py-4 cursor-pointer hover:bg-slate-100 text-right" onClick={() => handleSort('demand')}>Total Demand <SortIcon column="demand" /></th>
                                            <th className="px-6 py-4 cursor-pointer hover:bg-slate-100 text-right" onClick={() => handleSort('outstanding')}>Outstanding <SortIcon column="outstanding" /></th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {inchargeReport.map((c, i) => {
                                            const isExpanded = expandedInchargeRows.has(c.circle);
                                            return (
                                                <React.Fragment key={i}>
                                                    <tr className={`hover:bg-slate-50 cursor-pointer ${isExpanded ? 'bg-indigo-50/50' : ''}`} onClick={() => toggleInchargeRow(c.circle)}>
                                                        <td className="px-6 py-4 text-center text-slate-400">
                                                            {isExpanded ? <ChevronDown size={14} /> : <ChevronRightIcon size={14} />}
                                                        </td>
                                                        <td className="px-6 py-4 font-bold text-slate-800 flex items-center gap-2">
                                                            <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs">{c.circle.substring(0, 2).toUpperCase()}</div>
                                                            {c.circle}
                                                        </td>
                                                        <td className="px-6 py-4 text-center">{c.clientCount}</td>
                                                        <td className="px-6 py-4 text-center">{c.noticeCount}</td>
                                                        <td className="px-6 py-4 text-right font-medium">{formatCurrency(c.demand)}</td>
                                                        <td className="px-6 py-4 text-right text-red-600 font-bold">{formatCurrency(c.outstanding)}</td>
                                                    </tr>
                                                    {isExpanded && (
                                                        <tr>
                                                            <td colSpan={6} className="p-0 border-b border-slate-200">
                                                                <div className="bg-slate-50/80 p-4 pl-16 border-l-4 border-indigo-400 animate-in fade-in slide-in-from-top-2">
                                                                    <div className="flex justify-between items-center mb-3">
                                                                        <h5 className="font-bold text-slate-700 text-xs uppercase tracking-wider">Detailed Case Summary</h5>
                                                                        <button onClick={() => navigate('/notices', { state: { incharge: c.circle } })} className="text-xs flex items-center gap-1 bg-white border border-slate-300 px-3 py-1.5 rounded hover:bg-indigo-50 hover:text-indigo-700 transition-colors font-medium">
                                                                            <Layers size={14} /> View All Filtered Cases
                                                                        </button>
                                                                    </div>
                                                                    {c.cases && c.cases.length > 0 ? (
                                                                        <table className="w-full text-xs text-left bg-white rounded shadow-sm border border-slate-200">
                                                                            <thead className="bg-slate-100 text-slate-600">
                                                                                <tr>
                                                                                    <th className="px-4 py-2">Client Name</th>
                                                                                    <th className="px-4 py-2">Case ARN</th>
                                                                                    <th className="px-4 py-2 text-right">Demand</th>
                                                                                    <th className="px-4 py-2 text-right">Outstanding</th>
                                                                                    <th className="px-4 py-2 w-20 text-center">Action</th>
                                                                                </tr>
                                                                            </thead>
                                                                            <tbody className="divide-y divide-slate-100">
                                                                                {c.cases.map((caseItem, idx) => (
                                                                                    <tr key={idx} className="hover:bg-slate-50">
                                                                                        <td className="px-4 py-2 font-medium text-slate-700">{caseItem.clientName}</td>
                                                                                        <td className="px-4 py-2 font-mono text-slate-500">{caseItem.arn}</td>
                                                                                        <td className="px-4 py-2 text-right">{formatCurrency(caseItem.demand)}</td>
                                                                                        <td className="px-4 py-2 text-right font-medium text-red-600">{formatCurrency(caseItem.demand - caseItem.paid)}</td>
                                                                                        <td className="px-4 py-2 text-center">
                                                                                            <button onClick={() => navigate(`/notices/${caseItem.id}`)} className="text-blue-600 hover:text-blue-800 hover:underline">Open</button>
                                                                                        </td>
                                                                                    </tr>
                                                                                ))}
                                                                            </tbody>
                                                                        </table>
                                                                    ) : (
                                                                        <div className="text-slate-500 text-xs italic py-2">No active cases assigned.</div>
                                                                    )}
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    )}
                                                </React.Fragment>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                {inchargeReport.map((incharge, idx) => (
                                    <div key={idx} className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm relative overflow-hidden">
                                        <div className="absolute top-0 right-0 w-20 h-20 bg-indigo-50 rounded-bl-full -mr-4 -mt-4 z-0"></div>
                                        <div className="relative z-10">
                                            <h4 className="font-bold text-slate-800 mb-4 flex items-center gap-2 border-b border-slate-100 pb-2">
                                                <User size={16} className="text-indigo-600" /> {incharge.circle}
                                            </h4>
                                            <div className="grid grid-cols-2 gap-4 text-sm mb-4">
                                                <div className="bg-slate-50 p-2 rounded-lg text-center"><p className="text-slate-500 text-xs">Clients</p><p className="font-bold text-slate-700">{incharge.clientCount}</p></div>
                                                <div className="bg-slate-50 p-2 rounded-lg text-center"><p className="text-slate-500 text-xs">Cases</p><p className="font-bold text-slate-700">{incharge.noticeCount}</p></div>
                                            </div>
                                            <div className="pt-2">
                                                <div className="flex justify-between items-center mb-1">
                                                    <span className="text-xs text-slate-500 font-medium">Demand Handled</span>
                                                    <span className="text-sm font-bold text-slate-800">{formatCurrency(incharge.demand)}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            {inchargeReport.length === 0 && <div className="text-center py-10 text-slate-400">No GST Incharge data found. Assign incharges to taxpayers.</div>}
                        </div>
                    )}

                    {activeTab === 'cases' && (
                        <div className="animate-in fade-in">
                            <div className="overflow-hidden border border-slate-200 rounded-xl shadow-sm">
                                <table className="w-full text-sm text-left">
                                    <thead className="bg-slate-50 text-slate-500 uppercase text-xs font-bold">
                                        <tr>
                                            <th className="px-6 py-4 cursor-pointer hover:bg-slate-100" onClick={() => handleSort('arn')}>Case ID (ARN) <SortIcon column="arn" /></th>
                                            <th className="px-6 py-4 text-center cursor-pointer hover:bg-slate-100" onClick={() => handleSort('count')}>Notices <SortIcon column="count" /></th>
                                            <th className="px-6 py-4 text-right cursor-pointer hover:bg-slate-100" onClick={() => handleSort('demand')}>Total Demand <SortIcon column="demand" /></th>
                                            <th className="px-6 py-4 text-right cursor-pointer hover:bg-slate-100" onClick={() => handleSort('paid')}>Paid <SortIcon column="paid" /></th>
                                            <th className="px-6 py-4 text-right cursor-pointer hover:bg-slate-100" onClick={() => handleSort('outstanding')}>Outstanding <SortIcon column="outstanding" /></th>
                                            <th className="px-6 py-4">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {arnReport.map((r, i) => (
                                            <tr key={i} className="hover:bg-slate-50 transition-colors cursor-pointer" onClick={() => navigate('/notices', { state: { gstin: r.arn } })}>
                                                <td className="px-6 py-4 font-mono font-medium text-blue-600 hover:underline">{r.arn}</td>
                                                <td className="px-6 py-4 text-center">{r.count}</td>
                                                <td className="px-6 py-4 text-right font-medium">{formatCurrency(r.demand)}</td>
                                                <td className="px-6 py-4 text-right text-green-600">{formatCurrency(r.paid)}</td>
                                                <td className="px-6 py-4 text-right font-bold text-red-600">{formatCurrency(r.outstanding)}</td>
                                                <td className="px-6 py-4 text-xs text-slate-500 max-w-xs truncate">{r.statusStr}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {activeTab === 'defects' && (
                        <div className="animate-in fade-in grid grid-cols-1 lg:grid-cols-2 gap-8">
                            <div className="h-80">
                                <ResponsiveContainer width="100%" height="100%">
                                    <RePieChart>
                                        <Pie data={defectReport} cx="50%" cy="50%" outerRadius={80} fill="#8884d8" dataKey="count" nameKey="type" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                                            {defectReport.map((entry, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />)}
                                        </Pie>
                                        <ReTooltip />
                                        <Legend />
                                    </RePieChart>
                                </ResponsiveContainer>
                            </div>
                            <div className="overflow-hidden border border-slate-200 rounded-xl shadow-sm h-fit">
                                <table className="w-full text-sm text-left">
                                    <thead className="bg-slate-50 text-slate-500 uppercase text-xs font-bold">
                                        <tr>
                                            <th className="px-6 py-4 cursor-pointer hover:bg-slate-100" onClick={() => handleSort('type')}>Defect Type <SortIcon column="type" /></th>
                                            <th className="px-6 py-4 text-center cursor-pointer hover:bg-slate-100" onClick={() => handleSort('count')}>Frequency <SortIcon column="count" /></th>
                                            <th className="px-6 py-4 text-right cursor-pointer hover:bg-slate-100" onClick={() => handleSort('demand')}>Total Demand <SortIcon column="demand" /></th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {defectReport.map((d, i) => (
                                            <tr key={i} className="hover:bg-slate-50 transition-colors cursor-pointer" onClick={() => navigate('/notices', { state: { defectType: d.type } })}>
                                                <td className="px-6 py-4 font-medium text-blue-600 hover:underline">{d.type}</td>
                                                <td className="px-6 py-4 text-center">{d.count}</td>
                                                <td className="px-6 py-4 text-right font-mono">{formatCurrency(d.demand)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {activeTab === 'status' && (
                        <div className="animate-in fade-in">
                            <div className="overflow-hidden border border-slate-200 rounded-xl shadow-sm">
                                <table className="w-full text-sm text-left">
                                    <thead className="bg-slate-50 text-slate-500 uppercase text-xs font-bold">
                                        <tr>
                                            <th className="px-6 py-4 cursor-pointer hover:bg-slate-100" onClick={() => handleSort('status')}>Status <SortIcon column="status" /></th>
                                            <th className="px-6 py-4 text-center cursor-pointer hover:bg-slate-100" onClick={() => handleSort('count')}>Count <SortIcon column="count" /></th>
                                            <th className="px-6 py-4 text-right cursor-pointer hover:bg-slate-100" onClick={() => handleSort('demand')}>Total Demand <SortIcon column="demand" /></th>
                                            <th className="px-6 py-4 text-right cursor-pointer hover:bg-slate-100" onClick={() => handleSort('paid')}>Collected <SortIcon column="paid" /></th>
                                            <th className="px-6 py-4 text-right cursor-pointer hover:bg-slate-100" onClick={() => handleSort('outstanding')}>Pending <SortIcon column="outstanding" /></th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {statusReport.map((s, i) => (
                                            <tr key={i} className="hover:bg-slate-50 transition-colors cursor-pointer" onClick={() => navigate('/notices', { state: { status: s.status } })}>
                                                <td className="px-6 py-4"><span className="px-3 py-1 bg-slate-100 rounded-full text-xs font-bold text-blue-600 hover:text-blue-800 border border-slate-200">{s.status}</span></td>
                                                <td className="px-6 py-4 text-center font-medium">{s.count}</td>
                                                <td className="px-6 py-4 text-right">{formatCurrency(s.demand)}</td>
                                                <td className="px-6 py-4 text-right text-green-600">{formatCurrency(s.paid)}</td>
                                                <td className="px-6 py-4 text-right font-bold text-red-600">{formatCurrency(s.outstanding)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {activeTab === 'powerbi' && (
                        <div className="animate-in fade-in">
                            <div className="bg-slate-50 p-6 rounded-xl border border-slate-200 mb-6 flex flex-col md:flex-row justify-between items-center gap-4">
                                <div>
                                    <h3 className="font-bold text-slate-800 flex items-center gap-2"><Database size={20} className="text-blue-600" /> Data Source</h3>
                                    <p className="text-sm text-slate-500 mt-1">Export local JSON data for Power BI Desktop ingestion.</p>
                                </div>
                                <button onClick={exportPowerBIData} className="bg-slate-900 text-white px-5 py-2.5 rounded-lg flex items-center gap-2 text-sm font-medium hover:bg-slate-800 transition-all shadow-lg"><FileDown size={18} /> Download Data JSON</button>
                            </div>
                            <div className="space-y-4">
                                <label className="block text-sm font-bold text-slate-700">Embed Power BI Report URL (Publish to Web)</label>
                                <div className="flex gap-2">
                                    <input type="url" placeholder="https://app.powerbi.com/view?r=..." className="flex-1 p-3 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-yellow-500" value={powerBiUrl} onChange={e => setPowerBiUrl(e.target.value)} />
                                    <button onClick={savePowerBiUrl} className="bg-yellow-500 text-white px-6 py-3 rounded-lg font-bold hover:bg-yellow-600 transition-colors">Save URL</button>
                                </div>
                                {powerBiUrl ? (
                                    <iframe title="PowerBI Report" width="100%" height="600" src={powerBiUrl} frameBorder="0" allowFullScreen={true} className="rounded-xl border border-slate-200 shadow-sm mt-4 bg-slate-100"></iframe>
                                ) : (
                                    <div className="h-96 bg-slate-100 rounded-xl border-2 border-dashed border-slate-300 flex items-center justify-center text-slate-400 flex-col gap-2">
                                        <BarChart size={48} className="opacity-50" />
                                        <p>Enter a Power BI Embed URL to visualize reports here.</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {activeTab === 'mgmt_summary' && (
                        <div className="animate-in fade-in">
                            <MgmtSummaryReport />
                        </div>
                    )}

                    {activeTab === 'custom' && (
                        <div className="animate-in fade-in" style={{ minHeight: '70vh' }}>
                            <CustomReportBuilder />
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Reports;
