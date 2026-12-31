import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ClipboardCheck,
  Clock,
  Sparkles,
  X,
} from 'lucide-react';
import type { TimelineItem, WeekSchedule } from '../data/stage3MockData';

interface ScheduleTimelineCardProps {
  weeks: WeekSchedule[];
}

export function ScheduleTimelineCard({ weeks }: ScheduleTimelineCardProps) {
  const [selectedWeekId, setSelectedWeekId] = useState(weeks[0]?.id ?? '');
  const [weekDropdownOpen, setWeekDropdownOpen] = useState(false);
  const [completedOverrides, setCompletedOverrides] = useState<Record<string, boolean>>({});
  const [activeItem, setActiveItem] = useState<TimelineItem | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!weekDropdownOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setWeekDropdownOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setWeekDropdownOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClick);
    };
  }, [weekDropdownOpen]);

  const currentWeek = weeks.find((w) => w.id === selectedWeekId) ?? weeks[0];
  if (!currentWeek) return null;

  const isCompleted = (item: TimelineItem) =>
    completedOverrides[item.id] ?? item.completed;

  const toggleItemDone = (item: TimelineItem) => {
    setCompletedOverrides((prev) => ({
      ...prev,
      [item.id]: !isCompleted(item),
    }));
  };

  return (
    <section className="space-y-4">
      {/* Header Row: Your Schedule + Week Selector Pill */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-[19px] font-bold tracking-tight text-[#1C1917]">
            Your Schedule
          </h3>
        </div>

        <div ref={dropdownRef} className="relative flex flex-col items-end">
          <button
            type="button"
            onClick={() => setWeekDropdownOpen((o) => !o)}
            className="inline-flex items-center gap-2.5 rounded-xl border border-[#E7E2D8] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#1C1917] shadow-card transition-colors hover:bg-[#FAF8F5]"
          >
            {/* Mini green progress ring matching screenshot */}
            <span
              className="flex h-4 w-4 items-center justify-center rounded-full"
              style={{
                background: `conic-gradient(#10b981 ${currentWeek.progressPercent}%, #e2e8f0 0)`,
              }}
            >
              <span className="h-2 w-2 rounded-full bg-white" />
            </span>
            <span>{currentWeek.label}</span>
            <ChevronDown className="h-4 w-4 text-[#78716C]" />
          </button>
          <span className="mt-1 text-[11px] font-medium text-[#78716C]">
            {currentWeek.dateRange}
          </span>

          {weekDropdownOpen && weeks.length > 1 && (
            <div className="absolute right-0 top-11 z-20 w-48 rounded-xl border border-[#E7E2D8] bg-white p-1.5 shadow-float">
              {weeks.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => {
                    setSelectedWeekId(w.id);
                    setWeekDropdownOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium ${
                    w.id === currentWeek.id
                      ? 'bg-[#E6F2EE] font-semibold text-[#1B5E4A]'
                      : 'text-[#1C1917] hover:bg-[#FAF8F5]'
                  }`}
                >
                  <span>{w.label}</span>
                  <span className="text-[11px] text-[#78716C]">{w.progressPercent}%</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Main White Card with Signature Soft Pastel Gradient Header */}
      <div className="overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-card">
        <div className="schedule-pastel-header border-b border-[#E7E2D8] px-6 py-5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
            {currentWeek.courseEyebrow}
          </div>
          <h4 className="mt-1 text-[17px] font-bold text-[#1C1917]">
            {currentWeek.moduleTitle}
          </h4>
        </div>

        {/* Vertical Timeline Stepper Body */}
        <div className="space-y-6 px-6 py-6">
          {currentWeek.topics.map((topic) => {
            const doneCount = topic.items.filter(isCompleted).length;
            const totalCount = topic.items.length;

            return (
              <div key={topic.id} className="relative pl-9">
                {/* Vertical connector line */}
                <div className="absolute bottom-3 left-[13px] top-3 w-[1.5px] bg-[#E7E2D8]" />

                {/* Topic header row */}
                <div className="relative mb-4 flex items-center gap-3">
                  <span className="absolute -left-9 flex h-7 w-7 items-center justify-center rounded-full border-2 border-emerald-500 bg-white shadow-sm">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  </span>
                  <div>
                    <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#78716C]">
                      {topic.topicLabel}
                    </div>
                    <div className="text-[14px] font-bold text-[#1C1917]">
                      {topic.title.replace(/\(\d+\/\d+\)/, '').trim()}{' '}
                      <span className="font-semibold text-[#78716C]">
                        ({doneCount}/{totalCount})
                      </span>
                    </div>
                  </div>
                </div>

                {/* Child items */}
                <div className="space-y-3">
                  {topic.items.map((item) => {
                    const done = isCompleted(item);
                    const ItemIcon =
                      item.kind === 'assessment' ? ClipboardCheck : BookOpen;

                    return (
                      <div
                        key={item.id}
                        onClick={() => setActiveItem(item)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => e.key === 'Enter' && setActiveItem(item)}
                        className="group relative flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-transparent px-3 py-2.5 transition-all hover:border-[#E7E2D8] hover:bg-[#FAF8F5]/80"
                      >
                        {/* Timeline node circle */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleItemDone(item);
                          }}
                          title={done ? 'Mark incomplete' : 'Mark complete'}
                          className={`absolute -left-[34px] flex h-[18px] w-[18px] items-center justify-center rounded-full border transition-colors ${
                            done
                              ? 'border-emerald-500 bg-emerald-500 text-white'
                              : 'border-[#D6D0C4] bg-white hover:border-[#1B5E4A]'
                          }`}
                        >
                          {done && <Check className="h-3 w-3 stroke-[3]" />}
                        </button>

                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <ItemIcon
                              className={`h-4 w-4 shrink-0 ${
                                item.kind === 'assessment'
                                  ? 'text-[#C85A32]'
                                  : 'text-emerald-600'
                              }`}
                            />
                            <span className="truncate text-[14px] font-semibold text-[#1C1917] group-hover:text-[#1C1917]">
                              {item.title}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pl-6 text-[12px] text-[#57534E]">
                            <span>{item.durationOrTime}</span>
                            <span className="text-[#D6D0C4]">•</span>
                            <span className="font-semibold text-[#C85A32]">
                              {item.categoryLabel}
                            </span>
                            <span className="text-[#D6D0C4]">•</span>
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
                              <Sparkles className="h-3 w-3" />
                              {item.pointsOrMeta}
                            </span>
                          </div>
                        </div>

                        <ArrowRight className="h-4 w-4 shrink-0 text-[#78716C] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1C1917]" />
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Interactive Timeline Item Detail Modal/Drawer */}
      {activeItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/35 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-float">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F2EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#1B5E4A]">
                  <Clock className="h-3 w-3" />
                  {activeItem.durationOrTime}
                </span>
                <h4 className="mt-2 text-base font-bold text-[#1C1917]">
                  {activeItem.title}
                </h4>
                <p className="mt-0.5 text-xs font-medium text-[#57534E]">
                  {activeItem.roomOrOwner}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                className="rounded-lg p-1 text-[#78716C] hover:bg-[#F2EFE9] hover:text-[#1C1917]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-[#E7E2D8] bg-[#FAF8F5] p-3.5 text-sm text-[#1C1917]">
              {activeItem.detailNote}
            </div>

            <div className="mt-5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => toggleItemDone(activeItem)}
                className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                  isCompleted(activeItem)
                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                    : 'bg-[#1B5E4A] text-white hover:bg-[#144738]'
                }`}
              >
                {isCompleted(activeItem) ? 'Completed ✓ (Undo)' : 'Mark as Completed'}
              </button>
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                className="rounded-xl border border-[#E7E2D8] px-4 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#FAF8F5]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
