import React, { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../../db';
import { useAuth } from '../../../contexts/AuthContext';
import { FolderOpen, UploadCloud, FileIcon, Eye, Download, X, Save, Filter } from 'lucide-react';
import { formatDate } from '../../../utils/formatting';

const DocumentsTab: React.FC<{ noticeId: number }> = ({ noticeId }) => {
    const { user, checkPermission } = useAuth();
    const canEdit = checkPermission('edit_notices');
    const docInputRef = useRef<HTMLInputElement>(null);
    const documents = useLiveQuery(() => db.documents.where('noticeId').equals(noticeId).reverse().sortBy('uploadDate'), [noticeId]);

    const [selectedCategory, setSelectedCategory] = useState<string>('All');
    const [pendingFiles, setPendingFiles] = useState<File[]>([]);
    const [uploadCategory, setUploadCategory] = useState<string>('Notice Copy');
    const [uploadDescription, setUploadDescription] = useState('');

    const categories = ['All', 'Notice Copy', 'Reply', 'Evidence', 'Order', 'Correspondence', 'Other'];

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
            setPendingFiles(Array.from(e.target.files));
        }
    };

    const handleConfirmUpload = async () => {
        for (const file of pendingFiles) {
            const buffer = await file.arrayBuffer();
            await db.documents.add({
                noticeId,
                fileName: file.name,
                fileType: file.type,
                fileData: buffer,
                uploadDate: new Date().toISOString(),
                category: uploadCategory,
                description: uploadDescription,
                uploadedBy: user?.username || 'System'
            } as any); // using any here since the NoticeDocument might be slightly different in types.ts but this matches the standard
        }
        setPendingFiles([]);
        setUploadDescription('');
        setUploadCategory('Notice Copy');
        if (docInputRef.current) docInputRef.current.value = '';
    };

    const handleDownload = async (doc: any) => {
        try {
            const blob = new Blob([doc.fileData], { type: doc.fileType });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = doc.fileName;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        } catch (error) {
            console.error("Failed to download file:", error);
            alert("Could not download file. It might be corrupted or missing data.");
        }
    };

    const filteredDocuments = selectedCategory === 'All' ? documents : documents?.filter(d => d.category === selectedCategory);

    return (
        <div className="animate-in fade-in duration-300 space-y-6 pb-12">
            <div className="flex justify-between items-center bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                <div>
                    <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                        <FolderOpen size={20} className="text-blue-600" /> Document Repository
                    </h3>
                    <p className="text-sm text-slate-500 mt-1">Manage all files, uploads, and evidence associated with this case.</p>
                </div>
                {canEdit && (
                    <>
                        <input type="file" ref={docInputRef} onChange={handleFileUpload} className="hidden" multiple />
                        <button onClick={() => docInputRef.current?.click()} className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 font-medium transition-colors shadow-sm">
                            <UploadCloud size={16} /> Upload Document
                        </button>
                    </>
                )}
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
                <Filter size={16} className="text-slate-400 mr-2 flex-shrink-0" />
                {categories.map(cat => (
                    <button
                        key={cat}
                        onClick={() => setSelectedCategory(cat)}
                        className={`px-4 py-1.5 rounded-full text-sm font-bold whitespace-nowrap transition-colors ${selectedCategory === cat ? 'bg-slate-800 text-white shadow-sm' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                    >
                        {cat}
                    </button>
                ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredDocuments && filteredDocuments.length > 0 ? (
                    filteredDocuments.map(doc => {
                        const categoryColors: Record<string, string> = {
                            'Notice Copy': 'bg-blue-100 text-blue-700',
                            'Reply': 'bg-green-100 text-green-700',
                            'Evidence': 'bg-purple-100 text-purple-700',
                            'Order': 'bg-red-100 text-red-700',
                            'Correspondence': 'bg-orange-100 text-orange-700'
                        };
                        return (
                            <div key={doc.id} className="border border-slate-200 rounded-xl p-5 bg-white hover:shadow-md transition-shadow">
                                <div className="flex items-start gap-4">
                                    <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl shadow-inner">
                                        <FileIcon size={24} className="text-slate-500" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="font-bold text-slate-800 truncate text-sm" title={doc.fileName}>{doc.fileName}</div>
                                        <div className="text-xs text-slate-500 mt-0.5">{formatDate(doc.uploadDate)}</div>
                                        <span className={`inline-block text-[10px] px-2.5 py-1 rounded-full font-bold mt-2 uppercase tracking-wide ${categoryColors[doc.category] || 'bg-slate-100 text-slate-700'}`}>
                                            {doc.category}
                                        </span>
                                    </div>
                                </div>
                                {doc.description && (
                                    <p className="text-xs text-slate-600 mt-4 line-clamp-2 bg-slate-50 p-2 rounded border border-slate-100 leading-relaxed">{doc.description}</p>
                                )}
                                <div className="flex gap-2 mt-4 pt-4 border-t border-slate-100">
                                    <button className="flex-1 text-xs bg-blue-50 text-blue-600 py-2 rounded-lg hover:bg-blue-100 font-bold transition-colors">
                                        <Eye size={12} className="inline mr-1" /> View
                                    </button>
                                    <button onClick={() => handleDownload(doc)} className="flex-1 text-xs bg-slate-100 text-slate-600 py-2 rounded-lg hover:bg-slate-200 font-bold transition-colors">
                                        <Download size={12} className="inline mr-1" /> Download
                                    </button>
                                </div>
                            </div>
                        );
                    })
                ) : (
                    <div className="col-span-full text-center py-16 bg-white border border-slate-200 rounded-xl">
                        <FolderOpen size={48} className="mx-auto mb-4 opacity-30 text-slate-400" />
                        <p className="font-bold text-slate-600 text-lg">No documents uploaded</p>
                        <p className="text-sm text-slate-500 mt-1">Upload notices, evidence, and orders to keep everything organized</p>
                    </div>
                )}
            </div>

            {/* UPLOAD & CATEGORIZE MODAL */}
            {pendingFiles.length > 0 && (
                <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                        <div className="flex justify-between items-center p-5 border-b border-slate-100 bg-slate-50">
                            <h3 className="text-lg font-bold flex items-center gap-2 text-slate-800">
                                <UploadCloud className="text-blue-600" size={18} /> Upload {pendingFiles.length} Document(s)
                            </h3>
                            <button onClick={() => { setPendingFiles([]); if (docInputRef.current) docInputRef.current.value = ''; }} className="text-slate-400 hover:text-slate-600 bg-white hover:bg-slate-100 p-2 rounded-full border border-slate-200 transition-colors">
                                <X size={16} />
                            </button>
                        </div>
                        <div className="p-5 space-y-4">
                            <div className="bg-blue-50 border border-blue-100 p-3 rounded-lg text-sm text-blue-800 font-medium">
                                {pendingFiles.map(f => f.name).join(', ')}
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">Document Category <span className="text-red-500">*</span></label>
                                <select value={uploadCategory} onChange={e => setUploadCategory(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500 outline-none bg-white">
                                    {categories.filter(c => c !== 'All').map(c => <option key={c} value={c}>{c}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">Description (Optional)</label>
                                <textarea value={uploadDescription} onChange={e => setUploadDescription(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500 min-h-[80px] outline-none" placeholder="Brief details about what these files contain..." />
                            </div>
                        </div>
                        <div className="p-5 border-t border-slate-100 bg-slate-50 flex justify-end gap-3">
                            <button onClick={() => { setPendingFiles([]); if (docInputRef.current) docInputRef.current.value = ''; }} className="px-4 py-2 text-sm text-slate-600 font-bold hover:bg-slate-200 bg-white border border-slate-300 rounded-lg transition-colors">
                                Cancel
                            </button>
                            <button onClick={handleConfirmUpload} className="flex items-center gap-2 bg-blue-600 text-white px-5 py-2 rounded-lg text-sm hover:bg-blue-700 shadow-md font-bold transition-all">
                                <Save size={16} /> Save Documents
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default DocumentsTab;
