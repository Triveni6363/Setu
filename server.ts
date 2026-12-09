import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  adminCreatePartnerSchema,
  adminCreateSchemeSchema,
  adminLoginSchema,
  adminSetupSchema,
  adminUpdateVerificationSchema,
  adminVerifyPartnerSchema,
  constantTimeSecretMatch,
  createSession,
  deleteSession,
  hashPassword,
  loginSchema,
  optionalAuth,
  profileSchema,
  registerSchema,
  requireAdmin,
  requireAuth,
  verifyPassword,
  type AuthRequest,
} from './server/auth.ts';
import {
  createChannelPartner,
  createScheme,
  db,
  deleteChannelPartner,
  deleteSchemeByCode,
  getAdminAnalytics,
  getAdminSetting,
  getAllSchemes,
  getChannelPartners,
  getSchemeByCode,
  getUserProfile,
  initializeDatabase,
  isProfileComplete,
  logUserActivity,
  setAdminSetting,
  updateChannelPartnerVerification,
  updateSchemeVerification,
  upsertAdminUser,
} from './server/db.ts';
import {
  evaluateAllSchemes,
  profileToEligibilityInput,
  rankRecommendations,
  type EligibilityInput,
} from './server/eligibility.ts';
import {
  answerSchemeQuestion,
  generateRecommendationExplanation,
  invalidateRagCache,
} from './server/rag.ts';

initializeDatabase();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '1mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Lightweight per-IP rate limiter for AI endpoints
const aiRateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkAiRateLimit(ip: string): boolean {
  const now = Date.now();
  const bucket = aiRateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    aiRateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (bucket.count >= 25) return false;
  bucket.count += 1;
  return true;
}

// Public website overview statistics
app.get('/api/overview', (_req, res) => {
  const schemes = getAllSchemes();
  const partners = getChannelPartners();
  const officialCount = schemes.filter((s) => s.verification === 'Official').length;
  const agenciesCount = new Set(schemes.map((s) => s.agency)).size;
  const verifiedPartnersCount = partners.filter((p) => !p.is_demo_data).length;
  res.json({
    total_schemes: schemes.length,
    official_schemes: officialCount,
    agencies_count: agenciesCount,
    channel_partners_count: partners.length,
    verified_partners_count: verifiedPartnersCount,
    featured_schemes: [...schemes].reverse().slice(0, 6),
  });
});

