
import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { NoticeStatus } from '../types';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Clock, Gavel, FileText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const CalendarView: React.FC = () => {
    const navigate = useNavigate();
    const [currentDate, setCurrentDate] = useState(new Date());
    const [selectedDate, setSelectedDate] = useState<string | null>(null);

    const notices = useLiveQuery(() => db.notices.toArray());
    const hearings = useLiveQuery(() => db.hearings.toArray());
    const taxpayers = useLiveQuery(() => db.taxpayers.toArray());

    const getDaysInMonth = (date: Date) => {
        const year = date.getFullYear();
        const month = date.getMonth();
        const days = new Date(year, month + 1, 0).getDate();
        const firstDay = new Date(year, month, 1).getDay();
        return { days, firstDay };
    };

    const { days, firstDay } = getDaysInMonth(currentDate);
    const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

    const handlePrevMonth = () => {
        setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
        setSelectedDate(null);
    };

    const handleNextMonth = () => {
        setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
        setSelectedDate(null);
    };

    // Helper to format date as YYYY-MM-DD for comparison
    const formatDateKey = (year: number, month: number, day: number) => {
        return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    };

    // Group events by date
    const eventsByDate: Record<string, any[]> = {};

    // Notice Due Dates
    notices?.forEach(notice => {
        if (notice.dueDate && notice.status !== NoticeStatus.CLOSED) {
            if (!eventsByDate[notice.dueDate]) eventsByDate[notice.dueDate] = [];
            eventsByDate[notice.dueDate].push({ type: 'due', notice });
        }
    });

    // Hearings from new table
    hearings?.forEach(hearing => {
        if (hearing.date) {
            const relatedNotice = notices?.find(n => n.id === hearing.noticeId);
            if (relatedNotice) {
                if (!eventsByDate[hearing.date]) eventsByDate[hearing.date] = [];
                eventsByDate[hearing.date].push({ type: 'hearing', notice: relatedNotice, hearingDetail: hearing });
            }
        }
    });

    // Contest Deadlines (90 Days from Issue)
    const ORDER_KEYWORDS = ['Order', 'DRC-07', 'ASMT-13'];
    notices?.forEach(notice => {
        if (ORDER_KEYWORDS.some(k => (notice.noticeType || '').includes(k)) && notice.dateOfIssue) {
            const issueDate = new Date(notice.dateOfIssue);
            const deadline = new Date(issueDate);
            deadline.setDate(issueDate.getDate() + 90);

            const dateKey = formatDateKey(deadline.getFullYear(), deadline.getMonth(), deadline.getDate());
            if (!eventsByDate[dateKey]) eventsByDate[dateKey] = [];

            // Only add if not closed/contested already? Optional. For now show all deadlines.
            if (notice.status !== 'Closed' && !notice.status.includes('Appeal') && !notice.status.includes('Rectification')) {
                eventsByDate[dateKey].push({ type: 'contest', notice, title: 'Contest Deadline' });
            }
        }
    });

    // --- RECURRING COMPLIANCE EVENTS ---
    // Generate events for the current month view
    const currentMonth = currentDate.getMonth();
    const currentYear = currentDate.getFullYear();

    // GSTR-1 (11th)
    const gstr1Date = formatDateKey(currentYear, currentMonth, 11);
    if (!eventsByDate[gstr1Date]) eventsByDate[gstr1Date] = [];
    eventsByDate[gstr1Date].push({ type: 'compliance', title: 'GSTR-1 Due Date', desc: 'Monthly Return for Outward Supplies' });

    // GSTR-3B (20th)
    const gstr3bDate = formatDateKey(currentYear, currentMonth, 20);
    if (!eventsByDate[gstr3bDate]) eventsByDate[gstr3bDate] = [];
    eventsByDate[gstr3bDate].push({ type: 'compliance', title: 'GSTR-3B Due Date', desc: 'Monthly Summary Return' });


    const renderCalendar = () => {
        const calendarDays = [];
        // Empty cells for days before the first of the month
        for (let i = 0; i < firstDay; i++) {
            calendarDays.push(<div key={`empty-${i}`} className="bg-slate-50 border-b border-r border-slate-200 dark:bg-slate-900 dark:border-slate-800"></div>);
        }

        // Days of the month
        for (let d = 1; d <= days; d++) {
            const dateKey = formatDateKey(currentDate.getFullYear(), currentDate.getMonth(), d);
            const dayEvents = eventsByDate[dateKey] || [];
            const isToday = dateKey === new Date().toISOString().split('T')[0];
            const isSelected = selectedDate === dateKey;

            calendarDays.push(
                <div
                    key={d}
                    onClick={() => setSelectedDate(dateKey)}
                    className={`min-h-[9.5rem] border-b border-r border-slate-200 dark:border-slate-800 p-2 cursor-pointer transition-colors relative overflow-hidden group
                ${isToday ? 'bg-blue-50 dark:bg-slate-800' : 'bg-white dark:bg-slate-900'} 
                ${isSelected ? 'ring-2 ring-inset ring-blue-500' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}
            `}
                >
                    <span className={`text-sm font-semibold rounded-full w-7 h-7 flex items-center justify-center ${isToday ? 'bg-blue-600 text-white' : 'text-slate-700 dark:text-slate-300'}`}>{d}</span>

                    <div className="mt-2 space-y-1 overflow-y-auto max-h-[120px] custom-scrollbar">
                        {dayEvents.slice(0, 4).map((event, idx) => (
                            <div key={`${event.type}-${idx}`} className={`text-[10px] px-1.5 py-0.5 rounded truncate border ${event.type === 'hearing' ? 'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-900/50 dark:text-purple-300 dark:border-purple-800' :
                                event.type === 'compliance' ? 'bg-teal-100 text-teal-700 border-teal-200 dark:bg-teal-900/50 dark:text-teal-300 dark:border-teal-800' :
                                    event.type === 'contest' ? 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-900/50 dark:text-orange-300 dark:border-orange-800' :
                                        'bg-red-50 text-red-600 border-red-100 dark:bg-red-900/30 dark:text-red-300 dark:border-red-800'
                                }`}>
                                {event.type === 'hearing' ? '⚖️ Hearing' : event.type === 'compliance' ? `📅 ${event.title}` : event.type === 'contest' ? '🔨 Contest' : '⚠️ Due'}
                            </div>
                        ))}
                        {dayEvents.length > 4 && (
                            <div className="text-[10px] text-slate-400 pl-1">+ {dayEvents.length - 4} more</div>
                        )}
                    </div>
                </div>
            );
        }
        return calendarDays;
    };

    const selectedEvents = selectedDate ? (eventsByDate[selectedDate] || []) : [];

    return (
        <div className="h-full flex flex-col md:flex-row gap-6 pb-6">
            <div className="flex-1 flex flex-col bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
                {/* Calendar Header */}
                <div className="p-4 flex justify-between items-center bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                    <h2 className="text-xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
                        <CalendarIcon className="text-blue-600" />
                        {monthNames[currentDate.getMonth()]} {currentDate.getFullYear()}
                    </h2>
                    <div className="flex gap-2">
                        <button onClick={handlePrevMonth} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-600 dark:text-slate-400"><ChevronLeft /></button>
                        <button onClick={() => setCurrentDate(new Date())} className="px-3 py-1 text-sm bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-slate-700 dark:text-slate-300 font-medium">Today</button>
                        <button onClick={handleNextMonth} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-600 dark:text-slate-400"><ChevronRight /></button>
                    </div>
                </div>

                {/* Weekday Headers */}
                <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                        <div key={day} className="py-2 text-center text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">{day}</div>
                    ))}
                </div>

                {/* Calendar Grid */}
                <div className="grid grid-cols-7 flex-1 auto-rows-fr bg-slate-200 dark:bg-slate-800 gap-[1px] overflow-y-auto">
                    {renderCalendar()}
                </div>
            </div>

            {/* Side Panel for Selected Date */}
            <div className="w-full md:w-80 flex-shrink-0">
                <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 h-full flex flex-col">
                    <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                        <h3 className="font-bold text-slate-800 dark:text-white">
                            {selectedDate ? new Date(selectedDate).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }) : 'Select a date'}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            {selectedEvents.length} Event{selectedEvents.length !== 1 ? 's' : ''}
                        </p>
                    </div>
                    <div className="p-4 flex-1 overflow-y-auto space-y-3 custom-scrollbar">
                        {selectedDate && selectedEvents.length === 0 && (
                            <div className="text-center py-10 text-slate-400">
                                <Clock size={32} className="mx-auto mb-2 opacity-50" />
                                <p>No events scheduled</p>
                            </div>
                        )}
                        {selectedEvents.map((evt, idx) => (
                            <div
                                key={idx}
                                onClick={() => evt.type !== 'compliance' && navigate(`/notices/${evt.notice.id}`)}
                                className={`p-3 rounded-lg border cursor-pointer hover:shadow-md transition-all group ${evt.type === 'hearing' ? 'bg-purple-50 border-purple-100 hover:border-purple-300 dark:bg-purple-900/20 dark:border-purple-800' :
                                    evt.type === 'compliance' ? 'bg-teal-50 border-teal-100 hover:border-teal-300 cursor-default dark:bg-teal-900/20 dark:border-teal-800' :
                                        evt.type === 'contest' ? 'bg-orange-50 border-orange-100 hover:border-orange-300 dark:bg-orange-900/20 dark:border-orange-800' :
                                            'bg-white border-slate-200 hover:border-blue-300 dark:bg-slate-800 dark:border-slate-700'
                                    }`}
                            >
                                <div className="flex justify-between items-start mb-2">
                                    <span className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${evt.type === 'hearing' ? 'bg-purple-200 text-purple-800 dark:bg-purple-800 dark:text-purple-200' :
                                        evt.type === 'compliance' ? 'bg-teal-200 text-teal-800 dark:bg-teal-800 dark:text-teal-200' :
                                            evt.type === 'contest' ? 'bg-orange-200 text-orange-900 dark:bg-orange-800 dark:text-orange-200' :
                                                'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-200'
                                        }`}>
                                        {evt.type === 'hearing' ? 'Hearing' : evt.type === 'compliance' ? 'Compliance' : evt.type === 'contest' ? 'Contest By' : 'Reply Due'}
                                    </span>
                                    {evt.notice && <span className="text-[10px] text-slate-400 font-mono">#{evt.notice.noticeNumber}</span>}
                                </div>

                                {evt.type === 'compliance' ? (
                                    <div>
                                        <h4 className="font-semibold text-slate-800 dark:text-slate-200 text-sm">{evt.title}</h4>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{evt.desc}</p>
                                    </div>
                                ) : (
                                    <>
                                        {/* Client Name */}
                                        <h4 className="font-semibold text-slate-800 dark:text-slate-200 text-sm group-hover:text-blue-600 transition-colors mb-0.5">
                                            {(() => {
                                                const taxpayer = taxpayers?.find(t => t.gstin === evt.notice.gstin);
                                                return taxpayer?.tradeName || evt.notice.legalName || evt.notice.gstin;
                                            })()}
                                        </h4>
                                        <div className="text-[10px] text-slate-500 font-mono mb-2">{evt.notice.gstin}</div>

                                        <div className="grid grid-cols-2 gap-2 text-xs mt-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                                            <div>
                                                <span className="block text-slate-400 text-[10px] uppercase font-bold">Status</span>
                                                <span className="font-medium text-slate-700 dark:text-slate-300">{evt.notice.status || 'Pending'}</span>
                                            </div>
                                            <div>
                                                <span className="block text-slate-400 text-[10px] uppercase font-bold">Action</span>
                                                <span className="font-medium text-slate-700 dark:text-slate-300">
                                                    {evt.type === 'hearing' ? 'Attend Hearing' :
                                                        evt.type === 'contest' ? 'File Appeal' :
                                                            'Submit Reply'}
                                                </span>
                                            </div>
                                        </div>

                                        {evt.type === 'hearing' && evt.hearingDetail && (
                                            <div className="mt-2 pt-2 border-t border-purple-200/50 dark:border-purple-800/50 flex flex-col gap-1 text-xs text-purple-700 dark:text-purple-300">
                                                <div className="flex items-center gap-2">
                                                    <Gavel size={12} />
                                                    <span>{evt.hearingDetail.time}</span>
                                                </div>
                                                <span className="truncate opacity-75">{evt.hearingDetail.venue}</span>
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default CalendarView;
