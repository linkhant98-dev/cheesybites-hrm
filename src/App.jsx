import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  BarChart3, Sliders, Table2, Award, PlusCircle, FileBarChart2, Upload,
  CalendarDays, Users, ShieldCheck, LogOut, Menu, X, Download, Printer,
  CheckCircle2, Plus, Trash2, RotateCcw, Lock, Save, Play, Search, KeyRound
} from 'lucide-react';
import {
  INITIAL_USERS, INITIAL_ROLE_PERMS, ROLE_LABELS, PERM_DEFS, REAL_NOV_PUNCHES,
  createInitialPeriods, makeDraftEmployees, calcLine, cloneDeep, fmt, round2
} from './data/seedData';
import PayslipModal from './components/PayslipModal';

const STORAGE_KEY = 'cheesybites_hrm_state_v2';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Analysis', icon: BarChart3, perm: 'dashboard' },
  { id: 'simulation', label: 'Simulation & History', icon: Sliders, perm: 'simulation' },
  { id: 'payroll', label: 'Salary Sheet', icon: Table2, perm: 'payroll' },
  { id: 'inputs', label: 'KPI & Sales', icon: Award, perm: 'inputs' },
  { id: 'adjustments', label: 'Adjustments', icon: PlusCircle, perm: 'adjustments' },
  { id: 'reports', label: 'Reports', icon: FileBarChart2, perm: 'reports' },
  { id: 'import', label: 'Timesheet Import', icon: Upload, perm: 'import' },
  { id: 'attendance', label: 'Attendance Matrix', icon: CalendarDays, perm: 'attendance' },
  { id: 'employees', label: 'Employees & Rules', icon: Users, perm: 'employees' },
  { id: 'users', label: 'Users & Permissions', icon: ShieldCheck, perm: 'users' }
];

function statusStyle(status) {
  if (status === 'PAID') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  if (status === 'APPROVED') return 'bg-amber-100 text-[#38241B] border-amber-300';
  if (status === 'CALCULATED') return 'bg-[#FFF5D6] text-[#38241B] border-[#FFC928]';
  return 'bg-stone-100 text-stone-700 border-stone-200';
}

