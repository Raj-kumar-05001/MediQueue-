import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function Pagination({
  page = 1,
  totalPages = 1,
  total = 0,
  limit = 10,
  onPageChange,
  className = '',
}) {
  const safeTotalPages = Math.max(1, totalPages || Math.ceil(total / limit) || 1);
  const safePage = Math.min(Math.max(1, page), safeTotalPages);

  if (total === 0 && safeTotalPages <= 1) {
    return null;
  }

  const startItem = total === 0 ? 0 : (safePage - 1) * limit + 1;
  const endItem = Math.min(safePage * limit, total);

  const buildPages = () => {
    const pages = [];
    const delta = 1;
    const left = Math.max(2, safePage - delta);
    const right = Math.min(safeTotalPages - 1, safePage + delta);

    pages.push(1);
    if (left > 2) pages.push('ellipsis-left');
    for (let i = left; i <= right; i++) pages.push(i);
    if (right < safeTotalPages - 1) pages.push('ellipsis-right');
    if (safeTotalPages > 1) pages.push(safeTotalPages);
    return pages;
  };

  return (
    <div
      className={`flex flex-col sm:flex-row items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm ${className}`}
    >
      <p className="text-xs sm:text-sm text-slate-600">
        Showing <span className="font-semibold text-slate-900">{startItem}</span> to{' '}
        <span className="font-semibold text-slate-900">{endItem}</span> of{' '}
        <span className="font-semibold text-slate-900">{total}</span> results
      </p>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange?.(safePage - 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Prev
        </button>

        {buildPages().map((item) =>
          typeof item === 'string' ? (
            <span key={item} className="px-2 text-xs text-slate-400">
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              onClick={() => onPageChange?.(item)}
              className={`h-8 min-w-[2rem] rounded-lg px-2 text-xs font-semibold transition-colors ${
                item === safePage
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {item}
            </button>
          )
        )}

        <button
          type="button"
          disabled={safePage >= safeTotalPages}
          onClick={() => onPageChange?.(safePage + 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
