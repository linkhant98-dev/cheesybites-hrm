import React from 'react';
import { Printer, X } from 'lucide-react';
import { formatMmk } from '../api/client';

export default function PayslipModal({ payslip, onClose }) {
  if (!payslip) return null;
  const { line, kpi_items = [] } = payslip;
  const totalLeaves = Number(line.leave_days_1 || 0) + Number(line.leave_days_2 || 0);
  const monthLabel = `${line.period_year}-${String(line.period_month).padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 p-4">
      <div className="w-full max-w-2xl rounded-xl border border-stone-200 bg-white shadow-xl">
        <div className="no-print flex items-center justify-between border-b border-stone-200 px-6 py-4">
          <h2 className="text-base font-medium text-stone-900">Employee payslip</h2>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-amber-700"
            >
              <Printer className="h-4 w-4" strokeWidth={1.5} />
              Print / Save PDF
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-2 text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-800"
              aria-label="Close"
            >
              <X className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        <div className="space-y-6 p-6 text-sm">
          <div className="flex items-start justify-between border-b border-stone-200 pb-4">
            <div>
              <p className="text-lg font-semibold text-stone-900">Cheesy Bites Co., Ltd.</p>
              <p className="text-stone-600">ကုမ္ပဏီအမည်: Cheesy Bites</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-stone-500">Pay period (လ)</p>
              <p className="font-mono text-base font-medium text-stone-900">{monthLabel}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 rounded-lg bg-stone-50 p-4">
            <div className="space-y-1">
              <p className="text-xs text-stone-500">ဝန်ထမ်းအမည် (Employee)</p>
              <p className="font-medium text-stone-900">{line.full_name} ({line.employee_code})</p>
              <p className="text-xs text-stone-600">{line.position_title} · {line.branch_code || 'HQ'}</p>
            </div>
            <div className="grid grid-cols-2 gap-2 text-right tabular-nums">
              <div>
                <p className="text-xs text-stone-500">Work days</p>
                <p className="font-medium text-stone-900">{line.working_days}</p>
              </div>
              <div>
                <p className="text-xs text-stone-500">ခွင့်ရက် (Leave)</p>
                <p className="font-medium text-stone-900">{totalLeaves} ရက်</p>
              </div>
              <div>
                <p className="text-xs text-stone-500">Late (1–15 / 16–31)</p>
                <p className="font-medium text-stone-900">{line.late_times_1} / {line.late_times_2}</p>
              </div>
              <div>
                <p className="text-xs text-stone-500">OT hrs / Sun OT</p>
                <p className="font-medium text-stone-900">{Number(line.ot_hours).toFixed(2)}h / {line.sunday_ot_days}d</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <h3 className="mb-2 border-b border-stone-200 pb-1.5 text-xs font-medium text-stone-500">
                Earnings (ဝင်ငွေများ)
              </h3>
              <dl className="space-y-2 tabular-nums">
                <Row label="အခြေခံလစာ (Earned Basic)" value={line.earned_basic} />
                <Row label="ရက်မှန်ကြေး (No-Leave Incentive)" value={line.no_leave_incentive_pay} />
                <Row label="အချိန်မှန်ကြေး (On-Time Incentive)" value={line.on_time_incentive_pay} />
                <Row label={`အချိန်ပိုလုပ်ခ (${line.ot_multiplier}x OT)`} value={line.hourly_ot_pay} />
                <Row label="နားရက် OT (1.5x Sunday OT)" value={line.sunday_ot_pay} />
                {Number(line.sales_bonus_pay) > 0 && (
                  <Row label="Sales Bonus" value={line.sales_bonus_pay} />
                )}
                {kpi_items.map((k) => (
                  <Row
                    key={k.id}
                    label={`${k.title_en} (${Math.round(Number(k.score_pct) * 100)}%)`}
                    value={k.payout_amount}
                  />
                ))}
                {Number(line.quarterly_bonus_pay) > 0 && (
                  <Row label="Quarterly Performance Bonus" value={line.quarterly_bonus_pay} />
                )}
              </dl>
            </div>

            <div>
              <h3 className="mb-2 border-b border-stone-200 pb-1.5 text-xs font-medium text-stone-500">
                Deductions (ဖြတ်တောက်မှုများ)
              </h3>
              <dl className="space-y-2 tabular-nums">
                <Row label="ခွင့်ရက်ဖြတ်တောက်မှု (Leave — info)" value={line.leave_deduction} muted />
                <Row label="နောက်ကျမိနစ်ဖြတ်တောက်မှု (Late Mins)" value={line.late_mins_deduction} />
                <Row label="ကြိုတင်ထုတ်ငွေ (Advance Salary)" value={line.advance_salary} />
                {Number(line.other_deductions) > 0 && (
                  <Row label="Other Deductions" value={line.other_deductions} />
                )}
              </dl>

              <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50/70 p-4 tabular-nums">
                <div className="flex items-center justify-between text-xs text-stone-600">
                  <span>Gross pay</span>
                  <span>{formatMmk(line.gross_pay)} MMK</span>
                </div>
                <div className="mt-1 flex items-center justify-between text-xs text-stone-600">
                  <span>Total deductions</span>
                  <span>-{formatMmk(line.total_deductions)} MMK</span>
                </div>
                <div className="mt-3 flex items-baseline justify-between border-t border-amber-200 pt-3">
                  <span className="font-medium text-stone-900">Net Salary (အသားတင်လစာ)</span>
                  <span className="font-mono text-lg font-semibold text-stone-900">
                    {formatMmk(line.net_salary)} MMK
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, muted = false }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${muted ? 'text-stone-400' : 'text-stone-800'}`}>
      <dt className="truncate">{label}</dt>
      <dd className="shrink-0 font-mono">{formatMmk(value)}</dd>
    </div>
  );
}
