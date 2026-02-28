import React, { useState, useRef, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db';
import { ALL_PERMISSIONS, DEFAULT_ROLE_PERMISSIONS, WorkflowStage } from '../../types';
import { ShieldCheck, LayoutList, Calendar, Activity, AlertOctagon, Gavel, X, Edit2, ChevronUp, ChevronDown, Plus, Download, Upload, Split, Settings2, Check, CheckCircle, ChevronRight } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import ExcelJS from 'exceljs';

const ConfigView: React.FC = () => {
    const configItems = useLiveQuery(() => db.appConfig.toArray());
    const { user: currentUser } = useAuth();
    const configInputRef = useRef<HTMLInputElement>(null);

    const [newConfigInput, setNewConfigInput] = useState<Record<string, string>>({});
    const [workflowStages, setWorkflowStages] = useState<WorkflowStage[]>([]);
    const [editingStage, setEditingStage] = useState<WorkflowStage | null>(null);

    const [newTrackName, setNewTrackName] = useState('');
    const [newNoticeInputs, setNewNoticeInputs] = useState<Record<string, string>>({});
    const [editingTrackIndex, setEditingTrackIndex] = useState<number | null>(null);
    const [editingTrackName, setEditingTrackName] = useState('');
    const [editingNoticeIndex, setEditingNoticeIndex] = useState<{ trackIndex: number, noticeIndex: number } | null>(null);
    const [editingNoticeName, setEditingNoticeName] = useState('');

    const [selectedRoleForPerms, setSelectedRoleForPerms] = useState<string | null>(null);
    const [tempPermissions, setTempPermissions] = useState<string[]>([]);

    useEffect(() => {
        db.appConfig.get({ key: 'workflow_stages' }).then(config => { if (config && config.value) setWorkflowStages(config.value); });
    }, []);

    const getConfig = (key: string) => configItems?.find(c => c.key === key)?.value || [];

    const PERMISSION_LABELS: Record<string, string> = {
        'view_notices': 'View Notices & Dashboard',
        'create_notices': 'Create New Notices',
        'edit_notices': 'Edit Existing Notices',
        'delete_notices': 'Delete Notices & Records',
        'manage_users': 'Manage Users & Roles',
        'export_data': 'Export Reports & Data',
        'manage_lan': 'Manage LAN Sync',
        'view_reports': 'View Management Reports'
    };

    const configSections = [
        { key: 'user_roles', label: 'User Roles', icon: ShieldCheck, placeholder: 'e.g. Manager, Partner', description: 'Define roles and configure access permissions.' },
        { key: 'workflow_stages', label: 'Workflow Builder', icon: LayoutList, placeholder: '', description: 'Define the lifecycle stages and allowed transitions.' },
        { key: 'notice_periods', label: 'Financial Periods', icon: Calendar, placeholder: 'e.g. FY 2023-24', description: 'Fiscal years for tagging.' },
        { key: 'taxpayer_statuses', label: 'Client Statuses', icon: Activity, placeholder: 'e.g. Active, Dormant', description: 'Categorization for taxpayer clients.' },
        { key: 'contest_excluded_statuses', label: 'Contest Logic', icon: Gavel, placeholder: '', description: 'Select statuses that suppress the Contest Tracker on Orders.' },
        { key: 'defect_types', label: 'Defect Types', icon: AlertOctagon, placeholder: 'e.g. ITC Mismatch', description: 'Common issues identified.' }
    ];

    const caseTracksConfig = configItems?.find(c => c.key === 'case_tracks');
    const caseTracks: { name: string, noticeTypes: string[] }[] = caseTracksConfig?.value || [];

    const handleAddConfigItem = async (key: string) => {
        const val = newConfigInput[key]?.trim();
        if (!val) return;
        const currentConfig = configItems?.find(c => c.key === key);
        const currentValues = currentConfig?.value || [];
        if (currentValues.includes(val)) return alert('Value already exists');
        const newValues = [...currentValues, val];
        if (currentConfig) await db.appConfig.update(currentConfig.id!, { value: newValues });
        else await db.appConfig.add({ key, value: newValues });
        setNewConfigInput({ ...newConfigInput, [key]: '' });
    };

    const handleRemoveConfigItem = async (key: string, valueToRemove: string) => {
        if (!confirm(`Remove '${valueToRemove}'?`)) return;
        const currentConfig = configItems?.find(c => c.key === key);
        if (!currentConfig) return;
        const newValues = currentConfig.value.filter((v: string) => v !== valueToRemove);
        await db.appConfig.update(currentConfig.id!, { value: newValues });
    };

    const handleSaveWorkflowStage = async () => {
        if (!editingStage || !editingStage.name) return;
        let newStages = [...workflowStages];
        const existingIndex = newStages.findIndex(s => s.id === editingStage.id);
        if (existingIndex >= 0) newStages[existingIndex] = editingStage;
        else newStages.push(editingStage);
        await saveWorkflowConfig(newStages);
        setEditingStage(null);
    };

    const handleDeleteStage = async (id: string) => {
        if (!confirm("Delete this stage? Existing notices in this stage will preserve their status text but lose workflow rules.")) return;
        const newStages = workflowStages.filter(s => s.id !== id);
        await saveWorkflowConfig(newStages);
    };

    const saveWorkflowConfig = async (stages: WorkflowStage[]) => {
        setWorkflowStages(stages);
        const config = await db.appConfig.get({ key: 'workflow_stages' });
        if (config) await db.appConfig.update(config.id!, { value: stages });
        else await db.appConfig.add({ key: 'workflow_stages', value: stages });

        const statusNames = stages.map(s => s.name);
        const statusConfig = await db.appConfig.get({ key: 'notice_statuses' });
        if (statusConfig) await db.appConfig.update(statusConfig.id!, { value: statusNames });
        else await db.appConfig.add({ key: 'notice_statuses', value: statusNames });

        await db.auditLogs.add({ entityType: 'System', entityId: 'WORKFLOW', action: 'Update', timestamp: new Date().toISOString(), user: currentUser?.username || 'System', details: 'Updated Workflow Configuration' });
    };

    const handleToggleContestStatus = async (status: string) => {
        const key = 'contest_excluded_statuses';
        const currentConfig = configItems?.find(c => c.key === key);
        const currentValues = currentConfig?.value || [];
        let newValues = currentValues.includes(status) ? currentValues.filter((s: string) => s !== status) : [...currentValues, status];
        if (currentConfig) await db.appConfig.update(currentConfig.id!, { value: newValues });
        else await db.appConfig.add({ key, value: newValues });
    };

    const handleAddCaseTrack = async () => {
        if (!newTrackName.trim()) return;
        if (caseTracks.some(t => t.name === newTrackName.trim())) return alert('Track already exists');
        const newTracks = [...caseTracks, { name: newTrackName.trim(), noticeTypes: [] }];
        if (caseTracksConfig) await db.appConfig.update(caseTracksConfig.id!, { value: newTracks });
        else await db.appConfig.add({ key: 'case_tracks', value: newTracks });
        setNewTrackName('');

        await db.auditLogs.add({
            entityType: 'System', entityId: 'CONFIG', action: 'Update', timestamp: new Date().toISOString(),
            user: currentUser?.username || 'System', details: `Added Case Track: ${newTrackName}`
        });
    };

    const handleRemoveCaseTrack = async (trackName: string) => {
        if (!window.confirm(`Remove Case Track '${trackName}' and all its Notice Types?`)) return;
        const currentConfig = await db.appConfig.get({ key: 'case_tracks' });
        if (currentConfig) {
            const newTracks = (currentConfig.value || []).filter((t: any) => t.name !== trackName);
            await db.appConfig.update(currentConfig.id!, { value: newTracks });
        }
    };

    const handleAddNoticeTypeToTrack = async (trackName: string) => {
        const nt = newNoticeInputs[trackName]?.trim();
        if (!nt) return;

        const currentConfig = await db.appConfig.get({ key: 'case_tracks' });
        if (currentConfig) {
            const newTracks = (currentConfig.value || []).map((t: any) => {
                if (t.name === trackName) {
                    if (t.noticeTypes.includes(nt)) { alert('Notice Type already exists'); return t; }
                    return { ...t, noticeTypes: [...t.noticeTypes, nt] };
                }
                return t;
            });
            await db.appConfig.update(currentConfig.id!, { value: newTracks });
            setNewNoticeInputs({ ...newNoticeInputs, [trackName]: '' });
        }
    };

    const handleRemoveNoticeTypeFromTrack = async (trackName: string, noticeType: string) => {
        if (!window.confirm(`Remove Notice Type '${noticeType}' from '${trackName}'?`)) return;
        const currentConfig = await db.appConfig.get({ key: 'case_tracks' });
        if (currentConfig) {
            const newTracks = (currentConfig.value || []).map((t: any) => {
                if (t.name === trackName) {
                    return { ...t, noticeTypes: t.noticeTypes.filter((n: string) => n !== noticeType) };
                }
                return t;
            });
            await db.appConfig.update(currentConfig.id!, { value: newTracks });
        }
    };

    const handleMoveCaseTrack = async (index: number, direction: 'up' | 'down') => {
        if (direction === 'up' && index === 0) return;
        if (direction === 'down' && index === caseTracks.length - 1) return;

        const currentConfig = await db.appConfig.get({ key: 'case_tracks' });
        if (currentConfig) {
            const newTracks = [...(currentConfig.value || [])];
            const swapIndex = direction === 'up' ? index - 1 : index + 1;
            [newTracks[index], newTracks[swapIndex]] = [newTracks[swapIndex], newTracks[index]];
            await db.appConfig.update(currentConfig.id!, { value: newTracks });
        }
    };

    const handleSaveTrackName = async (index: number) => {
        if (!editingTrackName.trim()) { setEditingTrackIndex(null); return; }
        if (caseTracks.some((t, i) => i !== index && t.name === editingTrackName.trim())) return alert('Track name already exists');

        const currentConfig = await db.appConfig.get({ key: 'case_tracks' });
        if (currentConfig) {
            const newTracks = [...(currentConfig.value || [])];
            const oldName = newTracks[index].name;
            const newName = editingTrackName.trim();
            newTracks[index].name = newName;

            await db.appConfig.update(currentConfig.id!, { value: newTracks });
            setEditingTrackIndex(null);
            setEditingTrackName('');

            if (oldName !== newName) {
                await db.notices.where('caseType').equals(oldName).modify({ caseType: newName });
            }
        }
    };

    const handleMoveNoticeType = async (trackIndex: number, noticeIndex: number, direction: 'up' | 'down') => {
        const track = caseTracks[trackIndex];
        if (direction === 'up' && noticeIndex === 0) return;
        if (direction === 'down' && noticeIndex === track.noticeTypes.length - 1) return;

        const currentConfig = await db.appConfig.get({ key: 'case_tracks' });
        if (currentConfig) {
            const newTracks = [...(currentConfig.value || [])];
            const newNotices = [...newTracks[trackIndex].noticeTypes];
            const swapIndex = direction === 'up' ? noticeIndex - 1 : noticeIndex + 1;
            [newNotices[noticeIndex], newNotices[swapIndex]] = [newNotices[swapIndex], newNotices[noticeIndex]];
            newTracks[trackIndex].noticeTypes = newNotices;
            await db.appConfig.update(currentConfig.id!, { value: newTracks });
        }
    };

    const handleSaveNoticeName = async (trackIndex: number, noticeIndex: number) => {
        if (!editingNoticeName.trim()) { setEditingNoticeIndex(null); return; }
        const track = caseTracks[trackIndex];
        if (track.noticeTypes.some((n, i) => i !== noticeIndex && n === editingNoticeName.trim())) return alert('Notice name already exists in this track');

        const currentConfig = await db.appConfig.get({ key: 'case_tracks' });
        if (currentConfig) {
            const newTracks = [...(currentConfig.value || [])];
            const oldName = newTracks[trackIndex].noticeTypes[noticeIndex];
            const newName = editingNoticeName.trim();
            newTracks[trackIndex].noticeTypes[noticeIndex] = newName;

            await db.appConfig.update(currentConfig.id!, { value: newTracks });
            setEditingNoticeIndex(null);
            setEditingNoticeName('');

            if (oldName !== newName) {
                await db.notices.where('noticeType').equals(oldName).modify({ noticeType: newName });
            }
        }
    };

    const openPermissionModal = async (role: string) => {
        setSelectedRoleForPerms(role);
        const permConfig = await db.appConfig.get({ key: `perm:${role}` });
        if (permConfig) {
            setTempPermissions(permConfig.value);
        } else {
            // Fallback to default if exists, else empty
            setTempPermissions(DEFAULT_ROLE_PERMISSIONS[role] || []);
        }
    };

    const handleSavePermissions = async () => {
        if (!selectedRoleForPerms) return;
        const key = `perm:${selectedRoleForPerms}`;
        const config = await db.appConfig.get({ key });
        if (config) {
            await db.appConfig.update(config.id!, { value: tempPermissions });
        } else {
            await db.appConfig.add({ key, value: tempPermissions });
        }
        await db.auditLogs.add({
            entityType: 'System', entityId: 'AUTH', action: 'Update', timestamp: new Date().toISOString(),
            user: currentUser?.username || 'System', details: `Updated permissions for role ${selectedRoleForPerms}`
        });
        setSelectedRoleForPerms(null);
    };

    const togglePermission = (perm: string) => {
        setTempPermissions(prev => prev.includes(perm) ? prev.filter(p => p !== perm) : [...prev, perm]);
    };

    const exportConfigMatrix = async () => {
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Configuration Matrix');

        worksheet.columns = [
            { header: 'User Roles', key: 'user_roles', width: 20 },
            { header: 'Financial Periods', key: 'notice_periods', width: 20 },
            { header: 'Client Statuses', key: 'taxpayer_statuses', width: 20 },
            { header: 'Contest Exclusions', key: 'contest_excluded_statuses', width: 22 },
            { header: 'Defect Types', key: 'defect_types', width: 25 },
            { header: '', key: 'spacer', width: 5 },
            { header: 'Case Track Name', key: 'case_track_name', width: 25 },
            { header: 'Notice Type', key: 'notice_type', width: 20 },
            { header: '', key: 'spacer2', width: 5 },
            { header: 'Workflow Stage Name', key: 'workflow_stage', width: 25 },
            { header: 'Workflow Type (Open/Closed)', key: 'workflow_type', width: 25 }
        ];

        worksheet.getRow(1).eachCell((cell) => {
            cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } };
        });
        worksheet.views = [{ state: 'frozen', xSplit: 0, ySplit: 1 }];

        const trackRows: { track: string, type: string }[] = [];
        caseTracks.forEach(t => {
            if (t.noticeTypes.length === 0) {
                trackRows.push({ track: t.name, type: '' });
            } else {
                t.noticeTypes.forEach(nt => trackRows.push({ track: t.name, type: nt }));
            }
        });

        const maxRows = Math.max(
            getConfig('user_roles').length,
            getConfig('notice_periods').length,
            getConfig('taxpayer_statuses').length,
            getConfig('contest_excluded_statuses').length,
            getConfig('defect_types').length,
            trackRows.length,
            workflowStages.length,
            10
        );

        for (let i = 0; i < maxRows; i++) {
            worksheet.addRow({
                user_roles: getConfig('user_roles')[i] || '',
                notice_periods: getConfig('notice_periods')[i] || '',
                taxpayer_statuses: getConfig('taxpayer_statuses')[i] || '',
                contest_excluded_statuses: getConfig('contest_excluded_statuses')[i] || '',
                defect_types: getConfig('defect_types')[i] || '',
                spacer: '',
                case_track_name: trackRows[i]?.track || '',
                notice_type: trackRows[i]?.type || '',
                spacer2: '',
                workflow_stage: workflowStages[i]?.name || '',
                workflow_type: workflowStages[i]?.type || ''
            });
        }

        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        // @ts-ignore
        saveAs(blob, `GSTNexus_Config_${new Date().toISOString().split('T')[0]}.xlsx`);
    };

    const importConfigMatrix = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (event) => {
            const buffer = event.target?.result as ArrayBuffer;
            const workbook = new ExcelJS.Workbook();
            await workbook.xlsx.load(buffer);
            const worksheet = workbook.getWorksheet(1);
            if (!worksheet) return alert('Invalid Excel Template');

            const newConfig = {
                user_roles: new Set<string>(),
                notice_periods: new Set<string>(),
                taxpayer_statuses: new Set<string>(),
                contest_excluded_statuses: new Set<string>(),
                defect_types: new Set<string>(),
            };

            const newTracksMap = new Map<string, Set<string>>();
            const newStages: WorkflowStage[] = [];

            worksheet.eachRow((row, rowNumber) => {
                if (rowNumber === 1) return;

                const addIfVal = (key: keyof typeof newConfig, col: number) => {
                    const val = row.getCell(col).value?.toString()?.trim();
                    if (val) newConfig[key].add(val);
                };

                addIfVal('user_roles', 1);
                addIfVal('notice_periods', 2);
                addIfVal('taxpayer_statuses', 3);
                addIfVal('contest_excluded_statuses', 4);
                addIfVal('defect_types', 5);

                const trackName = row.getCell(7).value?.toString()?.trim();
                const noticeType = row.getCell(8).value?.toString()?.trim();

                if (trackName) {
                    if (!newTracksMap.has(trackName)) newTracksMap.set(trackName, new Set());
                    if (noticeType) newTracksMap.get(trackName)!.add(noticeType);
                }

                const stageName = row.getCell(10).value?.toString()?.trim();
                const stageTypeRaw = row.getCell(11).value?.toString()?.trim();
                if (stageName) {
                    let sType: 'Open' | 'Closed' = 'Open';
                    if (stageTypeRaw?.toLowerCase() === 'closed' || stageTypeRaw?.toLowerCase().includes('resolve')) sType = 'Closed';
                    newStages.push({
                        id: Date.now().toString() + Math.random(),
                        name: stageName,
                        type: sType,
                        color: 'slate',
                        allowedNext: []
                    });
                }
            });

            if (!confirm('This will overwrite existing configurations (merging Case Tracks). Continue?')) return;

            for (const [key, set] of Object.entries(newConfig)) {
                if (set.size > 0) {
                    const existing = await db.appConfig.get({ key });
                    if (existing) await db.appConfig.update(existing.id!, { value: Array.from(set) });
                    else await db.appConfig.add({ key, value: Array.from(set) });
                }
            }

            if (newTracksMap.size > 0) {
                const updatedTracks: { name: string, noticeTypes: string[] }[] = [];
                newTracksMap.forEach((noticesSet, trackName) => {
                    updatedTracks.push({ name: trackName, noticeTypes: Array.from(noticesSet) });
                });
                const existing = await db.appConfig.get({ key: 'case_tracks' });
                if (existing) await db.appConfig.update(existing.id!, { value: updatedTracks });
                else await db.appConfig.add({ key: 'case_tracks', value: updatedTracks });
            }

            if (newStages.length > 0) {
                await saveWorkflowConfig(newStages);
            }

            alert('Configuration imported successfully!');
            window.location.reload();
        };
        reader.readAsArrayBuffer(file);
    };

    return (
        <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="mb-8 flex justify-between items-start">
                <div>
                    <h3 className="font-black text-slate-800 text-2xl tracking-tight">Configuration Matrix</h3>
                    <p className="text-sm text-slate-500 font-medium">Customize the core parameters of your offline nexus.</p>
                </div>
                <div className="flex gap-2">
                    <button onClick={exportConfigMatrix} className="text-sm font-bold flex items-center gap-2 bg-indigo-50 text-indigo-700 px-4 py-2 rounded-lg hover:bg-indigo-100 transition-colors border border-indigo-200 shadow-sm"><Download size={16} /> Export Template</button>
                    <input type="file" ref={configInputRef} className="hidden" accept=".xlsx, .xls" onChange={importConfigMatrix} />
                    <button onClick={() => configInputRef.current?.click()} className="text-sm font-bold flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 transition-colors shadow-sm"><Upload size={16} /> Import Excel</button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {configSections.map((section) => {
                    const isRoles = section.key === 'user_roles';
                    const isWorkflow = section.key === 'workflow_stages';

                    return (
                        <div key={section.key} className={`bg-white border rounded-2xl p-6 shadow-sm transition-all hover:shadow-md ${isRoles ? 'lg:col-span-2 border-purple-200 bg-purple-50/30' : isWorkflow ? 'lg:col-span-2' : 'border-slate-100'}`}>
                            <div className="flex items-start gap-4 mb-5">
                                <div className={`p-3 rounded-2xl ${isRoles ? 'bg-purple-600 text-white shadow-lg shadow-purple-200' : 'bg-slate-100 text-slate-600'}`}>
                                    <section.icon size={24} />
                                </div>
                                <div>
                                    <h3 className={`font-black text-lg tracking-tight ${isRoles ? 'text-purple-900' : 'text-slate-800'}`}>{section.label}</h3>
                                    <p className="text-xs text-slate-500 font-medium">{section.description}</p>
                                </div>
                            </div>

                            <div className="space-y-4">
                                {isWorkflow ? (
                                    <div className="space-y-4">
                                        <div className="flex gap-3 overflow-x-auto pb-2 custom-scrollbar">
                                            {workflowStages.map((stage, idx) => (
                                                <div key={stage.id} className="relative group min-w-[200px]">
                                                    <div className="bg-slate-50 border-l-4 border-slate-300 p-3 rounded-r-lg shadow-sm">
                                                        <div className="flex justify-between items-start">
                                                            <span className="font-bold text-sm text-slate-700">{idx + 1}. {stage.name}</span>
                                                            <button onClick={() => handleDeleteStage(stage.id)} className="text-slate-300 hover:text-red-500"><X size={12} /></button>
                                                        </div>
                                                        <div className="mt-2 flex gap-2">
                                                            <span className={`text-[10px] px-1.5 py-0.5 rounded text-white bg-${stage.color}-500`}>{stage.color}</span>
                                                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">{stage.type}</span>
                                                        </div>
                                                        <button onClick={() => setEditingStage(stage)} className="absolute bottom-2 right-2 text-[10px] text-blue-600 hover:underline opacity-0 group-hover:opacity-100 transition-opacity">Edit</button>
                                                    </div>
                                                    {idx < workflowStages.length - 1 && <ChevronRight className="absolute -right-5 top-1/2 -translate-y-1/2 text-slate-300" size={16} />}
                                                </div>
                                            ))}
                                            <button onClick={() => setEditingStage({ id: Date.now().toString(), name: '', color: 'blue', type: 'Open', allowedNext: [] })} className="min-w-[100px] border-2 border-dashed border-slate-300 rounded-lg flex flex-col items-center justify-center text-slate-400 hover:border-blue-400 hover:text-blue-500 transition-colors gap-1 p-2">
                                                <Plus size={20} /> <span className="text-xs font-bold">Add Stage</span>
                                            </button>
                                        </div>

                                        {editingStage && (
                                            <div className="bg-blue-50/50 p-4 rounded-lg border border-blue-100 animate-in slide-in-from-top-2">
                                                <h4 className="font-bold text-blue-800 mb-3 text-sm flex items-center gap-2"><Edit2 size={14} /> {editingStage.name ? 'Edit Stage' : 'New Stage'}</h4>
                                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
                                                    <input type="text" placeholder="Stage Name" className="p-2 border rounded text-sm bg-white" value={editingStage.name} onChange={e => setEditingStage({ ...editingStage, name: e.target.value })} />
                                                    <select className="p-2 border rounded text-sm bg-white" value={editingStage.color} onChange={e => setEditingStage({ ...editingStage, color: e.target.value as any })}>
                                                        {['slate', 'blue', 'green', 'red', 'amber', 'purple', 'indigo', 'cyan'].map(c => <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>)}
                                                    </select>
                                                    <select className="p-2 border rounded text-sm bg-white" value={editingStage.type} onChange={e => setEditingStage({ ...editingStage, type: e.target.value as any })}>
                                                        <option value="Open">Open (Active)</option>
                                                        <option value="Closed">Closed (Resolved)</option>
                                                    </select>
                                                </div>
                                                <div className="flex justify-end gap-2">
                                                    <button onClick={() => setEditingStage(null)} className="px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded">Cancel</button>
                                                    <button onClick={handleSaveWorkflowStage} className="px-3 py-1.5 text-xs font-bold bg-blue-600 text-white rounded hover:bg-blue-700">Save Stage</button>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                ) : section.key === 'contest_excluded_statuses' ? (
                                    <div className="flex flex-wrap gap-2">
                                        {(configItems?.find(c => c.key === 'notice_statuses')?.value || []).map((status: string) => {
                                            const isExcluded = (configItems?.find(c => c.key === section.key)?.value || []).includes(status);
                                            return (
                                                <button key={status} onClick={() => handleToggleContestStatus(status)} className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors flex items-center gap-1.5 ${isExcluded ? 'bg-green-50 text-green-700 border-green-200 shadow-sm' : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'}`}>
                                                    {isExcluded ? <CheckCircle size={12} /> : <div className="w-3 h-3 rounded-full border border-slate-300"></div>} {status}
                                                </button>
                                            )
                                        })}
                                    </div>
                                ) : (
                                    <>
                                        <div className="flex flex-wrap gap-2">
                                            {getConfig(section.key).map((item: any, idx: number) => {
                                                const isString = typeof item === 'string';
                                                const displayValue = isString ? item : (item?.name || JSON.stringify(item));
                                                const uniqueKey = isString ? item : idx;

                                                return (
                                                    <div key={uniqueKey} className={`pl-3 pr-1 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-2 group cursor-default transition-all ${isRoles ? 'bg-white border-purple-200 text-purple-700 shadow-sm' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-white'}`}>
                                                        {displayValue}
                                                        {isRoles && isString && (
                                                            <button onClick={() => openPermissionModal(item)} className="p-1 text-purple-300 hover:text-purple-600 hover:bg-purple-50 rounded transition-colors" title="Configure Permissions">
                                                                <Settings2 size={12} />
                                                            </button>
                                                        )}
                                                        <button onClick={() => handleRemoveConfigItem(section.key, item)} className="p-1 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded transition-colors opacity-0 group-hover:opacity-100"><X size={12} /></button>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                        <div className="flex gap-2 pt-4 border-t border-slate-100">
                                            <input type="text" placeholder={`Add ${section.label}...`} className="flex-1 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white transition-all shadow-inner" value={newConfigInput[section.key] || ''} onChange={e => setNewConfigInput({ ...newConfigInput, [section.key]: e.target.value })} onKeyDown={e => e.key === 'Enter' && handleAddConfigItem(section.key)} />
                                            <button onClick={() => handleAddConfigItem(section.key)} className="bg-slate-900 text-white px-5 py-2.5 rounded-xl hover:bg-slate-800 transition-all font-bold shadow-lg shadow-slate-200"><Plus size={20} /></button>
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Case Tracks & Notice Types */}
            <div className="mt-8 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm mb-4">
                <div className="flex items-start gap-4 mb-5">
                    <div className="p-3 rounded-2xl bg-indigo-50 text-indigo-600">
                        <Split size={24} />
                    </div>
                    <div>
                        <h3 className="font-black text-lg text-slate-800 tracking-tight">Case Tracks & Notice Types</h3>
                        <p className="text-xs text-slate-500 font-medium">Define overarching Case Tracks (e.g., Assessment) and their specific Notice Types (e.g., ASMT-10).</p>
                    </div>
                </div>
                <div className="space-y-4">
                    {caseTracks.map((track, trackIndex) => (
                        <div key={track.name} className="bg-slate-50 border border-slate-200 p-4 rounded-xl">
                            <div className="flex justify-between items-center mb-3 group/track">
                                {editingTrackIndex === trackIndex ? (
                                    <div className="flex items-center gap-2 flex-1 mr-4">
                                        <input autoFocus type="text" className="flex-1 px-2 py-1 text-sm border border-blue-300 rounded outline-none" value={editingTrackName} onChange={e => setNewTrackName(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSaveTrackName(trackIndex)} onBlur={() => handleSaveTrackName(trackIndex)} />
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-2">
                                        <h4 className="font-bold text-slate-700 text-sm">{track.name}</h4>
                                        <button onClick={() => { setEditingTrackIndex(trackIndex); setEditingTrackName(track.name); }} className="text-slate-400 hover:text-blue-500 opacity-0 group-hover/track:opacity-100 transition-opacity"><Edit2 size={12} /></button>
                                    </div>
                                )}

                                <div className="flex items-center gap-1 opacity-0 group-hover/track:opacity-100 transition-opacity">
                                    <button onClick={() => handleMoveCaseTrack(trackIndex, 'up')} disabled={trackIndex === 0} className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"><ChevronUp size={16} /></button>
                                    <button onClick={() => handleMoveCaseTrack(trackIndex, 'down')} disabled={trackIndex === caseTracks.length - 1} className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"><ChevronDown size={16} /></button>
                                    <div className="w-px h-4 bg-slate-300 mx-1"></div>
                                    <button onMouseDown={(e) => { e.preventDefault(); handleRemoveCaseTrack(track.name); }} className="text-slate-400 hover:text-red-500 p-1"><X size={16} /></button>
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-2 mb-3">
                                {track.noticeTypes.map((nt, noticeIndex) => {
                                    const isEditing = editingNoticeIndex?.trackIndex === trackIndex && editingNoticeIndex?.noticeIndex === noticeIndex;
                                    return (
                                        <div key={nt} className="pl-3 pr-1 py-1 rounded-lg text-xs font-bold bg-white border border-slate-200 text-slate-600 flex items-center gap-1 group/notice">
                                            {isEditing ? (
                                                <input autoFocus type="text" className="w-24 px-1 py-0.5 text-xs border border-blue-300 rounded outline-none" value={editingNoticeName} onChange={e => setEditingNoticeName(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSaveNoticeName(trackIndex, noticeIndex)} onBlur={() => handleSaveNoticeName(trackIndex, noticeIndex)} />
                                            ) : (
                                                <>
                                                    <span>{nt}</span>
                                                    <button onClick={() => { setEditingNoticeIndex({ trackIndex, noticeIndex }); setEditingNoticeName(nt); }} className="p-0.5 text-slate-300 hover:text-blue-500 rounded opacity-0 group-hover/notice:opacity-100 transition-opacity ml-1"><Edit2 size={10} /></button>
                                                </>
                                            )}
                                            <div className="flex flex-col ml-1 border-l border-slate-100 pl-1 opacity-0 group-hover/notice:opacity-100 transition-opacity">
                                                <button onClick={() => handleMoveNoticeType(trackIndex, noticeIndex, 'up')} disabled={noticeIndex === 0} className="text-slate-300 hover:text-slate-600 disabled:opacity-30"><ChevronUp size={10} /></button>
                                                <button onClick={() => handleMoveNoticeType(trackIndex, noticeIndex, 'down')} disabled={noticeIndex === track.noticeTypes.length - 1} className="text-slate-300 hover:text-slate-600 disabled:opacity-30"><ChevronDown size={10} /></button>
                                            </div>
                                            <button onMouseDown={(e) => { e.preventDefault(); handleRemoveNoticeTypeFromTrack(track.name, nt); }} className="p-1 text-slate-300 hover:text-red-500 rounded opacity-0 group-hover/notice:opacity-100 transition-opacity ml-1"><X size={12} /></button>
                                        </div>
                                    );
                                })}
                            </div>
                            <div className="flex gap-2">
                                <input type="text" placeholder="Add Notice Type..." className="flex-1 border border-slate-200 rounded-lg px-3 py-1.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none bg-white" value={newNoticeInputs[track.name] || ''} onChange={e => setNewNoticeInputs({ ...newNoticeInputs, [track.name]: e.target.value })} onKeyDown={e => e.key === 'Enter' && handleAddNoticeTypeToTrack(track.name)} />
                                <button onClick={() => handleAddNoticeTypeToTrack(track.name)} className="bg-slate-200 text-slate-600 px-3 py-1.5 rounded-lg hover:bg-slate-300 transition-colors font-bold text-xs"><Plus size={14} /></button>
                            </div>
                        </div>
                    ))}
                    <div className="flex gap-2 pt-2 border-t border-slate-100">
                        <input type="text" placeholder="Add New Case Track..." className="flex-1 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white transition-all shadow-inner" value={newTrackName} onChange={e => setNewTrackName(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleAddCaseTrack()} />
                        <button onClick={handleAddCaseTrack} className="bg-slate-900 text-white px-5 py-2.5 rounded-xl hover:bg-slate-800 transition-all font-bold shadow-lg shadow-slate-200"><Plus size={20} /></button>
                    </div>
                </div>
            </div>

            {selectedRoleForPerms && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md animate-in zoom-in-95 overflow-hidden">
                        <div className="bg-purple-50 p-5 border-b border-purple-100 flex justify-between items-center">
                            <div>
                                <h3 className="font-black text-lg text-purple-900 flex items-center gap-2"><ShieldCheck size={20} /> Role Permissions</h3>
                                <p className="text-xs text-purple-700 font-bold uppercase tracking-wider mt-1">{selectedRoleForPerms}</p>
                            </div>
                            <button onClick={() => setSelectedRoleForPerms(null)} className="text-purple-400 hover:text-purple-700"><X size={20} /></button>
                        </div>
                        <div className="p-6 max-h-[60vh] overflow-y-auto">
                            <div className="space-y-3">
                                {ALL_PERMISSIONS.map(perm => (
                                    <label key={perm} className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer transition-colors group">
                                        <div className="flex items-center gap-3">
                                            <div className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${tempPermissions.includes(perm) ? 'bg-purple-600 border-purple-600' : 'bg-white border-slate-300'}`}>
                                                {tempPermissions.includes(perm) && <Check size={14} className="text-white" />}
                                            </div>
                                            <span className="text-sm font-bold text-slate-700 group-hover:text-purple-700 transition-colors">
                                                {PERMISSION_LABELS[perm] || perm}
                                            </span>
                                        </div>
                                        <input type="checkbox" className="hidden" checked={tempPermissions.includes(perm)} onChange={() => togglePermission(perm)} />
                                    </label>
                                ))}
                            </div>
                        </div>
                        <div className="p-5 border-t border-slate-100 bg-slate-50 flex justify-end gap-3">
                            <button onClick={() => setSelectedRoleForPerms(null)} className="px-4 py-2.5 rounded-xl font-bold text-sm text-slate-600 hover:bg-white border border-transparent hover:border-slate-200 transition-all">Cancel</button>
                            <button onClick={handleSavePermissions} className="px-5 py-2.5 rounded-xl font-bold text-sm bg-purple-600 text-white hover:bg-purple-700 shadow-lg shadow-purple-200 transition-all">Save Permissions</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ConfigView;
