
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { ReconciliationRecord, ReconciliationRow } from '../types';
import { FileDown, Scale, Plus, ArrowLeft, Save, Trash2, Edit, Calculator, FileText, Layers, TrendingUp, AlertCircle, Upload, Download, CheckCircle, Lock, Unlock, XCircle, Printer, Wand2 } from 'lucide-react';
import * as XLSX from 'xlsx-js-style';
import { useAuth } from '../contexts/AuthContext';
import { Link } from 'react-router-dom';
import { formatDate } from '../utils/formatting';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const MONTHS = ['April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'January', 'February', 'March'];

const initialRows: ReconciliationRow[] = MONTHS.map(m => ({ period: m, sourceA: 0, sourceB: 0, diff: 0, remarks: '', status: 'Pending', isLocked: false }));

const Reconciliation: React.FC = () => {
    const { user } = useAuth();
    const [view, setView] = useState<'list' | 'edit'>('list');
    const [activeSubTab, setActiveSubTab] = useState<'all' | 'gstr1' | 'gstr3b' | 'itc'>('all');
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [formData, setFormData] = useState<Partial<ReconciliationRecord>>({
        rows: JSON.parse(JSON.stringify(initialRows)),
        type: 'Turnover (GSTR-1 vs Books)',
        financialYear: '2023-24'
    });

    const taxpayers = useLiveQuery(() => db.taxpayers.orderBy('tradeName').toArray());
    const reconciliations = useLiveQuery(() => db.reconciliations.reverse().toArray());

    // Filtered list based on active tab
    const filteredReconciliations = reconciliations?.filter(rec => {
        if (activeSubTab === 'all') return true;
        if (activeSubTab === 'gstr1') return rec.type === 'Turnover (GSTR-1 vs Books)';
        if (activeSubTab === 'gstr3b') return rec.type === 'Tax Liability (GSTR-3B vs Books)';
        if (activeSubTab === 'itc') return rec.type === 'ITC (GSTR-2B vs Books)';
        return true;
    });

    // Derived state for linked notices based on selected GSTIN
    const [linkedNotices, setLinkedNotices] = useState<any[]>([]);

    useEffect(() => {
        if (formData.gstin) {
            db.notices.where('gstin').equals(formData.gstin).toArray().then(setLinkedNotices);
        } else {
            setLinkedNotices([]);
        }
    }, [formData.gstin]);

    const handleCreateNew = () => {
        let defaultType: any = 'Turnover (GSTR-1 vs Books)';
        if (activeSubTab === 'gstr3b') defaultType = 'Tax Liability (GSTR-3B vs Books)';
        if (activeSubTab === 'itc') defaultType = 'ITC (GSTR-2B vs Books)';

        setFormData({
            rows: JSON.parse(JSON.stringify(initialRows)),
            type: defaultType,
            financialYear: '2023-24',
            gstin: '',
            noticeId: undefined
        });
        setView('edit');
    };

    const handleEdit = (record: ReconciliationRecord) => {
        // Ensure rows have new properties if opening old records
        const sanitizedRows = record.rows.map(r => ({
            ...r,
            status: r.status || (r.diff === 0 ? 'Matched' : 'Mismatch'),
            isLocked: r.isLocked || false
        }));

        setFormData({
            ...JSON.parse(JSON.stringify(record)),
            rows: sanitizedRows
        });
        setView('edit');
    };

    const handleDelete = async (id: number) => {
        if (confirm('Are you sure you want to delete this worksheet?')) {
            await db.reconciliations.delete(id);
            await db.auditLogs.add({
                entityType: 'Reconciliation', entityId: id, action: 'Delete', timestamp: new Date().toISOString(),
                user: user?.username || 'System', details: 'Deleted reconciliation worksheet'
            });
        }
    };

    const handleCellChange = (index: number, field: keyof ReconciliationRow, value: any) => {
        const newRows = [...(formData.rows || [])];
        if (newRows[index].isLocked && field !== 'isLocked') return; // Prevent edit if locked

        const numValue = field === 'sourceA' || field === 'sourceB' ? (parseFloat(value) || 0) : value;
        newRows[index] = { ...newRows[index], [field]: numValue };

        // Auto calculate diff & status
        if (field === 'sourceA' || field === 'sourceB') {
            const diff = newRows[index].sourceA - newRows[index].sourceB;
            newRows[index].diff = diff;
            if (diff === 0) newRows[index].status = 'Matched';
            else newRows[index].status = 'Mismatch';
        }
        setFormData({ ...formData, rows: newRows });
    };

    const toggleRowLock = (index: number) => {
        const newRows = [...(formData.rows || [])];
        newRows[index].isLocked = !newRows[index].isLocked;
        setFormData({ ...formData, rows: newRows });
    };

    const autoReconcile = () => {
        const threshold = parseFloat(prompt("Enter difference threshold for auto-match (₹):", "10") || "0");
        const newRows = formData.rows?.map(row => {
            if (row.isLocked) return row;
            if (Math.abs(row.diff) <= threshold) {
                return { ...row, status: 'Matched' as const, remarks: row.remarks || 'Rounding off' };
            }
            return row;
        });
        setFormData({ ...formData, rows: newRows });
    };

    const downloadTemplate = () => {
        const rows = initialRows.map(r => ({
            Period: r.period,
            Portal: 0,
            Books: 0,
            Remarks: ''
        }));
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(rows);
        XLSX.utils.book_append_sheet(wb, ws, "Reconciliation_Template");
        XLSX.writeFile(wb, "GSTNexus_Reconciliation_Template.xlsx");
    };

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (evt) => {
            try {
                const bstr = evt.target?.result;
                const wb = XLSX.read(bstr, { type: 'binary' });
                const ws = wb.Sheets[wb.SheetNames[0]];
                const data = XLSX.utils.sheet_to_json<any>(ws);

                const mappedRows = initialRows.map(row => {
                    const found = data.find((d: any) => {
                        const p = String(d.Period || d.Month || '').toLowerCase();
                        return p.includes(row.period.toLowerCase());
                    });

                    if (found) {
                        const valA = parseFloat(found['GSTR-1'] || found['GSTR-3B'] || found['Portal'] || found['Source A'] || 0);
                        const valB = parseFloat(found['Books'] || found['Tally'] || found['Source B'] || 0);
                        const diff = valA - valB;

                        return {
                            ...row,
                            sourceA: valA,
                            sourceB: valB,
                            diff: diff,
                            status: diff === 0 ? 'Matched' as const : 'Mismatch' as const,
                            remarks: String(found['Remarks'] || '')
                        };
                    }
                    return row;
                });

                setFormData(prev => ({ ...prev, rows: mappedRows }));
                alert("Data imported successfully!");
            } catch (err) {
                console.error(err);
                alert("Error parsing file.");
            }
        };
        reader.readAsBinaryString(file);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handleSave = async () => {
        if (!formData.gstin) { alert('Please select a Client/Taxpayer'); return; }

        try {
            const dataToSave = {
                ...formData,
                updatedAt: new Date().toISOString(),
                lastModifiedBy: user?.username || 'System'
            } as ReconciliationRecord;

            if (formData.id) {
                await db.reconciliations.update(formData.id, dataToSave as any);
            } else {
                await db.reconciliations.add(dataToSave);
            }

            await db.auditLogs.add({
                entityType: 'Reconciliation', entityId: formData.id || 'NEW', action: formData.id ? 'Update' : 'Create',
                timestamp: new Date().toISOString(), user: user?.username || 'System', details: `Reconciliation: ${formData.type}`
            });
            setView('list');
        } catch (e) {
            console.error(e);
            alert('Error saving reconciliation.');
        }
    };

    const exportToPDF = () => {
        const doc = new jsPDF();
        doc.setFontSize(16);
        doc.text("Reconciliation Statement", 14, 15);
        doc.setFontSize(10);

        const client = taxpayers?.find(t => t.gstin === formData.gstin);
        doc.text(`Client: ${client?.tradeName || formData.gstin}`, 14, 25);
        doc.text(`Type: ${formData.type}`, 14, 30);
        doc.text(`Financial Year: ${formData.financialYear}`, 14, 35);

        const tableData = formData.rows?.map(r => [
            r.period,
            formatCurrency(r.sourceA),
            formatCurrency(r.sourceB),
            formatCurrency(r.diff),
            r.status,
            r.remarks
        ]);

        autoTable(doc, {
            startY: 45,
            head: [['Period', 'Portal', 'Books', 'Diff', 'Status', 'Remarks']],
            body: tableData,
            theme: 'grid',
            headStyles: { fillColor: [41, 128, 185] }
        });

        // Totals
        const finalY = (doc as any).lastAutoTable.finalY + 10;
        doc.setFont("helvetica", "bold");
        doc.text(`Total Difference: ${formatCurrency(totalDiff)}`, 14, finalY);

        doc.save(`Recon_${formData.gstin}.pdf`);
    };

    const formatCurrency = (val: number) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(val);

    // Derived Summary Values
    const totalSourceA = formData.rows?.reduce((sum, r) => sum + r.sourceA, 0) || 0;
    const totalSourceB = formData.rows?.reduce((sum, r) => sum + r.sourceB, 0) || 0;
    const totalDiff = formData.rows?.reduce((sum, r) => sum + r.diff, 0) || 0;
    const matchedCount = formData.rows?.filter(r => r.status === 'Matched' || r.status === 'Explained').length || 0;
    const progress = formData.rows ? Math.round((matchedCount / formData.rows.length) * 100) : 0;
    const maxDiff = Math.max(...(formData.rows?.map(r => Math.abs(r.diff)) || [0]));

    if (view === 'list') {
        return (
            <div className="space-y-6 pb-10">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800">Reconciliation Worksheets</h2>
                        <p className="text-slate-500 text-sm">Compare GSTR returns against books of accounts</p>
                    </div>
                    <button onClick={handleCreateNew} className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 shadow-sm transition-all">
                        <Plus size={18} /> New Reconciliation
                    </button>
                </div>

                <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="flex border-b border-slate-200 overflow-x-auto">
                        <button onClick={() => setActiveSubTab('all')} className={`flex items-center gap-2 px-6 py-4 text-sm font-medium transition-colors ${activeSubTab === 'all' ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50/50' : 'text-slate-600 hover:bg-slate-50'}`}>
                            <Layers size={16} /> All Worksheets
                        </button>
                        <button onClick={() => setActiveSubTab('gstr1')} className={`flex items-center gap-2 px-6 py-4 text-sm font-medium transition-colors ${activeSubTab === 'gstr1' ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50/50' : 'text-slate-600 hover:bg-slate-50'}`}>
                            <FileText size={16} /> GSTR-1 vs Books
                        </button>
                        <button onClick={() => setActiveSubTab('gstr3b')} className={`flex items-center gap-2 px-6 py-4 text-sm font-medium transition-colors ${activeSubTab === 'gstr3b' ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50/50' : 'text-slate-600 hover:bg-slate-50'}`}>
                            <TrendingUp size={16} /> GSTR-3B vs Books
                        </button>
                        <button onClick={() => setActiveSubTab('itc')} className={`flex items-center gap-2 px-6 py-4 text-sm font-medium transition-colors ${activeSubTab === 'itc' ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50/50' : 'text-slate-600 hover:bg-slate-50'}`}>
                            <AlertCircle size={16} /> ITC (2B vs Books)
                        </button>
                    </div>

                    <div className="p-4 grid grid-cols-1 gap-4">
                        {filteredReconciliations?.map(rec => {
                            const taxpayer = taxpayers?.find(t => t.gstin === rec.gstin);
                            const tDiff = rec.rows.reduce((acc, r) => acc + r.diff, 0);
                            return (
                                <div key={rec.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row justify-between items-center gap-4 hover:shadow-md transition-shadow">
                                    <div className="flex items-start gap-4 flex-1">
                                        <div className={`p-3 rounded-lg ${tDiff === 0 ? 'bg-green-100 text-green-600' : 'bg-indigo-50 text-indigo-600'}`}><Scale size={24} /></div>
                                        <div>
                                            <h3 className="font-bold text-slate-800">{rec.type}</h3>
                                            <p className="text-sm text-slate-600 font-medium">{taxpayer?.tradeName} <span className="font-normal text-slate-400">({rec.gstin})</span></p>
                                            <div className="flex gap-3 mt-1 text-xs text-slate-500">
                                                <span className="bg-slate-100 px-2 py-0.5 rounded">FY {rec.financialYear}</span>
                                                {rec.noticeId && <span className="bg-blue-50 text-blue-700 px-2 py-0.5 rounded">Linked to Notice</span>}
                                                <span>Updated: {formatDate(rec.updatedAt)}</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="text-right px-4 border-l border-slate-100">
                                        <p className="text-xs text-slate-500 uppercase font-bold">Net Difference</p>
                                        <p className={`text-lg font-bold ${tDiff === 0 ? 'text-green-600' : 'text-red-600'}`}>{formatCurrency(tDiff)}</p>
                                    </div>
                                    <div className="flex gap-2">
                                        <button onClick={() => handleEdit(rec)} className="p-2 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors" title="Edit"><Edit size={18} /></button>
                                        <button onClick={() => handleDelete(rec.id!)} className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded transition-colors" title="Delete"><Trash2 size={18} /></button>
                                    </div>
                                </div>
                            );
                        })}
                        {filteredReconciliations?.length === 0 && <div className="text-center py-12 text-slate-400">No reconciliation worksheets found in this category.</div>}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6 pb-10">
            {/* Header / Navigation */}
            <div className="flex items-center justify-between">
                <button onClick={() => setView('list')} className="flex items-center gap-2 text-slate-500 hover:text-slate-800 font-medium"><ArrowLeft size={18} /> Back to List</button>
                <div className="flex gap-2">
                    <div className="relative group">
                        <button className="bg-white border border-slate-300 text-slate-700 px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-slate-50 shadow-sm">
                            <Wand2 size={16} /> Smart Actions
                        </button>
                        <div className="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-xl border border-slate-200 hidden group-hover:block z-20">
                            <button onClick={autoReconcile} className="w-full text-left px-4 py-2 text-sm hover:bg-slate-50 flex items-center gap-2"><CheckCircle size={14} /> Auto-Match (Round-off)</button>
                            <button onClick={() => fileInputRef.current?.click()} className="w-full text-left px-4 py-2 text-sm hover:bg-slate-50 flex items-center gap-2"><Upload size={14} /> Import Excel</button>
                            <button onClick={downloadTemplate} className="w-full text-left px-4 py-2 text-sm hover:bg-slate-50 flex items-center gap-2"><Download size={14} /> Download Template</button>
                        </div>
                    </div>
                    <input type="file" ref={fileInputRef} onChange={handleFileUpload} className="hidden" accept=".xlsx, .xls" />

                    <button onClick={exportToPDF} className="bg-white border border-slate-300 text-slate-700 px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-slate-50 shadow-sm">
                        <Printer size={18} /> Report
                    </button>
                    <button onClick={handleSave} className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 shadow-sm">
                        <Save size={18} /> Save
                    </button>
                </div>
            </div>

            {/* Summary Dashboard */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 animate-in slide-in-from-top-4">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
                    <div className="bg-blue-50 rounded-lg p-4 border border-blue-100">
                        <p className="text-blue-600 text-xs font-bold uppercase">Portal / GSTR</p>
                        <p className="text-xl font-bold text-slate-800">{formatCurrency(totalSourceA)}</p>
                    </div>
                    <div className="bg-indigo-50 rounded-lg p-4 border border-indigo-100">
                        <p className="text-indigo-600 text-xs font-bold uppercase">Books / Ledger</p>
                        <p className="text-xl font-bold text-slate-800">{formatCurrency(totalSourceB)}</p>
                    </div>
                    <div className={`rounded-lg p-4 border ${totalDiff === 0 ? 'bg-green-50 border-green-100' : 'bg-red-50 border-red-100'}`}>
                        <p className={`${totalDiff === 0 ? 'text-green-600' : 'text-red-600'} text-xs font-bold uppercase`}>Net Difference</p>
                        <p className={`text-xl font-bold ${totalDiff === 0 ? 'text-green-700' : 'text-red-700'}`}>{formatCurrency(totalDiff)}</p>
                    </div>
                    <div>
                        <p className="text-slate-500 text-xs font-bold uppercase mb-2">Completion ({progress}%)</p>
                        <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-green-500 transition-all duration-500" style={{ width: `${progress}%` }}></div>
                        </div>
                        <p className="text-xs text-slate-400 mt-2">{matchedCount} of {formData.rows?.length} months reconciled</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Client</label>
                        <select className="w-full p-2 border border-slate-300 rounded text-sm bg-white" value={formData.gstin} onChange={e => setFormData({ ...formData, gstin: e.target.value })}>
                            <option value="">-- Select Client --</option>
                            {taxpayers?.map(t => <option key={t.id} value={t.gstin}>{t.tradeName}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Notice (Optional)</label>
                        <select className="w-full p-2 border border-slate-300 rounded text-sm bg-white" value={formData.noticeId || ''} onChange={e => setFormData({ ...formData, noticeId: e.target.value ? parseInt(e.target.value) : undefined })}>
                            <option value="">-- None --</option>
                            {linkedNotices.map(n => <option key={n.id} value={n.id}>{n.noticeNumber}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Type</label>
                        <select className="w-full p-2 border border-slate-300 rounded text-sm bg-white" value={formData.type} onChange={e => setFormData({ ...formData, type: e.target.value as any })}>
                            <option>Turnover (GSTR-1 vs Books)</option>
                            <option>Tax Liability (GSTR-3B vs Books)</option>
                            <option>ITC (GSTR-2B vs Books)</option>
                            <option>Custom</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Period</label>
                        <select className="w-full p-2 border border-slate-300 rounded text-sm bg-white" value={formData.financialYear} onChange={e => setFormData({ ...formData, financialYear: e.target.value })}>
                            <option>2023-24</option>
                            <option>2022-23</option>
                            <option>2021-22</option>
                        </select>
                    </div>
                </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-slate-600 uppercase text-xs font-bold border-b border-slate-200">
                        <tr>
                            <th className="px-4 py-3 w-10"></th>
                            <th className="px-4 py-3 w-28">Period</th>
                            <th className="px-4 py-3 w-36 text-right">Portal</th>
                            <th className="px-4 py-3 w-36 text-right">Books</th>
                            <th className="px-4 py-3 w-40 text-right">Difference</th>
                            <th className="px-4 py-3 w-32 text-center">Status</th>
                            <th className="px-4 py-3">Remarks / Reason</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {formData.rows?.map((row, idx) => (
                            <tr key={idx} className={`hover:bg-slate-50 ${row.status === 'Matched' ? 'bg-green-50/30' : ''}`}>
                                <td className="px-2 py-2 text-center">
                                    <button onClick={() => toggleRowLock(idx)} className="text-slate-400 hover:text-slate-600 transition-colors">
                                        {row.isLocked ? <Lock size={14} className="text-amber-500" /> : <Unlock size={14} />}
                                    </button>
                                </td>
                                <td className="px-4 py-2 font-medium text-slate-700">{row.period}</td>
                                <td className="px-4 py-2">
                                    <input type="number" disabled={row.isLocked} className="w-full text-right p-1.5 border border-transparent hover:border-slate-300 focus:border-blue-500 rounded bg-transparent outline-none transition-all" value={row.sourceA} onChange={e => handleCellChange(idx, 'sourceA', e.target.value)} />
                                </td>
                                <td className="px-4 py-2">
                                    <input type="number" disabled={row.isLocked} className="w-full text-right p-1.5 border border-transparent hover:border-slate-300 focus:border-blue-500 rounded bg-transparent outline-none transition-all" value={row.sourceB} onChange={e => handleCellChange(idx, 'sourceB', e.target.value)} />
                                </td>
                                <td className="px-4 py-2 text-right relative group">
                                    <span className={`font-medium relative z-10 ${row.diff === 0 ? 'text-green-600' : 'text-red-600'}`}>{formatCurrency(row.diff)}</span>
                                    {/* Visual Bar for Magnitude */}
                                    {row.diff !== 0 && (
                                        <div
                                            className={`absolute bottom-0 left-0 h-1 ${row.diff > 0 ? 'bg-blue-200' : 'bg-red-200'}`}
                                            style={{ width: `${Math.min(Math.abs(row.diff) / (maxDiff || 1) * 100, 100)}%` }}
                                        ></div>
                                    )}
                                </td>
                                <td className="px-4 py-2 text-center">
                                    <button
                                        disabled={row.isLocked}
                                        onClick={() => {
                                            const states = ['Pending', 'Matched', 'Mismatch', 'Explained'];
                                            const currentIdx = states.indexOf(row.status || 'Pending');
                                            handleCellChange(idx, 'status', states[(currentIdx + 1) % states.length]);
                                        }}
                                        className={`text-xs px-2 py-1 rounded-full border font-medium ${row.status === 'Matched' ? 'bg-green-100 text-green-700 border-green-200' :
                                                row.status === 'Explained' ? 'bg-blue-100 text-blue-700 border-blue-200' :
                                                    row.status === 'Mismatch' ? 'bg-red-100 text-red-700 border-red-200' :
                                                        'bg-slate-100 text-slate-500 border-slate-200'
                                            }`}
                                    >
                                        {row.status || 'Pending'}
                                    </button>
                                </td>
                                <td className="px-4 py-2">
                                    <input type="text" disabled={row.isLocked} className="w-full p-1.5 border border-transparent hover:border-slate-300 focus:border-blue-500 rounded bg-transparent outline-none text-sm text-slate-600" value={row.remarks} onChange={e => handleCellChange(idx, 'remarks', e.target.value)} placeholder="Add note..." />
                                </td>
                            </tr>
                        ))}
                    </tbody>
                    <tfoot className="bg-slate-100 font-bold text-slate-800 border-t-2 border-slate-200">
                        <tr>
                            <td colSpan={2} className="px-4 py-3">TOTAL</td>
                            <td className="px-4 py-3 text-right">{formatCurrency(totalSourceA)}</td>
                            <td className="px-4 py-3 text-right">{formatCurrency(totalSourceB)}</td>
                            <td className={`px-4 py-3 text-right ${totalDiff !== 0 ? 'text-red-600' : 'text-green-600'}`}>{formatCurrency(totalDiff)}</td>
                            <td colSpan={2} className="px-4 py-3 text-xs font-normal text-slate-500 italic text-right">
                                {totalDiff === 0 ? <span className="text-green-600 font-bold flex items-center justify-end gap-1"><CheckCircle size={14} /> Fully Reconciled</span> : 'Discrepancy Found'}
                            </td>
                        </tr>
                    </tfoot>
                </table>
            </div>
        </div>
    );
};

export default Reconciliation;
