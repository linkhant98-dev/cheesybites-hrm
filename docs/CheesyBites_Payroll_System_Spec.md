# Cheesy Bites Co., Ltd. — Automated Payroll & Biometric Attendance System Specification

**Prepared as:** SME Business Analyst & System Analyst Blueprint  
**Target Stack:** Node.js (Express) · React 18 (Vite + Tailwind CSS) · PostgreSQL 16  
**Source Artifacts Analyzed:** `Cheesy Bite_Payroll Format - 2026 Nov.xlsx` · `1_StandardReport.xls` (ZKTeco Fingerprint Export)

---

## 1. Executive Problem Statement & As-Is Audit

Cheesy Bites Co., Ltd. currently calculates monthly payroll across 14+ staff (Management, Driver, Food Makers, and Outlet Kitchen Staff across BTT, YMG, TW, MNG, Hlaing, Soak, and CM) using a multi-tab Excel workbook manually updated from ZKTeco fingerprint `.xls` exports.

### Critical Pain Points Found in Current Excel Workflow

| Issue | Evidence in Source Files | Operational Risk |
| :--- | :--- | :--- |
| **Manual punch transcription** | HR copies `Att.log report` cell-by-cell into `Att`, inserting manual newlines into concatenated punches like `08:0418:44`. | High human error; 3–5 hours wasted monthly. |
| **Mismatched employee codes** | Biometric machine uses `sssh`, `nMa`, `amW`, `mzK`, `TTH`, `etrT`, while `Salary`/`Att` use `cssh`, `nnh`/`nma`, `amw`, `mzk`, `tth`, `etrt`. | Broken lookups and misattributed attendance. |
| **Manual arithmetic & color-coded rules** | OT hours are hand-typed as `=(25+45+35+...)/60+6*1.5`; Late/Early OT/Sunday OT rely on Yellow/Blue/Green cell fills. | Non-auditable; zero formula traceability. |
| **Unnormalized 78-column `Salary` sheet** | 30+ sparse columns hold role-specific Myanmar KPI descriptions, hardcoded `2x`/`3x` OT multipliers per row, and broken external links (`=[1]SOP!$A$11`). | Adding a staff member or KPI breaks row references. |
| **Formula & payslip defects** | Incentive formulas return string `"0"` instead of numeric `0`; `Payslip` row 164 contains `#REF!`; stale month headers (`August 2026`, `October 2025`, `May 2026`). | Incorrect net pay and broken employee payslips. |

---

## 2. Database Normalization (1NF → 2NF → 3NF)

The flat Excel sheets (`Shift`, `Att`, `Salary`, `Sheet2`, `Sheet3`, `Payslip`) are decomposed into **17 normalized 3NF PostgreSQL tables**:

### Normalization Mapping

| Legacy Excel Location | Normalized 3NF Table(s) | Key Design Improvement |
| :--- | :--- | :--- |
| `Sheet1`, `Sheet2`, `Salary!C` suffixes (`-BTT`, `-YMG`) | `branches`, `departments` | Eliminates branch codes concatenated onto employee names. |
| `Shift` (`09-06hr`, `8.30- 5.30hr`) | `shifts` | Stores structured `start_time`, `end_time`, `grace_minutes`, `early_ot_start`, `early_ot_end`. |
| `Salary!A:Q`, `Att!B:G` | `employees`, `employee_biometric_aliases` | Separates canonical employee master (basic salary, OT multiplier `2.0`/`3.0`, incentives, KPay) from 1-to-many biometric machine IDs/codes (`sssh` → `Saw Su Su Htwe`). |
| `Salary!R:AK`, `AR:AW` & `Sheet3` | `kpi_criteria`, `employee_kpi_allocations`, `monthly_kpi_scores` | Replaces 30+ sparse Myanmar KPI columns with a normalized catalog of bilingual criteria, per-employee max bonus weights, and monthly `%` evaluations. |
| `1_StandardReport.xls` (`Att.log report`) | `biometric_import_batches`, `attendance_raw_logs`, `attendance_daily` | Preserves immutable raw punch audit trail while computing daily IN/OUT, Late Mins, Early OT, Evening OT, Sunday OT, and HR manual overrides cleanly. |
| `Salary!AL:AN`, `BT` | `monthly_sales_targets`, `salary_advances` | Captures monthly outlet sales targets/actuals and itemized cash/KPay advances with dates and remarks. |
| `Salary!AX:BV`, `Payslip` | `payroll_periods`, `payroll_runs`, `payroll_lines`, `payroll_line_kpi_items`, `audit_logs` | Versioned, lockable payroll snapshots with exact bilingual payslip line items and full audit trail. |

