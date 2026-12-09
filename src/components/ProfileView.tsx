import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Edit3, Save, X } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { formatDateShort, formatINR } from '../lib/format';
import type { AuthUser, UserProfile } from '../types';

const KARNATAKA_DISTRICTS = [
  'Bagalkote',
  'Vijayapura',
  'Belagavi',
  'Dharwad',
  'Gadag',
  'Koppal',
  'Raichur',
  'Kalaburagi',
  'Bengaluru Urban',
  'Bengaluru Rural',
  'Mysuru',
  'Mangaluru (Dakshina Kannada)',
  'Udupi',
  'Hubballi-Dharwad',
  'Ballari',
  'Shivamogga',
  'Tumakuru',
  'Other District (Karnataka)',
];

const CATEGORIES = ['General', 'OBC', 'SC', 'ST', 'EWS', 'Minority', 'Other'] as const;
const GENDERS = ['Female', 'Male', 'Other', 'Prefer not to say'] as const;

interface ProfileViewProps {
  user: AuthUser;
  profile: UserProfile | null;
  profileComplete: boolean;
  onProfileSaved: (profile: UserProfile, complete: boolean) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  profile,
  profileComplete,
  onProfileSaved,
}) => {
  // First-time users start in editing mode; saved profiles start strictly in read-only mode
  const [isEditing, setIsEditing] = useState(!profileComplete);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [mobileNumber, setMobileNumber] = useState(profile?.mobile_number ?? '');
  const [age, setAge] = useState(profile?.age !== null && profile?.age !== undefined ? String(profile.age) : '');
  const [gender, setGender] = useState(profile?.gender ?? 'Female');
  const [district, setDistrict] = useState(profile?.district ?? 'Bagalkote');
  const [occupation, setOccupation] = useState(profile?.occupation ?? '');
  const [annualIncome, setAnnualIncome] = useState(
    profile?.annual_family_income !== null && profile?.annual_family_income !== undefined
      ? String(profile.annual_family_income)
      : ''
  );
  const [category, setCategory] = useState(profile?.category ?? 'General');
  const [isPwd, setIsPwd] = useState(profile?.is_pwd ?? false);
  const [isArtisan, setIsArtisan] = useState(profile?.is_artisan ?? false);
  const [isStreetVendor, setIsStreetVendor] = useState(profile?.is_street_vendor ?? false);

  useEffect(() => {
    setMobileNumber(profile?.mobile_number ?? '');
    setAge(profile?.age !== null && profile?.age !== undefined ? String(profile.age) : '');
    setGender(profile?.gender ?? 'Female');
    setDistrict(profile?.district ?? 'Bagalkote');
    setOccupation(profile?.occupation ?? '');
    setAnnualIncome(
      profile?.annual_family_income !== null && profile?.annual_family_income !== undefined
        ? String(profile.annual_family_income)
        : ''
    );
    setCategory(profile?.category ?? 'General');
    setIsPwd(profile?.is_pwd ?? false);
    setIsArtisan(profile?.is_artisan ?? false);
    setIsStreetVendor(profile?.is_street_vendor ?? false);
  }, [profile]);

  function handleCancelEdit() {
    setError(null);
    setSuccessMsg(null);
    setMobileNumber(profile?.mobile_number ?? '');
    setAge(profile?.age !== null && profile?.age !== undefined ? String(profile.age) : '');
    setGender(profile?.gender ?? 'Female');
    setDistrict(profile?.district ?? 'Bagalkote');
    setOccupation(profile?.occupation ?? '');
    setAnnualIncome(
      profile?.annual_family_income !== null && profile?.annual_family_income !== undefined
        ? String(profile.annual_family_income)
        : ''
    );
    setCategory(profile?.category ?? 'General');
    setIsPwd(profile?.is_pwd ?? false);
    setIsArtisan(profile?.is_artisan ?? false);
    setIsStreetVendor(profile?.is_street_vendor ?? false);
    setIsEditing(false);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSaving(true);
    try {
      const res = await apiRequest<{ profile: UserProfile; profile_complete: boolean }>('/api/profile', {
        method: 'PUT',
        body: {
          mobile_number: mobileNumber.trim(),
          age: Number(age),
          gender,
          district,
          occupation: occupation.trim(),
          annual_family_income: Number(annualIncome),
          category,
          is_pwd: isPwd,
          is_artisan: isArtisan,
          is_street_vendor: isStreetVendor,
        },
      });
      onProfileSaved(res.profile, res.profile_complete);
      setIsEditing(false);
      setSuccessMsg('Profile saved to database. Eligibility checks and recommendations now reflect your updated details.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0B192C]">Citizen Financial Profile</h1>
          <p className="text-sm text-slate-600 mt-1">
            {profileComplete
              ? 'Your profile is stored in read-only mode. Click Edit Profile to update any detail.'
              : 'Complete your profile once to activate accurate rule-based eligibility checks and scheme recommendations.'}
          </p>
        </div>

        {profileComplete && !isEditing && (
          <button
            type="button"
            onClick={() => {
              setSuccessMsg(null);
              setIsEditing(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#1B4FD8] hover:bg-[#163FB0] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Edit3 className="w-4 h-4" />
            Edit Profile
          </button>
        )}
      </section>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3 text-sm text-red-800">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3 text-sm text-emerald-800">
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Read-only view when saved and not editing */}
      {!isEditing && profile ? (
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="pb-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#0B192C]">{user.full_name}</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {user.email} · Last updated {formatDateShort(profile.updated_at)}
              </p>
            </div>
            <span className="text-xs font-semibold text-emerald-700">Read-Only Mode</span>
          </div>

          <dl className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-5">
            <div>
              <dt className="text-xs font-medium text-slate-500">Mobile Number</dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900 font-mono-num">
                {profile.mobile_number ?? 'Not recorded'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Age</dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900 font-mono-num">
                {profile.age !== null ? `${profile.age} years` : 'Not recorded'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Gender</dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900">
                {profile.gender ?? 'Not recorded'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">District</dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900">{profile.district}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Category</dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900">
                {profile.category ?? 'Not recorded'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Annual Family Income</dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900 font-mono-num">
                {formatINR(profile.annual_family_income, 'Not recorded')}
              </dd>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <dt className="text-xs font-medium text-slate-500">Occupation / Enterprise Activity</dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900">
                {profile.occupation ?? 'Not recorded'}
              </dd>
            </div>
            <div className="sm:col-span-2 lg:col-span-3 pt-4 border-t border-slate-100">
              <dt className="text-xs font-medium text-slate-500">Special Scheme Eligibility Indicators</dt>
              <dd className="mt-1.5 text-sm text-slate-800 flex flex-wrap gap-x-5 gap-y-1">
                <span>Persons with Disabilities (PwD ≥ 40%): <strong>{profile.is_pwd ? 'Yes' : 'No'}</strong></span>
                <span>Traditional Artisan / Craftsperson: <strong>{profile.is_artisan ? 'Yes' : 'No'}</strong></span>
                <span>Urban / Peri-urban Street Vendor: <strong>{profile.is_street_vendor ? 'Yes' : 'No'}</strong></span>
              </dd>
            </div>
          </dl>
        </section>
      ) : (
        <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="pb-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#0B192C]">
                {profileComplete ? 'Update Profile Information' : 'Complete Your Profile'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                All core fields are used strictly for rule-based scheme eligibility evaluation.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label htmlFor="prof-mobile" className="block text-sm font-medium text-slate-700 mb-1.5">
                Mobile number (10 digits)
              </label>
              <input
                id="prof-mobile"
                type="tel"
                required
                pattern="[6-9][0-9]{9}"
                value={mobileNumber}
                onChange={(e) => setMobileNumber(e.target.value)}
                placeholder="e.g., 9845012345"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 font-mono-num"
              />
            </div>

            <div>
              <label htmlFor="prof-age" className="block text-sm font-medium text-slate-700 mb-1.5">
                Age (in years)
              </label>
              <input
                id="prof-age"
                type="number"
                required
                min={14}
                max={100}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="e.g., 28"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 font-mono-num"
              />
            </div>

            <div>
              <label htmlFor="prof-gender" className="block text-sm font-medium text-slate-700 mb-1.5">
                Gender
              </label>
              <select
                id="prof-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              >
                {GENDERS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prof-district" className="block text-sm font-medium text-slate-700 mb-1.5">
                District (Karnataka)
              </label>
              <select
                id="prof-district"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              >
                {KARNATAKA_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prof-category" className="block text-sm font-medium text-slate-700 mb-1.5">
                Category
              </label>
              <select
                id="prof-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prof-income" className="block text-sm font-medium text-slate-700 mb-1.5">
                Annual family income (₹)
              </label>
              <input
                id="prof-income"
                type="number"
                required
                min={0}
                step={1000}
                value={annualIncome}
                onChange={(e) => setAnnualIncome(e.target.value)}
                placeholder="e.g., 180000"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 font-mono-num"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="prof-occupation" className="block text-sm font-medium text-slate-700 mb-1.5">
                Occupation / Business or Education Activity
              </label>
              <input
                id="prof-occupation"
                type="text"
                required
                value={occupation}
                onChange={(e) => setOccupation(e.target.value)}
                placeholder="e.g., Handloom weaver, Kirana shop owner, Engineering student, Street vendor"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200">
            <p className="text-sm font-medium text-slate-800 mb-3">
              Additional Eligibility Indicators (Optional)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={isArtisan}
                  onChange={(e) => setIsArtisan(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-[#1B4FD8]"
                />
                <span className="text-xs text-slate-700">
                  <strong className="block text-slate-900">Traditional Artisan</strong>
                  For PM Vishwakarma &amp; craft credit
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={isStreetVendor}
                  onChange={(e) => setIsStreetVendor(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-[#1B4FD8]"
                />
                <span className="text-xs text-slate-700">
                  <strong className="block text-slate-900">Street Vendor</strong>
                  For PM SVANidhi micro-credit
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={isPwd}
                  onChange={(e) => setIsPwd(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-[#1B4FD8]"
                />
                <span className="text-xs text-slate-700">
                  <strong className="block text-slate-900">Person with Disability</strong>
                  For NDFDC (≥ 40% benchmark)
                </span>
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
            {profileComplete && (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-[#1B4FD8] hover:bg-[#163FB0] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving Profile...' : 'Save Profile'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
