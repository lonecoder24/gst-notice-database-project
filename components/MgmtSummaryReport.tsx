import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import XLSXStyle from 'xlsx-js-style';
import { Download, Settings, Plus, Trash2, X, GripVertical, Eye, ChevronDown, ChevronUp } from 'lucide-react';

interface MgmtCategory { label: string; statuses: string[]; }

const MgmtSummaryReport: React.FC = () => {
    const [showCategoryEditor, setShowCategoryEditor] = useState(false);
    const [editCategories, setEditCategories] = useState<MgmtCategory[]>([]);
    const [newStatusInput, setNewStatusInput] = useState<Record<number, string>>({});
    const [hiddenFYs, setHiddenFYs] = useState<Set<string>>(new Set());
    const [showFYToggle, setShowFYToggle] = useState(false);

    const notices = useLiveQuery(() => db.notices.toArray(), []) || [];
    const mgmtCatConfig = useLiveQuery(() => db.appConfig.get({ key: 'mgmt_summary_categories' }));
    const workflowConfig = useLiveQuery(() => db.appConfig.get({ key: 'workflow_stages' }));
    const periodsConfig = useLiveQuery(() => db.appConfig.get({ key: 'notice_periods' }));

    const categories: MgmtCategory[] = mgmtCatConfig?.value || [];
    const allStatusOptions: string[] = (workflowConfig?.value || []).map((s: any) => s.name);
    const configFYs: string[] = periodsConfig?.value || [];
    const visibleFYs = configFYs.filter(fy => !hiddenFYs.has(fy));

    const toggleFY = (fy: string) => setHiddenFYs(prev => { const n = new Set(prev); n.has(fy) ? n.delete(fy) : n.add(fy); return n; });
    const showAll = () => setHiddenFYs(new Set());
    const hideAll = () => setHiddenFYs(new Set(configFYs));

    // ── Per-status counts ──────────────────────────────────────────────────────
    // statusCounts[status][fy] = count, statusCounts[status]['__total__'] = total
    const statusCounts = useMemo(() => {
        const map: Record<string, Record<string, number>> = {};
        notices.forEach(n => {
            if (!map[n.status]) map[n.status] = { __total__: 0 };
            map[n.status].__total__ = (map[n.status].__total__ || 0) + 1;
            if (n.period) {
                map[n.status][n.period] = (map[n.status][n.period] || 0) + 1;
            }
        });
        return map;
    }, [notices]);

    // ── Category sub-totals ────────────────────────────────────────────────────
    const catSubtotals = useMemo(() => {
        return categories.map(cat => {
            const total = cat.statuses.reduce((s, st) => s + (statusCounts[st]?.__total__ || 0), 0);
            const byFY: Record<string, number> = {};
            configFYs.forEach(fy => {
                byFY[fy] = cat.statuses.reduce((s, st) => s + (statusCounts[st]?.[fy] || 0), 0);
            });
            return { total, byFY };
        });
    }, [categories, statusCounts, configFYs]);

    // ── Grand total ────────────────────────────────────────────────────────────
    const grandTotal = useMemo(() => {
        const total = catSubtotals.reduce((s, c) => s + c.total, 0);
        const byFY: Record<string, number> = {};
        configFYs.forEach(fy => {
            byFY[fy] = catSubtotals.reduce((s, c) => s + (c.byFY[fy] || 0), 0);
        });
        return { total, byFY };
    }, [catSubtotals, configFYs]);

    const todayStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const totalCols = 3 + visibleFYs.length; // S.No + Particulars + Total + FYs

    // ── Save categories ────────────────────────────────────────────────────────
    const saveCategories = async () => {
        const existing = await db.appConfig.get({ key: 'mgmt_summary_categories' });
        if (existing?.id) {
            await db.appConfig.update(existing.id, { value: editCategories });
        } else {
            await db.appConfig.add({ key: 'mgmt_summary_categories', value: editCategories });
        }
        setShowCategoryEditor(false);
    };

    const openEditor = () => {
        setEditCategories(categories.map(c => ({ ...c, statuses: [...c.statuses] })));
        setShowCategoryEditor(true);
    };

    // ── Excel Export (styled via xlsx-js-style) ───────────────────────────────
    const exportExcel = () => {
        // ── Helpers ──────────────────────────────────────────────────────────
        const numCols = 3 + visibleFYs.length; // S.No + Particulars + Total + FYs

        const border = {
            top: { style: 'thin', color: { rgb: 'AAAAAA' } },
            bottom: { style: 'thin', color: { rgb: 'AAAAAA' } },
            left: { style: 'thin', color: { rgb: 'AAAAAA' } },
            right: { style: 'thin', color: { rgb: 'AAAAAA' } },
        };

        const makeCell = (v: any, style: any = {}) => ({
            v,
            t: typeof v === 'number' ? 'n' : 's',
            s: { border, ...style },
        });

        // Base styles
        const titleStyle = { font: { bold: true, sz: 14, color: { rgb: '1E293B' } }, alignment: { horizontal: 'center' } };
        const subtitleStyle = { font: { sz: 10, color: { rgb: '475569' } }, alignment: { horizontal: 'center' } };

        const headerStyle = {
            fill: { fgColor: { rgb: '1E293B' } },     // dark slate
            font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 10 },
            alignment: { horizontal: 'center', wrapText: true },
        };

        const catStyle = {
            fill: { fgColor: { rgb: 'FFFF00' } },     // yellow
            font: { bold: true, sz: 10, color: { rgb: '1E293B' } },
            alignment: { horizontal: 'left' },
        };

        const dataStyle = {
            fill: { fgColor: { rgb: 'FFFFFF' } },
            font: { sz: 10, color: { rgb: '334155' } },
            alignment: { horizontal: 'left' },
        };

        const dataNumStyle = { ...dataStyle, alignment: { horizontal: 'center' } };
        const dashStyle = { ...dataNumStyle, font: { ...dataStyle.font, color: { rgb: 'CBD5E1' } } };

        const subTotalStyle = {
            fill: { fgColor: { rgb: '22D3EE' } },     // cyan-400
            font: { bold: true, sz: 10, color: { rgb: '0F172A' } },
            alignment: { horizontal: 'center' },
        };
        const subTotalLabelStyle = { ...subTotalStyle, alignment: { horizontal: 'left' } };

        const grandTotalStyle = {
            fill: { fgColor: { rgb: '0891B2' } },     // cyan-600 (darker)
            font: { bold: true, sz: 10, color: { rgb: 'FFFFFF' } },
            alignment: { horizontal: 'center' },
        };
        const grandTotalLabelStyle = { ...grandTotalStyle, alignment: { horizontal: 'left' } };

        // ── Build rows ────────────────────────────────────────────────────────
        type StyledRow = any[];
        const rows: StyledRow[] = [];
        const merges: any[] = []; // collect all merge ranges

        // Title row — must use Array.from (not .fill) to avoid shared object ref
        const emptyCell = () => ({ v: '', t: 's', s: { border } });
        rows.push([
            makeCell('GST NOTICES', titleStyle),
            ...Array.from({ length: numCols - 1 }, emptyCell),
        ]);
        rows.push([
            makeCell(`Status as on ${todayStr}`, subtitleStyle),
            ...Array.from({ length: numCols - 1 }, emptyCell),
        ]);
        rows.push(Array.from({ length: numCols }, emptyCell)); // blank spacer

        // Merge title rows across all columns
        merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: numCols - 1 } }); // GST NOTICES
        merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: numCols - 1 } }); // subtitle

        // Column header row
        rows.push([
            makeCell('S.No', headerStyle),
            makeCell('Particulars', headerStyle),
            makeCell('Total', headerStyle),
            ...visibleFYs.map(fy => makeCell(fy.replace('FY ', ''), headerStyle)),
        ]);

        let sno = 1;
        let rowIdx = 4; // rows 0-3 are title, subtitle, spacer, header

        const yellowFill = { fill: { fgColor: { rgb: 'FFFF00' } }, border };
        const cyanFill = { fill: { fgColor: { rgb: '22D3EE' } }, border };
        const darkCyan = { fill: { fgColor: { rgb: '0891B2' } }, border };

        categories.forEach((cat, ci) => {
            // Yellow category header — merge across all columns
            rows.push([
                makeCell(cat.label, catStyle),
                ...Array.from({ length: numCols - 1 }, () => ({ v: '', t: 's', s: yellowFill })),
            ]);
            merges.push({ s: { r: rowIdx, c: 0 }, e: { r: rowIdx, c: numCols - 1 } });
            rowIdx++;

            // Status rows
            cat.statuses.forEach(status => {
                const counts = statusCounts[status] || {};
                const total = counts.__total__ || 0;
                rows.push([
                    makeCell(sno++, dataNumStyle),
                    makeCell(status, dataStyle),
                    total > 0 ? makeCell(total, dataNumStyle) : makeCell('-', dashStyle),
                    ...visibleFYs.map(fy => {
                        const v = counts[fy] || 0;
                        return v > 0 ? makeCell(v, dataNumStyle) : makeCell('-', dashStyle);
                    }),
                ]);
                rowIdx++;
            });

            if (cat.statuses.length === 0) {
                rows.push([
                    makeCell('', dataStyle),
                    makeCell('(No statuses configured)', { ...dataStyle, font: { ...dataStyle.font, italic: true } }),
                    ...Array.from({ length: numCols - 2 }, () => ({ v: '', t: 's', s: { fill: { fgColor: { rgb: 'FFFFFF' } }, border } })),
                ]);
                rowIdx++;
            }

            // Cyan sub-total row — merge columns 0 and 1 for label
            const sub = catSubtotals[ci];
            rows.push([
                makeCell(`Total — ${cat.label}`, subTotalLabelStyle),
                { v: '', t: 's', s: cyanFill },
                sub.total > 0 ? makeCell(sub.total, subTotalStyle) : makeCell('-', subTotalStyle),
                ...visibleFYs.map(fy => {
                    const v = sub.byFY[fy] || 0;
                    return v > 0 ? makeCell(v, subTotalStyle) : makeCell('-', subTotalStyle);
                }),
            ]);
            merges.push({ s: { r: rowIdx, c: 0 }, e: { r: rowIdx, c: 1 } }); // merge label cols
            rowIdx++;
        });

        // Grand total row — merge columns 0 and 1
        rows.push([
            makeCell('Grand Total of Cases', grandTotalLabelStyle),
            { v: '', t: 's', s: darkCyan },
            grandTotal.total > 0 ? makeCell(grandTotal.total, grandTotalStyle) : makeCell('-', grandTotalStyle),
            ...visibleFYs.map(fy => {
                const v = grandTotal.byFY[fy] || 0;
                return v > 0 ? makeCell(v, grandTotalStyle) : makeCell('-', grandTotalStyle);
            }),
        ]);
        merges.push({ s: { r: rowIdx, c: 0 }, e: { r: rowIdx, c: 1 } });

        // ── Sheet + workbook ──────────────────────────────────────────────────
        const ws = XLSXStyle.utils.aoa_to_sheet(rows);

        ws['!cols'] = [
            { wch: 6 },   // S.No
            { wch: 52 },  // Particulars
            { wch: 10 },  // Total
            ...visibleFYs.map(() => ({ wch: 12 })),
        ];

        ws['!merges'] = merges;

        ws['!rows'] = [
            { hpt: 24 }, // title
            { hpt: 16 }, // subtitle
            { hpt: 8 }, // spacer
            { hpt: 30 }, // header
        ];

        const wb = XLSXStyle.utils.book_new();
        XLSXStyle.utils.book_append_sheet(wb, ws, 'GST Notices Summary');
        XLSXStyle.writeFile(wb, `GST_Notices_Summary_${new Date().toISOString().split('T')[0]}.xlsx`);
    };

    // ── Render ─────────────────────────────────────────────────────────────────
    return (
        <div className="space-y-4" onClick={() => showFYToggle && setShowFYToggle(false)}>

            {/* Toolbar */}
            <div className="flex items-center justify-between flex-wrap gap-3">
                <div>
                    <h3 className="font-bold text-slate-800 text-lg">GST Notices — Management Summary</h3>
                    <p className="text-sm text-slate-500">Status as on {todayStr}</p>
                </div>
                <div className="flex gap-2 flex-wrap" onClick={e => e.stopPropagation()}>

                    {/* FY toggle dropdown */}
                    <div className="relative">
                        <button
                            onClick={() => setShowFYToggle(v => !v)}
                            className="flex items-center gap-2 border border-slate-300 px-4 py-2 rounded-lg text-sm text-slate-600 hover:bg-slate-50 transition-colors"
                        >
                            <Eye size={14} /> FY Columns
                            {hiddenFYs.size > 0 && (
                                <span className="bg-amber-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                                    {hiddenFYs.size} hidden
                                </span>
                            )}
                            {showFYToggle ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                        </button>
                        {showFYToggle && (
                            <div className="absolute right-0 top-full mt-1 z-30 bg-white border border-slate-200 rounded-xl shadow-xl p-3 min-w-[220px]">
                                <div className="flex justify-between mb-2">
                                    <span className="text-xs font-bold text-slate-600 uppercase">Financial Years</span>
                                    <div className="flex gap-2 text-xs text-blue-600">
                                        <button onClick={showAll} className="hover:underline">Show All</button>
                                        <span className="text-slate-300">|</span>
                                        <button onClick={hideAll} className="hover:underline">Hide All</button>
                                    </div>
                                </div>
                                {configFYs.length === 0 ? (
                                    <p className="text-xs text-slate-400 italic">No periods configured. Add in AdminSettings → Notice Periods.</p>
                                ) : (
                                    <div className="space-y-1">
                                        {configFYs.map(fy => (
                                            <label key={fy} className="flex items-center gap-2.5 px-1 py-1 rounded cursor-pointer hover:bg-slate-50">
                                                <input type="checkbox" className="accent-blue-600" checked={!hiddenFYs.has(fy)} onChange={() => toggleFY(fy)} />
                                                <span className={`text-sm ${hiddenFYs.has(fy) ? 'text-slate-400 line-through' : 'text-slate-700'}`}>{fy}</span>
                                            </label>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    <button onClick={openEditor} className="flex items-center gap-2 border border-slate-300 px-4 py-2 rounded-lg text-sm text-slate-600 hover:bg-slate-50 transition-colors">
                        <Settings size={14} /> Configure Categories
                    </button>
                    <button onClick={exportExcel} className="flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-sm font-bold transition-colors shadow-sm">
                        <Download size={14} /> Export Excel
                    </button>
                </div>
            </div>

            {/* Pivot Table */}
            <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                    <thead>
                        <tr className="bg-slate-800 text-white">
                            <th className="px-4 py-3 text-center font-bold w-14 border border-slate-700/50">S.No</th>
                            <th className="px-4 py-3 text-left font-bold border border-slate-700/50 min-w-[300px]">Particulars</th>
                            <th className="px-4 py-3 text-center font-bold border border-slate-700/50 w-20">Total</th>
                            {visibleFYs.map(fy => (
                                <th key={fy} className="px-3 py-3 text-center font-bold border border-slate-700/50 whitespace-nowrap text-xs">
                                    {fy.replace('FY ', '')}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {categories.length === 0 ? (
                            <tr>
                                <td colSpan={totalCols} className="text-center py-16 text-slate-400 italic">
                                    No categories configured. Click "Configure Categories" to add groups.
                                </td>
                            </tr>
                        ) : (() => {
                            const rows: React.ReactNode[] = [];
                            let sno = 1;

                            categories.forEach((cat, ci) => {
                                const sub = catSubtotals[ci];

                                {/* Yellow category group header */ }
                                rows.push(
                                    <tr key={`cat-${ci}`} className="bg-yellow-300">
                                        <td colSpan={totalCols} className="px-4 py-2 font-bold text-slate-800 text-xs uppercase tracking-wide border border-yellow-400/50">
                                            {cat.label}
                                        </td>
                                    </tr>
                                );

                                if (cat.statuses.length === 0) {
                                    rows.push(
                                        <tr key={`cat-empty-${ci}`}>
                                            <td colSpan={totalCols} className="px-6 py-2 text-xs text-slate-400 italic border border-slate-100">
                                                No statuses added yet — click "Configure Categories" to add.
                                            </td>
                                        </tr>
                                    );
                                } else {
                                    {/* One data row per status */ }
                                    cat.statuses.forEach((status, si) => {
                                        const counts = statusCounts[status] || {};
                                        const hasData = (counts.__total__ || 0) > 0;
                                        rows.push(
                                            <tr key={`status-${ci}-${si}`} className={`transition-colors border-b border-slate-100 ${hasData ? 'hover:bg-blue-50/30' : 'hover:bg-slate-50/50'}`}>
                                                <td className="px-4 py-2.5 text-center text-slate-500 border border-slate-100 text-xs">{sno++}</td>
                                                <td className="px-4 py-2.5 text-slate-700 border border-slate-100">{status}</td>
                                                <td className="px-4 py-2.5 text-center font-semibold border border-slate-100">
                                                    {hasData
                                                        ? <span className="text-slate-800">{counts.__total__}</span>
                                                        : <span className="text-slate-300">-</span>}
                                                </td>
                                                {visibleFYs.map(fy => {
                                                    const v = counts[fy] || 0;
                                                    return (
                                                        <td key={fy} className="px-3 py-2.5 text-center border border-slate-100 text-xs">
                                                            {v > 0
                                                                ? <span className="font-medium text-slate-700">{v}</span>
                                                                : <span className="text-slate-300">-</span>}
                                                        </td>
                                                    );
                                                })}
                                            </tr>
                                        );
                                    });
                                }

                                {/* Cyan sub-total row per category */ }
                                rows.push(
                                    <tr key={`sub-${ci}`} className="bg-cyan-400 font-bold text-slate-800 text-xs">
                                        <td className="px-4 py-2.5 text-center border border-cyan-500/40" colSpan={2}>
                                            Total — {cat.label}
                                        </td>
                                        <td className="px-4 py-2.5 text-center border border-cyan-500/40">
                                            {sub.total > 0 ? sub.total : '-'}
                                        </td>
                                        {visibleFYs.map(fy => (
                                            <td key={fy} className="px-3 py-2.5 text-center border border-cyan-500/40">
                                                {sub.byFY[fy] > 0 ? sub.byFY[fy] : <span className="opacity-40">-</span>}
                                            </td>
                                        ))}
                                    </tr>
                                );
                            });

                            return rows;
                        })()}

                        {/* Grand Total */}
                        <tr className="bg-cyan-500 font-bold text-slate-900 text-sm">
                            <td className="px-4 py-3 text-center border border-cyan-600/40" colSpan={2}>
                                Grand Total of Cases
                            </td>
                            <td className="px-4 py-3 text-center border border-cyan-600/40">
                                {grandTotal.total > 0 ? grandTotal.total : '-'}
                            </td>
                            {visibleFYs.map(fy => (
                                <td key={fy} className="px-3 py-3 text-center border border-cyan-600/40 text-xs">
                                    {grandTotal.byFY[fy] > 0 ? grandTotal.byFY[fy] : <span className="opacity-50">-</span>}
                                </td>
                            ))}
                        </tr>
                    </tbody>
                </table>
            </div>

            {configFYs.length === 0 && (
                <p className="text-center text-xs text-slate-400 italic">
                    FY columns come from <strong>AdminSettings → Configuration → Notice Periods</strong>.
                </p>
            )}

            {/* Category Editor Modal */}
            {showCategoryEditor && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl p-6 max-h-[85vh] flex flex-col">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="font-bold text-lg text-slate-800">Configure Categories</h3>
                            <button onClick={() => setShowCategoryEditor(false)} className="text-slate-400 hover:text-slate-700"><X size={20} /></button>
                        </div>
                        <p className="text-sm text-slate-500 mb-4">Each status you add will appear as its own row in the report under the category header.</p>

                        <div className="overflow-y-auto flex-1 space-y-4">
                            {editCategories.map((cat, ci) => (
                                <div key={ci} className="border border-slate-200 rounded-xl p-4 space-y-3">
                                    <div className="flex items-center gap-2">
                                        <GripVertical size={16} className="text-slate-300" />
                                        <input
                                            className="flex-1 font-bold text-slate-800 border-0 border-b border-slate-200 focus:border-blue-500 outline-none py-1 bg-transparent text-sm"
                                            value={cat.label}
                                            onChange={e => setEditCategories(prev => prev.map((c, i) => i === ci ? { ...c, label: e.target.value } : c))}
                                            placeholder="Category label..."
                                        />
                                        <button onClick={() => setEditCategories(prev => prev.filter((_, i) => i !== ci))} className="text-slate-400 hover:text-red-500"><Trash2 size={15} /></button>
                                    </div>
                                    <div>
                                        <div className="text-xs font-semibold text-slate-500 uppercase mb-2">
                                            Status rows in this category:
                                        </div>
                                        {cat.statuses.length === 0 ? (
                                            <p className="text-xs text-slate-400 italic mb-2">No statuses yet — add one below.</p>
                                        ) : (
                                            <div className="border border-slate-100 rounded-lg overflow-hidden mb-2">
                                                {cat.statuses.map((s, si) => (
                                                    <div key={si} className="flex items-center justify-between px-3 py-2 border-b border-slate-100 last:border-b-0 hover:bg-slate-50">
                                                        <div className="flex items-center gap-2">
                                                            <span className="text-xs text-slate-400 font-mono w-5 text-center">{si + 1}</span>
                                                            <span className="text-sm text-slate-700">{s}</span>
                                                        </div>
                                                        <button
                                                            onClick={() => setEditCategories(prev => prev.map((c, i) => i === ci ? { ...c, statuses: c.statuses.filter((_, j) => j !== si) } : c))}
                                                            className="text-slate-400 hover:text-red-500 ml-2"
                                                        ><X size={13} /></button>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                        <div className="flex gap-2">
                                            <select
                                                className="flex-1 border border-slate-200 rounded-lg p-1.5 text-sm outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                                                value={newStatusInput[ci] || ''}
                                                onChange={e => setNewStatusInput(prev => ({ ...prev, [ci]: e.target.value }))}
                                            >
                                                <option value="">+ Add status as a row...</option>
                                                {allStatusOptions.filter(s => !cat.statuses.includes(s)).map(s => (
                                                    <option key={s} value={s}>{s}</option>
                                                ))}
                                            </select>
                                            <button
                                                onClick={() => {
                                                    const val = newStatusInput[ci];
                                                    if (!val) return;
                                                    setEditCategories(prev => prev.map((c, i) => i === ci ? { ...c, statuses: [...c.statuses, val] } : c));
                                                    setNewStatusInput(prev => ({ ...prev, [ci]: '' }));
                                                }}
                                                className="px-3 py-1.5 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 disabled:opacity-40"
                                                disabled={!newStatusInput[ci]}
                                            >Add</button>
                                        </div>
                                    </div>
                                </div>
                            ))}

                            <button
                                onClick={() => setEditCategories(prev => [...prev, { label: 'New Category', statuses: [] }])}
                                className="w-full border-2 border-dashed border-slate-300 text-slate-500 hover:border-blue-400 hover:text-blue-600 py-3 rounded-xl text-sm font-medium flex items-center justify-center gap-2 transition-colors"
                            >
                                <Plus size={16} /> Add Category Group
                            </button>
                        </div>

                        <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 mt-4">
                            <button onClick={() => setShowCategoryEditor(false)} className="px-4 py-2 border border-slate-300 text-slate-600 rounded-lg text-sm hover:bg-slate-50">Cancel</button>
                            <button onClick={saveCategories} className="px-5 py-2 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700">Save Changes</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default MgmtSummaryReport;
