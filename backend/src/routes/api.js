const express = require('express');
const multer = require('multer');
const { pool } = require('../db/pool');
const { importTimesheetToPeriod } = require('../services/timesheetImporter');
const {
  calculatePayrollForPeriod,
  getLatestPayrollForPeriod,
  getPayslipPayload,
  exportPayrollExcelBuffer,
} = require('../services/payrollService');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB max
});

// Health Check
router.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    res.status(503).json({ status: 'error', message: err.message });
  }
});

// Employees & Biometric Aliases
router.get('/employees', async (_req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT
        e.*,
        d.name AS department_name,
        b.code AS branch_code,
        b.name AS branch_name,
        s.code AS shift_code,
        s.name AS shift_name,
        COALESCE(
          (SELECT json_agg(json_build_object('id', a.id, 'machine_user_id', a.machine_user_id, 'machine_code', a.machine_code))
           FROM employee_biometric_aliases a WHERE a.employee_id = e.id),
          '[]'::json
        ) AS biometric_aliases
      FROM employees e
      LEFT JOIN departments d ON d.id = e.department_id
      LEFT JOIN branches b ON b.id = e.branch_id
      LEFT JOIN shifts s ON s.id = e.shift_id
      ORDER BY e.id ASC
    `);
    res.json({ employees: result.rows });
  } catch (err) {
    next(err);
  }
});

router.post('/employees', async (req, res, next) => {
  try {
    const {
      employee_code, full_name, position_title, department_id, branch_id, shift_id,
      basic_salary, no_leave_incentive_base, on_time_incentive_base,
      sales_bonus_base, ot_multiplier, tracks_punch_out, kpay_account, machine_code,
    } = req.body;
    if (!employee_code || !full_name || !position_title) {
      return res.status(400).json({ error: 'employee_code, full_name, and position_title are required.' });
    }
    const empRes = await pool.query(
      `INSERT INTO employees (
        employee_code, full_name, position_title, department_id, branch_id, shift_id,
        basic_salary, no_leave_incentive_base, on_time_incentive_base,
        sales_bonus_base, ot_multiplier, tracks_punch_out, kpay_account
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
      [
        employee_code, full_name, position_title, department_id || null, branch_id || null, shift_id || null,
        basic_salary || 0, no_leave_incentive_base || 0, on_time_incentive_base || 0,
        sales_bonus_base || 0, ot_multiplier || 2.0, Boolean(tracks_punch_out), kpay_account || null,
      ]
    );
    if (machine_code) {
      await pool.query(
        'INSERT INTO employee_biometric_aliases (employee_id, machine_code) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [empRes.rows[0].id, machine_code]
      );
    }
    res.status(201).json({ employee: empRes.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Payroll Periods
router.get('/periods', async (_req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT * FROM payroll_periods ORDER BY period_year DESC, period_month DESC'
    );
    res.json({ periods: result.rows });
  } catch (err) {
    next(err);
  }
});

router.post('/periods', async (req, res, next) => {
  try {
    const { period_year, period_month } = req.body;
    const y = Number(period_year);
    const m = Number(period_month);
    if (!y || !m || m < 1 || m > 12) {
      return res.status(400).json({ error: 'Valid period_year and period_month (1-12) are required.' });
    }
    const startDate = `${y}-${String(m).padStart(2, '0')}-01`;
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const endDate = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

    const result = await pool.query(
      `INSERT INTO payroll_periods (period_year, period_month, start_date, end_date)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [y, m, startDate, endDate]
    );
    res.status(201).json({ period: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Biometric Timesheet Upload (.xls / .xlsx)
router.post('/imports/timesheet', upload.single('file'), async (req, res, next) => {
  try {
    const periodId = Number(req.body.period_id);
    if (!periodId) return res.status(400).json({ error: 'period_id is required.' });
    if (!req.file) return res.status(400).json({ error: 'Timesheet Excel file is required.' });

    const summary = await importTimesheetToPeriod({
      periodId,
      buffer: req.file.buffer,
      filename: req.file.originalname,
      importedBy: req.body.actor || 'HR',
    });
    res.json({ status: 'imported', ...summary });
  } catch (err) {
    next(err);
  }
});

// Attendance Review & Daily Override
router.get('/attendance/:periodId', async (req, res, next) => {
  try {
    const periodId = Number(req.params.periodId);
    const result = await pool.query(`
      SELECT
        ad.*,
        e.employee_code,
        e.full_name,
        e.position_title,
        b.code AS branch_code
      FROM attendance_daily ad
      JOIN employees e ON e.id = ad.employee_id
      LEFT JOIN branches b ON b.id = e.branch_id
      WHERE ad.payroll_period_id = $1
      ORDER BY e.id ASC, ad.work_date ASC
    `, [periodId]);
    res.json({ records: result.rows });
  } catch (err) {
    next(err);
  }
});

router.patch('/attendance/daily/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { status, late_minutes, manual_ot_hours, is_sunday_ot, override_note } = req.body;
    const result = await pool.query(
      `UPDATE attendance_daily
       SET status          = COALESCE($1, status),
           late_minutes    = COALESCE($2, late_minutes),
           manual_ot_hours = COALESCE($3, manual_ot_hours),
           is_sunday_ot    = COALESCE($4, is_sunday_ot),
           override_note   = COALESCE($5, override_note),
           updated_at      = NOW()
       WHERE id = $6
       RETURNING *`,
      [status, late_minutes, manual_ot_hours, is_sunday_ot, override_note, id]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Attendance row not found.' });
    res.json({ record: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Monthly Inputs (Sales Targets/Actuals, KPI Scores, Advances, Adjustments)
router.get('/monthly-inputs/:periodId', async (req, res, next) => {
  try {
    const periodId = Number(req.params.periodId);
    const [sales, kpis, advances, adjustments] = await Promise.all([
      pool.query('SELECT * FROM monthly_sales_targets WHERE payroll_period_id = $1', [periodId]),
      pool.query(`
        SELECT eka.employee_id, eka.kpi_criterion_id, eka.max_bonus_amount,
               kc.code, kc.title_en, kc.title_my, COALESCE(mks.score_pct, 0) AS score_pct
        FROM employee_kpi_allocations eka
        JOIN kpi_criteria kc ON kc.id = eka.kpi_criterion_id
        LEFT JOIN monthly_kpi_scores mks
          ON mks.employee_id = eka.employee_id
         AND mks.kpi_criterion_id = eka.kpi_criterion_id
         AND mks.payroll_period_id = $1
        ORDER BY eka.employee_id, kc.display_order
      `, [periodId]),
      pool.query('SELECT * FROM salary_advances WHERE payroll_period_id = $1 ORDER BY advance_date', [periodId]),
      pool.query('SELECT * FROM monthly_employee_adjustments WHERE payroll_period_id = $1', [periodId]),
    ]);
    res.json({
      sales: sales.rows,
      kpis: kpis.rows,
      advances: advances.rows,
      adjustments: adjustments.rows,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/monthly-inputs/:periodId', async (req, res, next) => {
  const client = await pool.connect();
  try {
    const periodId = Number(req.params.periodId);
    const { sales = [], kpiScores = [], adjustments = [] } = req.body;
    await client.query('BEGIN');

    for (const s of sales) {
      await client.query(
        `INSERT INTO monthly_sales_targets (payroll_period_id, employee_id, target_amount, actual_amount)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (payroll_period_id, employee_id)
         DO UPDATE SET target_amount = EXCLUDED.target_amount, actual_amount = EXCLUDED.actual_amount`,
        [periodId, s.employee_id, s.target_amount || 0, s.actual_amount || 0]
      );
    }

    for (const k of kpiScores) {
      await client.query(
        `INSERT INTO monthly_kpi_scores (payroll_period_id, employee_id, kpi_criterion_id, score_pct)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (payroll_period_id, employee_id, kpi_criterion_id)
         DO UPDATE SET score_pct = EXCLUDED.score_pct`,
        [periodId, k.employee_id, k.kpi_criterion_id, k.score_pct || 0]
      );
    }

    for (const a of adjustments) {
      await client.query(
        `INSERT INTO monthly_employee_adjustments (
          payroll_period_id, employee_id, manual_ot_hours_override, sunday_ot_days_override,
          quarterly_bonus_pct, other_deductions, remarks
        ) VALUES ($1,$2,$3,$4,$5,$6,$7)
        ON CONFLICT (payroll_period_id, employee_id)
        DO UPDATE SET
          manual_ot_hours_override = EXCLUDED.manual_ot_hours_override,
          sunday_ot_days_override  = EXCLUDED.sunday_ot_days_override,
          quarterly_bonus_pct      = EXCLUDED.quarterly_bonus_pct,
          other_deductions         = EXCLUDED.other_deductions,
          remarks                  = EXCLUDED.remarks`,
        [
          periodId, a.employee_id, a.manual_ot_hours_override ?? null,
          a.sunday_ot_days_override ?? null, a.quarterly_bonus_pct || 0,
          a.other_deductions || 0, a.remarks || null,
        ]
      );
    }

    await client.query('COMMIT');
    res.json({ status: 'saved' });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// Payroll Calculation, Status Transition, Export & Payslip
router.post('/payroll/:periodId/calculate', async (req, res, next) => {
  try {
    const periodId = Number(req.params.periodId);
    const result = await calculatePayrollForPeriod(periodId, req.body?.actor || 'HR');
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/payroll/:periodId', async (req, res, next) => {
  try {
    const data = await getLatestPayrollForPeriod(Number(req.params.periodId));
    if (!data) return res.status(404).json({ error: 'No payroll run calculated yet for this period.' });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.patch('/payroll/:periodId/status', async (req, res, next) => {
  try {
    const periodId = Number(req.params.periodId);
    const { status } = req.body;
    const allowed = ['CALCULATED', 'APPROVED', 'PAID'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ error: `Status must be one of: ${allowed.join(', ')}` });
    }
    const resDb = await pool.query(
      'UPDATE payroll_periods SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [status, periodId]
    );
    if (resDb.rowCount === 0) return res.status(404).json({ error: 'Period not found.' });
    res.json({ period: resDb.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get('/payroll/:periodId/export', async (req, res, next) => {
  try {
    const periodId = Number(req.params.periodId);
    const buffer = await exportPayrollExcelBuffer(periodId);
    res.setHeader('Content-Disposition', `attachment; filename="CheesyBites_Payroll_Period_${periodId}.xlsx"`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

router.get('/payslips/:payrollLineId', async (req, res, next) => {
  try {
    const payload = await getPayslipPayload(Number(req.params.payrollLineId));
    if (!payload) return res.status(404).json({ error: 'Payslip not found.' });
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
