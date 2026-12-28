import React from 'react';
import {
  Wallet,
  TrendingUp,
  Clock,
  Award,
  CheckCircle2,
  AlertCircle,
  Building2,
  Users,
  Flame,
  Printer,
  ArrowRight,
  Banknote,
  Sparkles
} from 'lucide-react';
import { fmt, round2 } from '../data/seedData';

const BRANCH_COLORS = {
  HQ: { soft: 'bg-amber-100 text-[#38241B] border-amber-300', hex: '#38241B' },
  TW: { soft: 'bg-orange-100 text-orange-900 border-orange-300', hex: '#F59E0B' },
  MNG: { soft: 'bg-emerald-100 text-emerald-900 border-emerald-300', hex: '#10B981' },
  YMG: { soft: 'bg-sky-100 text-sky-900 border-sky-300', hex: '#0EA5E9' },
  BTT: { soft: 'bg-red-100 text-red-900 border-red-300', hex: '#E53935' }
};

function getBranchStyle(branch) {
  return BRANCH_COLORS[branch] || { soft: 'bg-[#FFF5D6] text-[#38241B] border-amber-300', hex: '#FFC928' };
}

function DonutChart({ segments, centerValue, centerLabel }) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  return (
    <div className="relative flex items-center justify-center">
      <svg viewBox="0 0 148 148" className="h-44 w-44 -rotate-90">
        <circle cx="74" cy="74" r={radius} fill="none" stroke="#FEF3C7" strokeWidth="18" />
        {total > 0 &&
          segments.map((seg) => {
            if (seg.value <= 0) return null;
            const frac = seg.value / total;
            const dash = frac * circumference;
            const offset = -cumulative * circumference;
            cumulative += frac;
            return (
              <circle
                key={seg.label}
                cx="74"
                cy="74"
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth="18"
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={offset}
              />
            );
          })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">{centerLabel}</span>
        <span className="font-mono text-sm font-bold text-[#38241B] mt-0.5">{centerValue}</span>
      </div>
    </div>
  );
}