### Entity-Relationship Overview

```mermaid
erDiagram
    branches ||--o{ employees : "assigned_to"
    departments ||--o{ employees : "belongs_to"
    shifts ||--o{ employees : "works_shift"
    employees ||--o{ employee_biometric_aliases : "maps_machine_id"
    employees ||--o{ employee_kpi_allocations : "has_kpi_cap"
    kpi_criteria ||--o{ employee_kpi_allocations : "defines"
    payroll_periods ||--o{ biometric_import_batches : "imports"
    biometric_import_batches ||--o{ attendance_raw_logs : "contains"
    payroll_periods ||--o{ attendance_daily : "tracks"
    employees ||--o{ attendance_daily : "logs"
    payroll_periods ||--o{ monthly_sales_targets : "targets"
    employees ||--o{ monthly_sales_targets : "evaluated_on"
    payroll_periods ||--o{ monthly_kpi_scores : "scores"
    employees ||--o{ monthly_kpi_scores : "rated_on"
    payroll_periods ||--o{ salary_advances : "deducts_in"
    employees ||--o{ salary_advances : "receives"
    payroll_periods ||--o{ payroll_runs : "generates"
    payroll_runs ||--o{ payroll_lines : "produces"
    payroll_lines ||--o{ payroll_line_kpi_items : "itemizes"
```

---

## 3. Formal Business Rules (`BR-01` – `BR-12`)

Every calculation in `backend/src/domain/payrollEngine.js` is traceable to a numbered rule ID:

