import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Building2,
  CheckCircle2,
  ExternalLink,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatDateShort, formatINR } from '../lib/format';
import type {
  AdminAnalyticsResponse,
  AdminStatusResponse,
  AuthUser,
  ChannelPartner,
  Scheme,
  UserProfile,
} from '../types';

interface AdminPortalProps {
  user: AuthUser | null;
  onAdminAuthenticated: (payload: {
    token: string;
    user: AuthUser;
    profile: UserProfile | null;
    profile_complete: boolean;
  }) => void;
  onDataChanged: () => void;
  onOpenScheme: (schemeCode: string) => void;
}

type AdminTab = 'overview' | 'schemes' | 'partners';

const SCHEME_TYPE_OPTIONS = [
  'Business Loan',
  'Microfinance',
  'Self-Employment',
  'Education Loan',
  'Artisan Support',
  'Working Capital',
  'Credit Guarantee',
  'Subsidy Loan',
];

const CATEGORY_OPTIONS = [
  'General',
  'OBC',
  'SC',
  'ST',
  'EWS',
  'Women',
  'Minority',
  'Persons with Disabilities',
  'Artisan',
  'Street Vendors',
];

const PARTNER_TYPE_OPTIONS = [
  'Lead Bank Office',
  'District Industries Centre (DIC)',
  'Public Sector Bank',
  'Regional Rural Bank',
  'State Corporation Office',
  'Microfinance / SHG Facilitation Desk',
  'Urban Local Body (ULB) Desk',
  'Co-operative Bank',
];

const BAGALKOTE_TALUK_COORDS: Record<string, { lat: number; lng: number }> = {
  Bagalkote: { lat: 16.185, lng: 75.696 },
  Jamkhandi: { lat: 16.506, lng: 75.291 },
  Mudhol: { lat: 16.329, lng: 75.284 },
  Badami: { lat: 15.92, lng: 75.68 },
  Hungund: { lat: 16.063, lng: 76.06 },
  Ilkal: { lat: 15.966, lng: 76.122 },
  Bilagi: { lat: 16.345, lng: 75.616 },
  'Rabkavi Banhatti': { lat: 16.473, lng: 75.111 },
  Guledgudda: { lat: 16.053, lng: 75.792 },
};

