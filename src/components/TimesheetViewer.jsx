import React, { useMemo, useState } from 'react';
import { Upload, Download, CalendarCheck2, Search } from 'lucide-react';

function getShiftStartMins(shiftStr) {
  const m = String(shiftStr || '09:00').match(/(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : 540;
}

function parseTimeMins(t) {
  const m = String(t || '').match(/(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function isSundayDay(periodKey, day) {
  const [y, m] = String(periodKey || '2026-11').split('-').map(Number);
  return new Date(y, (m || 11) - 1, day).getDay() === 0;
}

function daysInPeriod(periodKey) {
  const [y, m] = String(periodKey || '2026-11').split('-').map(Number);
  return new Date(y, m || 11, 0).getDate();
}

export default function TimesheetViewer({ activePeriod, scopedEmployees, onNavigateImport, onTogglePunch }) {
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [selectedCell, setSelectedCell] = useState(null);
  const [editInTime, setEditInTime] = useState('08:30');
  const [editOutTime, setEditOutTime] = useState('');

  const totalDays = daysInPeriod(activePeriod.key);
  const days = useMemo(() => Array.from({ length: totalDays }, (_, i) => i + 1), [totalDays]);
  const branches = useMemo(() => ['ALL', ...Array.from(new Set(scopedEmployees.map((e) => e.branch)))], [scopedEmployees]);

  const rows = useMemo(() => {
    return scopedEmployees.map((emp) => {
      const punchMap = (activePeriod.punches && activePeriod.punches[emp.code]) || {};
      const shiftMins = getShiftStartMins(emp.shift);
      let come = 0, off = 0, sunCome = 0, late = 0;

      const dayCells = days.map((d) => {
        const times = punchMap[d] || [];
        const isSun = isSundayDay(activePeriod.key, d);
        if (times.length > 0) {
          come += 1;
          const firstMins = parseTimeMins(times[0]);
          const isLate = !isSun && firstMins !== null && firstMins > shiftMins;
          if (isSun) sunCome += 1;
          if (isLate) late += 1;
          return { day: d, status: isSun ? 'SUN_COME' : isLate ? 'LATE' : 'COME', times, isSun };
        }
        if (!isSun) off += 1;
        return { day: d, status: isSun ? 'SUN_OFF' : 'OFF', times: [], isSun };
      });

      return { emp, dayCells, come, off, sunCome, late };
    });
  }, [scopedEmployees, activePeriod, days]);

  const filteredRows = useMemo(() => rows.filter((r) => {
    if (branchFilter !== 'ALL' && r.emp.branch !== branchFilter) return false;
    if (statusFilter === 'WITH_PUNCHES' && r.come === 0) return false;
    if (statusFilter === 'HAS_LATE' && r.late === 0) return false;
    if (statusFilter === 'HAS_OFF' && r.off === 0) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return r.emp.name.toLowerCase().includes(q) || r.emp.empIdCode.toLowerCase().includes(q) || r.emp.branch.toLowerCase().includes(q);
  }), [rows, branchFilter, statusFilter, search]);

  const summary = useMemo(() => filteredRows.reduce((acc, r) => {
    acc.come += r.come; acc.off += r.off; acc.sun += r.sunCome; acc.late += r.late;
    return acc;
  }, { come: 0, off: 0, sun: 0, late: 0 }), [filteredRows]);

  const exportCsv = () => {
    const headers = ['Emp ID', 'Name', 'Branch', ...days.map((d) => `Day ${d}`), 'Come', 'Off', 'Sun OT', 'Late'];
    const csvRows = filteredRows.map((r) => [
      r.emp.empIdCode, r.emp.name, r.emp.branch,
      ...r.dayCells.map((c) => (c.times.length ? c.times.join(' / ') : c.isSun ? 'SUN OFF' : 'OFF')),
      r.come, r.off, r.sunCome, r.late
    ]);
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [headers.map(esc).join(','), ...csvRows.map((row) => row.map(esc).join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cheesybites-timesheet-viewer-${activePeriod.key}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="rounded-xl border border-amber-300 bg-[#FFF5D6]/80 p-3.5"><p className="text-[11px] font-semibold text-[#38241B]/75">Staff Shown</p><p className="mt-1 font-mono text-xl font-bold text-[#38241B]">{filteredRows.length}</p></div>
        <div className="rounded-xl border border-emerald-200  bg-white p-3.5"><p className="text-[11px] font-semibold text-stone-500">Total Come Days</p><p className="mt-1 font-mono text-xl font-bold text-emerald-700">{summary.come}</p></div>
        <div className="rounded-xl border border-red-200  bg-white p-3.5"><p className="text-[11px] font-semibold text-stone-500">Weekday Off Days</p><p className="mt-1 font-mono text-xl font-bold text-[#E53935]">{summary.off}</p></div>
        <div className="rounded-xl border border-amber-200  bg-white p-3.5"><p className="text-[11px] font-semibold text-stone-500">Sunday OT Come</p><p className="mt-1 font-mono text-xl font-bold text-[#38241B]">{summary.sun}</p></div>
        <div className="rounded-xl border border-orange-200  bg-white p-3.5"><p className="text-[11px] font-semibold text-stone-500">Late Check-ins</p><p className="mt-1 font-mono text-xl font-bold text-[#EA580C]">{summary.late}</p></div>
      </div>

      <div className="rounded-xl border border-amber-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-stone-400 absolute left-2.5 top-2.5" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" className="rounded-lg border border-stone-300 pl-8 pr-3 py-1.5 text-xs focus:border-[#F59E0B] focus:outline-none" />
            </div>
            <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs">
              {branches.map((b) => <option key={b} value={b}>{b === 'ALL' ? 'All Branches' : `Branch ${b}`}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs">
              <option value="ALL">All Staff</option>
              <option value="WITH_PUNCHES">With Uploaded Punches</option>
              <option value="HAS_LATE">Has Late Check-ins</option>
              <option value="HAS_OFF">Has Weekday Off Days</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={onNavigateImport} className="cb-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"><Upload className="h-3.5 w-3.5" /> Upload Timesheet</button>
            <button onClick={exportCsv} className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium hover:bg-stone-50"><Download className="h-3.5 w-3.5" /> Export CSV</button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-stone-100 text-[11px]">
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded bg-emerald-500" /> Come (On Time)</span>
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded bg-[#EA580C]" /> Come (Late)</span>
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded bg-[#FFC928]" /> Sunday Come (1.5x OT)</span>
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded bg-rose-100 border border-rose-300" /> Off / No Punch</span>
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded bg-stone-200" /> Sunday Rest</span>
          <span className="ml-auto text-stone-500">Click any cell to mark Come / Off</span>
        </div>
      </div>

      {selectedCell && (
        <div className="rounded-xl border border-amber-300 bg-[#FFF5D6] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <CalendarCheck2 className="h-4 w-4 text-[#38241B]" />
            <span><strong>{selectedCell.emp.empIdCode} · {selectedCell.emp.name}</strong> — {activePeriod.label} Day <strong>{selectedCell.day}</strong> {selectedCell.times.length ? `(${selectedCell.times.join(', ')})` : '(OFF)'}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1 text-[11px] text-stone-600">In
              <input type="time" value={editInTime} onChange={(e) => setEditInTime(e.target.value)} className="rounded-lg border border-amber-300 bg-white px-2 py-1 font-mono text-xs" />
            </label>
            <label className="inline-flex items-center gap-1 text-[11px] text-stone-600">Out
              <input type="time" value={editOutTime} onChange={(e) => setEditOutTime(e.target.value)} className="rounded-lg border border-amber-300 bg-white px-2 py-1 font-mono text-xs" />
            </label>
            <button onClick={() => { const t = editOutTime.trim() ? [editInTime.trim() || '08:30', editOutTime.trim()] : [editInTime.trim() || '08:30']; onTogglePunch(selectedCell.emp.code, selectedCell.day, t); setSelectedCell(null); }} className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white">Save Come</button>
            <button onClick={() => { onTogglePunch(selectedCell.emp.code, selectedCell.day, ['08:30', '18:00']); setSelectedCell(null); }} className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 font-medium text-emerald-900">08:30–18:00</button>
            <button onClick={() => { onTogglePunch(selectedCell.emp.code, selectedCell.day, ['09:20', '18:00']); setSelectedCell(null); }} className="rounded-lg border border-orange-300 bg-orange-50 px-2.5 py-1.5 font-medium text-orange-900">Late 09:20</button>
            <button onClick={() => { onTogglePunch(selectedCell.emp.code, selectedCell.day, []); setSelectedCell(null); }} className="rounded-lg bg-[#DC2626] px-3 py-1.5 font-semibold text-white">Mark Off</button>
            <button onClick={() => setSelectedCell(null)} className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-stone-600">Close</button>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-amber-200 bg-white overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[11px] tabular-nums">
            <thead>
              <tr className="bg-[#FFF5D6] text-[#38241B]">
                <th className="sticky left-0 z-10 bg-[#FFF5D6] border-b border-r border-amber-200 px-3 py-2.5 text-left min-w-[180px]">Staff ({activePeriod.label})</th>
                {days.map((d) => {
                  const sun = isSundayDay(activePeriod.key, d);
                  return <th key={d} className={`border-b border-r border-amber-200/70 px-1 py-2 text-center min-w-[38px] ${sun ? 'bg-amber-200/70 font-bold' : ''}`}><div>{d}</div>{sun && <div className="text-[9px]">Sun</div>}</th>;
                })}
                <th className="border-b border-l border-amber-200 px-2 py-2 text-center bg-emerald-50 text-emerald-900">Come</th>
                <th className="border-b border-amber-200 px-2 py-2 text-center bg-rose-50 text-[#E53935]">Off</th>
                <th className="border-b border-amber-200 px-2 py-2 text-center bg-amber-100 text-[#38241B]">Sun</th>
                <th className="border-b border-amber-200 px-2 py-2 text-center bg-orange-50 text-[#EA580C]">Late</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filteredRows.map((r) => (
                <tr key={r.emp.id} className="hover:bg-amber-50/30">
                  <td className="sticky left-0 z-10 bg-white border-r border-amber-200 px-3 py-2">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-mono font-bold text-[#38241B]">{r.emp.empIdCode}</span>
                      <span className="rounded bg-[#FFF5D6] px-1.5 py-0.5 text-[9px] font-bold text-[#38241B]">{r.emp.branch}</span>
                    </div>
                    <p className="truncate font-medium text-[#38241B] max-w-[155px]">{r.emp.name}</p>
                  </td>
                  {r.dayCells.map((cell) => {
                    let cls = 'bg-rose-50/70 text-rose-400 hover:bg-rose-100', label = 'Off';
                    if (cell.status === 'COME') { cls = 'bg-emerald-100 text-emerald-900 font-semibold hover:bg-emerald-200'; label = cell.times[0]; }
                    else if (cell.status === 'LATE') { cls = 'bg-orange-100 text-orange-900 font-semibold hover:bg-orange-200'; label = cell.times[0]; }
                    else if (cell.status === 'SUN_COME') { cls = 'bg-[#FFC928] text-[#38241B] font-bold hover:bg-[#F5BC18]'; label = cell.times[0]; }
                    else if (cell.status === 'SUN_OFF') { cls = 'bg-stone-100 text-stone-400 hover:bg-stone-200'; label = '—'; }
                    return (
                      <td key={cell.day} className="border-r border-stone-100 p-0.5 text-center">
                        <button type="button" onClick={() => { setSelectedCell({ emp: r.emp, day: cell.day, times: cell.times }); setEditInTime(cell.times[0] || '08:30'); setEditOutTime(cell.times[1] || ''); }} title={`${r.emp.name} · Day ${cell.day}: ${cell.times.length ? cell.times.join(' / ') : cell.isSun ? 'Sunday Rest' : 'OFF'}`} className={`w-full rounded px-0.5 py-1.5 font-mono text-[10px] leading-none ${cls}`}>{label}</button>
                      </td>
                    );
                  })}
                  <td className="border-l border-amber-200 bg-emerald-50/60 px-2 py-2 text-center font-mono font-bold text-emerald-800">{r.come}</td>
                  <td className="bg-rose-50/60 px-2 py-2 text-center font-mono font-bold text-[#E53935]">{r.off}</td>
                  <td className="bg-amber-50/60 px-2 py-2 text-center font-mono font-bold text-[#38241B]">{r.sunCome}</td>
                  <td className="bg-orange-50/60 px-2 py-2 text-center font-mono font-bold text-[#EA580C]">{r.late}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-[#FFF5D6]/80 font-mono font-bold text-[#38241B] border-t border-amber-300">
                <td className="sticky left-0 z-10 bg-[#FFF5D6] border-r border-amber-200 px-3 py-2 text-left font-sans text-xs">Daily Come Count</td>
                {days.map((d, idx) => <td key={d} className="border-r border-amber-200/70 px-1 py-2 text-center text-[10px]">{filteredRows.reduce((s, r) => s + (r.dayCells[idx]?.times.length ? 1 : 0), 0)}</td>)}
                <td className="border-l border-amber-200 px-2 py-2 text-center text-emerald-800">{summary.come}</td>
                <td className="px-2 py-2 text-center text-[#E53935]">{summary.off}</td>
                <td className="px-2 py-2 text-center">{summary.sun}</td>
                <td className="px-2 py-2 text-center text-[#EA580C]">{summary.late}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