// ========================
// 1. AUTHENTICATION ROUTES
// ========================
app.post('/api/auth/register', async (req, res) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message ?? 'Invalid registration data';
      res.status(400).json({ error: firstError, fieldErrors: parsed.error.flatten().fieldErrors });
      return;
    }

    const emailNormalized = parsed.data.email.toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(emailNormalized);
    if (existing) {
      res.status(409).json({ error: 'An account with this email address is already registered.' });
      return;
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const result = db
      .prepare('INSERT INTO users (full_name, email, password_hash, accepted_terms) VALUES (?, ?, ?, 1)')
      .run(parsed.data.full_name, emailNormalized, passwordHash);

    const userId = Number(result.lastInsertRowid);
    const token = createSession(userId);
    logUserActivity(userId, 'account_created', 'Registered SETU citizen account.');

    res.status(201).json({
      token,
      user: {
        id: userId,
        full_name: parsed.data.full_name,
        email: emailNormalized,
        role: 'citizen',
      },
      profile: null,
      profile_complete: false,
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Unable to complete registration. Please try again.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid credentials' });
      return;
    }

    const emailNormalized = parsed.data.email.toLowerCase();
    const userRow = db
      .prepare('SELECT id, full_name, email, role, password_hash FROM users WHERE email = ?')
      .get(emailNormalized) as
      | { id: number; full_name: string; email: string; role: string; password_hash: string }
      | undefined;

    if (!userRow) {
      res.status(401).json({ error: 'Invalid email address or password.' });
      return;
    }

    const valid = await verifyPassword(parsed.data.password, userRow.password_hash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email address or password.' });
      return;
    }

    const token = createSession(userRow.id);
    const profile = getUserProfile(userRow.id);
    logUserActivity(userRow.id, 'login', 'Signed in to SETU portal.');

    res.json({
      token,
      user: {
        id: userRow.id,
        full_name: userRow.full_name,
        email: userRow.email,
        role: userRow.role === 'admin' ? 'admin' : 'citizen',
      },
      profile,
      profile_complete: isProfileComplete(profile),
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Unable to sign in right now. Please try again.' });
  }
});

app.post('/api/auth/logout', requireAuth, (req: AuthRequest, res) => {
  if (req.sessionToken) {
    deleteSession(req.sessionToken);
  }
  res.json({ success: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  const user = req.user!;
  const profile = getUserProfile(user.id);
  res.json({
    user,
    profile,
    profile_complete: isProfileComplete(profile),
  });
});

// ========================
// 2. USER PROFILE ROUTES
// ========================
app.get('/api/profile', requireAuth, (req: AuthRequest, res) => {
  const profile = getUserProfile(req.user!.id);
  res.json({
    profile,
    profile_complete: isProfileComplete(profile),
  });
});

app.put('/api/profile', requireAuth, (req: AuthRequest, res) => {
  try {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message ?? 'Invalid profile data';
      res.status(400).json({ error: firstError, fieldErrors: parsed.error.flatten().fieldErrors });
      return;
    }

    const d = parsed.data;
    const userId = req.user!.id;
    const existing = getUserProfile(userId);

    if (existing) {
      db.prepare(`
        UPDATE user_profiles SET
          mobile_number = ?,
          age = ?,
          gender = ?,
          district = ?,
          occupation = ?,
          annual_family_income = ?,
          category = ?,
          is_pwd = ?,
          is_artisan = ?,
          is_street_vendor = ?,
          updated_at = datetime('now')
        WHERE user_id = ?
      `).run(
        d.mobile_number,
        d.age,
        d.gender,
        d.district,
        d.occupation,
        d.annual_family_income,
        d.category,
        d.is_pwd ? 1 : 0,
        d.is_artisan ? 1 : 0,
        d.is_street_vendor ? 1 : 0,
        userId
      );
      logUserActivity(
        userId,
        'profile_updated',
        `Updated profile (${d.district}, ${d.category}, income ₹${d.annual_family_income.toLocaleString('en-IN')}).`
      );
    } else {
      db.prepare(`
        INSERT INTO user_profiles (
          user_id, mobile_number, age, gender, district, occupation,
          annual_family_income, category, is_pwd, is_artisan, is_street_vendor
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        userId,
        d.mobile_number,
        d.age,
        d.gender,
        d.district,
        d.occupation,
        d.annual_family_income,
        d.category,
        d.is_pwd ? 1 : 0,
        d.is_artisan ? 1 : 0,
        d.is_street_vendor ? 1 : 0
      );
      logUserActivity(
        userId,
        'profile_completed',
        `Completed citizen profile (${d.district}, ${d.category}).`
      );
    }

    const updated = getUserProfile(userId);
    res.json({
      profile: updated,
      profile_complete: isProfileComplete(updated),
    });
  } catch (error) {
    console.error('Profile save error:', error);
    res.status(500).json({ error: 'Unable to save profile details.' });
  }
});

// ========================
// 3. DASHBOARD SUMMARY
// ========================
app.get('/api/dashboard', requireAuth, (req: AuthRequest, res) => {
  try {
    const userId = req.user!.id;
    const profile = getUserProfile(userId);
    const profileComplete = isProfileComplete(profile);
    const schemes = getAllSchemes();
    const partners = getChannelPartners();
    const partnersCount = partners.length;
    const verifiedPartnersCount = partners.filter((p) => !p.is_demo_data).length;

    const evalInput = profileToEligibilityInput(profile);
    const evaluation = evaluateAllSchemes(schemes, evalInput);

    const recentRecommendations = db
      .prepare(
        'SELECT id, funding_purpose, desired_loan_amount, eligible_count, potentially_eligible_count, recommended_scheme_codes, created_at FROM recommendation_history WHERE user_id = ? ORDER BY id DESC LIMIT 5'
      )
      .all(userId) as Array<Record<string, unknown>>;

    const recentActivity = db
      .prepare(
        'SELECT id, action_type, summary, scheme_code, created_at FROM user_activity WHERE user_id = ? ORDER BY id DESC LIMIT 8'
      )
      .all(userId) as Array<{
      id: number;
      action_type: string;
      summary: string;
      scheme_code: string | null;
      created_at: string;
    }>;

    const totalRecommendationsCount = (
      db
        .prepare('SELECT COUNT(*) as c FROM recommendation_history WHERE user_id = ?')
        .get(userId) as { c: number }
    ).c;

    const latestSchemes = [...schemes]
      .sort((a, b) => b.id - a.id)
      .slice(0, 4)
      .map((s) => ({
        scheme_code: s.scheme_code,
        scheme_name: s.scheme_name,
        agency: s.agency,
        max_loan: s.max_loan,
        verification: s.verification,
        last_checked: s.last_checked,
      }));

    res.json({
      user: req.user,
      profile_complete: profileComplete,
      profile,
      stats: {
        total_schemes: schemes.length,
        eligible_schemes: evaluation.eligible.length,
        potentially_eligible_schemes: evaluation.potentially_eligible.length,
        recommended_runs: totalRecommendationsCount,
        channel_partners_count: partnersCount,
        verified_partners_count: verifiedPartnersCount,
      },
      top_eligible: evaluation.eligible.slice(0, 4).map((e) => ({
        scheme_code: e.scheme.scheme_code,
        scheme_name: e.scheme.scheme_name,
        agency: e.scheme.agency,
        max_loan: e.scheme.max_loan,
        interest: e.scheme.interest,
        verification: e.scheme.verification,
        status: e.status,
      })),
      latest_schemes: latestSchemes,
      recent_recommendations: recentRecommendations.map((r) => ({
        id: Number(r.id),
        funding_purpose: String(r.funding_purpose),
        desired_loan_amount: r.desired_loan_amount === null ? null : Number(r.desired_loan_amount),
        eligible_count: Number(r.eligible_count),
        potentially_eligible_count: Number(r.potentially_eligible_count),
        recommended_scheme_codes: JSON.parse(String(r.recommended_scheme_codes || '[]')),
        created_at: String(r.created_at),
      })),
      recent_activity: recentActivity,
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).json({ error: 'Unable to load dashboard summary.' });
  }
});

// ========================
// 4. GOVERNMENT SCHEMES DIRECTORY
// ========================
app.get('/api/schemes', (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const filter = typeof req.query.filter === 'string' ? req.query.filter.trim() : '';
    const verification = typeof req.query.verification === 'string' ? req.query.verification.trim() : '';

    let schemes = getAllSchemes();

    if (q) {
      schemes = schemes.filter(
        (s) =>
          s.scheme_name.toLowerCase().includes(q) ||
          s.agency.toLowerCase().includes(q) ||
          s.scheme_code.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          s.eligible_categories.some((c) => c.toLowerCase().includes(q)) ||
          s.scheme_types.some((t) => t.toLowerCase().includes(q))
      );
    }

    if (filter && filter !== 'All') {
      schemes = schemes.filter(
        (s) =>
          s.eligible_categories.some((c) => c.toLowerCase() === filter.toLowerCase()) ||
          s.scheme_types.some((t) => t.toLowerCase() === filter.toLowerCase())
      );
    }

    if (verification && verification !== 'All') {
      schemes = schemes.filter((s) => s.verification === verification);
    }

    res.json({ schemes, total: schemes.length });
  } catch (error) {
    console.error('Schemes fetch error:', error);
    res.status(500).json({ error: 'Failed to retrieve government schemes.' });
  }
});

app.get('/api/schemes/:code', (req, res) => {
  const scheme = getSchemeByCode(req.params.code);
  if (!scheme) {
    res.status(404).json({ error: 'Scheme not found.' });
    return;
  }
  res.json({ scheme });
});

// ========================
// 5. ELIGIBILITY CHECKER
// ========================
const eligibilityOverrideSchema = z.object({
  age: z.coerce.number().int().min(14).max(100).nullable().optional(),
  annual_family_income: z.coerce.number().min(0).max(500000000).nullable().optional(),
  category: z.string().nullable().optional(),
  gender: z.string().nullable().optional(),
  district: z.string().nullable().optional(),
  occupation: z.string().nullable().optional(),
  is_pwd: z.boolean().optional(),
  is_artisan: z.boolean().optional(),
  is_street_vendor: z.boolean().optional(),
});

app.post('/api/eligibility/check', optionalAuth, (req: AuthRequest, res) => {
  try {
    const parsed = eligibilityOverrideSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid eligibility parameters provided.' });
      return;
    }

    const savedProfile = req.user ? getUserProfile(req.user.id) : null;
    const base = profileToEligibilityInput(savedProfile);
    const overrides = parsed.data;

    const merged: EligibilityInput = {
      age: overrides.age !== undefined ? overrides.age : base.age,
      annual_family_income:
        overrides.annual_family_income !== undefined
          ? overrides.annual_family_income
          : base.annual_family_income,
      category: overrides.category !== undefined ? overrides.category : base.category,
      gender: overrides.gender !== undefined ? overrides.gender : base.gender,
      district: overrides.district !== undefined ? overrides.district : base.district,
      occupation: overrides.occupation !== undefined ? overrides.occupation : base.occupation,
      is_pwd: overrides.is_pwd !== undefined ? overrides.is_pwd : base.is_pwd,
      is_artisan: overrides.is_artisan !== undefined ? overrides.is_artisan : base.is_artisan,
      is_street_vendor:
        overrides.is_street_vendor !== undefined ? overrides.is_street_vendor : base.is_street_vendor,
    };

    const schemes = getAllSchemes();
    const evaluation = evaluateAllSchemes(schemes, merged);

    if (req.user) {
      logUserActivity(
        req.user.id,
        'eligibility_check',
        `Checked eligibility: ${evaluation.eligible.length} eligible, ${evaluation.potentially_eligible.length} potentially eligible.`
      );
    }

    res.json({
      evaluated_input: merged,
      profile_complete: isProfileComplete(savedProfile),
      summary: {
        total: evaluation.all.length,
        eligible_count: evaluation.eligible.length,
        potentially_eligible_count: evaluation.potentially_eligible.length,
        not_eligible_count: evaluation.not_eligible.length,
      },
      eligible: evaluation.eligible,
      potentially_eligible: evaluation.potentially_eligible,
      not_eligible: evaluation.not_eligible,
      disclaimer:
        'Eligibility results compare your provided details against recorded programme rules. Scheme eligibility does not guarantee loan approval or final sanction by any lending bank or channelizing agency.',
    });
  } catch (error) {
    console.error('Eligibility check error:', error);
    res.status(500).json({ error: 'Failed to evaluate eligibility.' });
  }
});

// ========================
// 6. AI-ASSISTED RECOMMENDATIONS
// ========================
const recommendationRequestSchema = z.object({
  funding_purpose: z.string().trim().min(2, 'Please select or enter a funding purpose').max(150),
  desired_loan_amount: z.coerce.number().min(1000).max(500000000).nullable().optional(),
  guest_profile: z
    .object({
      age: z.coerce.number().int().min(14).max(100).nullable().optional(),
      annual_family_income: z.coerce.number().min(0).max(500000000).nullable().optional(),
      category: z.string().nullable().optional(),
      gender: z.string().nullable().optional(),
      district: z.string().nullable().optional(),
      occupation: z.string().nullable().optional(),
      is_pwd: z.boolean().optional(),
      is_artisan: z.boolean().optional(),
      is_street_vendor: z.boolean().optional(),
    })
    .optional(),
});

app.post('/api/recommendations', optionalAuth, async (req: AuthRequest, res) => {
  try {
    if (!checkAiRateLimit(req.ip || 'unknown')) {
      res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
      return;
    }

    const parsed = recommendationRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid recommendation request.' });
      return;
    }

    const savedProfile = req.user ? getUserProfile(req.user.id) : null;
    const gp = parsed.data.guest_profile;

    const effectiveProfile =
      savedProfile && isProfileComplete(savedProfile)
        ? savedProfile
        : gp
        ? {
            user_id: 0,
            mobile_number: null,
            age: gp.age ?? null,
            gender: gp.gender ?? null,
            district: gp.district ?? 'Bagalkote',
            occupation: gp.occupation ?? null,
            annual_family_income: gp.annual_family_income ?? null,
            category: gp.category ?? null,
            is_pwd: gp.is_pwd ?? false,
            is_artisan: gp.is_artisan ?? false,
            is_street_vendor: gp.is_street_vendor ?? false,
            updated_at: null,
          }
        : null;

    if (!effectiveProfile) {
      res.status(400).json({
        error: 'Please enter your profile details or sign in and complete your profile to generate recommendations.',
      });
      return;
    }

    const { funding_purpose, desired_loan_amount = null } = parsed.data;
    const schemes = getAllSchemes();
    const input = profileToEligibilityInput(effectiveProfile);
    const ranked = rankRecommendations(schemes, input, funding_purpose, desired_loan_amount);

    const aiSummary = await generateRecommendationExplanation(
      effectiveProfile,
      funding_purpose,
      desired_loan_amount,
      ranked
    );

    const eligibleCount = ranked.filter((c) => c.result.status === 'eligible').length;
    const potentiallyCount = ranked.filter((c) => c.result.status === 'potentially_eligible').length;
    const schemeCodes = ranked.map((c) => c.result.scheme.scheme_code);

    if (req.user) {
      db.prepare(`
        INSERT INTO recommendation_history (
          user_id, funding_purpose, desired_loan_amount, eligible_count,
          potentially_eligible_count, recommended_scheme_codes, ai_explanation
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        req.user.id,
        funding_purpose,
        desired_loan_amount,
        eligibleCount,
        potentiallyCount,
        JSON.stringify(schemeCodes),
        aiSummary.explanation
      );

      logUserActivity(
        req.user.id,
        'recommendation_generated',
        `Generated ${ranked.length} scheme recommendations for "${funding_purpose}"${desired_loan_amount ? ` (₹${desired_loan_amount.toLocaleString('en-IN')})` : ''}.`,
        schemeCodes[0] ?? null
      );
    }

    res.json({
      funding_purpose,
      desired_loan_amount,
      explanation: aiSummary.explanation,
      explanation_mode: aiSummary.mode,
      warning: aiSummary.warning,
      recommendations: ranked.map((c) => ({
        scheme: c.result.scheme,
        eligibility_status: c.result.status,
        matched_reasons: c.result.matched_reasons,
        missing_fields: c.result.missing_fields,
        advisory_notes: c.result.advisory_notes,
        loan_fit: c.loan_fit,
        match_summary: c.match_summary,
      })),
    });
  } catch (error) {
    console.error('Recommendation error:', error);
    res.status(500).json({ error: 'Unable to generate recommendations right now.' });
  }
});

app.get('/api/recommendations/history', requireAuth, (req: AuthRequest, res) => {
  const rows = db
    .prepare(
      'SELECT * FROM recommendation_history WHERE user_id = ? ORDER BY id DESC LIMIT 15'
    )
    .all(req.user!.id) as Array<Record<string, unknown>>;

  res.json({
    history: rows.map((r) => ({
      id: Number(r.id),
      funding_purpose: String(r.funding_purpose),
      desired_loan_amount: r.desired_loan_amount === null ? null : Number(r.desired_loan_amount),
      eligible_count: Number(r.eligible_count),
      potentially_eligible_count: Number(r.potentially_eligible_count),
      recommended_scheme_codes: JSON.parse(String(r.recommended_scheme_codes || '[]')),
      ai_explanation: r.ai_explanation === null ? null : String(r.ai_explanation),
      created_at: String(r.created_at),
    })),
  });
});

// ========================
// 7. RAG SCHEME ASSISTANT
// ========================
const assistantQuerySchema = z.object({
  question: z.string().trim().min(3, 'Please enter a question about government schemes.').max(600),
});

app.post('/api/assistant/ask', optionalAuth, async (req: AuthRequest, res) => {
  try {
    if (!checkAiRateLimit(req.ip || 'unknown')) {
      res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
      return;
    }

    const parsed = assistantQuerySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid question.' });
      return;
    }

    const profile = req.user ? getUserProfile(req.user.id) : null;
    const result = await answerSchemeQuestion(parsed.data.question, profile);

    if (req.user) {
      logUserActivity(
        req.user.id,
        'rag_question',
        `Asked Scheme Assistant: "${parsed.data.question.slice(0, 80)}${parsed.data.question.length > 80 ? '...' : ''}"`,
        result.retrieved_sources[0]?.scheme_code ?? null
      );
    }

    res.json(result);
  } catch (error) {
    console.error('RAG assistant error:', error);
    res.status(500).json({ error: 'Unable to answer question right now.' });
  }
});

// ========================
// 8. CHANNEL PARTNER LOCATOR
// ========================
app.get('/api/channel-partners', (req, res) => {
  try {
    const district = typeof req.query.district === 'string' ? req.query.district : undefined;
    const taluk = typeof req.query.taluk === 'string' ? req.query.taluk : undefined;
    const partnerType = typeof req.query.partner_type === 'string' ? req.query.partner_type : undefined;

    const partners = getChannelPartners({ district, taluk, partnerType });
    const allPartners = getChannelPartners();

    const districts = Array.from(new Set(allPartners.map((p) => p.district))).sort();
    const taluks = Array.from(new Set(allPartners.map((p) => p.taluk))).sort();
    const partnerTypes = Array.from(new Set(allPartners.map((p) => p.partner_type))).sort();

    const verifiedCount = allPartners.filter((p) => !p.is_demo_data).length;
    res.json({
      partners,
      verified_count: verifiedCount,
      filters: { districts, taluks, partner_types: partnerTypes },
      demo_notice:
        'Curated demonstration dataset for Bagalkote district, Karnataka. Entries marked Verified Partner have been confirmed by a SETU Administrator; Demonstration Entries use placeholder addresses and phone numbers until verified.',
    });
  } catch (error) {
    console.error('Channel partners error:', error);
    res.status(500).json({ error: 'Failed to load channel partner locations.' });
  }
});

// ========================
// 9. ADMIN PORTAL AUTH & MANAGEMENT ROUTES
// ========================
function getAdminConfigState(): {
  source: 'env' | 'claimed' | 'unclaimed';
  admin_email: string;
} {
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase() || 'admin@setu.local';
  if (envPasscode) {
    return { source: 'env', admin_email: envEmail };
  }
  const claimedHash = getAdminSetting('admin_passcode_hash');
  const claimedEmail = getAdminSetting('admin_email');
  if (claimedHash && claimedEmail) {
    return { source: 'claimed', admin_email: claimedEmail };
  }
  return { source: 'unclaimed', admin_email: envEmail };
}

app.get('/api/admin/status', (_req, res) => {
  const state = getAdminConfigState();
  res.json({
    configured: state.source !== 'unclaimed',
    source: state.source,
    admin_email: state.admin_email,
  });
});

app.post('/api/admin/setup', async (req, res) => {
  try {
    const state = getAdminConfigState();
    if (state.source !== 'unclaimed') {
      res.status(403).json({
        error: 'Administrator credentials are already configured. Please sign in with your admin password.',
      });
      return;
    }

    const parsed = adminSetupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid administrator setup details.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const emailNormalized = parsed.data.email.toLowerCase();
    const passwordHash = await hashPassword(parsed.data.password);

    // Atomic first-run claim check inside transaction so concurrent requests cannot race
    let claimedUser: { id: number; full_name: string; email: string; role: 'admin'; created_at: string } | null = null;
    const claimTx = db.transaction(() => {
      const existingClaim = getAdminSetting('admin_passcode_hash');
      if (existingClaim || process.env.ADMIN_PASSCODE?.trim()) {
        return;
      }
      setAdminSetting('admin_email', emailNormalized);
      setAdminSetting('admin_name', parsed.data.full_name);
      setAdminSetting('admin_passcode_hash', passwordHash);
      claimedUser = upsertAdminUser(emailNormalized, parsed.data.full_name, passwordHash);
    });
    claimTx();

    if (!claimedUser) {
      res.status(403).json({
        error: 'Administrator account was already initialized. Please sign in.',
      });
      return;
    }

    const adminAccount = claimedUser as {
      id: number;
      full_name: string;
      email: string;
      role: 'admin';
      created_at: string;
    };
    const token = createSession(adminAccount.id);
    logUserActivity(adminAccount.id, 'admin_setup', 'Initialized SETU Administrator account.');

    res.status(201).json({
      token,
      user: adminAccount,
      profile: getUserProfile(adminAccount.id),
      profile_complete: true,
    });
  } catch (error) {
    console.error('Admin setup error:', error);
    res.status(500).json({ error: 'Unable to complete administrator setup.' });
  }
});

app.post('/api/admin/login', async (req, res) => {
  try {
    const state = getAdminConfigState();
    if (state.source === 'unclaimed') {
      res.status(409).json({
        error: 'Administrator password has not been claimed yet. Complete first-time admin setup first.',
      });
      return;
    }

    const parsed = adminLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid admin credentials.' });
      return;
    }

    const emailNormalized = parsed.data.email.toLowerCase();
    if (emailNormalized !== state.admin_email.toLowerCase()) {
      res.status(401).json({ error: 'Invalid administrator email or password.' });
      return;
    }

    let valid = false;
    if (state.source === 'env') {
      const envPasscode = process.env.ADMIN_PASSCODE!.trim();
      valid = constantTimeSecretMatch(parsed.data.password, envPasscode);
    } else {
      const storedHash = getAdminSetting('admin_passcode_hash');
      if (storedHash) {
        valid = await verifyPassword(parsed.data.password, storedHash);
      }
    }

    if (!valid) {
      res.status(401).json({ error: 'Invalid administrator email or password.' });
      return;
    }

    const adminName = getAdminSetting('admin_name') || 'SETU Administrator';
    const passwordHash = await hashPassword(parsed.data.password);
    const adminUser = upsertAdminUser(emailNormalized, adminName, passwordHash);
    const token = createSession(adminUser.id);
    logUserActivity(adminUser.id, 'admin_login', 'Signed in to SETU Admin Portal.');

    res.json({
      token,
      user: adminUser,
      profile: getUserProfile(adminUser.id),
      profile_complete: true,
    });
  } catch (error) {
    console.error('Admin login error:', error);
    res.status(500).json({ error: 'Unable to sign in to Admin Portal.' });
  }
});

app.get('/api/admin/analytics', requireAdmin, (_req: AuthRequest, res) => {
  try {
    res.json(getAdminAnalytics());
  } catch (error) {
    console.error('Admin analytics error:', error);
    res.status(500).json({ error: 'Failed to load platform analytics.' });
  }
});

app.get('/api/admin/schemes', requireAdmin, (_req: AuthRequest, res) => {
  try {
    const schemes = getAllSchemes();
    res.json({ schemes, total: schemes.length });
  } catch (error) {
    console.error('Admin schemes fetch error:', error);
    res.status(500).json({ error: 'Failed to load schemes.' });
  }
});

app.post('/api/admin/schemes', requireAdmin, (req: AuthRequest, res) => {
  try {
    const parsed = adminCreateSchemeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid scheme details provided.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const data = parsed.data;
    const normalizedCode = data.scheme_code.toUpperCase();
    if (getSchemeByCode(normalizedCode)) {
      res.status(409).json({
        error: `A scheme with code "${normalizedCode}" already exists. Use a unique scheme code.`,
      });
      return;
    }

    if (
      data.min_age !== null &&
      data.min_age !== undefined &&
      data.max_age !== null &&
      data.max_age !== undefined &&
      data.min_age > data.max_age
    ) {
      res.status(400).json({ error: 'Minimum age cannot exceed maximum age.' });
      return;
    }

    if (
      data.min_loan !== null &&
      data.min_loan !== undefined &&
      data.max_loan !== null &&
      data.max_loan !== undefined &&
      data.min_loan > data.max_loan
    ) {
      res.status(400).json({ error: 'Minimum loan amount cannot exceed maximum loan amount.' });
      return;
    }

    const created = createScheme({
      scheme_code: normalizedCode,
      scheme_name: data.scheme_name,
      agency: data.agency,
      level: data.level,
      state: data.level === 'State' ? data.state || 'Karnataka' : null,
      description: data.description,
      scheme_types: data.scheme_types,
      eligible_categories: data.eligible_categories,
      gender: data.gender ? data.gender : null,
      min_age: data.min_age ?? null,
      max_age: data.max_age ?? null,
      max_family_income: data.max_family_income ?? null,
      min_loan: data.min_loan ?? null,
      max_loan: data.max_loan ?? null,
      interest: data.interest || null,
      repayment: data.repayment || null,
      benefits: data.benefits,
      eligibility_requirements: data.eligibility_requirements,
      documents: data.documents,
      sources: data.sources,
      available_through_private_lenders: data.available_through_private_lenders ?? null,
      verification: data.verification,
      notes: data.notes || null,
    });

    invalidateRagCache();
    logUserActivity(
      req.user!.id,
      'admin_scheme_added',
      `Added scheme "${created.scheme_name}" (${created.verification}).`,
      created.scheme_code
    );

    res.status(201).json({ scheme: created });
  } catch (error) {
    console.error('Admin create scheme error:', error);
    res.status(500).json({ error: 'Failed to add new government scheme.' });
  }
});

app.patch('/api/admin/schemes/:code/verification', requireAdmin, (req: AuthRequest, res) => {
  try {
    const parsed = adminUpdateVerificationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid verification status.' });
      return;
    }

    const updated = updateSchemeVerification(
      req.params.code,
      parsed.data.verification,
      parsed.data.notes
    );
    if (!updated) {
      res.status(404).json({ error: 'Scheme not found.' });
      return;
    }

    invalidateRagCache();
    logUserActivity(
      req.user!.id,
      'admin_scheme_verified',
      `Updated verification of "${updated.scheme_name}" to ${updated.verification}.`,
      updated.scheme_code
    );

    res.json({ scheme: updated });
  } catch (error) {
    console.error('Admin verify scheme error:', error);
    res.status(500).json({ error: 'Failed to update scheme verification.' });
  }
});

