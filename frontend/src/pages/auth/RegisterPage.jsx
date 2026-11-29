import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Phone,
  User,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { getApiErrorMessage } from '../../services/api';
import { getTodayDateInput } from '../../utils/formatters';

const EMAIL_REGEX = /^\S+@\S+\.\S+$/;
const PHONE_REGEX = /^[+\d\s()-]+$/;

function getPasswordStrength(pwd) {
  if (!pwd) return { label: '', score: 0, color: 'bg-slate-200' };
  let score = 0;
  if (pwd.length >= 6) score += 1;
  if (pwd.length >= 8) score += 1;
  if (/[A-Z]/.test(pwd) && /[0-9]/.test(pwd)) score += 1;
  if (/[^A-Za-z0-9]/.test(pwd)) score += 1;

  if (score <= 1) return { label: 'Weak', score: 1, color: 'bg-rose-500' };
  if (score === 2) return { label: 'Fair', score: 2, color: 'bg-amber-500' };
  if (score === 3) return { label: 'Good', score: 3, color: 'bg-blue-500' };
  return { label: 'Strong', score: 4, color: 'bg-emerald-500' };
}

export default function RegisterPage() {
  const { register, isAuthenticated, user, getDashboardPath } = useAuth();
  const navigate = useNavigate();

  const todayDate = useMemo(() => getTodayDateInput(), []);

  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    dateOfBirth: '',
    gender: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isAuthenticated && user?.role) {
      navigate(getDashboardPath(user.role), { replace: true });
    }
  }, [isAuthenticated, user, getDashboardPath, navigate]);

  const strength = useMemo(
    () => getPasswordStrength(formData.password),
    [formData.password]
  );

  const handleChange = (field) => (e) => {
    const value = e.target.value;
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const validateStepOne = () => {
    const nextErrors = {};
    const name = formData.name.trim();
    const email = formData.email.trim();
    const phone = formData.phone.trim();

    if (!name) {
      nextErrors.name = 'Full name is required';
    } else if (name.length > 100) {
      nextErrors.name = 'Name cannot exceed 100 characters';
    }

    if (!email) {
      nextErrors.email = 'Email address is required';
    } else if (!EMAIL_REGEX.test(email)) {
      nextErrors.email = 'Please enter a valid email address';
    }

    if (!phone) {
      nextErrors.phone = 'Phone number is required';
    } else if (phone.length < 7 || phone.length > 20 || !PHONE_REGEX.test(phone)) {
      nextErrors.phone = 'Enter a valid phone number (7–20 digits)';
    }

    if (formData.dateOfBirth && formData.dateOfBirth > todayDate) {
      nextErrors.dateOfBirth = 'Date of birth cannot be in the future';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const validateStepTwo = () => {
    const nextErrors = {};

    if (!formData.password) {
      nextErrors.password = 'Password is required';
    } else if (formData.password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters long';
    }

    if (!formData.confirmPassword) {
      nextErrors.confirmPassword = 'Please confirm your password';
    } else if (formData.password !== formData.confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleNextStep = () => {
    if (validateStepOne()) {
      setStep(2);
    } else {
      toast.error('Please fix the highlighted personal details.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateStepOne()) {
      setStep(1);
      toast.error('Please complete your personal details.');
      return;
    }
    if (!validateStepTwo()) {
      toast.error('Please review your password fields.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        phone: formData.phone.trim(),
        password: formData.password,
        ...(formData.dateOfBirth ? { dateOfBirth: formData.dateOfBirth } : {}),
        ...(formData.gender ? { gender: formData.gender } : {}),
      };

      await register(payload);
      toast.success('Account created successfully! Welcome to MediQueue.');
      navigate('/patient/dashboard', { replace: true });
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Registration failed. Please try again.');
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-center bg-gradient-to-br from-blue-50 via-white to-cyan-50 px-4 py-10 sm:px-6 lg:px-8 overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-0 h-96 w-96 rounded-full bg-blue-200/35 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-0 h-96 w-96 rounded-full bg-cyan-200/35 blur-3xl"
      />

      <div className="relative mx-auto w-full max-w-lg">
        {/* Top Navigation */}
        <div className="mb-6 flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-blue-600 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
          <Link to="/login" className="text-sm font-semibold text-blue-600 hover:text-blue-700">
            Already registered? Sign In
          </Link>
        </div>

        {/* Card */}
        <div className="rounded-3xl bg-white/95 backdrop-blur-md p-7 sm:p-9 border border-blue-100/80 shadow-medical-lg animate-fade-in-up">
          {/* Header */}
          <div className="text-center">
            <Link to="/" className="inline-flex items-center gap-2.5 group">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-medical-sm group-hover:scale-105 transition-transform">
                <Activity className="h-6 w-6" strokeWidth={2.4} />
              </div>
              <span className="text-2xl font-extrabold tracking-tight text-slate-900">
                Medi<span className="text-blue-600">Queue</span>
              </span>
            </Link>
            <h1 className="mt-4 text-2xl font-extrabold text-slate-900 tracking-tight">
              Create Patient Account
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Book appointments online and track your live clinic queue
            </p>
          </div>

          {/* Step Indicator */}
          <div className="mt-6 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setStep(1)}
              className={`flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 px-3 text-xs font-bold border transition-all ${
                step === 1
                  ? 'bg-blue-50 border-blue-200 text-blue-700'
                  : 'bg-emerald-50/70 border-emerald-200 text-emerald-700'
              }`}
            >
              {step > 1 ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              ) : (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-[11px] text-white">
                  1
                </span>
              )}
              <span>Personal Details</span>
            </button>

            <div className="h-0.5 w-6 bg-slate-200 rounded-full" />

            <button
              type="button"
              onClick={() => {
                if (step === 1) handleNextStep();
              }}
              className={`flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 px-3 text-xs font-bold border transition-all ${
                step === 2
                  ? 'bg-blue-50 border-blue-200 text-blue-700'
                  : 'bg-slate-50 border-slate-200 text-slate-500'
              }`}
            >
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${
                  step === 2 ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'
                }`}
              >
                2
              </span>
              <span>Account Security</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            {step === 1 ? (
              <>
                {/* Full Name */}
                <div>
                  <label
                    htmlFor="reg-name"
                    className="block text-sm font-semibold text-slate-700 mb-1.5"
                  >
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                    <input
                      id="reg-name"
                      type="text"
                      autoComplete="name"
                      value={formData.name}
                      onChange={handleChange('name')}
                      placeholder="John Doe"
                      className={`w-full rounded-xl border bg-slate-50/70 pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-4 transition-all ${
                        errors.name
                          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/10'
                          : 'border-slate-200 focus:border-blue-500 focus:ring-blue-500/10'
                      }`}
                    />
                  </div>
                  {errors.name && (
                    <p className="mt-1 text-xs font-medium text-rose-600">{errors.name}</p>
                  )}
                </div>

                {/* Email */}
                <div>
                  <label
                    htmlFor="reg-email"
                    className="block text-sm font-semibold text-slate-700 mb-1.5"
                  >
                    Email Address <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                    <input
                      id="reg-email"
                      type="email"
                      autoComplete="email"
                      value={formData.email}
                      onChange={handleChange('email')}
                      placeholder="john@example.com"
                      className={`w-full rounded-xl border bg-slate-50/70 pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-4 transition-all ${
                        errors.email
                          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/10'
                          : 'border-slate-200 focus:border-blue-500 focus:ring-blue-500/10'
                      }`}
                    />
                  </div>
                  {errors.email && (
                    <p className="mt-1 text-xs font-medium text-rose-600">{errors.email}</p>
                  )}
                </div>

                {/* Phone */}
                <div>
                  <label
                    htmlFor="reg-phone"
                    className="block text-sm font-semibold text-slate-700 mb-1.5"
                  >
                    Phone Number <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                    <input
                      id="reg-phone"
                      type="tel"
                      autoComplete="tel"
                      value={formData.phone}
                      onChange={handleChange('phone')}
                      placeholder="+91 98765 43210"
                      className={`w-full rounded-xl border bg-slate-50/70 pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-4 transition-all ${
                        errors.phone
                          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/10'
                          : 'border-slate-200 focus:border-blue-500 focus:ring-blue-500/10'
                      }`}
                    />
                  </div>
                  {errors.phone && (
                    <p className="mt-1 text-xs font-medium text-rose-600">{errors.phone}</p>
                  )}
                </div>

                {/* Date of Birth + Gender */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="reg-dob"
                      className="block text-sm font-semibold text-slate-700 mb-1.5"
                    >
                      Date of Birth
                    </label>
                    <div className="relative">
                      <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                      <input
                        id="reg-dob"
                        type="date"
                        max={todayDate}
                        value={formData.dateOfBirth}
                        onChange={handleChange('dateOfBirth')}
                        className={`w-full rounded-xl border bg-slate-50/70 pl-10 pr-3 py-2.5 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-4 transition-all ${
                          errors.dateOfBirth
                            ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/10'
                            : 'border-slate-200 focus:border-blue-500 focus:ring-blue-500/10'
                        }`}
                      />
                    </div>
                    {errors.dateOfBirth && (
                      <p className="mt-1 text-xs font-medium text-rose-600">
                        {errors.dateOfBirth}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="reg-gender"
                      className="block text-sm font-semibold text-slate-700 mb-1.5"
                    >
                      Gender
                    </label>
                    <div className="relative">
                      <Users className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                      <select
                        id="reg-gender"
                        value={formData.gender}
                        onChange={handleChange('gender')}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-4 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all"
                      >
                        <option value="">Select gender</option>
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleNextStep}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-blue-700 px-6 py-3.5 text-sm font-bold text-white shadow-medical-md hover:from-blue-700 hover:to-blue-800 transition-all"
                  >
                    <span>Continue to Security</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </>
            ) : (
              <>
                {/* Summary Pill */}
                <div className="rounded-2xl bg-blue-50/70 border border-blue-100 px-4 py-3 text-xs text-blue-900 flex items-center justify-between gap-2">
                  <div className="truncate">
                    <span className="font-bold">{formData.name}</span>
                    <span className="text-blue-700"> • {formData.email}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="font-bold text-blue-700 underline shrink-0"
                  >
                    Edit
                  </button>
                </div>

                {/* Password */}
                <div>
                  <label
                    htmlFor="reg-password"
                    className="block text-sm font-semibold text-slate-700 mb-1.5"
                  >
                    Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                    <input
                      id="reg-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={formData.password}
                      onChange={handleChange('password')}
                      placeholder="Minimum 6 characters"
                      className={`w-full rounded-xl border bg-slate-50/70 pl-10 pr-11 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-4 transition-all ${
                        errors.password
                          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/10'
                          : 'border-slate-200 focus:border-blue-500 focus:ring-blue-500/10'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-700"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  {/* Strength Indicator */}
                  {formData.password && (
                    <div className="mt-2">
                      <div className="flex gap-1.5">
                        {[1, 2, 3, 4].map((idx) => (
                          <div
                            key={idx}
                            className={`h-1.5 flex-1 rounded-full transition-colors ${
                              idx <= strength.score ? strength.color : 'bg-slate-200'
                            }`}
                          />
                        ))}
                      </div>
                      <p className="mt-1 text-[11px] font-medium text-slate-500">
                        Password strength: <span className="font-bold">{strength.label}</span>
                      </p>
                    </div>
                  )}

                  {errors.password && (
                    <p className="mt-1 text-xs font-medium text-rose-600">{errors.password}</p>
                  )}
                </div>

                {/* Confirm Password */}
                <div>
                  <label
                    htmlFor="reg-confirm-password"
                    className="block text-sm font-semibold text-slate-700 mb-1.5"
                  >
                    Confirm Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                    <input
                      id="reg-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={formData.confirmPassword}
                      onChange={handleChange('confirmPassword')}
                      placeholder="Re-enter your password"
                      className={`w-full rounded-xl border bg-slate-50/70 pl-10 pr-11 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-4 transition-all ${
                        errors.confirmPassword
                          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/10'
                          : 'border-slate-200 focus:border-blue-500 focus:ring-blue-500/10'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-700"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {errors.confirmPassword && (
                    <p className="mt-1 text-xs font-medium text-rose-600">
                      {errors.confirmPassword}
                    </p>
                  )}
                </div>

                {/* Step 2 Buttons */}
                <div className="pt-2 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    disabled={submitting}
                    className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-bold text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back
                  </button>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-blue-700 px-6 py-3.5 text-sm font-bold text-white shadow-medical-md hover:from-blue-700 hover:to-blue-800 disabled:opacity-65 disabled:pointer-events-none transition-all"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Creating Account...</span>
                      </>
                    ) : (
                      <>
                        <span>Create Account</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </div>
              </>
            )}
          </form>

          {/* Footer */}
          <div className="mt-7 pt-6 border-t border-slate-100 text-center text-sm text-slate-600">
            Already have a MediQueue account?{' '}
            <Link
              to="/login"
              className="font-bold text-blue-600 hover:text-blue-700 hover:underline"
            >
              Sign in here
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
