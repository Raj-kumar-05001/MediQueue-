import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BellRing,
  CalendarCheck,
  CheckCircle2,
  Clock,
  FileText,
  Search,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Users,
  Zap,
} from 'lucide-react';
import doctorService from '../../services/doctorService';
import { useAuth } from '../../context/AuthContext';
import DoctorCard from '../../components/doctors/DoctorCard';
import DoctorCardSkeleton from '../../components/doctors/DoctorCardSkeleton';

const FEATURES = [
  {
    title: 'Online Booking',
    description:
      'Browse specialists, check real-time slot availability, and confirm clinic visits in under 30 seconds.',
    icon: CalendarCheck,
    color: 'from-blue-500 to-blue-600',
    lightBg: 'bg-blue-50 text-blue-600',
  },
  {
    title: 'Real-time Queue',
    description:
      'Receive digital queue tokens and track live waiting room movement from home—no crowded lobbies.',
    icon: Activity,
    color: 'from-cyan-500 to-sky-600',
    lightBg: 'bg-cyan-50 text-cyan-600',
  },
  {
    title: 'Doctor Management',
    description:
      'Structured weekly schedules, break windows, and exception handling keep every consultation on time.',
    icon: Stethoscope,
    color: 'from-indigo-500 to-blue-600',
    lightBg: 'bg-indigo-50 text-indigo-600',
  },
  {
    title: 'Digital Records',
    description:
      'Keep visit notes, past appointments, and consultation summaries organized securely in one patient portal.',
    icon: FileText,
    color: 'from-teal-500 to-emerald-600',
    lightBg: 'bg-teal-50 text-teal-600',
  },
];

const STEPS = [
  {
    step: '01',
    title: 'Find Doctor',
    description:
      'Search by name or medical specialization to review qualifications, consultation fees, and weekly clinic hours.',
    icon: Search,
    badge: 'Explore Specialists',
  },
  {
    step: '02',
    title: 'Book Slot',
    description:
      'Pick a convenient date and reserve an open time slot with instant confirmation and a booking reference.',
    icon: CalendarCheck,
    badge: 'Instant Reservation',
  },
  {
    step: '03',
    title: 'Track Queue',
    description:
      'Get your digital token on arrival and watch live queue updates so you walk in right when it is your turn.',
    icon: BellRing,
    badge: 'Live Token Updates',
  },
];

const STATS = [
  {
    value: '500+',
    label: 'Patients Served',
    detail: 'Seamless outpatient visits handled monthly',
    icon: Users,
  },
  {
    value: '20+',
    label: 'Doctors',
    detail: 'Verified specialists across key departments',
    icon: Stethoscope,
  },
  {
    value: '50%',
    label: 'Less Wait Time',
    detail: 'Average reduction in clinic lobby waiting',
    icon: Zap,
  },
];

const PLACEHOLDER_DOCTORS = [
  {
    _id: 'preview-1',
    isPreview: true,
    userId: { name: 'Dr. Ananya Sharma' },
    specialization: 'Cardiology',
    qualification: 'MBBS, MD, DM (Cardiology)',
    experience: 12,
    consultationFee: 800,
    appointmentDuration: 15,
    bio: 'Preventive cardiology and non-invasive cardiac diagnostics with patient-first consultation care.',
  },
  {
    _id: 'preview-2',
    isPreview: true,
    userId: { name: 'Dr. Vikram Mehta' },
    specialization: 'Dermatology',
    qualification: 'MBBS, MD (Dermatology)',
    experience: 9,
    consultationFee: 650,
    appointmentDuration: 15,
    bio: 'Clinical dermatology, allergy management, and evidence-based skin care consultations.',
  },
  {
    _id: 'preview-3',
    isPreview: true,
    userId: { name: 'Dr. Priya Nair' },
    specialization: 'Pediatrics',
    qualification: 'MBBS, DCH, MD (Pediatrics)',
    experience: 11,
    consultationFee: 600,
    appointmentDuration: 20,
    bio: 'Child wellness, immunization schedules, and pediatric developmental care.',
  },
  {
    _id: 'preview-4',
    isPreview: true,
    userId: { name: 'Dr. Rohan Kulkarni' },
    specialization: 'Orthopedics',
    qualification: 'MBBS, MS (Orthopedics)',
    experience: 14,
    consultationFee: 750,
    appointmentDuration: 15,
    bio: 'Joint preservation, sports injury rehabilitation, and minimally invasive orthopedic care.',
  },
];

