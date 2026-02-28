import React, { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../../db';
import { Notice, NoticeStatus, RiskLevel, User } from '../../../types';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../contexts/AuthContext';
import SearchableSelect from '../../../components/SearchableSelect';
import useAutoSave from '../../../hooks/useAutoSave';
import { Building, Link as LinkIcon, Split, ChevronDown, ChevronUp, Save, CheckCircle, RefreshCw, Loader2, ArrowRight, ShieldAlert, AlertCircle, FileText, History, Plus, X, Edit2, Calendar as CalendarIcon } from 'lucide-react';
import { formatDate } from '../../../utils/formatting';

interface OverviewTabProps {
    notice?: Notice;
    isNew: boolean;
}

const OverviewTab: React.FC<OverviewTabProps> = ({ notice, isNew }) => {
    const navigate = useNavigate();
    const { user, checkPermission } = useAuth();
    const canEdit = isNew ? checkPermission('create_notices') : checkPermission('edit_notices');
    const [formData, setFormData] = useState<Partial<Notice>>(notice || {
        status: NoticeStatus.RECEIVED, riskLevel: RiskLevel.MEDIUM, demandAmount: 0, tags: [], issuingAuthority: '', linkedCaseId: '', budgetedHours: 0, additionalReferences: [], relatedNoticeIds: []
    });

    const [showAdvanced, setShowAdvanced] = useState(false);
    const [gstinError, setGstinError] = useState('');
    const [searchRelated, setSearchRelated] = useState('');

    // Reference Modal State
    const [showRefModal, setShowRefModal] = useState(false);
    const [editingRefIndex, setEditingRefIndex] = useState<number | null>(null);
    const [refForm, setRefForm] = useState({ refNo: '', type: 'Notice' as 'Notice' | 'Order' | 'Appeal', date: '' });

    // Taxpayer Quick Add State
    const [showTaxpayerModal, setShowTaxpayerModal] = useState(false);
    const [taxpayerForm, setTaxpayerForm] = useState({ gstin: '', tradeName: '', legalName: '' });

    // Fetch master data
    const taxpayers = useLiveQuery(() => db.taxpayers.toArray()) || [];
    const users = useLiveQuery(() => db.users.filter(u => u.isActive === true).toArray()) || [];
    const configStatuses = useLiveQuery(() => db.appConfig.get({ key: 'notice_statuses' }));
    const configCaseTracks = useLiveQuery(() => db.appConfig.get({ key: 'case_tracks' }));
    const allNotices = useLiveQuery(() => db.notices.toArray()) || [];
    const configPeriods = useLiveQuery(() => db.appConfig.get({ key: 'notice_periods' }));

    const caseTracks: { name: string, noticeTypes: string[] }[] = configCaseTracks?.value || [];
    const statusOptions = configStatuses?.value || Object.values(NoticeStatus);
    const periods: string[] = configPeriods?.value || [];

    const _selectedTrack = caseTracks.find(t => t.name === formData.caseType);
    const typeOptions = _selectedTrack ? _selectedTrack.noticeTypes : caseTracks.flatMap(t => t.noticeTypes);

    const linkedTaxpayer = taxpayers.find(t => t.gstin === formData.gstin);

    // AutoSave Hook
    const saveToDb = async (data: Partial<Notice>) => {
        if (!data.gstin || !data.noticeNumber) throw new Error("Missing required fields");
        if (isNew) return; // Don't auto-save a brand new unsaved record until first manual save

        const timestamp = new Date().toISOString();
        const payload = { ...data, updatedAt: timestamp };

        await db.notices.update(data.id!, payload);

        // Log update
        await db.auditLogs.add({
            entityId: data.id!,
            entityType: 'Notice',
            action: 'Update',
            details: 'Auto-saved changes',
            user: user?.username || 'System',
            timestamp
        });
    };

    const saveStatus = useAutoSave(formData, saveToDb, 2000);

    const handleChange = (field: keyof Notice, value: any) => {
        setFormData(prev => {
            const updated = { ...prev, [field]: value };

            // UX Improvement: Smart Autocomplete & Pre-fill
            if (field === 'gstin') {
                const taxpayer = taxpayers.find(t => t.gstin === value);
                if (taxpayer && taxpayer.incharge && (!prev.assignedTo || prev.assignedTo === '')) {
                    // Try to map taxpayer incharge (fullName) to a user username automatically
                    const matchedUser = users.find(u => u.fullName === taxpayer.incharge);
                    if (matchedUser) {
                        updated.assignedTo = matchedUser.username;
                    }
                }
            }

            // UX Improvement: Notice Type Presets (Templates)
            if (field === 'noticeType') {
                const matchedTrack = caseTracks.find(track => track.noticeTypes.includes(value));
                if (matchedTrack && !prev.caseType) {
                    updated.caseType = matchedTrack.name;
                }
            }

            return updated;
        });
    };

    const handleManualSave = async () => {
        if (!formData.gstin) return setGstinError('GSTIN is required');
        if (!formData.noticeNumber) return alert('Notice Number is required');
        setGstinError('');

        try {
            const timestamp = new Date().toISOString();
            const payload = { ...formData, updatedAt: timestamp } as Notice;

            if (isNew) {
                const id = await db.notices.add(payload);
                await db.auditLogs.add({
                    entityId: id as number,
                    entityType: 'Notice',
                    action: 'Create',
                    details: `Notice ${payload.noticeNumber} created for ${payload.gstin}`,
                    user: user?.username || 'System',
                    timestamp
                });
                navigate(`/notices/${id}`);
            } else {
                await saveToDb(formData);
            }
        } catch (error) {
            console.error(error);
            alert('Failed to save notice.');
        }
    };

    // Related Cases Linker Widget
    const toggleRelatedNotice = (id: number) => {
        const current = formData.relatedNoticeIds || [];
        const updated = current.includes(id)
            ? current.filter(nId => nId !== id)
            : [...current, id];
        handleChange('relatedNoticeIds', updated);
    };

    const relatedNoticesList = allNotices.filter(n => (formData.relatedNoticeIds || []).includes(n.id!));
    const searchResults = searchRelated.length > 2
        ? allNotices.filter(n => n.id !== formData.id && !(formData.relatedNoticeIds || []).includes(n.id!) && (n.arn?.toLowerCase().includes(searchRelated.toLowerCase()) || n.noticeNumber.toLowerCase().includes(searchRelated.toLowerCase())))
        : [];

    // Reference Management
    const handleSaveReference = () => {
        if (!refForm.refNo || !refForm.date) return alert("Reference Number and Date are required");
        let newRefs = [...(formData.additionalReferences || [])];
        if (editingRefIndex !== null) {
            newRefs[editingRefIndex] = { ...refForm };
        } else {
            newRefs.push({ ...refForm });
        }

        // Auto-sort from latest to oldest
        newRefs.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

        handleChange('additionalReferences', newRefs);
        setShowRefModal(false);
        setRefForm({ refNo: '', type: 'Notice', date: '' });
        setEditingRefIndex(null);
    };

    const handleDeleteReference = (index: number) => {
        let newRefs = [...(formData.additionalReferences || [])];
        newRefs.splice(index, 1);
        handleChange('additionalReferences', newRefs);
    };

    const handleSaveTaxpayer = async () => {
        if (!taxpayerForm.gstin || !taxpayerForm.tradeName) {
            return alert("GSTIN and Trade Name are required.");
        }

        try {
            await db.taxpayers.add({
                gstin: taxpayerForm.gstin.toUpperCase(),
                tradeName: taxpayerForm.tradeName,
                legalName: taxpayerForm.legalName || taxpayerForm.tradeName,
                status: 'Active',
                mobile: '',
                email: '',
                registeredAddress: '',
                stateCode: taxpayerForm.gstin.substring(0, 2),
                updatedAt: new Date().toISOString()
            });

            const timestamp = new Date().toISOString();
            await db.auditLogs.add({
                entityId: taxpayerForm.gstin.toUpperCase(),
                entityType: 'Taxpayer',
                action: 'Create',
                details: `Quick Added Taxpayer ${taxpayerForm.tradeName}`,
                user: user?.username || 'System',
                timestamp
            });

            handleChange('gstin', taxpayerForm.gstin.toUpperCase());
            setShowTaxpayerModal(false);
        } catch (error) {
            console.error(error);
            alert("Failed to add taxpayer. GSTIN might already exist.");
        }
    };

    const openRefModal = (index: number | null = null) => {
        if (index !== null && formData.additionalReferences) {
            setEditingRefIndex(index);
            setRefForm(formData.additionalReferences[index] as any);
        } else {
            setEditingRefIndex(null);
            setRefForm({ refNo: '', type: 'Notice', date: new Date().toISOString().split('T')[0] });
        }
        setShowRefModal(true);
    };

    return (
        <div className="max-w-7xl mx-auto pb-24 animate-in fade-in duration-300">
            {/* 2-Column CSS Grid Layout */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">

                {/* LEFT COLUMN: Core Details & Client Info */}
                <div className="xl:col-span-8 flex flex-col gap-6">
                    {/* Card 1: Core Details */}
                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
                            <h3 className="font-bold text-slate-800 flex items-center gap-2"><FileText size={18} className="text-blue-600" /> Core Notice Details</h3>
                        </div>
                        <div className="p-6 space-y-6">
                            {/* GSTIN Autocomplete */}
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-2">Select Taxpayer (GSTIN) <span className="text-red-500">*</span></label>
                                <SearchableSelect
                                    disabled={!canEdit}
                                    options={taxpayers.map(t => ({ label: `${t.tradeName} - ${t.gstin}`, value: t.gstin }))}
                                    value={formData.gstin || ''}
                                    onChange={(val) => handleChange('gstin', val as string)}
                                    placeholder="Search Client Name or GSTIN..."
                                    className={gstinError ? 'border-red-300' : ''}
                                    onCreateNew={(searchVal) => {
                                        const isGstin = /^[0-9A-Z]{15}$/.test(searchVal.toUpperCase());
                                        setTaxpayerForm({
                                            gstin: isGstin ? searchVal.toUpperCase() : '',
                                            tradeName: isGstin ? '' : searchVal,
                                            legalName: ''
                                        });
                                        setShowTaxpayerModal(true);
                                    }}
                                    createNewText="Quick Add Taxpayer"
                                />
                                {gstinError && <span className="text-xs text-red-500 mt-1 block">{gstinError}</span>}

                                {/* Info Pill based on Autocomplete */}
                                {linkedTaxpayer && (
                                    <div className="mt-3 bg-blue-50 border border-blue-100 rounded-lg p-3 flex justify-between items-center">
                                        <div className="flex items-center gap-2">
                                            <Building size={16} className="text-blue-500" />
                                            <div>
                                                <p className="font-bold text-blue-900 text-sm">{linkedTaxpayer.tradeName}</p>
                                                <p className="text-xs text-blue-700">{linkedTaxpayer.legalName}</p>
                                            </div>
                                        </div>
                                        {linkedTaxpayer.incharge && (
                                            <span className="text-xs font-semibold bg-blue-100 text-blue-800 px-2 py-1 rounded-full">
                                                Incharge: {linkedTaxpayer.incharge}
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1">Notice Reference No <span className="text-red-500">*</span></label>
                                    <input disabled={!canEdit} type="text" placeholder="DIN / SCN Number" value={formData.noticeNumber || ''} onChange={(e) => handleChange('noticeNumber', e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-shadow" />
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1 flex items-center gap-1"><LinkIcon size={14} /> System Case ID (ARN)</label>
                                    <input disabled={!canEdit} type="text" placeholder="ARN for grouping related proceedings" value={formData.arn || ''} onChange={(e) => handleChange('arn', e.target.value)} className="w-full p-2.5 bg-blue-50 border border-blue-200 rounded-lg transition-shadow text-blue-900 font-medium placeholder:text-blue-300 focus:bg-white focus:border-blue-400 focus:ring-2 focus:ring-blue-500 outline-none" />

                                    <div className="mt-3 bg-slate-50 border border-slate-200 p-3 rounded-lg flex flex-col gap-2">
                                        <div className="flex justify-between items-center">
                                            <span className="font-bold flex items-center gap-1.5 text-xs text-slate-600 uppercase tracking-wide"><History size={14} /> Prior Case References</span>
                                            {canEdit && (
                                                <button onClick={() => openRefModal()} className="text-xs flex items-center gap-1 bg-white border border-slate-300 px-2 py-1 rounded text-slate-700 hover:bg-slate-100 font-medium transition-colors shadow-sm">
                                                    <Plus size={12} /> Add Reference
                                                </button>
                                            )}
                                        </div>

                                        {formData.additionalReferences && formData.additionalReferences.length > 0 ? (
                                            <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto pr-1 custom-scrollbar">
                                                {formData.additionalReferences.map((ref, idx) => (
                                                    <div key={idx} className="bg-white border border-slate-200 px-3 py-2 rounded-lg text-sm flex justify-between items-center shadow-sm group">
                                                        <div>
                                                            <div className="flex items-center gap-2">
                                                                <span className="font-mono text-slate-800 font-bold">{ref.refNo}</span>
                                                                <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider ${ref.type === 'Notice' ? 'bg-blue-100 text-blue-700' : ref.type === 'Order' ? 'bg-purple-100 text-purple-700' : 'bg-amber-100 text-amber-700'}`}>{ref.type}</span>
                                                            </div>
                                                            <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1"><CalendarIcon size={10} /> {formatDate(ref.date)}</div>
                                                        </div>
                                                        {canEdit && (
                                                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                                <button onClick={() => openRefModal(idx)} className="p-1.5 text-blue-500 hover:bg-blue-50 rounded transition-colors"><Edit2 size={14} /></button>
                                                                <button onClick={() => handleDeleteReference(idx)} className="p-1.5 text-rose-500 hover:bg-rose-50 rounded transition-colors"><X size={14} /></button>
                                                            </div>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        ) : (
                                            <span className="text-xs text-slate-400 italic">No prior references linked to this ARN.</span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1">Notice Type <span className="text-red-500">*</span></label>
                                    <select disabled={!canEdit} className="w-full p-2.5 border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 outline-none" value={formData.noticeType || ''} onChange={(e) => handleChange('noticeType', e.target.value)}>
                                        <option value="">-- Select Notice Type --</option>
                                        {typeOptions.map((t: string) => <option key={t} value={t}>{t}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1 flex items-center gap-1"><Split size={14} /> Case Track</label>
                                    <input list="caseTypes" disabled={!canEdit} className="w-full p-2.5 border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 outline-none" value={formData.caseType || ''} onChange={(e) => handleChange('caseType', e.target.value)} placeholder="Auto-fills based on Notice Type" />
                                    <datalist id="caseTypes">{caseTracks.map(t => <option key={t.name} value={t.name} />)}</datalist>
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">Description / Summary</label>
                                <textarea disabled={!canEdit} value={formData.description || ''} onChange={(e) => handleChange('description', e.target.value)} className="w-full p-3 border border-slate-300 rounded-lg h-24 resize-none focus:ring-2 focus:ring-blue-500 outline-none" placeholder="Brief context about this notice..." />
                            </div>
                        </div>
                    </div>

                    {/* Card 2: Related Cases Linker */}
                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
                            <h3 className="font-bold text-slate-800 flex items-center gap-2"><Split size={18} className="text-purple-600" /> Linked / Related Cases</h3>
                            <span className="text-xs bg-slate-200 text-slate-600 px-2 py-1 rounded-full font-bold">{formData.relatedNoticeIds?.length || 0} Linked</span>
                        </div>
                        <div className="p-6">
                            <p className="text-sm text-slate-500 mb-4">Link previous notices, related assessment years, or parallel proceedings to establish a master case view.</p>

                            {/* Render existing linked pills */}
                            {relatedNoticesList.length > 0 && (
                                <div className="flex flex-wrap gap-2 mb-4">
                                    {relatedNoticesList.map(rn => (
                                        <div key={rn.id} className="bg-purple-50 border border-purple-200 text-purple-800 text-xs font-semibold px-3 py-1.5 rounded-lg flex items-center gap-2 shadow-sm transition hover:shadow cursor-pointer" onClick={() => navigate(`/notices/${rn.id}`)}>
                                            <span className="truncate max-w-[150px]">{rn.noticeType} - {rn.noticeNumber}</span>
                                            {canEdit && (
                                                <button onClick={(e) => { e.stopPropagation(); toggleRelatedNotice(rn.id!); }} className="p-0.5 hover:bg-purple-200 rounded text-purple-500 hover:text-purple-700 ml-1">
                                                    <AlertCircle size={14} className="rotate-45" /> {/* Use as X mark */}
                                                </button>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}

                            {/* Search and Attach */}
                            {canEdit && (
                                <div className="relative">
                                    <input
                                        type="text"
                                        placeholder="Search by ARN or Notice Number to link cases..."
                                        value={searchRelated}
                                        onChange={(e) => setSearchRelated(e.target.value)}
                                        className="w-full p-2.5 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none"
                                    />
                                    {searchResults.length > 0 && (
                                        <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 shadow-xl z-20 rounded-lg max-h-60 overflow-y-auto">
                                            {searchResults.map(sr => (
                                                <div key={sr.id} onClick={() => { toggleRelatedNotice(sr.id!); setSearchRelated(''); }} className="p-3 border-b border-slate-100 hover:bg-slate-50 cursor-pointer flex justify-between items-center group">
                                                    <div>
                                                        <p className="font-bold text-slate-800 text-sm">{sr.noticeType} <span className="text-slate-500 font-normal">| {sr.noticeNumber}</span></p>
                                                        <p className="text-xs text-slate-500 mt-0.5">ARN: {sr.arn || 'N/A'}</p>
                                                    </div>
                                                    <div className="flex items-center gap-1 text-xs font-bold text-purple-600 opacity-0 group-hover:opacity-100 transition-opacity">
                                                        <LinkIcon size={12} /> Link Case
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* RIGHT COLUMN: Deadlines, Assignees, & Advanced */}
                <div className="xl:col-span-4 flex flex-col gap-6">
                    {/* Card 3: Deadlines & Assignments */}
                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50">
                            <h3 className="font-bold text-slate-800">Tracking & Assignments</h3>
                        </div>
                        <div className="p-6 space-y-5">
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">Status</label>
                                <select disabled={!canEdit} className="w-full p-2.5 border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 outline-none font-semibold text-slate-800" value={formData.status || ''} onChange={(e) => handleChange('status', e.target.value)}>
                                    {statusOptions.map((s: string) => <option key={s} value={s}>{s}</option>)}
                                </select>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1">Date of Issue</label>
                                    <input disabled={!canEdit} type="date" value={formData.dateOfIssue || ''} onChange={(e) => handleChange('dateOfIssue', e.target.value)} className="w-full p-2 border border-slate-300 rounded-lg text-sm" />
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1">Due Date <span className="text-red-500">*</span></label>
                                    <input disabled={!canEdit} type="date" value={formData.dueDate || ''} onChange={(e) => handleChange('dueDate', e.target.value)} className="w-full p-2 border border-blue-300 rounded-lg bg-blue-50 text-blue-900 font-bold text-sm" />
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">Risk Level</label>
                                <select disabled={!canEdit} className="w-full p-2 border border-slate-300 rounded-lg bg-white text-sm" value={formData.riskLevel || ''} onChange={(e) => handleChange('riskLevel', e.target.value)}>
                                    {Object.values(RiskLevel).map((r: string) => <option key={r} value={r}>{r}</option>)}
                                </select>
                            </div>

                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">Assigned Colleague</label>
                                <select disabled={!canEdit} className="w-full p-2 border border-slate-300 rounded-lg bg-white text-sm" value={formData.assignedTo || ''} onChange={(e) => handleChange('assignedTo', e.target.value)}>
                                    <option value="">-- Unassigned --</option>
                                    {users.map((u: any) => <option key={u.id} value={u.username}>{u.fullName}</option>)}
                                </select>
                            </div>
                        </div>
                    </div>

                    {/* Collapsible Advanced Fields */}
                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                        <button onClick={() => setShowAdvanced(!showAdvanced)} className="w-full px-6 py-4 flex justify-between items-center hover:bg-slate-50 transition-colors">
                            <h3 className="font-bold text-slate-800 flex items-center gap-2">Advanced / Optional Details</h3>
                            {showAdvanced ? <ChevronUp size={18} className="text-slate-500" /> : <ChevronDown size={18} className="text-slate-500" />}
                        </button>

                        {showAdvanced && (
                            <div className="p-6 pt-0 border-t border-slate-100 space-y-5 animate-in slide-in-from-top-2 duration-200">
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1">Section</label>
                                    <input disabled={!canEdit} type="text" value={formData.section || ''} onChange={(e) => handleChange('section', e.target.value)} className="w-full p-2 border border-slate-300 rounded-lg text-sm" placeholder="e.g. 73(1)" />
                                </div>
                                {periods.length > 0 && (
                                    <div>
                                        <label className="block text-sm font-bold text-slate-700 mb-1">Period</label>
                                        <select disabled={!canEdit} value={formData.period || ''} onChange={(e) => handleChange('period', e.target.value)} className="w-full p-2 border border-slate-300 rounded-lg text-sm bg-white">
                                            <option value="">-- Select Period --</option>
                                            {periods.map(p => <option key={p} value={p}>{p}</option>)}
                                        </select>
                                    </div>
                                )}
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1">Issuing Authority / Officer</label>
                                    <input disabled={!canEdit} type="text" value={formData.issuingAuthority || ''} onChange={(e) => handleChange('issuingAuthority', e.target.value)} className="w-full p-2 border border-slate-300 rounded-lg text-sm" placeholder="e.g. STO Ward 5" />
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1">Legacy Linked Case ID</label>
                                    <input disabled={!canEdit} type="text" value={formData.linkedCaseId || ''} onChange={(e) => handleChange('linkedCaseId', e.target.value)} className="w-full p-2 border border-slate-300 rounded-lg text-sm" placeholder="Manual legacy link string" />
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1">Budgeted Hours</label>
                                    <input disabled={!canEdit} type="number" step="0.5" value={formData.budgetedHours || ''} onChange={(e) => handleChange('budgetedHours', parseFloat(e.target.value))} className="w-full p-2 border border-slate-300 rounded-lg text-sm" placeholder="Estimated hours" />
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Sticky Floating Footer */}
            {canEdit && (
                <div className="fixed bottom-0 left-0 right-0 lg:left-64 bg-white/90 backdrop-blur-md border-t border-slate-200 p-4 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] z-50 transform transition-transform duration-300 flex justify-between items-center">
                    <div className="flex items-center gap-3">
                        {/* Auto-save status indicator */}
                        {!isNew && (
                            <div className="flex items-center gap-2 text-sm font-medium mr-4">
                                {saveStatus === 'saving' ? (
                                    <span className="text-slate-500 flex items-center gap-1.5 bg-slate-100 px-3 py-1.5 rounded-full"><Loader2 size={14} className="animate-spin" /> Saving...</span>
                                ) : saveStatus === 'saved' ? (
                                    <span className="text-green-600 flex items-center gap-1.5 bg-green-50 px-3 py-1.5 rounded-full"><CheckCircle size={14} /> Saved</span>
                                ) : saveStatus === 'error' ? (
                                    <span className="text-red-600 flex items-center gap-1.5 bg-red-50 px-3 py-1.5 rounded-full"><RefreshCw size={14} /> Save Failed</span>
                                ) : null}
                            </div>
                        )}
                    </div>

                    <div className="flex gap-3">
                        <button onClick={() => navigate('/notices')} className="px-5 py-2.5 text-slate-600 font-bold hover:bg-slate-100 rounded-lg transition-colors">
                            Cancel
                        </button>
                        <button onClick={handleManualSave} className="flex items-center gap-2 bg-blue-600 text-white px-8 py-2.5 rounded-lg hover:bg-blue-700 shadow-lg shadow-blue-600/20 font-bold transition-all transform hover:scale-[1.02] active:scale-[0.98]">
                            <Save size={18} /> {isNew ? 'Create Notice' : 'Force Save'}
                        </button>
                    </div>
                </div>
            )}

            {/* Taxpayer Quick Add Modal */}
            {showTaxpayerModal && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95">
                        <div className="px-5 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                            <h3 className="font-bold text-slate-800 flex items-center gap-2">
                                <Building size={16} className="text-blue-600" />
                                Quick Add Client
                            </h3>
                            <button onClick={() => setShowTaxpayerModal(false)} className="text-slate-400 hover:text-slate-600"><X size={18} /></button>
                        </div>
                        <div className="p-5 space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase">GSTIN <span className="text-red-500">*</span></label>
                                <input type="text" autoFocus value={taxpayerForm.gstin} onChange={(e) => setTaxpayerForm({ ...taxpayerForm, gstin: e.target.value.toUpperCase() })} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none font-mono uppercase" placeholder="15 Digit GSTIN" maxLength={15} />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase">Trade Name <span className="text-red-500">*</span></label>
                                <input type="text" value={taxpayerForm.tradeName} onChange={(e) => setTaxpayerForm({ ...taxpayerForm, tradeName: e.target.value })} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none" placeholder="Business Name" />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase">Legal Name</label>
                                <input type="text" value={taxpayerForm.legalName} onChange={(e) => setTaxpayerForm({ ...taxpayerForm, legalName: e.target.value })} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none" placeholder="Same as Trade Name if blank" />
                            </div>
                        </div>
                        <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
                            <button onClick={() => setShowTaxpayerModal(false)} className="px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-200 rounded-lg transition-colors">Cancel</button>
                            <button onClick={handleSaveTaxpayer} className="px-4 py-2 text-sm font-bold bg-blue-600 text-white hover:bg-blue-700 rounded-lg transition-colors shadow-sm">Save Client</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Reference Editor Popover / Modal */}
            {showRefModal && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95">
                        <div className="px-5 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                            <h3 className="font-bold text-slate-800 flex items-center gap-2">
                                <History size={16} className="text-blue-600" />
                                {editingRefIndex !== null ? 'Edit Reference' : 'Add Reference'}
                            </h3>
                            <button onClick={() => setShowRefModal(false)} className="text-slate-400 hover:text-slate-600"><X size={18} /></button>
                        </div>
                        <div className="p-5 space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase">Reference Number <span className="text-red-500">*</span></label>
                                <input type="text" autoFocus value={refForm.refNo} onChange={(e) => setRefForm({ ...refForm, refNo: e.target.value })} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none font-mono" placeholder="e.g. SCN/2021/..." />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-600 mb-1 uppercase">Date <span className="text-red-500">*</span></label>
                                    <input type="date" value={refForm.date} onChange={(e) => setRefForm({ ...refForm, date: e.target.value })} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-600 mb-1 uppercase">Type</label>
                                    <select value={refForm.type} onChange={(e) => setRefForm({ ...refForm, type: e.target.value as any })} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white">
                                        <option value="Notice">Notice</option>
                                        <option value="Order">Order</option>
                                        <option value="Appeal">Appeal</option>
                                    </select>
                                </div>
                            </div>
                        </div>
                        <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
                            <button onClick={() => setShowRefModal(false)} className="px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-200 rounded-lg transition-colors">Cancel</button>
                            <button onClick={handleSaveReference} className="px-4 py-2 text-sm font-bold bg-blue-600 text-white hover:bg-blue-700 rounded-lg transition-colors shadow-sm">{editingRefIndex !== null ? 'Update' : 'Add'}</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default OverviewTab;
