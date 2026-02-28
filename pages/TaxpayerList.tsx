
import React, { useState, useRef, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { Plus, Search, Building, Phone, MapPin, Trash2, Edit, Upload, FileSpreadsheet, Download, X, FileText, Filter, Users, Activity, AlertTriangle, Briefcase, Mail, Copy } from 'lucide-react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { Taxpayer } from '../types';

const TaxpayerList: React.FC = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [searchTerm, setSearchTerm] = useState(location.state?.search || '');
    const [showImportModal, setShowImportModal] = useState(false);
    const [selectedStatus, setSelectedStatus] = useState('');

    const statusConfig = useLiveQuery(() => db.appConfig.get({ key: 'taxpayer_statuses' }));
    const notices = useLiveQuery(() => db.notices.toArray()) || [];

    // Notice Count Map
    const noticeCounts = useMemo(() => {
        const counts: Record<string, number> = {};
        notices.forEach(n => {
            counts[n.gstin] = (counts[n.gstin] || 0) + 1;
        });
        return counts;
    }, [notices]);

    // Calculate unique statuses
    const uniqueStatuses = useLiveQuery(async () => {
        const configValues = statusConfig?.value || ['Active', 'Dormant', 'Suspended', 'Litigation Only', 'Closed'];
        const allTaxpayers = await db.taxpayers.toArray();
        const usedStatuses = new Set(allTaxpayers.map(t => t.status).filter(s => s && s.trim() !== ''));
        configValues.forEach((s: string) => usedStatuses.add(s));
        return Array.from(usedStatuses).sort();
    }, [statusConfig]);

    const taxpayers = useLiveQuery(async () => {
        let collection = db.taxpayers.toCollection();
        let result = await collection.toArray();

        if (selectedStatus) {
            result = result.filter(t => t.status === selectedStatus);
        }

        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            result = result.filter(t =>
                t.tradeName.toLowerCase().includes(lower) ||
                t.gstin.toLowerCase().includes(lower) ||
                t.legalName.toLowerCase().includes(lower) ||
                (t.stateCircle && t.stateCircle.toLowerCase().includes(lower))
            );
        }

        // Handle Dashboard Missing Contact filter
        if (location.state && 'missingContact' in location.state) {
            result = result.filter(t => !t.mobile || !t.email);
        }

        return result;
    }, [searchTerm, selectedStatus]);

    // Stats
    const stats = useMemo(() => {
        if (!taxpayers) return { total: 0, active: 0, litigation: 0 };
        return {
            total: taxpayers.length,
            active: taxpayers.filter(t => t.status === 'Active').length,
            litigation: taxpayers.filter(t => t.status === 'Litigation Only' || (noticeCounts[t.gstin] || 0) > 0).length
        };
    }, [taxpayers, noticeCounts]);

    const handleDelete = async (id: number) => {
        if (confirm('Are you sure? Linked notices will NOT be deleted but will lose taxpayer details.')) {
            await db.taxpayers.delete(id);
        }
    }

    // --- IMPORT LOGIC ---
    const downloadTemplate = async () => {
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Taxpayers');

        worksheet.columns = [
            { header: 'GSTIN', key: 'gstin', width: 20 },
            { header: 'Trade Name', key: 'tradeName', width: 25 },
            { header: 'Legal Name', key: 'legalName', width: 25 },
            { header: 'Status', key: 'status', width: 15 },
            { header: 'State Code', key: 'stateCode', width: 15 },
            { header: 'Mobile', key: 'mobile', width: 15 },
            { header: 'Email', key: 'email', width: 25 },
            { header: 'Registered Address', key: 'registeredAddress', width: 35 },
            { header: 'State Circle', key: 'stateCircle', width: 20 },
            { header: 'Central Range', key: 'centralRange', width: 20 },
        ];

        // Format Header
        worksheet.getRow(1).eachCell((cell) => {
            cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
        });
        worksheet.views = [{ state: 'frozen', xSplit: 0, ySplit: 1 }];

        // Add validations (Status)
        const statuses = uniqueStatuses || ['Active', 'Dormant', 'Suspended', 'Litigation Only', 'Closed'];
        const validStatuses = statuses.join(',');

        for (let i = 2; i <= 100; i++) {
            worksheet.getCell(`D${i}`).dataValidation = {
                type: 'list',
                allowBlank: true,
                formulae: [`"${validStatuses}"`]
            };
        }

        // Add Sample Data
        worksheet.addRow({
            gstin: "27ABCDE1234F1Z5",
            tradeName: "Acme Traders",
            legalName: "Acme Traders Pvt Ltd",
            status: "Active",
            stateCode: "27",
            mobile: "9876543210",
            email: "email@example.com",
            registeredAddress: "Shop 1, Market Road, Mumbai",
            stateCircle: "Pune Zone II",
            centralRange: "Range I Div III"
        });

        const buffer = await workbook.xlsx.writeBuffer();
        saveAs(new Blob([buffer]), "GSTNexus_Import_Taxpayers.xlsx");
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        try {
            const buffer = await file.arrayBuffer();
            const workbook = new ExcelJS.Workbook();
            await workbook.xlsx.load(buffer);
            const worksheet = workbook.worksheets[0];

            let count = 0;
            let errors = 0;

            const rows: any[] = [];
            worksheet.eachRow((row, rowNumber) => {
                if (rowNumber === 1) return; // Skip header

                const gstin = row.getCell(1).value?.toString()?.trim();
                const tradeName = row.getCell(2).value?.toString()?.trim();

                if (gstin && tradeName) {
                    rows.push({
                        gstin: gstin.toUpperCase(),
                        tradeName,
                        legalName: row.getCell(3).value?.toString()?.trim() || '',
                        status: row.getCell(4).value?.toString()?.trim() || 'Active',
                        stateCode: row.getCell(5).value?.toString()?.trim() || '',
                        mobile: row.getCell(6).value?.toString()?.trim() || '',
                        email: row.getCell(7).value?.toString()?.trim() || '',
                        registeredAddress: row.getCell(8).value?.toString()?.trim() || '',
                        stateCircle: row.getCell(9).value?.toString()?.trim() || '',
                        centralRange: row.getCell(10).value?.toString()?.trim() || ''
                    });
                }
            });

            for (const row of rows) {
                const exists = await db.taxpayers.where('gstin').equals(row.gstin).first();
                if (!exists) {
                    await db.taxpayers.add(row);
                    count++;
                } else {
                    errors++;
                }
            }

            alert(`Imported: ${count}. Skipped (Duplicate GSTIN): ${errors}`);
            setShowImportModal(false);
        } catch (err) {
            console.error(err);
            alert('Error parsing Excel file.');
        }

        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const getStatusColor = (status?: string) => {
        if (!status) return 'bg-slate-100 text-slate-600 border-slate-200';
        const s = status.toLowerCase();
        if (s === 'active') return 'bg-green-100 text-green-700 border-green-200';
        if (s === 'dormant') return 'bg-slate-100 text-slate-500 border-slate-200';
        if (s === 'suspended' || s === 'closed') return 'bg-red-100 text-red-700 border-red-200';
        return 'bg-amber-100 text-amber-700 border-amber-200';
    };

    const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text);
        // Optional: Add toast notification
    };

    return (
        <div className="flex flex-col h-full space-y-6 pb-10">
            {/* Header & Stats */}
            <div className="flex flex-col gap-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 tracking-tight">Taxpayer Master</h2>
                        <p className="text-slate-500 text-sm">Manage client directory and profiles</p>
                    </div>
                    <div className="flex gap-3">
                        <button onClick={() => setShowImportModal(true)} className="bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 px-4 py-2.5 rounded-xl flex items-center gap-2 shadow-sm transition-all font-medium text-sm">
                            <Upload size={16} /> Import Excel
                        </button>
                        <Link to="/taxpayers/new" className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl flex items-center gap-2 shadow-lg hover:translate-y-[-1px] transition-all font-medium text-sm">
                            <Plus size={18} /> Add Taxpayer
                        </Link>
                    </div>
                </div>

                {/* Quick Stats Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
                        <div className="p-3 bg-blue-50 text-blue-600 rounded-xl"><Users size={24} /></div>
                        <div>
                            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Clients</p>
                            <p className="text-2xl font-bold text-slate-800">{stats.total}</p>
                        </div>
                    </div>
                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
                        <div className="p-3 bg-green-50 text-green-600 rounded-xl"><Activity size={24} /></div>
                        <div>
                            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Active Status</p>
                            <p className="text-2xl font-bold text-slate-800">{stats.active}</p>
                        </div>
                    </div>
                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
                        <div className="p-3 bg-amber-50 text-amber-600 rounded-xl"><Briefcase size={24} /></div>
                        <div>
                            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">With Proceedings</p>
                            <p className="text-2xl font-bold text-slate-800">{stats.litigation}</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Main List Section */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
                <div className="flex flex-col md:flex-row gap-4 mb-6 items-center">
                    <div className="relative flex-1 w-full">
                        <Search className="absolute left-3 top-3 text-slate-400" size={18} />
                        <input
                            type="text"
                            placeholder="Search by Trade Name, GSTIN, or Legal Name..."
                            className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-shadow"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                    <div className="w-full md:w-56 relative">
                        <Filter className="absolute left-3 top-3 text-slate-400" size={18} />
                        <select
                            className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none bg-white appearance-none cursor-pointer"
                            value={selectedStatus}
                            onChange={(e) => setSelectedStatus(e.target.value)}
                        >
                            <option value="">All Statuses</option>
                            {uniqueStatuses?.map((s: string) => <option key={s} value={s}>{s}</option>)}
                        </select>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                        <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-y border-slate-200">
                            <tr>
                                <th className="px-6 py-4">Taxpayer Name</th>
                                <th className="px-6 py-4">GSTIN</th>
                                <th className="px-6 py-4">Contact Details</th>
                                <th className="px-6 py-4">GST Incharge</th>
                                <th className="px-6 py-4 w-32">Status</th>
                                <th className="px-6 py-4">Cases</th>
                                <th className="px-6 py-4 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {taxpayers?.map(t => {
                                const nCount = noticeCounts[t.gstin] || 0;
                                return (
                                    <tr key={t.id} className="hover:bg-slate-50 transition-colors group">
                                        <td className="px-6 py-4 align-top">
                                            <div className="font-bold text-slate-800 text-sm mb-0.5">{t.tradeName}</div>
                                            <div className="text-xs text-slate-500">{t.legalName}</div>
                                            {(t.stateCircle || t.centralRange) && (
                                                <div className="text-[10px] text-slate-400 mt-2 flex items-center gap-1">
                                                    <MapPin size={10} /> {t.stateCircle} {t.centralRange ? `/ ${t.centralRange}` : ''}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 align-top">
                                            <div className="flex items-center gap-2 group/gstin">
                                                <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2 py-1 rounded border border-slate-200">{t.gstin}</span>
                                                <button onClick={() => copyToClipboard(t.gstin)} className="text-slate-400 hover:text-blue-600 opacity-0 group-hover/gstin:opacity-100 transition-opacity" title="Copy GSTIN"><Copy size={14} /></button>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 align-top">
                                            <div className="flex flex-col gap-1.5 text-xs text-slate-600">
                                                {t.mobile ? <div className="flex items-center gap-2"><Phone size={12} className="text-slate-400" /> {t.mobile}</div> : <span className="text-amber-600 italic text-[10px]">No mobile</span>}
                                                {t.email ? <div className="flex items-center gap-2"><Mail size={12} className="text-slate-400" /> {t.email}</div> : <span className="text-amber-600 italic text-[10px]">No email</span>}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 align-top">
                                            {t.incharge ? (
                                                <span className="text-xs bg-indigo-50 text-indigo-700 border border-indigo-100 font-semibold px-2 py-1 rounded">{t.incharge}</span>
                                            ) : (
                                                <span className="text-xs text-slate-400 italic">Unassigned</span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 align-top">
                                            <span className={`text-[10px] px-2.5 py-1 rounded-full border font-bold uppercase tracking-wide ${getStatusColor(t.status)}`}>
                                                {t.status || 'Active'}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 align-top">
                                            {nCount > 0 ? (
                                                <button onClick={() => navigate('/notices', { state: { gstin: t.gstin } })} className="text-xs font-bold text-blue-600 bg-blue-50 hover:bg-blue-100 px-2.5 py-1 rounded border border-blue-200 flex items-center gap-1.5 transition-colors">
                                                    <FileText size={12} /> {nCount}
                                                </button>
                                            ) : (
                                                <span className="text-xs text-slate-400 font-medium px-2.5 py-1">—</span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 align-top text-right">
                                            <div className="flex justify-end gap-2 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity">
                                                <button onClick={() => navigate(`/taxpayers/${t.id}`)} className="p-1.5 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors" title="Edit">
                                                    <Edit size={16} />
                                                </button>
                                                <button onClick={() => handleDelete(t.id!)} className="p-1.5 hover:text-red-600 hover:bg-red-50 rounded transition-colors" title="Delete">
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>

                    {taxpayers?.length === 0 && (
                        <div className="flex flex-col items-center justify-center py-16 text-slate-400 bg-slate-50 border-b border-slate-200">
                            <Users size={48} className="mb-4 opacity-50" />
                            <p className="text-lg font-medium text-slate-600">No taxpayers found</p>
                            <p className="text-sm">Try adjusting your search or add a new taxpayer.</p>
                        </div>
                    )}
                </div>
            </div>

            {/* Import Modal */}
            {showImportModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 animate-in zoom-in-95">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                                <FileSpreadsheet className="text-green-600" /> Import Taxpayers
                            </h3>
                            <button onClick={() => setShowImportModal(false)} className="text-slate-400 hover:text-slate-600"><X size={20} /></button>
                        </div>

                        <div className="space-y-6">
                            <div className="bg-blue-50 p-4 rounded-xl border border-blue-100">
                                <p className="text-sm text-blue-800 mb-3 font-medium">1. Download the standard template.</p>
                                <button onClick={downloadTemplate} className="text-xs bg-white border border-blue-200 text-blue-700 px-4 py-2.5 rounded-lg flex items-center gap-2 hover:bg-blue-50 shadow-sm font-semibold transition-colors">
                                    <Download size={14} /> Download Excel Template
                                </button>
                            </div>

                            <div className="border-2 border-dashed border-slate-300 rounded-xl p-8 text-center hover:bg-slate-50 transition-colors cursor-pointer group" onClick={() => fileInputRef.current?.click()}>
                                <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-3 group-hover:bg-blue-100 group-hover:text-blue-600 transition-colors text-slate-400">
                                    <Upload size={24} />
                                </div>
                                <p className="text-sm font-medium text-slate-700">Click to upload filled Excel file</p>
                                <p className="text-xs text-slate-400 mt-1">Supports .xlsx, .xls</p>
                                <input type="file" ref={fileInputRef} className="hidden" accept=".xlsx, .xls" onChange={handleFileUpload} />
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default TaxpayerList;
