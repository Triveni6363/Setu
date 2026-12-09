import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface SchemeSource {
  id?: number;
  label: string;
  url: string;
}

export interface SchemeRecord {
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

export interface UserProfileRecord {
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

export interface ChannelPartnerRecord {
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

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'setu_db.sqlite');
export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function hashPasswordSync(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'citizen',
      accepted_terms INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_settings (
      setting_key TEXT PRIMARY KEY,
      setting_value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      mobile_number TEXT NULL,
      age INTEGER NULL,
      gender TEXT NULL,
      district TEXT NOT NULL DEFAULT 'Bagalkote',
      occupation TEXT NULL,
      annual_family_income REAL NULL,
      category TEXT NULL,
      is_pwd INTEGER NOT NULL DEFAULT 0,
      is_artisan INTEGER NOT NULL DEFAULT 0,
      is_street_vendor INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS schemes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scheme_code TEXT NOT NULL UNIQUE,
      scheme_name TEXT NOT NULL,
      agency TEXT NOT NULL,
      level TEXT NOT NULL,
      state TEXT NULL,
      description TEXT NOT NULL,
      scheme_types TEXT NOT NULL,
      eligible_categories TEXT NOT NULL,
      gender TEXT NULL,
      min_age INTEGER NULL,
      max_age INTEGER NULL,
      max_family_income REAL NULL,
      min_loan REAL NULL,
      max_loan REAL NULL,
      interest TEXT NULL,
      repayment TEXT NULL,
      benefits TEXT NOT NULL,
      eligibility_requirements TEXT NOT NULL,
      available_through_private_lenders INTEGER NULL,
      verification TEXT NOT NULL,
      notes TEXT NULL,
      last_checked TEXT NULL
    );

    CREATE TABLE IF NOT EXISTS scheme_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scheme_id INTEGER NOT NULL,
      document_name TEXT NOT NULL,
      is_mandatory INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (scheme_id) REFERENCES schemes(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS scheme_sources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scheme_id INTEGER NOT NULL,
      source_label TEXT NOT NULL,
      source_url TEXT NOT NULL,
      FOREIGN KEY (scheme_id) REFERENCES schemes(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS channel_partners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      partner_name TEXT NOT NULL,
      partner_type TEXT NOT NULL,
      district TEXT NOT NULL,
      taluk TEXT NOT NULL,
      address TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      contact_email TEXT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      supported_schemes TEXT NULL,
      is_demo_data INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS recommendation_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      funding_purpose TEXT NOT NULL,
      desired_loan_amount REAL NULL,
      eligible_count INTEGER NOT NULL DEFAULT 0,
      potentially_eligible_count INTEGER NOT NULL DEFAULT 0,
      recommended_scheme_codes TEXT NOT NULL,
      ai_explanation TEXT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_activity (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      action_type TEXT NOT NULL,
      summary TEXT NOT NULL,
      scheme_code TEXT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_schemes_code ON schemes(scheme_code);
    CREATE INDEX IF NOT EXISTS idx_schemes_verification ON schemes(verification);
    CREATE INDEX IF NOT EXISTS idx_docs_scheme ON scheme_documents(scheme_id);
    CREATE INDEX IF NOT EXISTS idx_sources_scheme ON scheme_sources(scheme_id);
    CREATE INDEX IF NOT EXISTS idx_partners_district ON channel_partners(district);
    CREATE INDEX IF NOT EXISTS idx_rec_user ON recommendation_history(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_activity_user ON user_activity(user_id, created_at);
  `);

  // Safe schema migration for existing SQLite databases created before role column existed
  const userCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  if (!userCols.some((c) => c.name === 'role')) {
    db.exec(`ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'citizen'`);
  }

  importInitialDatasets();
  seedDemoCitizenAccount();
}

function importInitialDatasets(): void {
  const schemesPath = path.join(dataDir, 'schemes.json');
  if (fs.existsSync(schemesPath)) {
    const rawSchemes = JSON.parse(fs.readFileSync(schemesPath, 'utf-8')) as Array<{
      scheme_code: string;
      scheme_name: string;
      agency: string;
      level: string;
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
      sources: Array<{ label: string; url: string }>;
      available_through_private_lenders: boolean | null;
      verification: string;
      notes: string | null;
      last_checked: string | null;
    }>;

    const findScheme = db.prepare('SELECT id FROM schemes WHERE scheme_code = ?');
    const insertScheme = db.prepare(`
      INSERT INTO schemes (
        scheme_code, scheme_name, agency, level, state, description,
        scheme_types, eligible_categories, gender, min_age, max_age,
        max_family_income, min_loan, max_loan, interest, repayment,
        benefits, eligibility_requirements, available_through_private_lenders,
        verification, notes, last_checked
      ) VALUES (
        @scheme_code, @scheme_name, @agency, @level, @state, @description,
        @scheme_types, @eligible_categories, @gender, @min_age, @max_age,
        @max_family_income, @min_loan, @max_loan, @interest, @repayment,
        @benefits, @eligibility_requirements, @available_through_private_lenders,
        @verification, @notes, @last_checked
      )
    `);
    const insertDoc = db.prepare(
      'INSERT INTO scheme_documents (scheme_id, document_name, is_mandatory) VALUES (?, ?, 1)'
    );
    const insertSource = db.prepare(
      'INSERT INTO scheme_sources (scheme_id, source_label, source_url) VALUES (?, ?, ?)'
    );

    const tx = db.transaction(() => {
      for (const s of rawSchemes) {
        const existing = findScheme.get(s.scheme_code) as { id: number } | undefined;
        if (existing) continue;

        const info = insertScheme.run({
          scheme_code: s.scheme_code,
          scheme_name: s.scheme_name,
          agency: s.agency,
          level: s.level,
          state: s.state ?? null,
          description: s.description,
          scheme_types: JSON.stringify(s.scheme_types ?? []),
          eligible_categories: JSON.stringify(s.eligible_categories ?? []),
          gender: s.gender ?? null,
          min_age: s.min_age ?? null,
          max_age: s.max_age ?? null,
          max_family_income: s.max_family_income ?? null,
          min_loan: s.min_loan ?? null,
          max_loan: s.max_loan ?? null,
          interest: s.interest ?? null,
          repayment: s.repayment ?? null,
          benefits: JSON.stringify(s.benefits ?? []),
          eligibility_requirements: JSON.stringify(s.eligibility_requirements ?? []),
          available_through_private_lenders:
            s.available_through_private_lenders === null
              ? null
              : s.available_through_private_lenders
              ? 1
              : 0,
          verification: s.verification,
          notes: s.notes ?? null,
          last_checked: s.last_checked ?? null,
        });

        const schemeId = Number(info.lastInsertRowid);
        for (const doc of s.documents ?? []) {
          insertDoc.run(schemeId, doc);
        }
        for (const src of s.sources ?? []) {
          insertSource.run(schemeId, src.label, src.url);
        }
      }
    });
    tx();
  }

  const partnersPath = path.join(dataDir, 'channel_partners.json');
  const partnerCount = (db.prepare('SELECT COUNT(*) as c FROM channel_partners').get() as { c: number }).c;
  if (partnerCount === 0 && fs.existsSync(partnersPath)) {
    const rawPartners = JSON.parse(fs.readFileSync(partnersPath, 'utf-8')) as Array<{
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
    }>;

    const insertPartner = db.prepare(`
      INSERT INTO channel_partners (
        partner_name, partner_type, district, taluk, address,
        contact_phone, contact_email, latitude, longitude, supported_schemes, is_demo_data
      ) VALUES (
        @partner_name, @partner_type, @district, @taluk, @address,
        @contact_phone, @contact_email, @latitude, @longitude, @supported_schemes, @is_demo_data
      )
    `);

    const tx = db.transaction(() => {
      for (const p of rawPartners) {
        insertPartner.run({
          ...p,
          is_demo_data: p.is_demo_data ? 1 : 0,
        });
      }
    });
    tx();
  }
}

function seedDemoCitizenAccount(): void {
  const demoEmail = 'citizen.demo@setu.example';
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(demoEmail) as { id: number } | undefined;
  if (existing) return;

  const passwordHash = hashPasswordSync('SetuDemo@2026');
  const userInfo = db
    .prepare('INSERT INTO users (full_name, email, password_hash, accepted_terms) VALUES (?, ?, ?, 1)')
    .run('Savita Kulkarni', demoEmail, passwordHash);

  const userId = Number(userInfo.lastInsertRowid);
  db.prepare(`
    INSERT INTO user_profiles (
      user_id, mobile_number, age, gender, district, occupation,
      annual_family_income, category, is_pwd, is_artisan, is_street_vendor
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(userId, '9845000001', 29, 'Female', 'Bagalkote', 'Handloom Weaving & Small Tailoring Unit', 180000, 'OBC', 0, 1, 0);

  db.prepare(
    'INSERT INTO user_activity (user_id, action_type, summary, scheme_code) VALUES (?, ?, ?, ?)'
  ).run(userId, 'profile_completed', 'Completed citizen profile for Bagalkote district (OBC, Artisan).', null);
}

export function getAllSchemes(): SchemeRecord[] {
  const rows = db.prepare('SELECT * FROM schemes ORDER BY id ASC').all() as Array<Record<string, unknown>>;
  const docsStmt = db.prepare('SELECT document_name FROM scheme_documents WHERE scheme_id = ? ORDER BY id ASC');
  const srcStmt = db.prepare('SELECT id, source_label, source_url FROM scheme_sources WHERE scheme_id = ? ORDER BY id ASC');

  return rows.map((r) => {
    const id = Number(r.id);
    const docs = (docsStmt.all(id) as Array<{ document_name: string }>).map((d) => d.document_name);
    const sources = (srcStmt.all(id) as Array<{ id: number; source_label: string; source_url: string }>).map((s) => ({
      id: s.id,
      label: s.source_label,
      url: s.source_url,
    }));

    return {
      id,
      scheme_code: String(r.scheme_code),
      scheme_name: String(r.scheme_name),
      agency: String(r.agency),
      level: r.level as 'Central' | 'State',
      state: r.state === null ? null : String(r.state),
      description: String(r.description),
      scheme_types: JSON.parse(String(r.scheme_types || '[]')),
      eligible_categories: JSON.parse(String(r.eligible_categories || '[]')),
      gender: r.gender === null ? null : String(r.gender),
      min_age: r.min_age === null ? null : Number(r.min_age),
      max_age: r.max_age === null ? null : Number(r.max_age),
      max_family_income: r.max_family_income === null ? null : Number(r.max_family_income),
      min_loan: r.min_loan === null ? null : Number(r.min_loan),
      max_loan: r.max_loan === null ? null : Number(r.max_loan),
      interest: r.interest === null ? null : String(r.interest),
      repayment: r.repayment === null ? null : String(r.repayment),
      benefits: JSON.parse(String(r.benefits || '[]')),
      eligibility_requirements: JSON.parse(String(r.eligibility_requirements || '[]')),
      documents: docs,
      sources,
      available_through_private_lenders:
        r.available_through_private_lenders === null
          ? null
          : Boolean(Number(r.available_through_private_lenders)),
      verification: r.verification as 'Official' | 'Secondary' | 'Needs Check',
      notes: r.notes === null ? null : String(r.notes),
      last_checked: r.last_checked === null ? null : String(r.last_checked),
    };
  });
}

export function getSchemeByCode(code: string): SchemeRecord | null {
  const all = getAllSchemes();
  return all.find((s) => s.scheme_code === code) ?? null;
}

export function getUserProfile(userId: number): UserProfileRecord | null {
  const row = db
    .prepare('SELECT * FROM user_profiles WHERE user_id = ?')
    .get(userId) as Record<string, unknown> | undefined;
  if (!row) return null;

  return {
    user_id: Number(row.user_id),
    mobile_number: row.mobile_number === null ? null : String(row.mobile_number),
    age: row.age === null ? null : Number(row.age),
    gender: row.gender === null ? null : String(row.gender),
    district: String(row.district || 'Bagalkote'),
    occupation: row.occupation === null ? null : String(row.occupation),
    annual_family_income:
      row.annual_family_income === null ? null : Number(row.annual_family_income),
    category: row.category === null ? null : String(row.category),
    is_pwd: Boolean(Number(row.is_pwd)),
    is_artisan: Boolean(Number(row.is_artisan)),
    is_street_vendor: Boolean(Number(row.is_street_vendor)),
    updated_at: row.updated_at === null ? null : String(row.updated_at),
  };
}

export function isProfileComplete(profile: UserProfileRecord | null): boolean {
  if (!profile) return false;
  return Boolean(
    profile.mobile_number &&
      profile.age !== null &&
      profile.district &&
      profile.occupation &&
      profile.annual_family_income !== null &&
      profile.category
  );
}

export function logUserActivity(
  userId: number,
  actionType: string,
  summary: string,
  schemeCode: string | null = null
): void {
  db.prepare(
    'INSERT INTO user_activity (user_id, action_type, summary, scheme_code) VALUES (?, ?, ?, ?)'
  ).run(userId, actionType, summary, schemeCode);
}

export function getChannelPartners(filters?: {
  district?: string;
  taluk?: string;
  partnerType?: string;
}): ChannelPartnerRecord[] {
  let sql = 'SELECT * FROM channel_partners WHERE 1=1';
  const params: unknown[] = [];

  if (filters?.district && filters.district !== 'All') {
    sql += ' AND LOWER(district) = LOWER(?)';
    params.push(filters.district);
  }
  if (filters?.taluk && filters.taluk !== 'All') {
    sql += ' AND LOWER(taluk) = LOWER(?)';
    params.push(filters.taluk);
  }
  if (filters?.partnerType && filters.partnerType !== 'All') {
    sql += ' AND partner_type = ?';
    params.push(filters.partnerType);
  }
  sql += ' ORDER BY id ASC';

  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: Number(r.id),
    partner_name: String(r.partner_name),
    partner_type: String(r.partner_type),
    district: String(r.district),
    taluk: String(r.taluk),
    address: String(r.address),
    contact_phone: String(r.contact_phone),
    contact_email: r.contact_email === null ? null : String(r.contact_email),
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    supported_schemes: r.supported_schemes === null ? null : String(r.supported_schemes),
    is_demo_data: Boolean(Number(r.is_demo_data)),
  }));
}

// ========================
// ADMIN SETTINGS & CRUD HELPERS
// ========================

export function getAdminSetting(key: string): string | null {
  const row = db
    .prepare('SELECT setting_value FROM admin_settings WHERE setting_key = ?')
    .get(key) as { setting_value: string } | undefined;
  return row ? row.setting_value : null;
}

export function setAdminSetting(key: string, value: string): void {
  db.prepare(`
    INSERT INTO admin_settings (setting_key, setting_value, updated_at)
    VALUES (?, ?, datetime('now'))
    ON CONFLICT(setting_key) DO UPDATE SET
      setting_value = excluded.setting_value,
      updated_at = datetime('now')
  `).run(key, value);
}

export function upsertAdminUser(
  email: string,
  fullName: string,
  passwordHash: string
): { id: number; full_name: string; email: string; role: 'admin'; created_at: string } {
  const normalized = email.trim().toLowerCase();
  const existing = db
    .prepare('SELECT id, full_name, email, created_at FROM users WHERE email = ?')
    .get(normalized) as
    | { id: number; full_name: string; email: string; created_at: string }
    | undefined;

  if (existing) {
    db.prepare(`UPDATE users SET role = 'admin', full_name = ?, password_hash = ? WHERE id = ?`).run(
      fullName,
      passwordHash,
      existing.id
    );
    return {
      id: existing.id,
      full_name: fullName,
      email: existing.email,
      role: 'admin',
      created_at: existing.created_at,
    };
  }

  const info = db
    .prepare(
      `INSERT INTO users (full_name, email, password_hash, role, accepted_terms) VALUES (?, ?, ?, 'admin', 1)`
    )
    .run(fullName, normalized, passwordHash);

  const created = db
    .prepare('SELECT id, full_name, email, created_at FROM users WHERE id = ?')
    .get(Number(info.lastInsertRowid)) as {
    id: number;
    full_name: string;
    email: string;
    created_at: string;
  };

  return {
    ...created,
    role: 'admin',
  };
}

export interface CreateSchemeInput {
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
  sources: Array<{ label: string; url: string }>;
  available_through_private_lenders: boolean | null;
  verification: 'Official' | 'Secondary' | 'Needs Check';
  notes: string | null;
}

export function createScheme(input: CreateSchemeInput): SchemeRecord {
  const today = new Date().toISOString().slice(0, 10);
  const insertScheme = db.prepare(`
    INSERT INTO schemes (
      scheme_code, scheme_name, agency, level, state, description,
      scheme_types, eligible_categories, gender, min_age, max_age,
      max_family_income, min_loan, max_loan, interest, repayment,
      benefits, eligibility_requirements, available_through_private_lenders,
      verification, notes, last_checked
    ) VALUES (
      @scheme_code, @scheme_name, @agency, @level, @state, @description,
      @scheme_types, @eligible_categories, @gender, @min_age, @max_age,
      @max_family_income, @min_loan, @max_loan, @interest, @repayment,
      @benefits, @eligibility_requirements, @available_through_private_lenders,
      @verification, @notes, @last_checked
    )
  `);
  const insertDoc = db.prepare(
    'INSERT INTO scheme_documents (scheme_id, document_name, is_mandatory) VALUES (?, ?, 1)'
  );
  const insertSource = db.prepare(
    'INSERT INTO scheme_sources (scheme_id, source_label, source_url) VALUES (?, ?, ?)'
  );

  const tx = db.transaction(() => {
    const info = insertScheme.run({
      scheme_code: input.scheme_code,
      scheme_name: input.scheme_name,
      agency: input.agency,
      level: input.level,
      state: input.state,
      description: input.description,
      scheme_types: JSON.stringify(input.scheme_types),
      eligible_categories: JSON.stringify(input.eligible_categories),
      gender: input.gender,
      min_age: input.min_age,
      max_age: input.max_age,
      max_family_income: input.max_family_income,
      min_loan: input.min_loan,
      max_loan: input.max_loan,
      interest: input.interest,
      repayment: input.repayment,
      benefits: JSON.stringify(input.benefits),
      eligibility_requirements: JSON.stringify(input.eligibility_requirements),
      available_through_private_lenders:
        input.available_through_private_lenders === null
          ? null
          : input.available_through_private_lenders
          ? 1
          : 0,
      verification: input.verification,
      notes: input.notes,
      last_checked: today,
    });
    const schemeId = Number(info.lastInsertRowid);
    for (const doc of input.documents) {
      insertDoc.run(schemeId, doc);
    }
    for (const src of input.sources) {
      insertSource.run(schemeId, src.label, src.url);
    }
  });
  tx();

  const created = getSchemeByCode(input.scheme_code);
  if (!created) {
    throw new Error('Failed to load newly created scheme.');
  }
  return created;
}

export function updateSchemeVerification(
  schemeCode: string,
  verification: 'Official' | 'Secondary' | 'Needs Check',
  notes?: string | null
): SchemeRecord | null {
  const today = new Date().toISOString().slice(0, 10);
  const info =
    notes !== undefined
      ? db
          .prepare('UPDATE schemes SET verification = ?, notes = ?, last_checked = ? WHERE scheme_code = ?')
          .run(verification, notes, today, schemeCode)
      : db
          .prepare('UPDATE schemes SET verification = ?, last_checked = ? WHERE scheme_code = ?')
          .run(verification, today, schemeCode);

  if (info.changes === 0) return null;
  return getSchemeByCode(schemeCode);
}

export function deleteSchemeByCode(schemeCode: string): boolean {
  const info = db.prepare('DELETE FROM schemes WHERE scheme_code = ?').run(schemeCode);
  return info.changes > 0;
}

export interface CreateChannelPartnerInput {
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
  verified: boolean;
}

export function createChannelPartner(input: CreateChannelPartnerInput): ChannelPartnerRecord {
  const info = db
    .prepare(`
      INSERT INTO channel_partners (
        partner_name, partner_type, district, taluk, address,
        contact_phone, contact_email, latitude, longitude, supported_schemes, is_demo_data
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      input.partner_name,
      input.partner_type,
      input.district,
      input.taluk,
      input.address,
      input.contact_phone,
      input.contact_email,
      input.latitude,
      input.longitude,
      input.supported_schemes,
      input.verified ? 0 : 1
    );

  const row = db
    .prepare('SELECT * FROM channel_partners WHERE id = ?')
    .get(Number(info.lastInsertRowid)) as Record<string, unknown>;

  return {
    id: Number(row.id),
    partner_name: String(row.partner_name),
    partner_type: String(row.partner_type),
    district: String(row.district),
    taluk: String(row.taluk),
    address: String(row.address),
    contact_phone: String(row.contact_phone),
    contact_email: row.contact_email === null ? null : String(row.contact_email),
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    supported_schemes: row.supported_schemes === null ? null : String(row.supported_schemes),
    is_demo_data: Boolean(Number(row.is_demo_data)),
  };
}

export function updateChannelPartnerVerification(
  partnerId: number,
  verified: boolean
): ChannelPartnerRecord | null {
  const info = db
    .prepare('UPDATE channel_partners SET is_demo_data = ? WHERE id = ?')
    .run(verified ? 0 : 1, partnerId);

  if (info.changes === 0) return null;
  const row = db
    .prepare('SELECT * FROM channel_partners WHERE id = ?')
    .get(partnerId) as Record<string, unknown> | undefined;
  if (!row) return null;

  return {
    id: Number(row.id),
    partner_name: String(row.partner_name),
    partner_type: String(row.partner_type),
    district: String(row.district),
    taluk: String(row.taluk),
    address: String(row.address),
    contact_phone: String(row.contact_phone),
    contact_email: row.contact_email === null ? null : String(row.contact_email),
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    supported_schemes: row.supported_schemes === null ? null : String(row.supported_schemes),
    is_demo_data: Boolean(Number(row.is_demo_data)),
  };
}

export function deleteChannelPartner(partnerId: number): boolean {
  const info = db.prepare('DELETE FROM channel_partners WHERE id = ?').run(partnerId);
  return info.changes > 0;
}

export function getAdminAnalytics() {
  const totalUsers = (db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'citizen'`).get() as { c: number }).c;
  const totalAdmins = (db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'admin'`).get() as { c: number }).c;
  const completedProfiles = (
    db
      .prepare(`
        SELECT COUNT(*) as c FROM user_profiles p
        JOIN users u ON u.id = p.user_id
        WHERE u.role = 'citizen'
          AND p.mobile_number IS NOT NULL
          AND p.age IS NOT NULL
          AND p.district IS NOT NULL
          AND p.occupation IS NOT NULL
          AND p.annual_family_income IS NOT NULL
          AND p.category IS NOT NULL
      `)
      .get() as { c: number }
  ).c;

  const schemes = getAllSchemes();
  const officialSchemes = schemes.filter((s) => s.verification === 'Official').length;
  const secondarySchemes = schemes.filter((s) => s.verification === 'Secondary').length;
  const needsCheckSchemes = schemes.filter((s) => s.verification === 'Needs Check').length;

  const partners = getChannelPartners();
  const verifiedPartners = partners.filter((p) => !p.is_demo_data).length;
  const demoPartners = partners.filter((p) => p.is_demo_data).length;

  const totalRecommendations = (
    db.prepare('SELECT COUNT(*) as c FROM recommendation_history').get() as { c: number }
  ).c;
  const totalEligibilityChecks = (
    db
      .prepare(`SELECT COUNT(*) as c FROM user_activity WHERE action_type = 'eligibility_check'`)
      .get() as { c: number }
  ).c;
  const totalRagQuestions = (
    db
      .prepare(`SELECT COUNT(*) as c FROM user_activity WHERE action_type = 'rag_question'`)
      .get() as { c: number }
  ).c;
  const totalActivityEvents = (
    db.prepare('SELECT COUNT(*) as c FROM user_activity').get() as { c: number }
  ).c;

  const userRows = db
    .prepare(`
      SELECT
        u.id,
        u.full_name,
        u.email,
        u.role,
        u.created_at,
        p.district,
        p.category,
        p.occupation,
        p.annual_family_income,
        p.mobile_number,
        p.age,
        (SELECT COUNT(*) FROM recommendation_history r WHERE r.user_id = u.id) as recommendations_count,
        (SELECT COUNT(*) FROM user_activity a WHERE a.user_id = u.id) as activity_count
      FROM users u
      LEFT JOIN user_profiles p ON p.user_id = u.id
      WHERE u.role = 'citizen'
      ORDER BY u.id DESC
      LIMIT 50
    `)
    .all() as Array<Record<string, unknown>>;

  const recentActivity = db
    .prepare(`
      SELECT
        a.id,
        a.action_type,
        a.summary,
        a.scheme_code,
        a.created_at,
        u.full_name,
        u.email
      FROM user_activity a
      JOIN users u ON u.id = a.user_id
      ORDER BY a.id DESC
      LIMIT 15
    `)
    .all() as Array<{
    id: number;
    action_type: string;
    summary: string;
    scheme_code: string | null;
    created_at: string;
    full_name: string;
    email: string;
  }>;

  return {
    metrics: {
      total_citizens: totalUsers,
      total_admins: totalAdmins,
      completed_profiles: completedProfiles,
      total_schemes: schemes.length,
      official_schemes: officialSchemes,
      secondary_schemes: secondarySchemes,
      needs_check_schemes: needsCheckSchemes,
      total_partners: partners.length,
      verified_partners: verifiedPartners,
      demo_partners: demoPartners,
      total_recommendations: totalRecommendations,
      total_eligibility_checks: totalEligibilityChecks,
      total_rag_questions: totalRagQuestions,
      total_activity_events: totalActivityEvents,
    },
    users: userRows.map((u) => ({
      id: Number(u.id),
      full_name: String(u.full_name),
      email: String(u.email),
      created_at: String(u.created_at),
      district: u.district === null ? null : String(u.district),
      category: u.category === null ? null : String(u.category),
      occupation: u.occupation === null ? null : String(u.occupation),
      annual_family_income:
        u.annual_family_income === null ? null : Number(u.annual_family_income),
      profile_complete: Boolean(
        u.mobile_number &&
          u.age !== null &&
          u.district &&
          u.occupation &&
          u.annual_family_income !== null &&
          u.category
      ),
      recommendations_count: Number(u.recommendations_count ?? 0),
      activity_count: Number(u.activity_count ?? 0),
    })),
    recent_activity: recentActivity,
  };
}