export const AdminPortal: React.FC<AdminPortalProps> = ({
  user,
  onAdminAuthenticated,
  onDataChanged,
  onOpenScheme,
}) => {
  const isAdmin = user?.role === 'admin';

  // Auth / first-run claim state
  const [adminStatus, setAdminStatus] = useState<AdminStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [setupName, setSetupName] = useState('SETU District Administrator');
  const [authEmail, setAuthEmail] = useState('admin@setu.local');
  const [authPassword, setAuthPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');

  // Admin workspace state
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [analytics, setAnalytics] = useState<AdminAnalyticsResponse | null>(null);
  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [partners, setPartners] = useState<ChannelPartner[]>([]);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Schemes management state
  const [schemeQuery, setSchemeQuery] = useState('');
  const [schemeVerFilter, setSchemeVerFilter] = useState<'All' | 'Official' | 'Secondary' | 'Needs Check'>('All');
  const [showAddSchemeForm, setShowAddSchemeForm] = useState(false);
  const [confirmDeleteScheme, setConfirmDeleteScheme] = useState<string | null>(null);
  const [schemeSaving, setSchemeSaving] = useState(false);
  const [schemeFormError, setSchemeFormError] = useState<string | null>(null);

  // Add Scheme form fields
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newAgency, setNewAgency] = useState('');
  const [newLevel, setNewLevel] = useState<'Central' | 'State'>('State');
  const [newState, setNewState] = useState('Karnataka');
  const [newVerification, setNewVerification] = useState<'Official' | 'Secondary' | 'Needs Check'>('Official');
  const [newDescription, setNewDescription] = useState('');
  const [newSchemeTypes, setNewSchemeTypes] = useState<string[]>(['Business Loan']);
  const [newCategories, setNewCategories] = useState<string[]>(['General', 'OBC', 'SC', 'ST']);
  const [newGender, setNewGender] = useState('');
  const [newMinAge, setNewMinAge] = useState('18');
  const [newMaxAge, setNewMaxAge] = useState('55');
  const [newMaxIncome, setNewMaxIncome] = useState('');
  const [newMinLoan, setNewMinLoan] = useState('');
  const [newMaxLoan, setNewMaxLoan] = useState('');
  const [newInterest, setNewInterest] = useState('');
  const [newRepayment, setNewRepayment] = useState('');
  const [newBenefitsText, setNewBenefitsText] = useState('');
  const [newEligibilityText, setNewEligibilityText] = useState('');
  const [newDocumentsText, setNewDocumentsText] = useState(
    'Aadhaar Card\nIncome Certificate\nBank Account Passbook\nProject Proposal / Quotation'
  );
  const [newSourceLabel, setNewSourceLabel] = useState('');
  const [newSourceUrl, setNewSourceUrl] = useState('');
  const [newNotes, setNewNotes] = useState('');

  // Partners management state
  const [showAddPartnerForm, setShowAddPartnerForm] = useState(false);
  const [confirmDeletePartner, setConfirmDeletePartner] = useState<number | null>(null);
  const [partnerSaving, setPartnerSaving] = useState(false);
  const [partnerFormError, setPartnerFormError] = useState<string | null>(null);

  // Add Partner form fields
  const [pName, setPName] = useState('');
  const [pType, setPType] = useState('Lead Bank Office');
  const [pDistrict, setPDistrict] = useState('Bagalkote');
  const [pTaluk, setPTaluk] = useState('Bagalkote');
  const [pAddress, setPAddress] = useState('');
  const [pPhone, setPPhone] = useState('');
  const [pEmail, setPEmail] = useState('');
  const [pLat, setPLat] = useState('16.185');
  const [pLng, setPLng] = useState('75.696');
  const [pSchemes, setPSchemes] = useState('PMMY (MUDRA), PMEGP, Stand-Up India, Karnataka Udyogini');
  const [pVerified, setPVerified] = useState(true);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const loadAdminStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const st = await apiRequest<AdminStatusResponse>('/api/admin/status');
      setAdminStatus(st);
      setAuthEmail(st.admin_email || 'admin@setu.local');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to check administrator status.');
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdminStatus();
  }, [loadAdminStatus]);

  const loadAdminWorkspace = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingWorkspace(true);
    setWorkspaceError(null);
    try {
      const [analyticsRes, schemesRes, partnersRes] = await Promise.all([
        apiRequest<AdminAnalyticsResponse>('/api/admin/analytics'),
        apiRequest<{ schemes: Scheme[]; total: number }>('/api/admin/schemes'),
        apiRequest<{ partners: ChannelPartner[]; total: number }>('/api/admin/partners'),
      ]);
      setAnalytics(analyticsRes);
      setSchemes(schemesRes.schemes);
      setPartners(partnersRes.partners);
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Failed to load admin console data.');
    } finally {
      setLoadingWorkspace(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      loadAdminWorkspace();
    }
  }, [isAdmin, loadAdminWorkspace]);

  async function handleAdminSetup(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await apiRequest<{
        token: string;
        user: AuthUser;
        profile: UserProfile | null;
        profile_complete: boolean;
      }>('/api/admin/setup', {
        method: 'POST',
        body: {
          full_name: setupName,
          email: authEmail,
          password: authPassword,
          confirm_password: setupConfirmPassword,
        },
      });
      setAuthPassword('');
      setSetupConfirmPassword('');
      onAdminAuthenticated(res);
      await loadAdminStatus();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to initialize administrator account.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleAdminLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await apiRequest<{
        token: string;
        user: AuthUser;
        profile: UserProfile | null;
        profile_complete: boolean;
      }>('/api/admin/login', {
        method: 'POST',
        body: {
          email: authEmail,
          password: authPassword,
        },
      });
      setAuthPassword('');
      onAdminAuthenticated(res);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid administrator credentials.');
    } finally {
      setAuthBusy(false);
    }
  }

  function toggleSelection(list: string[], value: string, setter: React.Dispatch<React.SetStateAction<string[]>>) {
    setter(list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
  }

  async function handleCreateScheme(e: React.FormEvent) {
    e.preventDefault();
    setSchemeFormError(null);
    setSchemeSaving(true);
    try {
      const splitLines = (txt: string) =>
        txt
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean);

      await apiRequest<{ scheme: Scheme }>('/api/admin/schemes', {
        method: 'POST',
        body: {
          scheme_code: newCode.trim().toUpperCase(),
          scheme_name: newName.trim(),
          agency: newAgency.trim(),
          level: newLevel,
          state: newLevel === 'State' ? newState.trim() || 'Karnataka' : null,
          description: newDescription.trim(),
          scheme_types: newSchemeTypes,
          eligible_categories: newCategories,
          gender: newGender.trim() ? newGender.trim() : null,
          min_age: newMinAge.trim() ? Number(newMinAge) : null,
          max_age: newMaxAge.trim() ? Number(newMaxAge) : null,
          max_family_income: newMaxIncome.trim() ? Number(newMaxIncome) : null,
          min_loan: newMinLoan.trim() ? Number(newMinLoan) : null,
          max_loan: newMaxLoan.trim() ? Number(newMaxLoan) : null,
          interest: newInterest.trim() || null,
          repayment: newRepayment.trim() || null,
          benefits: splitLines(newBenefitsText),
          eligibility_requirements: splitLines(newEligibilityText),
          documents: splitLines(newDocumentsText),
          sources: [
            {
              label: newSourceLabel.trim() || 'Official Government Portal',
              url: newSourceUrl.trim(),
            },
          ],
          available_through_private_lenders: null,
          verification: newVerification,
          notes: newNotes.trim() || null,
        },
      });

      setNewCode('');
      setNewName('');
      setNewAgency('');
      setNewDescription('');
      setNewMaxIncome('');
      setNewMinLoan('');
      setNewMaxLoan('');
      setNewInterest('');
      setNewRepayment('');
      setNewBenefitsText('');
      setNewEligibilityText('');
      setNewSourceLabel('');
      setNewSourceUrl('');
      setNewNotes('');
      setShowAddSchemeForm(false);

      await loadAdminWorkspace();
      onDataChanged();
      showToast('New government scheme added and published live to Citizen Dashboard, Directory, Eligibility Checker, and AI Assistant.');
    } catch (err) {
      setSchemeFormError(err instanceof Error ? err.message : 'Unable to save scheme.');
    } finally {
      setSchemeSaving(false);
    }
  }

  async function handleChangeVerification(
    schemeCode: string,
    verification: 'Official' | 'Secondary' | 'Needs Check'
  ) {
    try {
      await apiRequest(`/api/admin/schemes/${encodeURIComponent(schemeCode)}/verification`, {
        method: 'PATCH',
        body: { verification },
      });
      await loadAdminWorkspace();
      onDataChanged();
      showToast(`Updated ${schemeCode} verification status to ${verification}.`);
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Unable to update verification.');
    }
  }

  async function handleDeleteScheme(schemeCode: string) {
    try {
      await apiRequest(`/api/admin/schemes/${encodeURIComponent(schemeCode)}`, {
        method: 'DELETE',
      });
      setConfirmDeleteScheme(null);
      await loadAdminWorkspace();
      onDataChanged();
      showToast(`Removed scheme ${schemeCode} from directory.`);
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Unable to remove scheme.');
    }
  }

  function applyTalukPreset(taluk: string) {
    setPTaluk(taluk);
    const coords = BAGALKOTE_TALUK_COORDS[taluk];
    if (coords) {
      setPLat(String(coords.lat));
      setPLng(String(coords.lng));
    }
  }

  async function handleCreatePartner(e: React.FormEvent) {
    e.preventDefault();
    setPartnerFormError(null);
    setPartnerSaving(true);
    try {
      await apiRequest<{ partner: ChannelPartner }>('/api/admin/partners', {
        method: 'POST',
        body: {
          partner_name: pName.trim(),
          partner_type: pType,
          district: pDistrict.trim(),
          taluk: pTaluk.trim(),
          address: pAddress.trim(),
          contact_phone: pPhone.trim(),
          contact_email: pEmail.trim() || null,
          latitude: Number(pLat),
          longitude: Number(pLng),
          supported_schemes: pSchemes.trim() || null,
          verified: pVerified,
        },
      });

      setPName('');
      setPAddress('');
      setPPhone('');
      setPEmail('');
      setShowAddPartnerForm(false);

      await loadAdminWorkspace();
      onDataChanged();
      showToast('Channel partner saved and published immediately to the Bagalkote Map Locator and User Dashboard.');
    } catch (err) {
      setPartnerFormError(err instanceof Error ? err.message : 'Unable to add channel partner.');
    } finally {
      setPartnerSaving(false);
    }
  }

  async function handleTogglePartnerVerified(partner: ChannelPartner) {
    try {
      await apiRequest(`/api/admin/partners/${partner.id}/verify`, {
        method: 'PATCH',
        body: { verified: partner.is_demo_data },
      });
      await loadAdminWorkspace();
      onDataChanged();
      showToast(
        `${partner.partner_name} marked as ${partner.is_demo_data ? 'Verified Partner' : 'Demonstration Entry'}.`
      );
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Unable to update partner status.');
    }
  }

  async function handleDeletePartner(partnerId: number) {
    try {
      await apiRequest(`/api/admin/partners/${partnerId}`, {
        method: 'DELETE',
      });
      setConfirmDeletePartner(null);
      await loadAdminWorkspace();
      onDataChanged();
      showToast('Channel partner removed from directory.');
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Unable to delete channel partner.');
    }
  }

  // ========================
  // GATE: ADMIN SETUP / SIGN-IN
  // ========================
  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto py-4 space-y-5">
        <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-[#0B192C] text-white flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-[#14B8A6]" />
            </div>
            <div>
              <p className="text-xs font-medium text-[#0D9488]">SETU Governance &amp; Verification Console</p>
              <h1 className="text-xl font-bold text-[#0B192C] mt-0.5">
                {adminStatus?.source === 'unclaimed'
                  ? 'Initialize Administrator Account'
                  : 'Administrator Sign In'}
              </h1>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                {adminStatus?.source === 'unclaimed'
                  ? 'Set your private administrator password once to claim the SETU Admin Portal. After setup, this form locks automatically and only authenticated administrators can publish verified schemes, channel partners, or view citizen analytics.'
                  : 'Sign in with your administrator credentials to verify schemes, add new government programmes, onboard verified Bagalkote channel partners, and monitor citizen usage.'}
              </p>
            </div>
          </div>

          {user && user.role !== 'admin' && (
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
              Currently signed in as citizen <strong>{user.full_name}</strong> ({user.email}). Signing in below switches your active session to the Administrator Console.
            </div>
          )}

          {authError && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {statusLoading ? (
            <div className="space-y-3">
              <div className="h-10 bg-slate-100 rounded-lg animate-pulse" />
              <div className="h-10 bg-slate-100 rounded-lg animate-pulse" />
            </div>
          ) : adminStatus?.source === 'unclaimed' ? (
            <form onSubmit={handleAdminSetup} className="space-y-4">
              <div>
                <label htmlFor="admin-setup-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Administrator Full Name
                </label>
                <input
                  id="admin-setup-name"
                  type="text"
                  required
                  value={setupName}
                  onChange={(e) => setSetupName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="admin-setup-email" className="block text-xs font-medium text-slate-700 mb-1">
                  Administrator Email
                </label>
                <input
                  id="admin-setup-email"
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="admin-setup-password" className="block text-xs font-medium text-slate-700 mb-1">
                  Create Administrator Password (min. 8 chars, letters &amp; numbers)
                </label>
                <input
                  id="admin-setup-password"
                  type="password"
                  required
                  minLength={8}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Enter a strong admin password"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="admin-setup-confirm" className="block text-xs font-medium text-slate-700 mb-1">
                  Confirm Administrator Password
                </label>
                <input
                  id="admin-setup-confirm"
                  type="password"
                  required
                  minLength={8}
                  value={setupConfirmPassword}
                  onChange={(e) => setSetupConfirmPassword(e.target.value)}
                  placeholder="Re-enter admin password"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#1B4FD8] hover:bg-[#163FB0] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {authBusy ? 'Initializing Admin Portal...' : 'Claim Admin Access & Sign In'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleAdminLogin} className="space-y-4">
              <div>
                <label htmlFor="admin-login-email" className="block text-xs font-medium text-slate-700 mb-1">
                  Administrator Email
                </label>
                <input
                  id="admin-login-email"
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="admin-login-password" className="block text-xs font-medium text-slate-700 mb-1">
                  Administrator Password
                </label>
                <input
                  id="admin-login-password"
                  type="password"
                  required
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Enter administrator password"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0B192C] hover:bg-[#152E4D] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {authBusy ? 'Verifying Credentials...' : 'Sign In to Admin Portal'}
              </button>
            </form>
          )}
        </section>
      </div>
    );
  }

  // ========================
  // AUTHENTICATED ADMIN CONSOLE
  // ========================
  const filteredSchemes = schemes.filter((s) => {
    const q = schemeQuery.trim().toLowerCase();
    const matchesQ =
      !q ||
      s.scheme_name.toLowerCase().includes(q) ||
      s.scheme_code.toLowerCase().includes(q) ||
      s.agency.toLowerCase().includes(q);
    const matchesVer = schemeVerFilter === 'All' || s.verification === schemeVerFilter;
    return matchesQ && matchesVer;
  });

  const m = analytics?.metrics;

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#0D9488]">
            SETU Administration · Signed in as {user.email}
          </p>
          <h1 className="text-2xl font-bold text-[#0B192C] mt-1">
            Scheme Verification, Channel Partner &amp; Usage Console
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            All verified schemes and channel partners added here are saved to the live database and reflected immediately on the Citizen Dashboard, Scheme Directory, Eligibility Checker, AI Assistant, and Map Locator.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('schemes');
              setShowAddSchemeForm(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1B4FD8] hover:bg-[#163FB0] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Scheme
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('partners');
              setShowAddPartnerForm(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0D9488] hover:bg-[#0B7C72] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Channel Partner
          </button>
          <button
            type="button"
            onClick={loadAdminWorkspace}
            disabled={loadingWorkspace}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingWorkspace ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </section>

      {toastMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {workspaceError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{workspaceError}</span>
        </div>
      )}

      {/* Segmented Navigation Bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'overview'
              ? 'bg-[#0B192C] text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Users className="w-4 h-4" />
          Usage Analytics &amp; Citizens ({m?.total_citizens ?? 0})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('schemes')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'schemes'
              ? 'bg-[#0B192C] text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          Government Schemes ({schemes.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('partners')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'partners'
              ? 'bg-[#0B192C] text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <MapPin className="w-4 h-4" />
          Channel Partners ({partners.length})
        </button>
      </div>

      {/* TAB 1: ANALYTICS & CITIZENS */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* KPI Row */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Registered Citizens</p>
              <p className="mt-2 text-3xl font-bold text-[#0B192C] font-mono-num">
                {m?.total_citizens ?? 0}
              </p>
              <p className="mt-1.5 text-xs text-slate-500">
                <span className="font-mono-num font-medium text-emerald-700">
                  {m?.completed_profiles ?? 0}
                </span>{' '}
                completed profiles
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Government Schemes Online</p>
              <p className="mt-2 text-3xl font-bold text-[#1B4FD8] font-mono-num">
                {m?.total_schemes ?? schemes.length}
              </p>
              <p className="mt-1.5 text-xs text-slate-500">
                <span className="font-mono-num font-medium text-emerald-700">
                  {m?.official_schemes ?? 0}
                </span>{' '}
                Official ·{' '}
                <span className="font-mono-num font-medium text-amber-700">
                  {m?.needs_check_schemes ?? 0}
                </span>{' '}
                Needs Check
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Channel Partners Listed</p>
              <p className="mt-2 text-3xl font-bold text-[#0D9488] font-mono-num">
                {m?.total_partners ?? partners.length}
              </p>
              <p className="mt-1.5 text-xs text-slate-500">
                <span className="font-mono-num font-medium text-emerald-700">
                  {m?.verified_partners ?? 0}
                </span>{' '}
                Verified ·{' '}
                <span className="font-mono-num font-medium text-slate-600">
                  {m?.demo_partners ?? 0}
                </span>{' '}
                Demo
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Citizen Guidance Runs</p>
              <p className="mt-2 text-3xl font-bold text-[#0B192C] font-mono-num">
                {(m?.total_recommendations ?? 0) +
                  (m?.total_eligibility_checks ?? 0) +
                  (m?.total_rag_questions ?? 0)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500">
                <span className="font-mono-num">{m?.total_eligibility_checks ?? 0}</span> eligibility ·{' '}
                <span className="font-mono-num">{m?.total_recommendations ?? 0}</span> AI recs ·{' '}
                <span className="font-mono-num">{m?.total_rag_questions ?? 0}</span> Q&amp;A
              </p>
            </div>
          </section>

          {/* Users Table + Recent Activity */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-[#0B192C]">Registered Citizens</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Live citizen accounts using SETU scheme discovery and eligibility tools
                  </p>
                </div>
                <span className="text-xs font-mono-num text-slate-500">
                  {analytics?.users.length ?? 0} shown
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Citizen</th>
                      <th className="py-3 px-4">District / Category</th>
                      <th className="py-3 px-4">Profile</th>
                      <th className="py-3 px-4 text-right">Usage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {!analytics || analytics.users.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-slate-500">
                          No registered citizen accounts yet.
                        </td>
                      </tr>
                    ) : (
                      analytics.users.map((u) => (
                        <tr key={u.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#0B192C]">{u.full_name}</p>
                            <p className="text-slate-500">{u.email}</p>
                          </td>
                          <td className="py-3 px-4 text-slate-700">
                            <p>{u.district || 'Not specified'}</p>
                            <p className="text-slate-500">
                              {u.category || 'Category pending'}
                              {u.annual_family_income !== null && (
                                <> · {formatINR(u.annual_family_income)}</>
                              )}
                            </p>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={
                                u.profile_complete
                                  ? 'font-semibold text-emerald-700'
                                  : 'font-medium text-amber-700'
                              }
                            >
                              {u.profile_complete ? 'Complete' : 'Pending'}
                            </span>
                            <p className="text-slate-400 font-mono-num mt-0.5">
                              {formatDateShort(u.created_at)}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num text-slate-700">
                            <p>{u.recommendations_count} recs</p>
                            <p className="text-slate-500">{u.activity_count} events</p>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5">
              <div className="pb-3 border-b border-slate-200">
                <h2 className="text-base font-bold text-[#0B192C]">Recent Platform Activity</h2>
                <p className="text-xs text-slate-500 mt-0.5">Latest citizen &amp; admin audit events</p>
              </div>
              <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
                {!analytics || analytics.recent_activity.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">No recorded events yet.</p>
                ) : (
                  analytics.recent_activity.map((ev) => (
                    <div key={ev.id} className="py-3">
                      <p className="text-xs font-medium text-slate-800 leading-snug">{ev.summary}</p>
                      <p className="text-[11px] text-slate-500 mt-1">
                        <span>{ev.full_name}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className="font-mono-num">{formatDateShort(ev.created_at)}</span>
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: GOVERNMENT SCHEMES MANAGEMENT */}
      {activeTab === 'schemes' && (
        <div className="space-y-6">
          {showAddSchemeForm && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200">
                <div>
                  <h2 className="text-base font-bold text-[#0B192C]">
                    Add New Verified Government Financial Scheme
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Include verified terms and at least one official government source link. Published immediately to all user tools.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddSchemeForm(false)}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              {schemeFormError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {schemeFormError}
                </div>
              )}

              <form onSubmit={handleCreateScheme} className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Scheme Code * (e.g., KA-KAYAKA)
                    </label>
                    <input
                      type="text"
                      required
                      value={newCode}
                      onChange={(e) => setNewCode(e.target.value)}
                      placeholder="KA-KAYAKA-2026"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Official Scheme Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Karnataka Kayaka Self-Help Group Loan Scheme"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Government Agency / Department *
                    </label>
                    <input
                      type="text"
                      required
                      value={newAgency}
                      onChange={(e) => setNewAgency(e.target.value)}
                      placeholder="Department of Co-operation, Govt. of Karnataka"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Programme Level *
                    </label>
                    <select
                      value={newLevel}
                      onChange={(e) => setNewLevel(e.target.value as 'Central' | 'State')}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="Central">Central Government</option>
                      <option value="State">State Government</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Verification Status *
                    </label>
                    <select
                      value={newVerification}
                      onChange={(e) =>
                        setNewVerification(e.target.value as 'Official' | 'Secondary' | 'Needs Check')
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="Official">Official (Verified from Govt. Source)</option>
                      <option value="Secondary">Secondary (Verified via Partner Agency)</option>
                      <option value="Needs Check">Needs Check (Pending Final Audit)</option>
                    </select>
                  </div>

                  {newLevel === 'State' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">State</label>
                      <input
                        type="text"
                        value={newState}
                        onChange={(e) => setNewState(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Gender Requirement (optional)
                    </label>
                    <select
                      value={newGender}
                      onChange={(e) => setNewGender(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">Open to All Genders</option>
                      <option value="Female">Women Only (Female)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Scheme Description *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="Concise, factual overview of the government financial scheme, target beneficiaries, and lending mechanism."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                {/* Categories & Scheme Types */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                    <p className="text-xs font-semibold text-[#0B192C]">Eligible Communities / Categories *</p>
                    <div className="flex flex-wrap gap-2">
                      {CATEGORY_OPTIONS.map((cat) => {
                        const checked = newCategories.includes(cat);
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => toggleSelection(newCategories, cat, setNewCategories)}
                            className={`px-2.5 py-1 text-xs rounded border cursor-pointer transition-colors ${
                              checked
                                ? 'bg-[#1B4FD8] text-white border-[#1B4FD8]'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            {cat}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                    <p className="text-xs font-semibold text-[#0B192C]">Scheme Types *</p>
                    <div className="flex flex-wrap gap-2">
                      {SCHEME_TYPE_OPTIONS.map((stype) => {
                        const checked = newSchemeTypes.includes(stype);
                        return (
                          <button
                            key={stype}
                            type="button"
                            onClick={() => toggleSelection(newSchemeTypes, stype, setNewSchemeTypes)}
                            className={`px-2.5 py-1 text-xs rounded border cursor-pointer transition-colors ${
                              checked
                                ? 'bg-[#0D9488] text-white border-[#0D9488]'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            {stype}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Numeric Loan & Eligibility Rules */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Min Age</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={newMinAge}
                      onChange={(e) => setNewMinAge(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Max Age</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={newMaxAge}
                      onChange={(e) => setNewMaxAge(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Max Family Income (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={newMaxIncome}
                      onChange={(e) => setNewMaxIncome(e.target.value)}
                      placeholder="No cap if blank"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Min Loan (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={newMinLoan}
                      onChange={(e) => setNewMinLoan(e.target.value)}
                      placeholder="e.g. 50000"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Max Loan (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={newMaxLoan}
                      onChange={(e) => setNewMaxLoan(e.target.value)}
                      placeholder="e.g. 1000000"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Interest Rate / Subsidy Terms
                    </label>
                    <input
                      type="text"
                      value={newInterest}
                      onChange={(e) => setNewInterest(e.target.value)}
                      placeholder="e.g. 0% up to ₹5 lakh; 4% p.a. above ₹5 lakh"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Repayment Tenure
                    </label>
                    <input
                      type="text"
                      value={newRepayment}
                      onChange={(e) => setNewRepayment(e.target.value)}
                      placeholder="e.g. Up to 5 years including moratorium"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Key Benefits * (one per line)
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={newBenefitsText}
                      onChange={(e) => setNewBenefitsText(e.target.value)}
                      placeholder="Zero-interest credit up to ₹5 lakh&#10;Collateral-free lending through cooperative banks"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Eligibility Requirements * (one per line)
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={newEligibilityText}
                      onChange={(e) => setNewEligibilityText(e.target.value)}
                      placeholder="Permanent resident of Karnataka&#10;Registered Self-Help Group active for 6+ months"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Required Documents * (one per line)
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={newDocumentsText}
                      onChange={(e) => setNewDocumentsText(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Official Source Label *
                    </label>
                    <input
                      type="text"
                      required
                      value={newSourceLabel}
                      onChange={(e) => setNewSourceLabel(e.target.value)}
                      placeholder="Karnataka Seva Sindhu Portal"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Official Source URL * (https://...)
                    </label>
                    <input
                      type="url"
                      required
                      value={newSourceUrl}
                      onChange={(e) => setNewSourceUrl(e.target.value)}
                      placeholder="https://sevasindhu.karnataka.gov.in"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Verification Notes (optional)
                    </label>
                    <input
                      type="text"
                      value={newNotes}
                      onChange={(e) => setNewNotes(e.target.value)}
                      placeholder="Verified against latest circular"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddSchemeForm(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={schemeSaving}
                    className="px-5 py-2 text-xs font-semibold text-white bg-[#1B4FD8] hover:bg-[#163FB0] disabled:opacity-60 rounded-lg cursor-pointer"
                  >
                    {schemeSaving ? 'Publishing Scheme...' : 'Verify & Publish Scheme Live'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* Existing Schemes Online Table */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#0B192C]">
                  Existing Government Schemes Online ({filteredSchemes.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Review published schemes, update verification labels, inspect official links, or publish new verified entries.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={schemeQuery}
                    onChange={(e) => setSchemeQuery(e.target.value)}
                    placeholder="Filter schemes..."
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <select
                  value={schemeVerFilter}
                  onChange={(e) =>
                    setSchemeVerFilter(e.target.value as 'All' | 'Official' | 'Secondary' | 'Needs Check')
                  }
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="All">All Verification</option>
                  <option value="Official">Official</option>
                  <option value="Secondary">Secondary</option>
                  <option value="Needs Check">Needs Check</option>
                </select>
                {!showAddSchemeForm && (
                  <button
                    type="button"
                    onClick={() => setShowAddSchemeForm(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1B4FD8] hover:bg-[#163FB0] rounded-lg whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Scheme
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Scheme &amp; Agency</th>
                    <th className="py-3 px-4">Loan Ceiling</th>
                    <th className="py-3 px-4">Official Source</th>
                    <th className="py-3 px-4">Verification Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredSchemes.map((s) => (
                    <tr key={s.scheme_code} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4 max-w-md">
                        <button
                          type="button"
                          onClick={() => onOpenScheme(s.scheme_code)}
                          className="font-semibold text-[#0B192C] hover:text-[#1B4FD8] text-left cursor-pointer"
                        >
                          {s.scheme_name}
                        </button>
                        <p className="text-slate-500 mt-0.5">
                          <span className="font-mono-num">{s.scheme_code}</span> · {s.agency} ·{' '}
                          {s.level === 'State' ? s.state || 'State' : 'Central'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 font-mono-num text-slate-700 whitespace-nowrap">
                        {s.max_loan ? `Up to ${formatINR(s.max_loan)}` : 'Varies'}
                      </td>
                      <td className="py-3.5 px-4">
                        {s.sources[0] ? (
                          <a
                            href={s.sources[0].url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#1B4FD8] hover:underline"
                          >
                            <span className="truncate max-w-[160px]">{s.sources[0].label}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="text-slate-400">No link</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          aria-label={`Verification status for ${s.scheme_name}`}
                          value={s.verification}
                          onChange={(e) =>
                            handleChangeVerification(
                              s.scheme_code,
                              e.target.value as 'Official' | 'Secondary' | 'Needs Check'
                            )
                          }
                          className={`px-2.5 py-1 text-xs font-semibold border rounded-md bg-white cursor-pointer ${
                            s.verification === 'Official'
                              ? 'border-emerald-300 text-emerald-800'
                              : s.verification === 'Secondary'
                              ? 'border-amber-300 text-amber-800'
                              : 'border-red-300 text-red-800'
                          }`}
                        >
                          <option value="Official">Official</option>
                          <option value="Secondary">Secondary</option>
                          <option value="Needs Check">Needs Check</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {confirmDeleteScheme === s.scheme_code ? (
                          <span className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleDeleteScheme(s.scheme_code)}
                              className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteScheme(null)}
                              className="text-xs text-slate-500 hover:underline cursor-pointer"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteScheme(s.scheme_code)}
                            title="Delete scheme"
                            className="inline-flex items-center gap-1 text-slate-500 hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: CHANNEL PARTNERS MANAGEMENT */}
      {activeTab === 'partners' && (
        <div className="space-y-6">
          {showAddPartnerForm && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200">
                <div>
                  <h2 className="text-base font-bold text-[#0B192C]">
                    Add Verified Channel Partner / Facilitation Desk
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Add real bank branches, DIC offices, or state corporation desks. They appear immediately on the Bagalkote OpenStreetMap Locator and Citizen Dashboard.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddPartnerForm(false)}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              {partnerFormError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {partnerFormError}
                </div>
              )}

              <form onSubmit={handleCreatePartner} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Channel Partner / Branch Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={pName}
                      onChange={(e) => setPName(e.target.value)}
                      placeholder="Canara Bank Lead District Manager (LDM) Office — Bagalkote"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Partner Type *
                    </label>
                    <select
                      value={pType}
                      onChange={(e) => setPType(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {PARTNER_TYPE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">District *</label>
                    <input
                      type="text"
                      required
                      value={pDistrict}
                      onChange={(e) => setPDistrict(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Taluk / Town *
                    </label>
                    <input
                      type="text"
                      required
                      value={pTaluk}
                      onChange={(e) => setPTaluk(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Contact Phone *
                    </label>
                    <input
                      type="text"
                      required
                      value={pPhone}
                      onChange={(e) => setPPhone(e.target.value)}
                      placeholder="08354-235100"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                    />
                  </div>
                </div>

                {/* Bagalkote Taluk Coordinate Presets */}
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                  <p className="text-xs font-semibold text-[#0B192C]">
                    Quick Bagalkote Taluk Coordinates (auto-fills Taluk, Latitude &amp; Longitude):
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.keys(BAGALKOTE_TALUK_COORDS).map((taluk) => (
                      <button
                        key={taluk}
                        type="button"
                        onClick={() => applyTalukPreset(taluk)}
                        className={`px-2.5 py-1 text-xs rounded border cursor-pointer transition-colors ${
                          pTaluk === taluk
                            ? 'bg-[#0D9488] text-white border-[#0D9488]'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {taluk}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Full Office / Branch Address *
                    </label>
                    <input
                      type="text"
                      required
                      value={pAddress}
                      onChange={(e) => setPAddress(e.target.value)}
                      placeholder="Navanagar Sector 12, District Administrative Complex, Bagalkote 587103"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Latitude *
                    </label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={pLat}
                      onChange={(e) => setPLat(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Longitude *
                    </label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={pLng}
                      onChange={(e) => setPLng(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Official Contact Email (optional)
                    </label>
                    <input
                      type="email"
                      value={pEmail}
                      onChange={(e) => setPEmail(e.target.value)}
                      placeholder="ldm.bagalkote@bank.example.in"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Supported / Facilitated Schemes
                    </label>
                    <input
                      type="text"
                      value={pSchemes}
                      onChange={(e) => setPSchemes(e.target.value)}
                      placeholder="PMMY (MUDRA), PMEGP, Stand-Up India, PM Vishwakarma"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pVerified}
                    onChange={(e) => setPVerified(e.target.checked)}
                    className="rounded border-slate-300 text-[#0D9488]"
                  />
                  Mark as Administrator-Verified Channel Partner (displays green verified marker on citizen map)
                </label>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddPartnerForm(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={partnerSaving}
                    className="px-5 py-2 text-xs font-semibold text-white bg-[#0D9488] hover:bg-[#0B7C72] disabled:opacity-60 rounded-lg cursor-pointer"
                  >
                    {partnerSaving ? 'Saving Partner...' : 'Save & Publish Channel Partner'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* Existing Channel Partners Table */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#0B192C] flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#0D9488]" />
                  Channel Partners Directory ({partners.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Verify demonstration records once contact details are confirmed, or add new facilitation desks.
                </p>
              </div>
              {!showAddPartnerForm && (
                <button
                  type="button"
                  onClick={() => setShowAddPartnerForm(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0D9488] hover:bg-[#0B7C72] rounded-lg whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Channel Partner
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Partner &amp; Address</th>
                    <th className="py-3 px-4">Location &amp; Type</th>
                    <th className="py-3 px-4">Contact</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {partners.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4 max-w-md">
                        <p className="font-semibold text-[#0B192C]">{p.partner_name}</p>
                        <p className="text-slate-500 mt-0.5">{p.address}</p>
                        {p.supported_schemes && (
                          <p className="text-[11px] text-slate-500 mt-1">
                            Schemes: {p.supported_schemes}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                        <p className="font-medium text-[#0D9488]">{p.partner_type}</p>
                        <p className="text-slate-500">
                          {p.taluk}, {p.district}
                        </p>
                        <p className="text-[11px] font-mono-num text-slate-400">
                          {p.latitude.toFixed(3)}, {p.longitude.toFixed(3)}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 font-mono-num text-slate-700 whitespace-nowrap">
                        <p>{p.contact_phone}</p>
                        {p.contact_email && <p className="text-slate-500">{p.contact_email}</p>}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {p.is_demo_data ? (
                          <span className="font-semibold text-amber-700">Demonstration Entry</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Verified Partner
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-3">
                        <button
                          type="button"
                          onClick={() => handleTogglePartnerVerified(p)}
                          className="text-xs font-semibold text-[#1B4FD8] hover:underline cursor-pointer"
                        >
                          {p.is_demo_data ? 'Mark Verified' : 'Mark Demo'}
                        </button>
                        {confirmDeletePartner === p.id ? (
                          <span className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleDeletePartner(p.id)}
                              className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePartner(null)}
                              className="text-xs text-slate-500 hover:underline cursor-pointer"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePartner(p.id)}
                            className="text-xs text-slate-500 hover:text-red-700 cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
