const XLSX = require('xlsx');
const { pool } = require('../db/pool');
const { extractPunchTimes, evaluateDailyAttendance } = require('../domain/payrollEngine');

/**
 * Parse a ZKTeco 1_StandardReport.xls / .xlsx buffer and extract
 * the Att.log report sheet (Stat.Date range + per-employee daily punches).
 */
function parseZktecoWorkbook(buffer) {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const sheetName =
    wb.SheetNames.find((n) => n.toLowerCase().includes('att.log')) ||
    wb.SheetNames.find((n) => n.toLowerCase().includes('log')) ||
    wb.SheetNames[0];

  if (!sheetName) {
    throw new Error('Uploaded file does not contain a readable worksheet.');
  }

  const ws = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

  // Locate date range (e.g., "2026-11-01 ~ 2026-11-29")
  let statDateRange = '';
  let baseYear = new Date().getUTCFullYear();
  let baseMonth = new Date().getUTCMonth() + 1;

  for (let r = 0; r < Math.min(rows.length, 6); r++) {
    for (const cell of rows[r]) {
      const m = String(cell).match(/(\d{4})-(\d{2})-(\d{2})\s*~\s*(\d{4})-(\d{2})-(\d{2})/);
      if (m) {
        statDateRange = m[0];
        baseYear = Number(m[1]);
        baseMonth = Number(m[2]);
        break;
      }
    }
    if (statDateRange) break;
  }

  // Locate day header row (1, 2, 3, ...)
  let dayHeaderRowIdx = -1;
  let dayColMap = new Map(); // colIdx -> dayNumber
  for (let r = 0; r < Math.min(rows.length, 10); r++) {
    const row = rows[r];
    if (Number(row[0]) === 1 && Number(row[1]) === 2 && Number(row[2]) === 3) {
      dayHeaderRowIdx = r;
      row.forEach((val, colIdx) => {
        const d = Number(val);
        if (Number.isInteger(d) && d >= 1 && d <= 31) {
          dayColMap.set(colIdx, d);
        }
      });
      break;
    }
  }

  if (dayHeaderRowIdx === -1) {
    throw new Error('Could not locate day columns (1..31) in Att.log report.');
  }

  // Parse 2-row employee blocks: row i has ID:/Name:/Dept.:, row i+1 has daily punches
  const records = [];
  for (let r = dayHeaderRowIdx + 1; r < rows.length - 1; r++) {
    const headerRow = rows[r];
    const firstCell = String(headerRow[0] || '').trim().toUpperCase();
    if (!firstCell.startsWith('ID')) continue;

    // Extract machine_user_id and machine_code dynamically from the header row
    let machineUserId = '';
    let machineCode = '';
    for (let c = 0; c < headerRow.length; c++) {
      const label = String(headerRow[c] || '').trim().toUpperCase();
      if (label === 'ID:' || label === 'ID') {
        machineUserId = String(headerRow[c + 2] || headerRow[c + 1] || '').trim();
      } else if (label === 'NAME:' || label === 'NAME') {
        machineCode = String(headerRow[c + 2] || headerRow[c + 1] || '').trim();
      }
    }

    const punchRow = rows[r + 1] || [];
    const dailyPunches = [];
    for (const [colIdx, dayNum] of dayColMap.entries()) {
      const rawVal = punchRow[colIdx];
      const times = extractPunchTimes(rawVal);
      if (times.length > 0) {
        const mm = String(baseMonth).padStart(2, '0');
        const dd = String(dayNum).padStart(2, '0');
        dailyPunches.push({
          workDate: `${baseYear}-${mm}-${dd}`,
          rawCellValue: String(rawVal),
          parsedTimes: times,
        });
      }
    }

    if (machineCode && dailyPunches.length > 0) {
      records.push({
        machineUserId,
        machineCode,
        dailyPunches,
      });
    }
    r += 1; // Advance past punch row
  }

  return {
    sheetName,
    statDateRange,
    periodYear: baseYear,
    periodMonth: baseMonth,
    records,
  };
}

/**
 * Persist parsed ZKTeco logs into PostgreSQL (biometric_import_batches,
 * attendance_raw_logs, attendance_daily) inside an atomic transaction.
 */
