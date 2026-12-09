import type { SchemeRecord, UserProfileRecord } from './db.ts';

export type EligibilityStatus = 'eligible' | 'potentially_eligible' | 'not_eligible';

export interface EligibilityInput {
  age: number | null;
  annual_family_income: number | null;
  category: string | null;
  gender: string | null;
  district: string | null;
  occupation: string | null;
  is_pwd: boolean;
  is_artisan: boolean;
  is_street_vendor: boolean;
}

export interface SchemeEligibilityResult {
  scheme: SchemeRecord;
  status: EligibilityStatus;
  matched_reasons: string[];
  missing_fields: string[];
  disqualifying_reasons: string[];
  advisory_notes: string[];
  relevance_score: number;
}

export function profileToEligibilityInput(profile: UserProfileRecord | null): EligibilityInput {
  return {
    age: profile?.age ?? null,
    annual_family_income: profile?.annual_family_income ?? null,
    category: profile?.category ?? null,
    gender: profile?.gender ?? null,
    district: profile?.district ?? 'Bagalkote',
    occupation: profile?.occupation ?? null,
    is_pwd: profile?.is_pwd ?? false,
    is_artisan: profile?.is_artisan ?? false,
    is_street_vendor: profile?.is_street_vendor ?? false,
  };
}

export function evaluateSchemeEligibility(
  scheme: SchemeRecord,
  input: EligibilityInput
): SchemeEligibilityResult {
  const matched: string[] = [];
  const missing: string[] = [];
  const disqualifying: string[] = [];
  const advisory: string[] = [];

  const occLower = (input.occupation || '').toLowerCase();
  const isWoman = input.gender === 'Female';
  const isArtisan =
    input.is_artisan ||
    /artisan|weaver|carpenter|tailor|potter|blacksmith|goldsmith|cobbler|craft|handloom|mason|barber/.test(
      occLower
    );
  const isStreetVendor =
    input.is_street_vendor || /vendor|hawker|street|cart|stall|vegetable seller|fruit seller/.test(occLower);
  const isSafaiKaramchari = /safai|sanitation|waste|scavenger/.test(occLower);

  // 1. Age rules
  if (scheme.min_age !== null) {
    if (input.age === null) {
      missing.push(`Age (minimum ${scheme.min_age} years required)`);
    } else if (input.age < scheme.min_age) {
      disqualifying.push(`Age ${input.age} is below the minimum requirement of ${scheme.min_age} years.`);
    } else {
      matched.push(`Age ${input.age} satisfies the minimum age of ${scheme.min_age} years.`);
    }
  }

  if (scheme.max_age !== null) {
    if (input.age === null) {
      missing.push(`Age (maximum ${scheme.max_age} years allowed)`);
    } else if (input.age > scheme.max_age) {
      disqualifying.push(`Age ${input.age} exceeds the maximum limit of ${scheme.max_age} years.`);
    } else {
      matched.push(`Age ${input.age} is within the maximum limit of ${scheme.max_age} years.`);
    }
  }

  // 2. Gender rule (strict female-only schemes like Karnataka Udyogini)
  if (scheme.gender === 'Female') {
    if (!input.gender || input.gender === 'Prefer not to say') {
      missing.push('Gender (scheme is exclusively for women entrepreneurs)');
    } else if (!isWoman) {
      disqualifying.push('This scheme is exclusively available to female applicants.');
    } else {
      matched.push('Meets the women entrepreneur criterion.');
    }
  }

  // 3. State / Domicile check (Karnataka state schemes)
  if (scheme.state === 'Karnataka') {
    if (!input.district) {
      missing.push('District / Karnataka residence verification');
    } else {
      matched.push(`District (${input.district}) aligns with Karnataka state scheme coverage.`);
    }
  }

  // 4. Special Scheme-Specific Community & Target-Group Rules
  switch (scheme.scheme_code) {
    case 'STANDUP-INDIA': {
      // Eligible if SC, ST, OR Female
      const cat = input.category;
      const isScSt = cat === 'SC' || cat === 'ST';
      if (isScSt || isWoman) {
        const qualifiers = [isScSt ? `${cat} category` : null, isWoman ? 'Woman entrepreneur' : null].filter(Boolean);
        matched.push(`Qualifies under Stand-Up India target group (${qualifiers.join(' & ')}).`);
      } else if (!cat || !input.gender || input.gender === 'Prefer not to say') {
        missing.push('Category (SC/ST) or Gender (Female) confirmation required for Stand-Up India');
      } else {
        disqualifying.push(
          'Stand-Up India requires the applicant to belong to SC/ST category or be a woman entrepreneur (minimum 51% stake).'
        );
      }
      advisory.push('Must be a Greenfield (first-time) enterprise in manufacturing, services, trading, or agri-allied sector.');
      break;
    }

    case 'NSFDC-TERM-LOAN': {
      if (!input.category) {
        missing.push('Community Category (Scheduled Caste required)');
      } else if (input.category !== 'SC') {
        disqualifying.push(`NSFDC schemes are exclusively for Scheduled Caste (SC) beneficiaries (profile: ${input.category}).`);
      } else {
        matched.push('Scheduled Caste (SC) category matches NSFDC eligibility.');
      }
      break;
    }

    case 'NBCFDC-TERM-LOAN': {
      if (!input.category) {
        missing.push('Community Category (OBC required)');
      } else if (input.category !== 'OBC') {
        disqualifying.push(`NBCFDC schemes are exclusively for Other Backward Classes (OBC) beneficiaries (profile: ${input.category}).`);
      } else {
        matched.push('OBC category matches NBCFDC eligibility.');
      }
      break;
    }

    case 'NBCFDC-EDUCATION': {
      if (!input.category) {
        missing.push('Community Category (SC or OBC required for NSFDC/NBCFDC Education Loan)');
      } else if (input.category !== 'SC' && input.category !== 'OBC') {
        disqualifying.push(`This concessional education loan applies to SC (NSFDC) or OBC (NBCFDC) students (profile: ${input.category}).`);
      } else {
        matched.push(`${input.category} category matches concessional education loan coverage.`);
      }
      advisory.push('Requires confirmed admission to a recognized higher, professional, or technical course.');
      break;
    }

    case 'NSTFDC-TERM-LOAN': {
      if (!input.category) {
        missing.push('Community Category (Scheduled Tribe required)');
      } else if (input.category !== 'ST') {
        disqualifying.push(`NSTFDC schemes are exclusively for Scheduled Tribe (ST) beneficiaries (profile: ${input.category}).`);
      } else {
        matched.push('Scheduled Tribe (ST) category matches NSTFDC eligibility.');
      }
      break;
    }

    case 'NMDFC-TERM-EDU': {
      if (!input.category) {
        missing.push('Community Category (Notified Minority community required)');
      } else if (input.category !== 'Minority') {
        disqualifying.push(
          `NMDFC covers centrally notified minority communities (Muslim, Christian, Sikh, Buddhist, Parsi, Jain). Your saved category is ${input.category}.`
        );
      } else {
        matched.push('Notified Minority category matches NMDFC eligibility.');
      }
      break;
    }

    case 'NDFDC-DIVYANGJAN': {
      if (!input.is_pwd) {
        disqualifying.push(
          'NDFDC Divyangjan Swavalamban Yojana requires 40% or more benchmark disability (UDID / Disability Certificate). Enable the Persons with Disabilities indicator in your profile if applicable.'
        );
      } else {
        matched.push('Profile indicates Persons with Disabilities (PwD) eligibility for NDFDC.');
      }
      break;
    }

    case 'PM-VISHWAKARMA': {
      if (isArtisan) {
        matched.push('Profile indicates traditional artisan / craftsperson activity.');
        advisory.push('Confirm that your trade falls within the 18 notified PM Vishwakarma traditional trades and complete 3-tier verification.');
      } else if (!input.occupation) {
        missing.push('Occupation / Artisan trade status (must be one of 18 notified traditional trades)');
      } else {
        advisory.push('PM Vishwakarma is specifically for self-employed artisans in 18 notified traditional trades; verify if your craft qualifies.');
        missing.push('Confirmation of work in one of the 18 notified PM Vishwakarma artisan trades');
      }
      break;
    }

    case 'PM-SVANIDHI': {
      if (isStreetVendor) {
        matched.push('Profile indicates street vending livelihood matching PM SVANidhi.');
        advisory.push('Requires Urban Local Body (ULB) Certificate of Vending or Letter of Recommendation.');
      } else if (!input.occupation) {
        missing.push('Occupation / Street Vendor status (ULB vending verification required)');
      } else {
        disqualifying.push('PM SVANidhi is dedicated to urban/peri-urban street vendors with a Certificate of Vending or ULB Letter of Recommendation.');
      }
      break;
    }

    case 'NSKFDC-TERM-LOAN': {
      if (isSafaiKaramchari) {
        matched.push('Occupation aligns with NSKFDC target group (Safai Karamchari / sanitation worker).');
      } else {
        missing.push('Safai Karamchari / Dependent Identification Certificate (occupational eligibility verification)');
        advisory.push('NSKFDC is strictly restricted to identified Safai Karamcharis, waste pickers, manual scavengers, and their dependents.');
      }
      break;
    }

    default: {
      // Broad schemes like PMMY, PMEGP, CGTMSE, KA-UDYOGINI
      if (!input.category) {
        missing.push('Category (helpful to identify higher subsidy slabs or special-category concessions)');
      } else {
        matched.push(`Open to ${input.category} category applicants.`);
      }
      break;
    }
  }

  // 5. Family Income Check
  if (scheme.max_family_income !== null) {
    // Special note for Karnataka Udyogini: General limit is 1.5L, SC/ST is 2.0L
    const effectiveCeiling =
      scheme.scheme_code === 'KA-UDYOGINI' && input.category !== 'SC' && input.category !== 'ST'
        ? 150000
        : scheme.max_family_income;

    if (input.annual_family_income === null) {
      missing.push(`Annual family income (scheme ceiling: ₹${effectiveCeiling.toLocaleString('en-IN')})`);
    } else if (input.annual_family_income > effectiveCeiling) {
      disqualifying.push(
        `Annual family income (₹${input.annual_family_income.toLocaleString('en-IN')}) exceeds the recorded ceiling of ₹${effectiveCeiling.toLocaleString('en-IN')}.`
      );
    } else {
      matched.push(
        `Annual family income (₹${input.annual_family_income.toLocaleString('en-IN')}) is within the ₹${effectiveCeiling.toLocaleString('en-IN')} ceiling.`
      );
    }
  } else {
    matched.push('No maximum annual family income ceiling recorded for this scheme.');
  }

  // Verification caution
  if (scheme.verification === 'Needs Check') {
    advisory.push(
      'Verification Status: Needs Check — confirm current circular, income caps, and application window via the official source link.'
    );
  }

  let status: EligibilityStatus;
  if (disqualifying.length > 0) {
    status = 'not_eligible';
  } else if (missing.length > 0) {
    status = 'potentially_eligible';
  } else {
    status = 'eligible';
  }

  // Compute transparent deterministic relevance score for sorting
  let score = status === 'eligible' ? 100 : status === 'potentially_eligible' ? 55 : 10;
  if (scheme.state === 'Karnataka') score += 8;
  if (scheme.verification === 'Official') score += 5;
  if (input.category && scheme.eligible_categories.includes(input.category)) score += 6;
  if (isWoman && scheme.eligible_categories.includes('Women')) score += 6;
  if (isArtisan && scheme.eligible_categories.includes('Artisan')) score += 10;
  if (isStreetVendor && scheme.eligible_categories.includes('Street Vendors')) score += 10;
  if (input.is_pwd && scheme.eligible_categories.includes('Persons with Disabilities')) score += 12;

  return {
    scheme,
    status,
    matched_reasons: matched,
    missing_fields: missing,
    disqualifying_reasons: disqualifying,
    advisory_notes: advisory,
    relevance_score: score,
  };
}

