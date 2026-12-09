import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calculator,
  CheckCircle2,
  Compass,
  ExternalLink,
  Landmark,
  MapPin,
  MessageSquareText,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatLoanRange, isSafeHttpUrl } from '../lib/format';
import type { AppSection, AuthUser, Scheme } from '../types';

interface OverviewData {
  total_schemes: number;
  official_schemes: number;
  agencies_count: number;
  channel_partners_count: number;
  featured_schemes: Scheme[];
}

interface HomeViewProps {
  user: AuthUser | null;
  demoBusy: boolean;
  onDemoLogin: () => void;
  onNavigate: (section: AppSection) => void;
  onSearchSchemes: (query: string) => void;
  onOpenScheme: (schemeCode: string) => void;
  onLaunchEmi: (scheme: Scheme) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  user,
  demoBusy,
  onDemoLogin,
  onNavigate,
  onSearchSchemes,
  onOpenScheme,
  onLaunchEmi,
}) => {
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [quickQuery, setQuickQuery] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  useEffect(() => {
    apiRequest<OverviewData>('/api/overview')
      .then((res) => setOverview(res))
      .catch(() => {});
  }, []);

  function handleQuickSearch(e: React.FormEvent) {
    e.preventDefault();
    onSearchSchemes(quickQuery.trim());
  }

  return (
    <div className="space-y-8">
      {/* Editorial Civic Hero Split */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-center">
            <p className="text-xs font-semibold text-[#0D9488]">
              SETU Civic Financial Portal · Bagalkote District, Karnataka
            </p>
            <h1 className="mt-2.5 text-2xl sm:text-3xl lg:text-[2.25rem] font-bold tracking-tight text-[#0B192C] leading-[1.18] [text-wrap:balance]">
              AI-assisted government financial scheme discovery and partner locator
            </h1>
            <p className="mt-4 text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
              Explore verified central and Karnataka state credit schemes—including PMMY MUDRA,
              PMEGP, Stand-Up India, PM Vishwakarma, PM SVANidhi, CGTMSE, NSFDC, NBCFDC, NSTFDC,
              NDFDC, NMDFC, NSKFDC, and Karnataka Udyogini—with transparent eligibility rules,
              grounded RAG Q&amp;A, EMI planning, and Bagalkote facilitation desks.
            </p>

            {/* Quick Scheme Search Bar */}
            <form onSubmit={handleQuickSearch} className="mt-6 flex flex-col sm:flex-row gap-2.5 max-w-xl">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={quickQuery}
                  onChange={(e) => setQuickQuery(e.target.value)}
                  placeholder="Search schemes (e.g., MUDRA, Women, SC, Artisan, Education)..."
                  className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1B4FD8] hover:bg-[#163FB0] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Search Schemes
              </button>
            </form>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('eligibility')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] hover:bg-[#142B47] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Check My Eligibility
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('partners')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B192C] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 text-[#0D9488]" />
                Bagalkote Map
              </button>
              {!user && (
                <button
                  type="button"
                  onClick={onDemoLogin}
                  disabled={demoBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0D9488] bg-teal-50 hover:bg-teal-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <Compass className="w-3.5 h-3.5" />
                  {demoBusy ? 'Loading Demo...' : 'Open Demo Citizen Profile'}
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[260px] bg-[#0B192C]">
            {!heroImgFailed ? (
              <img
                src="/src/assets/images/hero_setu_civic_1795951307444.jpg"
                alt="Karnataka civic financial assistance center and small-business artisan workshop courtyard"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center text-white">
                <Landmark className="w-10 h-10 text-[#14B8A6] mb-3" />
                <p className="text-base font-semibold font-display">SETU Citizen Assistance</p>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0B192C]/90 via-[#0B192C]/45 to-transparent p-5 text-white">
              <p className="text-xs font-semibold">Bagalkote District Coverage</p>
              <p className="text-[11px] text-slate-200 mt-0.5">
                Bagalkote · Jamkhandi · Mudhol · Badami · Hungund · Ilkal · Bilagi · Rabkavi Banhatti
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Live Database Metrics Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Stored Financial Schemes</p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-[#0B192C] font-mono-num">
            {overview ? overview.total_schemes : '14'}
          </p>
          <p className="mt-1 text-xs text-slate-500">Central &amp; Karnataka State</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Official Verified Entries</p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-emerald-700 font-mono-num">
            {overview ? overview.official_schemes : '11'}
          </p>
          <p className="mt-1 text-xs text-slate-500">With direct .gov.in source links</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Government Agencies</p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-[#1B4FD8] font-mono-num">
            {overview ? overview.agencies_count : '14'}
          </p>
          <p className="mt-1 text-xs text-slate-500">MUDRA, KVIC, SIDBI, NSFDC, KSWDC...</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Bagalkote Partner Desks</p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-[#0D9488] font-mono-num">
            {overview ? overview.channel_partners_count : '10'}
          </p>
          <p className="mt-1 text-xs text-slate-500">Interactive OpenStreetMap locator</p>
        </div>
      </section>

      {/* Direct Interactive Modules Grid */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#0B192C]">Citizen Financial Assistance Modules</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Every module is connected live to SETU&apos;s SQL database and rule engine.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('schemes')}
            className="text-left bg-white border border-slate-200 hover:border-[#1B4FD8] rounded-xl p-5 transition-colors cursor-pointer"
          >
            <BookOpen className="w-5 h-5 text-[#1B4FD8]" />
            <h3 className="mt-3 text-sm font-bold text-[#0B192C]">Government Schemes Directory</h3>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              Filter all 14 schemes across SC, ST, OBC, Women, Minority, PwD, Artisan, Street Vendors, Education, Business, and Microfinance.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('eligibility')}
            className="text-left bg-white border border-slate-200 hover:border-[#0D9488] rounded-xl p-5 transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-5 h-5 text-[#0D9488]" />
            <h3 className="mt-3 text-sm font-bold text-[#0B192C]">Interactive Eligibility Checker</h3>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              Check age, income, category, gender, and occupation against stored scheme rules with transparent eligible &amp; potentially eligible results.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('recommender')}
            className="text-left bg-white border border-slate-200 hover:border-[#1B4FD8] rounded-xl p-5 transition-colors cursor-pointer"
          >
            <Sparkles className="w-5 h-5 text-[#1B4FD8]" />
            <h3 className="mt-3 text-sm font-bold text-[#0B192C]">AI-Assisted Scheme Recommender</h3>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              Match your funding purpose and desired loan amount with rule-filtered schemes and plain-language AI explanations.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('assistant')}
            className="text-left bg-white border border-slate-200 hover:border-[#0D9488] rounded-xl p-5 transition-colors cursor-pointer"
          >
            <MessageSquareText className="w-5 h-5 text-[#0D9488]" />
            <h3 className="mt-3 text-sm font-bold text-[#0B192C]">RAG Scheme Assistant</h3>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              Ask questions about benefits, documents, or loan limits. Every response cites retrieved scheme records and official portals.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('emi')}
            className="text-left bg-white border border-slate-200 hover:border-[#1B4FD8] rounded-xl p-5 transition-colors cursor-pointer"
          >
            <Calculator className="w-5 h-5 text-[#1B4FD8]" />
            <h3 className="mt-3 text-sm font-bold text-[#0B192C]">Reducing-Balance EMI Calculator</h3>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              Load scheme presets or custom rates to calculate monthly EMI, total interest payable, and year-by-year amortization.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('partners')}
            className="text-left bg-white border border-slate-200 hover:border-[#0D9488] rounded-xl p-5 transition-colors cursor-pointer"
          >
            <MapPin className="w-5 h-5 text-[#0D9488]" />
            <h3 className="mt-3 text-sm font-bold text-[#0B192C]">Bagalkote Channel Partner Locator</h3>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              Explore Leaflet + OpenStreetMap markers for Lead Bank desks, DIC centers, and corporation helpdesks across Bagalkote district.
            </p>
          </button>
        </div>
      </section>

      {/* Featured Government Schemes Preview */}
      {overview && overview.featured_schemes.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-[#0B192C]">Featured Government Financial Schemes</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Live records from SETU&apos;s database with verification status and official portal links
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('schemes')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B4FD8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              View All {overview.total_schemes} Schemes
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {overview.featured_schemes.map((s) => (
              <article
                key={s.scheme_code}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="text-xs text-slate-500 flex items-center gap-1.5">
                    <span className="font-mono-num">{s.scheme_code}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                      <CheckCircle2 className="w-3 h-3" />
                      {s.verification}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-bold text-[#0B192C] leading-snug">
                    {s.scheme_name}
                  </h3>
                  <p className="text-xs text-[#0D9488] mt-0.5">{s.agency}</p>
                  <p className="mt-2.5 text-xs text-slate-600 line-clamp-2 leading-relaxed">
                    {s.description}
                  </p>
                  <p className="mt-3 text-xs font-semibold text-slate-900 font-mono-num">
                    {formatLoanRange(s.min_loan, s.max_loan)}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => onOpenScheme(s.scheme_code)}
                    className="font-semibold text-[#1B4FD8] hover:underline cursor-pointer"
                  >
                    Details
                  </button>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onLaunchEmi(s)}
                      className="text-slate-600 hover:text-[#0B192C] cursor-pointer"
                    >
                      EMI
                    </button>
                    {s.sources[0] && isSafeHttpUrl(s.sources[0].url) && (
                      <a
                        href={s.sources[0].url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#0D9488] hover:underline"
                      >
                        Source
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
