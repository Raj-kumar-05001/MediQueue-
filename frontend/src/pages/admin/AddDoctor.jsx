import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Upload,
  X,
  Eye,
  EyeOff,
  Loader2,
  CheckCircle2,
  UserPlus,
} from 'lucide-react';
import {
  DashboardLayout,
  ADMIN_MENU_ITEMS,
  ErrorAlert,
} from '../../components';
import { addDoctor } from '../../services/doctorService';
import { uploadImage } from '../../services/uploadService';
import {
  DOCTOR_SPECIALIZATIONS,
  APPOINTMENT_DURATIONS,
} from '../../constants/specializations';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage } from '../../utils/formatters';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

const INITIAL_FORM = {
  name: '',
  email: '',
  phone: '',
  password: '',
  specialization: '',
  customSpecialization: '',
  qualification: '',
  experience: '',
  consultationFee: '',
  appointmentDuration: 15,
  bio: '',
  profileImage: '',
};

export default function AddDoctor() {
  const navigate = useNavigate();
  const toast = useToast();
  const fileInputRef = useRef(null);

  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [previewUrl, setPreviewUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadWarning, setUploadWarning] = useState('');

  const handleFieldChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const handleImageSelect = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploadWarning('');

    if (!ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase())) {
      setUploadWarning('Only JPG, JPEG, PNG, and WEBP images are allowed.');
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      setUploadWarning('Image size must be 5 MB or less.');
      return;
    }

    const localPreview = URL.createObjectURL(file);
    setPreviewUrl(localPreview);
    setUploadingImage(true);

    try {
      const res = await uploadImage(file);
      const uploadedUrl = res?.data?.url;
      if (uploadedUrl) {
        setForm((prev) => ({ ...prev, profileImage: uploadedUrl }));
        toast.success('Profile image uploaded.');
      } else {
        setUploadWarning('Upload completed without an image URL. You can still submit without an image.');
      }
    } catch (err) {
      setUploadWarning(
        `${extractErrorMessage(
          err,
          'Image upload failed.'
        )} You can enter an image URL below or continue without a photo.`
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const clearImage = () => {
    setPreviewUrl('');
    setUploadWarning('');
    setForm((prev) => ({ ...prev, profileImage: '' }));
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const validateForm = () => {
    const nextErrors = {};
    const resolvedSpecialization =
      form.specialization === '__other__'
        ? form.customSpecialization.trim()
        : form.specialization.trim();

    if (!form.name.trim()) {
      nextErrors.name = 'Doctor full name is required.';
    } else if (form.name.trim().length > 100) {
      nextErrors.name = 'Name cannot exceed 100 characters.';
    }

    if (!form.email.trim()) {
      nextErrors.email = 'Email address is required.';
    } else if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      nextErrors.email = 'Please provide a valid email address.';
    }

    if (form.phone.trim()) {
      if (form.phone.trim().length < 7 || form.phone.trim().length > 20) {
        nextErrors.phone = 'Phone number must be between 7 and 20 characters.';
      } else if (!/^[+\d\s()-]+$/.test(form.phone.trim())) {
        nextErrors.phone = 'Phone number contains invalid characters.';
      }
    }

    if (!form.password) {
      nextErrors.password = 'Password is required.';
    } else if (form.password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters.';
    }

    if (!resolvedSpecialization) {
      nextErrors.specialization = 'Please select or enter a specialization.';
    }

    if (!form.qualification.trim()) {
      nextErrors.qualification = 'Qualification is required (e.g., MBBS, MD).';
    }

    if (form.experience === '' || form.experience === null) {
      nextErrors.experience = 'Years of experience is required.';
    } else if (!Number.isFinite(Number(form.experience)) || Number(form.experience) < 0) {
      nextErrors.experience = 'Experience cannot be negative.';
    }

    if (form.consultationFee === '' || form.consultationFee === null) {
      nextErrors.consultationFee = 'Consultation fee is required.';
    } else if (
      !Number.isFinite(Number(form.consultationFee)) ||
      Number(form.consultationFee) < 0
    ) {
      nextErrors.consultationFee = 'Consultation fee cannot be negative.';
    }

    const durationNum = Number(form.appointmentDuration);
    if (!Number.isInteger(durationNum) || durationNum < 5 || durationNum > 120) {
      nextErrors.appointmentDuration = 'Slot duration must be between 5 and 120 minutes.';
    }

    if (form.bio.trim().length > 1000) {
      nextErrors.bio = 'Bio cannot exceed 1000 characters.';
    }

    setErrors(nextErrors);
    return { isValid: Object.keys(nextErrors).length === 0, resolvedSpecialization };
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');

    const { isValid, resolvedSpecialization } = validateForm();
    if (!isValid) return;

    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
        specialization: resolvedSpecialization,
        qualification: form.qualification.trim(),
        experience: Number(form.experience),
        consultationFee: Number(form.consultationFee),
        appointmentDuration: Number(form.appointmentDuration) || 15,
        ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
        ...(form.bio.trim() ? { bio: form.bio.trim() } : {}),
        ...(form.profileImage.trim() ? { profileImage: form.profileImage.trim() } : {}),
      };

      await addDoctor(payload);
      navigate('/admin/doctors', {
        state: {
          successMessage: `Dr. ${payload.name} has been added successfully.`,
        },
      });
    } catch (err) {
      const message = extractErrorMessage(err, 'Failed to add doctor.');
      setSubmitError(message);

      if (Array.isArray(err?.errors)) {
        const fieldErrors = {};
        err.errors.forEach((item) => {
          if (item.field) fieldErrors[item.field] = item.message;
        });
        setErrors((prev) => ({ ...prev, ...fieldErrors }));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout
      title="Add New Doctor"
      subtitle="Create a doctor account and configure consultation details"
      menuItems={ADMIN_MENU_ITEMS}
      actions={
        <button
          type="button"
          onClick={() => navigate('/admin/doctors')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Doctors
        </button>
      }
    >
      <div className="max-w-4xl mx-auto space-y-6">
        <ErrorAlert message={submitError} />

        <form onSubmit={handleSubmit} noValidate className="space-y-6">
          {/* Profile Image Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">Profile Photo</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload a portrait photo (JPG, PNG, or WEBP up to 5 MB)
            </p>

            <div className="mt-4 flex flex-col sm:flex-row sm:items-center gap-5">
              <div className="relative flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50">
                {previewUrl || form.profileImage ? (
                  <>
                    <img
                      src={form.profileImage || previewUrl}
                      alt="Doctor preview"
                      className="h-full w-full object-cover"
                    />
                    {uploadingImage && (
                      <div className="absolute inset-0 flex items-center justify-center bg-slate-900/50">
                        <Loader2 className="h-6 w-6 animate-spin text-white" />
                      </div>
                    )}
                  </>
                ) : (
                  <Upload className="h-7 w-7 text-slate-400" />
                )}
              </div>

              <div className="flex-1 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    onChange={handleImageSelect}
                    className="hidden"
                    id="doctor-image-upload"
                  />
                  <label
                    htmlFor="doctor-image-upload"
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-xs"
                  >
                    {uploadingImage ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />
                    ) : (
                      <Upload className="h-3.5 w-3.5 text-teal-600" />
                    )}
                    {uploadingImage ? 'Uploading...' : 'Choose Image'}
                  </label>

                  {(previewUrl || form.profileImage) && (
                    <button
                      type="button"
                      onClick={clearImage}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <X className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  )}

                  {form.profileImage && !uploadingImage && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Uploaded
                    </span>
                  )}
                </div>

                {uploadWarning && (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    {uploadWarning}
                  </p>
                )}

                <div>
                  <input
                    type="url"
                    value={form.profileImage}
                    onChange={(e) => handleFieldChange('profileImage', e.target.value)}
                    placeholder="Or paste an image URL (optional)"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-700 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Account Credentials */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Account Details</h2>
              <p className="text-xs text-slate-500">Login credentials and contact information</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  placeholder="e.g., Dr. Ananya Verma"
                  value={form.name}
                  onChange={(e) => handleFieldChange('name', e.target.value)}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                    errors.name
                      ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-200 focus:border-teal-500 focus:ring-teal-500/20'
                  }`}
                />
                {errors.name && <p className="mt-1 text-xs text-rose-600">{errors.name}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  placeholder="doctor@mediqueue.clinic"
                  value={form.email}
                  onChange={(e) => handleFieldChange('email', e.target.value)}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                    errors.email
                      ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-200 focus:border-teal-500 focus:ring-teal-500/20'
                  }`}
                />
                {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  placeholder="+91 98765 43210"
                  value={form.phone}
                  onChange={(e) => handleFieldChange('phone', e.target.value)}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                    errors.phone
                      ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-200 focus:border-teal-500 focus:ring-teal-500/20'
                  }`}
                />
                {errors.phone && <p className="mt-1 text-xs text-rose-600">{errors.phone}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Initial Password *
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Minimum 6 characters"
                    value={form.password}
                    onChange={(e) => handleFieldChange('password', e.target.value)}
                    className={`w-full rounded-xl border px-3.5 py-2.5 pr-10 text-sm focus:outline-none focus:ring-2 ${
                      errors.password
                        ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                        : 'border-slate-200 focus:border-teal-500 focus:ring-teal-500/20'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password && (
                  <p className="mt-1 text-xs text-rose-600">{errors.password}</p>
                )}
              </div>
            </div>
          </div>

          {/* Professional Profile */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Medical & Consultation Details</h2>
              <p className="text-xs text-slate-500">
                Clinical qualifications, consultation fee, and appointment slot settings
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Specialization *
                </label>
                <select
                  value={form.specialization}
                  onChange={(e) => handleFieldChange('specialization', e.target.value)}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 ${
                    errors.specialization
                      ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-200 focus:border-teal-500 focus:ring-teal-500/20'
                  }`}
                >
                  <option value="">Select specialization</option>
                  {DOCTOR_SPECIALIZATIONS.map((spec) => (
                    <option key={spec} value={spec}>
                      {spec}
                    </option>
                  ))}
                  <option value="__other__">Other (specify)</option>
                </select>
                {form.specialization === '__other__' && (
                  <input
                    type="text"
                    placeholder="Enter custom specialization"
                    value={form.customSpecialization}
                    onChange={(e) =>
                      handleFieldChange('customSpecialization', e.target.value)
                    }
                    className="mt-2 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                )}
                {errors.specialization && (
                  <p className="mt-1 text-xs text-rose-600">{errors.specialization}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Qualification *
                </label>
                <input
                  type="text"
                  placeholder="e.g., MBBS, MD (Cardiology)"
                  value={form.qualification}
                  onChange={(e) => handleFieldChange('qualification', e.target.value)}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                    errors.qualification
                      ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-200 focus:border-teal-500 focus:ring-teal-500/20'
                  }`}
                />
                {errors.qualification && (
                  <p className="mt-1 text-xs text-rose-600">{errors.qualification}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Experience (Years) *
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  placeholder="e.g., 8"
                  value={form.experience}
                  onChange={(e) => handleFieldChange('experience', e.target.value)}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                    errors.experience
                      ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-200 focus:border-teal-500 focus:ring-teal-500/20'
                  }`}
                />
                {errors.experience && (
                  <p className="mt-1 text-xs text-rose-600">{errors.experience}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Consultation Fee (INR) *
                </label>
                <input
                  type="number"
                  min="0"
                  step="10"
                  placeholder="e.g., 500"
                  value={form.consultationFee}
                  onChange={(e) => handleFieldChange('consultationFee', e.target.value)}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                    errors.consultationFee
                      ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-200 focus:border-teal-500 focus:ring-teal-500/20'
                  }`}
                />
                {errors.consultationFee && (
                  <p className="mt-1 text-xs text-rose-600">{errors.consultationFee}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Appointment Duration (Minutes)
                </label>
                <select
                  value={form.appointmentDuration}
                  onChange={(e) =>
                    handleFieldChange('appointmentDuration', Number(e.target.value))
                  }
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 ${
                    errors.appointmentDuration
                      ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-200 focus:border-teal-500 focus:ring-teal-500/20'
                  }`}
                >
                  {APPOINTMENT_DURATIONS.map((mins) => (
                    <option key={mins} value={mins}>
                      {mins} minutes per slot
                    </option>
                  ))}
                </select>
                {errors.appointmentDuration && (
                  <p className="mt-1 text-xs text-rose-600">{errors.appointmentDuration}</p>
                )}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Doctor Biography
                </label>
                <span className="text-[11px] text-slate-400">
                  {form.bio.length}/1000
                </span>
              </div>
              <textarea
                rows={4}
                maxLength={1000}
                placeholder="Brief summary of clinical expertise, achievements, and areas of focus..."
                value={form.bio}
                onChange={(e) => handleFieldChange('bio', e.target.value)}
                className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                  errors.bio
                    ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                    : 'border-slate-200 focus:border-teal-500 focus:ring-teal-500/20'
                }`}
              />
              {errors.bio && <p className="mt-1 text-xs text-rose-600">{errors.bio}</p>}
            </div>
          </div>

          {/* Submit Footer */}
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={() => navigate('/admin/doctors')}
              className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploadingImage}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-6 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-teal-700 disabled:opacity-60 transition-colors"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UserPlus className="h-4 w-4" />
              )}
              {submitting ? 'Creating Doctor...' : 'Create Doctor'}
            </button>
          </div>
        </form>
      </div>
    </DashboardLayout>
  );
}
