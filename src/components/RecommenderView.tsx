import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Clock,
  ExternalLink,
  HelpCircle,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { formatDateShort, formatINR, formatLoanRange, isSafeHttpUrl } from '../lib/format';
import type {
  RecommendationHistoryItem,
  RecommendationResponse,
  Scheme,
  UserProfile,
} from '../types';

const PURPOSE_OPTIONS = [
  'Start a new small business / micro-enterprise',
  'Expand existing shop or working capital',
  'Traditional artisan craft tools & workshop credit',
  'Urban street vending working capital',
  'Higher or technical education loan',
  'Machinery & manufacturing unit setup',
  'Women-led self-employment venture',
];

interface RecommenderViewProps {
  isAuthenticated: boolean;
  profile: UserProfile | null;
  profileComplete: boolean;
  onGoToProfile: () => void;
  onGoToAuth: () => void;
  onOpenScheme: (schemeCode: string) => void;
  onLaunchEmi: (scheme: Scheme) => void;
  onRecommendationSaved: () => void;
}

export const RecommenderView: React.FC<RecommenderViewProps> = ({
  isAuthenticated,
  profile,
  profileComplete,
  onGoToProfile,
  onGoToAuth,
  onOpenScheme,
  onLaunchEmi,
  onRecommendationSaved,
}) => {
  const [purpose, setPurpose] = useState(PURPOSE_OPTIONS[0]);
  const [loanAmount, setLoanAmount] = useState('250000');
  const [guestAge, setGuestAge] = useState('29');
  const [guestIncome, setGuestIncome] = useState('180000');
  const [guestCategory, setGuestCategory] = useState('OBC');
  const [guestGender, setGuestGender] = useState('Female');
  const [guestOccupation, setGuestOccupation] = useState('Small Business / Artisan');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recommendation, setRecommendation] = useState<RecommendationResponse | null>(null);
  const [history, setHistory] = useState<RecommendationHistoryItem[]>([]);

  async function loadHistory() {
    if (!isAuthenticated) {
      setHistory([]);
      return;
    }
    try {
      const res = await apiRequest<{ history: RecommendationHistoryItem[] }>(
        '/api/recommendations/history'
      );
      setHistory(res.history);
    } catch {
      // Non-blocking
    }
  }

  useEffect(() => {
    loadHistory();
  }, [isAuthenticated]);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const parsedAmount = loanAmount.trim() ? Number(loanAmount) : null;
      const bodyPayload: Record<string, unknown> = {
        funding_purpose: purpose,
        desired_loan_amount: parsedAmount,
      };
      if (!profileComplete) {
        bodyPayload.guest_profile = {
          age: guestAge.trim() ? Number(guestAge) : null,
          annual_family_income: guestIncome.trim() ? Number(guestIncome) : null,
          category: guestCategory || null,
          gender: guestGender || null,
          district: 'Bagalkote',
          occupation: guestOccupation.trim() || null,
        };
      }

      const res = await apiRequest<RecommendationResponse>('/api/recommendations', {
        method: 'POST',
        body: bodyPayload,
      });
      setRecommendation(res);
      if (isAuthenticated) {
        loadHistory();
        onRecommendationSaved();
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to generate recommendations.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-[#0B192C]">AI-Assisted Scheme Recommendation</h1>
            <p className="text-sm text-slate-600 mt-1">
              Combines strict rule-based eligibility filtering with plain-language AI explanations grounded exclusively in SETU&apos;s stored scheme records.
            </p>
          </div>
          {!isAuthenticated ? (
            <button
              type="button"
              onClick={onGoToAuth}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1B4FD8] bg-blue-50 hover:bg-blue-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              Sign In to Save History
            </button>
          ) : !profileComplete ? (
            <button
              type="button"
              onClick={onGoToProfile}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0D9488] hover:bg-[#0B7C72] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              Save Full Profile
            </button>
          ) : null}
        </div>

        <form onSubmit={handleGenerate} className="space-y-4 pt-3 border-t border-slate-200">
          {profileComplete && profile ? (
            <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>Using Saved Profile:</span>
              <strong className="text-slate-900">{profile.category}</strong>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                Income {formatINR(profile.annual_family_income)}
              </span>
              <span aria-hidden="true">·</span>
              <span>{profile.district}</span>
              <span aria-hidden="true">·</span>
              <span>{profile.occupation}</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label htmlFor="rec-g-age" className="block text-xs font-medium text-slate-600 mb-1">
                  Age
                </label>
                <input
                  id="rec-g-age"
                  type="number"
                  min={14}
                  max={100}
                  value={guestAge}
                  onChange={(e) => setGuestAge(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label htmlFor="rec-g-inc" className="block text-xs font-medium text-slate-600 mb-1">
                  Family Income (₹)
                </label>
                <input
                  id="rec-g-inc"
                  type="number"
                  min={0}
                  step={10000}
                  value={guestIncome}
                  onChange={(e) => setGuestIncome(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label htmlFor="rec-g-cat" className="block text-xs font-medium text-slate-600 mb-1">
                  Category
                </label>
                <select
                  id="rec-g-cat"
                  value={guestCategory}
                  onChange={(e) => setGuestCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="General">General</option>
                  <option value="OBC">OBC</option>
                  <option value="SC">SC</option>
                  <option value="ST">ST</option>
                  <option value="EWS">EWS</option>
                  <option value="Minority">Minority</option>
                </select>
              </div>
              <div>
                <label htmlFor="rec-g-gen" className="block text-xs font-medium text-slate-600 mb-1">
                  Gender
                </label>
                <select
                  id="rec-g-gen"
                  value={guestGender}
                  onChange={(e) => setGuestGender(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label htmlFor="rec-g-occ" className="block text-xs font-medium text-slate-600 mb-1">
                  Occupation
                </label>
                <input
                  id="rec-g-occ"
                  type="text"
                  value={guestOccupation}
                  onChange={(e) => setGuestOccupation(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-6">
              <label htmlFor="rec-purpose" className="block text-sm font-medium text-slate-700 mb-1.5">
                Purpose of funding
              </label>
              <select
                id="rec-purpose"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              >
                {PURPOSE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label htmlFor="rec-amount" className="block text-sm font-medium text-slate-700 mb-1.5">
                Desired loan amount (₹)
              </label>
              <input
                id="rec-amount"
                type="number"
                min={10000}
                max={50000000}
                step={10000}
                value={loanAmount}
                onChange={(e) => setLoanAmount(e.target.value)}
                placeholder="e.g., 250000"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg font-mono-num"
              />
            </div>

            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1B4FD8] hover:bg-[#163FB0] rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4" />
                {loading ? 'Analyzing...' : 'Recommend Schemes'}
              </button>
            </div>
          </div>
        </form>
      </section>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      {recommendation && (
        <div className="space-y-6">
          {/* AI Explanation Panel */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <h2 className="text-base font-bold text-[#0B192C]">
                Personalized Recommendation Brief
              </h2>
              <span className="text-xs font-medium text-[#0D9488]">
                {recommendation.explanation_mode === 'gemini_ai'
                  ? 'Grounded AI Explanation · Rule-Based Eligibility Primary'
                  : 'Rule-Based Recommendation Summary'}
              </span>
            </div>
            <div className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">
              {recommendation.explanation}
            </div>
          </section>

          {/* Recommended Scheme Cards */}
          <section className="space-y-4">
            <h2 className="text-base font-bold text-[#0B192C]">
              Recommended Schemes ({recommendation.recommendations.length})
            </h2>

            {recommendation.recommendations.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
                No eligible schemes matched this exact purpose and amount. Try a broader funding purpose or review the full directory.
              </div>
            ) : (
              recommendation.recommendations.map((item) => {
                const s = item.scheme;
                return (
                  <article
                    key={s.scheme_code}
                    className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                          {item.eligibility_status === 'eligible' ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Eligible
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                              <HelpCircle className="w-3.5 h-3.5" />
                              Potentially Eligible
                            </span>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{s.agency}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              s.verification === 'Needs Check'
                                ? 'text-red-700 font-semibold'
                                : 'text-slate-600 font-medium'
                            }
                          >
                            {s.verification}
                          </span>
                        </div>
                        <h3 className="mt-1.5 text-lg font-bold text-[#0B192C]">{s.scheme_name}</h3>
                      </div>

                      <div className="text-left sm:text-right shrink-0">
                        <p className="text-xs text-slate-500">Maximum Recorded Amount</p>
                        <p className="text-base font-bold text-[#0B192C] font-mono-num">
                          {s.max_loan ? formatINR(s.max_loan) : 'Varies by lender'}
                        </p>
                        <p className="text-xs text-slate-500 font-mono-num">
                          Range: {formatLoanRange(s.min_loan, s.max_loan)}
                        </p>
                      </div>
                    </div>

                    <p className="text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
                      <strong className="text-[#0B192C]">Why this matches your profile:</strong>{' '}
                      {item.match_summary}
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div>
                        <p className="font-semibold text-slate-800 mb-1">Interest Information</p>
                        <p className="text-slate-600 leading-relaxed">{s.interest ?? 'Not recorded'}</p>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-800 mb-1">Main Benefits</p>
                        <ul className="list-disc pl-4 text-slate-600 space-y-1">
                          {s.benefits.slice(0, 2).map((b, i) => (
                            <li key={i}>{b}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {s.verification === 'Needs Check' && (
                      <p className="text-xs text-red-700 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        Marked Needs Check — verify current status and terms on the official source portal.
                      </p>
                    )}

                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => onOpenScheme(s.scheme_code)}
                          className="text-xs font-semibold text-[#1B4FD8] hover:underline cursor-pointer"
                        >
                          Full Details &amp; Documents
                        </button>
                        <button
                          type="button"
                          onClick={() => onLaunchEmi(s)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-[#0B192C] cursor-pointer"
                        >
                          <Calculator className="w-3.5 h-3.5 text-[#0D9488]" />
                          Estimate EMI
                        </button>
                      </div>

                      {s.sources[0] && isSafeHttpUrl(s.sources[0].url) && (
                        <a
                          href={s.sources[0].url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:underline"
                        >
                          {s.sources[0].label}
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </section>
        </div>
      )}

      {/* Saved Recommendation History Table */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="pb-4 border-b border-slate-200 flex items-center gap-2">
          <Clock className="w-4 h-4 text-[#0D9488]" />
          <h2 className="text-base font-bold text-[#0B192C]">Recommendation History</h2>
        </div>

        {history.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            No recommendations saved yet. Generate your first recommendation above to store it here.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-3 pr-4 font-semibold">Date</th>
                  <th className="py-3 pr-4 font-semibold">Funding Purpose</th>
                  <th className="py-3 pr-4 font-semibold text-right">Desired Amount</th>
                  <th className="py-3 pr-4 font-semibold text-right">Matched</th>
                  <th className="py-3 font-semibold">Recommended Schemes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4 font-mono-num text-slate-600 whitespace-nowrap">
                      {formatDateShort(h.created_at)}
                    </td>
                    <td className="py-3 pr-4 font-medium text-slate-900">{h.funding_purpose}</td>
                    <td className="py-3 pr-4 text-right font-mono-num text-slate-800 whitespace-nowrap">
                      {formatINR(h.desired_loan_amount, 'Flexible')}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono-num text-slate-700 whitespace-nowrap">
                      {h.eligible_count} Elig / {h.potentially_eligible_count} Pot
                    </td>
                    <td className="py-3 text-slate-600 font-mono-num">
                      {h.recommended_scheme_codes.join(', ') || 'None'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
