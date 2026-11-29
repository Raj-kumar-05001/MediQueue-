import React from 'react';
import EmptyState from './EmptyState';

function getNestedValue(obj, path) {
  if (!obj || !path) return undefined;
  if (typeof path === 'function') return path(obj);
  return String(path)
    .split('.')
    .reduce((acc, part) => (acc != null ? acc[part] : undefined), obj);
}

const ALIGN_CLASSES = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

const DataTable = ({
  columns = [],
  data = [],
  loading = false,
  emptyMessage = 'No records available',
  emptyDescription = '',
  emptyAction = null,
  onRowClick = null,
  rowKey = '_id',
  striped = true,
  hoverable = true,
  skeletonRows = 5,
  className = '',
}) => {
  const safeData = Array.isArray(data) ? data : [];
  const safeColumns = Array.isArray(columns) ? columns : [];

  const getRowId = (row, rowIndex) => {
    if (typeof rowKey === 'function') return rowKey(row, rowIndex);
    return row?.[rowKey] ?? row?.id ?? rowIndex;
  };

  if (!loading && safeData.length === 0) {
    return (
      <EmptyState
        title={emptyMessage}
        message={emptyDescription}
        action={emptyAction}
        className={className}
      />
    );
  }

  return (
    <div
      className={`bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden ${className}`}
    >
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200">
          <thead className="bg-slate-50/90">
            <tr>
              {safeColumns.map((col, colIndex) => {
                const headerLabel = col.label ?? col.title ?? col.header ?? '';
                const align = ALIGN_CLASSES[col.align] || 'text-left';
                return (
                  <th
                    key={col.key || col.accessor || colIndex}
                    scope="col"
                    style={col.width ? { width: col.width } : undefined}
                    className={`px-4 sm:px-5 py-3.5 text-xs font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap ${align} ${
                      col.headerClassName || ''
                    }`}
                  >
                    {headerLabel}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 bg-white">
            {loading
              ? Array.from({ length: skeletonRows }).map((_, rowIdx) => (
                  <tr key={`skeleton-${rowIdx}`} className="animate-pulse">
                    {safeColumns.map((col, colIdx) => (
                      <td
                        key={`skeleton-cell-${rowIdx}-${colIdx}`}
                        className="px-4 sm:px-5 py-4 whitespace-nowrap"
                      >
                        <div
                          className={`h-4 bg-slate-200/80 rounded-md ${
                            colIdx === 0
                              ? 'w-32'
                              : colIdx === safeColumns.length - 1
                              ? 'w-16 ml-auto'
                              : 'w-24'
                          }`}
                        />
                      </td>
                    ))}
                  </tr>
                ))
              : safeData.map((row, rowIndex) => {
                  const isClickable = typeof onRowClick === 'function';
                  const stripeClass =
                    striped && rowIndex % 2 === 1 ? 'bg-slate-50/60' : 'bg-white';
                  const hoverClass = hoverable
                    ? 'hover:bg-teal-50/40'
                    : '';
                  const interactiveClass = isClickable
                    ? 'cursor-pointer focus:outline-none focus:bg-teal-50/60'
                    : '';

                  return (
                    <tr
                      key={getRowId(row, rowIndex)}
                      tabIndex={isClickable ? 0 : undefined}
                      onClick={
                        isClickable ? () => onRowClick(row, rowIndex) : undefined
                      }
                      onKeyDown={
                        isClickable
                          ? (e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                onRowClick(row, rowIndex);
                              }
                            }
                          : undefined
                      }
                      className={`transition-colors duration-150 ${stripeClass} ${hoverClass} ${interactiveClass}`}
                    >
                      {safeColumns.map((col, colIndex) => {
                        const fieldPath = col.accessor ?? col.key;
                        const cellValue = getNestedValue(row, fieldPath);
                        const align = ALIGN_CLASSES[col.align] || 'text-left';

                        return (
                          <td
                            key={col.key || col.accessor || colIndex}
                            className={`px-4 sm:px-5 py-3.5 text-sm text-slate-700 whitespace-nowrap ${align} ${
                              col.className || ''
                            }`}
                          >
                            {typeof col.render === 'function'
                              ? col.render(cellValue, row, rowIndex)
                              : cellValue ?? '—'}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default DataTable;
