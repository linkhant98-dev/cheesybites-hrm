/**
 * Cheesy Bites Co., Ltd. — Pure Payroll & Attendance Domain Engine
 * Implements verified business rules BR-01 through BR-12 without I/O side effects.
 */

const HHMM_REGEX = /\d{2}:\d{2}/g;

/**
 * BR-01: Extract all HH:MM timestamps from a ZKTeco Att.log report cell.
 * Handles single punches ("08:09"), newline-separated ("08:04\n18:44"),
 * and concatenated strings ("08:0418:44").
 */
function extractPunchTimes(rawValue) {
  if (rawValue === null || rawValue === undefined) return [];
  const str = String(rawValue).trim();
  if (!str) return [];
  const matches = str.match(HHMM_REGEX);
  return matches ? [...matches].sort() : [];
}

/**
 * Convert "HH:MM" or "HH:MM:SS" to minutes since midnight.
 */
function timeToMinutes(timeStr) {
  if (!timeStr) return null;
  const parts = String(timeStr).trim().split(':');
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

/**
 * BR-02 & BR-04: Evaluate a single employee's daily punch record against their shift.
 */
function evaluateDailyAttendance({
  workDate,
  punches,
  shift,
  tracksPunchOut = false,
}) {
  const dateObj = new Date(`${workDate}T00:00:00Z`);
  const dayOfMonth = dateObj.getUTCDate();
  const halfPeriod = dayOfMonth <= 15 ? 1 : 2;
  const isSunday = dateObj.getUTCDay() === 0;

  if (!punches || punches.length === 0) {
    return {
      workDate,
      halfPeriod,
      isSunday,
      checkInTime: null,
      checkOutTime: null,
      status: 'OFF',
      lateMinutes: 0,
      earlyOtHours: 0,
      eveningOtHours: 0,
      isSundayOt: false,
    };
  }

  const checkInTime = punches[0];
  const checkOutTime = punches.length > 1 ? punches[punches.length - 1] : null;
  const checkInMin = timeToMinutes(checkInTime);
  const checkOutMin = checkOutTime ? timeToMinutes(checkOutTime) : null;

  const shiftStartMin = timeToMinutes(shift?.start_time || '09:00');
  const shiftEndMin = timeToMinutes(shift?.end_time || '18:00');
  const graceMins = Number(shift?.grace_minutes || 0);
  const earlyStartMin = shift?.early_ot_window_start
    ? timeToMinutes(shift.early_ot_window_start)
    : null;
  const earlyEndMin = shift?.early_ot_window_end
    ? timeToMinutes(shift.early_ot_window_end)
    : null;
  const earlyCreditHrs = Number(shift?.early_ot_credit_hrs ?? 1.0);

  // Sunday / Off-day punch counts as Sunday OT (BR-04d)
  if (isSunday) {
    return {
      workDate,
      halfPeriod,
      isSunday: true,
      checkInTime,
      checkOutTime,
      status: 'SUNDAY_OT',
      lateMinutes: 0,
      earlyOtHours: 0,
      eveningOtHours: 0,
      isSundayOt: true,
    };
  }

  // Late detection (BR-02)
  let lateMinutes = 0;
  if (checkInMin !== null && shiftStartMin !== null && checkInMin > shiftStartMin + graceMins) {
    lateMinutes = checkInMin - shiftStartMin;
  }

  // Early check-in OT (BR-04a): e.g. 08:00..08:15 on 09:00 shift -> 1.0 hr OT
  let earlyOtHours = 0;
  if (
    earlyStartMin !== null &&
    earlyEndMin !== null &&
    checkInMin !== null &&
    checkInMin >= earlyStartMin &&
    checkInMin <= earlyEndMin
  ) {
    earlyOtHours = earlyCreditHrs;
  }

  // Evening post-shift OT (BR-04b): only when employee tracks punch-out and punched after shift end
  let eveningOtHours = 0;
  if (tracksPunchOut && checkOutMin !== null && shiftEndMin !== null && checkOutMin > shiftEndMin) {
    eveningOtHours = round2((checkOutMin - shiftEndMin) / 60);
  }

  return {
    workDate,
    halfPeriod,
    isSunday: false,
    checkInTime,
    checkOutTime,
    status: lateMinutes > 0 ? 'LATE' : 'PRESENT',
    lateMinutes,
    earlyOtHours,
    eveningOtHours,
    isSundayOt: false,
  };
}

/**
 * BR-06: Half-Month Split Incentive Rule (No-Leave & On-Time).
 * - 0 in both halves => 100%
 * - >0 in exactly one half => 50%
 * - >0 in both halves => 0 (numeric 0, fixing legacy Excel string "0")
 */
function calculateHalfSplitIncentive(baseAmount, half1Count, half2Count) {
  const base = Number(baseAmount || 0);
  const h1 = Number(half1Count || 0);
  const h2 = Number(half2Count || 0);
  if (base <= 0) return 0;
  if (h1 > 0 && h2 > 0) return 0;
  if (h1 <= 0 && h2 <= 0) return round2(base);
  return round2(base * 0.5);
}

/**
 * BR-05..BR-11: Calculate a single employee's complete monthly payroll line.
 */
function calculateEmployeePayroll({
  employee,
  attendanceSummary,
  salesTarget = { target_amount: 0, actual_amount: 0 },
  kpiItems = [],
  advanceSalary = 0,
  quarterlyBonusPct = 0,
  otherDeductions = 0,
}) {
  const basic = Number(employee.basic_salary || 0);

  // Fixed-payroll-only staff (e.g., amh, slpo, tpsw)
  if (employee.fixed_payroll_only) {
    const net = round2(basic - Number(advanceSalary || 0) - Number(otherDeductions || 0));
    return {
      working_days: attendanceSummary.working_days || 0,
      late_times_1: 0,
      late_times_2: 0,
      total_late_mins: 0,
      leave_days_1: 0,
      leave_days_2: 0,
      ot_hours: 0,
      sunday_ot_days: 0,
      basic_salary: basic,
      leave_deduction: 0,
      earned_basic: basic,
      no_leave_incentive_pay: 0,
      on_time_incentive_pay: 0,
      sales_bonus_pct: 0,
      sales_bonus_pay: 0,
      hourly_ot_pay: 0,
      sunday_ot_pay: 0,
      total_ot_pay: 0,
      total_skill_bonus_pay: 0,
      quarterly_bonus_pay: 0,
      late_mins_deduction: 0,
      advance_salary: round2(Number(advanceSalary || 0)),
      other_deductions: round2(Number(otherDeductions || 0)),
      gross_pay: basic,
      total_deductions: round2(Number(advanceSalary || 0) + Number(otherDeductions || 0)),
      net_salary: net,
      kpi_breakdown: [],
    };
  }

  const lateTimes1 = Number(attendanceSummary.late_times_1 || 0);
  const lateTimes2 = Number(attendanceSummary.late_times_2 || 0);
  const totalLateMins = Number(attendanceSummary.total_late_mins || 0);
  const leaveDays1 = Number(attendanceSummary.leave_days_1 || 0);
  const leaveDays2 = Number(attendanceSummary.leave_days_2 || 0);
  const otHours = Number(attendanceSummary.ot_hours || 0);
  const sundayOtDays = Number(attendanceSummary.sunday_ot_days || 0);

  // BR-05: Prorated basic & leave deduction
  const leaveDeduction = round2((basic / 30) * (leaveDays1 + leaveDays2));
  const earnedBasic = round2(basic - leaveDeduction);

  // BR-06: Incentives
  const noLeaveIncentivePay = calculateHalfSplitIncentive(
    employee.no_leave_incentive_base,
    leaveDays1,
    leaveDays2
  );
  const onTimeIncentivePay = calculateHalfSplitIncentive(
    employee.on_time_incentive_base,
    lateTimes1,
    lateTimes2
  );

  // BR-07: Overtime Pay
  const otMult = Number(employee.ot_multiplier || 2.0);
  const sunMult = Number(employee.sunday_ot_multiplier || 1.5);
  const hourlyOtPay = round2((basic / 30 / 8) * otHours * otMult);
  const sundayOtPay = round2((basic / 30) * sundayOtDays * sunMult);
  const totalOtPay = round2(hourlyOtPay + sundayOtPay);

  // BR-08: Kitchen / Outlet Sales Bonus (floored at 0)
  const targetAmt = Number(salesTarget?.target_amount || 0);
  const actualAmt = Number(salesTarget?.actual_amount || 0);
  const rawSalesPct = targetAmt > 0 ? actualAmt / targetAmt - 1 : 0;
  const salesBonusPct = rawSalesPct > 0 ? Number(rawSalesPct.toFixed(6)) : 0;
  const salesBonusPay = round2(salesBonusPct * Number(employee.sales_bonus_base || 0));

  // BR-09: Normalized Skill/KPI Bonuses + Quarterly Bonus
  const kpiBreakdown = kpiItems.map((item) => {
    const maxAmt = Number(item.max_bonus_amount || 0);
    const pct = Number(item.score_pct || 0);
    const payout = round2(maxAmt * pct);
    return {
      kpi_criterion_id: item.kpi_criterion_id,
      code: item.code,
      title_en: item.title_en,
      title_my: item.title_my,
      max_bonus_amount: maxAmt,
      score_pct: pct,
      payout_amount: payout,
    };
  });
  const totalSkillBonusPay = round2(
    kpiBreakdown.reduce((sum, k) => sum + k.payout_amount, 0)
  );
  const quarterlyBonusPay = round2(basic * Number(quarterlyBonusPct || 0));

  // BR-10: Late Minutes Deduction (2x per-minute rate)
  const lateMinsDeduction = round2((basic / 30 / 8 / 60) * totalLateMins * 2);

  // BR-11: Gross, Deductions & Net Salary
  const adv = round2(Number(advanceSalary || 0));
  const otherDed = round2(Number(otherDeductions || 0));
  const grossPay = round2(
    earnedBasic +
      noLeaveIncentivePay +
      onTimeIncentivePay +
      salesBonusPay +
      totalOtPay +
      totalSkillBonusPay +
      quarterlyBonusPay
  );
  const totalDeductions = round2(adv + lateMinsDeduction + otherDed);
  const netSalary = round2(grossPay - totalDeductions);

  return {
    working_days: Number(attendanceSummary.working_days || 0),
    late_times_1: lateTimes1,
    late_times_2: lateTimes2,
    total_late_mins: totalLateMins,
    leave_days_1: leaveDays1,
    leave_days_2: leaveDays2,
    ot_hours: round2(otHours),
    sunday_ot_days: sundayOtDays,
    basic_salary: basic,
    leave_deduction: leaveDeduction,
    earned_basic: earnedBasic,
    no_leave_incentive_pay: noLeaveIncentivePay,
    on_time_incentive_pay: onTimeIncentivePay,
    sales_bonus_pct: salesBonusPct,
    sales_bonus_pay: salesBonusPay,
    hourly_ot_pay: hourlyOtPay,
    sunday_ot_pay: sundayOtPay,
    total_ot_pay: totalOtPay,
    total_skill_bonus_pay: totalSkillBonusPay,
    quarterly_bonus_pay: quarterlyBonusPay,
    late_mins_deduction: lateMinsDeduction,
    advance_salary: adv,
    other_deductions: otherDed,
    gross_pay: grossPay,
    total_deductions: totalDeductions,
    net_salary: netSalary,
    kpi_breakdown: kpiBreakdown,
  };
}

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

module.exports = {
  extractPunchTimes,
  timeToMinutes,
  evaluateDailyAttendance,
  calculateHalfSplitIncentive,
  calculateEmployeePayroll,
  round2,
};
