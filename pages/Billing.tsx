
import React, { useState, useMemo, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { Invoice, InvoiceStatus, InvoiceItem, Notice } from '../types';
import { Plus, Printer, Trash2, X, Save, IndianRupee, Clock, CheckCircle, FileText, Calendar, ListPlus, Search, AlertCircle, Ban } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useLocation } from 'react-router-dom';
import { formatDate } from '../utils/formatting';

// Extend InvoiceItem locally to include a UI-only ID for stable rendering
interface UiInvoiceItem extends InvoiceItem {
    _uiId: string;
}

type BillingTab = 'invoices' | 'queue' | 'non_billable';

const Billing: React.FC = () => {
    const { user } = useAuth();
    const [showModal, setShowModal] = useState(false);
    const [search, setSearch] = useState('');
    const [activeTab, setActiveTab] = useState<BillingTab>('invoices');
    const location = useLocation();

    // Data Fetching
    const invoices = useLiveQuery(() => db.invoices.reverse().toArray()) || [];
    const taxpayers = useLiveQuery(() => db.taxpayers.orderBy('tradeName').toArray()) || [];
    const activeNotices = useLiveQuery(() => db.notices.toArray()) || [];

    // Form State
    const initialForm = {
        invoiceNumber: `INV-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        date: new Date().toISOString().split('T')[0],
        dueDate: new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0], // +15 days
        gstin: '',
        status: InvoiceStatus.PENDING,
        notes: 'Thank you for your business.'
    };

    // Manage form data. Items are managed separately to handle the UI ID
    const [headerData, setHeaderData] = useState(initialForm);
    const [formItems, setFormItems] = useState<UiInvoiceItem[]>([{ description: '', amount: 0, _uiId: 'init-1' }]);
    const [editingId, setEditingId] = useState<number | undefined>(undefined);
    const [clientSearch, setClientSearch] = useState('');

    // Fetch Time Logs for the selected client to show hours worked
    const clientTimeLogs = useLiveQuery(async () => {
        if (!headerData.gstin) return [];

        const clientNotices = await db.notices.where('gstin').equals(headerData.gstin).toArray();
        const noticeIds = clientNotices.map(n => n.id!);

        const logs = await db.timeSheets.where('noticeId').anyOf(noticeIds).toArray();

        // Aggregate hours per notice
        const hoursMap: Record<number, number> = {};
        logs.forEach(log => {
            hoursMap[log.noticeId] = (hoursMap[log.noticeId] || 0) + log.hoursSpent;
        });
        return hoursMap;
    }, [headerData.gstin]);

    // Derived Values
    const itemsTotal = useMemo(() => formItems.reduce((sum, item) => sum + (item.amount || 0), 0) || 0, [formItems]);
    const taxAmount = itemsTotal * 0.18; // 18% GST Assumption
    const totalAmount = itemsTotal + taxAmount;

    // Handle incoming invoice generation request from Notice Detail or List (Bulk)
    useEffect(() => {
        if (location.state?.createFromNotice) {
            const notice = location.state.createFromNotice as Notice;

            setHeaderData({
                ...initialForm,
                gstin: notice.gstin,
            });
            setFormItems([{
                description: `Professional Fees for ${notice.noticeType} - Ref: ${notice.noticeNumber}`,
                amount: 0,
                noticeId: notice.id,
                arn: notice.arn,
                _uiId: `notice-${notice.id}`
            }]);
            setClientSearch(`${taxpayers.find(t => t.gstin === notice.gstin)?.tradeName || notice.gstin}`);
            setShowModal(true);
            window.history.replaceState({}, document.title);
        } else if (location.state?.createFromNotices) {
            const notices = location.state.createFromNotices as Notice[];
            if (notices.length > 0) {
                setHeaderData({
                    ...initialForm,
                    gstin: notices[0].gstin,
                });
                setFormItems(notices.map(n => ({
                    description: `Professional Fees - ${n.noticeType} (${n.noticeNumber})`,
                    amount: 0,
                    noticeId: n.id,
                    arn: n.arn,
                    _uiId: `notice-${n.id}`
                })));
                setClientSearch(`${taxpayers.find(t => t.gstin === notices[0].gstin)?.tradeName || notices[0].gstin}`);
                setShowModal(true);
                window.history.replaceState({}, document.title);
            }
        }
    }, [location, taxpayers]);

    // Extract unique ARNs / Notices for selected client for dropdown
    const availableNotices = useMemo(() => {
        if (!headerData.gstin) return [];
        return activeNotices.filter(n => n.gstin === headerData.gstin);
    }, [activeNotices, headerData.gstin]);

    // UNBILLED WORK DETECTION
    const unbilledNotices = useLiveQuery(async () => {
        if (!headerData.gstin || !showModal) return [];

        const allClientNotices = await db.notices.where('gstin').equals(headerData.gstin).toArray();
        const allInvoices = await db.invoices.where('gstin').equals(headerData.gstin).toArray();

        const billedNoticeIds = new Set<number>();
        allInvoices.forEach(inv => {
            inv.items.forEach(item => {
                if (item.noticeId) billedNoticeIds.add(item.noticeId);
            });
        });

        // Filter out notices already in current form
        const currentFormIds = new Set(formItems.map(i => i.noticeId).filter(id => id !== undefined));

        return allClientNotices.filter(n => !billedNoticeIds.has(n.id!) && !currentFormIds.has(n.id!) && !n.isNonBillable);
    }, [headerData.gstin, showModal, formItems]);


    // Data for Billing Queue Tab
    const billingQueue = useMemo(() => {
        if (!activeNotices || !invoices || !taxpayers) return [];

        // 1. Gather all notice IDs that HAVE been billed
        const billedNoticeIds = new Set<number>();
        invoices.forEach(inv => {
            inv.items.forEach(item => {
                if (item.noticeId) billedNoticeIds.add(item.noticeId);
            });
        });

        // 2. Find completed notices that are NOT in the billed set and ARE NOT non-billable
        const completedUnbilled = activeNotices.filter(n =>
            (n.status === 'Closed' || n.status === 'Order Issued' || n.status === 'Reply Filed') &&
            !billedNoticeIds.has(n.id!) &&
            !n.isNonBillable
        );

        // 3. Group them by taxpayer GSTIN
        const groupedMap = new Map<string, Notice[]>();
        completedUnbilled.forEach(n => {
            if (!groupedMap.has(n.gstin)) groupedMap.set(n.gstin, []);
            groupedMap.get(n.gstin)!.push(n);
        });

        // 4. Map to array with Taxpayer details
        return Array.from(groupedMap.entries()).map(([gstin, notices]) => {
            const tp = taxpayers.find(t => t.gstin === gstin);
            return {
                gstin,
                taxpayerName: tp?.tradeName || gstin,
                notices,
                totalAmountExpected: notices.reduce((sum, n) => sum + (n.demandAmount || 0), 0) // Just an informational stat
            };
        }).sort((a, b) => b.notices.length - a.notices.length); // Sort clients with most unbilled work first

    }, [activeNotices, invoices, taxpayers]);

    // Data for Non-Billable Queue Tab
    const nonBillableQueue = useMemo(() => {
        if (!activeNotices || !taxpayers) return [];

        const nonBillable = activeNotices.filter(n => n.isNonBillable);

        const groupedMap = new Map<string, Notice[]>();
        nonBillable.forEach(n => {
            if (!groupedMap.has(n.gstin)) groupedMap.set(n.gstin, []);
            groupedMap.get(n.gstin)!.push(n);
        });

        return Array.from(groupedMap.entries()).map(([gstin, notices]) => {
            const tp = taxpayers.find(t => t.gstin === gstin);
            return {
                gstin,
                taxpayerName: tp?.tradeName || gstin,
                notices,
                totalAmountExpected: 0
            };
        }).sort((a, b) => b.notices.length - a.notices.length);
    }, [activeNotices, taxpayers]);

    // Stats
    const stats = useMemo(() => {
        const totalBilled = invoices.reduce((sum, inv) => sum + inv.totalAmount, 0);
        const received = invoices.filter(inv => inv.status === InvoiceStatus.PAID).reduce((sum, inv) => sum + inv.totalAmount, 0);
        const pending = invoices.filter(inv => inv.status !== InvoiceStatus.PAID && inv.status !== InvoiceStatus.CANCELLED).reduce((sum, inv) => sum + inv.totalAmount, 0);
        const unbilledNoticesCount = billingQueue.reduce((sum, group) => sum + group.notices.length, 0);
        const nonBillableCount = nonBillableQueue.reduce((sum, group) => sum + group.notices.length, 0);
        return { totalBilled, received, pending, unbilledNoticesCount, nonBillableCount };
    }, [invoices, billingQueue, nonBillableQueue]);

    const filteredInvoices = useMemo(() => {
        if (!search) return invoices;
        const lower = search.toLowerCase();
        return invoices.filter(inv =>
            inv.invoiceNumber.toLowerCase().includes(lower) ||
            inv.taxpayerName.toLowerCase().includes(lower) ||
            inv.gstin.toLowerCase().includes(lower)
        );
    }, [invoices, search]);

    // Handlers
    const handleClientSearchChange = (val: string) => {
        setClientSearch(val);
        const match = taxpayers.find(t => `${t.tradeName} (${t.gstin})` === val);
        if (match) {
            setHeaderData(prev => ({ ...prev, gstin: match.gstin }));
        } else {
            const gstinMatch = taxpayers.find(t => t.gstin === val);
            if (gstinMatch) {
                setHeaderData(prev => ({ ...prev, gstin: gstinMatch.gstin }));
            } else {
                setHeaderData(prev => ({ ...prev, gstin: '' }));
            }
        }
    };

    const handleItemChange = (uiId: string, field: keyof InvoiceItem, value: any) => {
        setFormItems(prev => prev.map(item =>
            item._uiId === uiId ? { ...item, [field]: value } : item
        ));
    };

    const handleItemNoticeChange = (uiId: string, val: string) => {
        // Find notice by ARN first, then Notice Number
        const notice = availableNotices.find(n => (n.arn === val) || (n.noticeNumber === val));
        setFormItems(prev => prev.map(item => {
            if (item._uiId !== uiId) return item;

            if (notice) {
                return {
                    ...item,
                    noticeId: notice.id,
                    arn: notice.arn,
                    description: !item.description ? `Professional Fees - ${notice.noticeType} (${notice.arn || notice.noticeNumber})` : item.description
                };
            } else {
                return { ...item, noticeId: undefined, arn: undefined };
            }
        }));
    };

    const addItem = () => {
        setFormItems(prev => [...prev, { description: '', amount: 0, _uiId: Math.random().toString(36).substr(2, 9) }]);
    };

    const addUnbilledNotice = (notice: Notice) => {
        setFormItems(prev => [...prev, {
            description: `Professional Fees - ${notice.noticeType} (${notice.noticeNumber})`,
            amount: 0,
            noticeId: notice.id,
            arn: notice.arn,
            _uiId: `notice-${notice.id}`
        }]);
    };

    const removeItem = (uiId: string) => {
        if (formItems.length === 1) {
            // Don't remove the last item, just clear it
            setFormItems([{ description: '', amount: 0, _uiId: uiId }]);
            return;
        }
        setFormItems(prev => prev.filter(item => item._uiId !== uiId));
    };

    const calculateFeeFromHours = (uiId: string, hours: number) => {
        const rateStr = window.prompt("Enter Hourly Rate (₹):", "2500");
        if (rateStr) {
            const rate = parseFloat(rateStr);
            if (!isNaN(rate)) {
                handleItemChange(uiId, 'amount', hours * rate);
            }
        }
    }

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!headerData.gstin || formItems.length === 0) {
            alert('Select a valid Client and add at least one item.');
            return;
        }

        const client = taxpayers.find(t => t.gstin === headerData.gstin);

        // Remove UI-only ID before saving
        const cleanItems: InvoiceItem[] = formItems.map(({ _uiId, ...rest }) => rest);

        const payload = {
            ...headerData,
            items: cleanItems,
            taxpayerName: client?.tradeName || headerData.gstin,
            subTotal: itemsTotal,
            taxAmount,
            totalAmount,
            createdBy: user?.username || 'System'
        };

        if (editingId) {
            await db.invoices.update(editingId, payload);
        } else {
            await db.invoices.add(payload as Invoice);
            await db.auditLogs.add({
                entityType: 'Invoice', entityId: payload.invoiceNumber, action: 'Create', timestamp: new Date().toISOString(),
                user: user?.username || 'System', details: `Created Invoice ${payload.invoiceNumber} for ${payload.taxpayerName}`
            });
        }
        closeModal();
    };

    const toggleNonBillable = async (noticeId: number, isNonBillable: boolean) => {
        try {
            await db.notices.update(noticeId, { isNonBillable });
            await db.auditLogs.add({
                entityType: 'Notice', entityId: noticeId, action: 'Update', timestamp: new Date().toISOString(),
                user: user?.username || 'System', details: `Marked as ${isNonBillable ? 'Non-Billable' : 'Billable'}`
            });
        } catch (e) {
            console.error("Failed to update non-billable status", e);
        }
    };

    const closeModal = () => {
        setShowModal(false);
        setHeaderData(initialForm);
        setFormItems([{ description: '', amount: 0, _uiId: 'init-1' }]);
        setEditingId(undefined);
        setClientSearch('');
    };

    const handleCreateConsolidated = (group: { gstin: string, taxpayerName: string, notices: Notice[] }) => {
        setHeaderData({
            ...initialForm,
            gstin: group.gstin,
        });
        setFormItems(group.notices.map(n => ({
            description: `Professional Fees - ${n.noticeType} (${n.noticeNumber})`,
            amount: 0,
            noticeId: n.id,
            arn: n.arn,
            _uiId: `notice-${n.id}`
        })));
        setClientSearch(`${group.taxpayerName} (${group.gstin})`);
        setShowModal(true);
    };

    const deleteInvoice = async (id: number) => {
        if (window.confirm('Delete this invoice? This action cannot be undone.')) {
            await db.invoices.delete(id);
        }
    };

    const markPaid = async (id: number) => {
        const today = new Date().toISOString().split('T')[0];
        const paymentDate = window.prompt("Enter Payment Received Date (YYYY-MM-DD):", today);

        if (paymentDate) {
            await db.invoices.update(id, {
                status: InvoiceStatus.PAID,
                paymentDate: paymentDate
            });

            await db.auditLogs.add({
                entityType: 'Invoice', entityId: id, action: 'Update', timestamp: new Date().toISOString(),
                user: user?.username || 'System', details: `Marked Invoice #${id} as Paid on ${paymentDate}`
            });
        }
    };

    const generatePDF = async (invoice: Invoice) => {
        try {
            const doc = new jsPDF();
            const client = taxpayers.find(t => t.gstin === invoice.gstin);

            // Header
            doc.setFontSize(20);
            doc.text("INVOICE", 14, 22);
            doc.setFontSize(10);
            doc.text("GST Nexus Associates", 14, 30);
            doc.text("123, CA Street, Business Park", 14, 35);
            doc.text("Pune, MH - 411001", 14, 40);
            doc.text("GSTIN: 27AAAAA0000A1Z5", 14, 45);

            // Invoice Details (Right Aligned)
            doc.text(`Invoice No: ${invoice.invoiceNumber}`, 140, 30);
            doc.text(`Date: ${formatDate(invoice.date)}`, 140, 35);
            doc.text(`Due Date: ${formatDate(invoice.dueDate)}`, 140, 40);
            doc.text(`Status: ${invoice.status}`, 140, 45);
            if (invoice.paymentDate) doc.text(`Paid On: ${formatDate(invoice.paymentDate)}`, 140, 50);

            // Bill To
            doc.text("Bill To:", 14, 60);
            doc.setFont("helvetica", "bold");
            doc.text(invoice.taxpayerName, 14, 65);
            doc.setFont("helvetica", "normal");
            if (client) {
                doc.text(client.registeredAddress || '', 14, 70, { maxWidth: 80 });
                doc.text(`GSTIN: ${invoice.gstin}`, 14, 85);
            } else {
                doc.text(`GSTIN: ${invoice.gstin}`, 14, 70);
            }

            // Table
            const tableRows = invoice.items.map(item => {
                let desc = item.description;
                if (item.arn) desc += `\n(Case ID: ${item.arn})`;
                return [
                    desc,
                    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(item.amount)
                ];
            });

            autoTable(doc, {
                startY: 95,
                head: [['Description', 'Amount']],
                body: tableRows,
                theme: 'grid',
                headStyles: { fillColor: [66, 66, 66] },
                columnStyles: { 1: { halign: 'right' } }
            });

            // Totals
            const finalY = (doc as any).lastAutoTable.finalY + 10;
            doc.text(`Sub Total:`, 140, finalY);
            doc.text(`${new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(invoice.subTotal)}`, 190, finalY, { align: 'right' });

            doc.text(`GST (18%):`, 140, finalY + 7);
            doc.text(`${new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(invoice.taxAmount)}`, 190, finalY + 7, { align: 'right' });

            doc.setFont("helvetica", "bold");
            doc.text(`Total Amount:`, 140, finalY + 16);
            doc.text(`${new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(invoice.totalAmount)}`, 190, finalY + 16, { align: 'right' });

            // Footer
            doc.setFont("helvetica", "normal");
            doc.setFontSize(8);
            doc.text("Notes:", 14, finalY + 30);
            doc.text(invoice.notes || '', 14, finalY + 35);
            doc.text("Bank Details: HDFC Bank, Acc: 1234567890, IFSC: HDFC0001234", 14, finalY + 45);

            doc.save(`Invoice_${invoice.invoiceNumber}.pdf`);

            // Automatically update status to SENT if it was PENDING or DRAFT
            if (invoice.id && (invoice.status === InvoiceStatus.PENDING || invoice.status === InvoiceStatus.DRAFT)) {
                await db.invoices.update(invoice.id, { status: InvoiceStatus.SENT });
                await db.auditLogs.add({
                    entityType: 'Invoice', entityId: invoice.id, action: 'Update', timestamp: new Date().toISOString(),
                    user: user?.username || 'System', details: `Invoice marked as Sent (Printed)`
                });
            }
        } catch (err) {
            console.error("PDF Generation Error:", err);
            alert("Failed to generate PDF. Please ensure all libraries are loaded.");
        }
    };

    const formatCurrency = (val: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(val);

    return (
        <React.Fragment>
            <div className="space-y-6 pb-10">

                {/* Billing Dashboard Container */}
                <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 mb-6">
                        <div>
                            <h2 className="text-2xl font-extrabold text-slate-800">Billing & Invoices</h2>
                            <p className="text-slate-500 text-sm">Manage client invoicing and track collections</p>
                        </div>
                        <button onClick={() => { closeModal(); setShowModal(true); }} className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-lg flex items-center gap-2 shadow-lg hover:shadow-blue-200 transition-all font-bold">
                            <Plus size={18} /> Create Invoice
                        </button>
                    </div>

                    {/* KPI Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        {/* Total Billed */}
                        <div className="bg-gradient-to-r from-blue-500 to-blue-600 rounded-xl p-5 text-white shadow-md relative overflow-hidden flex items-center gap-4">
                            <div className="bg-white/20 p-3 rounded-lg backdrop-blur-sm border border-white/10 relative z-10">
                                <FileText size={24} className="text-white" />
                            </div>
                            <div className="relative z-10">
                                <p className="text-blue-100 text-sm font-semibold mb-1">Total Billed</p>
                                <h3 className="text-2xl font-extrabold">{formatCurrency(stats.totalBilled)}</h3>
                            </div>
                            <div className="absolute -bottom-4 -right-4 w-24 h-24 bg-white/10 rounded-full blur-xl"></div>
                        </div>

                        {/* Received */}
                        <div className="bg-gradient-to-r from-emerald-500 to-emerald-600 rounded-xl p-5 text-white shadow-md relative overflow-hidden flex items-center gap-4">
                            <div className="bg-white/20 p-3 rounded-lg backdrop-blur-sm border border-white/10 relative z-10">
                                <CheckCircle size={24} className="text-white" />
                            </div>
                            <div className="relative z-10">
                                <p className="text-emerald-100 text-sm font-semibold mb-1">Received</p>
                                <h3 className="text-2xl font-extrabold">{formatCurrency(stats.received)}</h3>
                            </div>
                            <div className="absolute -bottom-4 -right-4 w-24 h-24 bg-white/10 rounded-full blur-xl"></div>
                        </div>

                        {/* Pending */}
                        <div className="bg-gradient-to-r from-amber-500 to-amber-600 rounded-xl p-5 text-white shadow-md relative overflow-hidden flex items-center gap-4">
                            <div className="bg-white/20 p-3 rounded-lg backdrop-blur-sm border border-white/10 relative z-10">
                                <Clock size={24} className="text-white" />
                            </div>
                            <div className="relative z-10">
                                <p className="text-amber-100 text-sm font-semibold mb-1">Pending</p>
                                <h3 className="text-2xl font-extrabold">{formatCurrency(stats.pending)}</h3>
                            </div>
                            <div className="absolute -bottom-4 -right-4 w-24 h-24 bg-white/10 rounded-full blur-xl"></div>
                        </div>

                        {/* Expected / Unbilled Queue - Violet */}
                        <div
                            onClick={() => setActiveTab('queue')}
                            className={`bg-gradient-to-r from-violet-500 to-violet-600 rounded-xl p-5 text-white shadow-md relative overflow-hidden flex justify-between items-center cursor-pointer transition-transform hover:scale-105 ${activeTab === 'queue' ? 'ring-4 ring-violet-300 ring-offset-2' : ''}`}
                        >
                            <div className="relative z-10">
                                <p className="text-violet-100 text-sm font-semibold mb-1">Unbilled Work</p>
                                <h3 className="text-2xl font-extrabold">{stats.unbilledNoticesCount} <span className="text-sm font-medium opacity-80">Cases</span></h3>
                            </div>
                            <div className="bg-white/20 p-3 rounded-lg backdrop-blur-sm border border-white/10 relative z-10">
                                <ListPlus size={24} className="text-white" />
                            </div>
                            <div className="absolute -bottom-4 -left-4 w-24 h-24 bg-white/10 rounded-full blur-xl"></div>
                        </div>
                    </div>
                </div>

                {/* Tabs */}
                <div className="flex border-b border-slate-200 mb-6 mt-4">
                    <button
                        onClick={() => setActiveTab('invoices')}
                        className={`px-6 py-3 font-bold text-sm border-b-2 transition-colors flex items-center gap-2 ${activeTab === 'invoices' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'}`}
                    >
                        <FileText size={16} /> Invoices History
                    </button>
                    <button
                        onClick={() => setActiveTab('queue')}
                        className={`px-6 py-3 font-bold text-sm border-b-2 transition-colors flex items-center gap-2 ${activeTab === 'queue' ? 'border-violet-600 text-violet-600' : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'}`}
                    >
                        <ListPlus size={16} /> Billing Queue
                        {stats.unbilledNoticesCount > 0 && (
                            <span className="bg-violet-100 text-violet-700 py-0.5 px-2 rounded-full text-xs ml-1">{stats.unbilledNoticesCount}</span>
                        )}
                    </button>
                    <button
                        onClick={() => setActiveTab('non_billable')}
                        className={`px-6 py-3 font-bold text-sm border-b-2 transition-colors flex items-center gap-2 ${activeTab === 'non_billable' ? 'border-slate-600 text-slate-600' : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'}`}
                    >
                        <Ban size={16} /> Non-Billable
                        {stats.nonBillableCount > 0 && (
                            <span className="bg-slate-100 text-slate-700 py-0.5 px-2 rounded-full text-xs ml-1">{stats.nonBillableCount}</span>
                        )}
                    </button>
                </div>

                {/* Main Content Area */}
                {activeTab === 'invoices' && (
                    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-in fade-in duration-300">
                        <div className="p-4 border-b border-slate-200 bg-slate-50/50">
                            <div className="relative max-w-sm">
                                <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
                                <input
                                    type="text"
                                    placeholder="Search Invoices..."
                                    className="pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-full bg-white transition-all"
                                    value={search}
                                    onChange={e => setSearch(e.target.value)}
                                />
                            </div>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm text-left">
                                <thead className="bg-slate-50 text-slate-500 uppercase text-xs font-bold border-b border-slate-200">
                                    <tr>
                                        <th className="px-6 py-4">Invoice #</th>
                                        <th className="px-6 py-4">Date</th>
                                        <th className="px-6 py-4">Client</th>
                                        <th className="px-6 py-4 text-right">Amount</th>
                                        <th className="px-6 py-4 text-center">Status</th>
                                        <th className="px-6 py-4 text-center">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredInvoices.map(inv => (
                                        <tr key={inv.id} className="hover:bg-slate-50 transition-colors group">
                                            <td className="px-6 py-4 font-bold text-slate-800">{inv.invoiceNumber}</td>
                                            <td className="px-6 py-4 text-slate-600">
                                                <div className="font-medium">{formatDate(inv.date)}</div>
                                                <div className="text-[10px] text-slate-400 mt-0.5">Due: {formatDate(inv.dueDate)}</div>
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="font-bold text-slate-800">{inv.taxpayerName}</div>
                                                <div className="text-xs text-slate-500 font-mono mt-0.5">{inv.gstin}</div>
                                            </td>
                                            <td className="px-6 py-4 text-right font-extrabold text-slate-800">{formatCurrency(inv.totalAmount)}</td>
                                            <td className="px-6 py-4 text-center">
                                                <span className={`px-3 py-1 rounded-full text-xs font-bold ${inv.status === InvoiceStatus.PAID ? 'bg-green-100 text-green-700' :
                                                    inv.status === InvoiceStatus.SENT ? 'bg-blue-100 text-blue-700' :
                                                        inv.status === InvoiceStatus.PENDING ? 'bg-amber-100 text-amber-700' :
                                                            inv.status === InvoiceStatus.CANCELLED ? 'bg-red-100 text-red-700' :
                                                                'bg-slate-100 text-slate-600'
                                                    }`}>{inv.status}</span>
                                                {inv.paymentDate && <div className="text-[10px] text-green-600 mt-1 font-medium">{formatDate(inv.paymentDate)}</div>}
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                <div className="flex justify-center items-center gap-2 opacity-100">
                                                    <button type="button" onClick={(e) => { e.stopPropagation(); generatePDF(inv); }} className="p-2 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="Download PDF"><Printer size={18} /></button>

                                                    {inv.status !== InvoiceStatus.PAID && (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => { e.stopPropagation(); markPaid(inv.id!); }}
                                                            className="p-1.5 text-blue-600 bg-white border-2 border-blue-200 hover:border-blue-600 hover:bg-blue-50 rounded-md transition-all shadow-sm"
                                                            title="Mark as Paid"
                                                        >
                                                            <IndianRupee size={16} className="stroke-[2.5px]" />
                                                        </button>
                                                    )}

                                                    <button type="button" onClick={(e) => { e.stopPropagation(); deleteInvoice(inv.id!); }} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Delete"><Trash2 size={18} /></button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                    {filteredInvoices.length === 0 && <tr><td colSpan={6} className="text-center py-12 text-slate-400">No invoices found.</td></tr>}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {activeTab === 'queue' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6 animate-in slide-in-from-right-4 duration-300">
                        {billingQueue.length === 0 ? (
                            <div className="col-span-full py-20 text-center bg-slate-50 border border-slate-200 border-dashed rounded-xl">
                                <CheckCircle size={48} className="mx-auto text-slate-300 mb-4" />
                                <h3 className="text-xl font-bold text-slate-600">All Caught Up!</h3>
                                <p className="text-slate-500 mt-2">There are no completed unbilled notices in the system.</p>
                            </div>
                        ) : (
                            billingQueue.map(group => (
                                <div key={group.gstin} className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow flex flex-col">
                                    <div className="p-4 border-b border-slate-100 bg-slate-50 flex justify-between items-start">
                                        <div>
                                            <h4 className="font-bold text-slate-800 text-base line-clamp-1" title={group.taxpayerName}>{group.taxpayerName}</h4>
                                            <p className="text-xs font-mono text-slate-500 mt-0.5">{group.gstin}</p>
                                        </div>
                                        <span className="bg-violet-100 text-violet-700 px-2 py-1 rounded text-xs font-bold whitespace-nowrap">{group.notices.length} Items</span>
                                    </div>
                                    <div className="p-0 flex-1 overflow-y-auto max-h-60 custom-scrollbar">
                                        <table className="w-full text-xs text-left">
                                            <thead className="bg-slate-50 text-slate-400 border-b border-slate-100 uppercase invisible h-0">
                                                <tr><th>Notice</th><th>Status</th></tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {group.notices.map(n => (
                                                    <tr key={n.id} className="hover:bg-slate-50">
                                                        <td className="p-3">
                                                            <div className="font-bold text-slate-700">{n.arn || n.noticeNumber}</div>
                                                            <div className="text-slate-400 mt-0.5">{n.noticeType} | {formatDate(n.dateOfIssue)}</div>
                                                            <div className="flex gap-2 text-[10px] items-center mt-1.5 flex-wrap">
                                                                <span className="bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-medium border border-slate-200" title="Demand Amount">
                                                                    DMD: {formatCurrency(n.demandAmount || 0)}
                                                                </span>
                                                                <span className="bg-green-50 text-green-700 px-1.5 py-0.5 rounded font-medium border border-green-200" title="Amount Waived">
                                                                    WVD: {formatCurrency(n.amountWaived || 0)}
                                                                </span>
                                                            </div>
                                                        </td>
                                                        <td className="p-3 text-right flex items-center justify-end gap-2">
                                                            <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded border border-slate-200 font-medium whitespace-nowrap">{n.status}</span>
                                                            <button
                                                                type="button"
                                                                onClick={(e) => { e.stopPropagation(); toggleNonBillable(n.id!, true); }}
                                                                className="p-1 text-slate-400 hover:text-orange-600 hover:bg-orange-50 rounded transition-colors"
                                                                title="Mark as Non-Billable"
                                                            >
                                                                <Ban size={14} />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                    <div className="p-4 border-t border-slate-100 bg-slate-50/50 mt-auto">
                                        <button
                                            onClick={() => handleCreateConsolidated(group)}
                                            className="w-full py-2.5 bg-white border-2 border-slate-300 text-slate-700 font-bold rounded-lg hover:border-violet-500 hover:text-violet-700 hover:bg-violet-50 transition-colors flex justify-center items-center gap-2"
                                        >
                                            <ListPlus size={18} /> Draft Invoice
                                        </button>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                )}

                {activeTab === 'non_billable' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6 animate-in slide-in-from-right-4 duration-300">
                        {nonBillableQueue.length === 0 ? (
                            <div className="col-span-full py-20 text-center bg-slate-50 border border-slate-200 border-dashed rounded-xl">
                                <CheckCircle size={48} className="mx-auto text-slate-300 mb-4" />
                                <h3 className="text-xl font-bold text-slate-600">No Non-Billable Cases</h3>
                                <p className="text-slate-500 mt-2">You haven't marked any cases as non-billable.</p>
                            </div>
                        ) : (
                            nonBillableQueue.map(group => (
                                <div key={group.gstin} className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow flex flex-col">
                                    <div className="p-4 border-b border-slate-100 bg-slate-50 flex justify-between items-start">
                                        <div>
                                            <h4 className="font-bold text-slate-800 text-base line-clamp-1" title={group.taxpayerName}>{group.taxpayerName}</h4>
                                            <p className="text-xs font-mono text-slate-500 mt-0.5">{group.gstin}</p>
                                        </div>
                                        <span className="bg-slate-200 text-slate-700 px-2 py-1 rounded text-xs font-bold whitespace-nowrap">{group.notices.length} Items</span>
                                    </div>
                                    <div className="p-0 flex-1 overflow-y-auto max-h-60 custom-scrollbar">
                                        <table className="w-full text-xs text-left">
                                            <thead className="bg-slate-50 text-slate-400 border-b border-slate-100 uppercase invisible h-0">
                                                <tr><th>Notice</th><th>Status</th></tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {group.notices.map(n => (
                                                    <tr key={n.id} className="hover:bg-slate-50">
                                                        <td className="p-3">
                                                            <div className="font-bold text-slate-700">{n.arn || n.noticeNumber}</div>
                                                            <div className="text-slate-400 mt-0.5">{n.noticeType} | {formatDate(n.dateOfIssue)}</div>
                                                            <div className="flex gap-2 text-[10px] items-center mt-1.5 flex-wrap">
                                                                <span className="bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-medium border border-slate-200" title="Demand Amount">
                                                                    DMD: {formatCurrency(n.demandAmount || 0)}
                                                                </span>
                                                                <span className="bg-green-50 text-green-700 px-1.5 py-0.5 rounded font-medium border border-green-200" title="Amount Waived">
                                                                    WVD: {formatCurrency(n.amountWaived || 0)}
                                                                </span>
                                                            </div>
                                                        </td>
                                                        <td className="p-3 text-right flex items-center justify-end gap-2">
                                                            <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded border border-slate-200 font-medium whitespace-nowrap">{n.status}</span>
                                                            <button
                                                                type="button"
                                                                onClick={(e) => { e.stopPropagation(); toggleNonBillable(n.id!, false); }}
                                                                className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                                                                title="Mark as Billable (Restore)"
                                                            >
                                                                <Plus size={14} />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                )}
            </div>

            {/* Invoice Modal */}
            {
                showModal && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl p-6 animate-in zoom-in-95 max-h-[90vh] overflow-y-auto border border-slate-200">
                            <div className="flex justify-between items-center mb-6">
                                <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2"><FileText className="text-blue-600" /> New Invoice</h3>
                                <button onClick={closeModal}><X size={20} className="text-slate-400 hover:text-slate-600" /></button>
                            </div>

                            <form onSubmit={handleSave} className="space-y-6">
                                {/* Header Info */}
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Invoice No</label>
                                        <input required type="text" className="w-full p-2.5 border border-slate-300 rounded-lg text-sm bg-white font-semibold" value={headerData.invoiceNumber} onChange={e => setHeaderData({ ...headerData, invoiceNumber: e.target.value })} />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Date</label>
                                        <input required type="date" className="w-full p-2.5 border border-slate-300 rounded-lg text-sm bg-white" value={headerData.date} onChange={e => setHeaderData({ ...headerData, date: e.target.value })} />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Due Date</label>
                                        <input required type="date" className="w-full p-2.5 border border-slate-300 rounded-lg text-sm bg-white" value={headerData.dueDate} onChange={e => setHeaderData({ ...headerData, dueDate: e.target.value })} />
                                    </div>
                                </div>

                                {/* Client Select - Searchable */}
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Client (Taxpayer)</label>
                                    <input
                                        list="client-list"
                                        required
                                        className="w-full p-2.5 border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                                        value={clientSearch}
                                        onChange={(e) => handleClientSearchChange(e.target.value)}
                                        placeholder="Type to search Trade Name or GSTIN..."
                                    />
                                    <datalist id="client-list">
                                        {taxpayers.map(t => <option key={t.id} value={`${t.tradeName} (${t.gstin})`} />)}
                                    </datalist>
                                    {headerData.gstin && <p className="text-xs text-green-600 mt-1 font-medium flex items-center gap-1"><CheckCircle size={10} /> Linked: {headerData.gstin}</p>}
                                </div>

                                {/* Line Items & Unbilled Work Area */}
                                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                                    <div className="lg:col-span-2 bg-slate-50 p-4 rounded-xl border border-slate-200">
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Line Items</label>
                                        <div className="space-y-2">
                                            {formItems.map((item, idx) => {
                                                const workedHours = item.noticeId && clientTimeLogs ? (clientTimeLogs[item.noticeId] || 0) : 0;
                                                // Find Current linked notice for display
                                                const linkedNotice = availableNotices.find(n => n.id === item.noticeId);

                                                return (
                                                    <div key={item._uiId} className="flex gap-2 items-end flex-wrap p-3 bg-white rounded-lg border border-slate-200 shadow-sm animate-in slide-in-from-left-2 duration-200">
                                                        <div className="flex-1 min-w-[200px]">
                                                            <label className="text-[10px] font-bold text-slate-400 uppercase mb-1 block">Description</label>
                                                            <input placeholder="Service Description" className="w-full p-1.5 border-b border-slate-200 focus:border-blue-500 outline-none text-sm" value={item.description} onChange={e => handleItemChange(item._uiId, 'description', e.target.value)} required />
                                                        </div>

                                                        {/* Searchable Link Notice */}
                                                        <div className="w-48">
                                                            <label className="text-[10px] font-bold text-slate-400 uppercase mb-1 block">Link Notice</label>
                                                            <input
                                                                list={`notice-list-${item._uiId}`}
                                                                className="w-full p-1.5 border-b border-slate-200 focus:border-blue-500 outline-none text-sm bg-transparent"
                                                                value={linkedNotice ? (linkedNotice.arn || linkedNotice.noticeNumber) : ''}
                                                                onChange={e => handleItemNoticeChange(item._uiId, e.target.value)}
                                                                placeholder="Type Case ARN..."
                                                            />
                                                            <datalist id={`notice-list-${item._uiId}`}>
                                                                {availableNotices.map(n => <option key={n.id} value={n.arn || n.noticeNumber} />)}
                                                            </datalist>

                                                            {item.noticeId && (
                                                                <div className="text-[10px] text-blue-600 mt-0.5 flex items-center gap-1 font-medium">
                                                                    <Clock size={10} /> {workedHours} hrs worked
                                                                </div>
                                                            )}
                                                        </div>

                                                        <div className="w-28 relative">
                                                            <label className="text-[10px] font-bold text-slate-400 uppercase mb-1 block">Amount</label>
                                                            <input type="number" placeholder="0.00" className="w-full p-1.5 border-b border-slate-200 focus:border-blue-500 outline-none text-sm text-right font-mono font-bold" value={item.amount} onChange={e => handleItemChange(item._uiId, 'amount', parseFloat(e.target.value) || 0)} required />
                                                            {item.noticeId && workedHours > 0 && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => calculateFeeFromHours(item._uiId, workedHours)}
                                                                    className="absolute right-0 -top-5 p-1 text-blue-500 hover:text-blue-700 text-[10px] font-bold uppercase tracking-wider"
                                                                    title="Calculate Fee"
                                                                >
                                                                    Auto-Calc
                                                                </button>
                                                            )}
                                                        </div>

                                                        <button type="button" onClick={() => removeItem(item._uiId)} className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-full transition-colors self-center"><Trash2 size={16} /></button>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                        <button type="button" onClick={addItem} className="mt-4 text-sm text-blue-600 font-medium hover:underline flex items-center gap-1 justify-center w-full py-2 border border-dashed border-blue-200 rounded-lg hover:bg-blue-50 transition-colors"><Plus size={14} /> Add New Item</button>
                                    </div>

                                    {/* Unbilled Work Panel */}
                                    {headerData.gstin && (
                                        <div className="bg-blue-50/50 p-4 rounded-xl border border-blue-100 flex flex-col h-full">
                                            <h4 className="text-xs font-bold text-blue-800 uppercase mb-3 flex items-center gap-2">
                                                <ListPlus size={14} /> Unbilled Notices
                                            </h4>
                                            <div className="flex-1 overflow-y-auto space-y-2 max-h-60 custom-scrollbar pr-2">
                                                {unbilledNotices && unbilledNotices.length > 0 ? (
                                                    unbilledNotices.map(n => (
                                                        <div key={n.id} className="bg-white p-2 rounded border border-blue-100 shadow-sm flex justify-between items-center text-xs group hover:border-blue-300 transition-colors">
                                                            <div>
                                                                <div className="font-bold text-slate-700">{n.arn || n.noticeNumber}</div>
                                                                <div className="text-slate-500">{n.noticeType}</div>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={() => addUnbilledNotice(n)}
                                                                className="text-blue-600 hover:bg-blue-600 hover:text-white p-1.5 rounded font-bold text-[10px] border border-blue-200 transition-colors"
                                                            >
                                                                ADD
                                                            </button>
                                                        </div>
                                                    ))
                                                ) : (
                                                    <div className="text-center py-8 text-slate-400">
                                                        <CheckCircle size={24} className="mx-auto mb-2 opacity-50" />
                                                        <p className="text-xs">All active notices billed.</p>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Totals */}
                                <div className="flex justify-end pt-4 border-t border-slate-100">
                                    <div className="w-64 space-y-2">
                                        <div className="flex justify-between text-sm text-slate-600"><span>Sub Total:</span><span>{formatCurrency(itemsTotal)}</span></div>
                                        <div className="flex justify-between text-sm text-slate-600"><span>GST (18%):</span><span>{formatCurrency(taxAmount)}</span></div>
                                        <div className="flex justify-between font-bold text-lg border-t border-slate-200 pt-2 text-slate-800"><span>Total:</span><span>{formatCurrency(totalAmount)}</span></div>
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Notes</label>
                                    <textarea className="w-full p-2 border border-slate-300 rounded-lg h-20 resize-none text-sm focus:ring-2 focus:ring-blue-500 outline-none" value={headerData.notes} onChange={e => setHeaderData({ ...headerData, notes: e.target.value })}></textarea>
                                </div>

                                <div className="flex justify-end gap-3 border-t pt-4">
                                    <button type="button" onClick={closeModal} className="px-4 py-2 border rounded-lg text-slate-600 hover:bg-slate-50 font-medium">Cancel</button>
                                    <button type="submit" className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 shadow-sm flex items-center gap-2 font-bold"><Save size={18} /> Save Invoice</button>
                                </div>
                            </form>
                        </div>
                    </div>
                )
            }
        </React.Fragment >
    );
};

export default Billing;