export default function AnalysisDashboard({
  activePeriod,
  scopedEmployees,
  calculatedRows,
  totals,
  branchSummary,
  onNavigate,
  onOpenPayslip,
  onRunPayroll,
  canRunPayroll
}) {
  const totalOtHours = round2(scopedEmployees.reduce((s, e) => s + (Number(e.att?.otHours) || 0), 0));
  const totalSunDays = scopedEmployees.reduce((s, e) => s + (Number(e.att?.sunDays) || 0), 0);
  const totalLates = scopedEmployees.reduce((s, e) => s + (Number(e.att?.late1) || 0) + (Number(e.att?.late2) || 0), 0);
  const totalLeaves = scopedEmployees.reduce((s, e) => s + (Number(e.att?.leave1) || 0) + (Number(e.att?.leave2) || 0), 0);
  const avgNet = scopedEmployees.length > 0 ? totals.net / scopedEmployees.length : 0;
  const paidPct = scopedEmployees.length > 0 ? Math.round((totals.paidCount / scopedEmployees.length) * 100) : 0;

  const allKpis = scopedEmployees.flatMap((e) => e.kpis || []);
  const avgKpiPct = allKpis.length > 0 ? Math.round(allKpis.reduce((s, k) => s + (Number(k.pct) || 0), 0) / allKpis.length) : 0;

  const deptMap = {};
  calculatedRows.forEach(({ emp, calc }) => {
    if (!deptMap[emp.dept]) deptMap[emp.dept] = { dept: emp.dept, staff: 0, net: 0, ot: 0, kpi: 0 };
    deptMap[emp.dept].staff += 1;
    deptMap[emp.dept].net += calc.net;
    deptMap[emp.dept].ot += calc.totalOtPay;
    deptMap[emp.dept].kpi += calc.skillPay;
  });
  const deptSummary = Object.values(deptMap).sort((a, b) => b.net - a.net);

  const salesRows = calculatedRows
    .filter(({ emp }) => emp.sales && emp.sales.target > 0)
    .sort((a, b) => b.calc.salesPct - a.calc.salesPct);

  const otRows = calculatedRows
    .filter(({ calc }) => calc.totalOtPay > 0)
    .sort((a, b) => b.calc.totalOtPay - a.calc.totalOtPay)
    .slice(0, 6);

  const donutSegments = [
    { label: 'Earned Basic', value: totals.basic, color: '#38241B' },
    { label: 'KPI Bonuses', value: totals.kpi, color: '#F59E0B' },
    { label: 'Overtime (OT)', value: totals.ot, color: '#EA580C' },
    { label: 'Attendance Incentives', value: totals.incentives, color: '#0EA5E9' },
    { label: 'Sales Bonus', value: totals.sales, color: '#10B981' },
    { label: 'Manual Additions', value: totals.adjAdd, color: '#FFC928' }
  ];

  const punchCount = Object.values(activePeriod.punches || {}).reduce(
    (s, days) => s + Object.values(days || {}).reduce((ds, arr) => ds + arr.length, 0),
    0
  );

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-amber-300 bg-gradient-to-r from-[#38241B] via-[#4A3024] to-[#5C3B2B] p-5 sm:p-6 text-white shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FFC928] px-2.5 py-0.5 text-[11px] font-bold text-[#38241B]">
                <Sparkles className="h-3 w-3" /> {activePeriod.label} Payroll Overview
              </span>
              <span className="rounded-full bg-white/15 border border-white/20 px-2.5 py-0.5 text-[11px] font-medium text-amber-100">
                Status: {activePeriod.status}
              </span>
            </div>
            <h2 className="mt-2.5 font-brand text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {fmt(totals.net)} <span className="text-base font-medium text-[#FFC928]">MMK Net Payable</span>
            </h2>
            <p className="mt-1 text-xs text-amber-100/85">
              {scopedEmployees.length} employees across {branchSummary.length} branches · Avg Net {fmt(avgNet)} MMK/staff · {punchCount} biometric punches logged
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-2.5 min-w-[190px]">
              <div className="flex items-center justify-between text-[11px] text-amber-100 mb-1.5">
                <span>Disbursement Progress</span>
                <span className="font-mono font-bold text-[#FFC928]">{paidPct}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-white/20 overflow-hidden">
                <div className="h-full rounded-full bg-[#FFC928] transition-all" style={{ width: `${paidPct}%` }} />
              </div>
              <p className="mt-1 text-[10px] text-amber-100/75">{totals.paidCount} of {scopedEmployees.length} staff marked paid</p>
            </div>
            <div className="flex gap-2">
              {canRunPayroll && (
                <button onClick={onRunPayroll} className="rounded-xl bg-[#FFC928] hover:bg-[#F5BC18] px-4 py-2.5 text-xs font-bold text-[#38241B] shadow-sm">
                  Run Snapshot
                </button>
              )}
              <button onClick={() => onNavigate('payroll')} className="inline-flex items-center gap-1 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 px-4 py-2.5 text-xs font-semibold text-white">
                Salary Sheet <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <div className="rounded-xl border border-amber-200 bg-white p-4 shadow-sm border-l-4 border-l-[#FFC928]">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-stone-500">Gross Earnings</p>
            <span className="rounded-lg bg-[#FFF5D6] p-1.5 text-[#38241B]"><Wallet className="h-4 w-4" /></span>
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#38241B]">{fmt(totals.gross)} <span className="text-xs font-normal text-stone-500">MMK</span></p>
          <p className="mt-1 text-[11px] text-stone-500">Earned Basic: <span className="font-mono font-semibold text-[#38241B]">{fmt(totals.basic)}</span></p>
        </div>

        <div className="rounded-xl border border-orange-200 bg-white p-4 shadow-sm border-l-4 border-l-[#EA580C]">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-stone-500">Overtime Payout</p>
            <span className="rounded-lg bg-orange-50 p-1.5 text-[#EA580C]"><Clock className="h-4 w-4" /></span>
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#38241B]">{fmt(totals.ot)} <span className="text-xs font-normal text-stone-500">MMK</span></p>
          <p className="mt-1 text-[11px] text-stone-500"><span className="font-mono font-semibold text-[#EA580C]">{totalOtHours} hrs</span> hourly OT · <span className="font-mono font-semibold">{totalSunDays}</span> Sunday OT days</p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-white p-4 shadow-sm border-l-4 border-l-[#10B981]">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-stone-500">Sales &amp; KPI Bonuses</p>
            <span className="rounded-lg bg-emerald-50 p-1.5 text-[#10B981]"><Award className="h-4 w-4" /></span>
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#38241B]">{fmt(totals.sales + totals.kpi)} <span className="text-xs font-normal text-stone-500">MMK</span></p>
          <p className="mt-1 text-[11px] text-stone-500">Sales <span className="font-mono font-semibold text-emerald-700">{fmt(totals.sales)}</span> · KPI <span className="font-mono font-semibold">{fmt(totals.kpi)}</span> (Avg {avgKpiPct}%)</p>
        </div>

        <div className="rounded-xl border border-sky-200 bg-white p-4 shadow-sm border-l-4 border-l-[#0EA5E9]">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-stone-500">Attendance Incentives</p>
            <span className="rounded-lg bg-sky-50 p-1.5 text-[#0EA5E9]"><CheckCircle2 className="h-4 w-4" /></span>
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#38241B]">{fmt(totals.incentives)} <span className="text-xs font-normal text-stone-500">MMK</span></p>
          <p className="mt-1 text-[11px] text-stone-500">No-Leave &amp; On-Time rewards · {totalLates} late / {totalLeaves} leave days</p>
        </div>

        <div className="rounded-xl border border-red-200 bg-white p-4 shadow-sm border-l-4 border-l-[#E53935]">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-stone-500">Total Deductions</p>
            <span className="rounded-lg bg-red-50 p-1.5 text-[#E53935]"><AlertCircle className="h-4 w-4" /></span>
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#E53935]">{fmt(totals.ded)} <span className="text-xs font-normal text-stone-500">MMK</span></p>
          <p className="mt-1 text-[11px] text-stone-500">Salary advances, late minutes &amp; manual deductions</p>
        </div>

        <div className="rounded-xl border border-amber-300 bg-[#FFF5D6]/70 p-4 shadow-sm border-l-4 border-l-[#38241B]">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#38241B]">Avg Net per Employee</p>
            <span className="rounded-lg bg-white p-1.5 text-[#38241B]"><Banknote className="h-4 w-4" /></span>
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#38241B]">{fmt(avgNet)} <span className="text-xs font-normal text-[#38241B]/70">MMK</span></p>
          <p className="mt-1 text-[11px] text-[#38241B]/75">{activePeriod.runs?.length || 0} saved payroll snapshot(s) in {activePeriod.label}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#38241B]">Payroll Cost Composition</h3>
              <p className="text-[11px] text-stone-500">Share of gross earnings by component</p>
            </div>
            <span className="rounded-full bg-[#FFF5D6] border border-amber-200 px-2.5 py-0.5 text-[10px] font-semibold text-[#38241B]">Gross Mix</span>
          </div>
          <div className="flex flex-col sm:flex-row items-center gap-5">
            <DonutChart segments={donutSegments} centerValue={`${fmt(totals.gross)}`} centerLabel="Gross MMK" />
            <div className="flex-1 w-full space-y-2 text-xs">
              {donutSegments.map((seg) => {
                const pct = totals.gross > 0 ? ((seg.value / totals.gross) * 100).toFixed(1) : '0.0';
                return (
                  <div key={seg.label} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: seg.color }} />
                      <span className="truncate text-stone-700">{seg.label}</span>
                    </div>
                    <span className="font-mono font-semibold text-[#38241B] shrink-0">{pct}%</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#38241B]">Branch Payroll &amp; Bonus Distribution</h3>
              <p className="text-[11px] text-stone-500">Basic vs. OT &amp; Bonuses across branches</p>
            </div>
            <button onClick={() => onNavigate('reports')} className="text-xs font-semibold text-[#F59E0B] hover:underline">Branch Report →</button>
          </div>
          <div className="space-y-3.5">
            {branchSummary.map((b) => {
              const sharePct = totals.net > 0 ? Math.round((b.net / totals.net) * 100) : 0;
              const maxBranchNet = Math.max(1, ...branchSummary.map((x) => x.net));
              const barWidth = Math.max(8, Math.round((b.net / maxBranchNet) * 100));
              const basicShare = b.gross > 0 ? Math.round((b.basic / b.gross) * 100) : 60;
              const style = getBranchStyle(b.branch);
              return (
                <div key={b.branch} className="rounded-xl border border-stone-100 bg-[#FFFDF7] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${style.soft}`}>{b.branch}</span>
                      <span className="text-stone-500">{b.staff} staff</span>
                    </div>
                    <div className="font-mono">
                      <span className="font-bold text-[#38241B]">{fmt(b.net)} MMK</span>
                      <span className="ml-1.5 text-stone-500">({sharePct}%)</span>
                    </div>
                  </div>
                  <div className="h-3 w-full rounded-full bg-amber-100/80 overflow-hidden">
                    <div className="h-full flex rounded-full overflow-hidden" style={{ width: `${barWidth}%` }}>
                      <div className="h-full bg-[#38241B]" style={{ width: `${basicShare}%` }} />
                      <div className="h-full bg-[#FFC928]" style={{ width: `${100 - basicShare}%` }} />
                    </div>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-3 text-[10px] text-stone-500 font-mono">
                    <span>Basic: {fmt(b.basic)}</span><span>OT: {fmt(b.ot)}</span><span>Sales: {fmt(b.sales)}</span><span>KPI: {fmt(b.kpi)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-emerald-100 p-1.5 text-emerald-700"><TrendingUp className="h-4 w-4" /></span>
              <div>
                <h3 className="text-sm font-bold text-[#38241B]">Outlet Sales Target vs. Actual</h3>
                <p className="text-[11px] text-stone-500">Over-target achievement driving sales bonuses</p>
              </div>
            </div>
            <button onClick={() => onNavigate('inputs')} className="text-xs font-semibold text-emerald-700 hover:underline">Edit KPI &amp; Sales →</button>
          </div>
          {salesRows.length === 0 ? (
            <p className="text-xs text-stone-500 py-6 text-center">No outlet sales targets in current scope.</p>
          ) : (
            <div className="space-y-3.5">
              {salesRows.map(({ emp, calc }) => {
                const ratio = emp.sales.target > 0 ? Math.round((emp.sales.actual / emp.sales.target) * 100) : 0;
                const cappedWidth = Math.min(100, Math.max(8, Math.round((ratio / 250) * 100)));
                return (
                  <div key={emp.id} className="rounded-xl border border-emerald-100 bg-emerald-50/30 p-3">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-[#38241B]">{emp.branch} · {emp.name} <span className="font-mono text-stone-400">({emp.empIdCode})</span></span>
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-800">{ratio}% of Target</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-emerald-100 overflow-hidden my-1.5">
                      <div className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-[#059669]" style={{ width: `${cappedWidth}%` }} />
                    </div>
                    <div className="flex justify-between text-[11px] font-mono text-stone-600">
                      <span>Actual {fmt(emp.sales.actual)} / Target {fmt(emp.sales.target)}</span>
                      <span className="font-bold text-emerald-700">+{fmt(calc.salesPay)} MMK</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 space-y-5">
          <div className="rounded-2xl border border-orange-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-orange-100 p-1.5 text-[#EA580C]"><Flame className="h-4 w-4" /></span>
                <div>
                  <h3 className="text-sm font-bold text-[#38241B]">Top Overtime Contributors</h3>
                  <p className="text-[11px] text-stone-500">Hourly OT (2x/3x) + Sunday OT (1.5x)</p>
                </div>
              </div>
              <span className="font-mono text-xs font-bold text-[#EA580C]">{fmt(totals.ot)} MMK</span>
            </div>
            <div className="space-y-2">
              {otRows.map(({ emp, calc }) => {
                const maxOt = Math.max(1, otRows[0]?.calc.totalOtPay || 1);
                const w = Math.max(10, Math.round((calc.totalOtPay / maxOt) * 100));
                return (
                  <div key={emp.id} className="flex items-center gap-3 text-xs">
                    <span className="w-28 truncate font-medium text-[#38241B]">{emp.name}</span>
                    <div className="flex-1 h-2.5 rounded-full bg-orange-100 overflow-hidden">
                      <div className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] to-[#EA580C]" style={{ width: `${w}%` }} />
                    </div>
                    <span className="w-24 text-right font-mono font-semibold text-[#38241B]">{fmt(calc.totalOtPay)}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-3">
              <span className="rounded-lg bg-[#FFF5D6] p-1.5 text-[#38241B]"><Building2 className="h-4 w-4" /></span>
              <div>
                <h3 className="text-sm font-bold text-[#38241B]">Department Cost Summary</h3>
                <p className="text-[11px] text-stone-500">Headcount and net payroll by department</p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {deptSummary.map((d) => (
                <div key={d.dept} className="rounded-xl border border-amber-100 bg-[#FFFDF7] p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#38241B] truncate">{d.dept}</span>
                    <span className="inline-flex items-center gap-1 rounded bg-white border border-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-stone-600"><Users className="h-3 w-3" /> {d.staff}</span>
                  </div>
                  <p className="mt-1.5 font-mono text-sm font-bold text-[#38241B]">{fmt(d.net)} MMK</p>
                  <p className="text-[10px] text-stone-500 font-mono mt-0.5">OT {fmt(d.ot)} · KPI {fmt(d.kpi)}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold text-[#38241B]">Employee Payroll Highlights</h3>
            <p className="text-[11px] text-stone-500">Quick overview with one-click bilingual payslip preview</p>
          </div>
          <button onClick={() => onNavigate('payroll')} className="text-xs font-semibold text-[#F59E0B] hover:underline">View all {scopedEmployees.length} staff →</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs tabular-nums">
            <thead className="bg-[#FFF5D6] text-[#38241B]">
              <tr>
                <th className="px-3 py-2.5 text-left rounded-l-lg">Emp ID</th>
                <th className="px-3 py-2.5 text-left">Employee</th>
                <th className="px-3 py-2.5 text-left">Branch</th>
                <th className="px-3 py-2.5 text-right">Basic</th>
                <th className="px-3 py-2.5 text-right">OT Pay</th>
                <th className="px-3 py-2.5 text-right">Sales + KPI</th>
                <th className="px-3 py-2.5 text-right">Net Salary</th>
                <th className="px-3 py-2.5 text-right rounded-r-lg">Payslip</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {calculatedRows.slice(0, 8).map(({ emp, calc }) => {
                const style = getBranchStyle(emp.branch);
                return (
                  <tr key={emp.id} className="hover:bg-[#FFF5D6]/35 transition-colors">
                    <td className="px-3 py-2.5 font-mono font-bold text-[#38241B]">{emp.empIdCode}</td>
                    <td className="px-3 py-2.5"><p className="font-semibold text-[#38241B]">{emp.name}</p><p className="text-[11px] text-stone-500">{emp.position}</p></td>
                    <td className="px-3 py-2.5"><span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${style.soft}`}>{emp.branch}</span></td>
                    <td className="px-3 py-2.5 text-right font-mono">{fmt(calc.earnedBasic)}</td>
                    <td className="px-3 py-2.5 text-right font-mono text-[#EA580C]">{fmt(calc.totalOtPay)}</td>
                    <td className="px-3 py-2.5 text-right font-mono text-emerald-700">{fmt(calc.salesPay + calc.skillPay)}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold text-[#38241B]">{fmt(calc.net)}</td>
                    <td className="px-3 py-2.5 text-right">
                      <button onClick={() => onOpenPayslip(emp)} className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-[#FFF5D6] px-2.5 py-1 text-[11px] font-semibold text-[#38241B] hover:bg-[#FFC928]">
                        <Printer className="h-3 w-3" /> Payslip
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
