
import React, { useState, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { Notice, NoticeStatus, RiskLevel, UserRole, NoticeReference } from '../types';
import { Plus, Search, Filter, Calendar, AlertCircle, X, Trash2, Upload, FileSpreadsheet, Download, Layers, Paperclip, UploadCloud, FolderOpen, Split, ChevronDown, ChevronRight, Briefcase, UserPlus, CheckCircle, FileText, Gavel, ShieldAlert, CheckSquare, ArrowRight, Receipt, LayoutGrid, List as ListIcon, MoreHorizontal, ArrowUpDown, ChevronUp, RefreshCw, Save, Wand2, HelpCircle } from 'lucide-react';
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { formatDate, parseExcelDate, formatCurrency } from '../utils/formatting';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import KanbanBoard from '../components/KanbanBoard';
import ColumnPicker, { type ColumnDef } from '../components/ColumnPicker';
import { SkeletonRow } from '../components/SkeletonLoader';
import useTablePrefs from '../hooks/useTablePrefs';

import CalendarView from './CalendarView';

const NoticeList: React.FC = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const [searchParams, setSearchParams] = useSearchParams();
    const { user, checkPermission } = useAuth();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const bulkUploadRef = useRef<HTMLInputElement>(null);

    // ── Filters initialised from URL search params (survives refresh + bookmarkable) ──
    const [activeTab, setActiveTab] = useState<'all' | 'proceedings' | 'orders' | 'rectification' | 'closed'>(
        (searchParams.get('tab') as any) || 'all'
    );
    const [viewMode, setViewMode] = useState<'list' | 'board' | 'calendar'>('list');
    const [showAdvanced, setShowAdvanced] = useState(
        !!(searchParams.get('defectType') || searchParams.get('status') || searchParams.get('riskLevel') || searchParams.get('assignedTo'))
    );
    const [showContestableOnly, setShowContestableOnly] = useState(searchParams.get('contestable') === '1');
    const [showImportModal, setShowImportModal] = useState(false);
    const [showBulkDefectModal, setShowBulkDefectModal] = useState(false);
    const [importType, setImportType] = useState<'notice' | 'defect' | 'payment'>('notice');
    const [isBulkUploading, setIsBulkUploading] = useState(false);

    // Bulk Defect Update State
    const [defectSearchTerm, setDefectSearchTerm] = useState('');
    const [matchingDefectCount, setMatchingDefectCount] = useState(0);
    const [targetField, setTargetField] = useState<'defectType' | 'section' | 'status'>('defectType');
    const [newValue, setNewValue] = useState('');
    const [isUpdatingDefects, setIsUpdatingDefects] = useState(false);

    // Filter State — sourced from URL params
    const [textSearch, setTextSearch] = useState(searchParams.get('gstin') || searchParams.get('q') || '');
    const [selectedStatuses, setSelectedStatuses] = useState<string[]>(searchParams.get('status') ? [searchParams.get('status')!] : []);
    const [selectedRisks, setSelectedRisks] = useState<string[]>(searchParams.get('riskLevel') ? [searchParams.get('riskLevel')!] : []);
    const [dateType, setDateType] = useState<'issue' | 'due'>('due');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [assignedTo, setAssignedTo] = useState(searchParams.get('assignedTo') || '');

    const [selectedSection, setSelectedSection] = useState('');
    const [selectedDefectType, setSelectedDefectType] = useState(searchParams.get('defectType') || '');
    const [selectedCaseType, setSelectedCaseType] = useState(searchParams.get('caseType') || '');

    // Sort State
    const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(null);

    const [groupBy, setGroupBy] = useState<'none' | 'noticeType' | 'arn' | 'caseType'>('none');
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [expandedGroups, setExpandedGroups] = useState<string[]>([]); // For hierarchical view


    // ── Dynamic column visibility (improvement #6) ──────────────────────────
    const NOTICE_COLUMNS: ColumnDef[] = [
        { key: 'gstin', label: 'GSTIN / Trade Name', required: true },
        { key: 'arn', label: 'ARN / Notice No.', required: true },
        { key: 'noticeType', label: 'Type' },
        { key: 'period', label: 'Period' },
        { key: 'dueDate', label: 'Due Date' },
        { key: 'status', label: 'Status', required: true },
        { key: 'riskLevel', label: 'Risk' },
        { key: 'assignedTo', label: 'Assigned To' },
        { key: 'demandAmount', label: 'Demand' },
        { key: 'caseType', label: 'Case Track' },
        { key: 'actions', label: 'Actions', required: true },
    ];
    const { visible: visibleCols, toggle: toggleCol, reset: resetCols } = useTablePrefs(
        'noticeList',
        NOTICE_COLUMNS.map(c => c.key)
    );

    const users = useLiveQuery(() => db.users.filter(u => u.isActive === true).toArray());
    const taxpayers = useLiveQuery(() => db.taxpayers.toArray()) || [];
    const configStatuses = useLiveQuery(() => db.appConfig.get({ key: 'notice_statuses' }));
    const configDefectTypes = useLiveQuery(() => db.appConfig.get({ key: 'defect_types' }));
    const configCaseTracks = useLiveQuery(() => db.appConfig.get({ key: 'case_tracks' }));
    const workflowStages = useLiveQuery(() => db.appConfig.get({ key: 'workflow_stages' }));

    const statusOptions = configStatuses?.value || Object.values(NoticeStatus);
    const defectTypeOptions = configDefectTypes?.value || [];
    const caseTypeOptions = (configCaseTracks?.value || []).map((t: any) => t.name);

    // Effect to count matching defects for Bulk Tool
    React.useEffect(() => {
        const countMatches = async () => {
            if (!defectSearchTerm.trim()) {
                setMatchingDefectCount(0);
                return;
            }
            const count = await db.defects
                .filter(d => (d.description || '').toLowerCase().includes(defectSearchTerm.toLowerCase()))
                .count();
            setMatchingDefectCount(count);
        };
        const debounce = setTimeout(countMatches, 500);
        return () => clearTimeout(debounce);
    }, [defectSearchTerm]);

    // Define Tab Logic constants
    const ORDER_KEYWORDS = ['Order', 'DRC-07', 'ASMT-13', 'Appeal'];
    const RECTIFICATION_KEYWORDS = ['Rectification'];
    const CLOSED_KEYWORDS = ['Closed', 'Dropped', 'Waived'];

    // Raw notices for tab count badges
    const allNoticesRaw = useLiveQuery(() => db.notices.toArray()) || [];
    const tabCounts = React.useMemo(() => {
        const all = allNoticesRaw.length;
        const closed = allNoticesRaw.filter(n => CLOSED_KEYWORDS.some(k => (n.status || '').includes(k))).length;
        const orders = allNoticesRaw.filter(n => ORDER_KEYWORDS.some(k => (n.noticeType || '').includes(k) || (n.status || '').includes(k)) && !(n.status || '').includes('Closed')).length;
        const rect = allNoticesRaw.filter(n => RECTIFICATION_KEYWORDS.some(k => (n.status || '').includes(k) || (n.caseType || '').includes(k)) && !(n.status || '').includes('Closed')).length;
        const proceedings = all - orders - rect - closed;
        return { all, proceedings, orders, rectification: rect, closed };
    }, [allNoticesRaw]);

    const notices = useLiveQuery(async () => {
        let collection = db.notices.toCollection();
        let result = await collection.toArray();

        // TAB FILTERING
        if (showContestableOnly) {
            // Contestable: Is an Order, Not Closed, Not already appealed/rectified
            const contestConfig = await db.appConfig.get({ key: 'contest_excluded_statuses' });
            const CONTESTED_STATUSES = contestConfig?.value || ['Appeal Filed', 'Rectification Filed', 'Closed', 'Paid', 'Waived'];
            result = result.filter(n =>
                ORDER_KEYWORDS.some(k => (n.noticeType || '').includes(k) || (n.status || '').includes(k)) &&
                !CONTESTED_STATUSES.includes(n.status)
            );
        } else if (activeTab === 'all') {
            // No tab filtering — show everything
        } else if (activeTab === 'proceedings') {
            result = result.filter(n => {
                const isOrder = ORDER_KEYWORDS.some(k => (n.noticeType || '').includes(k) || (n.status || '').includes(k));
                const isRect = RECTIFICATION_KEYWORDS.some(k => (n.status || '').includes(k) || (n.caseType || '').includes(k));
                const isClosed = CLOSED_KEYWORDS.some(k => (n.status || '').includes(k));
                return !isOrder && !isRect && !isClosed;
            });
        } else if (activeTab === 'orders') {
            result = result.filter(n => ORDER_KEYWORDS.some(k => (n.noticeType || '').includes(k) || (n.status || '').includes(k)) && !(n.status || '').includes('Closed'));
        } else if (activeTab === 'rectification') {
            result = result.filter(n => RECTIFICATION_KEYWORDS.some(k => (n.status || '').includes(k) || (n.caseType || '').includes(k)) && !(n.status || '').includes('Closed'));
        } else if (activeTab === 'closed') {
            result = result.filter(n => CLOSED_KEYWORDS.some(k => (n.status || '').includes(k)));
        }

        if (textSearch) {
            const lower = textSearch.toLowerCase();
            // Also search taxpayer name - SAFE SEARCH IMPLEMENTED
            const taxpayerGstins = taxpayers
                .filter(t => (t.tradeName || '').toLowerCase().includes(lower))
                .map(t => t.gstin);

            result = result.filter(n =>
                (n.noticeNumber || '').toLowerCase().includes(lower) ||
                (n.gstin || '').toLowerCase().includes(lower) ||
                (n.section || '').toLowerCase().includes(lower) ||
                (n.arn && n.arn.toLowerCase().includes(lower)) ||
                taxpayerGstins.includes(n.gstin)
            );
        }


        // --- URL PARAM FILTERING (MISSING FIELDS & INCHARGE) ---
        const missingField = searchParams.get('missingField');
        if (missingField === 'arn') {
            result = result.filter(n => (!n.arn || n.arn.trim() === '') && n.status !== 'Closed');
        } else if (missingField === 'assignedTo') {
            result = result.filter(n => !n.assignedTo && n.status !== 'Closed');
        }
        const inchargeName = searchParams.get('incharge');
        if (inchargeName) {
            const validGstins = taxpayers.filter(t => (t.incharge || 'Unassigned') === inchargeName).map(t => t.gstin);
            result = result.filter(n => validGstins.includes(n.gstin));
        }

        if (selectedStatuses.length > 0) result = result.filter(n => selectedStatuses.includes(n.status));
        if (selectedRisks.length > 0) result = result.filter(n => selectedRisks.includes(n.riskLevel));

        if (assignedTo) {
            if (assignedTo === 'Unassigned') {
                result = result.filter(n => !n.assignedTo || n.assignedTo === '');
            } else {
                result = result.filter(n => n.assignedTo === assignedTo);
            }
        }

        if (selectedSection) result = result.filter(n => n.section === selectedSection);
        if (dateFrom) result = result.filter(n => (dateType === 'due' ? n.dueDate : n.dateOfIssue) >= dateFrom);
        if (dateTo) result = result.filter(n => (dateType === 'due' ? n.dueDate : n.dateOfIssue) <= dateTo);
        if (selectedCaseType) result = result.filter(n => n.caseType === selectedCaseType);

        if (selectedDefectType) {
            const matchingDefects = await db.defects.where('defectType').equals(selectedDefectType).toArray();
            const noticeIdsWithDefect = new Set(matchingDefects.map(d => d.noticeId));
            result = result.filter(n => noticeIdsWithDefect.has(n.id!));
        }

        // SORTING LOGIC
        if (sortConfig) {
            result.sort((a, b) => {
                let valA: any = a[sortConfig.key as keyof Notice];
                let valB: any = b[sortConfig.key as keyof Notice];

                // Handle Taxpayer Sort
                if (sortConfig.key === 'tradeName') {
                    valA = taxpayers.find(t => t.gstin === a.gstin)?.tradeName || '';
                    valB = taxpayers.find(t => t.gstin === b.gstin)?.tradeName || '';
                }
                // Handle Date Sort
                if (sortConfig.key === 'date') {
                    valA = dateType === 'due' ? a.dueDate : a.dateOfIssue;
                    valB = dateType === 'due' ? b.dueDate : b.dateOfIssue;
                }

                // Safe String Comparison
                if (typeof valA === 'string') valA = (valA || '').toLowerCase();
                if (typeof valB === 'string') valB = (valB || '').toLowerCase();

                // Handle nulls gracefully
                if (valA === undefined || valA === null) valA = '';
                if (valB === undefined || valB === null) valB = '';

                if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
                if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
                return 0;
            });
        } else {
            // Default Sort: Due Date Descending
            result.sort((a, b) => new Date(b.dueDate).getTime() - new Date(a.dueDate).getTime());
        }

        return result;
    }, [activeTab, textSearch, selectedStatuses, selectedRisks, assignedTo, dateFrom, dateTo, dateType, selectedSection, selectedDefectType, selectedCaseType, taxpayers, sortConfig, showContestableOnly]);

    const handleSort = (key: string) => {
        setSortConfig(current => {
            if (current?.key === key && current.direction === 'asc') {
                return { key, direction: 'desc' };
            }
            return { key, direction: 'asc' };
        });
    };

    const SortIcon = ({ column }: { column: string }) => {
        if (sortConfig?.key !== column) return <ArrowUpDown size={12} className="opacity-30 ml-1 inline" />;
        return sortConfig.direction === 'asc' ? <ChevronUp size={12} className="ml-1 inline" /> : <ChevronDown size={12} className="ml-1 inline" />;
    };

    // Actions
    const handleTransition = async (id: number, type: 'Order' | 'Rectification' | 'Closed') => {
        const timestamp = new Date().toISOString();
        if (type === 'Order') {
            if (confirm('Convert this notice to an Order? This will change status to "Order Passed" and move it to the Orders tab.')) {
                await db.notices.update(id, { status: 'Order Passed', noticeType: 'DRC-07' });
                await db.auditLogs.add({ entityType: 'Notice', entityId: id, action: 'Update', timestamp, user: user?.username || 'System', details: 'Notice converted to Order' });
            }
        } else if (type === 'Rectification') {
            if (confirm('Move to Rectification? This will change status to "Rectification Filed".')) {
                await db.notices.update(id, { status: 'Rectification Filed' });
                await db.auditLogs.add({ entityType: 'Notice', entityId: id, action: 'Update', timestamp, user: user?.username || 'System', details: 'Notice moved to Rectification' });
            }
        } else if (type === 'Closed') {
            if (confirm('Close/Waive this notice?')) {
                await db.notices.update(id, { status: 'Closed' });
                await db.auditLogs.add({ entityType: 'Notice', entityId: id, action: 'StatusChange', timestamp, user: user?.username || 'System', details: 'Notice Closed/Waived' });
            }
        }
    };

    const handleGenerateInvoice = () => {
        if (selectedIds.length === 0 || !notices) return;

        const selectedNotices = notices.filter(n => selectedIds.includes(n.id!));
        const firstGstin = selectedNotices[0]?.gstin;

        // Validation: All must belong to same GSTIN
        const isConsistent = selectedNotices.every(n => n.gstin === firstGstin);

        if (!isConsistent) {
            alert("Cannot generate a combined invoice for different clients. Please select notices belonging to the same Taxpayer (GSTIN).");
            return;
        }

        navigate('/billing', { state: { createFromNotices: selectedNotices } });
    };

    const handleDelete = async (id: number) => {
        if (confirm('Are you sure you want to delete this notice?')) {
            await db.notices.delete(id);
            await db.defects.where('noticeId').equals(id).delete();
            await db.payments.where('noticeId').equals(id).delete();
            await db.auditLogs.add({
                entityType: 'Notice', entityId: id, action: 'Delete', timestamp: new Date().toISOString(), user: user?.username || 'System', details: `Deleted notice`
            });
        }
    };

    const handleBulkDelete = async () => {
        if (confirm(`Delete ${selectedIds.length} notices?`)) {
            for (const nid of selectedIds) {
                await db.notices.delete(nid);
                await db.defects.where('noticeId').equals(nid).delete();
                await db.payments.where('noticeId').equals(nid).delete();
            }
            setSelectedIds([]);
        }
    };

    const handleBulkStatusChange = async (newStatus: string) => {
        if (confirm(`Change status of ${selectedIds.length} notices to "${newStatus}"?`)) {
            const timestamp = new Date().toISOString();
            for (const id of selectedIds) {
                await db.notices.update(id, { status: newStatus });
                await db.auditLogs.add({ entityType: 'Notice', entityId: id, action: 'StatusChange', timestamp, user: user?.username || 'System', details: `Bulk status change to '${newStatus}'` });
            }
            setSelectedIds([]);
        }
    };

    const handleBulkAssign = async (username: string) => {
        const label = username === '' ? 'Unassigned' : users?.find(u => u.username === username)?.fullName || username;
        if (confirm(`Assign ${selectedIds.length} notices to ${label}?`)) {
            const timestamp = new Date().toISOString();
            for (const id of selectedIds) {
                await db.notices.update(id, { assignedTo: username });
                await db.auditLogs.add({
                    entityType: 'Notice', entityId: id, action: 'Update', timestamp,
                    user: user?.username || 'System', details: `Bulk assignment to ${label}`
                });
            }
            setSelectedIds([]);
        }
    };

    const handleBulkUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;
        setIsBulkUploading(true);
        try {
            const timestamp = new Date().toISOString();
            for (const noticeId of selectedIds) {
                for (let i = 0; i < files.length; i++) {
                    const file = files[i];
                    const arrayBuffer = await file.arrayBuffer();
                    await db.documents.add({
                        noticeId: noticeId, fileName: file.name, fileType: file.type, size: file.size, uploadDate: timestamp, category: 'Other',
                        fileData: new Blob([new Uint8Array(arrayBuffer)], { type: file.type })
                    });
                }
            }
            alert('Files attached successfully.');
        } catch (error) { alert("Error during bulk upload."); }
        finally { setIsBulkUploading(false); if (bulkUploadRef.current) bulkUploadRef.current.value = ''; setSelectedIds([]); }
    };

    const handleBulkDefectUpdate = async () => {
        if (!defectSearchTerm) { alert('Please enter a description search term.'); return; }
        if (!newValue) { alert('Please enter the new value.'); return; }

        const confirmMsg = `Are you sure you want to update ${matchingDefectCount} matching defects?\n\nOperation: Change ${targetField} to '${newValue}'\nCondition: Description contains '${defectSearchTerm}'`;
        if (!confirm(confirmMsg)) return;

        setIsUpdatingDefects(true);
        try {
            const defectsToUpdate = await db.defects
                .filter(d => (d.description || '').toLowerCase().includes(defectSearchTerm.toLowerCase()))
                .toArray();

            let count = 0;
            for (const d of defectsToUpdate) {
                const updates: any = {};
                if (targetField === 'status' && newValue === 'Waived') {
                    updates.status = 'Waived';
                    updates.waiverDate = new Date().toISOString().split('T')[0];
                    updates.waiverReason = 'Bulk Waiver';
                } else {
                    updates[targetField] = newValue;
                }
                await db.defects.update(d.id!, updates);
                count++;
            }

            await db.auditLogs.add({
                entityType: 'System', entityId: 'BULK_DEFECT', action: 'Update', timestamp: new Date().toISOString(),
                user: user?.username || 'System',
                details: `Bulk Updated ${count} defects. Set ${targetField}='${newValue}' where desc contains '${defectSearchTerm}'`
            });

            alert(`Successfully updated ${count} defects.`);
            setDefectSearchTerm('');
            setNewValue('');
            setMatchingDefectCount(0);
            setShowBulkDefectModal(false);
        } catch (error) {
            console.error(error);
            alert('Error during bulk update.');
        } finally {
            setIsUpdatingDefects(false);
        }
    };

    const handleExportToExcel = async () => {
        if (!notices || notices.length === 0) {
            alert('No notices to export under current filters.');
            return;
        }

        const dataToExport = notices.map(n => {
            const taxpayer = taxpayers?.find(t => t.gstin === n.gstin);
            const assignedUser = users?.find(u => u.username === n.assignedTo);
            return {
                InternalID: n.id,
                GSTIN: n.gstin,
                TradeName: taxpayer?.tradeName || 'Unknown',
                NoticeNo_ARN: n.arn || n.noticeNumber,
                NoticeType: n.noticeType,
                CaseTrack: n.caseType,
                Section: n.section,
                Period: n.period,
                DateOfIssue: n.dateOfIssue,
                DueDate: n.dueDate,
                DemandAmount: n.demandAmount,
                Status: n.status,
                AssignedTo: assignedUser?.fullName || n.assignedTo || 'Unassigned',
                RiskLevel: n.riskLevel,
                LastChecked: n.lastCheckedDate
            };
        });

        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Notices');

        // Add headers based on keys
        if (dataToExport.length > 0) {
            worksheet.columns = Object.keys(dataToExport[0]).map(key => ({ header: key, key: key, width: 20 }));
            worksheet.addRows(dataToExport);

            // Style headers
            worksheet.getRow(1).eachCell((cell) => {
                cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
                cell.fill = {
                    type: 'pattern',
                    pattern: 'solid',
                    fgColor: { argb: 'FF1E3A8A' } // Tailwind blue-900
                };
            });
            worksheet.views = [{ state: 'frozen', xSplit: 0, ySplit: 1 }];
        }

        const dateStr = new Date().toISOString().split('T')[0];
        const buffer = await workbook.xlsx.writeBuffer();
        saveAs(new Blob([buffer]), `GST_Notices_Export_${dateStr}.xlsx`);
    };

    const toggleSelection = (list: string[], item: string, setter: (val: string[]) => void) => {
        list.includes(item) ? setter(list.filter(i => i !== item)) : setter([...list, item]);
    };
    const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.checked && notices) setSelectedIds(notices.map(n => n.id!)); else setSelectedIds([]);
    };
    const handleRowSelect = (id: number) => {
        selectedIds.includes(id) ? setSelectedIds(selectedIds.filter(sid => sid !== id)) : setSelectedIds([...selectedIds, id]);
    };

    const toggleExpand = (id: string) => {
        setExpandedGroups(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
    };

    // Grouping Logic
    const groupedNotices = (): Record<string, Notice[]> => {
        if (!notices) return {};
        if (groupBy === 'none') return { 'All Notices': notices };
        return notices.reduce((acc, notice) => {
            let key = 'All';
            if (groupBy === 'noticeType') key = notice.noticeType || 'Other';
            else if (groupBy === 'arn') key = notice.arn || 'No Case ID';
            else if (groupBy === 'caseType') key = notice.caseType || 'Uncategorized';

            if (!acc[key]) acc[key] = []; acc[key].push(notice); return acc;
        }, {} as Record<string, Notice[]>);
    };

    const groupedByTrackAndCase = () => {
        if (!notices) return {};
        // Group 1: Case Type (Track)
        const byTrack = notices.reduce((acc, notice) => {
            const track = notice.caseType || 'Uncategorized';
            if (!acc[track]) acc[track] = {};

            // Group 2: ARN (Case ID)
            const arn = notice.arn || 'No Case ID';
            if (!acc[track][arn]) acc[track][arn] = [];

            acc[track][arn].push(notice);
            return acc;
        }, {} as Record<string, Record<string, Notice[]>>);
        return byTrack;
    };

    const groupedByStatusForKanban = () => {
        if (!notices) return {};

        // Determine columns based on Workflow Stages + current statuses in data
        const stages = workflowStages?.value?.map((s: any) => s.name) || statusOptions;

        // Initialize with empty arrays
        const columns: Record<string, Notice[]> = {};
        stages.forEach((s: string) => columns[s] = []);

        // Populate
        notices.forEach(n => {
            if (!columns[n.status]) {
                // Handle statuses not in workflow config by grouping them in 'Other' or creating dynamic columns
                if (!columns['Other']) columns['Other'] = [];
                columns['Other'].push(n);
            } else {
                columns[n.status].push(n);
            }
        });
        return columns;
    };

    const getGroupSummary = (groupNotices: Notice[]) => {
        if (groupBy !== 'arn') return null;
        const firstNotice = groupNotices[0];
        if (!firstNotice) return null;
        const taxpayer = taxpayers.find(t => t.gstin === firstNotice.gstin);
        const clientName = taxpayer ? taxpayer.tradeName : firstNotice.gstin;
        const totalDemand = groupNotices.reduce((acc, n) => acc + (n.demandAmount || 0), 0);
        const statusCounts = groupNotices.reduce((acc, n) => { acc[n.status] = (acc[n.status] || 0) + 1; return acc; }, {} as Record<string, number>);
        const statusSummary = Object.entries(statusCounts).map(([status, count]) => `${status} (${count})`).join(', ');
        return { clientName, totalDemand, statusSummary };
    };

    const clearFilters = () => {
        setTextSearch(''); setSelectedStatuses([]); setSelectedRisks([]); setDateFrom('');
        setDateTo(''); setAssignedTo(''); setSelectedSection(''); setSelectedDefectType(''); setSelectedCaseType('');
        setShowContestableOnly(false);
    };

    // --- DOWNLOAD TEMPLATE ---
    const downloadTemplate = async () => {
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Template');

        // Fetch config for drop-downs
        const statusConfig = await db.appConfig.get({ key: 'notice_statuses' });
        const tracksConfig = await db.appConfig.get({ key: 'case_tracks' });
        const rolesConfig = await db.appConfig.get({ key: 'user_roles' });

        const statuses = statusConfig?.value || ['Received', 'Assigned', 'Drafting', 'Filed', 'Hearing', 'Closed', 'Appeal'];
        const tracks = tracksConfig?.value ? tracksConfig.value.map((t: any) => t.name) : ['General'];
        const riskLevels = ['High', 'Medium', 'Low', 'Critical'];

        const userList = await db.users.toArray();
        const usernames = userList.length > 0 ? userList.map(u => u.username) : ['admin'];

        // Define columns
        worksheet.columns = [
            { header: 'gstin', key: 'gstin', width: 20 },
            { header: 'arn', key: 'arn', width: 20 },
            { header: 'noticeNumber', key: 'noticeNumber', width: 25 },
            { header: 'noticeType', key: 'noticeType', width: 20 },
            { header: 'caseType', key: 'caseType', width: 25 },
            { header: 'section', key: 'section', width: 15 },
            { header: 'period', key: 'period', width: 15 },
            { header: 'dateOfIssue', key: 'dateOfIssue', width: 15 },
            { header: 'dueDate', key: 'dueDate', width: 15 },
            { header: 'riskLevel', key: 'riskLevel', width: 15 },
            { header: 'status', key: 'status', width: 20 },
            { header: 'assignedTo', key: 'assignedTo', width: 15 },
            { header: 'budgetedHours', key: 'budgetedHours', width: 15 },
            { header: 'additionalReferences', key: 'additionalReferences', width: 30 }
        ];

        // Style the header row
        worksheet.getRow(1).eachCell((cell) => {
            cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            cell.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: 'FF1E3A8A' } // Tailwind blue-900
            };
        });

        // Freeze header
        worksheet.views = [{ state: 'frozen', xSplit: 0, ySplit: 1 }];

        // Add dummy data for example
        worksheet.addRow({
            gstin: "27ABCDE1234F1Z5", arn: "AD2704230001234", noticeNumber: "DIN2023101055", noticeType: "ASMT-10",
            caseType: "Assessment Proceedings", section: "Section 61", period: "FY 2021-22", dateOfIssue: "01-Oct-2023",
            dueDate: "01-Nov-2023", riskLevel: "High", status: "Received", assignedTo: usernames[0] || "admin",
            budgetedHours: "5.0", additionalReferences: ""
        });
        worksheet.addRow({
            gstin: "27ABCDE1234F1Z5", arn: "AD2704230001234", noticeNumber: "DIN2023121099", noticeType: "DRC-01",
            caseType: "Assessment Proceedings", section: "Section 73", period: "FY 2021-22", dateOfIssue: "15-Dec-2023",
            dueDate: "15-Jan-2024", riskLevel: "Critical", status: "Received", assignedTo: usernames[0] || "admin",
            budgetedHours: "8.0", additionalReferences: "DIN2023101055|2023-10-01|ASMT-10"
        });

        // Add Data Validations to specific columns (limit to first 1000 rows)
        for (let i = 2; i <= 1000; i++) {
            worksheet.getCell(`E${i}`).dataValidation = {
                type: 'list', allowBlank: true, formulae: [`"${tracks.join(',')}"`]
            };
            worksheet.getCell(`J${i}`).dataValidation = {
                type: 'list', allowBlank: true, formulae: [`"${riskLevels.join(',')}"`]
            };
            worksheet.getCell(`K${i}`).dataValidation = {
                type: 'list', allowBlank: true, formulae: [`"${statuses.join(',')}"`]
            };
            worksheet.getCell(`L${i}`).dataValidation = {
                type: 'list', allowBlank: true, formulae: [`"${usernames.join(',')}"`]
            };
        }

        const buffer = await workbook.xlsx.writeBuffer();
        saveAs(new Blob([buffer]), "Notices_Import_Template.xlsx");
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (evt) => {
            try {
                const buffer = evt.target?.result as ArrayBuffer;
                const workbook = new ExcelJS.Workbook();
                await workbook.xlsx.load(buffer);
                const worksheet = workbook.worksheets[0];

                // Read headers
                const headers: string[] = [];
                worksheet.getRow(1).eachCell((cell, colNumber) => {
                    headers[colNumber] = cell.value?.toString() || '';
                });

                // Parse rows into JSON objects
                const data: any[] = [];
                worksheet.eachRow((row, rowNumber) => {
                    if (rowNumber === 1) return; // skip header
                    const rowData: any = {};
                    row.eachCell((cell, colNumber) => {
                        rowData[headers[colNumber]] = cell.value;
                    });
                    data.push(rowData);
                });

                let count = 0;
                let skipped = 0;
                const timestamp = new Date().toISOString();

                if (importType === 'notice') {
                    // --- PASS 1: Group rows by ARN, pick latest dateOfIssue as primary ---
                    // For rows without an ARN, treat each as its own case.
                    const helpers = {
                        parseDate: (d: any) => {
                            if (!d) return 0;
                            // Excel dates can be objects or strings
                            if (d instanceof Date) return d.getTime();
                            if (typeof d === 'string') return new Date(parseExcelDate(d)).getTime();
                            return 0;
                        }
                    };
                    const arnGroups: Record<string, any[]> = {}; // arn -> rows[]
                    const noArnRows: any[] = [];
                    for (const row of data) {
                        if (!row.gstin) continue;
                        const arn = String(row.arn || '').trim();
                        if (arn) {
                            if (!arnGroups[arn]) arnGroups[arn] = [];
                            arnGroups[arn].push(row);
                        } else {
                            noArnRows.push(row);
                        }
                    }

                    // For each ARN group: sort by dateOfIssue desc → latest = primary, rest = secondary
                    const arnGroupsSorted: Array<{ primary: any; secondaries: any[] }> = [];
                    for (const [, rows] of Object.entries(arnGroups)) {
                        rows.sort((a, b) => helpers.parseDate(b.dateOfIssue) - helpers.parseDate(a.dateOfIssue));
                        arnGroupsSorted.push({ primary: rows[0], secondaries: rows.slice(1) });
                    }

                    const parseRefs = (row: any): NoticeReference[] => {
                        const refs: NoticeReference[] = [];
                        if (row.additionalReferences && typeof row.additionalReferences === 'string') {
                            try {
                                row.additionalReferences.split(';').forEach((item: string) => {
                                    try {
                                        const parts = item.split('|').map((s: string) => s.trim());
                                        const [refNo, dateStr, type] = parts;
                                        if (refNo) refs.push({ refNo, date: parseExcelDate(dateStr || new Date().toISOString()), type: type || 'General' });
                                    } catch { /* skip */ }
                                });
                            } catch { /* skip */ }
                        }
                        return refs;
                    };

                    const formatDateVal = (val: any) => {
                        if (val instanceof Date) return val.toISOString().split('T')[0];
                        if (typeof val === 'string') return parseExcelDate(val);
                        return new Date().toISOString().split('T')[0];
                    }

                    // --- PASS 2: Insert/merge ---
                    // Process ARN groups
                    for (const { primary, secondaries } of arnGroupsSorted) {
                        try {
                            const arn = String(primary.arn || '').trim();
                            const primaryNoticeNum = String(primary.noticeNumber || '').trim();
                            if (!primaryNoticeNum) { skipped++; continue; }

                            // Check if this ARN already exists in DB
                            const existingByArn = arn ? await db.notices.where('arn').equals(arn).first() : undefined;

                            // Collect all secondary notice refs (older notices under same ARN)
                            const secondaryRefs: NoticeReference[] = secondaries
                                .filter(s => String(s.noticeNumber || '').trim())
                                .map(s => ({
                                    refNo: String(s.noticeNumber).trim(),
                                    date: formatDateVal(s.dateOfIssue),
                                    type: s.noticeType || 'Notice'
                                }));

                            if (existingByArn) {
                                // ARN already in DB → the primary here is the latest from this import
                                // Compare with DB record's dateOfIssue to decide if we update or merge
                                const existingDate = new Date(existingByArn.dateOfIssue).getTime();
                                const primaryDate = helpers.parseDate(primary.dateOfIssue);

                                if (primaryDate > existingDate) {
                                    // This import's primary is newer → it becomes the main case
                                    // Move the old DB notice number to additionalReferences
                                    const mergedRefs: NoticeReference[] = [
                                        ...(existingByArn.additionalReferences || []),
                                        { refNo: existingByArn.noticeNumber, date: existingByArn.dateOfIssue, type: existingByArn.noticeType },
                                        ...secondaryRefs,
                                        ...parseRefs(primary)
                                    ].filter((r, i, arr) => arr.findIndex(x => x.refNo === r.refNo) === i); // dedupe
                                    await db.notices.update(existingByArn.id!, {
                                        noticeNumber: primaryNoticeNum,
                                        noticeType: primary.noticeType || existingByArn.noticeType,
                                        dateOfIssue: formatDateVal(primary.dateOfIssue),
                                        dueDate: formatDateVal(primary.dueDate),
                                        riskLevel: (primary.riskLevel as RiskLevel) || existingByArn.riskLevel,
                                        status: primary.status || existingByArn.status,
                                        additionalReferences: mergedRefs
                                    });
                                } else {
                                    // Existing DB record is already the latest → just merge new notice numbers as refs
                                    const newRefs: NoticeReference[] = [
                                        ...(existingByArn.additionalReferences || []),
                                        ...secondaryRefs,
                                        ...parseRefs(primary)
                                    ].filter((r, i, arr) => arr.findIndex(x => x.refNo === r.refNo) === i);
                                    // Also add the import primary as a ref if it's not already primary
                                    if (existingByArn.noticeNumber !== primaryNoticeNum && !newRefs.find(r => r.refNo === primaryNoticeNum)) {
                                        newRefs.push({ refNo: primaryNoticeNum, date: formatDateVal(primary.dateOfIssue), type: primary.noticeType || 'Notice' });
                                    }
                                    await db.notices.update(existingByArn.id!, { additionalReferences: newRefs });
                                }
                                count++;
                            } else {
                                // New ARN → create fresh case record with latest notice as primary
                                await db.notices.add({
                                    gstin: String(primary.gstin || '').trim(),
                                    arn,
                                    noticeNumber: primaryNoticeNum,
                                    noticeType: primary.noticeType || 'General',
                                    caseType: primary.caseType || 'General',
                                    section: String(primary.section || '').trim(),
                                    period: String(primary.period || '').trim(),
                                    dateOfIssue: formatDateVal(primary.dateOfIssue),
                                    dueDate: formatDateVal(primary.dueDate),
                                    receivedDate: new Date().toISOString().split('T')[0],
                                    issuingAuthority: primary.issuingAuthority || 'Officer',
                                    demandAmount: 0,
                                    riskLevel: (primary.riskLevel as RiskLevel) || RiskLevel.MEDIUM,
                                    status: primary.status || NoticeStatus.RECEIVED,
                                    description: '',
                                    assignedTo: String(primary.assignedTo || '').trim(),
                                    budgetedHours: parseFloat(primary.budgetedHours) || 0,
                                    tags: [],
                                    lastCheckedDate: new Date().toISOString().split('T')[0],
                                    additionalReferences: [...secondaryRefs, ...parseRefs(primary)]
                                    // linkedCaseId intentionally NOT set — use UI to link different cases
                                });
                                count++;
                            }
                        } catch (rowError) {
                            console.error('Failed to import notice group:', primary, rowError);
                            skipped++;
                        }
                    }

                    // Process rows without ARN (each is its own independent case)
                    for (const row of noArnRows) {
                        try {
                            const noticeNum = String(row.noticeNumber || '').trim();
                            if (!noticeNum) { skipped++; continue; }
                            const existingByNum = await db.notices.where('noticeNumber').equals(noticeNum).first();
                            if (existingByNum) { skipped++; continue; }
                            await db.notices.add({
                                gstin: String(row.gstin || '').trim(),
                                arn: '',
                                noticeNumber: noticeNum,
                                noticeType: row.noticeType || 'General',
                                caseType: row.caseType || 'General',
                                section: String(row.section || '').trim(),
                                period: String(row.period || '').trim(),
                                dateOfIssue: formatDateVal(row.dateOfIssue),
                                dueDate: formatDateVal(row.dueDate),
                                receivedDate: new Date().toISOString().split('T')[0],
                                issuingAuthority: row.issuingAuthority || 'Officer',
                                demandAmount: 0,
                                riskLevel: (row.riskLevel as RiskLevel) || RiskLevel.MEDIUM,
                                status: row.status || NoticeStatus.RECEIVED,
                                description: '',
                                assignedTo: String(row.assignedTo || '').trim(),
                                budgetedHours: parseFloat(row.budgetedHours) || 0,
                                tags: [],
                                lastCheckedDate: new Date().toISOString().split('T')[0],
                                additionalReferences: parseRefs(row)
                            });
                            count++;
                        } catch (rowError) {
                            console.error('Failed to import notice (no ARN) row:', row, rowError);
                            skipped++;
                        }
                    }

                }

                if (count > 0) {
                    await db.auditLogs.add({
                        entityType: 'System', entityId: 'IMPORT', action: 'Create', timestamp,
                        user: user?.username || 'System', details: `Imported ${count} ${importType}s. Skipped ${skipped}.`
                    });
                }

                alert(`Import Successful.\nAdded: ${count}\nSkipped: ${skipped}`);
                setShowImportModal(false);
            } catch (error) {
                console.error(error);
                alert('Error processing file. Please ensure format matches template.');
            }
        };
        reader.readAsArrayBuffer(file);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const renderNoticeRow = (notice: Notice, showCheckbox: boolean = true) => {
        const assignedUser = users?.find(u => u.username === notice.assignedTo);
        const taxpayer = taxpayers?.find(t => t.gstin === notice.gstin);

        const lastUpdated = notice.lastCheckedDate ? new Date(notice.lastCheckedDate) : new Date(notice.dateOfIssue);
        const daysSinceUpdate = Math.floor(Math.abs(new Date().getTime() - lastUpdated.getTime()) / (1000 * 60 * 60 * 24));
        const isStale = daysSinceUpdate > 30 && !['Closed', 'Reply Filed', 'Appeal'].includes(notice.status);

        return (
            <tr key={notice.id} className={`cursor-pointer transition-colors ${selectedIds.includes(notice.id!) ? 'bg-blue-50/40' :
                isStale ? 'bg-yellow-50/60 hover:bg-yellow-100/60' :
                    'hover:bg-slate-50'
                }`} onClick={() => navigate(`/notices/${notice.id}`)}>
                {showCheckbox && (
                    <td className="px-4 py-4 w-12 text-center align-top pt-5" onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" checked={selectedIds.includes(notice.id!)} onChange={() => handleRowSelect(notice.id!)} className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4" />
                    </td>
                )}
                <td className="px-6 py-4 align-top w-20 pt-5"><div className={`w-3 h-3 mx-auto rounded-full ${notice.riskLevel === RiskLevel.CRITICAL ? 'bg-red-500 shadow-red-200 shadow-sm' : notice.riskLevel === RiskLevel.HIGH ? 'bg-orange-500' : notice.riskLevel === RiskLevel.MEDIUM ? 'bg-amber-400' : 'bg-green-500'}`} title={notice.riskLevel}></div></td>
                <td className="px-4 py-4 align-top">
                    <div className="font-bold text-slate-800 text-base flex flex-wrap gap-2 items-center">
                        {notice.arn || notice.noticeNumber}
                        {isStale && <span className="flex items-center gap-1 text-[10px] font-bold text-amber-600 bg-amber-100 px-1.5 py-0.5 rounded-md" title={`Not reviewed for ${daysSinceUpdate} days`}>⚠️ Stale</span>}
                    </div>
                    <div className="flex flex-wrap gap-1 mt-2">
                        <span className="px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px] border border-slate-200 font-medium whitespace-nowrap">{notice.noticeType || 'General'}</span>
                        <span className="px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px] border border-slate-200 whitespace-nowrap">{notice.section}</span>
                        <span className="px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px] border border-slate-200 whitespace-nowrap">{notice.period}</span>
                    </div>
                </td>
                <td className="px-4 py-4 align-top">
                    <div className="font-medium text-slate-700 text-sm">{taxpayer?.tradeName || 'Unknown Taxpayer'}</div>
                    <div className="text-slate-500 text-xs mt-0.5 font-mono">{notice.gstin}</div>
                </td>
                <td className="px-4 py-4 align-top whitespace-nowrap">
                    <div className="text-xs text-slate-500 mb-1">Issued: {formatDate(notice.dateOfIssue)}</div>
                    <div className={`flex items-center gap-1.5 font-medium text-sm ${new Date(notice.dueDate) < new Date() && notice.status !== 'Closed' ? 'text-red-600' : 'text-slate-700'}`}><Calendar size={14} /> {formatDate(notice.dueDate)}</div>
                </td>
                <td className="px-6 py-4 align-top"><span className={`px-3 py-1 rounded-full text-xs font-semibold border ${notice.status === 'Closed' ? 'bg-slate-100 text-slate-600 border-slate-200' : notice.status === 'Hearing Scheduled' ? 'bg-purple-50 text-purple-700 border-purple-200' : 'bg-blue-50 text-blue-600 border-blue-200'}`}>{notice.status}</span></td>
                <td className="px-6 py-4 align-top">{notice.assignedTo ? <span className="text-xs bg-slate-100 px-2 py-1 rounded text-slate-600 truncate max-w-[120px] block border border-slate-200 font-medium" title={assignedUser?.fullName}>{assignedUser?.fullName || notice.assignedTo}</span> : <span className="text-xs text-slate-400 italic">Unassigned</span>}</td>
                <td className="px-6 py-4 text-right align-top">
                    <div className="flex flex-col gap-2 items-end">
                        <button onClick={(e) => { e.stopPropagation(); navigate(`/notices/${notice.id}`); }} className="text-blue-600 hover:text-blue-800 text-xs font-semibold border border-blue-100 bg-blue-50 px-3 py-1.5 rounded-lg hover:bg-blue-100 transition-colors">Edit</button>
                        {activeTab === 'proceedings' && checkPermission('edit_notices') && (
                            <div className="flex gap-1">
                                <button onClick={(e) => { e.stopPropagation(); handleTransition(notice.id!, 'Order'); }} className="p-1.5 bg-white border border-purple-200 text-purple-600 rounded hover:bg-purple-50 text-[10px]" title="Convert to Order"><Gavel size={14} /></button>
                                <button onClick={(e) => { e.stopPropagation(); handleTransition(notice.id!, 'Rectification'); }} className="p-1.5 bg-white border border-orange-200 text-orange-600 rounded hover:bg-orange-50 text-[10px]" title="File Rectification"><ShieldAlert size={14} /></button>
                                <button onClick={(e) => { e.stopPropagation(); handleTransition(notice.id!, 'Closed'); }} className="p-1.5 bg-white border border-green-200 text-green-600 rounded hover:bg-green-50 text-[10px]" title="Close/Waive"><CheckSquare size={14} /></button>
                            </div>
                        )}
                        {checkPermission('delete_notices') && (
                            <button onClick={(e) => { e.stopPropagation(); handleDelete(notice.id!); }} className="text-red-500 hover:text-red-700 text-xs font-medium hover:underline">Delete</button>
                        )}
                    </div>
                </td>
            </tr>
        );
    }

    // --- KANBAN RENDERER ---
    const renderKanbanBoard = () => {
        const kanbanData = groupedByStatusForKanban();
        const columnKeys = Object.keys(kanbanData);

        return (
            <div className="flex gap-4 overflow-x-auto pb-4 h-full min-h-[600px] px-2">
                {columnKeys.map(status => {
                    const items = kanbanData[status];
                    // Find color from workflow config if possible
                    const stage = workflowStages?.value?.find((s: any) => s.name === status);
                    const color = stage?.color || 'slate';
                    const bgClass = `bg-${color}-50`;
                    const borderClass = `border-${color}-200`;
                    const textClass = `text-${color}-800`;

                    return (
                        <div key={status} className="flex-shrink-0 w-80 flex flex-col h-full rounded-xl bg-slate-50 border border-slate-200 shadow-sm max-h-[calc(100vh-200px)]">
                            <div className={`p-3 border-b ${borderClass} ${bgClass} rounded-t-xl flex justify-between items-center sticky top-0 z-10`}>
                                <h4 className={`font-bold text-sm ${textClass}`}>{status}</h4>
                                <span className="bg-white px-2 py-0.5 rounded text-xs font-bold text-slate-500 shadow-sm">{items.length}</span>
                            </div>
                            <div className="p-3 space-y-3 overflow-y-auto flex-1 custom-scrollbar">
                                {items.map(notice => {
                                    const taxpayer = taxpayers?.find(t => t.gstin === notice.gstin);
                                    return (
                                        <div
                                            key={notice.id}
                                            onClick={() => navigate(`/notices/${notice.id}`)}
                                            className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm hover:shadow-md cursor-pointer transition-all group relative border-l-4"
                                            style={{ borderLeftColor: notice.riskLevel === 'Critical' ? '#ef4444' : notice.riskLevel === 'High' ? '#f97316' : '#3b82f6' }}
                                        >
                                            <div className="flex justify-between items-start mb-1">
                                                <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-1 rounded">{notice.arn || notice.noticeNumber}</span>
                                                <button className="opacity-0 group-hover:opacity-100 p-1 hover:bg-slate-100 rounded text-slate-400"><MoreHorizontal size={14} /></button>
                                            </div>
                                            <h5 className="font-bold text-slate-800 text-sm mb-1 truncate" title={taxpayer?.tradeName}>{taxpayer?.tradeName || notice.gstin}</h5>
                                            <p className="text-xs text-slate-500 mb-2 truncate">{notice.noticeType}</p>

                                            <div className="flex justify-between items-center pt-2 border-t border-slate-50">
                                                <span className="text-xs font-bold text-slate-700">{formatCurrency(notice.demandAmount)}</span>
                                                <div className={`flex items-center gap-1 text-[10px] ${new Date(notice.dueDate) < new Date() ? 'text-red-600 font-bold' : 'text-slate-400'}`}>
                                                    <Calendar size={10} /> {formatDate(notice.dueDate)}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                                {items.length === 0 && (
                                    <div className="text-center py-10 text-slate-300 text-xs italic border-2 border-dashed border-slate-200 rounded-lg">
                                        No items
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        );
    };

    return (
        <div className="flex flex-col h-full space-y-4">
            {/* HEADER & FILTERS */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div><h2 className="text-2xl font-bold text-slate-800 tracking-tight">Notices Registry</h2><p className="text-slate-500 text-sm">Manage and track all GST proceedings</p></div>
                <div className="flex gap-3">
                    {/* Contest Mode Toggle */}
                    <button
                        onClick={() => setShowContestableOnly(!showContestableOnly)}
                        className={`px-3 py-2 rounded-lg text-sm font-bold border transition-colors flex items-center gap-2 ${showContestableOnly ? 'bg-orange-600 text-white border-orange-600' : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'}`}
                    >
                        <ShieldAlert size={16} /> Contestable Orders
                    </button>
                    {/* View Toggle */}
                    <div className="bg-white border border-slate-300 rounded-lg p-1 flex">
                        <button
                            onClick={() => setViewMode('list')}
                            className={`p-1.5 rounded ${viewMode === 'list' ? 'bg-slate-100 text-blue-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                            title="List View"
                        >
                            <ListIcon size={18} />
                        </button>
                        <button
                            onClick={() => setViewMode('board')}
                            className={`p-1.5 rounded ${viewMode === 'board' ? 'bg-slate-100 text-blue-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                            title="Kanban Board View"
                        >
                            <LayoutGrid size={18} />
                        </button>
                        <button
                            onClick={() => setViewMode('calendar')}
                            className={`p-1.5 rounded ${viewMode === 'calendar' ? 'bg-slate-100 text-blue-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                            title="Calendar View"
                        >
                            <Calendar size={18} />
                        </button>
                    </div>

                    {checkPermission('create_notices') && (
                        <>
                            <button onClick={handleExportToExcel} className="px-4 py-2.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg flex items-center gap-2 shadow-sm transition-all font-medium"><Download size={18} /> Export Data</button>
                            <button onClick={() => setShowImportModal(true)} className="px-4 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-lg flex items-center gap-2 shadow-sm transition-all font-medium"><Upload size={18} /> Import Data</button>
                            <button onClick={() => setShowBulkDefectModal(true)} className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg flex items-center gap-2 shadow-sm transition-all font-medium"><Wand2 size={18} /> Bulk Update</button>
                            <Link to="/notices/new" className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-lg flex items-center gap-2 shadow-sm transition-all font-medium"><Plus size={18} /> New Notice</Link>
                        </>
                    )}
                    <button onClick={() => setShowAdvanced(!showAdvanced)} className={`px-4 py-2.5 rounded-lg flex items-center gap-2 border transition-all font-medium ${showAdvanced ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'}`}><Filter size={18} /> Filters</button>
                </div>
            </div>

            {/* GLOBAL SEARCH BAR */}
            <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
                <input
                    type="text"
                    placeholder="Search by ARN, Notice No., GSTIN, Client Name, Status..."
                    className="w-full pl-12 pr-12 py-3.5 text-sm bg-white border border-slate-200 rounded-xl shadow-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-400 outline-none transition-all placeholder:text-slate-400"
                    value={textSearch}
                    onChange={(e) => setTextSearch(e.target.value)}
                />
                {textSearch && (
                    <button onClick={() => setTextSearch('')} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors">
                        <X size={18} />
                    </button>
                )}
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="flex items-stretch border-b border-slate-200 bg-slate-50 overflow-x-auto">
                    {[{ id: 'all', label: 'All', icon: Layers }, { id: 'proceedings', label: 'Proceedings', icon: FileText }, { id: 'orders', label: 'Orders & Demand', icon: Gavel }, { id: 'rectification', label: 'Rectifications', icon: ShieldAlert }, { id: 'closed', label: 'Closures / Waivers', icon: CheckSquare }].map(tab => {
                        const count = tabCounts[tab.id as keyof typeof tabCounts] || 0;
                        return (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id as any)}
                                className={`flex-1 py-5 text-sm font-semibold border-b-2 transition-colors flex items-center justify-center gap-2 min-w-[120px] ${activeTab === tab.id ? 'border-blue-600 text-blue-600 bg-white' : 'border-transparent text-slate-500 hover:bg-slate-100'}`}
                            >
                                <tab.icon size={16} /> {tab.label}
                                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${activeTab === tab.id ? 'bg-blue-100 text-blue-700' : 'bg-slate-200 text-slate-600'}`}>{count}</span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Selected Action Bar */}
            {selectedIds.length > 0 && viewMode === 'list' && (
                <div className="bg-slate-900 text-white p-3 rounded-lg flex flex-wrap items-center justify-between shadow-lg animate-in slide-in-from-top-2 gap-4">
                    <span className="font-semibold text-sm px-2 bg-slate-800 rounded py-1 border border-slate-700">{selectedIds.length} Selected</span>

                    <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-3 bg-slate-800/50 p-1 rounded-lg border border-slate-700">
                            {checkPermission('edit_notices') && (
                                <>
                                    <div className="flex items-center bg-slate-700 rounded-md overflow-hidden hover:bg-slate-600 transition-colors">
                                        <span className="px-2 text-xs text-slate-300 border-r border-slate-600 py-1.5 flex items-center gap-1.5 h-full"><CheckCircle size={14} /> Status</span>
                                        <select className="bg-transparent text-white text-xs p-1.5 outline-none cursor-pointer w-28" onChange={(e) => { if (e.target.value) handleBulkStatusChange(e.target.value); e.target.value = ''; }}><option value="" className="text-slate-900">Change...</option>{statusOptions.map((s: string) => <option key={s} value={s} className="text-slate-900">{s}</option>)}</select>
                                    </div>
                                    <div className="flex items-center bg-slate-700 rounded-md overflow-hidden hover:bg-slate-600 transition-colors">
                                        <span className="px-2 text-xs text-slate-300 border-r border-slate-600 py-1.5 flex items-center gap-1.5 h-full"><UserPlus size={14} /> Assign</span>
                                        <select className="bg-transparent text-white text-xs p-1.5 outline-none cursor-pointer w-28" onChange={(e) => { handleBulkAssign(e.target.value); e.target.value = ''; }}><option value="" className="text-slate-900">Assign To...</option><option value="" className="text-slate-900 font-bold">Unassigned</option>{users?.map((u: any) => <option key={u.id} value={u.username} className="text-slate-900">{u.fullName}</option>)}</select>
                                    </div>
                                </>
                            )}
                        </div>
                        <div className="h-6 w-px bg-slate-700 mx-1"></div>
                        <button onClick={handleGenerateInvoice} className="flex items-center gap-2 px-3 py-1.5 bg-green-600 hover:bg-green-700 rounded-md text-xs font-medium transition-colors shadow-sm"><Receipt size={14} /> Invoice</button>
                        <div className="h-6 w-px bg-slate-700 mx-1"></div>
                        <button onClick={() => bulkUploadRef.current?.click()} className="flex items-center gap-2 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 rounded-md text-xs font-medium transition-colors shadow-sm">{isBulkUploading ? 'Uploading...' : <><Paperclip size={14} /> Attach Files</>}</button>
                        <input type="file" ref={bulkUploadRef} className="hidden" multiple onChange={handleBulkUpload} />
                        {checkPermission('delete_notices') && <button onClick={handleBulkDelete} className="flex items-center gap-2 px-3 py-1.5 bg-red-600 hover:bg-red-700 rounded-md text-xs font-medium transition-colors shadow-sm ml-2"><Trash2 size={14} /> Delete</button>}
                        <button onClick={() => setSelectedIds([])} className="p-1.5 hover:bg-slate-700 rounded-md transition-colors text-slate-400 hover:text-white"><X size={16} /></button>
                    </div>
                </div>
            )}

            {/* Main Content Area */}
            <div className="flex flex-col lg:flex-row gap-6 h-full min-h-0">
                {showAdvanced && (
                    <div className="w-full lg:w-80 bg-white p-6 rounded-xl shadow-sm border border-slate-200 overflow-y-auto flex-shrink-0 animate-in fade-in slide-in-from-left-4 duration-200">
                        <div className="flex justify-between items-center mb-6"><h3 className="font-bold text-slate-800">Advanced Filters</h3><button onClick={clearFilters} className="text-xs text-blue-600 hover:underline font-medium">Clear All</button></div>
                        <div className="space-y-5">
                            {viewMode === 'list' && (
                                <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                                    <label className="text-xs font-bold text-slate-700 uppercase mb-2 block flex items-center gap-2"><Layers size={14} /> Group View</label>
                                    <select className="w-full p-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 outline-none" value={groupBy} onChange={(e: any) => setGroupBy(e.target.value)}>
                                        <option value="none">No Grouping</option>
                                        <option value="caseType">By Case Track (Hierarchy)</option>
                                        <option value="arn">By Case ID (ARN)</option>
                                        <option value="noticeType">By Notice Type</option>
                                    </select>
                                </div>
                            )}

                            <div><label className="text-xs font-bold text-slate-500 uppercase mb-1.5 block">Case Track</label><select className="w-full p-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 outline-none" value={selectedCaseType} onChange={(e) => setSelectedCaseType(e.target.value)}><option value="">All Tracks</option>{caseTypeOptions.map(t => <option key={t} value={t}>{t}</option>)}</select></div>
                            <div><label className="text-xs font-bold text-slate-500 uppercase mb-1.5 block">Defect Type</label><select className="w-full p-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 outline-none" value={selectedDefectType} onChange={(e) => setSelectedDefectType(e.target.value)}><option value="">All Defects</option>{defectTypeOptions.map(t => <option key={t} value={t}>{t}</option>)}</select></div>

                            <div>
                                <label className="text-xs font-bold text-slate-500 uppercase mb-2 block">Risk Level</label>
                                <div className="space-y-1.5 border border-slate-200 rounded-lg p-3 bg-white max-h-40 overflow-y-auto">
                                    {Object.values(RiskLevel).map((risk) => (
                                        <label key={risk} className="flex items-center gap-2 cursor-pointer hover:bg-slate-50 p-1.5 rounded transition-colors"><input type="checkbox" checked={selectedRisks.includes(risk)} onChange={() => toggleSelection(selectedRisks, risk, setSelectedRisks)} className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4" /><span className={`text-xs font-bold px-2 py-0.5 rounded ${risk === RiskLevel.CRITICAL ? 'bg-red-100 text-red-700' : risk === RiskLevel.HIGH ? 'bg-orange-100 text-orange-700' : risk === RiskLevel.MEDIUM ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'}`}>{risk}</span></label>
                                    ))}
                                </div>
                            </div>
                            <div><label className="text-xs font-bold text-slate-500 uppercase mb-1.5 block">Assigned To</label><select className="w-full p-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 outline-none" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}><option value="">All Users</option><option value="Unassigned">Unassigned</option>{users?.map(u => <option key={u.id} value={u.username}>{u.fullName}</option>)}</select></div>
                            {viewMode === 'list' && <div><label className="text-xs font-bold text-slate-500 uppercase mb-2 block">Status</label><div className="space-y-1.5 max-h-40 overflow-y-auto border border-slate-200 rounded-lg p-3 bg-white">{statusOptions.map((status: string) => (<label key={status} className="flex items-center gap-2 cursor-pointer hover:bg-slate-50 p-1.5 rounded transition-colors"><input type="checkbox" checked={selectedStatuses.includes(status)} onChange={() => toggleSelection(selectedStatuses, status, setSelectedStatuses)} className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4" /><span className="text-xs font-medium text-slate-700">{status}</span></label>))}</div></div>}
                        </div>
                    </div>
                )}

                {/* CONTENT AREA */}
                <div className={`flex-1 bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden flex flex-col min-h-0 ${viewMode === 'board' ? 'bg-slate-100 border-0' : ''}`}>
                    {viewMode === 'calendar' ? (
                        <div className="p-4 h-full overflow-hidden">
                            <CalendarView />
                        </div>
                    ) : viewMode === 'board' ? (
                        // --- KANBAN VIEW ---
                        <div className="flex-1 overflow-x-auto p-4 bg-slate-100">
                            {renderKanbanBoard()}
                        </div>
                    ) : (
                        // --- LIST VIEW ---
                        <>
                            <div className="overflow-auto flex-1 bg-slate-50/50">
                                {groupBy === 'caseType' ? (
                                    <div className="p-4 space-y-6">
                                        {Object.entries(groupedByTrackAndCase()).map(([track, cases]) => (
                                            <div key={track} className="space-y-3">
                                                <div className="flex items-center gap-2 px-2">
                                                    <div className="bg-blue-100 text-blue-700 p-1.5 rounded-lg"><Split size={18} /></div>
                                                    <h3 className="font-bold text-lg text-slate-800">{track}</h3>
                                                    <span className="bg-slate-200 text-slate-600 text-xs px-2 py-0.5 rounded-full font-bold">{Object.keys(cases).length} Cases</span>
                                                </div>
                                                {Object.entries(cases).map(([arn, grpNotices]) => (
                                                    <div key={arn} className="bg-slate-50 border border-slate-200 rounded-lg p-3 ml-2">
                                                        <div className="flex justify-between items-center mb-2">
                                                            <div>
                                                                <div className="font-bold text-sm text-slate-700">{grpNotices[0].gstin}</div>
                                                                <div className="text-xs text-slate-500 font-mono">{arn}</div>
                                                            </div>
                                                            <span className="bg-white border border-slate-200 text-slate-600 text-xs px-2 py-1 rounded-md">{grpNotices.length} Notices</span>
                                                        </div>
                                                        <table className="w-full text-sm text-left">
                                                            <tbody className="divide-y divide-slate-200">
                                                                {grpNotices.map(n => renderNoticeRow(n, false))}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                ))}
                                            </div>
                                        ))}
                                    </div>
                                ) : groupBy === 'arn' ? (
                                    <div className="p-4 space-y-4">
                                        {Object.entries(groupedNotices()).map(([key, group]) => {
                                            const summary = getGroupSummary(group);
                                            const isExpanded = expandedGroups.includes(key);
                                            return (
                                                <div key={key} className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm">
                                                    <div className="p-3 bg-slate-50 border-b border-slate-200 flex justify-between items-center cursor-pointer hover:bg-slate-100" onClick={() => toggleExpand(key)}>
                                                        <div className="flex items-center gap-3">
                                                            <button className="text-slate-400">
                                                                {isExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                                                            </button>
                                                            <div>
                                                                <div className="font-bold text-sm text-slate-800">{key} <span className="font-normal text-slate-500 ml-2">({summary?.clientName})</span></div>
                                                                <div className="text-xs text-slate-500 mt-0.5">{summary?.statusSummary}</div>
                                                            </div>
                                                        </div>
                                                        <div className="text-right">
                                                            <div className="font-bold text-sm text-slate-700">{formatCurrency(summary?.totalDemand)}</div>
                                                            <div className="text-xs text-slate-500">{group.length} Notices</div>
                                                        </div>
                                                    </div>
                                                    {isExpanded && (
                                                        <table className="w-full text-sm text-left">
                                                            <tbody className="divide-y divide-slate-100">
                                                                {group.map(n => renderNoticeRow(n, false))}
                                                            </tbody>
                                                        </table>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-sm text-left">
                                            <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-200">
                                                <tr>
                                                    <th className="px-4 py-3 w-10 text-center"><input type="checkbox" onChange={handleSelectAll} className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4" /></th>
                                                    <th className="px-3 py-3 w-12 text-center cursor-pointer hover:bg-slate-100" onClick={() => handleSort('riskLevel')}>Risk <SortIcon column="riskLevel" /></th>
                                                    <th className="px-4 py-3 w-48 cursor-pointer hover:bg-slate-100" onClick={() => handleSort('arn')}>Case ARN <SortIcon column="arn" /></th>
                                                    <th className="px-4 py-3 cursor-pointer hover:bg-slate-100" style={{ width: '20%' }} onClick={() => handleSort('tradeName')}>Taxpayer <SortIcon column="tradeName" /></th>
                                                    <th className="px-4 py-3 w-36 cursor-pointer hover:bg-slate-100" onClick={() => handleSort('date')}>Date <SortIcon column="date" /></th>
                                                    <th className="px-4 py-3 cursor-pointer hover:bg-slate-100" style={{ width: '22%', whiteSpace: 'normal' }} onClick={() => handleSort('status')}>Status <SortIcon column="status" /></th>
                                                    <th className="px-4 py-3 w-28 cursor-pointer hover:bg-slate-100" onClick={() => handleSort('assignedTo')}>Assigned To <SortIcon column="assignedTo" /></th>
                                                    <th className="px-4 py-3 w-24 text-right">Actions</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {groupBy === 'none' ? (
                                                    notices?.map(n => renderNoticeRow(n))
                                                ) : (
                                                    Object.entries(groupedNotices()).map(([group, groupNotices]) => (
                                                        <React.Fragment key={group}>
                                                            <tr className="bg-slate-50/80">
                                                                <td colSpan={7} className="px-6 py-2 font-bold text-xs text-slate-600 uppercase tracking-wide border-y border-slate-200">{group} ({groupNotices.length})</td>
                                                            </tr>
                                                            {groupNotices.map(n => renderNoticeRow(n))}
                                                        </React.Fragment>
                                                    ))
                                                )}
                                                {(!notices || notices.length === 0) && (
                                                    <tr>
                                                        <td colSpan={7} className="px-6 py-12 text-center text-slate-400 italic">
                                                            No notices found matching filters.
                                                        </td>
                                                    </tr>
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                </div>
            </div>

            {showImportModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 animate-in zoom-in-95">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                                <FileSpreadsheet className="text-green-600" /> Bulk Import
                            </h3>
                            <button onClick={() => setShowImportModal(false)}><X size={20} className="text-slate-400 hover:text-slate-600" /></button>
                        </div>

                        <div className="space-y-6">
                            <div className="flex gap-4 p-1 bg-slate-100 rounded-lg">
                                <button
                                    onClick={() => setImportType('notice')}
                                    className={`flex-1 py-2 text-sm font-medium rounded-md capitalize bg-white shadow-sm text-slate-800`}
                                >
                                    Notices
                                </button>
                            </div>

                            <div className="bg-blue-50 p-4 rounded-lg border border-blue-100">
                                <p className="text-sm text-blue-800 mb-3">1. Download the {importType} template.</p>
                                <button onClick={downloadTemplate} className="text-xs bg-white border border-blue-200 text-blue-700 px-3 py-2 rounded flex items-center gap-2 hover:bg-blue-50 transition-colors shadow-sm font-medium">
                                    <Download size={14} /> Download Template (.xlsx)
                                </button>
                            </div>

                            {/* --- Added Format Guide for References --- */}
                            {importType === 'notice' && (
                                <div className="bg-yellow-50 p-3 rounded-lg border border-yellow-100 text-xs text-yellow-800 flex items-start gap-2">
                                    <HelpCircle size={14} className="mt-0.5 shrink-0" />
                                    <div>
                                        <span className="font-bold">Multiple References?</span> Use the 'additionalReferences' column.
                                        <br />Format: <code className="bg-yellow-100 px-1 rounded">RefNo|Date|Type ; RefNo2|Date2|Type2</code>
                                    </div>
                                </div>
                            )}

                            <div className="border-2 border-dashed border-slate-300 rounded-lg p-8 text-center hover:bg-slate-50 transition-colors cursor-pointer group" onClick={() => fileInputRef.current?.click()}>
                                <div className="bg-slate-100 p-3 rounded-full w-12 h-12 flex items-center justify-center mx-auto mb-3 group-hover:bg-blue-100 group-hover:text-blue-600 transition-colors text-slate-400">
                                    <Upload size={24} />
                                </div>
                                <p className="text-sm font-medium text-slate-600">Click to upload Excel file</p>
                                <p className="text-xs text-slate-400 mt-1">Supports .xlsx, .xls</p>
                                <input type="file" ref={fileInputRef} className="hidden" accept=".xlsx, .xls" onChange={handleFileUpload} />
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {showBulkDefectModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 animate-in zoom-in-95">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="font-bold text-slate-800 flex items-center gap-2">
                                <Wand2 className="text-indigo-600" size={20} /> Bulk Defect Updater
                            </h3>
                            <button onClick={() => setShowBulkDefectModal(false)}><X size={20} className="text-slate-400 hover:text-slate-600" /></button>
                        </div>
                        <p className="text-sm text-slate-500 mb-6">Update category, section, or waiver status for all defects matching a description pattern.</p>

                        <div className="space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Find Description Containing</label>
                                <div className="relative">
                                    <Filter size={16} className="absolute left-3 top-2.5 text-slate-400" />
                                    <input
                                        type="text"
                                        className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm"
                                        placeholder="e.g. ITC Mismatch"
                                        value={defectSearchTerm}
                                        onChange={e => setDefectSearchTerm(e.target.value)}
                                    />
                                    {matchingDefectCount > 0 && (
                                        <div className="absolute right-3 top-2 text-xs font-bold text-green-600 bg-green-50 px-2 rounded-full border border-green-200">
                                            {matchingDefectCount} matches
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Update Field</label>
                                    <select className="w-full p-2 border border-slate-300 rounded-lg text-sm bg-white" value={targetField} onChange={e => setTargetField(e.target.value as any)}>
                                        <option value="defectType">Defect Type</option>
                                        <option value="section">Section</option>
                                        <option value="status">Status (Waiver)</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">New Value</label>
                                    {targetField === 'defectType' ? (
                                        <select className="w-full p-2 border border-slate-300 rounded-lg text-sm bg-white" value={newValue} onChange={e => setNewValue(e.target.value)}>
                                            <option value="">Select...</option>
                                            {defectTypeOptions?.map((d: string) => <option key={d} value={d}>{d}</option>)}
                                        </select>
                                    ) : targetField === 'status' ? (
                                        <select className="w-full p-2 border border-slate-300 rounded-lg text-sm bg-white" value={newValue} onChange={e => setNewValue(e.target.value)}>
                                            <option value="">Select...</option>
                                            <option value="Waived">Waive (Bulk)</option>
                                            <option value="Open">Re-Open</option>
                                        </select>
                                    ) : (
                                        <input type="text" className="w-full p-2 border border-slate-300 rounded-lg text-sm" value={newValue} onChange={e => setNewValue(e.target.value)} placeholder="Enter value..." />
                                    )}
                                </div>
                            </div>

                            <button
                                onClick={handleBulkDefectUpdate}
                                disabled={isUpdatingDefects || matchingDefectCount === 0 || !newValue}
                                className="w-full bg-indigo-600 text-white py-2.5 rounded-lg font-bold hover:bg-indigo-700 transition-colors shadow-sm flex justify-center items-center gap-2 disabled:bg-slate-300 disabled:cursor-not-allowed"
                            >
                                {isUpdatingDefects ? <RefreshCw className="animate-spin" size={18} /> : <Save size={18} />} Update {matchingDefectCount} Defects
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default NoticeList;
