import React from 'react';
import { TaxHeadValues } from '../../../types';

interface TaxHeadEditorProps {
    values: {
        igst: TaxHeadValues;
        cgst: TaxHeadValues;
        sgst: TaxHeadValues;
        cess: TaxHeadValues;
    };
    onChange: (head: 'igst' | 'cgst' | 'sgst' | 'cess', field: keyof TaxHeadValues, val: number) => void;
}

const HEADS = ['igst', 'cgst', 'sgst', 'cess'] as const;
const FIELDS = ['tax', 'interest', 'penalty', 'lateFee', 'others'] as const;

export default function TaxHeadEditor({ values, onChange }: TaxHeadEditorProps) {
    return (
        <div className="overflow-x-auto border border-slate-200 rounded-lg bg-white">
            <table className="w-full text-sm text-left">
                <thead className="text-xs text-slate-500 bg-slate-50 uppercase border-b border-slate-200">
                    <tr>
                        <th className="px-4 py-3 font-semibold w-24">Head</th>
                        {FIELDS.map(f => (
                            <th key={f} className="px-2 py-3 font-semibold text-right">{f.replace(/([A-Z])/g, ' $1').trim()}</th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                    {HEADS.map(head => (
                        <tr key={head} className="hover:bg-slate-50">
                            <td className="px-4 py-3 uppercase font-bold text-slate-700">{head}</td>
                            {FIELDS.map(f => (
                                <td key={f} className="px-2 py-2">
                                    <input
                                        type="number"
                                        min="0"
                                        className="w-full text-right border border-slate-300 rounded p-1.5 focus:ring-1 focus:ring-blue-500 outline-none ml-auto block"
                                        value={values[head]?.[f] || ''}
                                        onChange={(e) => onChange(head, f, Number(e.target.value) || 0)}
                                    />
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
