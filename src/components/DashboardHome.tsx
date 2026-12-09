import React from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  MapPin,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { formatDateShort, formatINR } from '../lib/format';
import type { AppSection, DashboardData } from '../types';

interface DashboardHomeProps {
  data: DashboardData | null;
  loading: boolean;
  error: string | null;
  onNavigate: (section: AppSection) => void;
  onOpenScheme: (schemeCode: string) => void;
  onRefresh: () => void;
}

export const DashboardHome: React.FC<DashboardHomeProps> = ({
  data,
  loading,
  error,
  onNavigate,
  onOpenScheme,
  onRefresh,
}) => {
  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white border border-red-200 rounded-xl p-6 text-center">
        <AlertCircle className="w-8 h-8 text-red-600 mx-auto mb-2" />
        <p className="text-sm font-semibold text-slate-900">Unable to load dashboard statistics</p>
        <p className="text-xs text-slate-600 mt-1">{error ?? 'Please retry.'}</p>
        <button
          type="button"
          onClick={onRefresh}
          className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#1B4FD8] rounded-lg cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Welcome & Profile Status Header */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#0D9488]">
            {data.profile?.district ? `${data.profile.district} District, Karnataka` : 'Karnataka Citizen Portal'}
          </p>
          <h1 className="text-2xl font-bold text-[#0B192C] mt-1">
            Welcome back, {data.user.full_name}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-medium">
              {data.profile_complete ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  <span className="text-emerald-800">Profile Complete</span>
                </>
              ) : (
                <>
                  <AlertCircle className="w-4 h-4 text-amber-600" />
                  <span className="text-amber-800">Profile Incomplete — Action Needed</span>
                </>
              )}
            </span>
            {data.profile?.category && (
              <>
                <span aria-hidden="true">·</span>
                <span>Category: {data.profile.category}</span>
              </>
            )}
            {data.profile?.annual_family_income !== null && data.profile?.annual_family_income !== undefined && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">
                  Family Income: {formatINR(data.profile.annual_family_income)}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!data.profile_complete ? (
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0D9488] hover:bg-[#0B7C72] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              Complete Profile
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('recommender')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#1B4FD8] hover:bg-[#163FB0] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Get AI Recommendations
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </section>

      {/* Dynamic Database KPI Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Schemes Available</p>
          <p className="mt-2 text-3xl font-bold text-[#0B192C] font-mono-num">
            {data.stats.total_schemes}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Central &amp; Karnataka State records</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Eligible Schemes</p>
          <p className="mt-2 text-3xl font-bold text-emerald-700 font-mono-num">
            {data.stats.eligible_schemes}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Plus <span className="font-mono-num font-medium text-amber-700">{data.stats.potentially_eligible_schemes}</span> potentially eligible
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Saved Recommendations</p>
          <p className="mt-2 text-3xl font-bold text-[#1B4FD8] font-mono-num">
            {data.stats.recommended_runs}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Stored in recommendation history</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Channel Partner Desks</p>
          <p className="mt-2 text-3xl font-bold text-[#0D9488] font-mono-num">
            {data.stats.channel_partners_count}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {data.stats.verified_partners_count && data.stats.verified_partners_count > 0 ? (
              <>
                <span className="font-mono-num font-medium text-emerald-700">
                  {data.stats.verified_partners_count}
                </span>{' '}
                verified · Bagalkote directory
              </>
            ) : (
              'Bagalkote district directory'
            )}
          </p>
        </div>
      </section>

      {/* Quick Access Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('eligibility')}
          className="text-left bg-white border border-slate-200 hover:border-[#1B4FD8] rounded-xl p-4 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <ShieldCheck className="w-5 h-5 text-emerald-700" />
            <ArrowRight className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-3 text-sm font-semibold text-[#0B192C]">Eligibility Checker</p>
          <p className="mt-0.5 text-xs text-slate-500">Rule-based match against your profile</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('assistant')}
          className="text-left bg-white border border-slate-200 hover:border-[#1B4FD8] rounded-xl p-4 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <MessageSquareText className="w-5 h-5 text-[#1B4FD8]" />
            <ArrowRight className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-3 text-sm font-semibold text-[#0B192C]">RAG Scheme Assistant</p>
          <p className="mt-0.5 text-xs text-slate-500">Ask grounded questions with citations</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('emi')}
          className="text-left bg-white border border-slate-200 hover:border-[#0D9488] rounded-xl p-4 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <Calculator className="w-5 h-5 text-[#0D9488]" />
            <ArrowRight className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-3 text-sm font-semibold text-[#0B192C]">EMI Calculator</p>
          <p className="mt-0.5 text-xs text-slate-500">Estimate reducing-balance instalments</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('partners')}
          className="text-left bg-white border border-slate-200 hover:border-[#0D9488] rounded-xl p-4 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <MapPin className="w-5 h-5 text-[#1B4FD8]" />
            <ArrowRight className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-3 text-sm font-semibold text-[#0B192C]">Channel Partner Locator</p>
          <p className="mt-0.5 text-xs text-slate-500">Interactive Bagalkote district map</p>
        </button>
      </section>

      {/* Main Split: Top Eligible Schemes + Recent Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-bold text-[#0B192C]">Top Eligible Schemes</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Automatically evaluated from your saved citizen profile
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('eligibility')}
              className="text-xs font-semibold text-[#1B4FD8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              View full report
            </button>
          </div>

          {data.top_eligible.length === 0 ? (
            <div className="py-10 text-center">
              <Sparkles className="w-7 h-7 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-800">
                Complete your profile to see matched schemes
              </p>
              <p className="text-xs text-slate-500 mt-1">
                SETU uses your age, category, income, and occupation to evaluate eligibility accurately.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#1B4FD8] rounded-lg cursor-pointer"
              >
                Go to Profile
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.top_eligible.map((item) => (
                <div
                  key={item.scheme_code}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenScheme(item.scheme_code)}
                      className="text-sm font-semibold text-[#0B192C] hover:text-[#1B4FD8] text-left cursor-pointer"
                    >
                      {item.scheme_name}
                    </button>
                    <p className="text-xs text-slate-500 mt-1">
                      <span>{item.agency}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span
                        className={
                          item.verification === 'Official'
                            ? 'text-emerald-700 font-medium'
                            : item.verification === 'Secondary'
                            ? 'text-amber-700 font-medium'
                            : 'text-red-700 font-medium'
                        }
                      >
                        {item.verification}
                      </span>
                    </p>
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <p className="text-sm font-semibold text-[#0B192C] font-mono-num">
                      {item.max_loan ? `Up to ${formatINR(item.max_loan)}` : 'Varies by lender'}
                    </p>
                    <button
                      type="button"
                      onClick={() => onOpenScheme(item.scheme_code)}
                      className="text-xs font-medium text-[#0D9488] hover:underline mt-0.5 cursor-pointer"
                    >
                      Inspect details
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-bold text-[#0B192C]">Recent Scheme Activity</h2>
              <p className="text-xs text-slate-500 mt-0.5">Live history from your account records</p>
            </div>
          </div>

          {data.recent_activity.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">
              Your eligibility checks, AI recommendations, and assistant questions will appear here.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recent_activity.map((act) => (
                <div key={act.id} className="py-3.5">
                  <p className="text-sm text-slate-800 leading-snug">{act.summary}</p>
                  <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono-num">{formatDateShort(act.created_at)}</span>
                    {act.scheme_code && (
                      <>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => onOpenScheme(act.scheme_code!)}
                          className="text-[#1B4FD8] hover:underline cursor-pointer"
                        >
                          {act.scheme_code}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Recently Added & Updated Schemes (immediately reflects Admin Portal additions) */}
      {data.latest_schemes && data.latest_schemes.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-bold text-[#0B192C]">
                Latest Published &amp; Verified Schemes
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Newest Central and Karnataka programmes synced live from the SETU directory
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('schemes')}
              className="text-xs font-semibold text-[#1B4FD8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Browse all schemes
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
            {data.latest_schemes.map((s) => (
              <button
                key={s.scheme_code}
                type="button"
                onClick={() => onOpenScheme(s.scheme_code)}
                className="text-left p-4 rounded-lg border border-slate-200 hover:border-[#1B4FD8] transition-colors cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <p className="text-xs text-slate-500 truncate">{s.agency}</p>
                  <p className="text-sm font-semibold text-[#0B192C] mt-1 line-clamp-2">
                    {s.scheme_name}
                  </p>
                </div>
                <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span
                    className={
                      s.verification === 'Official'
                        ? 'font-semibold text-emerald-700'
                        : s.verification === 'Secondary'
                        ? 'font-semibold text-amber-700'
                        : 'font-semibold text-red-700'
                    }
                  >
                    {s.verification}
                  </span>
                  <span className="font-mono-num text-slate-700">
                    {s.max_loan ? formatINR(s.max_loan) : 'Varies'}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