| Rule ID | Rule Name | Exact Formula / Logic |
| :--- | :--- | :--- |
| **BR-01** | **Biometric Log Parsing & Alias Resolution** | Parse ZKTeco `Att.log report`: read `Stat.Date` range (`YYYY-MM-DD ~ YYYY-MM-DD`), pair each `ID:`/`Name:` row with the punch row below it, extract all `HH:MM` tokens (splitting concatenated strings such as `08:0418:44` into `["08:04", "18:44"]`), and resolve `machine_user_id` or case-insensitive `machine_code` via `employee_biometric_aliases`. Unmatched IDs are flagged for HR mapping without failing the batch. |
| **BR-02** | **Late Detection & Half-Month Split** | Compare earliest check-in punch on a working day against `shift.start_time + shift.grace_minutes`. If check-in is late: `late_mins = check_in_min - shift_start_min`. Count late incidents separately for **Half 1 (Days 1–15)** (`late_times_1`) and **Half 2 (Days 16–31)** (`late_times_2`), and sum `total_late_mins`. |
| **BR-03** | **Leave Tracking & Half-Month Split** | Approved or unexcused leave days are tracked in `attendance_daily.status = 'LEAVE'` (or HR override), split into `leave_days_1` (Days 1–15) and `leave_days_2` (Days 16–31). Days where an employee has no punch on a scheduled rest day are not auto-penalized as leave unless marked by HR. |
| **BR-04** | **Overtime Hours & Sunday OT** | Three OT sources combine into payable OT: (a) **Early Check-In OT**: check-in within the configured early OT window (e.g., `08:00–08:15` on `09:00` shift) grants `1.0 hr` OT (per `Att!G29`); (b) **Post-Shift Evening OT**: when both IN and OUT punches exist and `check_out > shift.end_time`, excess minutes beyond shift end accrue as `evening_ot_mins / 60`; (c) **HR Manual OT Adjustment**: supports approved batch/production OT hours (e.g., food makers); (d) **Sunday / Off-Day OT**: punches on configured rest days (Sundays) increment `sunday_ot_days` (adjustable by HR). |
| **BR-05** | **Prorated Basic Salary & Leave Deduction** | `daily_rate = basic_salary / 30`. `leave_deduction = daily_rate * (leave_days_1 + leave_days_2)`. `earned_basic = basic_salary - leave_deduction`. |
| **BR-06** | **Half-Month Split Incentives** | Applies identically to **No-Leave Incentive** (using `leave_days_1`, `leave_days_2`) and **On-Time Incentive** (using `late_times_1`, `late_times_2`): `0` in both halves → `100%` of base incentive; `> 0` in exactly one half → `50%`; `> 0` in both halves → `0` (numeric `0`, fixing Excel's string `"0"` bug). |
| **BR-07** | **Overtime Pay Calculation** | `hourly_ot_pay = (basic_salary / 30 / 8) * total_ot_hours * employee.ot_multiplier` (where `ot_multiplier` is `2.0` or `3.0` per employee contract). `sunday_ot_pay = (basic_salary / 30) * sunday_ot_days * 1.5`. `total_ot_pay = hourly_ot_pay + sunday_ot_pay`. |
| **BR-08** | **Kitchen / Outlet Sales Bonus** | `sales_bonus_pct = target_amount > 0 ? MAX(0, (actual_amount / target_amount) - 1) : 0`. `sales_bonus_pay = sales_bonus_pct * sales_bonus_base`. Flooring at `0` prevents negative deductions when an outlet misses target. |
| **BR-09** | **Normalized Skill/KPI & Quarterly Bonus** | For each active `employee_kpi_allocations` row: `kpi_pay = max_bonus_amount * score_pct`. `total_skill_bonus = SUM(kpi_pay)`. Quarterly bonus: `quarterly_bonus_pay = basic_salary * quarterly_bonus_pct`. |
| **BR-10** | **Late Minutes Deduction** | `late_deduction = (basic_salary / 30 / 8 / 60) * total_late_mins * 2`. |
| **BR-11** | **Gross, Deductions & Net Salary** | `gross_pay = earned_basic + no_leave_incentive + on_time_incentive + sales_bonus_pay + total_ot_pay + total_skill_bonus + quarterly_bonus_pay`. `total_deductions = advance_salary + late_deduction + other_deductions`. `net_salary = ROUND(gross_pay - total_deductions, 2)`. (Note: `leave_deduction` is already reflected in `earned_basic = basic_salary - leave_deduction`, matching `Salary!BV` and avoiding double-deduction.) |
| **BR-12** | **Period Lifecycle & Immutability** | Valid transitions: `DRAFT → IMPORTED → CALCULATED → APPROVED → PAID`. Recalculation is allowed in `DRAFT`, `IMPORTED`, and `CALCULATED` (idempotent upsert of `payroll_lines`). Once `APPROVED` or `PAID`, attendance edits and recalculations are blocked unless an Admin explicitly reopens the period with an audit log entry. |

---

## 4. State Lifecycle & Role Permissions

```mermaid
stateDiagram-v2
    [*] --> DRAFT: Create Monthly Period
    DRAFT --> IMPORTED: Upload ZKTeco .xls/.xlsx
    IMPORTED --> IMPORTED: Re-import / HR Overrides
    IMPORTED --> CALCULATED: Run Payroll Engine
    CALCULATED --> CALCULATED: Update KPI/Sales & Recalculate
    CALCULATED --> APPROVED: Finance/Owner Approval
    APPROVED --> PAID: Mark KPay/Cash Disbursed
    APPROVED --> CALCULATED: Admin Reopen (Audited)
```

| Role | Employees & Shifts | Import Timesheet & Overrides | KPI / Sales / Advances | Calculate Payroll | Approve / Mark Paid | View Payslips |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Owner / Admin** | Full CRUD | Full | Full | Yes | Yes (incl. Reopen) | All |
| **HR / Payroll Officer** | Full CRUD | Full | Full | Yes | No | All |
| **Outlet Manager** | Read (Branch) | Read (Branch) | Enter KPI/Sales | No | No | Own Branch |
| **Employee** | Read (Self) | Read (Self) | Read (Self) | No | No | Self Only |

---

## 5. User Stories & Acceptance Criteria

1. **US-01 (Import Fingerprint Report):** As an HR Officer, I want to upload `1_StandardReport.xls` directly so I never manually copy-paste punch times again.
   - **Given** a valid ZKTeco `.xls` file with `Att.log report`
   - **When** HR uploads it to `POST /api/imports/timesheet` for a `DRAFT`/`IMPORTED` period
   - **Then** the system parses all daily punches (splitting concatenated timestamps), maps biometric aliases case-insensitively, populates `attendance_daily`, returns counts of matched vs. unmatched IDs, and transitions the period to `IMPORTED`.
2. **US-02 (Review & Override Attendance):** As an HR Officer, I want to review auto-calculated Late/OT/Leave days and enter approved manual OT hours or leave days before payroll runs.
   - **Given** imported attendance for a period
   - **When** HR edits an employee's `manual_ot_hours`, `sunday_ot_days`, or marks a day as `LEAVE`
   - **Then** the adjustment is saved with an audit reason and immediately reflected in the next payroll calculation.
3. **US-03 (Enter Monthly Variable Inputs):** As an Operations Manager, I want to enter monthly outlet sales actuals, KPI `%` scores, and salary advances in one structured screen.
   - **Given** active employees and their normalized KPI criteria
   - **When** the manager saves monthly inputs via `PUT /api/monthly-inputs/:periodId`
   - **Then** values are validated (`0 <= score_pct <= 1`, `advance >= 0`) and persisted in `monthly_sales_targets`, `monthly_kpi_scores`, and `salary_advances`.
4. **US-04 (Calculate Payroll & Print Bilingual Payslips):** As the Finance Owner, I want to click "Calculate Payroll", verify net pay in MMK, export Excel, and print Myanmar/English payslips.
   - **Given** attendance and monthly inputs for November 2026
   - **When** Finance triggers `POST /api/payroll/:periodId/calculate`
   - **Then** all active employees' payroll lines are computed per `BR-05..BR-11`, persisted atomically in a PostgreSQL transaction, downloadable as `.xlsx`, and renderable as bilingual payslips without `#REF!` errors.

---

## 6. REST API Contract Summary

| Method & Endpoint | Purpose | Key Status Codes |
| :--- | :--- | :--- |
| `GET /api/health` | Service & PostgreSQL health check | `200`, `503` |
| `GET /api/employees` · `POST /api/employees` · `PUT /api/employees/:id` | Manage employee master, shift, OT multiplier, incentives, and biometric aliases | `200`, `201`, `400`, `409` |
| `GET /api/periods` · `POST /api/periods` | List or create monthly payroll periods (`year`, `month`) | `200`, `201`, `409` |
| `POST /api/imports/timesheet` | Multipart upload of ZKTeco `.xls`/`.xlsx`; parses `Att.log report` & upserts `attendance_daily` | `200`, `400`, `409` |
| `GET /api/attendance/:periodId` · `PATCH /api/attendance/daily/:id` | View daily attendance matrix and apply HR overrides (leave, manual OT, late override) | `200`, `400`, `409` |
| `GET /api/monthly-inputs/:periodId` · `PUT /api/monthly-inputs/:periodId` | Read/save monthly sales targets/actuals, normalized KPI `%` scores, and salary advances | `200`, `400`, `409` |
| `POST /api/payroll/:periodId/calculate` | Execute `payrollEngine` inside DB transaction and snapshot `payroll_runs` + `payroll_lines` | `200`, `409` |
| `GET /api/payroll/:periodId` · `PATCH /api/payroll/:periodId/status` | Retrieve latest payroll run, transition status (`APPROVED` / `PAID`), or export `.xlsx` | `200`, `400`, `404` |
| `GET /api/payslips/:payrollLineId` | Fetch structured bilingual Myanmar/English payslip payload | `200`, `404` |
| `GET /api/payroll/:periodId/export` | Download formatted Excel (`.xlsx`) payroll & KPay transfer sheet | `200`, `404` |

---

## 7. Open Questions to Confirm with Cheesy Bites HR

1. **Check-in-only staff OT policy:** Most kitchen and food-maker staff punch IN only (no OUT punch), so evening/production OT is currently entered manually. Should staff begin punching OUT on the ZKTeco machine for automatic evening OT, or keep HR manual OT input for production staff?
2. **Sunday / Rest-day schedule:** Some kitchen staff work Sundays and take a rotating weekday off. Confirm whether Sunday punches always count as `1.5x` Sunday OT or only when total worked days exceed 26 days/month.
3. **Sales Bonus cap:** Confirm whether `Actual / Target - 1` has an upper cap (e.g., `etrt` reached `134.5%` in November 2026) or remains uncapped.
