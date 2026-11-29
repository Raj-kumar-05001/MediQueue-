import { useCallback, useEffect, useMemo, useState } from 'react';
import { Filter, RefreshCw, Search, Stethoscope, X } from 'lucide-react';
import toast from 'react-hot-toast';
import doctorService from '../../services/doctorService';
import { getApiErrorMessage } from '../../services/api';
import DoctorCard from '../../components/doctors/DoctorCard';
import DoctorCardSkeleton from '../../components/doctors/DoctorCardSkeleton';
import Pagination from '../../components/common/Pagination';

const PAGE_SIZE = 9;

export default function DoctorListPage() {
  const [doctors, setDoctors] = useState([]);
  const [specializations, setSpecializations] = useState([]);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedSpecialization, setSelectedSpecialization] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Debounce search input to minimize redundant requests while typing
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Populate specialization dropdown from active doctors in clinic
  useEffect(() => {
    let active = true;
    async function loadSpecializations() {
      try {
        const res = await doctorService.getDoctors({ page: 1, limit: 100 });
        if (!active) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        const uniqueSpecs = Array.from(
          new Set(list.map((d) => d.specialization?.trim()).filter(Boolean))
        ).sort((a, b) => a.localeCompare(b));
        setSpecializations(uniqueSpecs);
      } catch {
        // Non-blocking: main list fetch handles user-facing error states
      }
    }
    loadSpecializations();
    return () => {
      active = false;
    };
  }, []);

  const fetchDoctors = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      // Backend /api/doctors filters by `search` (matching name OR specialization).
      // When a specialization dropdown filter is active, fetch matching set and apply exact specialization filter cleanly.
      if (selectedSpecialization) {
        const res = await doctorService.getDoctors({
          page: 1,
          limit: 100,
          search: debouncedSearch,
        });
        const allMatching = Array.isArray(res?.data) ? res.data : [];
        const filtered = allMatching.filter(
          (doc) =>
            doc.specialization?.toLowerCase() === selectedSpecialization.toLowerCase()
        );
        const computedTotalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
        const safePage = Math.min(page, computedTotalPages);
        const startIdx = (safePage - 1) * PAGE_SIZE;

        setDoctors(filtered.slice(startIdx, startIdx + PAGE_SIZE));
        setTotal(filtered.length);
        setTotalPages(computedTotalPages);
      } else {
        const res = await doctorService.getDoctors({
          page,
          limit: PAGE_SIZE,
          search: debouncedSearch,
        });
        const list = Array.isArray(res?.data) ? res.data : [];
        setDoctors(list);
        setTotal(typeof res?.total === 'number' ? res.total : list.length);
        setTotalPages(Math.max(1, res?.totalPages || 1));
      }
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Failed to load doctors directory.');
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, selectedSpecialization]);

  useEffect(() => {
    fetchDoctors();
  }, [fetchDoctors]);

  const hasActiveFilters = useMemo(
    () => Boolean(searchInput.trim() || selectedSpecialization),
    [searchInput, selectedSpecialization]
  );

  const handleResetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setSelectedSpecialization('');
    setPage(1);
  };

  const handleSpecializationChange = (e) => {
    setSelectedSpecialization(e.target.value);
    setPage(1);
  };

  const handlePageChange = (nextPage) => {
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="bg-slate-50 min-h-[calc(100vh-4rem)] pb-16">
      {/* Header Banner */}
      <section className="bg-gradient-to-br from-blue-700 via-blue-600 to-cyan-600 text-white py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-blue-50 backdrop-blur-sm">
              <Stethoscope className="h-3.5 w-3.5" />
              Clinic Specialist Directory
            </span>
            <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight">
              Find Your Doctor &amp; Book Instantly
            </h1>
            <p className="mt-2.5 text-base sm:text-lg text-blue-100">
              Browse verified physicians by specialty, review consultation fees, and check real-time
              slot availability.
            </p>
          </div>
        </div>
      </section>

      {/* Search & Filter Controls */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-7">
        <div className="rounded-2xl bg-white p-4 sm:p-5 border border-slate-200/90 shadow-medical-md">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-center">
            {/* Search Input */}
            <div className="md:col-span-7 relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by doctor name or specialization..."
                aria-label="Search doctors"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-11 pr-10 py-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Specialization Dropdown */}
            <div className="md:col-span-4 relative">
              <Filter className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
              <select
                value={selectedSpecialization}
                onChange={handleSpecializationChange}
                aria-label="Filter by specialization"
                className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-9 py-3 text-sm font-medium text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all"
              >
                <option value="">All Specializations</option>
                {specializations.map((spec) => (
                  <option key={spec} value={spec}>
                    {spec}
                  </option>
                ))}
              </select>
            </div>

            {/* Reset Button */}
            <div className="md:col-span-1 flex justify-end">
              <button
                type="button"
                onClick={handleResetFilters}
                disabled={!hasActiveFilters}
                title="Reset filters"
                className="w-full md:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 hover:text-blue-600 disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                <RefreshCw className="h-4 w-4" />
                <span className="md:hidden">Reset</span>
              </button>
            </div>
          </div>
        </div>

        {/* Active Filter Meta */}
        {!loading && !error && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
            <p>
              Showing <span className="font-bold text-slate-900">{doctors.length}</span> of{' '}
              <span className="font-bold text-slate-900">{total}</span> available{' '}
              {total === 1 ? 'doctor' : 'doctors'}
              {selectedSpecialization && (
                <span>
                  {' '}
                  in <span className="font-semibold text-blue-700">{selectedSpecialization}</span>
                </span>
              )}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 underline"
              >
                Clear all filters
              </button>
            )}
          </div>
        )}

        {/* Main Directory Area */}
        <div className="mt-6">
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {Array.from({ length: 6 }).map((_, idx) => (
                <DoctorCardSkeleton key={idx} />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-3xl border border-rose-200 bg-white p-10 text-center shadow-sm">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
                <Stethoscope className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-lg font-bold text-slate-900">
                Could Not Load Doctors Directory
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">{error}</p>
              <button
                type="button"
                onClick={fetchDoctors}
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
              >
                <RefreshCw className="h-4 w-4" />
                Try Again
              </button>
            </div>
          ) : doctors.length === 0 ? (
            <div className="rounded-3xl border border-slate-200/80 bg-white p-12 text-center shadow-sm">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <Search className="h-8 w-8" />
              </div>
              <h2 className="mt-4 text-xl font-bold text-slate-900">No doctors found</h2>
              <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
                {hasActiveFilters
                  ? 'No specialists matched your current search or filter selection. Try adjusting your filters.'
                  : 'There are currently no active doctors listed in the clinic directory.'}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-medical-sm hover:bg-blue-700 transition-colors"
                >
                  Clear Search &amp; Filters
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {doctors.map((doctor) => (
                  <DoctorCard key={doctor._id} doctor={doctor} />
                ))}
              </div>

              <div className="mt-10">
                <Pagination
                  currentPage={page}
                  totalPages={totalPages}
                  totalItems={total}
                  onPageChange={handlePageChange}
                />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
