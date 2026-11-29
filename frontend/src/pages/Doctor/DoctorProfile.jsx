import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Award,
  Briefcase,
  Camera,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  IndianRupee,
  KeyRound,
  Loader2,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  X,
} from 'lucide-react';

import DashboardLayout from '../../components/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import { getDoctorProfile, updateDoctorProfile } from '../../services/doctorService';
import { uploadImage } from '../../services/uploadService';
import { changePassword } from '../../services/authService';
import {
  DOCTOR_MENU_ITEMS,
  unwrapData,
  extractErrorMessage,
  formatTime12h,
  getInitials,
} from './doctorUtils';

const MAX_BIO_LENGTH = 1000;
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ORDERED_DAY_INDEXES = [1, 2, 3, 4, 5, 6, 0];

function PasswordInput({
  id,
  label,
  value,
  onChange,
  placeholder,
  autoComplete,
  visible,
  onToggleVisibility,
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required
          className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        />
        <button
          type="button"
          onClick={onToggleVisibility}
          aria-label={visible ? `Hide ${label}` : `Show ${label}`}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

function StatusAlert({ feedback, onDismiss }) {
  if (!feedback) return null;
  const isError = feedback.type === 'error';

  return (
    <div
      className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
        isError
          ? 'border-rose-200 bg-rose-50 text-rose-800'
          : 'border-emerald-200 bg-emerald-50 text-emerald-800'
      }`}
    >
      <div className="flex items-start gap-2.5">
        {isError ? (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
        ) : (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
        )}
        <span>{feedback.message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-lg p-1 opacity-70 transition hover:bg-black/5 hover:opacity-100"
          aria-label="Dismiss notification"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export default function DoctorProfile() {
  const auth = useAuth();
  const fileInputRef = useRef(null);

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageLoadFailed, setImageLoadFailed] = useState(false);
  const [previewObjectUrl, setPreviewObjectUrl] = useState('');
  const [profileFeedback, setProfileFeedback] = useState(null);

  const [editForm, setEditForm] = useState({
    bio: '',
    consultationFee: '',
    profileImage: '',
  });

  // Change password state
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordVisibility, setPasswordVisibility] = useState({
    current: false,
    next: false,
    confirm: false,
  });
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState(null);

  const syncFormFromProfile = useCallback((doc) => {
    setEditForm({
      bio: doc?.bio || '',
      consultationFee:
        doc?.consultationFee !== undefined && doc?.consultationFee !== null
          ? String(doc.consultationFee)
          : '',
      profileImage: doc?.profileImage || doc?.userId?.profileImage || '',
    });
  }, []);

  const loadProfile = useCallback(async () => {
    try {
      setLoading(true);
      const res = await getDoctorProfile();
      const doc = unwrapData(res);
      setProfile(doc);
      syncFormFromProfile(doc);
      setImageLoadFailed(false);
    } catch (err) {
      setProfileFeedback({
        type: 'error',
        message: extractErrorMessage(err, 'Failed to load doctor profile.'),
      });
    } finally {
      setLoading(false);
    }
  }, [syncFormFromProfile]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    return () => {
      if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
      }
    };
  }, [previewObjectUrl]);

  const clearPreviewUrl = useCallback(() => {
    setPreviewObjectUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
  }, []);

  const handleEnterEditMode = () => {
    syncFormFromProfile(profile);
    clearPreviewUrl();
    setImageLoadFailed(false);
    setProfileFeedback(null);
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    syncFormFromProfile(profile);
    clearPreviewUrl();
    setImageLoadFailed(false);
    setIsEditing(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleImageFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) {
      setProfileFeedback({
        type: 'error',
        message: 'Unsupported image format. Please choose a JPG, PNG, or WEBP file.',
      });
      e.target.value = '';
      return;
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setProfileFeedback({
        type: 'error',
        message: 'Image file size must be 5 MB or smaller.',
      });
      e.target.value = '';
      return;
    }

    const nextPreview = URL.createObjectURL(file);
    setPreviewObjectUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextPreview;
    });
    setImageLoadFailed(false);
    setProfileFeedback(null);

    try {
      setUploadingImage(true);
      const uploadRes = await uploadImage(file);
      const uploadedData = unwrapData(uploadRes);
      const uploadedUrl = uploadedData?.url || uploadedData?.secure_url;

      if (!uploadedUrl) {
        throw new Error('Image upload succeeded but did not return an image URL.');
      }

      setEditForm((prev) => ({
        ...prev,
        profileImage: uploadedUrl,
      }));
      setProfileFeedback({
        type: 'success',
        message: 'Photo uploaded! Click "Save Changes" to update your profile.',
      });
    } catch (err) {
      clearPreviewUrl();
      setProfileFeedback({
        type: 'error',
        message: extractErrorMessage(err, 'Failed to upload profile photo.'),
      });
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleSaveProfile = async (e) => {
    if (e) e.preventDefault();

    const trimmedBio = editForm.bio.trim();
    const rawFee = String(editForm.consultationFee).trim();
    const parsedFee = Number(rawFee);

    if (rawFee === '' || Number.isNaN(parsedFee) || parsedFee < 0) {
      setProfileFeedback({
        type: 'error',
        message: 'Consultation fee must be a valid non-negative amount.',
      });
      return;
    }

    if (trimmedBio.length > MAX_BIO_LENGTH) {
      setProfileFeedback({
        type: 'error',
        message: `Biography cannot exceed ${MAX_BIO_LENGTH} characters.`,
      });
      return;
    }

    if (uploadingImage) {
      setProfileFeedback({
        type: 'error',
        message: 'Please wait for the profile image upload to finish.',
      });
      return;
    }

    try {
      setSavingProfile(true);
      setProfileFeedback(null);

      const payload = {
        bio: trimmedBio,
        consultationFee: parsedFee,
        profileImage: editForm.profileImage || '',
      };

      const res = await updateDoctorProfile(payload);
      const updated = unwrapData(res);

      setProfile((prev) => ({
        ...(prev || {}),
        ...(updated || {}),
        schedules: updated?.schedules ?? prev?.schedules ?? [],
      }));
      syncFormFromProfile(updated || payload);
      clearPreviewUrl();
      setImageLoadFailed(false);
      setIsEditing(false);

      if (typeof auth?.updateUser === 'function' && updated?.userId) {
        auth.updateUser(updated.userId);
      } else if (typeof auth?.refreshUser === 'function') {
        auth.refreshUser();
      }

      setProfileFeedback({
        type: 'success',
        message: 'Doctor profile updated successfully.',
      });
    } catch (err) {
      setProfileFeedback({
        type: 'error',
        message: extractErrorMessage(err, 'Unable to update profile changes.'),
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPasswordFeedback(null);

    const { currentPassword, newPassword, confirmPassword } = passwordForm;

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordFeedback({
        type: 'error',
        message: 'Please fill in all password fields.',
      });
      return;
    }

    if (newPassword.length < 6) {
      setPasswordFeedback({
        type: 'error',
        message: 'New password must be at least 6 characters long.',
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordFeedback({
        type: 'error',
        message: 'New password and confirmation do not match.',
      });
      return;
    }

    if (newPassword === currentPassword) {
      setPasswordFeedback({
        type: 'error',
        message: 'New password must be different from your current password.',
      });
      return;
    }

    try {
      setSavingPassword(true);
      await changePassword({ currentPassword, newPassword });

      setPasswordForm({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      });
      setPasswordFeedback({
        type: 'success',
        message: 'Your password has been updated successfully.',
      });
    } catch (err) {
      setPasswordFeedback({
        type: 'error',
        message: extractErrorMessage(err, 'Could not update password.'),
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const user = profile?.userId || auth?.user || {};
  const doctorName = user?.name || 'Doctor';
  const displayAvatar = isEditing
    ? previewObjectUrl || editForm.profileImage
    : profile?.profileImage || user?.profileImage || '';
  const showAvatarImage = Boolean(displayAvatar) && !imageLoadFailed;
  const schedulesByDay = new Map(
    (Array.isArray(profile?.schedules) ? profile.schedules : []).map((s) => [s.dayOfWeek, s])
  );

  return (
    <DashboardLayout title="Doctor Profile" menuItems={DOCTOR_MENU_ITEMS}>
      <div className="space-y-6">
        {/* Feedback Banner */}
        <StatusAlert feedback={profileFeedback} onDismiss={() => setProfileFeedback(null)} />

        {/* Profile Overview Banner Card */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="h-28 bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-700 sm:h-32" />

          <div className="px-5 pb-6 sm:px-7">
            <div className="-mt-12 flex flex-col gap-4 sm:-mt-14 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
                {/* Avatar Display & Upload Trigger */}
                <div className="relative h-24 w-24 shrink-0 sm:h-28 sm:w-28">
                  <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-2xl border-4 border-white bg-slate-100 text-2xl font-bold text-blue-700 shadow-md">
                    {showAvatarImage ? (
                      <img
                        src={displayAvatar}
                        alt={doctorName.startsWith('Dr.') ? doctorName : `Dr. ${doctorName}`}
                        onError={() => setImageLoadFailed(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span>{getInitials(doctorName)}</span>
                    )}
                  </div>

                  {uploadingImage && (
                    <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-slate-900/55 text-white">
                      <Loader2 className="h-6 w-6 animate-spin" />
                    </div>
                  )}

                  {isEditing && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadingImage}
                      title="Upload profile photo"
                      aria-label="Upload profile photo"
                      className="absolute -bottom-2 -right-2 flex h-9 w-9 items-center justify-center rounded-xl border border-white bg-blue-600 text-white shadow-md transition hover:bg-blue-700 disabled:opacity-50"
                    >
                      <Camera className="h-4 w-4" />
                    </button>
                  )}

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    onChange={handleImageFileChange}
                    className="hidden"
                  />
                </div>

                <div className="pb-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                      Dr. {doctorName.replace(/^Dr\.?\s+/i, '')}
                    </h1>
                    {profile && (
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          profile.isActive !== false
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-slate-200 bg-slate-100 text-slate-600'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            profile.isActive !== false ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                        />
                        {profile.isActive !== false ? 'Active Practitioner' : 'Inactive'}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm font-medium text-blue-700">
                    {profile?.specialization || 'Medical Specialist'}
                    {profile?.qualification ? ` • ${profile.qualification}` : ''}
                  </p>
                </div>
              </div>

              {/* Edit / Save Actions */}
              {!loading && (
                <div className="flex flex-wrap items-center gap-2.5">
                  {isEditing ? (
                    <>
                      <button
                        type="button"
                        onClick={handleCancelEdit}
                        disabled={savingProfile || uploadingImage}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                      >
                        <X className="h-4 w-4" />
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveProfile}
                        disabled={savingProfile || uploadingImage}
                        className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {savingProfile ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Save className="h-4 w-4" />
                        )}
                        {savingProfile ? 'Saving...' : 'Save Changes'}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={handleEnterEditMode}
                      className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800"
                    >
                      <Edit3 className="h-4 w-4" />
                      Edit Profile
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Quick Key Stats Row */}
            {!loading && profile && (
              <div className="mt-6 grid grid-cols-2 gap-3 border-t border-slate-100 pt-5 sm:grid-cols-4">
                <div className="rounded-xl bg-slate-50 px-3.5 py-2.5">
                  <p className="text-xs font-medium text-slate-500">Experience</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {profile.experience ?? 0} {profile.experience === 1 ? 'Year' : 'Years'}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 px-3.5 py-2.5">
                  <p className="text-xs font-medium text-slate-500">Consultation Fee</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    ₹{profile.consultationFee ?? 0}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 px-3.5 py-2.5">
                  <p className="text-xs font-medium text-slate-500">Slot Duration</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {profile.appointmentDuration ?? 15} mins
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 px-3.5 py-2.5">
                  <p className="text-xs font-medium text-slate-500">Account Role</p>
                  <p className="mt-0.5 text-sm font-bold capitalize text-slate-900">
                    {user?.role || 'doctor'}
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Details, Bio/Fee Edit Form & Weekly Schedule Snapshot */}
          <div className="space-y-6 lg:col-span-7">
            {/* Practice Details & Editable Bio/Fee Card */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Stethoscope className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Professional Information
                    </h2>
                    <p className="text-xs text-slate-500">
                      {isEditing
                        ? 'Update your public biography, consultation fee, and profile photo.'
                        : 'Your clinic profile details visible to patients when booking.'}
                    </p>
                  </div>
                </div>
              </div>

              {loading ? (
                <div className="mt-5 space-y-4">
                  <div className="h-20 animate-pulse rounded-xl bg-slate-100" />
                  <div className="h-32 animate-pulse rounded-xl bg-slate-100" />
                </div>
              ) : (
                <div className="mt-5 space-y-6">
                  {/* Read-only Contact & Credentials Grid */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                        <Mail className="h-3.5 w-3.5" />
                        Email Address
                      </div>
                      <p className="mt-1 truncate text-sm font-medium text-slate-800">
                        {user?.email || '—'}
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                        <Phone className="h-3.5 w-3.5" />
                        Phone Number
                      </div>
                      <p className="mt-1 text-sm font-medium text-slate-800">
                        {user?.phone || 'Not provided'}
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                        <Award className="h-3.5 w-3.5" />
                        Qualification
                      </div>
                      <p className="mt-1 text-sm font-medium text-slate-800">
                        {profile?.qualification || '—'}
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                        <Briefcase className="h-3.5 w-3.5" />
                        Specialization
                      </div>
                      <p className="mt-1 text-sm font-medium text-slate-800">
                        {profile?.specialization || '—'}
                      </p>
                    </div>
                  </div>

                  {/* View Mode vs Edit Mode for Fee, Photo Upload, and Bio */}
                  {isEditing ? (
                    <form onSubmit={handleSaveProfile} className="space-y-5 border-t border-slate-100 pt-5">
                      <div className="rounded-xl border border-blue-100 bg-blue-50/60 px-3.5 py-2.5 text-xs text-blue-800">
                        Name, contact details, specialization, and credentials are managed by the clinic administrator.
                      </div>

                      {/* Profile Photo Upload Box */}
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                          Profile Image
                        </label>
                        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-3.5">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={uploadingImage}
                            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
                          >
                            {uploadingImage ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                            ) : (
                              <Camera className="h-3.5 w-3.5 text-blue-600" />
                            )}
                            {uploadingImage ? 'Uploading Photo...' : 'Choose New Photo'}
                          </button>

                          {editForm.profileImage && (
                            <button
                              type="button"
                              onClick={() => {
                                clearPreviewUrl();
                                setEditForm((prev) => ({ ...prev, profileImage: '' }));
                                setImageLoadFailed(false);
                              }}
                              disabled={uploadingImage}
                              className="text-xs font-medium text-rose-600 hover:text-rose-700"
                            >
                              Remove photo
                            </button>
                          )}

                          <span className="text-xs text-slate-500">
                            JPG, PNG, or WEBP • Max 5 MB
                          </span>
                        </div>
                      </div>

                      {/* Consultation Fee */}
                      <div>
                        <label
                          htmlFor="consultationFee"
                          className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                        >
                          Consultation Fee (INR)
                        </label>
                        <div className="relative max-w-xs">
                          <IndianRupee className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                          <input
                            id="consultationFee"
                            type="number"
                            min="0"
                            step="1"
                            required
                            value={editForm.consultationFee}
                            onChange={(e) =>
                              setEditForm((prev) => ({
                                ...prev,
                                consultationFee: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-14 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                          />
                          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                            INR
                          </span>
                        </div>
                      </div>

                      {/* Bio */}
                      <div>
                        <div className="mb-1.5 flex items-center justify-between">
                          <label
                            htmlFor="doctorBio"
                            className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
                          >
                            Biography &amp; Clinical Focus
                          </label>
                          <span
                            className={`text-xs ${
                              editForm.bio.length > MAX_BIO_LENGTH - 50
                                ? 'font-semibold text-amber-600'
                                : 'text-slate-400'
                            }`}
                          >
                            {editForm.bio.length} / {MAX_BIO_LENGTH}
                          </span>
                        </div>
                        <textarea
                          id="doctorBio"
                          rows={5}
                          maxLength={MAX_BIO_LENGTH}
                          value={editForm.bio}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, bio: e.target.value }))
                          }
                          placeholder="Share your clinical expertise, sub-specialties, languages spoken, and patient care approach..."
                          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                        <button
                          type="button"
                          onClick={handleCancelEdit}
                          disabled={savingProfile || uploadingImage}
                          className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingProfile || uploadingImage}
                          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {savingProfile ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Save className="h-4 w-4" />
                          )}
                          {savingProfile ? 'Saving Changes...' : 'Save Changes'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="space-y-4 border-t border-slate-100 pt-5">
                      <div>
                        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                          <IndianRupee className="h-3.5 w-3.5" />
                          Standard Consultation Fee
                        </div>
                        <p className="mt-1 text-lg font-bold text-slate-900">
                          ₹{profile?.consultationFee ?? 0}{' '}
                          <span className="text-xs font-normal text-slate-500">per consultation</span>
                        </p>
                      </div>

                      <div>
                        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                          <FileText className="h-3.5 w-3.5" />
                          Biography
                        </div>
                        {profile?.bio ? (
                          <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                            {profile.bio}
                          </p>
                        ) : (
                          <p className="mt-1.5 text-sm italic text-slate-400">
                            No biography added yet. Click &ldquo;Edit Profile&rdquo; to tell patients about your practice.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Weekly Schedule Snapshot */}
            {!loading && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                      <Clock className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">
                        Weekly Consultation Hours
                      </h2>
                      <p className="text-xs text-slate-500">
                        Summary of your configured weekly clinic shifts.
                      </p>
                    </div>
                  </div>
                  <Link
                    to="/doctor/schedule"
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                  >
                    Manage Schedule
                  </Link>
                </div>

                {schedulesByDay.size === 0 ? (
                  <p className="mt-4 text-sm text-slate-500">
                    No recurring schedule configured yet. Visit{' '}
                    <Link to="/doctor/schedule" className="font-semibold text-blue-600 hover:underline">
                      Schedule Management
                    </Link>{' '}
                    to set your clinic hours.
                  </p>
                ) : (
                  <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {ORDERED_DAY_INDEXES.map((dayIdx) => {
                      const entry = schedulesByDay.get(dayIdx);
                      const isOpen = Boolean(entry?.isAvailable);

                      return (
                        <div
                          key={dayIdx}
                          className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm ${
                            isOpen
                              ? 'border-slate-200 bg-white'
                              : 'border-slate-100 bg-slate-50 text-slate-400'
                          }`}
                        >
                          <span className="font-semibold">{WEEKDAY_NAMES[dayIdx]}</span>
                          {isOpen ? (
                            <span className="text-xs font-medium text-slate-700">
                              {formatTime12h(entry.startTime)} – {formatTime12h(entry.endTime)}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">Day Off</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </div>

          {/* Right Column: Security & Change Password */}
          <div className="lg:col-span-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Account Security
                  </h2>
                  <p className="text-xs text-slate-500">
                    Update your login password to keep your practitioner account secure.
                  </p>
                </div>
              </div>

              <form onSubmit={handlePasswordSubmit} className="mt-5 space-y-4">
                <StatusAlert
                  feedback={passwordFeedback}
                  onDismiss={() => setPasswordFeedback(null)}
                />

                <PasswordInput
                  id="currentPassword"
                  label="Current Password"
                  value={passwordForm.currentPassword}
                  onChange={(e) =>
                    setPasswordForm((prev) => ({ ...prev, currentPassword: e.target.value }))
                  }
                  placeholder="Enter your current password"
                  autoComplete="current-password"
                  visible={passwordVisibility.current}
                  onToggleVisibility={() =>
                    setPasswordVisibility((prev) => ({ ...prev, current: !prev.current }))
                  }
                />

                <PasswordInput
                  id="newPassword"
                  label="New Password"
                  value={passwordForm.newPassword}
                  onChange={(e) =>
                    setPasswordForm((prev) => ({ ...prev, newPassword: e.target.value }))
                  }
                  placeholder="Minimum 6 characters"
                  autoComplete="new-password"
                  visible={passwordVisibility.next}
                  onToggleVisibility={() =>
                    setPasswordVisibility((prev) => ({ ...prev, next: !prev.next }))
                  }
                />

                <PasswordInput
                  id="confirmPassword"
                  label="Confirm New Password"
                  value={passwordForm.confirmPassword}
                  onChange={(e) =>
                    setPasswordForm((prev) => ({ ...prev, confirmPassword: e.target.value }))
                  }
                  placeholder="Re-enter your new password"
                  autoComplete="new-password"
                  visible={passwordVisibility.confirm}
                  onToggleVisibility={() =>
                    setPasswordVisibility((prev) => ({ ...prev, confirm: !prev.confirm }))
                  }
                />

                <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
                  <div className="flex items-center gap-1.5 font-medium text-slate-700">
                    <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                    Password Requirements
                  </div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    <li>At least 6 characters long</li>
                    <li>Must differ from your current password</li>
                  </ul>
                </div>

                <button
                  type="submit"
                  disabled={savingPassword}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savingPassword ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <KeyRound className="h-4 w-4" />
                  )}
                  {savingPassword ? 'Updating Password...' : 'Change Password'}
                </button>
              </form>
            </section>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
