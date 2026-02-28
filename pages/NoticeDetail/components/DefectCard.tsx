import React from 'react';
import { NoticeDefect, PaymentLog, TaxHeadValues } from '../../../types';
import { CheckCircle, Wallet, Edit, Trash2 } from 'lucide-react';
import { formatCurrency } from '../../../utils/formatting';

interface DefectCardProps {
    defect: NoticeDefect;
    payments: PaymentLog[];
    canEdit: boolean;
    onEdit?: (defect: NoticeDefect) => void;
    onDelete?: (id: number) => void;
    onPay?: (defect: NoticeDefect) => void;
    onWaive?: (defect: NoticeDefect) => void;
    onEditPayment?: (payment: PaymentLog) => void;
    onDeletePayment?: (paymentId: number) => void;
}

export default function DefectCard({ defect, payments, canEdit, onEdit, onDelete, onPay, onWaive, onEditPayment, onDeletePayment }: DefectCardProps) {
    const isWaived = defect.status === 'Waived';
    const calculateHeadTotal = (head: TaxHeadValues | undefined) =>
        (head?.tax || 0) + (head?.interest || 0) + (head?.penalty || 0) + (head?.lateFee || 0) + (head?.others || 0);

    const totalDemand =
        calculateHeadTotal(defect.igst) + calculateHeadTotal(defect.cgst) +
        calculateHeadTotal(defect.sgst) + calculateHeadTotal(defect.cess);

    const defectPayments = payments.filter(p => p.defectId === defect.id);
    const totalPaid = defectPayments.reduce((acc, p) => acc + p.amount, 0);
    const balance = totalDemand - totalPaid;

    return (
        <div className="border rounded-xl overflow-hidden shadow-sm transition-all hover:shadow-md border-slate-200 bg-white">
            <div className="px-5 py-4 border-b flex justify-between items-start bg-slate-50">
                <div>
                    <div className="font-bold text-slate-800 flex items-center gap-3 text-lg">
                        {defect.defectType}
                        {isWaived ? (
                            <span className="bg-green-200 text-green-800 text-xs px-2 py-1 rounded-full font-bold flex items-center gap-1"><CheckCircle size={12} /> WAIVED</span>
                        ) : balance <= 0 && totalDemand > 0 ? (
                            <span className="bg-green-100 text-green-700 text-xs px-2 py-1 rounded-full font-bold">FULLY PAID</span>
                        ) : totalPaid > 0 ? (
                            <span className="bg-orange-100 text-orange-700 text-xs px-2 py-1 rounded-full font-bold">PARTIALLY PAID</span>
                        ) : (
                            <span className="bg-red-100 text-red-700 text-xs px-2 py-1 rounded-full font-bold">UNPAID</span>
                        )}
                    </div>
                    <div className="text-sm text-slate-500 mt-1 font-medium">
                        Section: {defect.section} • {defect.description}
                    </div>
                </div>
                {canEdit && !isWaived && (
                    <div className="flex items-center gap-2">
                        <button onClick={() => onPay?.(defect)} className="flex items-center gap-1.5 bg-green-600 text-white px-3 py-1.5 rounded-lg text-sm font-medium hover:bg-green-700 transition">
                            <Wallet size={14} /> Pay
                        </button>
                        <button onClick={() => onWaive?.(defect)} className="flex items-center gap-1.5 bg-amber-500 text-white px-3 py-1.5 rounded-lg text-sm font-medium hover:bg-amber-600 transition">
                            <CheckCircle size={14} /> Waive
                        </button>
                        <div className="flex bg-white border border-slate-200 rounded-lg overflow-hidden ml-2 shadow-sm">
                            <button onClick={() => onEdit?.(defect)} className="p-2 text-slate-600 hover:bg-slate-100 transition-colors"><Edit size={16} /></button>
                            <button onClick={() => defect.id && onDelete?.(defect.id)} className="p-2 text-slate-600 hover:bg-red-50 hover:text-red-600 transition-colors border-l border-slate-200"><Trash2 size={16} /></button>
                        </div>
                    </div>
                )}
            </div>

            <div className="p-5">
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-sm text-left">
                        <thead className="text-xs text-slate-500 bg-slate-50 uppercase border-b border-slate-200">
                            <tr>
                                <th className="px-4 py-3 font-semibold">Head</th>
                                <th className="px-4 py-3 font-semibold text-right">Tax</th>
                                <th className="px-4 py-3 font-semibold text-right">Interest</th>
                                <th className="px-4 py-3 font-semibold text-right">Penalty</th>
                                <th className="px-4 py-3 font-semibold text-right bg-slate-100">Total</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-medium">
                            {['igst', 'cgst', 'sgst', 'cess'].map(head => {
                                const h = defect[head as keyof typeof defect] as TaxHeadValues;
                                if (!h) return null;
                                const rowTotal = (h.tax || 0) + (h.interest || 0) + (h.penalty || 0) + (h.lateFee || 0) + (h.others || 0);
                                if (rowTotal === 0) return null;
                                return (
                                    <tr key={head} className="hover:bg-slate-50">
                                        <td className="px-4 py-3 uppercase font-bold text-slate-700">{head}</td>
                                        <td className="px-4 py-3 text-right">{formatCurrency(h.tax || 0)}</td>
                                        <td className="px-4 py-3 text-right">{formatCurrency(h.interest || 0)}</td>
                                        <td className="px-4 py-3 text-right">{formatCurrency(h.penalty || 0)}</td>
                                        <td className="px-4 py-3 text-right font-bold bg-slate-50">{formatCurrency(rowTotal)}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                {defectPayments.length > 0 && (
                    <div className="mt-4 border-t border-slate-100 pt-4">
                        <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Payment History</h4>
                        <div className="space-y-2">
                            {defectPayments.map(p => (
                                <div key={p.id} className="flex justify-between items-center bg-slate-50 p-3 rounded-lg border border-slate-200 text-sm">
                                    <div className="flex flex-col gap-0.5">
                                        <span className="font-bold text-slate-700">{formatCurrency(p.amount)} <span className="text-xs font-medium text-slate-500 ml-1">({p.majorHead} - {p.minorHead})</span></span>
                                        <div className="flex gap-3 text-xs text-slate-500">
                                            <span>Date: {p.paymentDate}</span>
                                            {p.challanNumber && <span>Challan: {p.challanNumber}</span>}
                                            {p.bankName && <span>Bank: {p.bankName}</span>}
                                        </div>
                                    </div>
                                    {canEdit && (
                                        <div className="flex gap-1">
                                            <button
                                                onClick={() => onEditPayment?.(p)}
                                                className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                                                title="Edit Payment"
                                            >
                                                <Edit size={16} />
                                            </button>
                                            <button
                                                onClick={() => p.id && onDeletePayment?.(p.id)}
                                                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                                                title="Delete Payment"
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
