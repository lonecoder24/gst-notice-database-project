import React, { useState, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../../db';
import { useAuth } from '../../../contexts/AuthContext';
import { NoticeDefect, PaymentLog, TaxHeadValues } from '../../../types';
import { Calculator, Plus, Wallet, IndianRupee, X, Save, Edit, FileSpreadsheet, Upload, Download, CheckCircle } from 'lucide-react';
import { formatDate, formatCurrency, parseExcelDate } from '../../../utils/formatting';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { useNavigate } from 'react-router-dom';
import DefectCard from '../components/DefectCard';
import TaxHeadEditor from '../components/TaxHeadEditor';
import SearchableSelect from '../../../components/SearchableSelect';

const DefectsTab: React.FC<{ noticeId: number }> = ({ noticeId }) => {
    const navigate = useNavigate();
    const { user, checkPermission } = useAuth();
    const canEdit = checkPermission('edit_notices');
    const notice = useLiveQuery(() => db.notices.get(noticeId));
    const defects = useLiveQuery(() => db.defects.where('noticeId').equals(noticeId).toArray(), [noticeId]);
    const payments = useLiveQuery(() => db.payments.where('noticeId').equals(noticeId).toArray(), [noticeId]);
    const defectTypesConfig = useLiveQuery(() => db.appConfig.get({ key: 'defect_types' }));
    const defectTypes = defectTypesConfig?.value || ['ITC Mismatch', 'Short Payment', 'Others'];
    const [showModal, setShowModal] = useState(false);
    const [editingDefect, setEditingDefect] = useState<Partial<NoticeDefect> | null>(null);
    const [interestUptoDate, setInterestUptoDate] = useState<string>(new Date().toISOString().split('T')[0]);

    // Import State
    const [showImportModal, setShowImportModal] = useState(false);
    const [importType, setImportType] = useState<'defect' | 'payment'>('defect');
    const [isUploading, setIsUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Payment & Waive State
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [selectedDefectForPayment, setSelectedDefectForPayment] = useState<NoticeDefect | null>(null);
    const [paymentForm, setPaymentForm] = useState<{ paymentDate: string, challanNumber: string, bankName: string }>({ paymentDate: '', challanNumber: '', bankName: '' });
    const [paymentGrid, setPaymentGrid] = useState<Record<string, number>>({});
    const [editingPaymentId, setEditingPaymentId] = useState<number | null>(null);

    const [showWaiveModal, setShowWaiveModal] = useState(false);
    const [selectedDefectForWaive, setSelectedDefectForWaive] = useState<NoticeDefect | null>(null);
    const [waiveReason, setWaiveReason] = useState('');

    if (!notice) return null;

    const initialTaxHead: TaxHeadValues = { tax: 0, interest: 0, penalty: 0, lateFee: 0, others: 0 };

    const handleOpenModal = (defect?: NoticeDefect) => {
        setInterestUptoDate(new Date().toISOString().split('T')[0]);
        if (defect) {
            setEditingDefect(defect);
        } else {
            setEditingDefect({
                noticeId,
                defectType: '',
                section: '',
                description: '',
                status: 'Open',
                igst: { ...initialTaxHead },
                cgst: { ...initialTaxHead },
                sgst: { ...initialTaxHead },
                cess: { ...initialTaxHead }
            });
        }
        setShowModal(true);
    };

    const handleTaxHeadChange = (head: 'igst' | 'cgst' | 'sgst' | 'cess', field: keyof TaxHeadValues, val: number) => {
        if (!editingDefect) return;
        setEditingDefect(prev => ({
            ...prev,
            [head]: {
                ...(prev![head] as TaxHeadValues),
                [field]: val
            }
        }));
    };

    const handleSaveDefect = async () => {
        if (!editingDefect || !editingDefect.defectType) return alert("Defect Type required");

        let savedDefectId = editingDefect.id;
        if (editingDefect.id) {
            await db.defects.update(editingDefect.id, editingDefect as NoticeDefect);
        } else {
            savedDefectId = await db.defects.add(editingDefect as NoticeDefect) as number;
        }

        await updateNoticeDemand();

        setShowModal(false);
        setEditingDefect(null);
    };

    const updateNoticeDemand = async () => {
        const allDefects = await db.defects.where('noticeId').equals(noticeId).toArray();
        let totalDemand = 0;
        allDefects.forEach(d => {
            if (d.status === 'Waived') return;
            ['igst', 'cgst', 'sgst', 'cess'].forEach(head => {
                const vals = d[head as keyof NoticeDefect] as TaxHeadValues;
                if (vals) {
                    totalDemand += (vals.tax || 0) + (vals.interest || 0) + (vals.penalty || 0) + (vals.lateFee || 0) + (vals.others || 0);
                }
            });
        });

        const allPayments = await db.payments.where('noticeId').equals(noticeId).toArray();
        const totalPaid = allPayments.reduce((acc, p) => acc + p.amount, 0);

        const netBalance = Math.max(0, totalDemand - totalPaid);
        await db.notices.update(noticeId, { demandAmount: netBalance });
    };

    const calculateInterestForDefect = (defect: Partial<NoticeDefect>, uptoDateStr: string) => {
        const startDateStr = defect.interestStartDate || notice?.dueDate;
        if (!startDateStr) return defect;

        const startDate = new Date(startDateStr);
        const uptoDate = new Date(uptoDateStr);
        const diffTime = Math.max(0, uptoDate.getTime() - startDate.getTime());
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

        const ratePerDay = 0.18 / 365;
        const calcInterest = (tax: number) => Math.round(tax * ratePerDay * diffDays);

        return {
            ...defect,
            igst: { ...defect.igst, interest: calcInterest(defect.igst?.tax || 0) },
            cgst: { ...defect.cgst, interest: calcInterest(defect.cgst?.tax || 0) },
            sgst: { ...defect.sgst, interest: calcInterest(defect.sgst?.tax || 0) },
            cess: { ...defect.cess, interest: calcInterest(defect.cess?.tax || 0) }
        } as Partial<NoticeDefect>;
    };

    const handleCalculateInterestInsideModal = () => {
        if (!editingDefect) return;
        const updatedDefect = calculateInterestForDefect(editingDefect, interestUptoDate);
        setEditingDefect(updatedDefect);
    };

    const handleUpdateInterestTillToday = async () => {
        if (!defects || defects.length === 0) return;
        if (!confirm('Calculate 18% p.a. interest up to today for all defects based on their Interest Start Date (or Notice Due Date)?')) return;

        const todayStr = new Date().toISOString().split('T')[0];
        let totalDemand = 0;

        for (const defect of defects) {
            if (defect.status === 'Waived') continue;
            const updatedDefect = calculateInterestForDefect(defect, todayStr) as NoticeDefect;
            await db.defects.update(defect.id!, updatedDefect);
        }

        await updateNoticeDemand();
        alert('Interest calculated successfully for all open defects.');
    };

    const handleWaiveDefect = async () => {
        if (!selectedDefectForWaive) return;
        if (!waiveReason.trim()) return alert("Please provide a reason for waiving.");

        await db.defects.update(selectedDefectForWaive.id!, {
            status: 'Waived',
            description: `${selectedDefectForWaive.description}\n[WAIVED]: ${waiveReason}`
        });

        const timestamp = new Date().toISOString();
        await db.auditLogs.add({
            entityType: 'Notice', entityId: noticeId, action: 'Update', timestamp,
            user: user?.username || 'System', details: `Waived defect: ${selectedDefectForWaive.defectType}. Reason: ${waiveReason}`
        });

        await updateNoticeDemand();

        setShowWaiveModal(false);
        setSelectedDefectForWaive(null);
        setWaiveReason('');
    };

    const handleProcessPayment = async () => {
        if (!selectedDefectForPayment) return;

        const timestamp = new Date().toISOString();
        const pd = paymentForm.paymentDate || timestamp.split('T')[0];

        const validEntries = Object.entries(paymentGrid).filter(([_, amt]) => amt && amt > 0);
        if (validEntries.length === 0) {
            return alert("No payment amounts entered in the grid.");
        }

        if (editingPaymentId) {
            await db.payments.delete(editingPaymentId);
        }

        let createdCount = 0;
        let totalAmount = 0;

        for (const [key, amount] of validEntries) {
            const [majorHead, minorHead] = key.split('-');
            await db.payments.add({
                noticeId: noticeId,
                defectId: selectedDefectForPayment.id,
                amount: amount,
                paymentDate: pd,
                challanNumber: paymentForm.challanNumber || '',
                majorHead: majorHead as any,
                minorHead: minorHead as any,
                bankName: paymentForm.bankName || ''
            });
            createdCount++;
            totalAmount += amount;
        }

        await db.auditLogs.add({
            entityType: 'Notice', entityId: noticeId, action: 'Update', timestamp,
            user: user?.username || 'System', details: `${editingPaymentId ? 'Edited' : 'Added'} ${createdCount} payment entries totaling ${totalAmount} for defect: ${selectedDefectForPayment.defectType}`
        });

        await updateNoticeDemand();

        setShowPaymentModal(false);
        setSelectedDefectForPayment(null);
        setEditingPaymentId(null);
        setPaymentGrid({});
        setPaymentForm({ paymentDate: '', challanNumber: '', bankName: '' });
    };

    const handleDeletePayment = async (paymentId: number) => {
        if (!confirm('Are you sure you want to delete this payment record?')) return;
        await db.payments.delete(paymentId);
        await updateNoticeDemand();
    };

    const handleEditPayment = (payment: PaymentLog) => {
        if (!defects) return;
        const defect = defects.find(d => d.id === payment.defectId);
        if (!defect) return;

        setSelectedDefectForPayment(defect);
        setEditingPaymentId(payment.id!);

        setPaymentGrid({
            [`${payment.majorHead}-${payment.minorHead}`]: payment.amount
        });

        setPaymentForm({
            paymentDate: payment.paymentDate?.split('T')[0] || new Date().toISOString().split('T')[0],
            challanNumber: payment.challanNumber || '',
            bankName: payment.bankName || ''
        });

        setShowPaymentModal(true);
    };

    const openPaymentModal = (defect: NoticeDefect) => {
        setEditingPaymentId(null);
        setSelectedDefectForPayment(defect);
        setPaymentGrid({});
        setPaymentForm({
            paymentDate: new Date().toISOString().split('T')[0],
            challanNumber: '',
            bankName: ''
        });
        setShowPaymentModal(true);
    };

    const openWaiveModal = (defect: NoticeDefect) => {
        setSelectedDefectForWaive(defect);
        setWaiveReason('');
        setShowWaiveModal(true);
    };

    const downloadTemplate = async () => {
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Template');

        worksheet.getRow(1).eachCell((cell) => {
            cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
        });
        worksheet.views = [{ state: 'frozen', xSplit: 0, ySplit: 1 }];

        if (importType === 'defect') {
            const config = await db.appConfig.get({ key: 'defect_types' });
            const defectTypes = config?.value || ['ITC Mismatch', 'Short Payment', 'Others'];

            worksheet.columns = [
                { header: 'GSTIN (Auto)', key: 'gstin', width: 20 },
                { header: 'ARN/NoticeNo (Auto)', key: 'arn', width: 25 },
                { header: 'DefectType', key: 'defectType', width: 25 },
                { header: 'Section', key: 'section', width: 15 },
                { header: 'Description', key: 'description', width: 30 },
                { header: 'IGST Tax', key: 'igstTax', width: 15 },
                { header: 'CGST Tax', key: 'cgstTax', width: 15 },
                { header: 'SGST Tax', key: 'sgstTax', width: 15 },
                { header: 'CESS Tax', key: 'cessTax', width: 15 },
                { header: 'IGST Interest', key: 'igstInterest', width: 15 },
                { header: 'CGST Interest', key: 'cgstInterest', width: 15 },
                { header: 'SGST Interest', key: 'sgstInterest', width: 15 },
                { header: 'CESS Interest', key: 'cessInterest', width: 15 },
                { header: 'IGST Penalty', key: 'igstPenalty', width: 15 },
                { header: 'CGST Penalty', key: 'cgstPenalty', width: 15 },
                { header: 'SGST Penalty', key: 'sgstPenalty', width: 15 },
                { header: 'CESS Penalty', key: 'cessPenalty', width: 15 }
            ];

            worksheet.addRow({
                gstin: notice.gstin,
                arn: notice.arn || notice.noticeNumber,
                defectType: "ITC Mismatch",
                section: "16(2)(c)",
                description: "Sample description",
                igstTax: 10000, cgstTax: 5000, sgstTax: 5000, cessTax: 0,
                igstInterest: 500, cgstInterest: 250, sgstInterest: 250, cessInterest: 0,
                igstPenalty: 0, cgstPenalty: 0, sgstPenalty: 0, cessPenalty: 0
            });

            for (let i = 2; i <= 1000; i++) {
                worksheet.getCell(`C${i}`).dataValidation = {
                    type: 'list', allowBlank: true, formulae: [`"${defectTypes.join(',')}"`]
                };
                // Make auto fields read only style indication
                worksheet.getCell(`A${i}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } };
                worksheet.getCell(`B${i}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } };
            }

        } else if (importType === 'payment') {
            worksheet.columns = [
                { header: 'GSTIN (Auto)', key: 'gstin', width: 20 },
                { header: 'ARN/NoticeNo (Auto)', key: 'arn', width: 25 },
                { header: 'Amount', key: 'amount', width: 15 },
                { header: 'PaymentDate', key: 'paymentDate', width: 20 },
                { header: 'ChallanNumber', key: 'challanNumber', width: 20 },
                { header: 'MajorHead', key: 'majorHead', width: 15 },
                { header: 'MinorHead', key: 'minorHead', width: 15 },
                { header: 'BankName', key: 'bankName', width: 20 }
            ];

            worksheet.addRow({
                gstin: notice.gstin,
                arn: notice.arn || notice.noticeNumber,
                amount: 10500,
                paymentDate: new Date().toISOString().split('T')[0],
                challanNumber: "CPIN12345",
                majorHead: "IGST",
                minorHead: "Tax",
                bankName: "HDFC"
            });

            for (let i = 2; i <= 1000; i++) {
                worksheet.getCell(`A${i}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } };
                worksheet.getCell(`B${i}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } };
            }
        }

        const buffer = await workbook.xlsx.writeBuffer();
        saveAs(new Blob([buffer]), `${importType === 'defect' ? 'Defects' : 'Payments'}_Import_Template.xlsx`);
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsUploading(true);
        const reader = new FileReader();
        reader.onload = async (evt) => {
            try {
                const buffer = evt.target?.result as ArrayBuffer;
                const workbook = new ExcelJS.Workbook();
                await workbook.xlsx.load(buffer);
                const worksheet = workbook.worksheets[0];

                const headers: string[] = [];
                worksheet.getRow(1).eachCell((cell, colNumber) => {
                    headers[colNumber] = cell.value?.toString() || '';
                });

                const data: any[] = [];
                worksheet.eachRow((row, rowNumber) => {
                    if (rowNumber === 1) return;
                    const rowData: any = {};
                    row.eachCell((cell, colNumber) => {
                        rowData[headers[colNumber]] = cell.value;
                    });
                    data.push(rowData);
                });

                let count = 0;
                let skipped = 0;
                const timestamp = new Date().toISOString();

                if (importType === 'defect') {
                    for (const row of data) {
                        if (!row.DefectType && !row.defectType) { skipped++; continue; } // skip empty rows

                        const igst = { tax: parseFloat(row['IGST Tax'] || row.igstTax) || 0, interest: parseFloat(row['IGST Interest'] || row.igstInterest) || 0, penalty: parseFloat(row['IGST Penalty'] || row.igstPenalty) || 0, lateFee: 0, others: 0 };
                        const cgst = { tax: parseFloat(row['CGST Tax'] || row.cgstTax) || 0, interest: parseFloat(row['CGST Interest'] || row.cgstInterest) || 0, penalty: parseFloat(row['CGST Penalty'] || row.cgstPenalty) || 0, lateFee: 0, others: 0 };
                        const sgst = { tax: parseFloat(row['SGST Tax'] || row.sgstTax) || 0, interest: parseFloat(row['SGST Interest'] || row.sgstInterest) || 0, penalty: parseFloat(row['SGST Penalty'] || row.sgstPenalty) || 0, lateFee: 0, others: 0 };
                        const cess = { tax: parseFloat(row['CESS Tax'] || row.cessTax) || 0, interest: parseFloat(row['CESS Interest'] || row.cessInterest) || 0, penalty: parseFloat(row['CESS Penalty'] || row.cessPenalty) || 0, lateFee: 0, others: 0 };

                        const taxDemand = (igst.tax + cgst.tax + sgst.tax + cess.tax);
                        const interestDemand = (igst.interest + cgst.interest + sgst.interest + cess.interest);
                        const penaltyDemand = (igst.penalty + cgst.penalty + sgst.penalty + cess.penalty);

                        await db.defects.add({
                            noticeId: noticeId,
                            defectType: row.DefectType || row.defectType || 'General',
                            section: row.Section || row.section || '',
                            description: row.Description || row.description || '',
                            taxDemand, interestDemand, penaltyDemand,
                            igst, cgst, sgst, cess
                        });
                        count++;
                    }

                    // Recalculate total demand
                    const allDefects = await db.defects.where('noticeId').equals(noticeId).toArray();
                    let totalDemand = 0;
                    allDefects.forEach(d => {
                        ['igst', 'cgst', 'sgst', 'cess'].forEach(head => {
                            const vals = d[head as keyof NoticeDefect] as TaxHeadValues;
                            if (vals) {
                                totalDemand += (vals.tax || 0) + (vals.interest || 0) + (vals.penalty || 0) + (vals.lateFee || 0) + (vals.others || 0);
                            }
                        });
                    });
                    await db.notices.update(noticeId, { demandAmount: totalDemand });

                } else if (importType === 'payment') {
                    for (const row of data) {
                        const amount = parseFloat(row.Amount || row.amount);
                        if (isNaN(amount) || amount <= 0) { skipped++; continue; }

                        let paymentDateVal = new Date().toISOString();
                        const rawDate = row.PaymentDate || row.paymentDate;
                        if (rawDate instanceof Date) paymentDateVal = rawDate.toISOString();
                        else if (typeof rawDate === 'string') paymentDateVal = parseExcelDate(rawDate);

                        await db.payments.add({
                            noticeId: noticeId,
                            amount: amount,
                            paymentDate: paymentDateVal,
                            challanNumber: row.ChallanNumber || row.challanNumber || '',
                            majorHead: row.MajorHead || row.majorHead || 'IGST',
                            minorHead: row.MinorHead || row.minorHead || 'Tax',
                            bankName: row.BankName || row.bankName || ''
                        });
                        count++;
                    }
                }

                if (count > 0) {
                    await db.auditLogs.add({
                        entityType: 'Notice', entityId: noticeId, action: 'Update', timestamp,
                        user: user?.username || 'System', details: `Bulk imported ${count} ${importType}s. Skipped ${skipped}.`
                    });
                }

                alert(`Import Successful.\nAdded: ${count}\nSkipped: ${skipped}`);
                setShowImportModal(false);
            } catch (error) {
                console.error(error);
                alert('Error processing file. Please ensure format matches template.');
            } finally {
                setIsUploading(false);
            }
        };
        reader.readAsArrayBuffer(file);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    return (
        <div className="animate-in fade-in duration-300 space-y-8 pb-12">
            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-red-50 p-5 rounded-2xl border border-red-100 flex justify-between items-center shadow-sm">
                    <div>
                        <p className="text-red-600 font-bold text-sm uppercase tracking-wider">Active Demand</p>
                        <p className="text-3xl font-bold text-red-700 mt-1">{formatCurrency(notice.demandAmount || 0)}</p>
                    </div>
                    <div className="p-3 bg-red-100 rounded-xl text-red-600"><IndianRupee size={28} /></div>
                </div>
                <div className="bg-green-50 p-5 rounded-2xl border border-green-100 flex justify-between items-center shadow-sm">
                    <div>
                        <p className="text-green-600 font-bold text-sm uppercase tracking-wider">Total Paid</p>
                        <p className="text-3xl font-bold text-green-700 mt-1">{formatCurrency(payments?.reduce((acc, p) => acc + p.amount, 0) || 0)}</p>
                    </div>
                    <div className="p-3 bg-green-100 rounded-xl text-green-600"><Wallet size={28} /></div>
                </div>
            </div>

            <div>
                <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg font-bold text-slate-800">Defect Breakdown</h3>
                    <div className="flex gap-2">
                        {canEdit && (
                            <>
                                <button onClick={handleUpdateInterestTillToday} className="flex items-center gap-2 bg-white border border-slate-300 text-slate-700 px-3 py-2 rounded-lg text-sm hover:bg-slate-50 font-medium transition-colors">
                                    <Calculator size={16} /> Calculate Interest
                                </button>
                                <button onClick={() => setShowImportModal(true)} className="flex items-center gap-2 bg-white border border-slate-300 text-slate-700 px-3 py-2 rounded-lg text-sm hover:bg-slate-50 font-medium transition-colors">
                                    <FileSpreadsheet size={16} className="text-green-600" /> Import
                                </button>
                                <button onClick={() => handleOpenModal()} className="flex items-center gap-2 bg-slate-800 text-white px-3 py-2 rounded-lg text-sm hover:bg-slate-700 font-medium transition-colors">
                                    <Plus size={16} /> Add Defect
                                </button>
                            </>
                        )}
                    </div>
                </div>

                <div className="space-y-4">
                    {defects && defects.length > 0 ? defects.map(defect => {
                        return (
                            <DefectCard
                                key={defect.id}
                                defect={defect}
                                payments={payments || []}
                                canEdit={canEdit}
                                onPay={(d) => openPaymentModal(d)}
                                onWaive={(d) => openWaiveModal(d)}
                                onDeletePayment={handleDeletePayment}
                                onEditPayment={handleEditPayment}
                                onEdit={() => handleOpenModal(defect)}
                                onDelete={async (id) => {
                                    if (confirm('Delete this defect?')) {
                                        await db.defects.delete(id);
                                    }
                                }}
                            />
                        );
                    }) : (
                        <div className="text-center py-12 text-slate-400 bg-white border border-slate-200 rounded-xl">
                            <Calculator size={48} className="mx-auto mb-3 opacity-30" />
                            <p className="font-medium">No defects or demands found</p>
                        </div>
                    )}
                </div>
            </div>

            {/* Payments List */}
            {payments && payments.length > 0 && (
                <div>
                    <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2"><Wallet size={20} className="text-green-600" /> Payment History</h3>
                    <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase font-bold">
                                <tr>
                                    <th className="px-5 py-4">Date</th>
                                    <th className="px-5 py-4">Challan / Ref</th>
                                    <th className="px-5 py-4">Defect Scope</th>
                                    <th className="px-5 py-4 text-right">Amount</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {payments.map(p => (
                                    <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                                        <td className="px-5 py-4 font-medium text-slate-800">{formatDate(p.paymentDate)}</td>
                                        <td className="px-5 py-4 text-slate-600">
                                            {p.challanNumber || p.paymentReferenceNumber || 'N/A'}
                                        </td>
                                        <td className="px-5 py-4 text-slate-600">
                                            {p.defectId ? (defects?.find(d => d.id === p.defectId)?.defectType || 'Unknown') : 'Global'}
                                        </td>
                                        <td className="px-5 py-4 text-right font-bold text-green-700">{formatCurrency(p.amount)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {showModal && editingDefect && (
                <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
                        <div className="flex justify-between items-center p-6 border-b border-slate-100 bg-slate-50 rounded-t-xl">
                            <h3 className="text-xl font-bold flex items-center gap-2 text-slate-800">
                                {editingDefect.id ? <Edit className="text-blue-500" /> : <Plus className="text-green-500" />}
                                {editingDefect.id ? 'Edit Defect / Demand' : 'Add Missing Defect'}
                            </h3>
                            <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 bg-white hover:bg-slate-100 p-2 rounded-full border border-slate-200 transition-colors">
                                <X size={20} />
                            </button>
                        </div>
                        <div className="p-6 overflow-y-auto space-y-6 flex-1">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-2">
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1">Defect Type <span className="text-red-500">*</span></label>
                                    <SearchableSelect
                                        disabled={!canEdit}
                                        options={defectTypes.map((t: string) => ({ label: t, value: t }))}
                                        value={editingDefect.defectType || ''}
                                        onChange={(val) => setEditingDefect({ ...editingDefect, defectType: val as string })}
                                        placeholder="Select or Search Defect Type..."
                                        onCreateNew={async (searchVal) => {
                                            const newTypes = [...defectTypes, searchVal];
                                            const currentConfig = await db.appConfig.get({ key: 'defect_types' });
                                            if (currentConfig) {
                                                await db.appConfig.update(currentConfig.id!, { value: newTypes });
                                            } else {
                                                await db.appConfig.add({ key: 'defect_types', value: newTypes });
                                            }
                                            setEditingDefect({ ...editingDefect, defectType: searchVal });
                                        }}
                                        createNewText="Add New Defect Type"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1">Section</label>
                                    <input type="text" value={editingDefect.section || ''} onChange={(e) => setEditingDefect({ ...editingDefect, section: e.target.value })} className="w-full p-2 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500" placeholder="e.g. Section 73" />
                                </div>
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">Description</label>
                                <textarea value={editingDefect.description || ''} onChange={(e) => setEditingDefect({ ...editingDefect, description: e.target.value })} className="w-full p-2 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500 min-h-[80px]" placeholder="Brief description of the issue" />
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-2 border-b border-slate-100">
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1">Interest Start Date</label>
                                    <input type="date" value={editingDefect.interestStartDate || notice?.dueDate || ''} onChange={(e) => setEditingDefect({ ...editingDefect, interestStartDate: e.target.value })} className="w-full p-2 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500" />
                                    <p className="text-[10px] text-slate-400 mt-1">Defaults to Notice Due Date if empty.</p>
                                </div>
                                <div className="flex items-end gap-2">
                                    <div className="flex-1">
                                        <label className="block text-sm font-bold text-slate-700 mb-1">Interest Upto Date</label>
                                        <input type="date" value={interestUptoDate || ''} onChange={(e) => setInterestUptoDate(e.target.value)} className="w-full p-2 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500" />
                                    </div>
                                    <button onClick={handleCalculateInterestInsideModal} title="Auto-calculate interest at 18% p.a. on the Tax base entered below." className="bg-slate-800 flex-shrink-0 text-white px-3 py-2 rounded-lg text-sm font-medium hover:bg-slate-700 flex items-center justify-center gap-1.5 transition-colors">
                                        <Calculator size={16} /> Calc 18%
                                    </button>
                                </div>
                            </div>

                            <div className="pt-2">
                                <h4 className="font-bold text-slate-800 mb-3 text-sm flex items-center gap-2"><IndianRupee size={16} className="text-slate-500" /> Tax Head Breakdown</h4>
                                <TaxHeadEditor
                                    values={{
                                        igst: editingDefect.igst as TaxHeadValues,
                                        cgst: editingDefect.cgst as TaxHeadValues,
                                        sgst: editingDefect.sgst as TaxHeadValues,
                                        cess: editingDefect.cess as TaxHeadValues
                                    }}
                                    onChange={handleTaxHeadChange}
                                />
                            </div>
                        </div>
                        <div className="p-6 border-t border-slate-100 bg-slate-50 flex justify-end gap-3 rounded-b-xl">
                            <button onClick={() => setShowModal(false)} className="px-5 py-2.5 text-slate-600 font-bold hover:bg-slate-200 bg-white border border-slate-300 rounded-lg transition-colors">
                                Cancel
                            </button>
                            <button onClick={handleSaveDefect} className="flex items-center gap-2 bg-blue-600 text-white px-6 py-2.5 rounded-lg hover:bg-blue-700 shadow-md font-bold transition-all">
                                <Save size={18} /> Save Details
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Waive Modal */}
            {showWaiveModal && selectedDefectForWaive && (
                <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-md flex flex-col animate-in fade-in zoom-in-95 duration-200">
                        <div className="flex justify-between items-center p-5 border-b border-slate-100 bg-slate-50 rounded-t-xl">
                            <h3 className="text-lg font-bold flex items-center gap-2 text-slate-800">
                                <CheckCircle className="text-amber-500" /> Waive Defect
                            </h3>
                            <button onClick={() => setShowWaiveModal(false)} className="text-slate-400 hover:text-slate-600">
                                <X size={20} />
                            </button>
                        </div>
                        <div className="p-5 space-y-4">
                            <p className="text-sm text-slate-600">Are you sure you want to waive the defect <strong>{selectedDefectForWaive.defectType}</strong>?</p>
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">Reason for Waiving <span className="text-red-500">*</span></label>
                                <textarea value={waiveReason} onChange={(e) => setWaiveReason(e.target.value)} className="w-full p-2 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500 min-h-[80px]" placeholder="Explain why this demand is being waived..." />
                            </div>
                        </div>
                        <div className="p-5 border-t border-slate-100 bg-slate-50 flex justify-end gap-3 rounded-b-xl">
                            <button onClick={() => setShowWaiveModal(false)} className="px-4 py-2 text-slate-600 font-bold hover:bg-slate-200 bg-white border border-slate-300 rounded-lg transition-colors">Cancel</button>
                            <button onClick={handleWaiveDefect} className="bg-amber-500 text-white px-5 py-2 rounded-lg hover:bg-amber-600 font-bold transition-all shadow-md mt-0">Confirm Waive</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Payment Modal */}
            {showPaymentModal && selectedDefectForPayment && (
                <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-lg flex flex-col animate-in fade-in zoom-in-95 duration-200">
                        <div className="flex justify-between items-center p-5 border-b border-slate-100 bg-slate-50 rounded-t-xl">
                            <h3 className="text-lg font-bold flex items-center gap-2 text-slate-800">
                                <Wallet className="text-green-600" /> Record Payment
                            </h3>
                            <button onClick={() => setShowPaymentModal(false)} className="text-slate-400 hover:text-slate-600">
                                <X size={20} />
                            </button>
                        </div>
                        <div className="p-5 space-y-4">
                            <div className="bg-green-50 text-green-800 p-3 rounded-lg text-sm mb-2 border border-green-100">
                                Recording payment for <strong>{selectedDefectForPayment.defectType}</strong>.
                            </div>
                            <div className="grid grid-cols-3 gap-4 border-b border-slate-100 pb-4">
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1">Payment Date <span className="text-red-500">*</span></label>
                                    <input type="date" value={paymentForm.paymentDate || ''} onChange={(e) => setPaymentForm({ ...paymentForm, paymentDate: e.target.value })} className="w-full p-2 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500" />
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1">Challan Number</label>
                                    <input type="text" value={paymentForm.challanNumber || ''} onChange={(e) => setPaymentForm({ ...paymentForm, challanNumber: e.target.value })} className="w-full p-2 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500" placeholder="e.g. CPIN..." />
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1">Bank Name</label>
                                    <input type="text" value={paymentForm.bankName || ''} onChange={(e) => setPaymentForm({ ...paymentForm, bankName: e.target.value })} className="w-full p-2 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500" placeholder="e.g. HDFC Bank" />
                                </div>
                            </div>

                            <div className="overflow-x-auto border border-slate-200 rounded-lg mt-4">
                                <table className="w-full text-sm text-left">
                                    <thead className="text-xs text-slate-500 bg-slate-50 uppercase border-b border-slate-200">
                                        <tr>
                                            <th className="px-3 py-2 font-semibold">Minor Head</th>
                                            <th className="px-3 py-2 font-semibold text-center">IGST</th>
                                            <th className="px-3 py-2 font-semibold text-center">CGST</th>
                                            <th className="px-3 py-2 font-semibold text-center">SGST</th>
                                            <th className="px-3 py-2 font-semibold text-center">CESS</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 font-medium">
                                        {['Tax', 'Interest', 'Penalty', 'Fee', 'Others'].map(minor => (
                                            <tr key={minor} className="hover:bg-slate-50">
                                                <td className="px-3 py-1.5 whitespace-nowrap font-bold text-slate-700">{minor}</td>
                                                {['IGST', 'CGST', 'SGST', 'Cess'].map(major => {
                                                    const key = `${major}-${minor}`;
                                                    return (
                                                        <td key={key} className="p-1.5">
                                                            <input
                                                                type="number"
                                                                value={paymentGrid[key] || ''}
                                                                onChange={(e) => setPaymentGrid({ ...paymentGrid, [key]: parseFloat(e.target.value) || 0 })}
                                                                className="w-full p-1.5 text-right border border-slate-200 rounded focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none transition-shadow text-sm"
                                                                placeholder="0"
                                                            />
                                                        </td>
                                                    );
                                                })}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                        <div className="p-5 border-t border-slate-100 bg-slate-50 flex justify-end gap-3 rounded-b-xl">
                            <button onClick={() => setShowPaymentModal(false)} className="px-4 py-2 text-slate-600 font-bold hover:bg-slate-200 bg-white border border-slate-300 rounded-lg transition-colors">Cancel</button>
                            <button onClick={handleProcessPayment} className="bg-green-600 text-white px-5 py-2 rounded-lg hover:bg-green-700 font-bold transition-all shadow-md mt-0">Save Payment</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Import Modal */}
            {showImportModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 animate-in zoom-in-95">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                                <FileSpreadsheet className="text-green-600" /> Bulk Import
                            </h3>
                            <button onClick={() => setShowImportModal(false)}><X size={20} className="text-slate-400 hover:text-slate-600" /></button>
                        </div>

                        <div className="space-y-6">
                            <div className="flex gap-4 p-1 bg-slate-100 rounded-lg">
                                {['defect', 'payment'].map((t: any) => (
                                    <button
                                        key={t}
                                        onClick={() => setImportType(t)}
                                        className={`flex-1 py-2 text-sm font-medium rounded-md capitalize ${importType === t ? 'bg-white shadow-sm text-slate-800' : 'text-slate-500 hover:text-slate-700'}`}
                                    >
                                        {t}s
                                    </button>
                                ))}
                            </div>

                            <div className="bg-blue-50 p-4 rounded-lg border border-blue-100">
                                <p className="text-sm text-blue-800 mb-3">
                                    1. Download the {importType} template.<br />
                                    <span className="text-xs opacity-80">(It is pre-filled with this Notice's GSTIN and ARN)</span>
                                </p>
                                <button onClick={downloadTemplate} className="text-xs bg-white border border-blue-200 text-blue-700 px-3 py-2 rounded flex items-center gap-2 hover:bg-blue-50 transition-colors shadow-sm font-medium">
                                    <Download size={14} /> Download Template (.xlsx)
                                </button>
                            </div>

                            <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                                <p className="text-sm text-slate-700 mb-3">2. Upload the filled Excel file.</p>
                                <input
                                    type="file"
                                    accept=".xlsx, .xls"
                                    ref={fileInputRef}
                                    className="hidden"
                                    onChange={handleFileUpload}
                                />
                                <button
                                    onClick={() => fileInputRef.current?.click()}
                                    disabled={isUploading}
                                    className="w-full text-sm bg-slate-800 text-white px-4 py-2.5 rounded flex items-center justify-center gap-2 hover:bg-slate-700 transition-colors shadow-sm font-medium disabled:opacity-50"
                                >
                                    {isUploading ? 'Processing...' : <><Upload size={16} /> Select File & Import</>}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default DefectsTab;
