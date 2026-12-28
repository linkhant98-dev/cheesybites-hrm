import React from 'react';
import { Printer, X } from 'lucide-react';
import { calcLine, fmt } from '../data/seedData';

export default function PayslipModal({ emp, period, adjustments, onClose }) {
  if (!emp || !period) return null;
  const c = calcLine(emp, adjustments);
  const totalLeaves = emp.att.leave1 + emp.att.leave2;
  const totalLates = emp.att.late1 + emp.att.late2;
  const statusRemarkMy = `${totalLates > 0 ? `နောက်ကျရက်-${totalLates}ရက်` : 'နောက်ကျရက်မရှိပါ'} / ${totalLeaves > 0 ? `ခွင့်ရက်-${totalLeaves}ရက်` : 'ခွင့်ရက်မရှိပါ'}`;
  const addItems = c.empAdjs.filter((a) => a.type === 'ADDITION');
  const dedItems = c.empAdjs.filter((a) => a.type === 'DEDUCTION');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-stone-900/40 p-4">
      <div className="my-auto w-full max-w-4xl rounded-xl border border-stone-200 bg-white shadow-xl">
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 px-6 py-4">
          <h2 className="text-base font-medium text-[#38241B]">Cheesy Bites payslip</h2>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="cb-btn-primary inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors"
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

        <div className="p-6 text-xs text-stone-900">
          <div className="rounded-lg border border-stone-300 bg-white p-5">
            <div className="flex items-start justify-between rounded-t-lg border-b-2 border-[#38241B] bg-[#FFF5D6]/70 px-3 py-3">
              <div className="flex items-center gap-3">
                <img src="/logo.png" alt="Cheesy Bites" className="h-10 w-auto max-w-[150px] object-contain" />
                <div>
                  <p className="font-brand text-base font-semibold tracking-wide text-[#38241B]">Cheesy Bites Co., Ltd. · PAYSLIP</p>
                  <p className="mt-0.5 text-xs font-medium text-[#38241B]/80">ကုမ္ပဏီအမည်: Cheesy Bites · Food For Everyone</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-stone-600">လ : <span className="font-mono font-semibold text-[#38241B]">{period.label} ({period.key})</span></p>
                <p className="mt-0.5 font-mono text-stone-600">Emp ID: {emp.empIdCode} ({emp.code}) · {emp.branch}</p>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-4 border-b border-stone-200 pb-3 sm:grid-cols-2">
              <table className="w-full text-xs">
                <tbody>
                  <tr><td className="w-28 py-0.5 text-stone-500">ဝန်ထမ်းအမှတ်</td><td className="w-3">:</td><td className="font-mono font-semibold text-[#38241B]">{emp.empIdCode}</td></tr>
                  <tr><td className="py-0.5 text-stone-500">ဝန်ထမ်းအမည်</td><td>:</td><td className="font-medium text-[#38241B]">{emp.name}</td></tr>
                  <tr><td className="py-0.5 text-stone-500">ရာထူး / ဌာန</td><td>:</td><td className="text-stone-800">{emp.position} · {emp.dept}</td></tr>
                </tbody>
              </table>
              <table className="w-full text-xs tabular-nums">
                <tbody>
                  <tr><td className="py-0.5 text-stone-500">ခွင့်နှင့်ပျက်ကွက်မှု</td><td className="w-3">:</td><td className="text-right font-mono">{totalLeaves} ရက်</td></tr>
                  <tr><td className="py-0.5 text-stone-500">ခွင့်ရက် ဖြတ်တောက်မှု့</td><td>:</td><td className="text-right font-mono">{fmt(c.leaveDed)} MMK</td></tr>
                  <tr><td className="py-0.5 text-stone-500">အလုပ်ဆင်းရက် (Working Days)</td><td>:</td><td className="text-right font-mono">{emp.att.workDays} ရက်</td></tr>
                </tbody>
              </table>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-12">
              <div className="md:col-span-7">
                <table className="w-full border-collapse border border-stone-300 text-xs tabular-nums">
                  <thead className="bg-stone-100 text-stone-700">
                    <tr>
                      <th className="border border-stone-300 px-2 py-1.5 text-left">Salary (ဝင်ငွေအသေးစိတ်)</th>
                      <th className="border border-stone-300 px-2 py-1.5 text-right">Perf %</th>
                      <th className="border border-stone-300 px-2 py-1.5 text-right">Bonus Cap</th>
                      <th className="border border-stone-300 px-2 py-1.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-stone-300 px-2 py-1.5 font-medium">အခြေခံလစာ (Basic Salary)</td>
                      <td className="border border-stone-300 px-2 py-1.5 text-right">—</td>
                      <td className="border border-stone-300 px-2 py-1.5 text-right">—</td>
                      <td className="border border-stone-300 px-2 py-1.5 text-right font-mono">{fmt(emp.basic)}</td>
                    </tr>
                    {c.kpiBreakdown.map((k, idx) => (
                      <tr key={idx}>
                        <td className="border border-stone-300 px-2 py-1.5">{k.titleMy || k.title}</td>
                        <td className="border border-stone-300 px-2 py-1.5 text-right font-mono">{k.pct}%</td>
                        <td className="border border-stone-300 px-2 py-1.5 text-right font-mono">{fmt(k.max)}</td>
                        <td className="border border-stone-300 px-2 py-1.5 text-right font-mono">{fmt(k.payout)}</td>
                      </tr>
                    ))}
                    {c.salesPay > 0 && (
                      <tr>
                        <td className="border border-stone-300 px-2 py-1.5">Sale Bonus (အရောင်းဘောနပ်စ်)</td>
                        <td className="border border-stone-300 px-2 py-1.5 text-right font-mono">+{(c.salesPct * 100).toFixed(1)}%</td>
                        <td className="border border-stone-300 px-2 py-1.5 text-right font-mono">{fmt(emp.salesBase)}</td>
                        <td className="border border-stone-300 px-2 py-1.5 text-right font-mono">{fmt(c.salesPay)}</td>
                      </tr>
                    )}
                    <tr>
                      <td className="border border-stone-300 px-2 py-1.5">မိမိနားရက်ဆင်းရသော OT*1.5ဆ ({emp.att.sunDays} ရက်)</td>
                      <td className="border border-stone-300 px-2 py-1.5 text-right">1.5x</td>
                      <td className="border border-stone-300 px-2 py-1.5 text-right">—</td>
                      <td className="border border-stone-300 px-2 py-1.5 text-right font-mono">{fmt(c.sunOtPay)}</td>
                    </tr>
                    <tr>
                      <td className="border border-stone-300 px-2 py-1.5">အလုပ်ချိန်မတိုင်ခင်/ပြီး OT*{emp.otMult}ဆ ({Number(emp.att.otHours).toFixed(2)} နာရီ)</td>
                      <td className="border border-stone-300 px-2 py-1.5 text-right">{emp.otMult}x</td>
                      <td className="border border-stone-300 px-2 py-1.5 text-right">—</td>
                      <td className="border border-stone-300 px-2 py-1.5 text-right font-mono">{fmt(c.hourlyOtPay)}</td>
                    </tr>
                    {addItems.map((a) => (
                      <tr key={a.id} className="bg-emerald-50/40">
                        <td className="border border-stone-300 px-2 py-1.5">Adjustment (+): {a.category}{a.remark ? ` — ${a.remark}` : ''}</td>
                        <td className="border border-stone-300 px-2 py-1.5 text-right">—</td>
                        <td className="border border-stone-300 px-2 py-1.5 text-right">—</td>
                        <td className="border border-stone-300 px-2 py-1.5 text-right font-mono">{fmt(a.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="md:col-span-5">
                <table className="w-full border-collapse border border-stone-300 text-xs tabular-nums">
                  <thead className="bg-stone-100 text-stone-700">
                    <tr>
                      <th className="border border-stone-300 px-2 py-1.5 text-left">Incentives / Deductions</th>
                      <th className="border border-stone-300 px-2 py-1.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-stone-300 px-2 py-1.5">
                        <p>အချိန်မှန်ကြေး-{fmt(emp.onTimeBase)} (နောက်မကျပါက)</p>
                        <p className="text-[11px] text-stone-500">{statusRemarkMy}</p>
                      </td>
                      <td className="border border-stone-300 px-2 py-1.5 text-right font-mono">{fmt(c.onTimePay)}</td>
                    </tr>
                    <tr>
                      <td className="border border-stone-300 px-2 py-1.5">
                        <p>ရက်မှန်ကြေး-{fmt(emp.noLeaveBase)} (ခွင့်မရှိပါက)</p>
                        <p className="text-[11px] text-stone-500">{statusRemarkMy}</p>
                      </td>
                      <td className="border border-stone-300 px-2 py-1.5 text-right font-mono">{fmt(c.noLeavePay)}</td>
                    </tr>
                    <tr><td className="border border-stone-300 px-2 py-1.5">ကြိုတင်ထုတ်ငွေ (Advance Salary)</td><td className="border border-stone-300 px-2 py-1.5 text-right font-mono text-[#E53935]">{fmt(c.advance)}</td></tr>
                    <tr><td className="border border-stone-300 px-2 py-1.5">ခွင့်ရက်ဖြတ်တောက်မှု့ (Leave Deduction)</td><td className="border border-stone-300 px-2 py-1.5 text-right font-mono text-[#E53935]">{fmt(c.leaveDed)}</td></tr>
                    <tr><td className="border border-stone-300 px-2 py-1.5">နောက်ကျမိနစ်ဖြတ်တောက်မှု့ (Late Mins)</td><td className="border border-stone-300 px-2 py-1.5 text-right font-mono text-[#E53935]">{fmt(c.lateDed)}</td></tr>
                    {dedItems.map((d) => (
                      <tr key={d.id} className="bg-red-50/40">
                        <td className="border border-stone-300 px-2 py-1.5">Adjustment (-): {d.category}{d.remark ? ` — ${d.remark}` : ''}</td>
                        <td className="border border-stone-300 px-2 py-1.5 text-right font-mono text-[#E53935]">{fmt(d.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 border-t-2 border-[#38241B] pt-3 sm:grid-cols-3 tabular-nums">
              <div className="rounded border border-stone-200 bg-stone-50 px-3 py-2">
                <p className="text-[11px] text-stone-500">Total Earnings (စုစုပေါင်းဝင်ငွေ)</p>
                <p className="font-mono text-sm font-semibold text-[#38241B]">{fmt(c.gross + c.leaveDed)} MMK</p>
              </div>
              <div className="rounded border border-stone-200 bg-stone-50 px-3 py-2">
                <p className="text-[11px] text-stone-500">Total Deduction (စုစုပေါင်းဖြတ်တောက်မှု့)</p>
                <p className="font-mono text-sm font-semibold text-[#E53935]">{fmt(c.totalDed + c.leaveDed)} MMK</p>
              </div>
              <div className="cb-card-highlight rounded border px-3 py-2">
                <p className="text-[11px] text-[#38241B]">Net Salary (အသားတင်လက်ကျန်ငွေ)</p>
                <p className="font-mono text-base font-semibold text-[#38241B]">{fmt(c.net)} MMK</p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-10 pt-4 text-[11px] text-stone-500">
              <div className="border-t border-stone-400 pt-1">Prepared & Approved by (Cheesy Bites HR/Finance)</div>
              <div className="border-t border-stone-400 pt-1">Received by ({emp.empIdCode} · {emp.name})</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
