import React from 'react';
import { ContentBlock } from '../types';

// Props: accepts content string OR structured arrays OR structured blocks
interface SectionFormatterProps {
    content?: string;
    subSections?: string[];
    provisos?: string[];
    explanations?: string[];
    contentBlocks?: ContentBlock[];
}

export default function SectionFormatter({ content, subSections, provisos, explanations, contentBlocks }: SectionFormatterProps) {
    // New Block-Based Rendering
    if (contentBlocks && contentBlocks.length > 0) {
        return (
            <div className="space-y-3 font-serif text-slate-800 leading-relaxed">
                {contentBlocks.map((block, idx) => {
                    const cleanType = block.type.replace('-', ' ');

                    if (block.type === 'text') {
                        return <div key={idx} className="text-justify mb-2">{block.content}</div>;
                    }

                    let badgeColor = 'bg-blue-100 text-blue-700'; // Default sub-section, clause, sub-clause
                    let containerColor = 'bg-slate-50 border-slate-100';

                    if (block.type === 'proviso') {
                        badgeColor = 'bg-amber-100 text-amber-800';
                        containerColor = 'bg-amber-50 border-amber-100';
                    } else if (block.type === 'exception') {
                        badgeColor = 'bg-rose-100 text-rose-800';
                        containerColor = 'bg-rose-50 border-rose-100';
                    } else if (block.type === 'explanation') {
                        badgeColor = 'bg-slate-200 text-slate-700';
                        containerColor = 'bg-slate-50 border-slate-200';
                    }

                    return (
                        <div key={idx} className={`flex gap-3 items-baseline p-2 rounded-lg border transition-colors hover:bg-opacity-80 ${containerColor}`}>
                            <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-bold select-none whitespace-nowrap capitalize ${badgeColor}`}>
                                {cleanType}
                            </span>
                            <div className="text-justify text-slate-700">{block.content}</div>
                        </div>
                    );
                })}
            </div>
        );
    }

    // Legacy Structured Data (Sub-sections arrays)
    if ((subSections && subSections.length > 0) || (provisos && provisos.length > 0) || (explanations && explanations.length > 0)) {
        return (
            <div className="space-y-4 font-serif text-slate-800 leading-relaxed">
                {/* Main Content (if separate from subsections) */}
                {content && !subSections?.some(s => content.includes(s)) && (
                    <div className="mb-4">{content}</div>
                )}

                {/* Sub-sections */}
                {subSections?.map((sub, idx) => (
                    <div key={`sub-${idx}`} className="flex gap-3 items-baseline bg-slate-50 p-2 rounded-lg border border-slate-100 transition-colors hover:bg-slate-100">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-blue-100 text-blue-700 select-none whitespace-nowrap">
                            Sub-section ({idx + 1})
                        </span>
                        <div className="text-justify text-slate-700">{sub}</div>
                    </div>
                ))}

                {/* Provisos */}
                {provisos?.map((proviso, idx) => (
                    <div key={`prov-${idx}`} className="mt-2 ml-4 flex gap-3 items-baseline bg-amber-50 p-2 rounded-lg border border-amber-100">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-amber-100 text-amber-800 select-none whitespace-nowrap">
                            Proviso
                        </span>
                        <div className="text-justify text-slate-700 italic">{proviso}</div>
                    </div>
                ))}

                {/* Explanations */}
                {explanations?.map((expl, idx) => (
                    <div key={`expl-${idx}`} className="mt-4 flex flex-col gap-1 bg-slate-50 p-3 rounded-lg border border-slate-200">
                        <div className="w-fit inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-slate-200 text-slate-700 select-none">
                            Explanation {explanations.length > 1 ? idx + 1 : ''}
                        </div>
                        <span className="text-slate-600 text-justify pl-1">{expl}</span>
                    </div>
                ))}
            </div>
        );
    }

    // Fallback: Parse raw content string
    if (!content) return null;

    const lines = content.split('\n').filter(Boolean);

    return (
        <div className="space-y-3 font-serif text-slate-800 leading-relaxed">
            {lines.map((line, idx) => {
                const trimmed = line.trim();

                // Identify type for styling
                const isProviso = trimmed.toLowerCase().startsWith('provided that');
                const isExplanation = trimmed.toLowerCase().startsWith('explanation');
                const isSubSection = /^\(\d+\)/.test(trimmed) || /^\d+\./.test(trimmed) || /^\([a-z]\)/.test(trimmed);

                if (isProviso) {
                    return (
                        <div key={idx} className="mt-2 ml-4 flex gap-3 items-baseline bg-amber-50 p-2 rounded-lg border border-amber-100">
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-amber-100 text-amber-800 select-none whitespace-nowrap">
                                Proviso
                            </span>
                            <div className="text-justify text-slate-700 italic">{trimmed.replace(/^Provided that\s*/i, '')}</div>
                        </div>
                    );
                }

                if (isExplanation) {
                    return (
                        <div key={idx} className="mt-4 flex flex-col gap-1 bg-slate-50 p-3 rounded-lg border border-slate-200">
                            <div className="w-fit inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-slate-200 text-slate-700 select-none">
                                Explanation
                            </div>
                            <span className="text-slate-600 text-justify pl-1">{trimmed.replace(/^Explanation\s*[-:]?\s*/i, '')}</span>
                        </div>
                    );
                }

                if (isSubSection) {
                    // Start of a subsection
                    // Try to extract the number part (1), (a), 1.
                    const match = trimmed.match(/^(\(\w+\)|\d+\.)\s*(.*)/);
                    const label = match ? match[1] : 'Sub-section';
                    const text = match ? match[2] : trimmed;

                    return (
                        <div key={idx} className="flex gap-3 items-baseline bg-slate-50 p-2 rounded-lg border border-slate-100 transition-colors hover:bg-slate-100 mb-2">
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-blue-100 text-blue-700 select-none whitespace-nowrap">
                                {label}
                            </span>
                            <div className="text-justify text-slate-700">{text}</div>
                        </div>
                    );
                }

                return <p key={idx} className="mb-2 text-justify">{trimmed}</p>;
            })}
        </div>
    );
}
