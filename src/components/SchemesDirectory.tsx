import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ExternalLink,
  FileText,
  Info,
  Search,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatDateShort, formatINR, formatLoanRange, isSafeHttpUrl } from '../lib/format';
import type { Scheme } from '../types';

const DIRECTORY_FILTERS = [
  'All',
  'SC',
  'ST',
  'OBC',
  'Women',
  'General',
  'Minority',
  'Persons with Disabilities',
  'Artisan',
  'Street Vendors',
  'Education loans',
  'Business loans',
  'Microfinance schemes',
] as const;

interface SchemesDirectoryProps {
  initialSchemeCode?: string | null;
  initialSearchQuery?: string;
  onClearInitialScheme?: () => void;
  onClearInitialSearch?: () => void;
  onLaunchEmi: (scheme: Scheme) => void;
}

export const SchemesDirectory: React.FC<SchemesDirectoryProps> = ({
  initialSchemeCode,
  initialSearchQuery,
  onClearInitialScheme,
  onClearInitialSearch,
  onLaunchEmi,
}) => {
  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery ?? '');
  const [activeFilter, setActiveFilter] = useState<string>('All');
  const [verificationFilter, setVerificationFilter] = useState<string>('All');
  const [selectedScheme, setSelectedScheme] = useState<Scheme | null>(null);

  useEffect(() => {
    if (initialSearchQuery) {
      setSearchQuery(initialSearchQuery);
      onClearInitialSearch?.();
    }
  }, [initialSearchQuery]);

  useEffect(() => {
    let active = true;
    async function loadSchemes() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (searchQuery.trim()) params.set('q', searchQuery.trim());
        if (activeFilter !== 'All') params.set('filter', activeFilter);
        if (verificationFilter !== 'All') params.set('verification', verificationFilter);

        const res = await apiRequest<{ schemes: Scheme[]; total: number }>(
          `/api/schemes${params.toString() ? `?${params.toString()}` : ''}`
        );
        if (!active) return;
        setSchemes(res.schemes);

        if (initialSchemeCode) {
          const found = res.schemes.find((s) => s.scheme_code === initialSchemeCode);
          if (found) {
            setSelectedScheme(found);
            onClearInitialScheme?.();
          }
        }
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load schemes.');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadSchemes();
    return () => {
      active = false;
    };
  }, [searchQuery, activeFilter, verificationFilter, initialSchemeCode]);

  function renderVerificationText(status: Scheme['verification']) {
    if (status === 'Official') {
      return (
        <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Official
        </span>
      );
    }
    if (status === 'Secondary') {
      return (
        <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
          <Info className="w-3.5 h-3.5" />
          Secondary
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-red-700 font-semibold">
        <AlertTriangle className="w-3.5 h-3.5" />
        Needs Check
      </span>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Search Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-[#0B192C]">Government Financial Schemes Directory</h1>
            <p className="text-sm text-slate-600 mt-1">
              Search verified central and Karnataka state credit schemes. Schemes marked{' '}
              <strong className="text-red-700">Needs Check</strong> are not confirmed as current—verify via official source links.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="verif-select" className="text-xs font-medium text-slate-600 whitespace-nowrap">
              Verification:
            </label>
            <select
              id="verif-select"
              value={verificationFilter}
              onChange={(e) => setVerificationFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800"
            >
              <option value="All">All Labels</option>
              <option value="Official">Official</option>
              <option value="Secondary">Secondary</option>
              <option value="Needs Check">Needs Check</option>
            </select>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by scheme name, agency (e.g., NSFDC, MUDRA, PMEGP, KSWDC), or category..."
            className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
          />
        </div>

        {/* Interactive Filter Tabs (clean segmented buttons) */}
        <div className="flex flex-wrap items-center gap-1.5">
          {DIRECTORY_FILTERS.map((f) => {
            const active = activeFilter === f;
            return (
              <button
                key={f}
                type="button"
                onClick={() => setActiveFilter(f)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#0B192C] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {f}
              </button>
            );
          })}
        </div>
      </section>

      {/* Results Area */}
      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-52 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : schemes.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-base font-semibold text-slate-800">No schemes match your current filters</p>
          <p className="text-sm text-slate-500 mt-1">
            Try clearing your search text or switching back to "All" categories.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setActiveFilter('All');
              setVerificationFilter('All');
            }}
            className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#1B4FD8] rounded-lg cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {schemes.map((scheme) => (
            <article
              key={scheme.scheme_code}
              className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-6 flex flex-col justify-between transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-mono-num text-slate-600">{scheme.scheme_code}</span>
                    <span aria-hidden="true">·</span>
                    <span>{scheme.level}{scheme.state ? ` (${scheme.state})` : ''}</span>
                    <span aria-hidden="true">·</span>
                    {renderVerificationText(scheme.verification)}
                  </div>
                </div>

                <h2 className="mt-2 text-lg font-bold text-[#0B192C] leading-snug">
                  {scheme.scheme_name}
                </h2>
                <p className="text-xs font-medium text-[#0D9488] mt-1">{scheme.agency}</p>
                <p className="mt-3 text-sm text-slate-600 leading-relaxed line-clamp-3">
                  {scheme.description}
                </p>

                {scheme.verification === 'Needs Check' && (
                  <p className="mt-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    Needs Check: Not confirmed as current. Verify active rules and intake dates using the official source link below.
                  </p>
                )}

                <dl className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <dt className="text-slate-500">Loan Amount</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 font-mono-num">
                      {formatLoanRange(scheme.min_loan, scheme.max_loan)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Max Family Income</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 font-mono-num">
                      {scheme.max_family_income !== null
                        ? formatINR(scheme.max_family_income)
                        : 'No recorded ceiling'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Eligible Groups</dt>
                    <dd className="mt-0.5 text-slate-800 truncate" title={scheme.eligible_categories.join(', ')}>
                      {scheme.eligible_categories.join(', ')}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Scheme Type</dt>
                    <dd className="mt-0.5 text-slate-800 truncate">
                      {scheme.scheme_types.join(' / ')}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedScheme(scheme)}
                  className="text-sm font-semibold text-[#1B4FD8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  View Full Details
                </button>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onLaunchEmi(scheme)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-[#0B192C] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Calculator className="w-3.5 h-3.5 text-[#0D9488]" />
                    Estimate EMI
                  </button>
                  {scheme.sources[0] && isSafeHttpUrl(scheme.sources[0].url) && (
                    <a
                      href={scheme.sources[0].url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#0D9488] hover:underline whitespace-nowrap shrink-0"
                    >
                      Official Site
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Scheme Detail Modal */}
      {selectedScheme && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="scheme-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4">
              <div>
                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-mono-num">{selectedScheme.scheme_code}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {selectedScheme.level}
                    {selectedScheme.state ? ` (${selectedScheme.state})` : ''}
                  </span>
                  <span aria-hidden="true">·</span>
                  {renderVerificationText(selectedScheme.verification)}
                  <span aria-hidden="true">·</span>
                  <span>Last checked {formatDateShort(selectedScheme.last_checked)}</span>
                </div>
                <h2 id="scheme-modal-title" className="text-xl font-bold text-[#0B192C] mt-1">
                  {selectedScheme.scheme_name}
                </h2>
                <p className="text-sm text-[#0D9488] font-medium mt-0.5">{selectedScheme.agency}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedScheme(null)}
                aria-label="Close scheme details"
                className="p-2 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 text-sm">
              {selectedScheme.verification === 'Needs Check' && (
                <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs leading-relaxed">
                  <strong>Verification Notice (Needs Check):</strong> This scheme is marked as needing
                  verification and is not confirmed as current. Please check the official government links
                  below for current eligibility ceilings, subsidy percentages, and open application dates.
                </div>
              )}

              <p className="text-slate-700 leading-relaxed">{selectedScheme.description}</p>

              {/* Structured Financial Parameters */}
              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 py-4 border-y border-slate-200">
                <div>
                  <dt className="text-xs text-slate-500">Minimum – Maximum Loan</dt>
                  <dd className="mt-1 font-semibold text-slate-900 font-mono-num">
                    {formatLoanRange(selectedScheme.min_loan, selectedScheme.max_loan)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Maximum Family Income</dt>
                  <dd className="mt-1 font-semibold text-slate-900 font-mono-num">
                    {selectedScheme.max_family_income !== null
                      ? formatINR(selectedScheme.max_family_income)
                      : 'No recorded ceiling'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Age Requirements</dt>
                  <dd className="mt-1 font-semibold text-slate-900 font-mono-num">
                    {selectedScheme.min_age !== null ? `${selectedScheme.min_age} yrs` : 'Not specified'}
                    {selectedScheme.max_age !== null ? ` – ${selectedScheme.max_age} yrs` : '+'}
                  </dd>
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <dt className="text-xs text-slate-500">Interest Rate Terms</dt>
                  <dd className="mt-1 text-slate-900">{selectedScheme.interest ?? 'Not recorded'}</dd>
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <dt className="text-xs text-slate-500">Repayment Period</dt>
                  <dd className="mt-1 text-slate-900">{selectedScheme.repayment ?? 'Not recorded'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Eligible Communities</dt>
                  <dd className="mt-1 text-slate-900">{selectedScheme.eligible_categories.join(', ')}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Scheme Category</dt>
                  <dd className="mt-1 text-slate-900">{selectedScheme.scheme_types.join(', ')}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Private Lenders</dt>
                  <dd className="mt-1 text-slate-900">
                    {selectedScheme.available_through_private_lenders === null
                      ? 'Not recorded'
                      : selectedScheme.available_through_private_lenders
                      ? 'Yes (via eligible banks/NBFCs)'
                      : 'Routed via Govt. Agencies / PSBs / RRBs'}
                  </dd>
                </div>
              </dl>

              <div>
                <h3 className="text-sm font-bold text-[#0B192C] mb-2">Key Benefits</h3>
                <ul className="list-disc pl-5 space-y-1.5 text-slate-700">
                  {selectedScheme.benefits.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="text-sm font-bold text-[#0B192C] mb-2">Eligibility Requirements</h3>
                <ul className="list-disc pl-5 space-y-1.5 text-slate-700">
                  {selectedScheme.eligibility_requirements.map((req, i) => (
                    <li key={i}>{req}</li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="text-sm font-bold text-[#0B192C] mb-2 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-[#0D9488]" />
                  Required Documents
                </h3>
                <ul className="list-disc pl-5 space-y-1.5 text-slate-700">
                  {selectedScheme.documents.map((doc, i) => (
                    <li key={i}>{doc}</li>
                  ))}
                </ul>
              </div>

              {selectedScheme.notes && (
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
                  <strong>Additional Notes:</strong> {selectedScheme.notes}
                </div>
              )}

              <div>
                <h3 className="text-sm font-bold text-[#0B192C] mb-2">Official Source Links</h3>
                <div className="flex flex-wrap gap-3">
                  {selectedScheme.sources
                    .filter((src) => isSafeHttpUrl(src.url))
                    .map((src, idx) => (
                      <a
                        key={idx}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1B4FD8] bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                      >
                        {src.label}
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ))}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  const s = selectedScheme;
                  setSelectedScheme(null);
                  onLaunchEmi(s);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0D9488] hover:bg-[#0B7C72] rounded-lg cursor-pointer"
              >
                <Calculator className="w-4 h-4" />
                Estimate EMI for this Scheme
              </button>
              <button
                type="button"
                onClick={() => setSelectedScheme(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
