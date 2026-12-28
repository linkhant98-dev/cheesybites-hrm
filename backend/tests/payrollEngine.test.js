const test = require('node:test');
const assert = require('node:assert/strict');
const {
  extractPunchTimes,
  evaluateDailyAttendance,
  calculateHalfSplitIncentive,
  calculateEmployeePayroll,
} = require('../src/domain/payrollEngine');

test('BR-01: extractPunchTimes parses single, newline, and concatenated ZKTeco punches', () => {
  assert.deepEqual(extractPunchTimes('08:09'), ['08:09']);
  assert.deepEqual(extractPunchTimes('08:0418:44'), ['08:04', '18:44']);
  assert.deepEqual(extractPunchTimes('07:53\n19:01'), ['07:53', '19:01']);
  assert.deepEqual(extractPunchTimes(''), []);
});

test('BR-02 & BR-04: evaluateDailyAttendance detects Early OT, Late Mins, Evening OT, and Sunday OT', () => {
  const shift09 = {
    start_time: '09:00',
    end_time: '18:00',
    grace_minutes: 0,
    early_ot_window_start: '08:00',
    early_ot_window_end: '08:15',
    early_ot_credit_hrs: 1.0,
  };

  // Early OT window (08:00-08:15)
  const early = evaluateDailyAttendance({
    workDate: '2026-11-02', // Monday
    punches: ['08:09'],
    shift: shift09,
  });
  assert.equal(early.status, 'PRESENT');
  assert.equal(early.earlyOtHours, 1.0);
  assert.equal(early.halfPeriod, 1);

  // Late check-in (09:15 on 09:00 shift => 15 late mins)
  const late = evaluateDailyAttendance({
    workDate: '2026-11-18', // Wednesday (Half 2)
    punches: ['09:15'],
    shift: shift09,
  });
  assert.equal(late.status, 'LATE');
  assert.equal(late.lateMinutes, 15);
  assert.equal(late.halfPeriod, 2);

  // Driver with punch-out (18:44 on 18:00 shift => 0.73 hrs evening OT)
  const driverDay = evaluateDailyAttendance({
    workDate: '2026-11-04',
    punches: ['08:04', '18:44'],
    shift: shift09,
    tracksPunchOut: true,
  });
  assert.equal(driverDay.earlyOtHours, 1.0);
  assert.equal(driverDay.eveningOtHours, 0.73);

  // Sunday punch => SUNDAY_OT
  const sunday = evaluateDailyAttendance({
    workDate: '2026-11-15', // Sunday
    punches: ['08:28'],
    shift: shift09,
  });
  assert.equal(sunday.status, 'SUNDAY_OT');
  assert.equal(sunday.isSundayOt, true);
});

test('BR-06: Half-month split incentive returns 100%, 50%, or numeric 0', () => {
  assert.equal(calculateHalfSplitIncentive(50000, 0, 0), 50000);
  assert.equal(calculateHalfSplitIncentive(50000, 2, 0), 25000);
  assert.equal(calculateHalfSplitIncentive(50000, 0, 1), 25000);
  assert.equal(calculateHalfSplitIncentive(50000, 1, 1), 0);
  assert.equal(typeof calculateHalfSplitIncentive(50000, 1, 1), 'number');
});

test('BR-05..BR-11: Matches verified Cheesy Bites Nov 2026 payroll for Aye Pwint Phyu (app)', () => {
  const result = calculateEmployeePayroll({
    employee: {
      basic_salary: 500000,
      no_leave_incentive_base: 100000,
      on_time_incentive_base: 50000,
      sales_bonus_base: 0,
      ot_multiplier: 3.0,
      sunday_ot_multiplier: 1.5,
      fixed_payroll_only: false,
    },
    attendanceSummary: {
      working_days: 7,
      late_times_1: 2,
      late_times_2: 0,
      total_late_mins: 0,
      leave_days_1: 0,
      leave_days_2: 0,
      ot_hours: 16.4166666667,
      sunday_ot_days: 0,
    },
    kpiItems: [
      { kpi_criterion_id: 1, code: 'MGR_WHOLESALE', title_en: 'Wholesale', title_my: 'Wholesale', max_bonus_amount: 100000, score_pct: 0.8 },
      { kpi_criterion_id: 2, code: 'MGR_LEADERSHIP', title_en: 'Leadership', title_my: 'Leadership', max_bonus_amount: 100000, score_pct: 0.8 },
    ],
    advanceSalary: 280000,
  });

  // Matches Salary!BV3 = 607,604.17 MMK
  assert.equal(result.on_time_incentive_pay, 25000);
  assert.equal(result.no_leave_incentive_pay, 100000);
  assert.equal(result.hourly_ot_pay, 102604.17);
  assert.equal(result.total_skill_bonus_pay, 160000);
  assert.equal(result.net_salary, 607604.17);
});

test('BR-08 & BR-09: Matches verified Cheesy Bites Nov 2026 payroll for Aung Kyaw Hein (akh - BTT)', () => {
  const result = calculateEmployeePayroll({
    employee: {
      basic_salary: 350000,
      no_leave_incentive_base: 50000,
      on_time_incentive_base: 50000,
      sales_bonus_base: 80000,
      ot_multiplier: 3.0,
      sunday_ot_multiplier: 1.5,
      fixed_payroll_only: false,
    },
    attendanceSummary: {
      working_days: 25,
      late_times_1: 0,
      late_times_2: 0,
      total_late_mins: 0,
      leave_days_1: 0,
      leave_days_2: 0,
      ot_hours: 0,
      sunday_ot_days: 1,
    },
    salesTarget: { target_amount: 400000, actual_amount: 664500 },
    kpiItems: [
      { kpi_criterion_id: 8, code: 'KIT_CLEAN', title_en: 'Clean', title_my: 'Clean', max_bonus_amount: 30000, score_pct: 0.8 },
      { kpi_criterion_id: 9, code: 'KIT_DAMAGE', title_en: 'Damage', title_my: 'Damage', max_bonus_amount: 30000, score_pct: 0.8 },
      { kpi_criterion_id: 10, code: 'KIT_PACKAGING', title_en: 'Pack', title_my: 'Pack', max_bonus_amount: 30000, score_pct: 0.9 },
      { kpi_criterion_id: 11, code: 'KIT_FEEDBACK', title_en: 'Feedback', title_my: 'Feedback', max_bonus_amount: 30000, score_pct: 0.9 },
      { kpi_criterion_id: 12, code: 'KIT_STOCK', title_en: 'Stock', title_my: 'Stock', max_bonus_amount: 30000, score_pct: 0.9 },
    ],
    advanceSalary: 0,
  });

  // Matches Salary!BV9 = 649,400.00 MMK
  assert.equal(result.sales_bonus_pay, 52900);
  assert.equal(result.sunday_ot_pay, 17500);
  assert.equal(result.total_skill_bonus_pay, 129000);
  assert.equal(result.net_salary, 649400);
});
