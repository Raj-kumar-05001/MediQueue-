import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Clock,
  GraduationCap,
  Info,
  Loader2,
  Mail,
  Phone,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import toast from 'react-hot-toast';
import doctorService from '../../services/doctorService';
import scheduleService from '../../services/scheduleService';
import appointmentService from '../../services/appointmentService';
import { getApiErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import {
  DAY_NAMES,
  formatFee,
  formatTime12h,
  getDoctorName,
  getInitials,
  getTodayDateInput,
} from '../../utils/formatters';

// Display Monday through Sunday in weekly schedule overview
const ORDERED_WEEKDAYS = [1, 2, 3, 4, 5, 6, 0];

function addDaysToDateInput(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

export default function DoctorDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, user } = useAuth();

  const todayDate = useMemo(() => getTodayDateInput(), []);
  const tomorrowDate = useMemo(() => addDaysToDateInput(todayDate, 1), [todayDate]);

  const [doctor, setDoctor] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [loadingDoctor, setLoadingDoctor] = useState(true);
  const [doctorError, setDoctorError] = useState('');

  const [selectedDate, setSelectedDate] = useState(
    () => location.state?.selectedDate || todayDate
  );
  const [slots, setSlots] = useState([]);
  const [slotMessage, setSlotMessage] = useState('');
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState(
    () => location.state?.selectedSlot || null
  );

  const [reason, setReason] = useState('');
  const [booking, setBooking] = useState(false);
  const [bookedAppointment, setBookedAppointment] = useState(null);

  // Fetch doctor details + weekly schedule
  useEffect(() => {
    let active = true;

    async function loadDoctorDetails() {
      setLoadingDoctor(true);
      setDoctorError('');
      try {
        const res = await doctorService.getDoctorById(id);
        if (!active) return;

        const docData = res?.data;
        setDoctor(docData);

        if (Array.isArray(docData?.schedules) && docData.schedules.length > 0) {
          setSchedules(docData.schedules);
        } else {
          const schedRes = await scheduleService.getSchedule(id).catch(() => null);
          if (active && Array.isArray(schedRes?.data)) {
            setSchedules(schedRes.data);
          }
        }
      } catch (err) {
        if (!active) return;
        const msg = getApiErrorMessage(err, 'Unable to load doctor profile.');
        setDoctorError(msg);
        toast.error(msg);
      } finally {
        if (active) setLoadingDoctor(false);
      }
    }

    loadDoctorDetails();
    return () => {
      active = false;
    };
  }, [id]);

  // Fetch available slots whenever doctor id or selectedDate changes
  useEffect(() => {
    if (!id || !selectedDate) return;
    let active = true;

    async function loadSlots() {
      setLoadingSlots(true);
      setSlotMessage('');
      setSelectedSlot(null);
      try {
        const res = await scheduleService.getAvailableSlots(id, selectedDate);
        if (!active) return;
        const available = Array.isArray(res?.data) ? res.data : [];
        setSlots(available);
        if (res?.message) {
          setSlotMessage(res.message);
        }
      } catch (err) {
        if (!active) return;
        setSlots([]);
        setSlotMessage(getApiErrorMessage(err, 'Unable to fetch slots for this date.'));
      } finally {
        if (active) setLoadingSlots(false);
      }
    }

    loadSlots();
    return () => {
      active = false;
    };
  }, [id, selectedDate]);

  // Group schedule rows by dayOfWeek (0-6)
  const scheduleByDay = useMemo(() => {
    const grouped = new Map();
    for (const day of ORDERED_WEEKDAYS) {
      grouped.set(day, []);
    }
    for (const item of schedules) {
      const list = grouped.get(item.dayOfWeek) || [];
      list.push(item);
      grouped.set(item.dayOfWeek, list);
    }
    return grouped;
  }, [schedules]);

  const handleBookAppointment = async () => {
    if (!isAuthenticated) {
      toast('Please sign in to book an appointment', { icon: '🔐' });
      navigate('/login', {
        state: {
          from: { pathname: location.pathname },
          selectedDate,
          selectedSlot,
        },
      });
      return;
    }

    if (user?.role !== 'patient' && user?.role !== 'receptionist') {
      toast.error('Only patient or receptionist accounts can book appointments.');
      return;
    }

    if (!selectedSlot) {
      toast.error('Please select an available time slot first.');
      return;
    }

    setBooking(true);
    try {
      const payload = {
        doctorId: id,
        appointmentDate: selectedDate,
        startTime: selectedSlot.start,
        endTime: selectedSlot.end,
        appointmentType: 'scheduled',
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      };

      const res = await appointmentService.bookAppointment(payload);
      toast.success(res?.message || 'Appointment booked successfully!');
      setBookedAppointment(res?.data || { appointmentDate: selectedDate, startTime: selectedSlot.start });
      setReason('');

      // Refresh slots so newly booked slot disappears immediately
      const refreshed = await scheduleService.getAvailableSlots(id, selectedDate).catch(() => null);
      if (refreshed?.data) {
        setSlots(refreshed.data);
      }
      setSelectedSlot(null);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not complete booking. Please try again.'));
    } finally {
      setBooking(false);
    }
  };

  if (loadingDoctor) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="animate-pulse space-y-8">
          <div className="h-5 w-36 rounded bg-slate-200" />
          <div className="rounded-3xl bg-white p-8 border border-slate-200 flex flex-col md:flex-row gap-6">
            <div className="h-32 w-32 rounded-3xl bg-slate-200 shrink-0" />
            <div className="flex-1 space-y-3">
              <div className="h-6 w-32 rounded-full bg-blue-100" />
              <div className="h-8 w-64 rounded-lg bg-slate-200" />
              <div className="h-4 w-48 rounded bg-slate-100" />
              <div className="h-12 w-full max-w-lg rounded-xl bg-slate-100 mt-4" />
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 h-80 rounded-3xl bg-white border border-slate-200" />
            <div className="lg:col-span-5 h-96 rounded-3xl bg-white border border-slate-200" />
          </div>
        </div>
      </div>
    );
  }

  if (doctorError || !doctor) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <div className="rounded-3xl bg-white border border-slate-200 p-10 shadow-sm">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <Stethoscope className="h-8 w-8" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">Doctor Profile Unavailable</h1>
          <p className="mt-2 text-sm text-slate-600">
            {doctorError || 'We could not find the requested doctor.'}
          </p>
          <Link
            to="/doctors"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Doctors
          </Link>
        </div>
      </div>
    );
  }

  const displayName = getDoctorName(doctor);
  const avatarUrl = doctor.profileImage || doctor.userId?.profileImage;
  const initials = getInitials(doctor.userId?.name);
  const fee = formatFee(doctor.consultationFee ?? 0);

  return (
    <div className="bg-slate-50 min-h-[calc(100vh-4rem)] pb-20">
      {/* Top Breadcrumb Bar */}
      <div className="bg-white border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <Link
            to="/doctors"
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-blue-600 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Specialists Directory
          </Link>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-8">
        {/* Doctor Profile Header Card */}
        <section className="relative overflow-hidden rounded-3xl bg-white border border-slate-200/90 p-6 sm:p-8 shadow-medical-sm">
          <div className="flex flex-col md:flex-row md:items-center gap-6 lg:gap-8">
            {/* Avatar */}
            <div className="relative shrink-0 self-start">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={displayName}
                  className="h-28 w-28 sm:h-36 sm:w-36 rounded-3xl object-cover border-2 border-blue-100 shadow-medical-sm"
                />
              ) : (
                <div className="flex h-28 w-28 sm:h-36 sm:w-36 items-center justify-center rounded-3xl bg-gradient-to-br from-blue-600 to-cyan-500 text-3xl sm:text-4xl font-extrabold text-white shadow-medical-md">
                  {initials}
                </div>
              )}
              {doctor.isActive && (
                <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 shadow-sm whitespace-nowrap">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Verified
                </span>
              )}
            </div>

            {/* Primary Info */}
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center rounded-full bg-blue-50 border border-blue-100 px-3 py-1 text-xs font-bold text-blue-700">
                  {doctor.specialization}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                  <Clock className="h-3.5 w-3.5 text-blue-600" />
                  {doctor.appointmentDuration || 15} min slots
                </span>
              </div>

              <h1 className="mt-3 text-2xl sm:text-3xl lg:text-4xl font-extrabold text-slate-900 tracking-tight">
                {displayName}
              </h1>

              <p className="mt-1.5 flex items-center gap-2 text-sm sm:text-base font-medium text-slate-600">
                <GraduationCap className="h-4 w-4 text-blue-600 shrink-0" />
                <span>{doctor.qualification}</span>
              </p>

              {/* Contact / Stats Strip */}
              <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4 max-w-2xl">
                <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3.5">
                  <p className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                    <Award className="h-3.5 w-3.5 text-blue-600" />
                    Experience
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-slate-900">
                    {doctor.experience} {doctor.experience === 1 ? 'Year' : 'Years'}
                  </p>
                </div>

                <div className="rounded-2xl bg-blue-50/70 border border-blue-100 p-3.5">
                  <p className="text-xs font-medium text-blue-700">Consultation Fee</p>
                  <p className="mt-1 text-lg font-extrabold text-blue-800">{fee}</p>
                </div>

                <div className="col-span-2 sm:col-span-1 rounded-2xl bg-slate-50 border border-slate-100 p-3.5">
                  <p className="text-xs font-medium text-slate-500">Clinic Contact</p>
                  <div className="mt-1 space-y-0.5 text-xs font-semibold text-slate-700 truncate">
                    {doctor.userId?.phone && (
                      <p className="flex items-center gap-1 truncate">
                        <Phone className="h-3 w-3 text-slate-400 shrink-0" />
                        {doctor.userId.phone}
                      </p>
                    )}
                    {doctor.userId?.email && (
                      <p className="flex items-center gap-1 truncate">
                        <Mail className="h-3 w-3 text-slate-400 shrink-0" />
                        {doctor.userId.email}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Two-Column Content: Left (Bio + Weekly Schedule), Right (Date Picker & Slot Booking) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column */}
          <div className="lg:col-span-7 space-y-8">
            {/* About / Bio */}
            <section className="rounded-3xl bg-white border border-slate-200/90 p-6 sm:p-8 shadow-sm">
              <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <Info className="h-5 w-5" />
                </span>
                About {displayName}
              </h2>
              <p className="mt-4 text-sm sm:text-base text-slate-600 leading-relaxed whitespace-pre-line">
                {doctor.bio?.trim()
                  ? doctor.bio
                  : `${displayName} is a qualified ${doctor.specialization} specialist (${doctor.qualification}) with ${doctor.experience} years of clinical experience, focused on clear communication and punctual patient care.`}
              </p>
            </section>

            {/* Weekly Schedule */}
            <section className="rounded-3xl bg-white border border-slate-200/90 p-6 sm:p-8 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
                <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Calendar className="h-5 w-5" />
                  </span>
                  Weekly Availability
                </h2>
                <span className="text-xs font-semibold text-slate-500">
                  {doctor.appointmentDuration || 15} min per appointment
                </span>
              </div>

              {schedules.length === 0 ? (
                <div className="rounded-2xl bg-slate-50 border border-slate-100 p-6 text-center text-sm text-slate-500">
                  Weekly schedule has not been published yet. Use the date picker to check
                  special availability.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 rounded-2xl border border-slate-100 overflow-hidden">
                  {ORDERED_WEEKDAYS.map((dayIndex) => {
                    const dayConfigs = (scheduleByDay.get(dayIndex) || []).filter(
                      (s) => s.isAvailable
                    );
                    const isOpen = dayConfigs.length > 0;

                    return (
                      <div
                        key={dayIndex}
                        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3.5 ${
                          isOpen ? 'bg-white' : 'bg-slate-50/70'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`h-2.5 w-2.5 rounded-full ${
                              isOpen ? 'bg-emerald-500' : 'bg-slate-300'
                            }`}
                          />
                          <span className="text-sm font-bold text-slate-800 w-28">
                            {DAY_NAMES[dayIndex]}
                          </span>
                        </div>

                        {isOpen ? (
                          <div className="flex flex-wrap items-center gap-2 pl-5 sm:pl-0">
                            {dayConfigs.map((shift, idx) => (
                              <span
                                key={shift._id || idx}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 border border-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-800"
                              >
                                <Clock className="h-3 w-3 text-blue-600" />
                                {formatTime12h(shift.startTime)} – {formatTime12h(shift.endTime)}
                                {shift.breakStart && shift.breakEnd && (
                                  <span className="text-[11px] font-medium text-blue-600/80">
                                    (Break {formatTime12h(shift.breakStart)}–
                                    {formatTime12h(shift.breakEnd)})
                                  </span>
                                )}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="pl-5 sm:pl-0 text-xs font-semibold text-slate-400">
                            Not Available
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Date Picker & Available Slots */}
          <aside className="lg:col-span-5 lg:sticky lg:top-24">
            <div className="rounded-3xl bg-white border border-blue-100 p-6 sm:p-7 shadow-medical-md">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">Book Appointment</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Select a date to view real-time open slots
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-400 font-medium">Fee</p>
                  <p className="text-lg font-extrabold text-blue-700">{fee}</p>
                </div>
              </div>

              {/* Date Picker */}
              <div className="mt-5">
                <label
                  htmlFor="appointment-date"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2"
                >
                  Choose Date
                </label>
                <div className="flex gap-2 mb-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedDate(todayDate)}
                    className={`flex-1 rounded-xl py-2 text-xs font-bold border transition-colors ${
                      selectedDate === todayDate
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-blue-50'
                    }`}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(tomorrowDate)}
                    className={`flex-1 rounded-xl py-2 text-xs font-bold border transition-colors ${
                      selectedDate === tomorrowDate
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-blue-50'
                    }`}
                  >
                    Tomorrow
                  </button>
                </div>
                <input
                  id="appointment-date"
                  type="date"
                  min={todayDate}
                  value={selectedDate}
                  onChange={(e) => {
                    if (e.target.value) setSelectedDate(e.target.value);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-sm font-semibold text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10"
                />
              </div>

              {/* Available Time Slots */}
              <div className="mt-6">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Available Time Slots
                  </span>
                  {!loadingSlots && slots.length > 0 && (
                    <span className="text-xs font-semibold text-emerald-600">
                      {slots.filter((s) => s.isAvailable !== false).length} open of {slots.length} slots
                    </span>
                  )}
                </div>

                {!loadingSlots && slots.length > 0 && (
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 mb-3 pb-2 border-b border-slate-100">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-white border border-slate-300" />
                      Available
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                      Selected
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-200 border border-slate-300" />
                      Booked / Unavailable
                    </span>
                  </div>
                )}

                {loadingSlots ? (
                  <div className="grid grid-cols-3 gap-2.5 py-2">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="h-10 rounded-xl bg-slate-100 animate-pulse"
                      />
                    ))}
                  </div>
                ) : slots.length === 0 ? (
                  <div className="rounded-2xl bg-slate-50 border border-slate-200/70 p-5 text-center">
                    <Clock className="mx-auto h-6 w-6 text-slate-400" />
                    <p className="mt-2 text-sm font-semibold text-slate-700">
                      {slotMessage || 'No slots available on this date'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Try selecting another date from the calendar above.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto pr-1">
                    {slots.map((slot) => {
                      const isAvailable = slot.isAvailable !== false;
                      const isSelected = isAvailable && selectedSlot?.start === slot.start;
                      const statusBadge = slot.isBooked ? 'Booked' : slot.isPast ? 'Passed' : !isAvailable ? 'Unavailable' : null;

                      return (
                        <button
                          key={`${slot.start}-${slot.end}`}
                          type="button"
                          disabled={!isAvailable}
                          onClick={() => {
                            if (isAvailable) setSelectedSlot(slot);
                          }}
                          title={
                            !isAvailable
                              ? `${formatTime12h(slot.start)} is ${statusBadge?.toLowerCase() || 'unavailable'}`
                              : `Select ${formatTime12h(slot.start)}`
                          }
                          className={`relative rounded-xl px-2.5 py-2 text-xs font-bold border transition-all flex flex-col items-center justify-center gap-0.5 select-none ${
                            isSelected
                              ? 'bg-blue-600 border-blue-600 text-white shadow-medical-sm ring-2 ring-blue-600/20'
                              : isAvailable
                              ? 'bg-white border-slate-200 text-slate-700 hover:border-blue-400 hover:bg-blue-50/70 hover:text-blue-700 cursor-pointer'
                              : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-60'
                          }`}
                        >
                          <span className={!isAvailable ? 'line-through text-slate-400' : ''}>
                            {formatTime12h(slot.start)}
                          </span>
                          {!isAvailable && (
                            <span className="text-[10px] font-semibold text-rose-500 uppercase tracking-tighter">
                              {statusBadge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Optional Visit Reason when authenticated */}
              {isAuthenticated && selectedSlot && (
                <div className="mt-5">
                  <label
                    htmlFor="visit-reason"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5"
                  >
                    Reason for Visit (Optional)
                  </label>
                  <textarea
                    id="visit-reason"
                    rows={2}
                    maxLength={500}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Briefly describe symptoms or consultation purpose..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10"
                  />
                </div>
              )}

              {/* Success Confirmation Banner */}
              {bookedAppointment && (
                <div className="mt-5 rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-900">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Appointment Confirmed!</p>
                      <p className="text-xs text-emerald-700 mt-0.5">
                        {bookedAppointment.appointmentRef && (
                          <span className="font-semibold">
                            Ref: {bookedAppointment.appointmentRef} •{' '}
                          </span>
                        )}
                        {selectedDate} at {formatTime12h(bookedAppointment.startTime)}
                      </p>
                      <Link
                        to="/patient/dashboard"
                        className="mt-2 inline-block text-xs font-bold text-emerald-800 underline"
                      >
                        Go to Patient Dashboard →
                      </Link>
                    </div>
                  </div>
                </div>
              )}

              {/* Book Appointment CTA */}
              <div className="mt-6">
                <button
                  type="button"
                  onClick={handleBookAppointment}
                  disabled={booking || !doctor.isActive || (isAuthenticated && !selectedSlot)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-blue-700 px-6 py-3.5 text-sm font-bold text-white shadow-medical-md hover:from-blue-700 hover:to-blue-800 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  {booking ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Confirming Booking...</span>
                    </>
                  ) : (
                    <>
                      <CalendarCheck className="h-4 w-4" />
                      <span>
                        {isAuthenticated
                          ? selectedSlot
                            ? `Book Appointment (${formatTime12h(selectedSlot.start)})`
                            : 'Select a Time Slot to Book'
                          : 'Book Appointment'}
                      </span>
                    </>
                  )}
                </button>

                {!isAuthenticated && (
                  <p className="mt-2.5 text-center text-xs text-slate-500">
                    You will be asked to sign in before confirming your slot.
                  </p>
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