async function importTimesheetToPeriod({
  periodId,
  buffer,
  filename,
  importedBy = 'HR',
}) {
  const parsed = parseZktecoWorkbook(buffer);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Guard BR-12: disallow imports on APPROVED or PAID periods
    const periodRes = await client.query(
      'SELECT id, status FROM payroll_periods WHERE id = $1 FOR UPDATE',
      [periodId]
    );
    if (periodRes.rowCount === 0) {
      throw new Error(`Payroll period #${periodId} not found.`);
    }
    if (['APPROVED', 'PAID'].includes(periodRes.rows[0].status)) {
      throw new Error(`Cannot import attendance into ${periodRes.rows[0].status} period.`);
    }

    // Load employees + shifts + biometric aliases
    const aliasRes = await client.query(`
      SELECT
        a.machine_code,
        a.machine_user_id,
        e.id AS employee_id,
        e.employee_code,
        e.full_name,
        e.tracks_punch_out,
        s.start_time,
        s.end_time,
        s.grace_minutes,
        s.early_ot_window_start,
        s.early_ot_window_end,
        s.early_ot_credit_hrs
      FROM employee_biometric_aliases a
      JOIN employees e ON e.id = a.employee_id
      LEFT JOIN shifts s ON s.id = e.shift_id
      WHERE e.is_active = TRUE
    `);

    const byCode = new Map();
    const byMachineId = new Map();
    for (const row of aliasRes.rows) {
      byCode.set(row.machine_code.toLowerCase(), row);
      byCode.set(row.employee_code.toLowerCase(), row);
      if (row.machine_user_id) {
        byMachineId.set(String(row.machine_user_id).trim(), row);
      }
    }

    const batchRes = await client.query(
      `INSERT INTO biometric_import_batches
        (payroll_period_id, source_filename, stat_date_range, imported_by)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [periodId, filename, parsed.statDateRange, importedBy]
    );
    const batchId = batchRes.rows[0].id;

    let matchedEmployees = 0;
    let totalPunches = 0;
    const unmatchedCodes = [];

    for (const rec of parsed.records) {
      const emp =
        byCode.get(rec.machineCode.toLowerCase()) ||
        byMachineId.get(String(rec.machineUserId).trim()) ||
        null;

      if (!emp) {
        unmatchedCodes.push({
          machine_user_id: rec.machineUserId,
          machine_code: rec.machineCode,
          punch_days: rec.dailyPunches.length,
        });
      } else {
        matchedEmployees += 1;
      }

      for (const dp of rec.dailyPunches) {
        totalPunches += 1;
        await client.query(
          `INSERT INTO attendance_raw_logs
            (batch_id, employee_id, machine_user_id, machine_code, work_date, raw_cell_value, parsed_times)
           VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
          [
            batchId,
            emp ? emp.employee_id : null,
            rec.machineUserId,
            rec.machineCode,
            dp.workDate,
            dp.rawCellValue,
            JSON.stringify(dp.parsedTimes),
          ]
        );

        if (emp) {
          const evaluated = evaluateDailyAttendance({
            workDate: dp.workDate,
            punches: dp.parsedTimes,
            shift: emp,
            tracksPunchOut: emp.tracks_punch_out,
          });

          await client.query(
            `INSERT INTO attendance_daily (
              payroll_period_id, employee_id, work_date, half_period, is_sunday,
              check_in_time, check_out_time, status, late_minutes,
              early_ot_hours, evening_ot_hours, is_sunday_ot
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
            ON CONFLICT (payroll_period_id, employee_id, work_date)
            DO UPDATE SET
              check_in_time    = EXCLUDED.check_in_time,
              check_out_time   = EXCLUDED.check_out_time,
              status           = CASE WHEN attendance_daily.override_note IS NOT NULL THEN attendance_daily.status ELSE EXCLUDED.status END,
              late_minutes     = EXCLUDED.late_minutes,
              early_ot_hours   = EXCLUDED.early_ot_hours,
              evening_ot_hours = EXCLUDED.evening_ot_hours,
              is_sunday_ot     = EXCLUDED.is_sunday_ot,
              updated_at       = NOW()`,
            [
              periodId,
              emp.employee_id,
              evaluated.workDate,
              evaluated.halfPeriod,
              evaluated.isSunday,
              evaluated.checkInTime,
              evaluated.checkOutTime,
              evaluated.status,
              evaluated.lateMinutes,
              evaluated.earlyOtHours,
              evaluated.eveningOtHours,
              evaluated.isSundayOt,
            ]
          );
        }
      }
    }

    await client.query(
      `UPDATE biometric_import_batches
       SET matched_employees = $1, unmatched_codes = $2::jsonb, total_punches = $3
       WHERE id = $4`,
      [matchedEmployees, JSON.stringify(unmatchedCodes), totalPunches, batchId]
    );

    await client.query(
      `UPDATE payroll_periods
       SET status = CASE WHEN status = 'DRAFT' THEN 'IMPORTED' ELSE status END,
           updated_at = NOW()
       WHERE id = $1`,
      [periodId]
    );

    await client.query(
      `INSERT INTO audit_logs (entity_type, entity_id, action, actor, details)
       VALUES ('biometric_import_batch', $1, 'IMPORT_TIMESHEET', $2, $3::jsonb)`,
      [
        String(batchId),
        importedBy,
        JSON.stringify({ filename, matchedEmployees, totalPunches, unmatchedCodes }),
      ]
    );

    await client.query('COMMIT');
    return {
      batchId,
      statDateRange: parsed.statDateRange,
      matchedEmployees,
      totalPunches,
      unmatchedCodes,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { parseZktecoWorkbook, importTimesheetToPeriod };
