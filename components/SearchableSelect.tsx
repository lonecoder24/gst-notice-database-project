import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';

interface Option {
    label: string;
    value: string | number;
}

interface SearchableSelectProps {
    options: Option[];
    value: string | number | undefined;
    onChange: (value: string | number) => void;
    placeholder?: string;
    className?: string;
    disabled?: boolean;
    onCreateNew?: (searchValue: string) => void;
    createNewText?: string;
}

export default function SearchableSelect({
    options,
    value,
    onChange,
    placeholder = 'Select...',
    className = '',
    disabled = false,
    onCreateNew,
    createNewText = '+ Add New'
}: SearchableSelectProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [search, setSearch] = useState('');
    const [activeIndex, setActiveIndex] = useState(-1);
    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    // Close on click outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Filter options
    const filteredOptions = useMemo(() => {
        if (!search) return options;
        const lowerSearch = search.toLowerCase();
        return options.filter(opt => opt.label.toLowerCase().includes(lowerSearch));
    }, [options, search]);

    const selectedOption = options.find(opt => opt.value === value);

    const handleSelect = (selectedValue: string | number) => {
        onChange(selectedValue);
        setIsOpen(false);
        setSearch('');
        setActiveIndex(-1);
    };

    useEffect(() => {
        setActiveIndex(filteredOptions.length > 0 ? 0 : -1);
    }, [search, filteredOptions.length]);

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (!isOpen) {
            if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
                e.preventDefault();
                setIsOpen(true);
            }
            return;
        }

        const maxIndex = Math.min(filteredOptions.length, 100) - 1;

        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex(prev => (prev < maxIndex ? prev + 1 : prev));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex(prev => (prev > 0 ? prev - 1 : prev));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (activeIndex >= 0 && activeIndex <= maxIndex) {
                handleSelect(filteredOptions[activeIndex].value);
            } else if (onCreateNew && search) {
                setIsOpen(false);
                onCreateNew(search);
                setSearch('');
            }
        } else if (e.key === 'Escape') {
            setIsOpen(false);
        }
    };

    return (
        <div className={`relative ${className}`} ref={containerRef}>
            <div
                className={`w-full p-2.5 border rounded-lg bg-white flex items-center justify-between cursor-pointer focus:outline-none ${disabled ? 'bg-slate-100 cursor-not-allowed text-slate-400' : 'hover:border-blue-400 focus:ring-2 focus:ring-blue-500'
                    } ${isOpen ? 'border-blue-500 ring-2 ring-blue-500' : 'border-slate-300'}`}
                tabIndex={disabled ? -1 : 0}
                onKeyDown={handleKeyDown}
                onClick={() => { if (!disabled) { setIsOpen(!isOpen); setTimeout(() => inputRef.current?.focus(), 50); } }}
            >
                <span className={`block truncate ${!selectedOption ? 'text-slate-400' : 'text-slate-700'}`}>
                    {selectedOption ? selectedOption.label : placeholder}
                </span>
                <ChevronDown size={16} className={`text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </div>

            {isOpen && !disabled && (
                <div className="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-xl max-h-60 flex flex-col animate-in fade-in zoom-in-95 duration-100">
                    <div className="p-2 border-b border-slate-100 sticky top-0 bg-white rounded-t-lg">
                        <div className="relative">
                            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                ref={inputRef}
                                type="text"
                                className="w-full pl-8 pr-3 py-1.5 text-sm border border-slate-200 rounded focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none"
                                placeholder="Search..."
                                value={search}
                                onChange={e => { setSearch(e.target.value); setActiveIndex(0); }}
                                onKeyDown={handleKeyDown}
                                autoFocus
                                onClick={e => e.stopPropagation()}
                            />
                            {search && (
                                <button
                                    onClick={(e) => { e.stopPropagation(); setSearch(''); inputRef.current?.focus(); }}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                >
                                    <X size={14} />
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="overflow-y-auto flex-1 p-1">
                        {filteredOptions.length > 0 ? (
                            filteredOptions.slice(0, 100).map((opt, idx) => ( // Limit to 100 for performance
                                <div
                                    key={opt.value}
                                    className={`px-3 py-2 text-sm rounded cursor-pointer transition-colors ${value === opt.value ? 'bg-blue-50 text-blue-700 font-medium'
                                        : activeIndex === idx ? 'bg-slate-100 text-slate-800'
                                            : 'text-slate-700 hover:bg-slate-50'
                                        }`}
                                    onMouseEnter={() => setActiveIndex(idx)}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        handleSelect(opt.value);
                                    }}
                                >
                                    {opt.label}
                                </div>
                            ))
                        ) : (
                            <div className="p-4 text-center text-sm text-slate-400">No matching options found</div>
                        )}
                        {onCreateNew && (
                            <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); setIsOpen(false); onCreateNew(search); setSearch(''); }}
                                className="w-full mt-1 text-left px-3 py-2 text-sm text-blue-600 font-bold hover:bg-blue-50 border-t border-slate-100 flex items-center gap-1.5 transition-colors"
                            >
                                <span className="bg-blue-100 text-blue-700 text-xs px-1.5 py-0.5 rounded leading-none mr-1">+</span>
                                {search ? `Create "${search}"` : createNewText}
                            </button>
                        )}
                        {filteredOptions.length > 100 && (
                            <div className="p-2 text-center text-xs text-slate-400 border-t border-slate-50">
                                Showing first 100 results. Refine search.
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
