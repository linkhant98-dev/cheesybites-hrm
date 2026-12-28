import React, { useEffect, useState } from 'react';
import {
  Calculator,
  CalendarClock,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  SlidersHorizontal,
  Upload,
  Users,
} from 'lucide-react';
import { api, formatMmk } from './api/client';
import PayslipModal from './components/PayslipModal';

const NAV_ITEMS = [
  { id: 'import', label: 'Timesheet import', icon: Upload },
  { id: 'attendance', label: 'Attendance review', icon: CalendarClock },
  { id: 'inputs', label: 'KPI & sales inputs', icon: SlidersHorizontal },
  { id: 'payroll', label: 'Payroll run', icon: Calculator },
  { id: 'employees', label: 'Employees & rules', icon: Users },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('import');
  const [periods, setPeriods] = useState([]);
  const [periodId, setPeriodId] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [payroll, setPayroll] = useState(null);
  const [monthlyInputs, setMonthlyInputs] = useState({ sales: [], kpis: [], advances: [], adjustments: [] });
  const [importResult, setImportResult] = useState(null);
  const [selectedPayslip, setSelectedPayslip] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    Promise.all([api.getPeriods(), api.getEmployees()])
      .then(([pRes, eRes]) => {
        setPeriods(pRes.periods || []);
        if (pRes.periods?.length) setPeriodId(pRes.periods[0].id);
        setEmployees(eRes.employees || []);
      })
      .catch((err) => setNotice({ type: 'error', text: err.message }));
  }, []);

  useEffect(() => {
    if (!periodId) return;
    api.getAttendance(periodId).then((r) => setAttendance(r.records || [])).catch(() => {});
    api.getMonthlyInputs(periodId).then(setMonthlyInputs).catch(() => {});
    api.getPayroll(periodId).then(setPayroll).catch(() => setPayroll(null));
  }, [periodId]);

  const activePeriod = periods.find((p) => p.id === periodId);

  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file || !periodId) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await api.importTimesheet(periodId, file);
      setImportResult(res);
      const att = await api.getAttendance(periodId);
      setAttendance(att.records || []);
      setNotice({
        type: 'success',
        text: `Imported ${res.totalPunches} punches across ${res.matchedEmployees} matched employees.`,
      });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleCalculatePayroll() {
    if (!periodId) return;
    setBusy(true);
    setNotice(null);
    try {
      await api.calculatePayroll(periodId);
      const data = await api.getPayroll(periodId);
      setPayroll(data);
      const pRes = await api.getPeriods();
      setPeriods(pRes.periods || []);
      setNotice({ type: 'success', text: 'Payroll calculated and saved to PostgreSQL.' });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleApprovePeriod(nextStatus) {
    if (!periodId) return;
    setBusy(true);
    try {
      await api.updatePeriodStatus(periodId, nextStatus);
      const pRes = await api.getPeriods();
      setPeriods(pRes.periods || []);
      setNotice({ type: 'success', text: `Period marked as ${nextStatus}.` });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function openPayslip(lineId) {
    try {
      const data = await api.getPayslip(lineId);
      setSelectedPayslip(data);
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    }
  }

  return (
    <div className="flex min-h-screen bg-stone-50 text-stone-900">
      {/* Sidebar */}
      <aside className="no-print flex w-60 shrink-0 flex-col border-r border-stone-200 bg-white px-4 py-6">
        <div className="mb-8 px-2">
          <div className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            <span className="text-base font-semibold tracking-tight text-stone-900">Cheesy Bites</span>
          </div>
          <p className="mt-1 pl-5 text-xs text-stone-500">Payroll & attendance</p>
        </div>

        <nav className="space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
                  active
                    ? 'bg-stone-100 font-medium text-stone-900'
                    : 'text-stone-600 hover:bg-stone-50 hover:text-stone-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0 text-stone-500" strokeWidth={1.5} />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-auto border-t border-stone-200 pt-4">
          <label className="block px-2 text-xs text-stone-500">Active pay period</label>
          <select
            value={periodId || ''}
            onChange={(e) => setPeriodId(Number(e.target.value))}
            className="mt-1.5 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-sm text-stone-800 focus:border-amber-600 focus:outline-none"
          >
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.period_year}-{String(p.period_month).padStart(2, '0')} ({p.status})
              </option>
            ))}
          </select>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto px-8 py-8">
        <div className="mx-auto max-w-6xl space-y-6">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-5">
            <div>
              <h1 className="text-xl font-semibold text-stone-900">
                {NAV_ITEMS.find((n) => n.id === activeTab)?.label}
              </h1>
              <p className="mt-0.5 text-sm text-stone-500">
                {activePeriod
                  ? `Period ${activePeriod.period_year}-${String(activePeriod.period_month).padStart(2, '0')} · Status: ${activePeriod.status}`
                  : 'Loading pay period'}
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                onClick={handleCalculatePayroll}
                disabled={busy || !periodId}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-amber-700 disabled:opacity-50"
              >
                <Calculator className="h-4 w-4" strokeWidth={1.5} />
                Calculate payroll
              </button>
              {payroll && (
                <a
                  href={api.exportPayrollUrl(periodId)}
                  className="inline-flex items-center gap-2 rounded-lg border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50"
                >
                  <Download className="h-4 w-4" strokeWidth={1.5} />
                  Export Excel
                </a>
              )}
            </div>
          </header>

          {notice && (
            <div
              className={`rounded-lg border px-4 py-3 text-sm ${
                notice.type === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              {notice.text}
            </div>
          )}

          {/* TAB 1: TIMESHEET IMPORT */}
          {activeTab === 'import' && (
            <section className="space-y-6">
              <div className="rounded-xl border border-stone-200 bg-white p-6">
                <div className="flex items-start gap-4">
                  <div className="rounded-lg border border-stone-200 bg-stone-50 p-3">
                    <FileSpreadsheet className="h-5 w-5 text-amber-700" strokeWidth={1.5} />
                  </div>
                  <div className="flex-1">
                    <h2 className="text-base font-medium text-stone-900">
                      Upload ZKTeco fingerprint report (.xls or .xlsx)
                    </h2>
                    <p className="mt-1 text-sm text-stone-600">
                      Select the monthly <span className="font-mono text-xs">1_StandardReport.xls</span> exported from
                      the fingerprint device. The importer reads <span className="font-mono text-xs">Att.log report</span>,
                      splits concatenated timestamps, maps biometric aliases, and calculates late minutes, early OT, and Sunday OT.
                    </p>
                    <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-800 transition-colors hover:bg-stone-50">
                      <Upload className="h-4 w-4" strokeWidth={1.5} />
                      {busy ? 'Importing file...' : 'Choose fingerprint file'}
                      <input
                        type="file"
                        accept=".xls,.xlsx"
                        onChange={handleFileUpload}
                        disabled={busy}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {importResult && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <StatCard label="Date range detected" value={importResult.statDateRange || 'N/A'} />
                  <StatCard label="Matched employees" value={String(importResult.matchedEmployees)} />
                  <StatCard label="Daily punches imported" value={String(importResult.totalPunches)} />
                </div>
              )}

              {importResult?.unmatchedCodes?.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-5">
                  <h3 className="text-sm font-medium text-stone-900">Unmatched biometric machine codes</h3>
                  <p className="mt-1 text-xs text-stone-600">
                    Add these codes in Employees & rules to include them in payroll calculations.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {importResult.unmatchedCodes.map((u) => (
                      <span
                        key={`${u.machine_user_id}-${u.machine_code}`}
                        className="rounded-md border border-amber-200 bg-white px-2.5 py-1 font-mono text-xs text-stone-800"
                      >
                        ID {u.machine_user_id}: {u.machine_code} ({u.punch_days}d)
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* TAB 2: ATTENDANCE REVIEW */}
          {activeTab === 'attendance' && (
            <section className="rounded-xl border border-stone-200 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-stone-200 bg-stone-50 text-xs font-medium text-stone-500">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3">Check in</th>
                      <th className="px-4 py-3">Check out</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Late mins</th>
                      <th className="px-4 py-3 text-right">OT hrs</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 tabular-nums">
                    {attendance.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-stone-500">
                          No attendance logs imported for this period yet. Upload 1_StandardReport.xls first.
                        </td>
                      </tr>
                    ) : (
                      attendance.slice(0, 120).map((row) => (
                        <tr key={row.id} className="hover:bg-stone-50/80">
                          <td className="px-4 py-2.5 font-mono text-xs text-stone-600">
                            {String(row.work_date).slice(0, 10)}
                          </td>
                          <td className="px-4 py-2.5 font-medium text-stone-900">
                            {row.full_name} <span className="text-xs text-stone-400">({row.employee_code})</span>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs">{row.check_in_time || '—'}</td>
                          <td className="px-4 py-2.5 font-mono text-xs">{row.check_out_time || '—'}</td>
                          <td className="px-4 py-2.5">
                            <StatusBadge status={row.status} />
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono">{row.late_minutes}</td>
                          <td className="px-4 py-2.5 text-right font-mono">
                            {(
                              Number(row.early_ot_hours) +
                              Number(row.evening_ot_hours) +
                              Number(row.manual_ot_hours)
                            ).toFixed(2)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* TAB 3: MONTHLY INPUTS (SALES, KPI, ADVANCES) */}
          {activeTab === 'inputs' && (
            <section className="space-y-6">
              <div className="rounded-xl border border-stone-200 bg-white p-6">
                <h2 className="text-base font-medium text-stone-900">Outlet sales targets vs actuals</h2>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-stone-200 text-xs font-medium text-stone-500">
                      <tr>
                        <th className="py-2">Employee</th>
                        <th className="py-2 text-right">Target (MMK)</th>
                        <th className="py-2 text-right">Actual (MMK)</th>
                        <th className="py-2 text-right">Bonus %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 tabular-nums">
                      {monthlyInputs.sales.map((s) => {
                        const emp = employees.find((e) => e.id === s.employee_id);
                        const pct =
                          Number(s.target_amount) > 0
                            ? Math.max(0, (Number(s.actual_amount) / Number(s.target_amount) - 1) * 100)
                            : 0;
                        return (
                          <tr key={s.id}>
                            <td className="py-2.5 font-medium text-stone-900">
                              {emp ? `${emp.full_name} (${emp.branch_code})` : `#${s.employee_id}`}
                            </td>
                            <td className="py-2.5 text-right font-mono">{formatMmk(s.target_amount)}</td>
                            <td className="py-2.5 text-right font-mono">{formatMmk(s.actual_amount)}</td>
                            <td className="py-2.5 text-right font-mono text-emerald-700">+{pct.toFixed(1)}%</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-xl border border-stone-200 bg-white p-6">
                <h2 className="text-base font-medium text-stone-900">Salary advances recorded</h2>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-stone-200 text-xs font-medium text-stone-500">
                      <tr>
                        <th className="py-2">Employee</th>
                        <th className="py-2">Date</th>
                        <th className="py-2">Note</th>
                        <th className="py-2 text-right">Amount (MMK)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 tabular-nums">
                      {monthlyInputs.advances.map((a) => {
                        const emp = employees.find((e) => e.id === a.employee_id);
                        return (
                          <tr key={a.id}>
                            <td className="py-2.5 font-medium text-stone-900">
                              {emp ? emp.full_name : `#${a.employee_id}`}
                            </td>
                            <td className="py-2.5 font-mono text-xs text-stone-600">
                              {String(a.advance_date).slice(0, 10)}
                            </td>
                            <td className="py-2.5 text-stone-600">{a.note || '—'}</td>
                            <td className="py-2.5 text-right font-mono">{formatMmk(a.amount)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* TAB 4: PAYROLL RUN */}
          {activeTab === 'payroll' && (
            <section className="space-y-6">
              {payroll ? (
                <>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                    <StatCard label="Employees" value={String(payroll.run.employee_count)} />
                    <StatCard label="Total gross (MMK)" value={formatMmk(payroll.run.total_gross)} />
                    <StatCard label="Total deductions (MMK)" value={formatMmk(payroll.run.total_deductions)} />
                    <StatCard label="Net payable (MMK)" value={formatMmk(payroll.run.total_net)} accent />
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    {activePeriod?.status === 'CALCULATED' && (
                      <button
                        onClick={() => handleApprovePeriod('APPROVED')}
                        className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-800 hover:bg-stone-50"
                      >
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" strokeWidth={1.5} />
                        Approve payroll
                      </button>
                    )}
                    {activePeriod?.status === 'APPROVED' && (
                      <button
                        onClick={() => handleApprovePeriod('PAID')}
                        className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-800"
                      >
                        <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} />
                        Mark paid
                      </button>
                    )}
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-stone-200 bg-stone-50 text-xs font-medium text-stone-500">
                        <tr>
                          <th className="px-4 py-3">Employee</th>
                          <th className="px-4 py-3 text-right">Basic</th>
                          <th className="px-4 py-3 text-right">Incentives</th>
                          <th className="px-4 py-3 text-right">OT pay</th>
                          <th className="px-4 py-3 text-right">KPI & sales</th>
                          <th className="px-4 py-3 text-right">Deductions</th>
                          <th className="px-4 py-3 text-right">Net salary</th>
                          <th className="px-4 py-3 text-right">Payslip</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 tabular-nums">
                        {payroll.lines.map((l) => (
                          <tr key={l.id} className="hover:bg-stone-50/80">
                            <td className="px-4 py-3">
                              <p className="font-medium text-stone-900">{l.full_name}</p>
                              <p className="text-xs text-stone-500">
                                {l.position_title} · {l.branch_code || 'HQ'}
                              </p>
                            </td>
                            <td className="px-4 py-3 text-right font-mono">{formatMmk(l.earned_basic)}</td>
                            <td className="px-4 py-3 text-right font-mono">
                              {formatMmk(Number(l.no_leave_incentive_pay) + Number(l.on_time_incentive_pay))}
                            </td>
                            <td className="px-4 py-3 text-right font-mono">{formatMmk(l.total_ot_pay)}</td>
                            <td className="px-4 py-3 text-right font-mono">
                              {formatMmk(Number(l.total_skill_bonus_pay) + Number(l.sales_bonus_pay))}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-red-700">
                              {Number(l.total_deductions) > 0 ? `-${formatMmk(l.total_deductions)}` : '0'}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-semibold text-stone-900">
                              {formatMmk(l.net_salary)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                onClick={() => openPayslip(l.id)}
                                className="inline-flex items-center gap-1 rounded-md border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100"
                              >
                                <FileText className="h-3.5 w-3.5" strokeWidth={1.5} />
                                View
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <div className="rounded-xl border border-stone-200 bg-white p-10 text-center">
                  <p className="text-sm text-stone-600">
                    No payroll run has been calculated for this period yet. Click Calculate payroll above to run it.
                  </p>
                </div>
              )}
            </section>
          )}

          {/* TAB 5: EMPLOYEES & RULES */}
          {activeTab === 'employees' && (
            <section className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-stone-200 bg-stone-50 text-xs font-medium text-stone-500">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Full name</th>
                    <th className="px-4 py-3">Position / Branch</th>
                    <th className="px-4 py-3">Shift</th>
                    <th className="px-4 py-3">Machine alias</th>
                    <th className="px-4 py-3 text-right">Basic (MMK)</th>
                    <th className="px-4 py-3 text-right">OT rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 tabular-nums">
                  {employees.map((e) => (
                    <tr key={e.id} className="hover:bg-stone-50/80">
                      <td className="px-4 py-3 font-mono text-xs text-stone-600">{e.employee_code}</td>
                      <td className="px-4 py-3 font-medium text-stone-900">{e.full_name}</td>
                      <td className="px-4 py-3 text-stone-600">
                        {e.position_title} · {e.branch_code || 'HQ'}
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-600">{e.shift_name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-stone-600">
                        {e.biometric_aliases?.map((a) => a.machine_code).join(', ') || '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">{formatMmk(e.basic_salary)}</td>
                      <td className="px-4 py-3 text-right font-mono">{Number(e.ot_multiplier)}x</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </div>
      </main>

      <PayslipModal payslip={selectedPayslip} onClose={() => setSelectedPayslip(null)} />
    </div>
  );
}

function StatCard({ label, value, accent = false }) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white p-5">
      <p className="text-xs text-stone-500">{label}</p>
      <p
        className={`mt-2 font-mono text-xl font-semibold tabular-nums ${
          accent ? 'text-amber-700' : 'text-stone-900'
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function StatusBadge({ status }) {
  const styles = {
    PRESENT: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    LATE: 'bg-amber-50 text-amber-800 border-amber-200',
    SUNDAY_OT: 'bg-sky-50 text-sky-700 border-sky-200',
    LEAVE: 'bg-red-50 text-red-700 border-red-200',
    OFF: 'bg-stone-100 text-stone-600 border-stone-200',
  };
  return (
    <span className={`inline-block rounded-md border px-2 py-0.5 text-xs font-medium ${styles[status] || styles.OFF}`}>
      {status}
    </span>
  );
}
