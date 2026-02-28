import React from 'react';
import { Hearing, HearingStatus } from '../../../types';
import { Gavel, Calendar, MapPin, Edit, Trash2 } from 'lucide-react';
import { formatDate } from '../../../utils/formatting';

interface HearingRowProps {
    hearing: Hearing;
    canEdit: boolean;
    onEdit: (hearing: Hearing) => void;
    onDelete: (id: number) => void;
}

export default function HearingRow({ hearing, canEdit, onEdit, onDelete }: HearingRowProps) {
    const statusColors = {
        [HearingStatus.SCHEDULED]: 'bg-blue-100 text-blue-700 border-blue-200',
        [HearingStatus.HEARD]: 'bg-green-100 text-green-700 border-green-200',
        [HearingStatus.ADJOURNED]: 'bg-orange-100 text-orange-700 border-orange-200',
        [HearingStatus.CANCELLED]: 'bg-red-100 text-red-700 border-red-200'
    };

    return (
        <div className="border border-slate-200 rounded-xl bg-white hover:shadow-md transition-all overflow-hidden group">
            <div className="p-5 flex justify-between items-start">
                <div className="flex-1">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-slate-100 rounded-lg text-slate-600">
                            <Gavel size={20} />
                        </div>
                        <div>
                            <div className="font-bold text-slate-800 text-lg">
                                {hearing.type} Hearing
                            </div>
                            <div className="flex items-center gap-4 text-sm text-slate-500 mt-1 font-medium">
                                <span className="flex items-center gap-1.5"><Calendar size={14} className="text-blue-500" /> {formatDate(hearing.date)} at {hearing.time}</span>
                                <span className="flex items-center gap-1.5"><MapPin size={14} className="text-red-400" /> {hearing.venue}</span>
                                {hearing.officerName && <span className="text-slate-400 px-2 border-l border-slate-300">Officer: {hearing.officerName}</span>}
                            </div>
                        </div>
                    </div>
                </div>
                <div className="flex flex-col items-end gap-3">
                    <span className={`text-xs px-3 py-1 rounded-full font-bold border shadow-sm ${statusColors[hearing.status] || 'bg-slate-100 text-slate-700'}`}>
                        {hearing.status}
                    </span>
                    {canEdit && (
                        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-50 rounded-lg border border-slate-200 overflow-hidden">
                            <button onClick={() => onEdit(hearing)} className="p-2 text-slate-600 hover:text-blue-600 hover:bg-white border-r border-slate-200" title="Edit">
                                <Edit size={16} />
                            </button>
                            <button onClick={() => onDelete(hearing.id!)} className="p-2 text-slate-600 hover:text-red-600 hover:bg-white" title="Delete">
                                <Trash2 size={16} />
                            </button>
                        </div>
                    )}
                </div>
            </div>
            {hearing.minutes && (
                <div className="px-5 py-4 bg-slate-50 border-t border-slate-100">
                    <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Minutes/Outcome</p>
                    <p className="text-sm text-slate-700 whitespace-pre-wrap">{hearing.minutes}</p>
                </div>
            )}
        </div>
    );
}
