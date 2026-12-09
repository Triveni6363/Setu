import { GoogleGenAI } from '@google/genai';
import { getAllSchemes, type SchemeRecord, type UserProfileRecord } from './db.ts';
import type { RecommendationCandidate } from './eligibility.ts';

interface SchemeChunk {
  chunkId: string;
  schemeCode: string;
  schemeName: string;
  agency: string;
  verification: SchemeRecord['verification'];
  sources: SchemeRecord['sources'];
  section: string;
  text: string;
  tokens: Map<string, number>;
  embedding: number[] | null;
}

const STOPWORDS = new Set([
  'the', 'is', 'in', 'at', 'of', 'to', 'for', 'and', 'or', 'a', 'an', 'on', 'with',
  'what', 'which', 'how', 'can', 'i', 'my', 'me', 'are', 'be', 'do', 'does', 'by', 'from', 'as', 'it', 'this', 'that'
]);

function tokenize(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));

  for (const w of words) {
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  return counts;
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

function lexicalSimilarity(
  queryTokens: Map<string, number>,
  chunkTokens: Map<string, number>,
  idf: Map<string, number>
): number {
  let dot = 0;
  let qNorm = 0;
  let dNorm = 0;

  for (const [term, tf] of queryTokens.entries()) {
    const w = tf * (idf.get(term) ?? 1.5);
    qNorm += w * w;
    const dtf = chunkTokens.get(term);
    if (dtf) {
      const dw = dtf * (idf.get(term) ?? 1.5);
      dot += w * dw;
    }
  }
  for (const [term, tf] of chunkTokens.entries()) {
    const dw = tf * (idf.get(term) ?? 1.5);
    dNorm += dw * dw;
  }
  const denom = Math.sqrt(qNorm) * Math.sqrt(dNorm);
  return denom === 0 ? 0 : dot / denom;
}

let aiClient: GoogleGenAI | null = null;
function getGenAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

let cachedChunks: SchemeChunk[] = [];
let cachedIdf = new Map<string, number>();
let embeddingsAttempted = false;

export function invalidateRagCache(): void {
  cachedChunks = [];
  cachedIdf = new Map<string, number>();
  embeddingsAttempted = false;
}

function buildSchemeChunks(): SchemeChunk[] {
  const schemes = getAllSchemes();
  const chunks: SchemeChunk[] = [];

  for (const s of schemes) {
    const formatAmount = (v: number | null) =>
      v === null ? 'Not specified / Varies' : `₹${v.toLocaleString('en-IN')}`;

    const overviewText = [
      `Scheme: ${s.scheme_name} (${s.scheme_code})`,
      `Agency: ${s.agency} | Level: ${s.level}${s.state ? ` (${s.state})` : ''}`,
      `Verification Status: ${s.verification} (Last Checked: ${s.last_checked ?? 'Unknown'})`,
      `Categories: ${s.eligible_categories.join(', ')}`,
      `Scheme Types: ${s.scheme_types.join(', ')}`,
      `Description: ${s.description}`,
      `Loan Range: Min ${formatAmount(s.min_loan)} to Max ${formatAmount(s.max_loan)}`,
      `Interest Rate: ${s.interest ?? 'Not recorded'}`,
      `Repayment Period: ${s.repayment ?? 'Not recorded'}`,
      `Max Family Income: ${formatAmount(s.max_family_income)}`,
      `Age Limits: Min ${s.min_age ?? 'Not specified'}, Max ${s.max_age ?? 'Not specified'}`,
      `Gender Restriction: ${s.gender ?? 'Open to all genders'}`,
    ].join('\n');

    chunks.push({
      chunkId: `${s.scheme_code}:overview`,
      schemeCode: s.scheme_code,
      schemeName: s.scheme_name,
      agency: s.agency,
      verification: s.verification,
      sources: s.sources,
      section: 'Overview, Loan Terms & Eligibility Rules',
      text: overviewText,
      tokens: tokenize(overviewText),
      embedding: null,
    });

    const detailsText = [
      `Scheme: ${s.scheme_name} (${s.scheme_code}) — Benefits, Eligibility & Documents`,
      `Agency: ${s.agency} | Verification: ${s.verification}`,
      `Benefits: ${s.benefits.join(' | ')}`,
      `Eligibility Requirements: ${s.eligibility_requirements.join(' | ')}`,
      `Required Documents: ${s.documents.join(', ')}`,
      `Official Sources: ${s.sources.map((src) => `${src.label}: ${src.url}`).join('; ')}`,
      s.notes ? `Notes: ${s.notes}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    chunks.push({
      chunkId: `${s.scheme_code}:details`,
      schemeCode: s.scheme_code,
      schemeName: s.scheme_name,
      agency: s.agency,
      verification: s.verification,
      sources: s.sources,
      section: 'Benefits, Eligibility & Required Documents',
      text: detailsText,
      tokens: tokenize(detailsText),
      embedding: null,
    });
  }

  // Compute IDF across chunks
  const df = new Map<string, number>();
  for (const chunk of chunks) {
    for (const term of chunk.tokens.keys()) {
      df.set(term, (df.get(term) ?? 0) + 1);
    }
  }
  const idf = new Map<string, number>();
  const N = chunks.length;
  for (const [term, count] of df.entries()) {
    idf.set(term, Math.log((N + 1) / (count + 1)) + 1);
  }

  cachedChunks = chunks;
  cachedIdf = idf;
  return chunks;
}

async function ensureVectorIndex(): Promise<SchemeChunk[]> {
  if (cachedChunks.length === 0) {
    buildSchemeChunks();
  }

  const ai = getGenAIClient();
  if (ai && !embeddingsAttempted) {
    embeddingsAttempted = true;
    try {
      const result = await ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: cachedChunks.map((c) => c.text),
      });
      const embeddings = result.embeddings ?? [];
      for (let i = 0; i < cachedChunks.length; i++) {
        const vals = embeddings[i]?.values;
        if (vals && vals.length > 0) {
          cachedChunks[i].embedding = vals;
        }
      }
    } catch (err) {
      console.warn('RAG embedding generation fallback to local TF-IDF index:', err instanceof Error ? err.message : err);
    }
  }

  return cachedChunks;
}

export interface RetrievedChunkResult {
  schemeCode: string;
  schemeName: string;
  agency: string;
  verification: SchemeRecord['verification'];
  section: string;
  score: number;
  sources: SchemeRecord['sources'];
  excerpt: string;
}

export async function retrieveRelevantChunks(
  question: string,
  profile: UserProfileRecord | null,
  topK = 5
): Promise<{ chunks: RetrievedChunkResult[]; usedEmbeddings: boolean }> {
  const index = await ensureVectorIndex();
  const enrichedQuery = [
    question,
    profile?.category && /my category|suitable for me|eligible|for me/i.test(question)
      ? `category ${profile.category} ${profile.gender ?? ''} ${profile.occupation ?? ''}`
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  const queryTokens = tokenize(enrichedQuery);

  let queryEmbedding: number[] | null = null;
  const ai = getGenAIClient();
  const hasDocEmbeddings = index.some((c) => c.embedding !== null);

  if (ai && hasDocEmbeddings) {
    try {
      const embedRes = await ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: [enrichedQuery],
      });
      queryEmbedding = embedRes.embeddings?.[0]?.values ?? null;
    } catch {
      queryEmbedding = null;
    }
  }

  const scored = index.map((chunk) => {
    const lexScore = lexicalSimilarity(queryTokens, chunk.tokens, cachedIdf);
    const vecScore =
      queryEmbedding && chunk.embedding ? cosineSimilarity(queryEmbedding, chunk.embedding) : 0;
    // Hybrid ranking combining vector semantics + exact term match (scheme acronyms like PMEGP, NSFDC)
    const combined = queryEmbedding && chunk.embedding ? 0.65 * vecScore + 0.35 * lexScore : lexScore;
    return { chunk, score: combined };
  });

  scored.sort((a, b) => b.score - a.score);

  // Deduplicate by scheme while allowing top relevant chunks
  const selected = scored.slice(0, topK).map(({ chunk, score }) => ({
    schemeCode: chunk.schemeCode,
    schemeName: chunk.schemeName,
    agency: chunk.agency,
    verification: chunk.verification,
    section: chunk.section,
    score: Number(score.toFixed(3)),
    sources: chunk.sources,
    excerpt: chunk.text,
  }));

  return { chunks: selected, usedEmbeddings: Boolean(queryEmbedding) };
}

export interface AssistantAnswer {
  answer: string;
  mode: 'gemini_rag' | 'rule_based_fallback';
  used_embeddings: boolean;
  retrieved_sources: Array<{
    scheme_code: string;
    scheme_name: string;
    agency: string;
    verification: SchemeRecord['verification'];
    sources: SchemeRecord['sources'];
  }>;
  warning?: string;
}

export async function answerSchemeQuestion(
  question: string,
  profile: UserProfileRecord | null
): Promise<AssistantAnswer> {
  const { chunks, usedEmbeddings } = await retrieveRelevantChunks(question, profile, 5);

  const uniqueSourceMap = new Map<
    string,
    {
      scheme_code: string;
      scheme_name: string;
      agency: string;
      verification: SchemeRecord['verification'];
      sources: SchemeRecord['sources'];
    }
  >();

  for (const c of chunks) {
    if (!uniqueSourceMap.has(c.schemeCode)) {
      uniqueSourceMap.set(c.schemeCode, {
        scheme_code: c.schemeCode,
        scheme_name: c.schemeName,
        agency: c.agency,
        verification: c.verification,
        sources: c.sources,
      });
    }
  }
  const retrievedSources = Array.from(uniqueSourceMap.values());

  const contextBlock = chunks
    .map((c, idx) => `--- RETRIEVED RECORD ${idx + 1} ---\n${c.excerpt}`)
    .join('\n\n');

  const profileSummary = profile
    ? `User Profile Context (use only for personalization, never override official rules): Category=${profile.category ?? 'Not provided'}, Age=${profile.age ?? 'Not provided'}, Gender=${profile.gender ?? 'Not provided'}, Annual Family Income=${profile.annual_family_income !== null ? `₹${profile.annual_family_income.toLocaleString('en-IN')}` : 'Not provided'}, District=${profile.district}, Occupation=${profile.occupation ?? 'Not provided'}, PwD=${profile.is_pwd ? 'Yes' : 'No'}, Artisan=${profile.is_artisan ? 'Yes' : 'No'}, Street Vendor=${profile.is_street_vendor ? 'Yes' : 'No'}.`
    : 'User Profile Context: Not yet completed.';

  const ai = getGenAIClient();
  if (!ai) {
    return {
      answer: buildRuleBasedFallbackAnswer(question, chunks),
      mode: 'rule_based_fallback',
      used_embeddings: false,
      retrieved_sources: retrievedSources,
      warning: 'Showing rule-based retrieval from the stored scheme database (LLM synthesis key not configured).',
    };
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        profileSummary,
        '',
        'Retrieved Government Scheme Records from SETU Database:',
        contextBlock,
        '',
        `User Question: ${question}`,
      ].join('\n'),
      config: {
        systemInstruction: [
          'You are the SETU Government Financial Scheme Assistant serving citizens in Karnataka (including Bagalkote district) and across India.',
          'STRICT GROUNDING RULES:',
          '1. Answer strictly using the Retrieved Government Scheme Records provided above. Never invent schemes, loan caps, interest rates, subsidies, or official government policies.',
          '2. If a requested detail is missing or not recorded in the retrieved records, explicitly say it is unavailable in the stored dataset and advise verifying on the official portal.',
          '3. Whenever mentioning a scheme marked "Needs Check", explicitly warn the user that its current status/terms must be verified on the official link before applying.',
          '4. Never guarantee loan approval or bank sanction — state that eligibility aligns with published scheme criteria and final sanction rests with the lending institution.',
          '5. Keep answers structured, concise (under 240 words unless listing documents), clear, and easy for citizens to read in plain language.',
        ].join('\n'),
      },
    });

    const text = response.text?.trim();
    if (!text) {
      throw new Error('Empty response received from Gemini model.');
    }

    return {
      answer: text,
      mode: 'gemini_rag',
      used_embeddings: usedEmbeddings,
      retrieved_sources: retrievedSources,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'LLM request failed';
    return {
      answer: buildRuleBasedFallbackAnswer(question, chunks),
      mode: 'rule_based_fallback',
      used_embeddings: usedEmbeddings,
      retrieved_sources: retrievedSources,
      warning: `AI synthesis temporarily unavailable (${errMsg}). Displaying direct facts retrieved from SETU's scheme database.`,
    };
  }
}

function buildRuleBasedFallbackAnswer(question: string, chunks: RetrievedChunkResult[]): string {
  if (chunks.length === 0 || chunks[0].score === 0) {
    return 'No directly matching records were found in the stored SETU scheme database for that query. Please try mentioning a scheme name (such as MUDRA, PMEGP, Stand-Up India, PM Vishwakarma, PM SVANidhi, NSFDC, NBCFDC, NSTFDC, NDFDC, NMDFC, or Karnataka Udyogini) or your category/loan purpose.';
  }

  const topUnique = new Map<string, RetrievedChunkResult>();
  for (const c of chunks) {
    if (!topUnique.has(c.schemeCode) && topUnique.size < 3) {
      topUnique.set(c.schemeCode, c);
    }
  }

  const lines: string[] = [
    `Based on SETU's stored scheme records for "${question}", here are the most relevant matches:`,
    '',
  ];

  for (const item of topUnique.values()) {
    lines.push(`• ${item.schemeName} (${item.agency}) — Verification: ${item.verification}`);
    const snippetLines = item.excerpt
      .split('\n')
      .filter((l) =>
        /^(Description|Loan Range|Interest Rate|Benefits|Required Documents|Max Family Income|Notes):/.test(l)
      )
      .slice(0, 4);
    for (const sl of snippetLines) {
      lines.push(`  ${sl}`);
    }
    if (item.verification === 'Needs Check') {
      lines.push('  Note: Marked Needs Check — verify current guidelines via the official source link below.');
    }
    lines.push('');
  }

  lines.push(
    'Disclaimer: Scheme eligibility reflects stored programme criteria and does not guarantee final loan sanction by a bank or channelizing agency.'
  );
  return lines.join('\n');
}

export async function generateRecommendationExplanation(
  profile: UserProfileRecord,
  fundingPurpose: string,
  desiredLoanAmount: number | null,
  candidates: RecommendationCandidate[]
): Promise<{ explanation: string; mode: 'gemini_ai' | 'rule_based'; warning?: string }> {
  if (candidates.length === 0) {
    return {
      explanation:
        'No schemes in the stored database currently match your selected funding purpose and profile constraints. Consider updating missing profile fields, reviewing broader schemes such as PMMY (MUDRA) or PMEGP, or consulting a Bagalkote District Lead Bank facilitation desk.',
      mode: 'rule_based',
    };
  }

  const fallbackSummary = candidates
    .slice(0, 3)
    .map((c, idx) => {
      const s = c.result.scheme;
      const cap = s.max_loan ? `up to ₹${s.max_loan.toLocaleString('en-IN')}` : 'amount varies by lender';
      return `${idx + 1}. ${s.scheme_name} (${c.result.status === 'eligible' ? 'Eligible' : 'Potentially Eligible'}): ${cap}, interest ${s.interest ?? 'as per lender'}. ${c.match_summary}`;
    })
    .join('\n');

  const ai = getGenAIClient();
  if (!ai) {
    return {
      explanation: `${fallbackSummary}\n\nNote: Generated via SETU rule-based matching. Scheme eligibility does not guarantee final bank approval.`,
      mode: 'rule_based',
    };
  }

  const structuredFacts = candidates
    .map((c) => {
      const s = c.result.scheme;
      return [
        `Scheme: ${s.scheme_name} (${s.scheme_code})`,
        `Rule-Based Eligibility Status: ${c.result.status}`,
        `Verification Label: ${s.verification}`,
        `Agency: ${s.agency}`,
        `Loan Range: ${s.min_loan !== null ? `₹${s.min_loan.toLocaleString('en-IN')}` : 'Not specified'} to ${s.max_loan !== null ? `₹${s.max_loan.toLocaleString('en-IN')}` : 'Not specified'}`,
        `Interest: ${s.interest ?? 'Not recorded'}`,
        `Repayment: ${s.repayment ?? 'Not recorded'}`,
        `Rule Match Summary: ${c.match_summary}`,
        `Missing Info (if any): ${c.result.missing_fields.join('; ') || 'None'}`,
        `Key Benefits: ${s.benefits.slice(0, 2).join(' | ')}`,
      ].join('\n');
    })
    .join('\n\n');

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        `Citizen Profile: Category=${profile.category}, Age=${profile.age}, Gender=${profile.gender}, District=${profile.district}, Occupation=${profile.occupation}, Annual Family Income=₹${profile.annual_family_income?.toLocaleString('en-IN') ?? 'Unknown'}.`,
        `Funding Purpose: ${fundingPurpose}`,
        `Desired Loan Amount: ${desiredLoanAmount ? `₹${desiredLoanAmount.toLocaleString('en-IN')}` : 'Not specified'}`,
        '',
        'Rule-Based Eligible & Potentially Eligible Schemes (DO NOT override these statuses or add other schemes):',
        structuredFacts,
      ].join('\n'),
      config: {
        systemInstruction: [
          'You are SETU, an AI-assisted government financial scheme advisor.',
          'Write a clear, helpful 3-4 sentence personalized recommendation summary followed by concise bullet points explaining why the top rule-matched schemes fit this citizen.',
          'Rules: Use ONLY the facts provided. Never override rule-based eligibility statuses. Highlight any missing verification requirements for "potentially_eligible" schemes and warn if any recommended scheme is marked "Needs Check". Remind the user that final sanction depends on the lending bank or channelizing agency.',
        ].join('\n'),
      },
    });

    const text = response.text?.trim();
    if (!text) throw new Error('Empty AI explanation');
    return { explanation: text, mode: 'gemini_ai' };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'LLM error';
    return {
      explanation: `${fallbackSummary}\n\nNote: Rule-based summary shown because AI explanation could not be generated (${errMsg}).`,
      mode: 'rule_based',
      warning: errMsg,
    };
  }
}