app.delete('/api/admin/schemes/:code', requireAdmin, (req: AuthRequest, res) => {
  try {
    const existing = getSchemeByCode(req.params.code);
    if (!existing) {
      res.status(404).json({ error: 'Scheme not found.' });
      return;
    }
    deleteSchemeByCode(req.params.code);
    invalidateRagCache();
    logUserActivity(
      req.user!.id,
      'admin_scheme_deleted',
      `Removed scheme "${existing.scheme_name}" (${existing.scheme_code}).`,
      null
    );
    res.json({ deleted: true, scheme_code: existing.scheme_code });
  } catch (error) {
    console.error('Admin delete scheme error:', error);
    res.status(500).json({ error: 'Failed to delete scheme.' });
  }
});

app.get('/api/admin/partners', requireAdmin, (_req: AuthRequest, res) => {
  try {
    const partners = getChannelPartners();
    res.json({ partners, total: partners.length });
  } catch (error) {
    console.error('Admin partners fetch error:', error);
    res.status(500).json({ error: 'Failed to load channel partners.' });
  }
});

app.post('/api/admin/partners', requireAdmin, (req: AuthRequest, res) => {
  try {
    const parsed = adminCreatePartnerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid channel partner details.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const d = parsed.data;
    const created = createChannelPartner({
      partner_name: d.partner_name,
      partner_type: d.partner_type,
      district: d.district,
      taluk: d.taluk,
      address: d.address,
      contact_phone: d.contact_phone,
      contact_email: d.contact_email ? d.contact_email : null,
      latitude: d.latitude,
      longitude: d.longitude,
      supported_schemes: d.supported_schemes ? d.supported_schemes : null,
      verified: d.verified,
    });

    logUserActivity(
      req.user!.id,
      'admin_partner_added',
      `Added ${d.verified ? 'verified' : 'demo'} channel partner "${created.partner_name}" (${created.taluk}, ${created.district}).`
    );

    res.status(201).json({ partner: created });
  } catch (error) {
    console.error('Admin create partner error:', error);
    res.status(500).json({ error: 'Failed to add channel partner.' });
  }
});

