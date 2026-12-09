const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function formatINR(amount: number | null | undefined, fallback = 'Not specified'): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return fallback;
  }
  return inrFormatter.format(Math.round(amount));
}

export function formatLoanRange(min: number | null, max: number | null): string {
  if (min === null && max === null) return 'Not specified / Varies';
  if (min !== null && max !== null) return `${formatINR(min)} – ${formatINR(max)}`;
  if (max !== null) return `Up to ${formatINR(max)}`;
  return `From ${formatINR(min)}`;
}

export function formatDateShort(dateStr: string | null | undefined): string {
  if (!dateStr) return 'Not recorded';
  const d = new Date(dateStr.includes('T') ? dateStr : dateStr.replace(' ', 'T') + 'Z');
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export interface EmiScheduleYear {
  year: number;
  principalPaid: number;
  interestPaid: number;
  closingBalance: number;
}

export interface EmiCalculation {
  monthlyEmi: number;
  totalRepayment: number;
  totalInterest: number;
  principal: number;
  annualRate: number;
  months: number;
  yearlySchedule: EmiScheduleYear[];
}

export function calculateReducingBalanceEmi(
  principal: number,
  annualRatePercent: number,
  months: number
): EmiCalculation {
  const P = Math.max(0, principal);
  const n = Math.max(1, Math.round(months));
  const r = Math.max(0, annualRatePercent) / 12 / 100;

  let monthlyEmi = 0;
  if (r === 0) {
    monthlyEmi = P / n;
  } else {
    const factor = Math.pow(1 + r, n);
    monthlyEmi = (P * r * factor) / (factor - 1);
  }

  const totalRepayment = monthlyEmi * n;
  const totalInterest = Math.max(0, totalRepayment - P);

  const yearlySchedule: EmiScheduleYear[] = [];
  let balance = P;
  const totalYears = Math.ceil(n / 12);

  for (let yr = 1; yr <= totalYears; yr++) {
    let yearPrincipal = 0;
    let yearInterest = 0;
    const monthsInYear = Math.min(12, n - (yr - 1) * 12);

    for (let m = 0; m < monthsInYear; m++) {
      const interestForMonth = balance * r;
      const principalForMonth = Math.min(balance, monthlyEmi - interestForMonth);
      yearInterest += interestForMonth;
      yearPrincipal += principalForMonth;
      balance = Math.max(0, balance - principalForMonth);
    }

    yearlySchedule.push({
      year: yr,
      principalPaid: Math.round(yearPrincipal),
      interestPaid: Math.round(yearInterest),
      closingBalance: Math.round(balance),
    });
  }

  return {
    monthlyEmi,
    totalRepayment,
    totalInterest,
    principal: P,
    annualRate: annualRatePercent,
    months: n,
    yearlySchedule,
  };
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
