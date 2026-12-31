import { useMemo, useState, type ReactNode } from 'react';
import { ArrowUpDown, Download, Search } from 'lucide-react';

export function AttendanceRing({
  percent,
  size = 64,
  label = 'Attendance',
}: {
  percent: number;
  size?: number;
  label?: string;
}) {
  const stroke = 6;
  const radius = (size - stroke) / 2;
  const circ = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circ - (clamped / 100) * circ;
  const color = clamped >= 75 ? '#1B5E4A' : clamped >= 65 ? '#B45309' : '#BE123C';

  return (
    <div className="inline-flex items-center gap-3">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#EAE5DC"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeDasharray={circ}
            strokeDashoffset={offset}
            strokeLinecap="round"
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center font-mono text-xs font-bold tabular-nums text-[#1C1917]">
          {clamped}%
        </span>
      </div>
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
          {label}
        </div>
        <div className="text-xs font-semibold text-[#1C1917]">
          {clamped >= 75 ? 'Safe (>= 75%)' : 'Below 75% rule'}
        </div>
      </div>
    </div>
  );
}

export interface ColumnDef<T> {
  key: string;
  label: string;
  sortValue?: (row: T) => string | number;
  render: (row: T) => ReactNode;
}

export function DataTable<T>({
  rows,
  columns,
  getRowId,
  searchPlaceholder = 'Search records...',
  searchText,
  exportName,
}: {
  rows: T[];
  columns: ColumnDef<T>[];
  getRowId: (row: T) => string;
  searchPlaceholder?: string;
  searchText: (row: T) => string;
  exportName?: string;
}) {
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortAsc, setSortAsc] = useState(true);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = q ? rows.filter((r) => searchText(r).toLowerCase().includes(q)) : rows;
    if (!sortKey) return base;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return base;
    const getVal = col.sortValue;
    return [...base].sort((a, b) => {
      const av = getVal(a);
      const bv = getVal(b);
      const cmp = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv));
      return sortAsc ? cmp : -cmp;
    });
  }, [rows, query, searchText, sortKey, sortAsc, columns]);

  const handleExportCsv = () => {
    if (!exportName) return;
    const header = columns.map((c) => `"${c.label}"`).join(',');
    const body = filtered
      .map((r) =>
        columns
          .map((c) => `"${String(c.sortValue ? c.sortValue(r) : '').replace(/"/g, '""')}"`)
          .join(','),
      )
      .join('\n');
    const blob = new Blob([`${header}\n${body}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${exportName}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className="h-10 w-full rounded-lg border border-[#E7E2D8] bg-white pl-9 pr-3 text-sm text-[#1C1917] placeholder:text-[#78716C]"
          />
        </div>
        {exportName && (
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E7E2D8] bg-white px-3 text-xs font-semibold text-[#57534E] hover:bg-[#EAE5DC]"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-x-auto rounded-xl border border-[#E7E2D8] bg-white md:block">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-[#E7E2D8] bg-[#FAF8F5] text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
              {columns.map((c) => (
                <th key={c.key} className="px-4 py-3">
                  {c.sortValue ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (sortKey === c.key) setSortAsc((v) => !v);
                        else {
                          setSortKey(c.key);
                          setSortAsc(true);
                        }
                      }}
                      className="inline-flex items-center gap-1 hover:text-[#1C1917]"
                    >
                      <span>{c.label}</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  ) : (
                    c.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7E2D8]">
            {filtered.map((row) => (
              <tr key={getRowId(row)} className="hover:bg-[#FAF8F5]">
                {columns.map((c) => (
                  <td key={c.key} className="px-4 py-3 text-[#1C1917]">
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Stacked Cards */}
      <div className="space-y-2.5 md:hidden">
        {filtered.map((row) => (
          <div
            key={getRowId(row)}
            className="space-y-2 rounded-xl border border-[#E7E2D8] bg-white p-4 shadow-card"
          >
            {columns.map((c) => (
              <div key={c.key} className="flex items-center justify-between gap-3 text-xs">
                <span className="font-semibold text-[#78716C]">{c.label}</span>
                <span className="text-right font-medium text-[#1C1917]">{c.render(row)}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
