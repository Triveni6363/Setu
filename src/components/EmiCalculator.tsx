import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, ChevronDown, ChevronUp, Info } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { calculateReducingBalanceEmi, formatINR } from '../lib/format';
import type { Scheme } from '../types';

interface EmiCalculatorProps {
  prefillScheme?: Scheme | null;
  onClearPrefill?: () => void;
}

export const EmiCalculator: React.FC<EmiCalculatorProps> = ({
  prefillScheme,
  onClearPrefill,
}) => {
  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [selectedCode, setSelectedCode] = useState<string>('');
  const [principal, setPrincipal] = useState<number>(300000);
  const [annualRate, setAnnualRate] = useState<number>(8.5);
  const [months, setMonths] = useState<number>(60);
  const [showSchedule, setShowSchedule] = useState(true);

  useEffect(() => {
    apiRequest<{ schemes: Scheme[] }>('/api/schemes')
      .then((res) => setSchemes(res.schemes))
      .catch(() => {});
  }, []);

  function applySchemePreset(scheme: Scheme) {
    setSelectedCode(scheme.scheme_code);
    if (scheme.max_loan && scheme.min_loan) {
      const mid = Math.min(scheme.max_loan, Math.max(scheme.min_loan, Math.round(scheme.max_loan * 0.4 / 10000) * 10000));
      setPrincipal(mid);
    } else if (scheme.max_loan) {
      setPrincipal(Math.min(scheme.max_loan, 500000));
    }
    // Extract indicative numeric rate if clearly noted (e.g., 5% for PM Vishwakarma, 4% for NSFDC/NSTFDC)
    const rateMatch = scheme.interest?.match(/(\d+(?:\.\d+)?)\s*%/);
    if (rateMatch) {
      setAnnualRate(Number(rateMatch[1]));
    } else {
      setAnnualRate(9.5);
    }
    const monthMatch = scheme.repayment?.match(/(\d+)\s*months/i);
    const yearMatch = scheme.repayment?.match(/(\d+)\s*years/i);
    if (monthMatch) {
      setMonths(Number(monthMatch[1]));
    } else if (yearMatch) {
      setMonths(Number(yearMatch[1]) * 12);
    }
  }

  useEffect(() => {
    if (prefillScheme) {
      applySchemePreset(prefillScheme);
      onClearPrefill?.();
    }
  }, [prefillScheme]);

  const result = useMemo(
    () => calculateReducingBalanceEmi(principal, annualRate, months),
    [principal, annualRate, months]
  );

  const principalShare =
    result.totalRepayment > 0 ? Math.round((result.principal / result.totalRepayment) * 100) : 100;
  const interestShare = Math.max(0, 100 - principalShare);

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0B192C]">Reducing-Balance Loan EMI Calculator</h1>
          <p className="text-sm text-slate-600 mt-1">
            Computes estimated monthly instalments using the standard formula{' '}
            <span className="font-mono-num text-slate-800">
              EMI = P × r × (1+r)ⁿ / ((1+r)ⁿ − 1)
            </span>
            .
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label htmlFor="emi-preset" className="text-xs font-medium text-slate-600 whitespace-nowrap">
            Load Scheme Preset:
          </label>
          <select
            id="emi-preset"
            value={selectedCode}
            onChange={(e) => {
              const found = schemes.find((s) => s.scheme_code === e.target.value);
              if (found) applySchemePreset(found);
              else setSelectedCode('');
            }}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-800 max-w-[240px]"
          >
            <option value="">Custom Loan Parameters</option>
            {schemes.map((s) => (
              <option key={s.scheme_code} value={s.scheme_code}>
                {s.scheme_name}
              </option>
            ))}
          </select>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Inputs Panel */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="emi-principal" className="text-sm font-medium text-slate-700">
                Loan Amount (Principal, P)
              </label>
              <span className="text-sm font-bold text-[#0B192C] font-mono-num">
                {formatINR(principal)}
              </span>
            </div>
            <input
              id="emi-principal"
              type="number"
              min={10000}
              max={50000000}
              step={5000}
              value={principal}
              onChange={(e) => setPrincipal(Math.max(0, Number(e.target.value)))}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
            />
            <input
              type="range"
              aria-label="Loan amount slider"
              min={10000}
              max={5000000}
              step={10000}
              value={Math.min(principal, 5000000)}
              onChange={(e) => setPrincipal(Number(e.target.value))}
              className="w-full mt-2.5 accent-[#1B4FD8]"
            />
            <div className="flex justify-between text-[11px] text-slate-500 font-mono-num">
              <span>₹10,000</span>
              <span>₹50,00,000</span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="emi-rate" className="text-sm font-medium text-slate-700">
                Annual Interest Rate (% p.a.)
              </label>
              <span className="text-sm font-bold text-[#0B192C] font-mono-num">
                {annualRate.toFixed(2)}%
              </span>
            </div>
            <input
              id="emi-rate"
              type="number"
              min={0}
              max={30}
              step={0.1}
              value={annualRate}
              onChange={(e) => setAnnualRate(Math.max(0, Math.min(30, Number(e.target.value))))}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
            />
            <input
              type="range"
              aria-label="Annual interest rate slider"
              min={1}
              max={20}
              step={0.25}
              value={Math.min(annualRate, 20)}
              onChange={(e) => setAnnualRate(Number(e.target.value))}
              className="w-full mt-2.5 accent-[#0D9488]"
            />
            <div className="flex justify-between text-[11px] text-slate-500 font-mono-num">
              <span>1%</span>
              <span>20%</span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="emi-months" className="text-sm font-medium text-slate-700">
                Repayment Period (Months, n)
              </label>
              <span className="text-sm font-bold text-[#0B192C] font-mono-num">
                {months} mo ({(months / 12).toFixed(1)} yrs)
              </span>
            </div>
            <input
              id="emi-months"
              type="number"
              min={6}
              max={180}
              step={1}
              value={months}
              onChange={(e) => setMonths(Math.max(1, Math.min(240, Number(e.target.value))))}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
            />
            <input
              type="range"
              aria-label="Repayment tenure in months slider"
              min={6}
              max={120}
              step={6}
              value={Math.min(months, 120)}
              onChange={(e) => setMonths(Number(e.target.value))}
              className="w-full mt-2.5 accent-[#1B4FD8]"
            />
            <div className="flex justify-between text-[11px] text-slate-500 font-mono-num">
              <span>6 months</span>
              <span>120 months (10 yrs)</span>
            </div>
          </div>
        </section>

        {/* Results Panel */}
        <section className="lg:col-span-7 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <div>
                <p className="text-xs font-medium text-slate-500">Estimated Monthly EMI</p>
                <p className="text-4xl font-bold text-[#0B192C] font-mono-num mt-1">
                  {formatINR(result.monthlyEmi)}
                </p>
              </div>
              <Calculator className="w-8 h-8 text-[#0D9488]" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <p className="text-xs text-slate-500">Principal Loan Amount</p>
                <p className="mt-1 text-lg font-bold text-slate-900 font-mono-num">
                  {formatINR(result.principal)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Total Interest Payable</p>
                <p className="mt-1 text-lg font-bold text-[#0D9488] font-mono-num">
                  {formatINR(result.totalInterest)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Total Repayment</p>
                <p className="mt-1 text-lg font-bold text-[#1B4FD8] font-mono-num">
                  {formatINR(result.totalRepayment)}
                </p>
              </div>
            </div>

            {/* Principal vs Interest Visual Proportion Bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>
                  Principal Share: <strong className="font-mono-num text-slate-900">{principalShare}%</strong>
                </span>
                <span>
                  Interest Share: <strong className="font-mono-num text-[#0D9488]">{interestShare}%</strong>
                </span>
              </div>
              <div className="h-3 w-full rounded-full overflow-hidden bg-slate-100 flex">
                <div
                  className="bg-[#0B192C] h-full transition-all"
                  style={{ width: `${principalShare}%` }}
                />
                <div
                  className="bg-[#0D9488] h-full transition-all"
                  style={{ width: `${interestShare}%` }}
                />
              </div>
            </div>
          </div>

          {/* Year-by-Year Amortization Schedule */}
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <button
              type="button"
              onClick={() => setShowSchedule((v) => !v)}
              className="w-full flex items-center justify-between text-left cursor-pointer"
            >
              <div>
                <h2 className="text-base font-bold text-[#0B192C]">Year-by-Year Amortization Breakdown</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Annual principal reduction, interest component, and closing balance
                </p>
              </div>
              {showSchedule ? (
                <ChevronUp className="w-5 h-5 text-slate-500" />
              ) : (
                <ChevronDown className="w-5 h-5 text-slate-500" />
              )}
            </button>

            {showSchedule && (
              <div className="mt-4 pt-4 border-t border-slate-200 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 pr-4 font-semibold">Year</th>
                      <th className="py-2.5 pr-4 font-semibold text-right">Principal Paid</th>
                      <th className="py-2.5 pr-4 font-semibold text-right">Interest Paid</th>
                      <th className="py-2.5 font-semibold text-right">Closing Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono-num">
                    {result.yearlySchedule.map((row) => (
                      <tr key={row.year} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-4 font-medium text-slate-800">Year {row.year}</td>
                        <td className="py-2.5 pr-4 text-right text-slate-900">
                          {formatINR(row.principalPaid)}
                        </td>
                        <td className="py-2.5 pr-4 text-right text-[#0D9488]">
                          {formatINR(row.interestPaid)}
                        </td>
                        <td className="py-2.5 text-right text-slate-700">
                          {formatINR(row.closingBalance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Mandatory Estimate Disclaimer */}
          <div className="p-4 rounded-xl bg-white border border-slate-200 flex items-start gap-3 text-xs text-slate-600 leading-relaxed">
            <Info className="w-4 h-4 text-[#1B4FD8] shrink-0 mt-0.5" />
            <p>
              <strong>Estimate Disclaimer:</strong> This EMI figure is an illustrative mathematical
              estimate based on a standard reducing-balance schedule. Actual repayment instalments,
              moratorium periods, margin-money subsidies (such as PMEGP or Karnataka Udyogini),
              processing charges, and interest rates depend on the sanctioning bank, State Channelizing
              Agency, and active government scheme guidelines.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};
