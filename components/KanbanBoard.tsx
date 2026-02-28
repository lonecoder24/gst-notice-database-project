import React, { useMemo, useState } from 'react';
import {
    DndContext,
    DragEndEvent,
    DragOverEvent,
    DragOverlay,
    DragStartEvent,
    PointerSensor,
    useSensor,
    useSensors,
    closestCenter,
} from '@dnd-kit/core';
import {
    SortableContext,
    useSortable,
    verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { db } from '../db';
import { Notice } from '../types';
import { formatDate } from '../utils/formatting';
import { Link } from 'react-router-dom';
import { AlertCircle, Clock, GripVertical } from 'lucide-react';

// ── Palette ────────────────────────────────────────────────────────────────
const RISK_COLORS: Record<string, string> = {
    Critical: 'border-l-red-500',
    High: 'border-l-orange-500',
    Medium: 'border-l-amber-400',
    Low: 'border-l-emerald-400',
};

// ── Draggable Notice Card ──────────────────────────────────────────────────
interface CardProps {
    notice: Notice;
    overlay?: boolean;
}

const NoticeCard: React.FC<CardProps> = ({ notice, overlay = false }) => {
    const { setNodeRef, attributes, listeners, transform, transition, isDragging } =
        useSortable({ id: notice.id! });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.4 : 1,
    };

    const isOverdue = notice.dueDate && new Date(notice.dueDate) < new Date();

    return (
        <div
            ref={setNodeRef}
            style={style}
            className={`bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 shadow-sm group cursor-grab active:cursor-grabbing border-l-4 ${RISK_COLORS[notice.riskLevel || 'Low'] ?? 'border-l-slate-300'} ${overlay ? 'shadow-2xl scale-105 rotate-1' : ''}`}
        >
            <div className="flex items-start gap-2">
                <div {...attributes} {...listeners} className="mt-0.5 text-slate-300 dark:text-slate-600 hover:text-slate-500 dark:hover:text-slate-400 cursor-grab flex-shrink-0">
                    <GripVertical size={14} />
                </div>
                <div className="flex-1 min-w-0">
                    <Link
                        to={`/notices/${notice.id}`}
                        className="text-xs font-bold text-slate-800 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 truncate block transition-colors"
                        onClick={e => e.stopPropagation()}
                    >
                        {notice.noticeNumber}
                    </Link>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{notice.gstin}</p>
                    {notice.arn && (
                        <p className="text-xs font-mono text-slate-400 truncate">{notice.arn}</p>
                    )}
                    <div className="flex items-center gap-2 mt-2">
                        {isOverdue && (
                            <span className="flex items-center gap-1 text-[10px] text-red-600 font-semibold">
                                <AlertCircle size={10} /> Overdue
                            </span>
                        )}
                        {notice.dueDate && !isOverdue && (
                            <span className="flex items-center gap-1 text-[10px] text-slate-400">
                                <Clock size={10} /> {formatDate(notice.dueDate)}
                            </span>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

// ── Kanban Column ──────────────────────────────────────────────────────────
interface ColumnProps {
    id: string;
    label: string;
    notices: Notice[];
    color: string;
}

const KanbanColumn: React.FC<ColumnProps> = ({ id, label, notices, color }) => {
    return (
        <div className="flex-shrink-0 w-64 flex flex-col">
            {/* Column header */}
            <div className={`flex items-center justify-between mb-3 pb-2 border-b-2 ${color}`}>
                <span className="text-sm font-bold text-slate-700 dark:text-slate-200">{label}</span>
                <span className="text-xs bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 px-2 py-0.5 rounded-full font-medium">
                    {notices.length}
                </span>
            </div>

            {/* Drop zone */}
            <SortableContext items={notices.map(n => n.id!)} strategy={verticalListSortingStrategy}>
                <div
                    data-column-id={id}
                    className="flex-1 space-y-2 min-h-[120px] rounded-xl transition-colors"
                >
                    {notices.map(n => (
                        <NoticeCard key={n.id} notice={n} />
                    ))}
                    {notices.length === 0 && (
                        <div className="border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-xl h-20 flex items-center justify-center text-xs text-slate-400">
                            Drop here
                        </div>
                    )}
                </div>
            </SortableContext>
        </div>
    );
};

// ── Main KanbanBoard ───────────────────────────────────────────────────────
const COLUMN_COLORS: Record<string, string> = {
    'Received': 'border-slate-400',
    'Assigned': 'border-blue-400',
    'Drafting': 'border-purple-400',
    'Reply Filed': 'border-indigo-400',
    'Hearing Scheduled': 'border-amber-400',
    'Appeal': 'border-orange-500',
};

interface KanbanBoardProps {
    notices: Notice[];
    stages?: string[];
}

const KanbanBoard: React.FC<KanbanBoardProps> = ({ notices, stages }) => {
    const [activeNotice, setActiveNotice] = useState<Notice | null>(null);

    const columns = stages && stages.length > 0
        ? stages
        : ['Received', 'Assigned', 'Drafting', 'Reply Filed', 'Hearing Scheduled', 'Appeal'];

    const byStatus = useMemo(() => {
        const map: Record<string, Notice[]> = {};
        columns.forEach(c => { map[c] = []; });
        notices.forEach(n => {
            if (map[n.status] !== undefined) {
                map[n.status].push(n);
            }
        });
        return map;
    }, [notices, columns]);

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
    );

    const findColumn = (id: number | string): string | null => {
        for (const [col, items] of Object.entries(byStatus)) {
            if (items.some(n => n.id === id)) return col;
        }
        return null;
    };

    const handleDragStart = (e: DragStartEvent) => {
        const notice = notices.find(n => n.id === e.active.id);
        setActiveNotice(notice ?? null);
    };

    const handleDragOver = (_e: DragOverEvent) => {
        // Visual feedback handled via opacity in NoticeCard
    };

    const handleDragEnd = async (e: DragEndEvent) => {
        setActiveNotice(null);
        const { active, over } = e;
        if (!over) return;

        const fromCol = findColumn(active.id as number);
        // over.id can be a column id (string) or a notice id (number)
        const toCol = typeof over.id === 'string'
            ? over.id
            : findColumn(over.id as number);

        if (!fromCol || !toCol || fromCol === toCol) return;

        // Update the status in Dexie — LAN sync hooks fire automatically
        await db.notices.update(active.id as number, {
            status: toCol as any,
            updatedAt: new Date().toISOString(),
        });
    };

    return (
        <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
        >
            <div className="flex gap-4 overflow-x-auto pb-4 pt-2 px-1">
                {columns.map(col => (
                    <KanbanColumn
                        key={col}
                        id={col}
                        label={col}
                        notices={byStatus[col] ?? []}
                        color={COLUMN_COLORS[col] ?? 'border-slate-300'}
                    />
                ))}
            </div>

            <DragOverlay>
                {activeNotice && <NoticeCard notice={activeNotice} overlay />}
            </DragOverlay>
        </DndContext>
    );
};

export default KanbanBoard;