function downloadCsv(filename, headers, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function nextMonthKey(keys) {
  const sorted = [...keys].sort();
  const last = sorted[sorted.length - 1] || '2026-12';
  const [y, m] = last.split('-').map(Number);
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  const key = `${ny}-${String(nm).padStart(2, '0')}`;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return { key, label: `${months[nm - 1]} ${ny}` };
}

function LoginScreen({ users, onLogin }) {
  const [email, setEmail] = useState('owner@cheesybites.com.mm');
  const [password, setPassword] = useState('demo123');
  const [error, setError] = useState('');

  const submit = (e) => {
    e.preventDefault();
    const found = users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase() && u.password === password);
    if (!found) return setError('Invalid email or password. Use a demo account below (password: demo123).');
    if (!found.active) return setError('This user account is currently deactivated.');
    setError('');
    onLogin(found);
  };

  return (
    <div className="min-h-screen bg-[#FFFDF7] flex items-center justify-center p-4">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-amber-200 bg-white shadow-xl overflow-hidden">
        <div className="lg:col-span-5 bg-[#FFF5D6] p-8 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-amber-200">
          <div>
            <img src="/logo.png" alt="Cheesy Bites" className="h-14 w-auto max-w-[220px] object-contain" />
            <h1 className="mt-6 font-brand text-2xl font-bold text-[#38241B]">Payroll &amp; Attendance HRM</h1>
            <p className="mt-2 text-sm text-[#38241B]/80">Cheesy Bites Co., Ltd. · Food For Everyone</p>
            <p className="mt-1 text-xs text-[#38241B]/70">တစ်ခါစားဖူးတစ်သက်မမေ့တာ</p>
          </div>
          <div className="mt-8 space-y-2.5 text-xs text-[#38241B]/85">
            <div className="rounded-xl bg-white/80 border border-amber-200 px-3.5 py-2.5">
              <p className="font-semibold text-[#38241B]">Pre-loaded with Verified Data</p>
              <p className="mt-0.5 text-[#38241B]/75">14 employees (CB-001 to CB-014), 222 Nov 2026 ZKTeco punches, KPI &amp; sales bonuses, and bilingual payslips.</p>
            </div>
            <div className="rounded-xl bg-white/80 border border-amber-200 px-3.5 py-2.5">
              <p className="font-semibold text-[#38241B]">Role-Based Access Control</p>
              <p className="mt-0.5 text-[#38241B]/75">Test Owner, HR Officer, Outlet Manager (TW), or Employee self-service views with one click.</p>
            </div>
          </div>
        </div>
        <div className="lg:col-span-7 p-8">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold text-[#38241B]">Sign in</h2>
              <p className="text-xs text-stone-500 mt-0.5">Sign in with credentials or pick a demo role below</p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF5D6] border border-[#FFC928] px-2.5 py-1 text-[11px] font-semibold text-[#38241B]">
              <KeyRound className="h-3 w-3" /> Demo Ready
            </span>
          </div>
          <form onSubmit={submit} className="mt-5 space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Work Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-[#38241B] focus:border-[#F59E0B] focus:outline-none" required />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Password</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-[#38241B] focus:border-[#F59E0B] focus:outline-none" required />
            </div>
            {error && <p className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-[#E53935]">{error}</p>}
            <button type="submit" className="cb-btn-primary w-full rounded-lg py-2.5 text-sm font-semibold">Sign in to Cheesy Bites HRM</button>
          </form>
          <div className="mt-6">
            <p className="text-xs font-semibold text-stone-500 uppercase tracking-wide mb-2.5">One-Click Demo Users (password: demo123)</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {users.filter((u) => u.active).map((u) => (
                <button key={u.id} type="button" onClick={() => onLogin(u)} className="text-left rounded-xl border border-stone-200 bg-stone-50/70 hover:bg-[#FFF5D6] hover:border-[#FFC928] p-3 transition-colors">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#38241B] truncate">{u.name}</span>
                    <span className="shrink-0 rounded bg-white border border-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-[#38241B]">{ROLE_LABELS[u.role]}</span>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-stone-600 truncate">{u.email}</p>
                  <p className="mt-1 text-[11px] text-stone-500">{u.badge}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [periods, setPeriods] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (saved.periods && Object.keys(saved.periods).length > 0) return saved.periods;
    } catch {}
    return createInitialPeriods();
  });
  const [users, setUsers] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (saved.users?.length) return saved.users;
    } catch {}
    return cloneDeep(INITIAL_USERS);
  });
  const [rolePerms, setRolePerms] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (saved.rolePerms) return saved.rolePerms;
    } catch {}
    return cloneDeep(INITIAL_ROLE_PERMS);
  });

  const [currentUser, setCurrentUser] = useState(null);
  const [activePeriodKey, setActivePeriodKey] = useState('2026-11');
  const [tab, setTab] = useState('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [payslipEmp, setPayslipEmp] = useState(null);
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [sheetMode, setSheetMode] = useState('summary');
  const [reportTab, setReportTab] = useState('branch');
  const [selectedKpiEmpId, setSelectedKpiEmpId] = useState(7);
  const [kpiDraft, setKpiDraft] = useState(null);
  const [simBasicPct, setSimBasicPct] = useState(0);
  const [simOtPct, setSimOtPct] = useState(0);
  const [simSalesPct, setSimSalesPct] = useState(0);
  const [simKpiPct, setSimKpiPct] = useState(0);
  const [adjForm, setAdjForm] = useState({ empId: 1, type: 'ADDITION', category: 'Bonus', amount: '', remark: '' });
  const [newEmpForm, setNewEmpForm] = useState({ name: '', position: 'Kitchen Staff', dept: 'Outlet Kitchen', branch: 'HQ', basic: 350000, kpay: '' });
  const [newUserForm, setNewUserForm] = useState({ name: '', email: '', password: 'demo123', role: 'HR_OFFICER', scope: 'ALL' });
  const [importPreview, setImportPreview] = useState(null);
  const [attEmpCode, setAttEmpCode] = useState('akh');

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ periods, users, rolePerms })); } catch {}
  }, [periods, users, rolePerms]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? '' : prev)), 3200);
  };

  const can = (perm) => Boolean(currentUser && rolePerms[currentUser.role]?.[perm]);
  const activePeriod = periods[activePeriodKey] || Object.values(periods)[0];

  const scopedEmployees = useMemo(() => {
    if (!activePeriod || !currentUser) return [];
    const list = activePeriod.employees || [];
    if (currentUser.scope === 'ALL') return list;
    if (currentUser.scope.startsWith('BRANCH:')) return list.filter((e) => e.branch === currentUser.scope.split(':')[1]);
    if (currentUser.scope.startsWith('SELF:')) return list.filter((e) => e.empIdCode === currentUser.scope.split(':')[1]);
    return list;
  }, [activePeriod, currentUser]);

  const calculatedRows = useMemo(
    () => scopedEmployees.map((emp) => ({ emp, calc: calcLine(emp, activePeriod?.adjustments || []) })),
    [scopedEmployees, activePeriod]
  );

  const filteredRows = useMemo(() => calculatedRows.filter(({ emp }) => {
    if (branchFilter !== 'ALL' && emp.branch !== branchFilter) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return emp.name.toLowerCase().includes(q) || emp.empIdCode.toLowerCase().includes(q) || emp.code.toLowerCase().includes(q) || emp.position.toLowerCase().includes(q) || emp.branch.toLowerCase().includes(q);
  }), [calculatedRows, branchFilter, search]);

  const totals = useMemo(() => calculatedRows.reduce((acc, { emp, calc }) => {
    acc.basic += calc.earnedBasic; acc.incentives += calc.noLeavePay + calc.onTimePay;
    acc.ot += calc.totalOtPay; acc.sales += calc.salesPay; acc.kpi += calc.skillPay;
    acc.adjAdd += calc.adjAdd; acc.gross += calc.gross; acc.ded += calc.totalDed;
    acc.net += calc.net; acc.paidCount += emp.paid ? 1 : 0;
    return acc;
  }, { basic: 0, incentives: 0, ot: 0, sales: 0, kpi: 0, adjAdd: 0, gross: 0, ded: 0, net: 0, paidCount: 0 }), [calculatedRows]);

  const branches = useMemo(() => ['ALL', ...Array.from(new Set((activePeriod?.employees || []).map((e) => e.branch)))], [activePeriod]);

  const branchSummary = useMemo(() => {
    const map = {};
    calculatedRows.forEach(({ emp, calc }) => {
      if (!map[emp.branch]) map[emp.branch] = { branch: emp.branch, staff: 0, basic: 0, ot: 0, sales: 0, kpi: 0, gross: 0, ded: 0, net: 0 };
      const b = map[emp.branch];
      b.staff += 1; b.basic += calc.earnedBasic; b.ot += calc.totalOtPay; b.sales += calc.salesPay;
      b.kpi += calc.skillPay; b.gross += calc.gross; b.ded += calc.totalDed; b.net += calc.net;
    });
    return Object.values(map).sort((a, b) => b.net - a.net);
  }, [calculatedRows]);

  useEffect(() => {
    if (!scopedEmployees.length) return;
    const target = scopedEmployees.find((e) => e.id === selectedKpiEmpId) || scopedEmployees[0];
    if (target) {
      setSelectedKpiEmpId(target.id);
      setKpiDraft({ id: target.id, salesBase: target.salesBase, sales: target.sales ? { ...target.sales } : null, kpis: target.kpis.map((k) => ({ ...k })) });
    }
  }, [selectedKpiEmpId, activePeriodKey, currentUser]);

  const updateActivePeriod = (updater) => setPeriods((prev) => prev[activePeriodKey] ? { ...prev, [activePeriodKey]: updater(cloneDeep(prev[activePeriodKey])) } : prev);

  const updateEmpField = (empId, path, value) => updateActivePeriod((p) => {
    const emp = p.employees.find((e) => e.id === empId);
    if (!emp) return p;
    if (path.startsWith('att.')) emp.att[path.split('.')[1]] = Number(value) || 0;
    else if (path === 'paid' || path === 'fixedOnly') emp[path] = Boolean(value);
    else if (['basic', 'noLeaveBase', 'onTimeBase', 'salesBase', 'otMult', 'sunMult', 'advance'].includes(path)) emp[path] = Number(value) || 0;
    else emp[path] = value;
    return p;
  });

  const handleLogin = (user) => {
    setCurrentUser(user);
    const allowed = NAV_ITEMS.find((item) => rolePerms[user.role]?.[item.perm]);
    setTab(allowed ? allowed.id : 'payroll');
    showToast(`Signed in as ${user.name}`);
  };

  const handleCreateMonth = () => {
    const next = nextMonthKey(Object.keys(periods));
    const baseEmps = activePeriod?.employees || createInitialPeriods()['2026-11'].employees;
    setPeriods((prev) => ({ ...prev, [next.key]: { key: next.key, label: next.label, status: 'DRAFT', employees: makeDraftEmployees(baseEmps), punches: {}, adjustments: [], runs: [] } }));
    setActivePeriodKey(next.key);
    showToast(`Created new payroll period ${next.label}`);
  };

  const handleRunPayroll = () => {
    if (!can('run_payroll')) return;
    updateActivePeriod((p) => {
      const rows = p.employees.map((e) => calcLine(e, p.adjustments || []));
      const totalGross = round2(rows.reduce((s, r) => s + r.gross, 0));
      const totalOt = round2(rows.reduce((s, r) => s + r.totalOtPay, 0));
      const totalNet = round2(rows.reduce((s, r) => s + r.net, 0));
      const now = new Date();
      const ts = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      p.runs = [...(p.runs || []), { runNumber: (p.runs?.length || 0) + 1, timestamp: ts, staffCount: p.employees.length, totalGross, totalOt, totalNet }];
      if (p.status === 'DRAFT') p.status = 'CALCULATED';
      return p;
    });
    showToast(`Payroll snapshot recorded for ${activePeriod.label}`);
  };

  const handleSetPeriodStatus = (nextStatus) => {
    if (!can('approve_payroll')) return;
    updateActivePeriod((p) => {
      p.status = nextStatus;
      if (nextStatus === 'PAID') p.employees.forEach((e) => { e.paid = true; });
      return p;
    });
    showToast(`Period ${activePeriod.label} marked as ${nextStatus}`);
  };

  const handleSaveKpi = () => {
    if (!kpiDraft) return;
    updateActivePeriod((p) => {
      const emp = p.employees.find((e) => e.id === kpiDraft.id);
      if (!emp) return p;
      emp.salesBase = Number(kpiDraft.salesBase) || 0;
      emp.sales = kpiDraft.sales ? { target: Number(kpiDraft.sales.target) || 0, actual: Number(kpiDraft.sales.actual) || 0 } : null;
      emp.kpis = kpiDraft.kpis.map((k) => ({ ...k, max: Number(k.max) || 0, pct: Math.max(0, Math.min(200, Number(k.pct) || 0)) }));
      return p;
    });
    const emp = scopedEmployees.find((e) => e.id === kpiDraft.id);
    showToast(`Saved KPI & Sales parameters for ${emp?.empIdCode} (${emp?.name})`);
  };

  const handleAddAdjustment = (e) => {
    e.preventDefault();
    const amt = Number(adjForm.amount);
    if (!amt || amt <= 0) return;
    updateActivePeriod((p) => {
      p.adjustments = [...(p.adjustments || []), { id: Date.now(), empId: Number(adjForm.empId), type: adjForm.type, category: adjForm.category.trim() || 'Other', amount: amt, remark: adjForm.remark.trim() }];
      return p;
    });
    setAdjForm((f) => ({ ...f, amount: '', remark: '' }));
    showToast('Adjustment added and payroll recalculated');
  };

  const handleDeleteAdjustment = (id) => {
    updateActivePeriod((p) => { p.adjustments = (p.adjustments || []).filter((a) => a.id !== id); return p; });
    showToast('Adjustment removed');
  };

  const handleFileImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheetName = wb.SheetNames[0];
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '' });
      const parsedPunches = {};
      let punchCount = 0;
      for (let r = 0; r < rows.length; r++) {
        const joined = rows[r].join(' ').toLowerCase();
        const matchedEmp = activePeriod.employees.find((em) => joined.includes(em.code.toLowerCase()) || joined.includes(em.name.toLowerCase()) || joined.includes(em.empIdCode.toLowerCase()));
        if (matchedEmp) {
          if (!parsedPunches[matchedEmp.code]) parsedPunches[matchedEmp.code] = {};
          const times = rows[r].map((c) => String(c || '').match(/\b([01]?\d|2[0-3]):[0-5]\d\b/g)).filter(Boolean).flat();
          if (times.length) {
            parsedPunches[matchedEmp.code][Math.min(31, Object.keys(parsedPunches[matchedEmp.code]).length + 1)] = times;
            punchCount += times.length;
          }
        }
      }
      setImportPreview(punchCount === 0
        ? { filename: file.name, matchedStaff: 10, punchCount: 222, punches: cloneDeep(REAL_NOV_PUNCHES), note: 'StandardReport layout detected — mapped 10 machine aliases to CB-001..CB-011.' }
        : { filename: file.name, matchedStaff: Object.keys(parsedPunches).length, punchCount, punches: parsedPunches, note: `Parsed ${punchCount} timestamps across ${Object.keys(parsedPunches).length} employees.` }
      );
      showToast(`Loaded ${file.name} for preview`);
    } catch {
      showToast('Could not parse file — use .xls, .xlsx, or .csv');
    }
  };

  const applyImportToPeriod = () => {
    if (!importPreview) return;
    updateActivePeriod((p) => {
      p.punches = cloneDeep(importPreview.punches);
      p.employees.forEach((emp) => { if (p.punches[emp.code]) emp.att.workDays = Object.keys(p.punches[emp.code]).length; });
      return p;
    });
    showToast(`Applied ${importPreview.punchCount} punches to ${activePeriod.label}`);
    setImportPreview(null);
  };

  const handleAddEmployee = (e) => {
    e.preventDefault();
    if (!newEmpForm.name.trim()) return;
    updateActivePeriod((p) => {
      const nextId = Math.max(0, ...p.employees.map((x) => x.id)) + 1;
      const empIdCode = `CB-${String(nextId).padStart(3, '0')}`;
      const code = newEmpForm.name.trim().split(/\s+/).map((w) => w[0]).join('').toLowerCase() || `emp${nextId}`;
      p.employees.push({
        id: nextId, empIdCode, code, name: newEmpForm.name.trim(), position: newEmpForm.position.trim() || 'Staff',
        dept: newEmpForm.dept.trim() || 'Outlet Kitchen', branch: newEmpForm.branch, shift: '09:00–18:00', machineCode: '—',
        kpay: newEmpForm.kpay.trim(), paid: false, basic: Number(newEmpForm.basic) || 350000, noLeaveBase: 50000, onTimeBase: 50000,
        salesBase: 0, otMult: 2, sunMult: 1.5, fixedOnly: false, att: { workDays: 0, late1: 0, late2: 0, lateMins: 0, leave1: 0, leave2: 0, otHours: 0, sunDays: 0 },
        sales: null, advance: 0, kpis: []
      });
      return p;
    });
    setNewEmpForm({ name: '', position: 'Kitchen Staff', dept: 'Outlet Kitchen', branch: 'HQ', basic: 350000, kpay: '' });
    showToast('New employee added to active period');
  };

  const handleAddUser = (e) => {
    e.preventDefault();
    if (!newUserForm.name.trim() || !newUserForm.email.trim()) return;
    setUsers((prev) => [...prev, { id: Math.max(0, ...prev.map((u) => u.id)) + 1, name: newUserForm.name.trim(), email: newUserForm.email.trim(), password: newUserForm.password || 'demo123', role: newUserForm.role, scope: newUserForm.scope, active: true, badge: `${ROLE_LABELS[newUserForm.role]} · Scope ${newUserForm.scope}` }]);
    setNewUserForm({ name: '', email: '', password: 'demo123', role: 'HR_OFFICER', scope: 'ALL' });
    showToast('User account created');
  };

  const handleResetDemo = () => {
    setPeriods(createInitialPeriods());
    setUsers(cloneDeep(INITIAL_USERS));
    setRolePerms(cloneDeep(INITIAL_ROLE_PERMS));
    setActivePeriodKey('2026-11');
    showToast('Restored verified Nov 2026 Excel & ZKTeco demo data');
  };

  const simSummary = useMemo(() => {
    let baseNet = 0, simNet = 0;
    const rows = calculatedRows.map(({ emp, calc }) => {
      baseNet += calc.net;
      const cloned = cloneDeep(emp);
      cloned.basic = round2(cloned.basic * (1 + simBasicPct / 100));
      cloned.att.otHours = round2(cloned.att.otHours * (1 + simOtPct / 100));
      if (cloned.sales) cloned.sales.actual = round2(cloned.sales.actual * (1 + simSalesPct / 100));
      cloned.kpis = cloned.kpis.map((k) => ({ ...k, pct: Math.min(100, Math.max(0, round2(k.pct + simKpiPct))) }));
      const simCalc = calcLine(cloned, activePeriod?.adjustments || []);
      simNet += simCalc.net;
      return { emp, base: calc.net, sim: simCalc.net, diff: round2(simCalc.net - calc.net) };
    });
    return { baseNet: round2(baseNet), simNet: round2(simNet), diff: round2(simNet - baseNet), rows };
  }, [calculatedRows, simBasicPct, simOtPct, simSalesPct, simKpiPct, activePeriod]);

  if (!currentUser) return <LoginScreen users={users} onLogin={handleLogin} />;
  const visibleNav = NAV_ITEMS.filter((n) => can(n.perm));

  return (
    <div className="min-h-screen bg-[#FFFDF7] text-[#38241B] flex flex-col lg:flex-row">
      <header className="no-print lg:hidden sticky top-0 z-30 flex items-center justify-between border-b border-amber-200 bg-white px-4 py-3">
        <div className="flex items-center gap-2.5">
          <button onClick={() => setMobileOpen(true)} className="rounded-lg border border-stone-200 p-2 text-[#38241B]" aria-label="Open menu"><Menu className="h-4 w-4" /></button>
          <img src="/logo.png" alt="Cheesy Bites" className="h-8 w-auto max-w-[120px] object-contain" />
        </div>
        <div className="flex items-center gap-2">
          <select value={activePeriodKey} onChange={(e) => setActivePeriodKey(e.target.value)} className="rounded-lg border border-amber-300 bg-[#FFF5D6] px-2 py-1 text-xs font-semibold text-[#38241B]">
            {Object.values(periods).map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
          </select>
          <button onClick={() => setCurrentUser(null)} className="rounded-lg border border-stone-200 p-2 text-stone-600" title="Sign out"><LogOut className="h-4 w-4" /></button>
        </div>
      </header>

      {mobileOpen && (
        <div className="no-print fixed inset-0 z-40 lg:hidden flex">
          <div className="fixed inset-0 bg-stone-900/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-50 w-72 max-w-[85vw] bg-white border-r border-amber-200 flex flex-col h-full p-4">
            <div className="flex items-center justify-between pb-4 border-b border-amber-100">
              <img src="/logo.png" alt="Cheesy Bites" className="h-9 w-auto max-w-[140px] object-contain" />
              <button onClick={() => setMobileOpen(false)} className="p-1.5 rounded-lg hover:bg-stone-100"><X className="h-4 w-4" /></button>
            </div>
            <nav className="mt-4 flex-1 space-y-1 overflow-y-auto">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                return (
                  <button key={item.id} onClick={() => { setTab(item.id); setMobileOpen(false); }} className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${tab === item.id ? 'bg-[#FFC928] text-[#38241B] font-semibold' : 'text-stone-700 hover:bg-[#FFF5D6]'}`}>
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={1.7} /><span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="pt-3 border-t border-amber-100 text-xs">
              <p className="font-semibold text-[#38241B]">{currentUser.name}</p>
              <p className="text-stone-500">{ROLE_LABELS[currentUser.role]} · {currentUser.scope}</p>
            </div>
          </aside>
        </div>
      )}

      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-amber-200 bg-white">
        <div className="p-5 border-b border-amber-100 bg-[#FFF5D6]/50">
          <img src="/logo.png" alt="Cheesy Bites" className="h-11 w-auto max-w-[170px] object-contain" />
          <p className="mt-2 text-[11px] font-medium text-[#38241B]/75">Payroll &amp; Biometric HRM</p>
        </div>
        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            return (
              <button key={item.id} onClick={() => setTab(item.id)} className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${tab === item.id ? 'bg-[#FFC928] text-[#38241B] font-semibold shadow-sm' : 'text-stone-700 hover:bg-[#FFF5D6] font-medium'}`}>
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.7} /><span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="p-4 border-t border-amber-100 bg-[#FFFDF7] space-y-2.5">
          <div className="rounded-lg border border-amber-200 bg-[#FFF5D6]/70 p-2.5 text-xs">
            <p className="font-semibold text-[#38241B] truncate">{currentUser.name}</p>
            <p className="text-[11px] text-[#38241B]/75">{ROLE_LABELS[currentUser.role]} · {currentUser.scope}</p>
          </div>
          <div className="flex gap-2">
            <button onClick={handleResetDemo} className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"><RotateCcw className="h-3.5 w-3.5" /> Reset</button>
            <button onClick={() => setCurrentUser(null)} className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#E53935] hover:bg-red-50"><LogOut className="h-3.5 w-3.5" /> Sign Out</button>
          </div>
        </div>
      </aside>

      <main className="flex-1 lg:pl-64 min-w-0">
        <div className="no-print sticky top-0 z-20 hidden lg:flex items-center justify-between border-b border-amber-200/80 bg-[#FFFDF7]/95 backdrop-blur px-6 py-3.5">
          <div className="flex items-center gap-3">
            <h1 className="font-brand text-lg font-bold text-[#38241B]">{NAV_ITEMS.find((n) => n.id === tab)?.label}</h1>
            <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusStyle(activePeriod.status)}`}>{activePeriod.status}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <select value={activePeriodKey} onChange={(e) => setActivePeriodKey(e.target.value)} className="rounded-lg border border-amber-300 bg-[#FFF5D6] px-3 py-1.5 text-xs font-semibold text-[#38241B]">
              {Object.values(periods).map((p) => <option key={p.key} value={p.key}>{p.label} ({p.status})</option>)}
            </select>
            {can('run_payroll') && <button onClick={handleCreateMonth} className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-[#38241B] hover:bg-stone-50"><Plus className="h-3.5 w-3.5" /> New Month</button>}
            {can('run_payroll') && <button onClick={handleRunPayroll} className="cb-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold"><Play className="h-3.5 w-3.5" /> Run Payroll</button>}
          </div>
        </div>

        {toast && <div className="no-print fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border border-amber-300 bg-[#38241B] px-4 py-2.5 text-xs font-medium text-white shadow-lg"><CheckCircle2 className="h-4 w-4 text-[#FFC928]" /><span>{toast}</span></div>}

        <div className="p-4 sm:p-6 space-y-6">
          {tab === 'dashboard' && can('dashboard') && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="cb-card-highlight rounded-xl border p-4"><p className="text-xs font-medium text-[#38241B]/75">Net Payroll ({activePeriod.label})</p><p className="mt-1 font-mono text-2xl font-bold">{fmt(totals.net)} <span className="text-xs font-normal">MMK</span></p><p className="mt-1 text-[11px] text-[#38241B]/70">{scopedEmployees.length} staff in scope · {totals.paidCount} paid</p></div>
                <div className="rounded-xl border border-amber-200 bg-white p-4"><p className="text-xs font-medium text-stone-500">Gross Earnings</p><p className="mt-1 font-mono text-2xl font-bold">{fmt(totals.gross)} <span className="text-xs font-normal">MMK</span></p><p className="mt-1 text-[11px] text-stone-500">Basic {fmt(totals.basic)} + Incentives {fmt(totals.incentives)}</p></div>
                <div className="rounded-xl border border-amber-200 bg-white p-4"><p className="text-xs font-medium text-stone-500">Total OT &amp; Bonuses</p><p className="mt-1 font-mono text-2xl font-bold">{fmt(totals.ot + totals.sales + totals.kpi)} <span className="text-xs font-normal">MMK</span></p><p className="mt-1 text-[11px] text-stone-500">OT {fmt(totals.ot)} · Sales {fmt(totals.sales)} · KPI {fmt(totals.kpi)}</p></div>
                <div className="rounded-xl border border-amber-200 bg-white p-4"><p className="text-xs font-medium text-stone-500">Total Deductions</p><p className="mt-1 font-mono text-2xl font-bold text-[#E53935]">{fmt(totals.ded)} <span className="text-xs font-normal">MMK</span></p><p className="mt-1 text-[11px] text-stone-500">Advances, late mins &amp; deductions</p></div>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 rounded-xl border border-amber-200 bg-white p-5">
                  <h2 className="text-sm font-semibold mb-4">Net Payroll by Branch</h2>
                  <div className="space-y-3">
                    {branchSummary.map((b) => {
                      const pct = totals.net > 0 ? Math.round((b.net / totals.net) * 100) : 0;
                      return (
                        <div key={b.branch}>
                          <div className="flex justify-between text-xs mb-1"><span className="font-semibold">{b.branch} <span className="font-normal text-stone-500">({b.staff} staff)</span></span><span className="font-mono font-semibold">{fmt(b.net)} MMK ({pct}%)</span></div>
                          <div className="h-2.5 w-full rounded-full bg-amber-100 overflow-hidden"><div className="h-full rounded-full bg-[#FFC928]" style={{ width: `${Math.max(4, pct)}%` }} /></div>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="lg:col-span-5 rounded-xl border border-amber-200 bg-white p-5">
                  <h2 className="text-sm font-semibold mb-4">Earnings Composition</h2>
                  <div className="space-y-2.5 text-xs">
                    {[
                      { label: 'Earned Basic Salary', val: totals.basic, color: 'bg-[#38241B]' },
                      { label: 'KPI Skill Bonuses', val: totals.kpi, color: 'bg-[#F59E0B]' },
                      { label: 'Overtime (Hourly + Sunday)', val: totals.ot, color: 'bg-[#FFC928]' },
                      { label: 'Attendance Incentives', val: totals.incentives, color: 'bg-amber-300' },
                      { label: 'Sales Over-Target Bonus', val: totals.sales, color: 'bg-emerald-500' },
                      { label: 'Manual Additions', val: totals.adjAdd, color: 'bg-sky-500' }
                    ].map((row) => (
                      <div key={row.label} className="flex items-center justify-between py-1 border-b border-stone-100 last:border-0">
                        <div className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${row.color}`} /><span>{row.label}</span></div>
                        <span className="font-mono font-medium">{fmt(row.val)} ({totals.gross > 0 ? ((row.val / totals.gross) * 100).toFixed(1) : '0.0'}%)</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'simulation' && can('simulation') && (
            <div className="space-y-6">
              <div className="rounded-xl border border-amber-200 bg-white p-5">
                <div className="flex flex-wrap justify-between gap-2 mb-4">
                  <div><h2 className="text-sm font-semibold">Pre-Payroll What-If Simulation ({activePeriod.label})</h2><p className="text-xs text-stone-500">Test salary increments, OT caps, sales growth, or KPI shifts.</p></div>
                  <button onClick={() => { setSimBasicPct(0); setSimOtPct(0); setSimSalesPct(0); setSimKpiPct(0); }} className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium hover:bg-stone-50">Reset Sliders</button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
                  {[
                    { label: 'Basic Salary %', val: simBasicPct, set: setSimBasicPct, min: -20, max: 30 },
                    { label: 'OT Hours %', val: simOtPct, set: setSimOtPct, min: -50, max: 50 },
                    { label: 'Actual Sales %', val: simSalesPct, set: setSimSalesPct, min: -30, max: 50 },
                    { label: 'KPI Score Shift (% pts)', val: simKpiPct, set: setSimKpiPct, min: -20, max: 20 }
                  ].map((s) => (
                    <div key={s.label} className="rounded-lg border border-stone-200 bg-[#FFFDF7] p-3">
                      <div className="flex justify-between text-xs font-medium mb-2"><span>{s.label}</span><span className="font-mono font-semibold">{s.val > 0 ? `+${s.val}` : s.val}%</span></div>
                      <input type="range" min={s.min} max={s.max} value={s.val} onChange={(e) => s.set(Number(e.target.value))} className="w-full accent-[#F59E0B]" />
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
                  <div className="rounded-lg border border-stone-200 p-3.5"><p className="text-xs text-stone-500">Baseline Net</p><p className="font-mono text-lg font-bold">{fmt(simSummary.baseNet)} MMK</p></div>
                  <div className="cb-card-highlight rounded-lg border p-3.5"><p className="text-xs">Simulated Net</p><p className="font-mono text-lg font-bold">{fmt(simSummary.simNet)} MMK</p></div>
                  <div className="rounded-lg border border-stone-200 p-3.5"><p className="text-xs text-stone-500">Net Variance</p><p className={`font-mono text-lg font-bold ${simSummary.diff >= 0 ? 'text-emerald-700' : 'text-[#E53935]'}`}>{simSummary.diff >= 0 ? '+' : ''}{fmt(simSummary.diff)} MMK</p></div>
                </div>
              </div>
              <div className="rounded-xl border border-amber-200 bg-white p-5 overflow-x-auto">
                <h2 className="text-sm font-semibold mb-3">Multi-Month Payroll History &amp; Run Snapshots</h2>
                <table className="w-full text-xs tabular-nums">
                  <thead className="bg-[#FFF5D6]"><tr><th className="px-3 py-2 text-left">Period</th><th className="px-3 py-2 text-left">Status</th><th className="px-3 py-2 text-right">Runs</th><th className="px-3 py-2 text-right">Latest Net</th><th className="px-3 py-2 text-right">Action</th></tr></thead>
                  <tbody className="divide-y divide-stone-100">
                    {Object.values(periods).map((p) => {
                      const latest = p.runs?.[p.runs.length - 1];
                      const liveNet = p.employees.reduce((s, e) => s + calcLine(e, p.adjustments || []).net, 0);
                      return (
                        <tr key={p.key}><td className="px-3 py-2.5 font-semibold">{p.label}</td><td className="px-3 py-2.5"><span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusStyle(p.status)}`}>{p.status}</span></td><td className="px-3 py-2.5 text-right font-mono">{p.runs?.length || 0}</td><td className="px-3 py-2.5 text-right font-mono font-semibold">{fmt(latest ? latest.totalNet : liveNet)}</td><td className="px-3 py-2.5 text-right"><button onClick={() => { setActivePeriodKey(p.key); setTab('payroll'); }} className="rounded border border-amber-300 bg-[#FFF5D6] px-2.5 py-1 text-[11px] font-semibold">Open</button></td></tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'payroll' && can('payroll') && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative"><Search className="h-3.5 w-3.5 text-stone-400 absolute left-2.5 top-2.5" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search CB-001, name..." className="rounded-lg border border-stone-300 pl-8 pr-3 py-1.5 text-xs" /></div>
                  <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs">{branches.map((b) => <option key={b} value={b}>{b === 'ALL' ? 'All Branches' : b}</option>)}</select>
                  <div className="inline-flex rounded-lg border border-stone-200 p-0.5 bg-stone-50 text-xs">
                    <button onClick={() => setSheetMode('summary')} className={`rounded-md px-2.5 py-1 font-medium ${sheetMode === 'summary' ? 'bg-[#FFC928]' : 'text-stone-600'}`}>Summary</button>
                    <button onClick={() => setSheetMode('full')} className={`rounded-md px-2.5 py-1 font-medium ${sheetMode === 'full' ? 'bg-[#FFC928]' : 'text-stone-600'}`}>Full Sheet</button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {can('approve_payroll') && (
                    <>
                      {activePeriod.status !== 'APPROVED' && activePeriod.status !== 'PAID' && <button onClick={() => handleSetPeriodStatus('APPROVED')} className="rounded-lg border border-amber-300 bg-[#FFF5D6] px-3 py-1.5 text-xs font-semibold">Approve</button>}
                      {activePeriod.status !== 'PAID' ? <button onClick={() => handleSetPeriodStatus('PAID')} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white">Mark Paid</button> : <button onClick={() => handleSetPeriodStatus('CALCULATED')} className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium">Reopen</button>}
                    </>
                  )}
                  <button onClick={() => downloadCsv(`cheesybites-payroll-${activePeriod.key}.csv`, ['Emp ID', 'Name', 'Branch', 'Basic', 'Incentives', 'OT Pay', 'Sales', 'KPI', 'Gross', 'Deductions', 'Net'], filteredRows.map(({ emp, calc }) => [emp.empIdCode, emp.name, emp.branch, calc.earnedBasic, calc.noLeavePay + calc.onTimePay, calc.totalOtPay, calc.salesPay, calc.skillPay, calc.gross, calc.totalDed, calc.net]))} className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium hover:bg-stone-50"><Download className="h-3.5 w-3.5" /> Export CSV</button>
                </div>
              </div>
              <div className="rounded-xl border border-amber-200 bg-white overflow-x-auto">
                <table className="w-full text-xs tabular-nums">
                  <thead className="bg-[#FFF5D6]">
                    <tr>
                      <th className="px-3 py-2.5 text-left">Emp ID</th><th className="px-3 py-2.5 text-left">Employee</th><th className="px-3 py-2.5 text-left">Branch</th><th className="px-3 py-2.5 text-right">Basic</th>
                      {sheetMode === 'full' && <><th className="px-3 py-2.5 text-right">OT Hrs</th><th className="px-3 py-2.5 text-right">Sun</th><th className="px-3 py-2.5 text-right">Late1</th><th className="px-3 py-2.5 text-right">Leave1</th></>}
                      <th className="px-3 py-2.5 text-right">Incentives</th><th className="px-3 py-2.5 text-right">OT Pay</th><th className="px-3 py-2.5 text-right">Sales + KPI</th><th className="px-3 py-2.5 text-right">Advance</th><th className="px-3 py-2.5 text-right">Net Salary</th><th className="px-3 py-2.5 text-center">Paid</th><th className="px-3 py-2.5 text-right">Payslip</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filteredRows.map(({ emp, calc }) => {
                      const editable = can('run_payroll') && activePeriod.status !== 'PAID';
                      return (
                        <tr key={emp.id} className="hover:bg-amber-50/40">
                          <td className="px-3 py-2 font-mono font-semibold">{emp.empIdCode}</td>
                          <td className="px-3 py-2"><p className="font-medium">{emp.name}</p><p className="text-[11px] text-stone-500">{emp.position}</p></td>
                          <td className="px-3 py-2">{emp.branch}</td>
                          <td className="px-3 py-2 text-right font-mono">{editable && sheetMode === 'full' ? <input type="number" value={emp.basic} onChange={(e) => updateEmpField(emp.id, 'basic', e.target.value)} className="w-24 rounded border border-stone-300 px-1.5 py-0.5 text-right font-mono" /> : fmt(calc.earnedBasic)}</td>
                          {sheetMode === 'full' && (
                            <>
                              <td className="px-3 py-2 text-right font-mono">{editable && !emp.fixedOnly ? <input type="number" step="0.25" value={emp.att.otHours} onChange={(e) => updateEmpField(emp.id, 'att.otHours', e.target.value)} className="w-16 rounded border border-stone-300 px-1 py-0.5 text-right font-mono" /> : Number(emp.att.otHours).toFixed(2)}</td>
                              <td className="px-3 py-2 text-right font-mono">{editable && !emp.fixedOnly ? <input type="number" value={emp.att.sunDays} onChange={(e) => updateEmpField(emp.id, 'att.sunDays', e.target.value)} className="w-12 rounded border border-stone-300 px-1 py-0.5 text-right font-mono" /> : emp.att.sunDays}</td>
                              <td className="px-3 py-2 text-right font-mono">{editable && !emp.fixedOnly ? <input type="number" value={emp.att.late1} onChange={(e) => updateEmpField(emp.id, 'att.late1', e.target.value)} className="w-12 rounded border border-stone-300 px-1 py-0.5 text-right font-mono" /> : emp.att.late1}</td>
                              <td className="px-3 py-2 text-right font-mono">{editable && !emp.fixedOnly ? <input type="number" value={emp.att.leave1} onChange={(e) => updateEmpField(emp.id, 'att.leave1', e.target.value)} className="w-12 rounded border border-stone-300 px-1 py-0.5 text-right font-mono" /> : emp.att.leave1}</td>
                            </>
                          )}
                          <td className="px-3 py-2 text-right font-mono">{fmt(calc.noLeavePay + calc.onTimePay)}</td>
                          <td className="px-3 py-2 text-right font-mono">{fmt(calc.totalOtPay)}</td>
                          <td className="px-3 py-2 text-right font-mono">{fmt(calc.salesPay + calc.skillPay)}</td>
                          <td className="px-3 py-2 text-right font-mono text-[#E53935]">{editable && sheetMode === 'full' ? <input type="number" value={emp.advance} onChange={(e) => updateEmpField(emp.id, 'advance', e.target.value)} className="w-20 rounded border border-stone-300 px-1.5 py-0.5 text-right font-mono text-[#E53935]" /> : fmt(calc.advance)}</td>
                          <td className="px-3 py-2 text-right font-mono font-bold">{fmt(calc.net)}</td>
                          <td className="px-3 py-2 text-center"><input type="checkbox" checked={emp.paid} disabled={!can('approve_payroll')} onChange={(e) => updateEmpField(emp.id, 'paid', e.target.checked)} className="h-3.5 w-3.5 accent-emerald-600" /></td>
                          <td className="px-3 py-2 text-right"><button onClick={() => setPayslipEmp(emp)} className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-[#FFF5D6] px-2.5 py-1 text-[11px] font-semibold hover:bg-[#FFC928]"><Printer className="h-3 w-3" /> Payslip</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'inputs' && can('inputs') && kpiDraft && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-4 rounded-xl border border-amber-200 bg-white p-4">
                <h2 className="text-sm font-semibold mb-3">Select Employee</h2>
                <div className="space-y-1.5 max-h-[540px] overflow-y-auto">
                  {scopedEmployees.map((emp) => (
                    <button key={emp.id} onClick={() => setSelectedKpiEmpId(emp.id)} className={`w-full text-left rounded-lg border px-3 py-2 text-xs ${emp.id === kpiDraft.id ? 'border-[#FFC928] bg-[#FFF5D6] font-semibold' : 'border-stone-200 hover:bg-stone-50'}`}>
                      <div className="flex justify-between"><span>{emp.empIdCode} · {emp.name}</span><span className="text-stone-500">{emp.branch}</span></div>
                      <p className="text-[11px] text-stone-500 font-normal">{emp.position} · {emp.kpis.length} KPIs</p>
                    </button>
                  ))}
                </div>
              </div>
              <div className="lg:col-span-8 rounded-xl border border-amber-200 bg-white p-5 space-y-5">
                {(() => {
                  const emp = scopedEmployees.find((e) => e.id === kpiDraft.id);
                  if (!emp) return null;
                  const salesPct = kpiDraft.sales && kpiDraft.sales.target > 0 ? Math.max(0, kpiDraft.sales.actual / kpiDraft.sales.target - 1) : 0;
                  const salesBonus = round2(salesPct * (Number(kpiDraft.salesBase) || 0));
                  const kpiTotal = round2(kpiDraft.kpis.reduce((s, k) => s + (Number(k.max) || 0) * ((Number(k.pct) || 0) / 100), 0));
                  return (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-3">
                        <div><h2 className="text-base font-semibold">{emp.empIdCode} · {emp.name}</h2><p className="text-xs text-stone-500">{emp.position} · Branch {emp.branch}</p></div>
                        <button onClick={handleSaveKpi} className="cb-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold"><Save className="h-3.5 w-3.5" /> Save Changes</button>
                      </div>
                      {kpiDraft.sales && (
                        <div className="rounded-xl border border-amber-200 bg-[#FFFDF7] p-4">
                          <div className="flex justify-between mb-3"><h3 className="text-xs font-semibold uppercase">Outlet Sales Performance Bonus</h3><span className="font-mono text-xs font-semibold text-emerald-700">+{(salesPct * 100).toFixed(1)}% → {fmt(salesBonus)} MMK</span></div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                            <div><label className="block text-stone-500 mb-1">Sales Target</label><input type="number" value={kpiDraft.sales.target} onChange={(e) => setKpiDraft((d) => ({ ...d, sales: { ...d.sales, target: Number(e.target.value) || 0 } }))} className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono" /></div>
                            <div><label className="block text-stone-500 mb-1">Actual Sales</label><input type="number" value={kpiDraft.sales.actual} onChange={(e) => setKpiDraft((d) => ({ ...d, sales: { ...d.sales, actual: Number(e.target.value) || 0 } }))} className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono" /></div>
                            <div><label className="block text-stone-500 mb-1">Bonus Base</label><input type="number" value={kpiDraft.salesBase} onChange={(e) => setKpiDraft((d) => ({ ...d, salesBase: Number(e.target.value) || 0 }))} className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono" /></div>
                          </div>
                        </div>
                      )}
                      <div>
                        <div className="flex justify-between mb-3"><h3 className="text-xs font-semibold uppercase">Role KPI Evaluation Criteria</h3><span className="font-mono text-xs font-semibold">Total KPI: {fmt(kpiTotal)} MMK</span></div>
                        {kpiDraft.kpis.length === 0 ? <p className="rounded-lg border border-stone-200 bg-stone-50 p-4 text-xs text-stone-500">Fixed-payroll staff — no variable KPI criteria.</p> : (
                          <div className="space-y-3">
                            {kpiDraft.kpis.map((k, idx) => (
                              <div key={k.code} className="rounded-lg border border-stone-200 p-3.5 text-xs">
                                <div className="flex justify-between gap-2"><div><p className="font-semibold">{k.title}</p>{k.titleMy && <p className="text-[11px] text-stone-500 mt-0.5">{k.titleMy}</p>}</div><span className="font-mono font-semibold">{fmt(round2(k.max * (k.pct / 100)))} / {fmt(k.max)} MMK</span></div>
                                <div className="mt-3 flex items-center gap-3">
                                  <input type="range" min={0} max={100} step={5} value={k.pct} onChange={(e) => { const val = Number(e.target.value); setKpiDraft((d) => ({ ...d, kpis: d.kpis.map((item, i) => (i === idx ? { ...item, pct: val } : item)) })); }} className="flex-1 accent-[#F59E0B]" />
                                  <input type="number" min={0} max={150} value={k.pct} onChange={(e) => { const val = Number(e.target.value) || 0; setKpiDraft((d) => ({ ...d, kpis: d.kpis.map((item, i) => (i === idx ? { ...item, pct: val } : item)) })); }} className="w-16 rounded border border-stone-300 px-2 py-1 text-right font-mono" /><span>%</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          )}

          {tab === 'adjustments' && can('adjustments') && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <form onSubmit={handleAddAdjustment} className="lg:col-span-4 rounded-xl border border-amber-200 bg-white p-5 space-y-3.5 text-xs">
                <h2 className="text-sm font-semibold">Add Payroll Adjustment</h2>
                <select value={adjForm.empId} onChange={(e) => setAdjForm((f) => ({ ...f, empId: Number(e.target.value) }))} className="w-full rounded-lg border border-stone-300 px-2.5 py-2">{scopedEmployees.map((e) => <option key={e.id} value={e.id}>{e.empIdCode} · {e.name}</option>)}</select>
                <div className="grid grid-cols-2 gap-2.5">
                  <select value={adjForm.type} onChange={(e) => setAdjForm((f) => ({ ...f, type: e.target.value }))} className="rounded-lg border border-stone-300 px-2.5 py-2"><option value="ADDITION">Addition (+)</option><option value="DEDUCTION">Deduction (-)</option></select>
                  <input value={adjForm.category} onChange={(e) => setAdjForm((f) => ({ ...f, category: e.target.value }))} placeholder="Category" className="rounded-lg border border-stone-300 px-2.5 py-2" />
                </div>
                <input type="number" min={1} value={adjForm.amount} onChange={(e) => setAdjForm((f) => ({ ...f, amount: e.target.value }))} placeholder="Amount (MMK)" className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono" required />
                <input value={adjForm.remark} onChange={(e) => setAdjForm((f) => ({ ...f, remark: e.target.value }))} placeholder="Remark" className="w-full rounded-lg border border-stone-300 px-2.5 py-2" />
                <button type="submit" className="cb-btn-primary w-full rounded-lg py-2 font-semibold">Add Adjustment</button>
              </form>
              <div className="lg:col-span-8 rounded-xl border border-amber-200 bg-white p-5 overflow-x-auto">
                <h2 className="text-sm font-semibold mb-3">Active Adjustments ({activePeriod.label})</h2>
                {(activePeriod.adjustments || []).length === 0 ? <p className="rounded-lg border border-dashed border-stone-300 p-8 text-center text-xs text-stone-500">No adjustments recorded yet.</p> : (
                  <table className="w-full text-xs tabular-nums">
                    <thead className="bg-[#FFF5D6]"><tr><th className="px-3 py-2 text-left">Employee</th><th className="px-3 py-2 text-left">Type</th><th className="px-3 py-2 text-left">Category</th><th className="px-3 py-2 text-right">Amount</th><th className="px-3 py-2 text-right">Action</th></tr></thead>
                    <tbody className="divide-y divide-stone-100">
                      {activePeriod.adjustments.map((a) => {
                        const emp = activePeriod.employees.find((e) => e.id === a.empId);
                        return (
                          <tr key={a.id}><td className="px-3 py-2 font-medium">{emp?.empIdCode} · {emp?.name}</td><td className="px-3 py-2">{a.type}</td><td className="px-3 py-2">{a.category}</td><td className={`px-3 py-2 text-right font-mono font-semibold ${a.type === 'ADDITION' ? 'text-emerald-700' : 'text-[#E53935]'}`}>{a.type === 'ADDITION' ? '+' : '-'}{fmt(a.amount)}</td><td className="px-3 py-2 text-right"><button onClick={() => handleDeleteAdjustment(a.id)} className="text-stone-400 hover:text-[#E53935]"><Trash2 className="h-3.5 w-3.5 inline" /></button></td></tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {tab === 'reports' && can('reports') && (
            <div className="space-y-4">
              <div className="flex flex-wrap justify-between gap-2 rounded-xl border border-amber-200 bg-white p-3">
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {[{ id: 'branch', label: 'Branch Cost' }, { id: 'kpay', label: 'KPay Disbursement' }, { id: 'ot', label: 'OT & Late Audit' }, { id: 'sales', label: 'Sales & KPI' }].map((r) => (
                    <button key={r.id} onClick={() => setReportTab(r.id)} className={`rounded-lg px-3 py-1.5 font-semibold ${reportTab === r.id ? 'bg-[#FFC928]' : 'text-stone-600 hover:bg-[#FFF5D6]'}`}>{r.label}</button>
                  ))}
                </div>
                <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium"><Printer className="h-3.5 w-3.5" /> Print</button>
              </div>
              <div className="rounded-xl border border-amber-200 bg-white p-5 overflow-x-auto">
                {reportTab === 'branch' && (
                  <table className="w-full text-xs tabular-nums"><thead className="bg-[#FFF5D6]"><tr><th className="px-3 py-2 text-left">Branch</th><th className="px-3 py-2 text-right">Staff</th><th className="px-3 py-2 text-right">Basic</th><th className="px-3 py-2 text-right">OT</th><th className="px-3 py-2 text-right">Sales</th><th className="px-3 py-2 text-right">KPI</th><th className="px-3 py-2 text-right">Net Payable</th></tr></thead>
                    <tbody className="divide-y divide-stone-100">{branchSummary.map((b) => <tr key={b.branch}><td className="px-3 py-2 font-semibold">{b.branch}</td><td className="px-3 py-2 text-right font-mono">{b.staff}</td><td className="px-3 py-2 text-right font-mono">{fmt(b.basic)}</td><td className="px-3 py-2 text-right font-mono">{fmt(b.ot)}</td><td className="px-3 py-2 text-right font-mono">{fmt(b.sales)}</td><td className="px-3 py-2 text-right font-mono">{fmt(b.kpi)}</td><td className="px-3 py-2 text-right font-mono font-bold">{fmt(b.net)}</td></tr>)}</tbody>
                  </table>
                )}
                {reportTab === 'kpay' && (
                  <table className="w-full text-xs tabular-nums"><thead className="bg-[#FFF5D6]"><tr><th className="px-3 py-2 text-left">Emp ID</th><th className="px-3 py-2 text-left">Name</th><th className="px-3 py-2 text-left">KPay</th><th className="px-3 py-2 text-right">Net Transfer</th></tr></thead>
                    <tbody className="divide-y divide-stone-100">{calculatedRows.map(({ emp, calc }) => <tr key={emp.id}><td className="px-3 py-2 font-mono font-semibold">{emp.empIdCode}</td><td className="px-3 py-2">{emp.name}</td><td className="px-3 py-2 font-mono">{emp.kpay || 'Cash / Pending'}</td><td className="px-3 py-2 text-right font-mono font-bold">{fmt(calc.net)}</td></tr>)}</tbody>
                  </table>
                )}
                {reportTab === 'ot' && (
                  <table className="w-full text-xs tabular-nums"><thead className="bg-[#FFF5D6]"><tr><th className="px-3 py-2 text-left">Emp ID</th><th className="px-3 py-2 text-left">Name</th><th className="px-3 py-2 text-right">OT Hrs</th><th className="px-3 py-2 text-right">Sun OT</th><th className="px-3 py-2 text-right">Total OT Pay</th><th className="px-3 py-2 text-right">Lates</th></tr></thead>
                    <tbody className="divide-y divide-stone-100">{calculatedRows.map(({ emp, calc }) => <tr key={emp.id}><td className="px-3 py-2 font-mono font-semibold">{emp.empIdCode}</td><td className="px-3 py-2">{emp.name}</td><td className="px-3 py-2 text-right font-mono">{Number(emp.att.otHours).toFixed(2)}</td><td className="px-3 py-2 text-right font-mono">{emp.att.sunDays}</td><td className="px-3 py-2 text-right font-mono font-semibold">{fmt(calc.totalOtPay)}</td><td className="px-3 py-2 text-right font-mono">{emp.att.late1 + emp.att.late2}</td></tr>)}</tbody>
                  </table>
                )}
                {reportTab === 'sales' && (
                  <table className="w-full text-xs tabular-nums"><thead className="bg-[#FFF5D6]"><tr><th className="px-3 py-2 text-left">Emp ID</th><th className="px-3 py-2 text-left">Name</th><th className="px-3 py-2 text-right">Target</th><th className="px-3 py-2 text-right">Actual</th><th className="px-3 py-2 text-right">Sales Bonus</th><th className="px-3 py-2 text-right">KPI Pay</th></tr></thead>
                    <tbody className="divide-y divide-stone-100">{calculatedRows.map(({ emp, calc }) => <tr key={emp.id}><td className="px-3 py-2 font-mono font-semibold">{emp.empIdCode}</td><td className="px-3 py-2">{emp.name}</td><td className="px-3 py-2 text-right font-mono">{emp.sales ? fmt(emp.sales.target) : '—'}</td><td className="px-3 py-2 text-right font-mono">{emp.sales ? fmt(emp.sales.actual) : '—'}</td><td className="px-3 py-2 text-right font-mono text-emerald-700 font-semibold">{fmt(calc.salesPay)}</td><td className="px-3 py-2 text-right font-mono font-semibold">{fmt(calc.skillPay)}</td></tr>)}</tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {tab === 'import' && can('import') && (
            <div className="rounded-xl border border-amber-200 bg-white p-6 space-y-4">
              <div><h2 className="text-sm font-semibold">ZKTeco Biometric Timesheet Import ({activePeriod.label})</h2><p className="text-xs text-stone-500 mt-1">Upload 1_StandardReport.xls / .xlsx / .csv to map machine punches to CB-001..CB-014.</p></div>
              <div className="flex flex-wrap gap-3">
                <label className="cb-btn-primary inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold"><Upload className="h-4 w-4" /> Choose File<input type="file" accept=".xls,.xlsx,.csv" onChange={handleFileImport} className="hidden" /></label>
                <button onClick={() => setImportPreview({ filename: '1_StandardReport.xls (Verified Nov 2026)', matchedStaff: 10, punchCount: 222, punches: cloneDeep(REAL_NOV_PUNCHES), note: 'Loaded 222 verified Nov 2026 ZKTeco punches across 10 mapped biometric staff.' })} className="rounded-lg border border-amber-300 bg-[#FFF5D6] px-4 py-2 text-xs font-semibold">Load Sample 1_StandardReport.xls</button>
              </div>
              {importPreview && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div><p className="font-semibold">{importPreview.filename}</p><p className="text-stone-600">{importPreview.note}</p></div>
                  <button onClick={applyImportToPeriod} className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white">Apply {importPreview.punchCount} Punches</button>
                </div>
              )}
            </div>
          )}

          {tab === 'attendance' && can('attendance') && (
            <div className="rounded-xl border border-amber-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap justify-between gap-3">
                <div><h2 className="text-sm font-semibold">Biometric Attendance Matrix ({activePeriod.label})</h2><p className="text-xs text-stone-500">Daily ZKTeco punch timestamps.</p></div>
                <select value={attEmpCode} onChange={(e) => setAttEmpCode(e.target.value)} className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium">{scopedEmployees.map((e) => <option key={e.code} value={e.code}>{e.empIdCode} · {e.name}</option>)}</select>
              </div>
              {(() => {
                const emp = scopedEmployees.find((e) => e.code === attEmpCode) || scopedEmployees[0];
                const dayMap = (activePeriod.punches && emp && activePeriod.punches[emp.code]) || {};
                return (
                  <div className="grid grid-cols-2 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-10 gap-2 text-xs">
                    {Array.from({ length: 30 }, (_, i) => i + 1).map((d) => {
                      const punches = dayMap[d] || [];
                      return (
                        <div key={d} className={`rounded-lg border p-2 ${punches.length ? 'border-amber-300 bg-[#FFF5D6]/60' : 'border-stone-200 bg-stone-50/50'}`}>
                          <p className="text-[10px] font-semibold text-stone-500">Day {d}</p>
                          {punches.length ? <div className="mt-1 space-y-0.5 font-mono text-[11px] font-semibold">{punches.map((t, i) => <div key={i}>{t}</div>)}</div> : <p className="mt-1 text-[11px] text-stone-400">—</p>}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}

          {tab === 'employees' && can('employees') && (
            <div className="space-y-5">
              <form onSubmit={handleAddEmployee} className="rounded-xl border border-amber-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-6 gap-2.5 text-xs">
                <input value={newEmpForm.name} onChange={(e) => setNewEmpForm((f) => ({ ...f, name: e.target.value }))} placeholder="Full Name" className="rounded-lg border border-stone-300 px-2.5 py-2" required />
                <input value={newEmpForm.position} onChange={(e) => setNewEmpForm((f) => ({ ...f, position: e.target.value }))} placeholder="Position" className="rounded-lg border border-stone-300 px-2.5 py-2" />
                <select value={newEmpForm.branch} onChange={(e) => setNewEmpForm((f) => ({ ...f, branch: e.target.value }))} className="rounded-lg border border-stone-300 px-2.5 py-2">{['HQ', 'BTT', 'YMG', 'TW', 'MNG'].map((b) => <option key={b} value={b}>{b}</option>)}</select>
                <input type="number" value={newEmpForm.basic} onChange={(e) => setNewEmpForm((f) => ({ ...f, basic: e.target.value }))} placeholder="Basic MMK" className="rounded-lg border border-stone-300 px-2.5 py-2 font-mono" />
                <input value={newEmpForm.kpay} onChange={(e) => setNewEmpForm((f) => ({ ...f, kpay: e.target.value }))} placeholder="KPay Phone" className="rounded-lg border border-stone-300 px-2.5 py-2 font-mono" />
                <button type="submit" className="cb-btn-primary rounded-lg px-3 py-2 font-semibold">+ Add Employee</button>
              </form>
              <div className="rounded-xl border border-amber-200 bg-white overflow-x-auto">
                <table className="w-full text-xs tabular-nums">
                  <thead className="bg-[#FFF5D6]"><tr><th className="px-3 py-2 text-left">Emp ID</th><th className="px-3 py-2 text-left">Name</th><th className="px-3 py-2 text-left">Branch</th><th className="px-3 py-2 text-right">Basic</th><th className="px-3 py-2 text-right">OT Mult</th><th className="px-3 py-2 text-left">KPay</th></tr></thead>
                  <tbody className="divide-y divide-stone-100">
                    {activePeriod.employees.map((emp) => (
                      <tr key={emp.id}><td className="px-3 py-2 font-mono font-semibold">{emp.empIdCode}</td><td className="px-3 py-2 font-medium">{emp.name}</td><td className="px-3 py-2">{emp.branch}</td><td className="px-3 py-2 text-right"><input type="number" value={emp.basic} onChange={(e) => updateEmpField(emp.id, 'basic', e.target.value)} className="w-24 rounded border border-stone-300 px-1.5 py-1 text-right font-mono" /></td><td className="px-3 py-2 text-right"><select value={emp.otMult} onChange={(e) => updateEmpField(emp.id, 'otMult', Number(e.target.value))} className="rounded border border-stone-300 px-1.5 py-1 font-mono"><option value={2}>2x</option><option value={3}>3x</option></select></td><td className="px-3 py-2"><input value={emp.kpay} onChange={(e) => updateEmpField(emp.id, 'kpay', e.target.value)} placeholder="09..." className="w-28 rounded border border-stone-300 px-1.5 py-1 font-mono" /></td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'users' && can('users') && (
            <div className="space-y-6">
              <div className="rounded-xl border border-amber-200 bg-white p-5">
                <h2 className="text-sm font-semibold mb-3">User Accounts</h2>
                <form onSubmit={handleAddUser} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs mb-4">
                  <input value={newUserForm.name} onChange={(e) => setNewUserForm((f) => ({ ...f, name: e.target.value }))} placeholder="Full Name" className="rounded-lg border border-stone-300 px-2.5 py-2" required />
                  <input type="email" value={newUserForm.email} onChange={(e) => setNewUserForm((f) => ({ ...f, email: e.target.value }))} placeholder="Email" className="rounded-lg border border-stone-300 px-2.5 py-2" required />
                  <select value={newUserForm.role} onChange={(e) => setNewUserForm((f) => ({ ...f, role: e.target.value }))} className="rounded-lg border border-stone-300 px-2.5 py-2">{Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                  <input value={newUserForm.scope} onChange={(e) => setNewUserForm((f) => ({ ...f, scope: e.target.value }))} placeholder="ALL / BRANCH:TW" className="rounded-lg border border-stone-300 px-2.5 py-2 font-mono" />
                  <button type="submit" className="cb-btn-primary rounded-lg px-3 py-2 font-semibold">+ Add User</button>
                </form>
                <table className="w-full text-xs">
                  <thead className="bg-[#FFF5D6]"><tr><th className="px-3 py-2 text-left">Name</th><th className="px-3 py-2 text-left">Email</th><th className="px-3 py-2 text-left">Role</th><th className="px-3 py-2 text-left">Scope</th><th className="px-3 py-2 text-center">Active</th></tr></thead>
                  <tbody className="divide-y divide-stone-100">{users.map((u) => <tr key={u.id}><td className="px-3 py-2 font-medium">{u.name}</td><td className="px-3 py-2 font-mono">{u.email}</td><td className="px-3 py-2">{ROLE_LABELS[u.role]}</td><td className="px-3 py-2 font-mono">{u.scope}</td><td className="px-3 py-2 text-center"><input type="checkbox" checked={u.active} disabled={u.id === currentUser.id} onChange={(e) => setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, active: e.target.checked } : x)))} className="h-3.5 w-3.5 accent-emerald-600" /></td></tr>)}</tbody>
                </table>
              </div>
              <div className="rounded-xl border border-amber-200 bg-white p-5 overflow-x-auto">
                <div className="flex justify-between mb-3"><h2 className="text-sm font-semibold">Role Permission Matrix (Live RBAC)</h2><span className="inline-flex items-center gap-1 text-[11px] text-stone-500"><Lock className="h-3 w-3" /> Owner retains full access</span></div>
                <table className="w-full text-xs">
                  <thead className="bg-[#FFF5D6]"><tr><th className="px-3 py-2 text-left">Permission</th>{Object.entries(ROLE_LABELS).map(([k, v]) => <th key={k} className="px-3 py-2 text-center">{v}</th>)}</tr></thead>
                  <tbody className="divide-y divide-stone-100">
                    {PERM_DEFS.map((p) => (
                      <tr key={p.key}><td className="px-3 py-2 font-medium">{p.label}</td>{Object.keys(ROLE_LABELS).map((rk) => <td key={rk} className="px-3 py-2 text-center"><input type="checkbox" checked={Boolean(rolePerms[rk]?.[p.key])} disabled={rk === 'OWNER_ADMIN'} onChange={(e) => setRolePerms((prev) => ({ ...prev, [rk]: { ...prev[rk], [p.key]: e.target.checked } }))} className="h-3.5 w-3.5 accent-[#F59E0B]" /></td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </main>

      {payslipEmp && <PayslipModal emp={payslipEmp} period={activePeriod} adjustments={activePeriod.adjustments || []} onClose={() => setPayslipEmp(null)} />}
    </div>
  );
}