export function evaluateAllSchemes(
  schemes: SchemeRecord[],
  input: EligibilityInput
): {
  eligible: SchemeEligibilityResult[];
  potentially_eligible: SchemeEligibilityResult[];
  not_eligible: SchemeEligibilityResult[];
  all: SchemeEligibilityResult[];
} {
  const all = schemes
    .map((s) => evaluateSchemeEligibility(s, input))
    .sort((a, b) => b.relevance_score - a.relevance_score);

  return {
    eligible: all.filter((r) => r.status === 'eligible'),
    potentially_eligible: all.filter((r) => r.status === 'potentially_eligible'),
    not_eligible: all.filter((r) => r.status === 'not_eligible'),
    all,
  };
}

export interface RecommendationCandidate {
  result: SchemeEligibilityResult;
  purpose_match: boolean;
  loan_fit: 'within_range' | 'below_min' | 'above_max' | 'flexible';
  match_summary: string;
  rank_score: number;
}

export function rankRecommendations(
  schemes: SchemeRecord[],
  input: EligibilityInput,
  fundingPurpose: string,
  desiredLoanAmount: number | null
): RecommendationCandidate[] {
  const evaluated = evaluateAllSchemes(schemes, input);
  const candidates = [...evaluated.eligible, ...evaluated.potentially_eligible];

  const purposeLower = fundingPurpose.toLowerCase();

  return candidates
    .map((result) => {
      const s = result.scheme;
      const typesText = s.scheme_types.join(' ').toLowerCase();
      const descText = `${s.scheme_name} ${s.description} ${s.benefits.join(' ')}`.toLowerCase();

      let purposeMatch = false;
      if (/education|study|college|tuition|degree|student/.test(purposeLower)) {
        purposeMatch = typesText.includes('education');
      } else if (/artisan|craft|weaving|handloom|toolkit|tailor/.test(purposeLower)) {
        purposeMatch = descText.includes('artisan') || s.eligible_categories.includes('Artisan');
      } else if (/vendor|street|cart|working capital|micro/.test(purposeLower)) {
        purposeMatch = typesText.includes('microfinance') || descText.includes('working capital');
      } else {
        // Business startup / expansion / equipment / self-employment
        purposeMatch = typesText.includes('business') || typesText.includes('microfinance');
      }

      let loanFit: RecommendationCandidate['loan_fit'] = 'flexible';
      let loanBonus = 0;
      if (desiredLoanAmount !== null && desiredLoanAmount > 0) {
        const minOk = s.min_loan === null || desiredLoanAmount >= s.min_loan;
        const maxOk = s.max_loan === null || desiredLoanAmount <= s.max_loan;
        if (minOk && maxOk) {
          loanFit = 'within_range';
          loanBonus = 25;
        } else if (!minOk) {
          loanFit = 'below_min';
          loanBonus = -12;
        } else {
          loanFit = 'above_max';
          loanBonus = -18;
        }
      }

      const purposeBonus = purposeMatch ? 30 : -15;
      const rankScore = result.relevance_score + purposeBonus + loanBonus;

      const reasons: string[] = [];
      if (result.status === 'eligible') {
        reasons.push('Passes all recorded profile eligibility rules');
      } else {
        reasons.push('Potentially eligible pending verification of missing/occupational details');
      }
      if (purposeMatch) {
        reasons.push(`aligned with "${fundingPurpose}"`);
      }
      if (loanFit === 'within_range' && desiredLoanAmount) {
        reasons.push(`covers requested ₹${desiredLoanAmount.toLocaleString('en-IN')}`);
      } else if (loanFit === 'above_max' && s.max_loan) {
        reasons.push(`recorded cap is ₹${s.max_loan.toLocaleString('en-IN')} (below requested amount)`);
      } else if (loanFit === 'below_min' && s.min_loan) {
        reasons.push(`recorded minimum loan is ₹${s.min_loan.toLocaleString('en-IN')}`);
      }

      return {
        result,
        purpose_match: purposeMatch,
        loan_fit: loanFit,
        match_summary: reasons.join('; ') + '.',
        rank_score: rankScore,
      };
    })
    .filter((c) => c.purpose_match || c.rank_score >= 60)
    .sort((a, b) => b.rank_score - a.rank_score)
    .slice(0, 6);
}
