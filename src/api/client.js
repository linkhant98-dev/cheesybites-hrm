const API_BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: options.body instanceof FormData ? undefined : { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getPeriods: () => request('/periods'),
  createPeriod: (period_year, period_month) =>
    request('/periods', { method: 'POST', body: JSON.stringify({ period_year, period_month }) }),
  getEmployees: () => request('/employees'),
  importTimesheet: (periodId, file) => {
    const form = new FormData();
    form.append('period_id', String(periodId));
    form.append('file', file);
    return request('/imports/timesheet', { method: 'POST', body: form });
  },
  getAttendance: (periodId) => request(`/attendance/${periodId}`),
  updateDailyAttendance: (id, payload) =>
    request(`/attendance/daily/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  getMonthlyInputs: (periodId) => request(`/monthly-inputs/${periodId}`),
  saveMonthlyInputs: (periodId, payload) =>
    request(`/monthly-inputs/${periodId}`, { method: 'PUT', body: JSON.stringify(payload) }),
  calculatePayroll: (periodId) =>
    request(`/payroll/${periodId}/calculate`, { method: 'POST', body: JSON.stringify({}) }),
  getPayroll: (periodId) => request(`/payroll/${periodId}`),
  updatePeriodStatus: (periodId, status) =>
    request(`/payroll/${periodId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  getPayslip: (payrollLineId) => request(`/payslips/${payrollLineId}`),
  exportPayrollUrl: (periodId) => `${API_BASE}/payroll/${periodId}/export`,
};

export function formatMmk(value) {
  const n = Number(value || 0);
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(Math.round(n));
}
