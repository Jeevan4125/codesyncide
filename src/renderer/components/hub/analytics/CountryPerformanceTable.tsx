// src/renderer/components/hub/analytics/CountryPerformanceTable.tsx
import React, { useState, useMemo } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Search,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  Table as TableIcon,
} from 'lucide-react';
import { CountryPerformance } from '../../../services/teamAnalyticsService';

interface CountryPerformanceTableProps {
  locations: CountryPerformance[];
  onSelectCountry?: (country: string) => void;
}

type SortField =
  | 'country'
  | 'activeUsers'
  | 'newUsers'
  | 'sessions'
  | 'averageDuration'
  | 'keyEvents'
  | 'engagementRate';

const formatDuration = (seconds: number) => {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export const CountryPerformanceTable: React.FC<CountryPerformanceTableProps> = ({
  locations,
  onSelectCountry,
}) => {
  const [search, setSearch] = useState('');
  const [sortField, setSortField] = useState<SortField>('activeUsers');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const filteredAndSorted = useMemo(() => {
    const list = locations.filter((loc) =>
      loc.country.toLowerCase().includes(search.toLowerCase()) ||
      loc.country_code.toLowerCase().includes(search.toLowerCase())
    );

    list.sort((a, b) => {
      let valA: any = a[sortField];
      let valB: any = b[sortField];

      if (typeof valA === 'string') {
        return sortAsc
          ? valA.localeCompare(valB)
          : valB.localeCompare(valA);
      }
      return sortAsc ? valA - valB : valB - valA;
    });

    return list;
  }, [locations, search, sortField, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / pageSize));
  const paginatedRows = filteredAndSorted.slice((page - 1) * pageSize, page * pageSize);

  // Maximum values for relative heat-map shading
  const maxActive = Math.max(...locations.map((l) => l.activeUsers), 1);
  const maxSessions = Math.max(...locations.map((l) => l.sessions), 1);
  const maxEvents = Math.max(...locations.map((l) => l.keyEvents), 1);

  return (
    <div
      className="rounded-xl border p-4 flex flex-col transition-all duration-300"
      style={{
        backgroundColor: 'var(--vsc-sideBar-background, #252526)',
        borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
      }}
    >
      {/* Header & Search */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2">
          <span className="p-1 rounded bg-sky-500/10 text-sky-400">
            <TableIcon size={14} />
          </span>
          <h2 className="text-xs font-semibold text-primary">Country Performance</h2>
        </div>

        <div className="relative w-full sm:w-56">
          <Search size={13} className="absolute left-2.5 top-2.5 text-secondary/60" />
          <input
            type="text"
            placeholder="Search country..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full bg-white/5 border rounded-lg pl-8 pr-3 py-1.5 text-xs text-primary placeholder-secondary/50 focus:outline-none focus:border-sky-500/50 transition-colors"
            style={{ borderColor: 'var(--vsc-side-bar-border, #3c3c3c)' }}
          />
        </div>
      </div>

      {/* Responsive Table */}
      <div className="overflow-x-auto rounded-lg border border-white/5">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr
              className="border-b text-[11px] font-semibold text-secondary/80 select-none"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.02)',
                borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
              }}
            >
              <th
                className="py-2.5 px-3 cursor-pointer hover:text-primary transition-colors"
                onClick={() => handleSort('country')}
              >
                <div className="flex items-center gap-1">
                  <span>Country</span>
                  {sortField === 'country' ? (
                    sortAsc ? <ChevronUp size={12} /> : <ChevronDown size={12} />
                  ) : (
                    <ArrowUpDown size={10} className="opacity-40" />
                  )}
                </div>
              </th>

              <th
                className="py-2.5 px-3 text-right cursor-pointer hover:text-primary transition-colors"
                onClick={() => handleSort('activeUsers')}
              >
                <div className="flex items-center justify-end gap-1">
                  <span>Active users</span>
                  {sortField === 'activeUsers' ? (
                    sortAsc ? <ChevronUp size={12} /> : <ChevronDown size={12} />
                  ) : (
                    <ArrowUpDown size={10} className="opacity-40" />
                  )}
                </div>
              </th>

              <th
                className="py-2.5 px-3 text-right cursor-pointer hover:text-primary transition-colors"
                onClick={() => handleSort('newUsers')}
              >
                <div className="flex items-center justify-end gap-1">
                  <span>New users</span>
                  {sortField === 'newUsers' ? (
                    sortAsc ? <ChevronUp size={12} /> : <ChevronDown size={12} />
                  ) : (
                    <ArrowUpDown size={10} className="opacity-40" />
                  )}
                </div>
              </th>

              <th
                className="py-2.5 px-3 text-right cursor-pointer hover:text-primary transition-colors"
                onClick={() => handleSort('sessions')}
              >
                <div className="flex items-center justify-end gap-1">
                  <span>Sessions</span>
                  {sortField === 'sessions' ? (
                    sortAsc ? <ChevronUp size={12} /> : <ChevronDown size={12} />
                  ) : (
                    <ArrowUpDown size={10} className="opacity-40" />
                  )}
                </div>
              </th>

              <th
                className="py-2.5 px-3 text-right cursor-pointer hover:text-primary transition-colors"
                onClick={() => handleSort('averageDuration')}
              >
                <div className="flex items-center justify-end gap-1">
                  <span>Average session duration</span>
                  {sortField === 'averageDuration' ? (
                    sortAsc ? <ChevronUp size={12} /> : <ChevronDown size={12} />
                  ) : (
                    <ArrowUpDown size={10} className="opacity-40" />
                  )}
                </div>
              </th>

              <th
                className="py-2.5 px-3 text-right cursor-pointer hover:text-primary transition-colors"
                onClick={() => handleSort('keyEvents')}
              >
                <div className="flex items-center justify-end gap-1">
                  <span>Key events</span>
                  {sortField === 'keyEvents' ? (
                    sortAsc ? <ChevronUp size={12} /> : <ChevronDown size={12} />
                  ) : (
                    <ArrowUpDown size={10} className="opacity-40" />
                  )}
                </div>
              </th>

              <th
                className="py-2.5 px-3 text-right cursor-pointer hover:text-primary transition-colors"
                onClick={() => handleSort('engagementRate')}
              >
                <div className="flex items-center justify-end gap-1">
                  <span>Engagement rate</span>
                  {sortField === 'engagementRate' ? (
                    sortAsc ? <ChevronUp size={12} /> : <ChevronDown size={12} />
                  ) : (
                    <ArrowUpDown size={10} className="opacity-40" />
                  )}
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            {paginatedRows.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-8 text-secondary/50">
                  No country records found matching &quot;{search}&quot;.
                </td>
              </tr>
            ) : (
              paginatedRows.map((row) => {
                const activeIntensity = Math.min(0.2, (row.activeUsers / maxActive) * 0.2);
                const sessionIntensity = Math.min(0.2, (row.sessions / maxSessions) * 0.2);
                const eventsIntensity = Math.min(0.2, (row.keyEvents / maxEvents) * 0.2);

                return (
                  <tr
                    key={row.country_code}
                    className="border-b border-white/5 hover:bg-sky-500/10 cursor-pointer transition-all duration-150 group"
                    onClick={() => onSelectCountry && onSelectCountry(row.country)}
                  >
                    {/* Country Name & Flag preview */}
                    <td className="py-2.5 px-3 font-medium text-primary flex items-center gap-2">
                      <span className="w-5 h-3.5 bg-white/10 rounded-sm flex items-center justify-center text-[9px] font-mono text-sky-400 group-hover:shadow-[0_0_8px_#38bdf8]">
                        {row.country_code}
                      </span>
                      <span className="group-hover:text-sky-300 transition-colors">
                        {row.country}
                      </span>
                    </td>

                    {/* Active Users with heat-shading */}
                    <td
                      className="py-2.5 px-3 text-right font-medium text-sky-400"
                      style={{
                        backgroundColor: `rgba(56, 189, 248, ${activeIntensity})`,
                      }}
                    >
                      {row.activeUsers}
                    </td>

                    {/* New Users */}
                    <td className="py-2.5 px-3 text-right text-emerald-400">
                      {row.newUsers}
                    </td>

                    {/* Sessions with heat-shading */}
                    <td
                      className="py-2.5 px-3 text-right font-medium text-amber-400"
                      style={{
                        backgroundColor: `rgba(251, 191, 36, ${sessionIntensity})`,
                      }}
                    >
                      {row.sessions}
                    </td>

                    {/* Average Session Duration */}
                    <td className="py-2.5 px-3 text-right font-mono text-primary/90">
                      {formatDuration(row.averageDuration)}
                    </td>

                    {/* Key Events with heat-shading */}
                    <td
                      className="py-2.5 px-3 text-right font-medium text-purple-400"
                      style={{
                        backgroundColor: `rgba(168, 85, 247, ${eventsIntensity})`,
                      }}
                    >
                      {row.keyEvents}
                    </td>

                    {/* Engagement Rate with green highlight pill */}
                    <td className="py-2.5 px-3 text-right">
                      <span
                        className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold text-emerald-300"
                        style={{
                          backgroundColor: `rgba(74, 222, 128, ${Math.min(0.25, (row.engagementRate / 100) * 0.25)})`,
                        }}
                      >
                        {row.engagementRate}%
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Controls */}
      <div className="flex items-center justify-between mt-3 text-xs text-secondary/70">
        <div>
          Showing{' '}
          <span className="font-medium text-primary">
            {filteredAndSorted.length > 0 ? (page - 1) * pageSize + 1 : 0}
          </span>{' '}
          -{' '}
          <span className="font-medium text-primary">
            {Math.min(page * pageSize, filteredAndSorted.length)}
          </span>{' '}
          of{' '}
          <span className="font-medium text-primary">{filteredAndSorted.length}</span> countries
        </div>

        <div className="flex items-center gap-1">
          <button
            disabled={page === 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="p-1 rounded border border-white/10 hover:bg-white/5 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft size={14} />
          </button>
          <span className="px-2 font-mono text-[11px]">
            {page} / {totalPages}
          </span>
          <button
            disabled={page === totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="p-1 rounded border border-white/10 hover:bg-white/5 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default CountryPerformanceTable;