export default function HomePage() {
  const [featuredDoctors, setFeaturedDoctors] = useState([]);
  const [loadingDoctors, setLoadingDoctors] = useState(true);
  const [usingPlaceholder, setUsingPlaceholder] = useState(false);

  const { isAuthenticated, user, getDashboardPath } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;

    async function loadFeaturedDoctors() {
      setLoadingDoctors(true);
      try {
        const res = await doctorService.getDoctors({ page: 1, limit: 4 });
        if (!active) return;

        const doctors = Array.isArray(res?.data) ? res.data : [];
        if (doctors.length > 0) {
          setFeaturedDoctors(doctors);
          setUsingPlaceholder(false);
        } else {
          setFeaturedDoctors(PLACEHOLDER_DOCTORS);
          setUsingPlaceholder(true);
        }
      } catch {
        if (!active) return;
        setFeaturedDoctors(PLACEHOLDER_DOCTORS);
        setUsingPlaceholder(true);
      } finally {
        if (active) setLoadingDoctors(false);
      }
    }

    loadFeaturedDoctors();
    return () => {
      active = false;
    };
  }, []);

  const handleTrackQueue = () => {
    if (isAuthenticated && user?.role) {
      navigate(user.role === 'patient' ? '/patient/queue' : getDashboardPath(user.role));
    } else {
      navigate('/login', {
        state: {
          from: { pathname: '/patient/queue' },
          info: 'Sign in to check your live clinic queue status and token number.',
        },
      });
    }
  };

  return (
    <div className="overflow-hidden">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-b from-blue-50/90 via-white to-white bg-medical-grid pt-12 pb-20 lg:pt-20 lg:pb-28 border-b border-slate-100">
        {/* Decorative ambient glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 h-96 w-96 rounded-full bg-blue-200/35 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 -left-24 h-80 w-80 rounded-full bg-cyan-200/30 blur-3xl"
        />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
            {/* Hero Copy */}
            <div className="lg:col-span-7 space-y-7 animate-fade-in-up">
              <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 border border-blue-200/80 px-4 py-1.5 text-xs sm:text-sm font-semibold text-blue-700 shadow-sm">
                <Sparkles className="h-4 w-4 text-blue-600" />
                <span>Next-Gen Outpatient &amp; Queue Intelligence</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 leading-[1.1]">
                Smart Clinic{' '}
                <span className="bg-gradient-to-r from-blue-600 via-blue-700 to-cyan-600 bg-clip-text text-transparent">
                  Queue Management
                </span>
              </h1>

              <p className="text-lg sm:text-xl text-slate-600 leading-relaxed max-w-2xl">
                Cut clinic wait times in half with effortless online appointment scheduling,
                real-time digital tokens, and live queue tracking—built for modern clinics and
                busy patients.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 pt-1">
                <Link
                  to="/doctors"
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-blue-700 px-7 py-4 text-base font-bold text-white shadow-medical-md hover:from-blue-700 hover:to-blue-800 hover:-translate-y-0.5 transition-all"
                >
                  <CalendarCheck className="h-5 w-5" />
                  <span>Book Appointment</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>

                <button
                  type="button"
                  onClick={handleTrackQueue}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-blue-200 bg-white px-7 py-4 text-base font-bold text-blue-700 hover:border-blue-400 hover:bg-blue-50/70 transition-all"
                >
                  <Activity className="h-5 w-5 text-blue-600" />
                  <span>Track Queue</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-sm text-slate-500 font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  Instant slot confirmation
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  Live token notifications
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  Zero lobby congestion
                </span>
              </div>
            </div>

            {/* Hero Live Queue Dashboard Visual */}
            <div className="lg:col-span-5 relative">
              <div className="relative mx-auto max-w-md rounded-3xl bg-white p-6 sm:p-7 border border-blue-100 shadow-medical-lg animate-float">
                <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-3 w-3 relative">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500" />
                    </span>
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Live Clinic Queue
                    </span>
                  </div>
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                    Cardiology • Room 204
                  </span>
                </div>

                {/* Now Serving Box */}
                <div className="mt-5 rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-600 p-5 text-white shadow-medical-sm">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-blue-100">
                        Now Consulting
                      </p>
                      <p className="text-3xl font-extrabold tracking-tight mt-1">Token #14</p>
                    </div>
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-sm">
                      <Stethoscope className="h-6 w-6 text-white" />
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between text-xs text-blue-100 border-t border-white/15 pt-3">
                    <span>Dr. Ananya Sharma</span>
                    <span className="font-semibold text-white">In Progress</span>
                  </div>
                </div>

                {/* Upcoming Queue Rows */}
                <div className="mt-4 space-y-2.5">
                  <div className="flex items-center justify-between rounded-xl bg-amber-50/90 border border-amber-200/80 px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500 text-xs font-extrabold text-white">
                        #15
                      </span>
                      <div>
                        <p className="text-sm font-bold text-slate-800">Next Up</p>
                        <p className="text-xs text-slate-500">Checked in • Ready</p>
                      </div>
                    </div>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                      Called
                    </span>
                  </div>

                  <div className="flex items-center justify-between rounded-xl bg-blue-50/70 border border-blue-100 px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-xs font-extrabold text-white">
                        #16
                      </span>
                      <div>
                        <p className="text-sm font-bold text-slate-800">Your Token</p>
                        <p className="text-xs text-slate-500">1 patient ahead of you</p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-700">
                      <Clock className="h-3.5 w-3.5" />
                      ~10 min
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between text-xs text-slate-400 pt-2">
                  <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold">
                    <ShieldCheck className="h-4 w-4" />
                    Synced in real time
                  </span>
                  <span>Updated just now</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Stats Banner */}
      <section className="relative -mt-10 z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 rounded-3xl bg-white p-6 sm:p-8 border border-slate-200/80 shadow-medical-md">
          {STATS.map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="flex items-center gap-4 p-3 rounded-2xl hover:bg-blue-50/50 transition-colors"
              >
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-medical-sm">
                  <Icon className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                    {stat.value}
                  </p>
                  <p className="text-sm font-bold text-blue-700">{stat.label}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{stat.detail}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20 lg:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <span className="inline-block rounded-full bg-blue-50 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-blue-700">
              Platform Features
            </span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
              Everything a Modern Clinic Needs
            </h2>
            <p className="mt-4 text-base sm:text-lg text-slate-600">
              Built for patients, doctors, and clinic front-desks to deliver predictable,
              stress-free healthcare visits.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="group rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm hover:shadow-medical-md hover:border-blue-200 hover:-translate-y-1 transition-all duration-300"
                >
                  <div
                    className={`inline-flex h-12 w-12 items-center justify-center rounded-xl ${feature.lightBg} group-hover:scale-110 transition-transform`}
                  >
                    <Icon className="h-6 w-6" />
                  </div>
                  <h3 className="mt-5 text-lg font-bold text-slate-900">{feature.title}</h3>
                  <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                    {feature.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section
        id="how-it-works"
        className="py-20 lg:py-24 bg-gradient-to-b from-slate-50 to-blue-50/50 border-y border-slate-200/60"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <span className="inline-block rounded-full bg-blue-100/80 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-blue-700">
              Simple 3-Step Workflow
            </span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
              From Search to Consultation in 3 Easy Steps
            </h2>
            <p className="mt-4 text-base sm:text-lg text-slate-600">
              No phone hold queues or paper clipboards. Know your exact slot and token before you
              step into the clinic.
            </p>
          </div>

          <div className="relative grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Connector line for desktop */}
            <div
              aria-hidden="true"
              className="hidden md:block absolute top-16 left-[18%] right-[18%] h-0.5 bg-gradient-to-r from-blue-200 via-cyan-300 to-blue-200"
            />

            {STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="relative flex flex-col items-center text-center rounded-3xl bg-white p-8 border border-slate-200/80 shadow-sm hover:shadow-medical-md transition-all"
                >
                  <div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-medical-md">
                    <Icon className="h-7 w-7" />
                    <span className="absolute -top-2 -right-2 flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-xs font-extrabold text-white ring-4 ring-white">
                      {item.step}
                    </span>
                  </div>

                  <span className="mt-6 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                    {item.badge}
                  </span>
                  <h3 className="mt-3 text-xl font-bold text-slate-900">{item.title}</h3>
                  <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Featured Doctors Section */}
      <section className="py-20 lg:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-12">
            <div>
              <span className="inline-block rounded-full bg-blue-50 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-blue-700">
                Our Medical Specialists
              </span>
              <h2 className="mt-3 text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                Featured Doctors
              </h2>
              <p className="mt-2 text-base text-slate-600">
                Consult experienced physicians across top specialties with transparent schedules.
              </p>
            </div>
            <Link
              to="/doctors"
              className="inline-flex items-center gap-2 self-start sm:self-auto rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-sm font-bold text-blue-700 hover:bg-blue-100 transition-colors"
            >
              <span>View All Doctors</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {usingPlaceholder && !loadingDoctors && (
            <div className="mb-6 rounded-2xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-xs sm:text-sm text-blue-800 flex items-center justify-between gap-3">
              <span>
                Showing featured specialist previews. Browse the directory once clinic doctors are
                online to view live schedules.
              </span>
              <Link to="/doctors" className="font-bold underline shrink-0">
                Open Directory
              </Link>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {loadingDoctors
              ? Array.from({ length: 4 }).map((_, idx) => <DoctorCardSkeleton key={idx} />)
              : featuredDoctors.slice(0, 4).map((doc) =>
                  doc.isPreview ? (
                    <div
                      key={doc._id}
                      className="rounded-2xl bg-white border border-slate-200/90 p-6 shadow-sm hover:shadow-medical-md hover:-translate-y-1 transition-all flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start gap-3.5">
                          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 text-base font-bold text-white shadow-medical-sm">
                            {doc.userId.name
                              .replace(/^Dr\.\s*/i, '')
                              .split(' ')
                              .map((n) => n[0])
                              .join('')
                              .slice(0, 2)}
                          </div>
                          <div className="min-w-0">
                            <span className="inline-flex rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 mb-1">
                              {doc.specialization}
                            </span>
                            <h3 className="text-base font-bold text-slate-900 truncate">
                              {doc.userId.name}
                            </h3>
                            <p className="text-xs text-slate-500 truncate">{doc.qualification}</p>
                          </div>
                        </div>
                        <p className="mt-4 text-sm text-slate-600 line-clamp-2">{doc.bio}</p>
                        <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 text-xs">
                          <span className="font-semibold text-slate-700">
                            {doc.experience} yrs exp
                          </span>
                          <span className="font-bold text-blue-700">₹{doc.consultationFee}</span>
                        </div>
                      </div>
                      <Link
                        to="/doctors"
                        className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
                      >
                        Explore Directory
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </div>
                  ) : (
                    <DoctorCard key={doc._id} doctor={doc} />
                  )
                )}
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="pb-20 pt-4 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-blue-700 via-blue-600 to-cyan-600 px-6 py-12 sm:px-12 sm:py-16 text-white shadow-medical-lg">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-12 -top-12 h-64 w-64 rounded-full bg-white/10 blur-2xl"
            />
            <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-8">
              <div className="max-w-2xl">
                <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight">
                  Ready to Skip the Waiting Room?
                </h2>
                <p className="mt-3 text-base sm:text-lg text-blue-100">
                  Create your free patient account to book appointments online, receive digital
                  tokens, and track your clinic queue live.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3.5 shrink-0">
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-6 py-3.5 text-sm font-bold text-blue-700 shadow-lg hover:bg-blue-50 transition-colors"
                >
                  Create Patient Account
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/doctors"
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/30 bg-white/10 px-6 py-3.5 text-sm font-bold text-white backdrop-blur-sm hover:bg-white/20 transition-colors"
                >
                  Browse Doctors
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
