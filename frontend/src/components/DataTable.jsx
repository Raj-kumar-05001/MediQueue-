import { Inbox } from 'lucide-react';

/**
 * Reusable responsive data table with loading skeleton, row click, and empty state.
 */
export default function DataTable({
  columns = [],
  data = [],
  loading = false,
  emptyMessage = 'No records found.',
  emptyDescription,
  emptyIcon: EmptyIcon = Inbox,
  onRowClick,
  rowKey = (row, index) => row?._id || row?.id || index,
  skeletonRows = 5,
  className = '',
}) {
  const getKey = (row, index) =>
    typeof rowKey === 'function' ? rowKey(row, index) : row?.[rowKey] ?? index;

  const getAlignClass = (align) => {
    if (align === 'right') return 'text-right';
    if (align === 'center') return 'text-center';
    return 'text-left';
  };

  return (
    <div className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs ${className}`}>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200">
          <thead className="bg-slate-50">
            <tr>
              {columns.map((col, idx) => (
                <th
                  key={col.key || idx}
                  scope="col"
                  className={`px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap ${getAlignClass(
                    col.align
                  )} ${col.headerClassName || ''}`}
                >
                  {col.label || col.header}
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 bg-white">
            {loading ? (
              Array.from({ length: skeletonRows }).map((_, rowIdx) => (
                <tr key={`skeleton-${rowIdx}`}>
                  {columns.map((col, colIdx) => (
                    <td key={`skeleton-${rowIdx}-${col.key || colIdx}`} className="px-4 py-4">
                      <div className="h-4 w-full max-w-[160px] animate-pulse rounded bg-slate-200" />
                    </td>
                  ))}
                </tr>
              ))
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={Math.max(columns.length, 1)} className="px-6 py-12 text-center">
                  <div className="mx-auto flex max-w-sm flex-col items-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                      <EmptyIcon className="h-6 w-6" />
                    </div>
                    <p className="mt-3 text-sm font-semibold text-slate-800">{emptyMessage}</p>
                    {emptyDescription && (
                      <p className="mt-1 text-xs text-slate-500">{emptyDescription}</p>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              data.map((row, rowIdx) => (
                <tr
                  key={getKey(row, rowIdx)}
                  onClick={onRowClick ? () => onRowClick(row, rowIdx) : undefined}
                  className={
                    onRowClick
                      ? 'cursor-pointer transition-colors hover:bg-teal-50/50'
                      : 'transition-colors hover:bg-slate-50/70'
                  }
                >
                  {columns.map((col, colIdx) => (
                    <td
                      key={col.key || colIdx}
                      className={`px-4 py-3.5 text-sm text-slate-700 ${getAlignClass(col.align)} ${
                        col.className || ''
                      }`}
                    >
                      {col.render ? col.render(row, rowIdx) : row?.[col.key] ?? '—'}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
