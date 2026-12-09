export interface AuthUser {
  id: number;
  full_name: string;
  email: string;
  role?: 'citizen' | 'admin';
  created_at?: string;
}

export interface UserProfile {
  user_id: number;
  mobile_number: string | null;
  age: number | null;
  gender: string | null;
  district: string;
  occupation: string | null;
  annual_family_income: number | null;
  category: string | null;
  is_pwd: boolean;
  is_artisan: boolean;
  is_street_vendor: boolean;
  updated_at: string | null;
}

export interface SchemeSource {
  id?: number;
  label: string;
  url: string;
}

export interface Scheme {
  id: number;
  scheme_code: string;
  scheme_name: string;
  agency: string;
  level: 'Central' | 'State';
  state: string | null;
  description: string;
  scheme_types: string[];
  eligible_categories: string[];
  gender: string | null;
  min_age: number | null;
  max_age: number | null;
  max_family_income: number | null;
  min_loan: number | null;
  max_loan: number | null;
  interest: string | null;
  repayment: string | null;
  benefits: string[];
  eligibility_requirements: string[];
  documents: string[];
  sources: SchemeSource[];
  available_through_private_lenders: boolean | null;
  verification: 'Official' | 'Secondary' | 'Needs Check';
  notes: string | null;
  last_checked: string | null;
}

export type EligibilityStatus = 'eligible' | 'potentially_eligible' | 'not_eligible';

export interface SchemeEligibilityResult {
  scheme: Scheme;
  status: EligibilityStatus;
  matched_reasons: string[];
  missing_fields: string[];
  disqualifying_reasons: string[];
  advisory_notes: string[];
  relevance_score: number;
}

export interface EligibilityResponse {
  evaluated_input: {
    age: number | null;
    annual_family_income: number | null;
    category: string | null;
    gender: string | null;
    district: string | null;
    occupation: string | null;
    is_pwd: boolean;
    is_artisan: boolean;
    is_street_vendor: boolean;
  };
  profile_complete: boolean;
  summary: {
    total: number;
    eligible_count: number;
    potentially_eligible_count: number;
    not_eligible_count: number;
  };
  eligible: SchemeEligibilityResult[];
  potentially_eligible: SchemeEligibilityResult[];
  not_eligible: SchemeEligibilityResult[];
  disclaimer: string;
}

export interface RecommendationItem {
  scheme: Scheme;
  eligibility_status: EligibilityStatus;
  matched_reasons: string[];
  missing_fields: string[];
  advisory_notes: string[];
  loan_fit: 'within_range' | 'below_min' | 'above_max' | 'flexible';
  match_summary: string;
}

export interface RecommendationResponse {
  funding_purpose: string;
  desired_loan_amount: number | null;
  explanation: string;
  explanation_mode: 'gemini_ai' | 'rule_based';
  warning?: string;
  recommendations: RecommendationItem[];
}

export interface RecommendationHistoryItem {
  id: number;
  funding_purpose: string;
  desired_loan_amount: number | null;
  eligible_count: number;
  potentially_eligible_count: number;
  recommended_scheme_codes: string[];
  ai_explanation: string | null;
  created_at: string;
}

export interface AssistantResponse {
  answer: string;
  mode: 'gemini_rag' | 'rule_based_fallback';
  used_embeddings: boolean;
  retrieved_sources: Array<{
    scheme_code: string;
    scheme_name: string;
    agency: string;
    verification: Scheme['verification'];
    sources: SchemeSource[];
  }>;
  warning?: string;
}

export interface ChannelPartner {
  id: number;
  partner_name: string;
  partner_type: string;
  district: string;
  taluk: string;
  address: string;
  contact_phone: string;
  contact_email: string | null;
  latitude: number;
  longitude: number;
  supported_schemes: string | null;
  is_demo_data: boolean;
}

export interface DashboardData {
  user: AuthUser;
  profile_complete: boolean;
  profile: UserProfile | null;
  stats: {
    total_schemes: number;
    eligible_schemes: number;
    potentially_eligible_schemes: number;
    recommended_runs: number;
    channel_partners_count: number;
    verified_partners_count?: number;
  };
  top_eligible: Array<{
    scheme_code: string;
    scheme_name: string;
    agency: string;
    max_loan: number | null;
    interest: string | null;
    verification: Scheme['verification'];
    status: EligibilityStatus;
  }>;
  latest_schemes?: Array<{
    scheme_code: string;
    scheme_name: string;
    agency: string;
    max_loan: number | null;
    verification: Scheme['verification'];
    last_checked: string | null;
  }>;
  recent_recommendations: Array<{
    id: number;
    funding_purpose: string;
    desired_loan_amount: number | null;
    eligible_count: number;
    potentially_eligible_count: number;
    recommended_scheme_codes: string[];
    created_at: string;
  }>;
  recent_activity: Array<{
    id: number;
    action_type: string;
    summary: string;
    scheme_code: string | null;
    created_at: string;
  }>;
}

export interface AdminStatusResponse {
  configured: boolean;
  source: 'env' | 'claimed' | 'unclaimed';
  admin_email: string;
}

export interface AdminAnalyticsResponse {
  metrics: {
    total_citizens: number;
    total_admins: number;
    completed_profiles: number;
    total_schemes: number;
    official_schemes: number;
    secondary_schemes: number;
    needs_check_schemes: number;
    total_partners: number;
    verified_partners: number;
    demo_partners: number;
    total_recommendations: number;
    total_eligibility_checks: number;
    total_rag_questions: number;
    total_activity_events: number;
  };
  users: Array<{
    id: number;
    full_name: string;
    email: string;
    created_at: string;
    district: string | null;
    category: string | null;
    occupation: string | null;
    annual_family_income: number | null;
    profile_complete: boolean;
    recommendations_count: number;
    activity_count: number;
  }>;
  recent_activity: Array<{
    id: number;
    action_type: string;
    summary: string;
    scheme_code: string | null;
    created_at: string;
    full_name: string;
    email: string;
  }>;
}

export type AppSection =
  | 'home'
  | 'auth'
  | 'dashboard'
  | 'profile'
  | 'schemes'
  | 'eligibility'
  | 'recommender'
  | 'assistant'
  | 'emi'
  | 'partners'
  | 'admin';
