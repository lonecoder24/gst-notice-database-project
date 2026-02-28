import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { Act, ActSection, Rule, GSTNotification, Circular, CaseLaw, NoticeReferenceTag } from '../types';
import { BookOpen, ChevronRight, ChevronDown, Plus, Search, Edit, Trash2, FileText, Scale, Bell, FileCheck, Gavel, X, Link, Save } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import SectionFormatter from '../components/SectionFormatter';
import ContentBlockEditor from '../components/ContentBlockEditor';
import { ContentBlock } from '../types';

type ReferenceType = 'act' | 'section' | 'rule' | 'notification' | 'circular' | 'caselaw';

interface TreeNode {
    id: string;
    label: string;
    type: ReferenceType;
    referenceId: number;
    children?: TreeNode[];
    isExpanded?: boolean;
}

export default function ReferenceLibrary() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const [activeTab, setActiveTab] = useState<'legislation' | 'caselaws'>('legislation');
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedNode, setSelectedNode] = useState<TreeNode | null>(null);
    const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set(['acts', 'rules', 'notifications', 'circulars']));
    const [isEditing, setIsEditing] = useState(false);

    // Edit Form State
    const [editForm, setEditForm] = useState<any>({});
    const [showAddModal, setShowAddModal] = useState(false);
    const [addType, setAddType] = useState<ReferenceType>('act');

    // Fetch all reference data
    const acts = useLiveQuery(() => db.acts.toArray()) || [];
    const sections = useLiveQuery(() => db.actSections.toArray()) || [];
    const rules = useLiveQuery(() => db.rules.toArray()) || [];
    const notifications = useLiveQuery(() => db.gstNotifications.toArray()) || [];
    const circulars = useLiveQuery(() => db.circulars.toArray()) || [];
    const caseLaws = useLiveQuery(() => db.caseLaws.toArray()) || [];

    // Helper to find related items
    const getRelatedSections = (ids: number[] = []) => sections.filter(s => ids.includes(s.id!));
    const getRelatedRules = (ids: number[] = []) => rules.filter(r => ids.includes(r.id!));

    // Deep Linking Effect
    React.useEffect(() => {
        const refParam = searchParams.get('ref');
        if (refParam) {
            const [type, idStr] = refParam.split('-');
            const id = parseInt(idStr);
            if (type && !isNaN(id)) {
                if (type === 'caselaw') {
                    if (caseLaws.length > 0) {
                        setActiveTab('caselaws');
                        const cl = caseLaws.find(c => c.id === id);
                        if (cl) setSelectedNode({ id: `caselaw-${id}`, label: cl.caseNumber, type: 'caselaw', referenceId: id });
                    }
                } else {
                    if (acts.length > 0 || sections.length > 0) { // Check if data is loaded
                        let node: TreeNode | null = null;

                        if (type === 'act') {
                            const act = acts.find(a => a.id === id);
                            if (act) node = { id: `act-${id}`, label: act.shortName, type: 'act', referenceId: id };
                        } else if (type === 'section') {
                            const sec = sections.find(s => s.id === id);
                            if (sec) {
                                node = { id: `section-${id}`, label: sec.sectionNumber, type: 'section', referenceId: id };
                                setExpandedNodes(prev => new Set([...prev, `act-${sec.actId}`]));
                                setActiveTab('legislation');
                            }
                        } else if (type === 'rule') {
                            const rule = rules.find(r => r.id === id);
                            if (rule) {
                                node = { id: `rule-${id}`, label: rule.ruleNumber, type: 'rule', referenceId: id };
                                setActiveTab('legislation');
                            }
                        } else if (type === 'notification') {
                            const n = notifications.find(i => i.id === id);
                            if (n) {
                                node = { id: `notification-${id}`, label: n.notificationNumber, type: 'notification', referenceId: id };
                                setActiveTab('legislation');
                            }
                        } else if (type === 'circular') {
                            const c = circulars.find(i => i.id === id);
                            if (c) {
                                node = { id: `circular-${id}`, label: c.circularNumber, type: 'circular', referenceId: id };
                                setActiveTab('legislation');
                            }
                        }

                        if (node) setSelectedNode(node);
                    }
                }
            }
        }
    }, [searchParams, acts, sections, rules, notifications, circulars, caseLaws]);

    // Build LEGISLATION tree structure
    const legislationTree = useMemo(() => {
        const tree: TreeNode[] = [
            {
                id: 'acts',
                label: 'Acts',
                type: 'act',
                referenceId: 0,
                children: acts.map(act => ({
                    id: `act-${act.id}`,
                    label: act.shortName,
                    type: 'act',
                    referenceId: act.id!,
                    children: sections
                        .filter(sec => sec.actId === act.id)
                        .map(sec => ({
                            id: `section-${sec.id}`,
                            label: sec.sectionNumber,
                            type: 'section',
                            referenceId: sec.id!
                        }))
                }))
            },
            {
                id: 'rules',
                label: 'Rules',
                type: 'rule',
                referenceId: 0,
                children: rules.map(rule => ({
                    id: `rule-${rule.id}`,
                    label: rule.ruleNumber,
                    type: 'rule',
                    referenceId: rule.id!
                }))
            },
            {
                id: 'notifications',
                label: 'Notifications',
                type: 'notification',
                referenceId: 0,
                children: notifications.map(notif => ({
                    id: `notification-${notif.id}`,
                    label: notif.notificationNumber,
                    type: 'notification',
                    referenceId: notif.id!
                }))
            },
            {
                id: 'circulars',
                label: 'Circulars',
                type: 'circular',
                referenceId: 0,
                children: circulars.map(circ => ({
                    id: `circular-${circ.id}`,
                    label: circ.circularNumber,
                    type: 'circular',
                    referenceId: circ.id!
                }))
            }
        ];
        return tree;
    }, [acts, sections, rules, notifications, circulars]);

    // CASE LAW List
    const filteredCaseLaws = useMemo(() => {
        if (!searchQuery) return caseLaws;
        const lower = searchQuery.toLowerCase();
        return caseLaws.filter(c =>
            c.caseTitle.toLowerCase().includes(lower) ||
            c.caseNumber.toLowerCase().includes(lower) ||
            c.summary.toLowerCase().includes(lower)
        );
    }, [caseLaws, searchQuery]);

    const toggleNode = (nodeId: string) => {
        const newExpanded = new Set(expandedNodes);
        if (newExpanded.has(nodeId)) {
            newExpanded.delete(nodeId);
        } else {
            newExpanded.add(nodeId);
        }
        setExpandedNodes(newExpanded);
    };

    const handleNodeClick = (node: TreeNode) => {
        setSelectedNode(node);
        setIsEditing(false);
    };

    const handleEditClick = () => {
        if (!selectedNode) return;
        const { type, referenceId } = selectedNode;
        let data = null;
        if (type === 'act') data = acts.find(a => a.id === referenceId);
        if (type === 'section') data = sections.find(s => s.id === referenceId);
        if (type === 'rule') data = rules.find(r => r.id === referenceId);
        if (type === 'notification') data = notifications.find(n => n.id === referenceId);
        if (type === 'circular') data = circulars.find(c => c.id === referenceId);
        if (type === 'caselaw') data = caseLaws.find(c => c.id === referenceId);

        if (data) {
            setEditForm({ ...data }); // Clone data
            setIsEditing(true);
        }
    };

    const handleSave = async () => {
        if (!selectedNode || !editForm) return;
        const { type, referenceId } = selectedNode;
        try {
            if (type === 'act') await db.acts.update(referenceId, editForm);
            if (type === 'section') await db.actSections.update(referenceId, editForm);
            if (type === 'rule') await db.rules.update(referenceId, editForm);
            if (type === 'notification') await db.gstNotifications.update(referenceId, editForm);
            if (type === 'circular') await db.circulars.update(referenceId, editForm);
            if (type === 'caselaw') await db.caseLaws.update(referenceId, editForm);

            setIsEditing(false);
            // Refresh logic handled by useLiveQuery
        } catch (error) {
            console.error("Failed to save:", error);
            alert("Failed to save changes.");
        }
    };

    const handleDelete = async () => {
        if (!selectedNode) return;
        const { type, referenceId, label } = selectedNode;
        if (!confirm(`Are you sure you want to delete ${type}: "${label}"?`)) return;

        try {
            if (type === 'act') await db.acts.delete(referenceId);
            if (type === 'section') await db.actSections.delete(referenceId);
            if (type === 'rule') await db.rules.delete(referenceId);
            if (type === 'notification') await db.gstNotifications.delete(referenceId);
            if (type === 'circular') await db.circulars.delete(referenceId);
            if (type === 'caselaw') await db.caseLaws.delete(referenceId);

            setSelectedNode(null);
            setIsEditing(false);
        } catch (error) {
            console.error("Failed to delete:", error);
            alert("Failed to delete item.");
        }
    };

    const handleAdd = async () => {
        try {
            const data = { ...editForm, createdAt: new Date().toISOString(), tags: [] };

            if (addType === 'act') await db.acts.add(data);
            if (addType === 'section') await db.actSections.add(data);
            if (addType === 'rule') await db.rules.add(data);
            if (addType === 'notification') await db.gstNotifications.add(data);
            if (addType === 'circular') await db.circulars.add(data);
            if (addType === 'caselaw') await db.caseLaws.add(data);

            setShowAddModal(false);
            setEditForm({});
        } catch (error) {
            console.error("Failed to add:", error);
            alert("Failed to add new item.");
        }
    };

    const renderAddModal = () => {
        if (!showAddModal) return null;

        return (
            <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                <div className="bg-white rounded-lg p-6 w-[600px] max-h-[90vh] overflow-y-auto shadow-xl">
                    <div className="flex justify-between items-center mb-4 border-b pb-2">
                        <h3 className="text-lg font-bold text-slate-800">Add New Reference</h3>
                        <button onClick={() => setShowAddModal(false)} className="text-slate-500 hover:text-slate-700">
                            <X size={20} />
                        </button>
                    </div>

                    <div className="mb-4">
                        <label className="block text-sm font-medium text-slate-700 mb-1">Type</label>
                        <select
                            className="w-full p-2 border border-slate-300 rounded"
                            value={addType}
                            onChange={(e) => {
                                setAddType(e.target.value as ReferenceType);
                                setEditForm({});
                            }}
                        >
                            <option value="act">Act</option>
                            <option value="section">Section</option>
                            <option value="rule">Rule</option>
                            <option value="notification">Notification</option>
                            <option value="circular">Circular</option>
                            <option value="caselaw">Case Law</option>
                        </select>
                    </div>

                    <div className="space-y-3">
                        {/* Dynamic Fields based on Type */}
                        {(addType === 'act') && (
                            <>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Act Name</label>
                                    <input type="text" className="w-full p-2 border border-slate-300 rounded" placeholder="e.g. Central Goods and Services Tax Act, 2017"
                                        onChange={e => setEditForm({ ...editForm, name: e.target.value })} />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Short Name</label>
                                    <input type="text" className="w-full p-2 border border-slate-300 rounded" placeholder="e.g. CGST Act"
                                        onChange={e => setEditForm({ ...editForm, shortName: e.target.value })} />
                                </div>
                            </>
                        )}

                        {(addType === 'section') && (
                            <>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Act ID</label>
                                    <input type="number" className="w-full p-2 border border-slate-300 rounded" placeholder="ID of the Act"
                                        onChange={e => setEditForm({ ...editForm, actId: parseInt(e.target.value) })} />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Section Number</label>
                                    <input type="text" className="w-full p-2 border border-slate-300 rounded" placeholder="e.g. Section 16"
                                        onChange={e => setEditForm({ ...editForm, sectionNumber: e.target.value })} />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Title</label>
                                    <input type="text" className="w-full p-2 border border-slate-300 rounded" placeholder="e.g. Eligibility and conditions..."
                                        onChange={e => setEditForm({ ...editForm, title: e.target.value })} />
                                </div>
                            </>
                        )}

                        {(addType === 'rule') && (
                            <>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Rule Number</label>
                                    <input type="text" className="w-full p-2 border border-slate-300 rounded" placeholder="e.g. Rule 86A"
                                        onChange={e => setEditForm({ ...editForm, ruleNumber: e.target.value })} />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Title</label>
                                    <input type="text" className="w-full p-2 border border-slate-300 rounded" placeholder="Rule Title"
                                        onChange={e => setEditForm({ ...editForm, title: e.target.value })} />
                                </div>
                            </>
                        )}

                        {(addType === 'notification' || addType === 'circular') && (
                            <>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Number</label>
                                    <input type="text" className="w-full p-2 border border-slate-300 rounded" placeholder="Reference Number"
                                        onChange={e => setEditForm({ ...editForm, [addType === 'notification' ? 'notificationNumber' : 'circularNumber']: e.target.value })} />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Title</label>
                                    <input type="text" className="w-full p-2 border border-slate-300 rounded" placeholder="Title"
                                        onChange={e => setEditForm({ ...editForm, title: e.target.value })} />
                                </div>
                            </>
                        )}

                        {(addType === 'caselaw') && (
                            <>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Case Title</label>
                                    <input type="text" className="w-full p-2 border border-slate-300 rounded" placeholder="e.g. UOI vs ABC"
                                        onChange={e => setEditForm({ ...editForm, caseTitle: e.target.value })} />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Citation</label>
                                    <input type="text" className="w-full p-2 border border-slate-300 rounded" placeholder="e.g. 2023 SCC Online..."
                                        onChange={e => setEditForm({ ...editForm, citation: e.target.value })} />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Court Name</label>
                                    <input type="text" className="w-full p-2 border border-slate-300 rounded" placeholder="e.g. Supreme Court"
                                        onChange={e => setEditForm({ ...editForm, courtName: e.target.value })} />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Case Number</label>
                                    <input type="text" className="w-full p-2 border border-slate-300 rounded" placeholder="e.g. WP 123/2023"
                                        onChange={e => setEditForm({ ...editForm, caseNumber: e.target.value })} />
                                </div>
                            </>
                        )}

                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Content / Summary</label>
                            <textarea className="w-full p-2 border border-slate-300 rounded h-32" placeholder="Full content or summary..."
                                onChange={e => setEditForm({ ...editForm, [addType === 'notification' || addType === 'circular' || addType === 'caselaw' ? 'summary' : 'content']: e.target.value })} />
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 mt-6">
                        <button onClick={() => setShowAddModal(false)} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded">Cancel</button>
                        <button onClick={handleAdd} className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700">Add Item</button>
                    </div>
                </div>
            </div>
        );
    };

    const renderTreeNode = (node: TreeNode, level: number = 0) => {
        const isExpanded = expandedNodes.has(node.id);
        const hasChildren = node.children && node.children.length > 0;
        const isSelected = selectedNode?.id === node.id;

        const getIcon = () => {
            switch (node.type) {
                case 'act': return <BookOpen size={16} />;
                case 'section': return <FileText size={16} />;
                case 'rule': return <FileCheck size={16} />;
                case 'notification': return <Bell size={16} />;
                case 'circular': return <FileText size={16} />;
                case 'caselaw': return <Gavel size={16} />;
                default: return <FileText size={16} />;
            }
        };

        return (
            <div key={node.id}>
                <div
                    className={`flex items-center gap-2 px-3 py-2 cursor-pointer hover:bg-slate-100 transition-colors ${isSelected ? 'bg-blue-50 border-l-4 border-blue-600' : ''
                        }`}
                    style={{ paddingLeft: `${level * 16 + 12}px` }}
                    onClick={() => {
                        if (hasChildren && level === 0) { // Only toggle root nodes or acts on click container?
                            toggleNode(node.id);
                        } else if (node.referenceId > 0) {
                            handleNodeClick(node);
                        } else if (hasChildren) {
                            toggleNode(node.id);
                        }
                    }}
                >
                    {hasChildren ? (
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                toggleNode(node.id);
                            }}
                            className="p-0.5"
                        >
                            {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                        </button>
                    ) : <div className="w-5" />}

                    <span className="text-slate-600">{getIcon()}</span>
                    <span className={`text-sm ${isSelected ? 'font-semibold text-blue-700' : 'text-slate-700'}`}>
                        {node.label}
                    </span>
                </div>
                {isExpanded && hasChildren && (
                    <div>
                        {node.children!.map(child => renderTreeNode(child, level + 1))}
                    </div>
                )}
            </div>
        );
    };

    const renderEditor = () => {
        if (!isEditing || !editForm) return null;

        return (
            <div className="space-y-4">
                <div className="bg-blue-50 p-4 rounded-lg flex justify-between items-center mb-4">
                    <h3 className="font-bold text-blue-800">Editing {selectedNode?.type}</h3>
                    <div className="flex gap-2">
                        <button onClick={() => setIsEditing(false)} className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded hover:bg-slate-50">Cancel</button>
                        <button onClick={handleSave} className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 flex items-center gap-1"><Save size={14} /> Save Changes</button>
                    </div>
                </div>

                {/* Common Fields */}
                <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Title</label>
                    <input type="text" className="w-full p-2 border border-slate-300 rounded" value={editForm.title || editForm.name || editForm.caseTitle || ''}
                        onChange={e => setEditForm({ ...editForm, [editForm.title !== undefined ? 'title' : editForm.name !== undefined ? 'name' : 'caseTitle']: e.target.value })}
                    />
                </div>

                {/* Type Specific Fields */}
                {selectedNode?.type === 'section' && (
                    <div className="space-y-4">
                        <div className="flex justify-between items-center">
                            <label className="block text-sm font-medium text-slate-700">Content</label>
                            <div className="text-xs text-slate-500">
                                {editForm.contentBlocks ? 'Using Block Editor' : 'Using Text Editor'}
                            </div>
                        </div>

                        {editForm.contentBlocks ? (
                            <ContentBlockEditor
                                blocks={editForm.contentBlocks}
                                onChange={(newBlocks) => setEditForm({ ...editForm, contentBlocks: newBlocks })}
                            />
                        ) : (
                            <div>
                                <textarea
                                    className="w-full p-2 border border-slate-300 rounded h-64 font-mono text-sm"
                                    value={editForm.content || ''}
                                    onChange={e => setEditForm({ ...editForm, content: e.target.value })}
                                />
                                <div className="flex justify-between items-center mt-2">
                                    <div className="text-xs text-slate-500 bg-slate-50 p-2 rounded border border-slate-200">
                                        <p className="font-bold mb-1">Formatting Syntax:</p>
                                        <ul className="list-disc list-inside space-y-0.5">
                                            <li><strong>Sub-sections:</strong> Start line with <code>(1)</code>, <code>(a)</code>, or <code>1.</code></li>
                                            <li><strong>Provisos:</strong> Start line with <code>Provided that</code></li>
                                            <li><strong>Explanations:</strong> Start line with <code>Explanation</code></li>
                                        </ul>
                                    </div>
                                    <button
                                        onClick={() => setEditForm({
                                            ...editForm,
                                            contentBlocks: [{ type: 'text', content: editForm.content || '' }]
                                        })}
                                        className="text-xs text-blue-600 hover:text-blue-800 font-medium px-3 py-1 bg-blue-50 rounded border border-blue-100"
                                    >
                                        Switch to Block Editor
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {selectedNode?.type === 'rule' && (
                    <>
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Rule Number</label>
                            <input type="text" className="w-full p-2 border border-slate-300 rounded" value={editForm.ruleNumber || ''} onChange={e => setEditForm({ ...editForm, ruleNumber: e.target.value })} />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Content</label>
                            <textarea className="w-full p-2 border border-slate-300 rounded h-64" value={editForm.content || ''} onChange={e => setEditForm({ ...editForm, content: e.target.value })} />
                        </div>
                        {/* Linking Rules to Sections */}
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Related Section IDs (Comma separated)</label>
                            <input type="text" className="w-full p-2 border border-slate-300 rounded" value={editForm.relatedSections?.join(', ') || ''}
                                onChange={e => setEditForm({ ...editForm, relatedSections: e.target.value.split(',').map((s: string) => parseInt(s.trim())).filter((n: number) => !isNaN(n)) })}
                            />
                            <p className="text-xs text-slate-500 mt-1">Enter IDs of sections this rule links to. (Future: Search & Select UI)</p>
                        </div>
                    </>
                )}

                {(selectedNode?.type === 'notification' || selectedNode?.type === 'circular') && (
                    <>
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Number</label>
                            <input type="text" className="w-full p-2 border border-slate-300 rounded" value={editForm.notificationNumber || editForm.circularNumber || ''}
                                onChange={e => setEditForm({ ...editForm, [editForm.notificationNumber !== undefined ? 'notificationNumber' : 'circularNumber']: e.target.value })} />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Summary</label>
                            <input type="text" className="w-full p-2 border border-slate-300 rounded" value={editForm.summary || ''} onChange={e => setEditForm({ ...editForm, summary: e.target.value })} />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Content</label>
                            <textarea className="w-full p-2 border border-slate-300 rounded h-64" value={editForm.content || ''} onChange={e => setEditForm({ ...editForm, content: e.target.value })} />
                        </div>
                    </>
                )}

                {selectedNode?.type === 'caselaw' && (
                    <>
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Case Number</label>
                            <input type="text" className="w-full p-2 border border-slate-300 rounded" value={editForm.caseNumber || ''} onChange={e => setEditForm({ ...editForm, caseNumber: e.target.value })} />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Citation</label>
                            <input type="text" className="w-full p-2 border border-slate-300 rounded" value={editForm.citation || ''} onChange={e => setEditForm({ ...editForm, citation: e.target.value })} />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Court Name</label>
                            <input type="text" className="w-full p-2 border border-slate-300 rounded" value={editForm.courtName || ''} onChange={e => setEditForm({ ...editForm, courtName: e.target.value })} />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Summary</label>
                            <textarea className="w-full p-2 border border-slate-300 rounded h-64" value={editForm.summary || ''} onChange={e => setEditForm({ ...editForm, summary: e.target.value })} />
                        </div>
                    </>
                )}
            </div>
        );
    }

    const renderDetailView = () => {
        if (isEditing) return renderEditor();
        if (!selectedNode || selectedNode.referenceId === 0) {
            return (
                <div className="flex flex-col items-center justify-center h-full text-slate-400">
                    <BookOpen size={64} className="mb-4 opacity-20" />
                    <p className="text-lg">Select a reference to view details</p>
                </div>
            );
        }

        const { type, referenceId } = selectedNode;
        // Fetch data based on type
        // This is a bit repetitive but explicit
        let data: any = null;
        if (type === 'act') data = acts.find(a => a.id === referenceId);
        if (type === 'section') data = sections.find(s => s.id === referenceId);
        if (type === 'rule') data = rules.find(r => r.id === referenceId);
        if (type === 'notification') data = notifications.find(n => n.id === referenceId);
        if (type === 'circular') data = circulars.find(c => c.id === referenceId);
        if (type === 'caselaw') data = caseLaws.find(c => c.id === referenceId);

        if (!data) return <div>Not Found</div>;

        return (
            <div className="space-y-6">
                <div className="flex justify-between items-start border-b border-slate-100 pb-4">
                    <div>
                        <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs font-bold uppercase text-slate-500 bg-slate-100 px-2 py-0.5 rounded">{type}</span>
                            {type === 'section' && <span className="text-xs font-bold text-blue-600">Act ID: {data.actId}</span>}
                        </div>
                        <h2 className="text-2xl font-bold text-slate-800">
                            {data.title || data.name || data.caseTitle || data.sectionNumber}
                        </h2>
                        {data.shortName && <p className="text-slate-600 font-medium">{data.shortName}</p>}
                        {data.caseNumber && <p className="text-slate-600">{data.caseNumber} • {data.courtName}</p>}
                        {data.citation && <p className="text-slate-600 italic">Citation: {data.citation}</p>}
                        {(data.ruleNumber || data.notificationNumber || data.circularNumber) &&
                            <p className="text-lg text-slate-700 font-medium">{data.ruleNumber || data.notificationNumber || data.circularNumber}</p>}
                    </div>
                    <div className="flex gap-2">
                        <button onClick={handleEditClick} className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg" title="Edit">
                            <Edit size={18} />
                        </button>
                        <button onClick={handleDelete} className="p-2 text-red-600 hover:bg-red-50 rounded-lg" title="Delete">
                            <Trash2 size={18} />
                        </button>
                    </div>
                </div>



                {/* Content */}
                <div className="prose max-w-none">
                    {data.description && <p className="text-slate-600 italic">{data.description}</p>}
                    {data.summary && (
                        <div className="bg-amber-50 p-4 rounded-lg border border-amber-100 mb-4">
                            <h4 className="font-bold text-amber-800 text-sm mb-1 uppercase">Summary</h4>
                            <p className="text-amber-900">{data.summary}</p>
                        </div>
                    )}

                    <div className="bg-white p-6 rounded-lg border border-slate-100 shadow-sm">
                        <SectionFormatter
                            content={data.content}
                            subSections={data.subSections}
                            provisos={data.provisos}
                            explanations={data.explanations}
                            contentBlocks={data.contentBlocks}
                        />
                    </div>

                    {data.keyPoints && (
                        <div className="mt-4">
                            <h4 className="font-bold text-slate-800 mb-2">Key Points</h4>
                            <ul className="list-disc list-inside space-y-1">
                                {data.keyPoints.map((p: string, i: number) => <li key={i}>{p}</li>)}
                            </ul>
                        </div>
                    )}
                </div>

                {/* Linked References Section */}
                {(data.relatedSections && data.relatedSections.length > 0) && (
                    <div className="mt-8 pt-6 border-t border-slate-200">
                        <h3 className="font-bold text-slate-800 mb-3 flex items-center gap-2"><Link size={16} /> Linked Sections</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {getRelatedSections(data.relatedSections).map(sec => (
                                <div key={sec.id} onClick={() => {
                                    setSelectedNode({ id: `section-${sec.id}`, label: sec.sectionNumber, type: 'section', referenceId: sec.id! });
                                    setIsEditing(false);
                                }} className="p-3 border border-slate-200 rounded hover:border-blue-400 cursor-pointer bg-slate-50">
                                    <div className="font-bold text-blue-700">{sec.sectionNumber}</div>
                                    <div className="text-sm text-slate-600 truncate">{sec.title}</div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="h-screen flex flex-col bg-slate-50">
            {renderAddModal()}
            {/* Header */}
            <div className="bg-white border-b border-slate-200 px-6 py-4 flex-shrink-0">
                <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-3">
                        <BookOpen size={28} className="text-blue-600" />
                        <h1 className="text-2xl font-bold text-slate-800">Reference Library</h1>
                    </div>
                    <button onClick={() => setShowAddModal(true)} className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 font-medium">
                        <Plus size={18} /> Add New
                    </button>
                </div>

                {/* Tabs */}
                <div className="flex gap-6 border-b border-slate-100">
                    <button
                        onClick={() => { setActiveTab('legislation'); setSelectedNode(null); }}
                        className={`pb-2 px-1 font-medium text-sm transition-colors relative ${activeTab === 'legislation' ? 'text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
                    >
                        Legislation
                        {activeTab === 'legislation' && <div className="absolute bottom-0 left-0 w-full h-0.5 bg-blue-600 rounded-t-full" />}
                    </button>
                    <button
                        onClick={() => { setActiveTab('caselaws'); setSelectedNode(null); }}
                        className={`pb-2 px-1 font-medium text-sm transition-colors relative ${activeTab === 'caselaws' ? 'text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
                    >
                        Case Laws
                        {activeTab === 'caselaws' && <div className="absolute bottom-0 left-0 w-full h-0.5 bg-blue-600 rounded-t-full" />}
                    </button>
                </div>
            </div>

            {/* Main Content */}
            <div className="flex-1 flex overflow-hidden">
                {/* Sidebar Navigation */}
                <div className="w-80 bg-white border-r border-slate-200 overflow-y-auto flex-shrink-0 flex flex-col">
                    <div className="p-3 border-b border-slate-100 sticky top-0 bg-white z-10">
                        <div className="relative">
                            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Search..."
                                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="flex-1 py-2">
                        {activeTab === 'legislation' ? (
                            legislationTree.map(node => renderTreeNode(node))
                        ) : (
                            <div className="space-y-1 p-2">
                                {filteredCaseLaws.map(cl => (
                                    <div
                                        key={cl.id}
                                        onClick={() => setSelectedNode({ id: `caselaw-${cl.id}`, label: cl.caseNumber, type: 'caselaw', referenceId: cl.id! })}
                                        className={`p-3 rounded-lg cursor-pointer border transition-all ${selectedNode?.id === `caselaw-${cl.id}` ? 'bg-blue-50 border-blue-200 shadow-sm' : 'bg-white border-slate-100 hover:border-slate-300'}`}
                                    >
                                        <div className="font-bold text-slate-800 text-sm mb-1">{cl.caseTitle}</div>
                                        <div className="text-xs text-slate-500 font-medium mb-1">{cl.caseNumber}</div>
                                        <div className="text-xs text-slate-400 truncate">{cl.courtName}</div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Detail/Edit View */}
                <div className="flex-1 overflow-y-auto p-6 bg-slate-50/50">
                    {renderDetailView()}
                </div>
            </div>
        </div>
    );

}
