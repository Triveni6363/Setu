import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  HelpCircle,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatINR, formatLoanRange, isSafeHttpUrl } from '../lib/format';
import type { EligibilityResponse, SchemeEligibilityResult, UserProfile } from '../types';

interface EligibilityCheckerProps {
  profile: UserProfile | null;
  profileComplete: boolean;
  onGoToProfile: () => void;
  onOpenScheme: (schemeCode: string) => void;
}

export const EligibilityChecker: React.FC<EligibilityCheckerProps> = ({
  profile,
  profileComplete,
  onGoToProfile,
  onOpenScheme,
}) => {
  const [result, setResult] = useState<EligibilityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'eligible' | 'potentially_eligible' | 'not_eligible'>('eligible');

  // Optional inline inputs if profile fields are missing or user wants to test adjustments
  const [age, setAge] = useState<string>(profile?.age !== null && profile?.age !== undefined ? String(profile.age) : '');
  const [income, setIncome] = useState<string>(
    profile?.annual_family_income !== null && profile?.annual_family_income !== undefined
      ? String(profile.annual_family_income)
      : ''
  );
  const [category, setCategory] = useState<string>(profile?.category ?? '');
  const [gender, setGender] = useState<string>(profile?.gender ?? '');
  const [occupation, setOccupation] = useState<string>(profile?.occupation ?? '');
  const [isPwd, setIsPwd] = useState<boolean>(profile?.is_pwd ?? false);
  const [isArtisan, setIsArtisan] = useState<boolean>(profile?.is_artisan ?? false);
  const [isStreetVendor, setIsStreetVendor] = useState<boolean>(profile?.is_street_vendor ?? false);

  async function runCheck(overrideBody?: Record<string, unknown>) {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<EligibilityResponse>('/api/eligibility/check', {
        method: 'POST',
        body: overrideBody ?? {},
      });
      setResult(res);
      if (res.eligible.length > 0) setActiveTab('eligible');
      else if (res.potentially_eligible.length > 0) setActiveTab('potentially_eligible');
      else setActiveTab('not_eligible');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run eligibility evaluation.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    runCheck();
  }, [profile]);

  function handleCustomEvaluate(e: React.FormEvent) {
    e.preventDefault();
    runCheck({
      age: age.trim() === '' ? null : Number(age),
      annual_family_income: income.trim() === '' ? null : Number(income),
      category: category || null,
      gender: gender || null,
      occupation: occupation.trim() || null,
      is_pwd: isPwd,
      is_artisan: isArtisan,
      is_street_vendor: isStreetVendor,
    });
  }

  function renderResultCard(item: SchemeEligibilityResult) {
    const s = item.scheme;
    return (
      <article
        key={s.scheme_code}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
              {item.status === 'eligible' && (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Eligible
                </span>
              )}
              {item.status === 'potentially_eligible' && (
                <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                  <HelpCircle className="w-3.5 h-3.5" />
                  Potentially Eligible
                </span>
              )}
              {item.status === 'not_eligible' && (
                <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                  <XCircle className="w-3.5 h-3.5" />
                  Not Eligible
                </span>
              )}
              <span aria-hidden="true">·</span>
              <span>{s.agency}</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  s.verification === 'Needs Check'
                    ? 'text-red-700 font-semibold'
                    : s.verification === 'Secondary'
                    ? 'text-amber-700 font-medium'
                    : 'text-emerald-700 font-medium'
                }
              >
                {s.verification}
              </span>
            </div>
            <h3 className="mt-1.5 text-lg font-bold text-[#0B192C]">{s.scheme_name}</h3>
          </div>

          <div className="text-left sm:text-right shrink-0">
            <p className="text-xs text-slate-500">Recorded Loan Range</p>
            <p className="text-sm font-semibold text-[#0B192C] font-mono-num">
              {formatLoanRange(s.min_loan, s.max_loan)}
            </p>
          </div>
        </div>

        {/* Matched criteria */}
        {item.matched_reasons.length > 0 && (
          <div className="space-y-1">
            <p className="text-xs font-semibold text-emerald-800">Criteria Satisfied</p>
            <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
              {item.matched_reasons.map((r, idx) => (
                <li key={idx}>{r}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Missing details (never assumed ineligible!) */}
        {item.missing_fields.length > 0 && (
          <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 space-y-1">
            <p className="text-xs font-semibold text-amber-900">
              Additional Information Needed to Confirm Eligibility
            </p>
            <ul className="list-disc pl-5 text-xs text-amber-900 space-y-1">
              {item.missing_fields.map((m, idx) => (
                <li key={idx}>{m}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Disqualifying criteria */}
        {item.disqualifying_reasons.length > 0 && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 space-y-1">
            <p className="text-xs font-semibold text-red-900">Why Profile Currently Does Not Qualify</p>
            <ul className="list-disc pl-5 text-xs text-red-800 space-y-1">
              {item.disqualifying_reasons.map((d, idx) => (
                <li key={idx}>{d}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Advisory / Verification notes */}
        {item.advisory_notes.length > 0 && (
          <div className="text-xs text-slate-600 space-y-1">
            {item.advisory_notes.map((n, idx) => (
              <p key={idx} className="flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                <span>{n}</span>
              </p>
            ))}
          </div>
        )}

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onOpenScheme(s.scheme_code)}
            className="text-xs font-semibold text-[#1B4FD8] hover:underline cursor-pointer"
          >
            Inspect full scheme rules &amp; documents
          </button>
          <div className="flex items-center gap-3">
            {s.sources
              .filter((src) => isSafeHttpUrl(src.url))
              .slice(0, 1)
              .map((src, idx) => (
                <a
                  key={idx}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0D9488] hover:underline"
                >
                  {src.label}
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ))}
          </div>
        </div>
      </article>
    );
  }

  const displayedList =
    !result
      ? []
      : activeTab === 'eligible'
      ? result.eligible
      : activeTab === 'potentially_eligible'
      ? result.potentially_eligible
      : result.not_eligible;

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-[#0B192C]">Interactive Rule-Based Eligibility Checker</h1>
            <p className="text-sm text-slate-600 mt-1">
              Evaluates your saved profile against recorded government scheme rules. Missing details are never treated as automatic disqualification.
            </p>
          </div>
          {!profileComplete && (
            <button
              type="button"
              onClick={onGoToProfile}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0D9488] hover:bg-[#0B7C72] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              Save Complete Profile
            </button>
          )}
        </div>

        {/* Inline parameter form so missing info can be supplied or tested immediately */}
        <form onSubmit={handleCustomEvaluate} className="pt-4 border-t border-slate-200 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            <div>
              <label htmlFor="elig-age" className="block text-xs font-medium text-slate-600 mb-1">
                Age (years)
              </label>
              <input
                id="elig-age"
                type="number"
                min={14}
                max={100}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="Missing"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
              />
            </div>

            <div>
              <label htmlFor="elig-income" className="block text-xs font-medium text-slate-600 mb-1">
                Annual Income (₹)
              </label>
              <input
                id="elig-income"
                type="number"
                min={0}
                step={5000}
                value={income}
                onChange={(e) => setIncome(e.target.value)}
                placeholder="Missing"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
              />
            </div>

            <div>
              <label htmlFor="elig-cat" className="block text-xs font-medium text-slate-600 mb-1">
                Category
              </label>
              <select
                id="elig-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Not specified</option>
                <option value="General">General</option>
                <option value="OBC">OBC</option>
                <option value="SC">SC</option>
                <option value="ST">ST</option>
                <option value="EWS">EWS</option>
                <option value="Minority">Minority</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label htmlFor="elig-gender" className="block text-xs font-medium text-slate-600 mb-1">
                Gender
              </label>
              <select
                id="elig-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Not specified</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
                <option value="Prefer not to say">Prefer not to say</option>
              </select>
            </div>

            <div>
              <label htmlFor="elig-occ" className="block text-xs font-medium text-slate-600 mb-1">
                Occupation
              </label>
              <input
                id="elig-occ"
                type="text"
                value={occupation}
                onChange={(e) => setOccupation(e.target.value)}
                placeholder="e.g., Weaver, Student"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isArtisan}
                  onChange={(e) => setIsArtisan(e.target.checked)}
                  className="rounded border-slate-300 text-[#1B4FD8]"
                />
                Traditional Artisan
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isStreetVendor}
                  onChange={(e) => setIsStreetVendor(e.target.checked)}
                  className="rounded border-slate-300 text-[#1B4FD8]"
                />
                Street Vendor
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPwd}
                  onChange={(e) => setIsPwd(e.target.checked)}
                  className="rounded border-slate-300 text-[#1B4FD8]"
                />
                Person with Disability (PwD)
              </label>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1B4FD8] hover:bg-[#163FB0] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Re-Evaluate Eligibility
            </button>
          </div>
        </form>
      </section>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-center gap-2 text-sm text-red-800">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {result && (
        <>
          {/* Summary Segmented Selector */}
          <section className="flex flex-wrap items-center justify-between gap-4">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-200/75 rounded-lg">
              <button
                type="button"
                onClick={() => setActiveTab('eligible')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'eligible'
                    ? 'bg-white text-emerald-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Eligible (<span className="font-mono-num">{result.summary.eligible_count}</span>)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('potentially_eligible')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'potentially_eligible'
                    ? 'bg-white text-amber-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Potentially Eligible (
                <span className="font-mono-num">{result.summary.potentially_eligible_count}</span>)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('not_eligible')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'not_eligible'
                    ? 'bg-white text-red-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Not Eligible (
                <span className="font-mono-num">{result.summary.not_eligible_count}</span>)
              </button>
            </div>

            <p className="text-xs text-slate-500 font-mono-num">
              Evaluated Income: {formatINR(result.evaluated_input.annual_family_income, 'Not provided')}
            </p>
          </section>

          {/* Cards */}
          {displayedList.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
              No schemes fall into this category for the evaluated inputs. Switch tabs above to inspect other schemes.
            </div>
          ) : (
            <div className="space-y-4">{displayedList.map(renderResultCard)}</div>
          )}

          {/* Mandatory Non-Guarantee Institutional Disclaimer */}
          <div className="p-4 rounded-xl bg-white border border-slate-200 flex items-start gap-3 text-xs text-slate-600">
            <ShieldAlert className="w-4 h-4 text-[#0B192C] shrink-0 mt-0.5" />
            <p>{result.disclaimer}</p>
          </div>
        </>
      )}
    </div>
  );
};