app.patch('/api/admin/partners/:id/verify', requireAdmin, (req: AuthRequest, res) => {
  try {
    const partnerId = Number(req.params.id);
    if (!Number.isInteger(partnerId) || partnerId <= 0) {
      res.status(400).json({ error: 'Invalid channel partner ID.' });
      return;
    }

    const parsed = adminVerifyPartnerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Specify verified status (true or false).' });
      return;
    }

    const updated = updateChannelPartnerVerification(partnerId, parsed.data.verified);
    if (!updated) {
      res.status(404).json({ error: 'Channel partner not found.' });
      return;
    }

    logUserActivity(
      req.user!.id,
      'admin_partner_verified',
      `Marked channel partner "${updated.partner_name}" as ${parsed.data.verified ? 'Verified' : 'Demonstration'}.`
    );

    res.json({ partner: updated });
  } catch (error) {
    console.error('Admin verify partner error:', error);
    res.status(500).json({ error: 'Failed to update partner verification.' });
  }
});

app.delete('/api/admin/partners/:id', requireAdmin, (req: AuthRequest, res) => {
  try {
    const partnerId = Number(req.params.id);
    if (!Number.isInteger(partnerId) || partnerId <= 0) {
      res.status(400).json({ error: 'Invalid channel partner ID.' });
      return;
    }
    const deleted = deleteChannelPartner(partnerId);
    if (!deleted) {
      res.status(404).json({ error: 'Channel partner not found.' });
      return;
    }
    logUserActivity(req.user!.id, 'admin_partner_deleted', `Deleted channel partner #${partnerId}.`);
    res.json({ deleted: true, id: partnerId });
  } catch (error) {
    console.error('Admin delete partner error:', error);
    res.status(500).json({ error: 'Failed to delete channel partner.' });
  }
});

// ========================
// VITE / STATIC FRONTEND SERVING
// ========================
async function startServer(): Promise<void> {
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SETU server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SETU server:', err);
  process.exit(1);
});
