import React from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import {
  RiStarFill,
  RiStarHalfFill,
  RiStarLine,
  RiCalendarCheckLine,
  RiStethoscopeLine,
} from 'react-icons/ri';
import { FiAward, FiBriefcase } from 'react-icons/fi';

function getInitials(name = '') {
  const cleaned = String(name).replace(/^dr\.?\s+/i, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'DR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatFee(fee, currency = 'INR') {
  if (fee === null || fee === undefined || fee === '') return 'N/A';
  const amount = Number(fee);
  if (Number.isNaN(amount)) return String(fee);
  const symbol = currency === 'USD' ? '$' : '₹';
  return `${symbol}${amount.toLocaleString('en-IN')}`;
}

function renderStars(rating = 4.8) {
  const safeRating = Math.min(5, Math.max(0, Number(rating) || 0));
  const fullStars = Math.floor(safeRating);
  const hasHalf = safeRating - fullStars >= 0.3 && safeRating - fullStars < 0.8;
  const roundedFull = safeRating - fullStars >= 0.8 ? fullStars + 1 : fullStars;

  return Array.from({ length: 5 }).map((_, idx) => {
    if (idx < roundedFull) {
      return <RiStarFill key={idx} className="w-4 h-4 text-amber-400" />;
    }
    if (idx === roundedFull && hasHalf) {
      return <RiStarHalfFill key={idx} className="w-4 h-4 text-amber-400" />;
    }
    return <RiStarLine key={idx} className="w-4 h-4 text-slate-300" />;
  });
}

const DoctorCard = ({
  doctor = null,
  name,
  specialization,
  qualification,
  experience,
  consultationFee,
  profileImage,
  rating = 4.8,
  reviewCount = 124,
  currency = 'INR',
  onBook = null,
  bookPath = null,
  onViewProfile = null,
  className = '',
}) => {
  const inRouter = useInRouterContext();

  const doctorId = doctor?._id || doctor?.id;
  const rawName = name || doctor?.userId?.name || doctor?.name || 'Specialist';
  const displayName = /^dr\.?\s/i.test(rawName) ? rawName : `Dr. ${rawName}`;
  const resolvedSpecialization =
    specialization || doctor?.specialization || 'General Medicine';
  const resolvedQualification =
    qualification || doctor?.qualification || 'MBBS, MD';
  const resolvedExperience = experience ?? doctor?.experience ?? 0;
  const resolvedFee = consultationFee ?? doctor?.consultationFee ?? 0;
  const resolvedImage =
    profileImage || doctor?.profileImage || doctor?.userId?.profileImage || '';
  const resolvedRating = doctor?.rating ?? rating;
  const resolvedReviews = doctor?.reviewCount ?? reviewCount;
  const isAvailable = doctor?.isActive !== false;

  const targetBookPath =
    bookPath || (doctorId ? `/patient/book/${doctorId}` : '/doctors');

  const bookButtonContent = (
    <>
      <RiCalendarCheckLine className="w-4 h-4" />
      <span>{isAvailable ? 'Book Appointment' : 'Currently Unavailable'}</span>
    </>
  );

  const bookButtonClass = `w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-1 ${
    isAvailable
      ? 'bg-teal-600 text-white hover:bg-teal-700 shadow-sm shadow-teal-600/20'
      : 'bg-slate-200 text-slate-500 cursor-not-allowed'
  }`;

  return (
    <div
      className={`group bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm hover:shadow-lg hover:-translate-y-0.5 hover:border-teal-200 transition-all duration-200 flex flex-col justify-between ${className}`}
    >
      <div>
        {/* Top Doctor Profile Header */}
        <div className="flex items-start gap-4">
          <div className="relative flex-shrink-0">
            {resolvedImage ? (
              <img
                src={resolvedImage}
                alt={displayName}
                className="w-16 h-16 rounded-2xl object-cover ring-2 ring-teal-50 group-hover:ring-teal-200 transition-all"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-teal-500 to-cyan-600 text-white font-bold text-lg flex items-center justify-center shadow-sm">
                {getInitials(rawName)}
              </div>
            )}
            <span
              title={isAvailable ? 'Available' : 'Unavailable'}
              className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-2 border-white flex items-center justify-center ${
                isAvailable ? 'bg-emerald-500 text-white' : 'bg-slate-400 text-white'
              }`}
            >
              <RiStethoscopeLine className="w-3 h-3" />
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <h3
              onClick={onViewProfile ? () => onViewProfile(doctor) : undefined}
              className={`text-base sm:text-lg font-bold text-slate-900 truncate ${
                onViewProfile
                  ? 'cursor-pointer hover:text-teal-600 transition-colors'
                  : ''
              }`}
            >
              {displayName}
            </h3>

            <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-50 text-teal-700 border border-teal-100">
              {resolvedSpecialization}
            </span>

            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500 truncate">
              <FiAward className="w-3.5 h-3.5 text-teal-600 flex-shrink-0" />
              <span className="truncate">{resolvedQualification}</span>
            </p>
          </div>
        </div>

        {/* Rating Row */}
        <div className="mt-4 flex items-center gap-2">
          <div
            className="flex items-center gap-0.5"
            aria-label={`Rated ${resolvedRating} out of 5`}
          >
            {renderStars(resolvedRating)}
          </div>
          <span className="text-xs font-semibold text-slate-800">
            {Number(resolvedRating).toFixed(1)}
          </span>
          <span className="text-xs text-slate-400">
            ({resolvedReviews} reviews)
          </span>
        </div>

        {/* Experience & Consultation Fee */}
        <div className="mt-4 grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Experience
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm font-bold text-slate-800">
              <FiBriefcase className="w-3.5 h-3.5 text-teal-600" />
              <span>
                {resolvedExperience} {Number(resolvedExperience) === 1 ? 'yr' : 'yrs'}
              </span>
            </p>
          </div>

          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Consult Fee
            </p>
            <p className="mt-0.5 text-sm font-bold text-teal-700">
              {formatFee(resolvedFee, currency)}
            </p>
          </div>
        </div>
      </div>

      {/* Book Appointment CTA */}
      <div className="mt-5">
        {onBook || !isAvailable ? (
          <button
            type="button"
            disabled={!isAvailable}
            onClick={() => isAvailable && onBook?.(doctor)}
            className={bookButtonClass}
          >
            {bookButtonContent}
          </button>
        ) : inRouter ? (
          <Link to={targetBookPath} className={bookButtonClass}>
            {bookButtonContent}
          </Link>
        ) : (
          <a href={targetBookPath} className={bookButtonClass}>
            {bookButtonContent}
          </a>
        )}
      </div>
    </div>
  );
};

export default DoctorCard;
