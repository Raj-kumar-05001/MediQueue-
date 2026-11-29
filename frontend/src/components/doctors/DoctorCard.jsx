import { Link } from 'react-router-dom';
import {
  Award,
  CalendarCheck,
  Clock,
  GraduationCap,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react';
import { formatFee, getDoctorName, getInitials } from '../../utils/formatters';

export default function DoctorCard({ doctor }) {
  const doctorId = doctor?._id || doctor?.id;
  const displayName = getDoctorName(doctor);
  const avatarUrl = doctor?.profileImage || doctor?.userId?.profileImage;
  const initials = getInitials(doctor?.userId?.name || doctor?.name);
  const experience = doctor?.experience ?? 0;
  const fee = formatFee(doctor?.consultationFee ?? 0);
  const duration = doctor?.appointmentDuration || 15;

  return (
    <article className="group flex flex-col justify-between rounded-2xl bg-white border border-slate-200/90 p-6 shadow-sm hover:shadow-medical-md hover:border-blue-200 hover:-translate-y-1 transition-all duration-300">
      <div>
        {/* Top Row: Avatar + Badges */}
        <div className="flex items-start gap-4">
          <div className="relative shrink-0">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayName}
                className="h-16 w-16 rounded-2xl object-cover border border-blue-100 shadow-sm"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 text-lg font-bold text-white shadow-medical-sm">
                {initials}
              </div>
            )}
            <span
              title="Verified Active Doctor"
              className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-white shadow border border-emerald-100 text-emerald-500"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center rounded-full bg-blue-50 border border-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-700 mb-1.5">
              {doctor?.specialization || 'General Medicine'}
            </span>
            <h3 className="text-lg font-bold text-slate-900 truncate group-hover:text-blue-600 transition-colors">
              {displayName}
            </h3>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-slate-500 truncate">
              <GraduationCap className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span className="truncate">{doctor?.qualification || 'MBBS, MD'}</span>
            </p>
          </div>
        </div>

        {/* Bio excerpt */}
        <p className="mt-4 text-sm text-slate-600 line-clamp-2 min-h-[2.5rem] leading-relaxed">
          {doctor?.bio ||
            `Dedicated ${doctor?.specialization || 'medical'} specialist committed to compassionate, timely patient consultations.`}
        </p>

        {/* Key Metadata Grid */}
        <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl bg-slate-50/90 border border-slate-100 p-3">
          <div>
            <p className="text-[11px] font-medium text-slate-400 flex items-center gap-1">
              <Award className="h-3 w-3 text-blue-500" />
              Experience
            </p>
            <p className="text-sm font-bold text-slate-800 mt-0.5">
              {experience} {experience === 1 ? 'yr' : 'yrs'}
            </p>
          </div>
          <div className="border-x border-slate-200/80 px-2">
            <p className="text-[11px] font-medium text-slate-400 flex items-center gap-1">
              <Clock className="h-3 w-3 text-cyan-600" />
              Slot
            </p>
            <p className="text-sm font-bold text-slate-800 mt-0.5">{duration} min</p>
          </div>
          <div className="pl-1">
            <p className="text-[11px] font-medium text-slate-400">Consult Fee</p>
            <p className="text-sm font-bold text-blue-700 mt-0.5">{fee}</p>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="mt-5 pt-4 border-t border-slate-100 flex items-center gap-3">
        <Link
          to={`/doctors/${doctorId}`}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:border-blue-200 hover:bg-blue-50/50 hover:text-blue-700 transition-colors"
        >
          View Profile
        </Link>
        <Link
          to={`/doctors/${doctorId}`}
          state={{ focusBooking: true }}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 px-3.5 py-2.5 text-sm font-semibold text-white shadow-medical-sm hover:from-blue-700 hover:to-blue-800 transition-all"
        >
          <CalendarCheck className="h-4 w-4" />
          <span>Book</span>
          <ArrowRight className="h-3.5 w-3.5 opacity-80" />
        </Link>
      </div>
    </article>
  );
}
