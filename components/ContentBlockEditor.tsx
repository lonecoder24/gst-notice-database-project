import React from 'react';
import { ContentBlock } from '../types';
import { Plus, Trash2, ArrowUp, ArrowDown, GripVertical } from 'lucide-react';

interface ContentBlockEditorProps {
    blocks: ContentBlock[];
    onChange: (blocks: ContentBlock[]) => void;
}

export default function ContentBlockEditor({ blocks, onChange }: ContentBlockEditorProps) {
    const addBlock = () => {
        onChange([...blocks, { type: 'text', content: '' }]);
    };

    const updateBlock = (index: number, field: keyof ContentBlock, value: string) => {
        const newBlocks = [...blocks];
        newBlocks[index] = { ...newBlocks[index], [field]: value };
        onChange(newBlocks);
    };

    const removeBlock = (index: number) => {
        onChange(blocks.filter((_, i) => i !== index));
    };

    const moveBlock = (index: number, direction: 'up' | 'down') => {
        if (direction === 'up' && index === 0) return;
        if (direction === 'down' && index === blocks.length - 1) return;

        const newBlocks = [...blocks];
        const targetIndex = direction === 'up' ? index - 1 : index + 1;
        [newBlocks[index], newBlocks[targetIndex]] = [newBlocks[targetIndex], newBlocks[index]];
        onChange(newBlocks);
    };

    const typeOptions = [
        { value: 'text', label: 'Text (Paragraph)' },
        { value: 'sub-section', label: 'Sub-section' },
        { value: 'clause', label: 'Clause' },
        { value: 'sub-clause', label: 'Sub-clause' },
        { value: 'proviso', label: 'Proviso' },
        { value: 'exception', label: 'Exception' },
        { value: 'explanation', label: 'Explanation' }
    ];

    return (
        <div className="space-y-4">
            {blocks.map((block, index) => (
                <div key={index} className="bg-white border border-slate-200 rounded-lg shadow-sm group hover:border-blue-300 transition-colors">
                    <div className="flex items-center gap-2 p-2 bg-slate-50 border-b border-slate-200 rounded-t-lg">
                        <GripVertical size={16} className="text-slate-400 cursor-grab" />
                        <select
                            value={block.type}
                            onChange={(e) => updateBlock(index, 'type', e.target.value as any)}
                            className="bg-white border border-slate-300 text-slate-700 text-xs font-medium rounded px-2 py-1 outline-none focus:border-blue-500"
                        >
                            {typeOptions.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                        </select>
                        <div className="flex-1" />
                        <div className="flex items-center gap-1">
                            <button onClick={() => moveBlock(index, 'up')} disabled={index === 0} className="p-1 text-slate-400 hover:text-blue-600 disabled:opacity-30"><ArrowUp size={14} /></button>
                            <button onClick={() => moveBlock(index, 'down')} disabled={index === blocks.length - 1} className="p-1 text-slate-400 hover:text-blue-600 disabled:opacity-30"><ArrowDown size={14} /></button>
                            <button onClick={() => removeBlock(index)} className="p-1 text-slate-400 hover:text-red-600 ml-1"><Trash2 size={14} /></button>
                        </div>
                    </div>
                    <div className="p-2">
                        <textarea
                            value={block.content}
                            onChange={(e) => updateBlock(index, 'content', e.target.value)}
                            placeholder={`Enter ${block.type} content...`}
                            rows={3}
                            className="w-full p-2 text-sm border border-slate-200 rounded focus:border-blue-400 focus:ring-1 focus:ring-blue-400 outline-none resize-y"
                        />
                    </div>
                </div>
            ))}

            <button
                onClick={addBlock}
                className="w-full py-3 border-2 border-dashed border-slate-300 rounded-lg text-slate-500 hover:border-blue-400 hover:text-blue-600 hover:bg-blue-50 transition-all flex items-center justify-center gap-2"
            >
                <Plus size={18} /> Add Content Block
            </button>
        </div>
    );
}
