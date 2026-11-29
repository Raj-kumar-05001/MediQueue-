import React from 'react';
import {
  FiChevronLeft,
  FiChevronRight,
  FiChevronsLeft,
  FiChevronsRight,
} from 'react-icons/fi';

function buildPageNumbers(currentPage, totalPages, siblingCount = 1) {
  const totalSlots = siblingCount * 2 + 5;
  if (totalPages <= totalSlots) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const leftSibling = Math.max(currentPage - siblingCount, 1);
  const rightSibling = Math.min(currentPage + siblingCount, totalPages);

  const showLeftEllipsis = leftSibling > 2;
  const showRightEllipsis = rightSibling < totalPages - 1;

  const pages = [1];

  if (showLeftEllipsis) {
    pages.push('ellipsis-left');
  } else {
    for (let i = 2; i < leftSibling; i += 1) {
      pages.push(i);
    }
  }

  for (let i = Math.max(leftSibling, 2); i <= Math.min(rightSibling, totalPages - 1); i += 1) {
    pages.push(i);
  }

  if (showRightEllipsis) {
    pages.push('ellipsis-right');
  } else {
    for (let i = rightSibling + 1; i < totalPages; i += 1) {
      pages.push(i);
    }
  }

  if (totalPages > 1) {
    pages.push(totalPages);
  }

  return pages;
}

const Pagination = ({
  currentPage,
  page,
  totalPages = 1,
  totalItems = null,
  pageSize = null,
  limit = null,
  itemLabel = 'results',
  onPageChange,
  siblingCount = 1,
  showFirstLast = false,
  showSummary = true,
  className = '',
}) => {
  const activePage = Math.max(1, Number(currentPage ?? page ?? 1));
  const safeTotalPages = Math.max(1, Number(totalPages || 1));
  const resolvedPageSize = pageSize ?? limit;

  if (safeTotalPages <= 1 && (totalItems === null || totalItems === undefined)) {
    return null;
  }

  if (safeTotalPages <= 1) {
    return null;
  }

  const pageNumbers = buildPageNumbers(activePage, safeTotalPages, siblingCount);

  const startItem =
    totalItems && resolvedPageSize
      ? (activePage - 1) * resolvedPageSize + 1
      : null;
  const endItem =
    totalItems && resolvedPageSize
      ? Math.min(activePage * resolvedPageSize, totalItems)
      : null;

  const handlePageSelect = (nextPage) => {
    if (
      nextPage < 1 ||
      nextPage > safeTotalPages ||
      nextPage === activePage ||
      typeof onPageChange !== 'function'
    ) {
      return;
    }
    onPageChange(nextPage);
  };

  return (
    <div
      className={`flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-200/80 ${className}`}
    >
      {showSummary && (
        <p className="text-xs sm:text-sm text-slate-500">
          {startItem !== null && endItem !== null ? (
            <>
              Showing{' '}
              <span className="font-semibold text-slate-800">{startItem}</span>
              –
              <span className="font-semibold text-slate-800">{endItem}</span> of{' '}
              <span className="font-semibold text-slate-800">{totalItems}</span>{' '}
              {itemLabel}
            </>
          ) : (
            <>
              Page{' '}
              <span className="font-semibold text-slate-800">{activePage}</span>{' '}
              of{' '}
              <span className="font-semibold text-slate-800">
                {safeTotalPages}
              </span>
              {typeof totalItems === 'number' && (
                <span>
                  {' '}
                  ({totalItems} {itemLabel})
                </span>
              )}
            </>
          )}
        </p>
      )}

      <nav
        aria-label="Pagination"
        className="inline-flex items-center gap-1 flex-wrap justify-center"
      >
        {showFirstLast && (
          <button
            type="button"
            onClick={() => handlePageSelect(1)}
            disabled={activePage <= 1}
            aria-label="First page"
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-teal-700 hover:border-teal-200 focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:opacity-40 disabled:pointer-events-none transition-colors"
          >
            <FiChevronsLeft className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={() => handlePageSelect(activePage - 1)}
          disabled={activePage <= 1}
          aria-label="Previous page"
          className="inline-flex items-center gap-1 h-9 px-3 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-teal-700 hover:border-teal-200 focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:opacity-40 disabled:pointer-events-none transition-colors"
        >
          <FiChevronLeft className="w-4 h-4" />
          <span className="hidden sm:inline">Previous</span>
        </button>

        {pageNumbers.map((item) =>
          typeof item === 'string' ? (
            <span
              key={item}
              aria-hidden="true"
              className="px-2 text-sm text-slate-400 select-none"
            >
              &hellip;
            </span>
          ) : (
            <button
              key={item}
              type="button"
              onClick={() => handlePageSelect(item)}
              aria-label={`Page ${item}`}
              aria-current={item === activePage ? 'page' : undefined}
              className={`min-w-[2.25rem] h-9 px-3 rounded-xl text-sm font-semibold tabular-nums transition-all focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                item === activePage
                  ? 'bg-teal-600 text-white shadow-sm shadow-teal-600/25'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-teal-50/70 hover:text-teal-700 hover:border-teal-200'
              }`}
            >
              {item}
            </button>
          )
        )}

        <button
          type="button"
          onClick={() => handlePageSelect(activePage + 1)}
          disabled={activePage >= safeTotalPages}
          aria-label="Next page"
          className="inline-flex items-center gap-1 h-9 px-3 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-teal-700 hover:border-teal-200 focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:opacity-40 disabled:pointer-events-none transition-colors"
        >
          <span className="hidden sm:inline">Next</span>
          <FiChevronRight className="w-4 h-4" />
        </button>

        {showFirstLast && (
          <button
            type="button"
            onClick={() => handlePageSelect(safeTotalPages)}
            disabled={activePage >= safeTotalPages}
            aria-label="Last page"
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-teal-700 hover:border-teal-200 focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:opacity-40 disabled:pointer-events-none transition-colors"
          >
            <FiChevronsRight className="w-4 h-4" />
          </button>
        )}
      </nav>
    </div>
  );
};

export default Pagination;
