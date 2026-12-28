const XLSX = require('xlsx');
const { pool } = require('../db/pool');
const { calculateEmployeePayroll, round2 } = require('../domain/payrollEngine');

/**
 * Execute payroll calculation for a period and persist snapshot to payroll_runs,
 * payroll_lines, and payroll_line_kpi_items atomically.
 */
async function calculatePayrollForPeriod(periodId, calculatedBy = 'HR') {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const periodRes = await client.query(
      'SELECT * FROM payroll_periods WHERE id = $1 FOR UPDATE',
      [periodId]
    );
    if (periodRes.rowCount === 0) {
      throw new Error(`Payroll period #${periodId} not found.`);
    }
    const period = periodRes.rows[0];
    if (['APPROVED', 'PAID'].includes(period.status)) {
      throw new Error(`Cannot recalculate payroll in ${period.status} status.`);
    }

    const empRes = await client.query(`
      SELECT e.*, d.name AS department_name, b.code AS branch_code, b.name AS branch_name
      FROM employees e
      LEFT JOIN departments d ON d.id = e.department_id
      LEFT JOIN branches b ON b.id = e.branch_id
      WHERE e.is_active = TRUE
      ORDER BY e.id ASC
    `);

    // Aggregate daily attendance per employee
    const attRes = await client.query(`
      SELECT
        employee_id,
        COUNT(*) FILTER (WHERE status IN ('PRESENT', 'LATE', 'SUNDAY_OT'))::int AS working_days,
        COUNT(*) FILTER (WHERE status = 'LATE' AND half_period = 1)::int AS late_times_1,
        COUNT(*) FILTER (WHERE status = 'LATE' AND half_period = 2)::int AS late_times_2,
        COALESCE(SUM(late_minutes), 0)::int AS total_late_mins,
        COUNT(*) FILTER (WHERE status = 'LEAVE' AND half_period = 1)::numeric AS leave_days_1,
        COUNT(*) FILTER (WHERE status = 'LEAVE' AND half_period = 2)::numeric AS leave_days_2,
        COALESCE(SUM(early_ot_hours + evening_ot_hours + manual_ot_hours), 0)::numeric AS ot_hours,
        COUNT(*) FILTER (WHERE is_sunday_ot = TRUE)::numeric AS sunday_ot_days
      FROM attendance_daily
      WHERE payroll_period_id = $1
      GROUP BY employee_id
    `, [periodId]);
    const attMap = new Map(attRes.rows.map((r) => [r.employee_id, r]));

    // Load HR adjustments / overrides
    const adjRes = await client.query(
      'SELECT * FROM monthly_employee_adjustments WHERE payroll_period_id = $1',
      [periodId]
    );
    const adjMap = new Map(adjRes.rows.map((r) => [r.employee_id, r]));

    // Load sales targets & actuals
    const salesRes = await client.query(
      'SELECT * FROM monthly_sales_targets WHERE payroll_period_id = $1',
      [periodId]
    );
    const salesMap = new Map(salesRes.rows.map((r) => [r.employee_id, r]));

    // Load advances sum per employee
    const advRes = await client.query(
      `SELECT employee_id, COALESCE(SUM(amount), 0)::numeric AS total_advance
       FROM salary_advances
       WHERE payroll_period_id = $1
       GROUP BY employee_id`,
      [periodId]
    );
    const advMap = new Map(advRes.rows.map((r) => [r.employee_id, Number(r.total_advance)]));

    // Load normalized KPI allocations + monthly scores
    const kpiRes = await client.query(`
      SELECT
        eka.employee_id,
        eka.kpi_criterion_id,
        eka.max_bonus_amount,
        kc.code,
        kc.title_en,
        kc.title_my,
        COALESCE(mks.score_pct, 0) AS score_pct
      FROM employee_kpi_allocations eka
      JOIN kpi_criteria kc ON kc.id = eka.kpi_criterion_id
      LEFT JOIN monthly_kpi_scores mks
        ON mks.employee_id = eka.employee_id
       AND mks.kpi_criterion_id = eka.kpi_criterion_id
       AND mks.payroll_period_id = $1
      ORDER BY kc.display_order ASC
    `, [periodId]);

    const kpiMap = new Map();
    for (const row of kpiRes.rows) {
      if (!kpiMap.has(row.employee_id)) kpiMap.set(row.employee_id, []);
      kpiMap.get(row.employee_id).push(row);
    }

    // Create next payroll_run version
    const nextRunRes = await client.query(
      'SELECT COALESCE(MAX(run_number), 0) + 1 AS next_run FROM payroll_runs WHERE payroll_period_id = $1',
      [periodId]
    );
    const runNumber = nextRunRes.rows[0].next_run;

    const runRes = await client.query(
      `INSERT INTO payroll_runs (payroll_period_id, run_number, calculated_by)
       VALUES ($1, $2, $3) RETURNING id`,
      [periodId, runNumber, calculatedBy]
    );
    const runId = runRes.rows[0].id;

    let totalGross = 0;
    let totalDed = 0;
    let totalNet = 0;

    for (const emp of empRes.rows) {
      const baseAtt = attMap.get(emp.id) || {
        working_days: 0,
        late_times_1: 0,
        late_times_2: 0,
        total_late_mins: 0,
        leave_days_1: 0,
        leave_days_2: 0,
        ot_hours: 0,
        sunday_ot_days: 0,
      };
      const adj = adjMap.get(emp.id) || {};

      const attendanceSummary = {
        working_days: baseAtt.working_days,
        late_times_1: adj.late_times_1_override ?? baseAtt.late_times_1,
        late_times_2: adj.late_times_2_override ?? baseAtt.late_times_2,
        total_late_mins: adj.late_mins_override ?? baseAtt.total_late_mins,
        leave_days_1: adj.leave_days_1_override ?? baseAtt.leave_days_1,
        leave_days_2: adj.leave_days_2_override ?? baseAtt.leave_days_2,
        ot_hours: adj.manual_ot_hours_override ?? baseAtt.ot_hours,
        sunday_ot_days: adj.sunday_ot_days_override ?? baseAtt.sunday_ot_days,
      };

      const calc = calculateEmployeePayroll({
        employee: emp,
        attendanceSummary,
        salesTarget: salesMap.get(emp.id),
        kpiItems: kpiMap.get(emp.id) || [],
        advanceSalary: advMap.get(emp.id) || 0,
        quarterlyBonusPct: adj.quarterly_bonus_pct || 0,
        otherDeductions: adj.other_deductions || 0,
      });

      totalGross = round2(totalGross + calc.gross_pay);
      totalDed = round2(totalDed + calc.total_deductions);
      totalNet = round2(totalNet + calc.net_salary);

      const lineRes = await client.query(
        `INSERT INTO payroll_lines (
          payroll_run_id, employee_id, working_days,
          late_times_1, late_times_2, total_late_mins,
          leave_days_1, leave_days_2, ot_hours, sunday_ot_days,
          basic_salary, leave_deduction, earned_basic,
          no_leave_incentive_pay, on_time_incentive_pay,
          sales_bonus_pct, sales_bonus_pay,
          hourly_ot_pay, sunday_ot_pay, total_ot_pay,
          total_skill_bonus_pay, quarterly_bonus_pay,
          late_mins_deduction, advance_salary, other_deductions,
          gross_pay, total_deductions, net_salary
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
          $11,$12,$13,$14,$15,$16,$17,$18,$19,$20,
          $21,$22,$23,$24,$25,$26,$27,$28
        ) RETURNING id`,
        [
          runId, emp.id, calc.working_days,
          calc.late_times_1, calc.late_times_2, calc.total_late_mins,
          calc.leave_days_1, calc.leave_days_2, calc.ot_hours, calc.sunday_ot_days,
          calc.basic_salary, calc.leave_deduction, calc.earned_basic,
          calc.no_leave_incentive_pay, calc.on_time_incentive_pay,
          calc.sales_bonus_pct, calc.sales_bonus_pay,
          calc.hourly_ot_pay, calc.sunday_ot_pay, calc.total_ot_pay,
          calc.total_skill_bonus_pay, calc.quarterly_bonus_pay,
          calc.late_mins_deduction, calc.advance_salary, calc.other_deductions,
          calc.gross_pay, calc.total_deductions, calc.net_salary,
        ]
      );

      for (const kpi of calc.kpi_breakdown) {
        await client.query(
          `INSERT INTO payroll_line_kpi_items
            (payroll_line_id, kpi_criterion_id, max_bonus_amount, score_pct, payout_amount)
           VALUES ($1, $2, $3, $4, $5)`,
          [lineRes.rows[0].id, kpi.kpi_criterion_id, kpi.max_bonus_amount, kpi.score_pct, kpi.payout_amount]
        );
      }
    }

    await client.query(
      `UPDATE payroll_runs
       SET total_gross = $1, total_deductions = $2, total_net = $3, employee_count = $4
       WHERE id = $5`,
      [totalGross, totalDed, totalNet, empRes.rowCount, runId]
    );

    await client.query(
      `UPDATE payroll_periods SET status = 'CALCULATED', updated_at = NOW() WHERE id = $1`,
      [periodId]
    );

    await client.query(
      `INSERT INTO audit_logs (entity_type, entity_id, action, actor, details)
       VALUES ('payroll_run', $1, 'CALCULATE_PAYROLL', $2, $3::jsonb)`,
      [String(runId), calculatedBy, JSON.stringify({ periodId, totalNet, employeeCount: empRes.rowCount })]
    );

    await client.query('COMMIT');
    return { runId, runNumber, totalGross, totalDeductions: totalDed, totalNet, employeeCount: empRes.rowCount };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Fetch latest payroll run + lines for a period.
 */
async function getLatestPayrollForPeriod(periodId) {
  const runRes = await pool.query(
    `SELECT pr.*, pp.period_year, pp.period_month, pp.status AS period_status
     FROM payroll_runs pr
     JOIN payroll_periods pp ON pp.id = pr.payroll_period_id
     WHERE pr.payroll_period_id = $1
     ORDER BY pr.run_number DESC
     LIMIT 1`,
    [periodId]
  );
  if (runRes.rowCount === 0) return null;

  const run = runRes.rows[0];
  const linesRes = await pool.query(
    `SELECT
       pl.*,
       e.employee_code,
       e.full_name,
       e.position_title,
       e.ot_multiplier,
       e.kpay_account,
       d.name AS department_name,
       b.code AS branch_code
     FROM payroll_lines pl
     JOIN employees e ON e.id = pl.employee_id
     LEFT JOIN departments d ON d.id = e.department_id
     LEFT JOIN branches b ON b.id = e.branch_id
     WHERE pl.payroll_run_id = $1
     ORDER BY e.id ASC`,
    [run.id]
  );

  return { run, lines: linesRes.rows };
}

/**
 * Build bilingual Myanmar/English payslip JSON for a payroll_line_id.
 */
async function getPayslipPayload(payrollLineId) {
  const res = await pool.query(
    `SELECT
       pl.*,
       e.employee_code, e.full_name, e.position_title, e.ot_multiplier,
       e.no_leave_incentive_base, e.on_time_incentive_base, e.kpay_account,
       d.name AS department_name, b.code AS branch_code, b.name AS branch_name,
       pp.period_year, pp.period_month
     FROM payroll_lines pl
     JOIN payroll_runs pr ON pr.id = pl.payroll_run_id
     JOIN payroll_periods pp ON pp.id = pr.payroll_period_id
     JOIN employees e ON e.id = pl.employee_id
     LEFT JOIN departments d ON d.id = e.department_id
     LEFT JOIN branches b ON b.id = e.branch_id
     WHERE pl.id = $1`,
    [payrollLineId]
  );
  if (res.rowCount === 0) return null;

  const kpiRes = await pool.query(
    `SELECT plk.*, kc.code, kc.title_en, kc.title_my
     FROM payroll_line_kpi_items plk
     JOIN kpi_criteria kc ON kc.id = plk.kpi_criterion_id
     WHERE plk.payroll_line_id = $1
     ORDER BY kc.display_order ASC`,
    [payrollLineId]
  );

  return {
    company_name: 'Cheesy Bites Co., Ltd.',
    company_name_my: 'ကုမ္ပဏီအမည်: Cheesy Bites',
    line: res.rows[0],
    kpi_items: kpiRes.rows,
  };
}

/**
 * Generate downloadable Excel (.xlsx) workbook for the latest payroll run.
 */
async function exportPayrollExcelBuffer(periodId) {
  const data = await getLatestPayrollForPeriod(periodId);
  if (!data) throw new Error('No calculated payroll run found for this period.');

  const rows = data.lines.map((l, idx) => ({
    No: idx + 1,
    Code: l.employee_code,
    'Full Name': l.full_name,
    Position: l.position_title,
    Branch: l.branch_code || 'HQ',
    'Work Days': l.working_days,
    'Late (1-15)': l.late_times_1,
    'Late (16-31)': l.late_times_2,
    'Late Mins': l.total_late_mins,
    'Leave Days': Number(l.leave_days_1) + Number(l.leave_days_2),
    'OT Hours': Number(l.ot_hours),
    'Sunday OT Days': Number(l.sunday_ot_days),
    'Basic Salary (MMK)': Number(l.basic_salary),
    'Earned Basic (MMK)': Number(l.earned_basic),
    'No-Leave Incentive': Number(l.no_leave_incentive_pay),
    'On-Time Incentive': Number(l.on_time_incentive_pay),
    'Sales Bonus': Number(l.sales_bonus_pay),
    'Hourly OT Pay': Number(l.hourly_ot_pay),
    'Sunday OT Pay': Number(l.sunday_ot_pay),
    'Skill/KPI Bonus': Number(l.total_skill_bonus_pay),
    'Quarterly Bonus': Number(l.quarterly_bonus_pay),
    'Late Deduction': Number(l.late_mins_deduction),
    'Advance Salary': Number(l.advance_salary),
    'Net Salary (MMK)': Number(l.net_salary),
    'KPay Account': l.kpay_account || '',
    Status: l.payment_status,
  }));

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Payroll Summary');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

module.exports = {
  calculatePayrollForPeriod,
  getLatestPayrollForPeriod,
  getPayslipPayload,
  exportPayrollExcelBuffer,
};
