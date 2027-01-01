-- ============================================================================
-- Cheesy Bites Co., Ltd. — Production PostgreSQL 16 Database Script
-- Run with: psql -U postgres -d cheesy_bites_payroll -f cheesy_bites_payroll_postgres.sql
-- ============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS branches (
    id              SERIAL PRIMARY KEY,
    code            VARCHAR(20)   NOT NULL UNIQUE,
    name            VARCHAR(100)  NOT NULL,
    monthly_target  NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (monthly_target >= 0),
    is_active       BOOLEAN       NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS departments (
    id              SERIAL PRIMARY KEY,
    code            VARCHAR(30)  NOT NULL UNIQUE,
    name            VARCHAR(100) NOT NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shifts (
    id                    SERIAL PRIMARY KEY,
    code                  VARCHAR(30)  NOT NULL UNIQUE,
    name                  VARCHAR(80)  NOT NULL,
    start_time            TIME         NOT NULL,
    end_time              TIME         NOT NULL,
    grace_minutes         INTEGER      NOT NULL DEFAULT 0 CHECK (grace_minutes >= 0),
    early_ot_window_start TIME,
    early_ot_window_end   TIME,
    early_ot_credit_hrs   NUMERIC(4,2) NOT NULL DEFAULT 1.00,
    standard_work_hours   NUMERIC(4,2) NOT NULL DEFAULT 8.00,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS employees (
    id                      SERIAL PRIMARY KEY,
    emp_id_code             VARCHAR(20)   NOT NULL UNIQUE, -- Formal ID: CB-001..CB-014
    employee_code           VARCHAR(20)   NOT NULL UNIQUE, -- Short code: app, cssh, etc.
    full_name               VARCHAR(120)  NOT NULL,
    position_title          VARCHAR(100)  NOT NULL,
    department_id           INTEGER       REFERENCES departments(id),
    branch_id               INTEGER       REFERENCES branches(id),
    shift_id                INTEGER       REFERENCES shifts(id),
    enrolled_date           DATE,
    basic_salary            NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (basic_salary >= 0),
    no_leave_incentive_base NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (no_leave_incentive_base >= 0),
    on_time_incentive_base  NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (on_time_incentive_base >= 0),
    sales_bonus_base        NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (sales_bonus_base >= 0),
    ot_multiplier           NUMERIC(4,2)  NOT NULL DEFAULT 2.00 CHECK (ot_multiplier IN (1.50, 2.00, 3.00)),
    sunday_ot_multiplier    NUMERIC(4,2)  NOT NULL DEFAULT 1.50 CHECK (sunday_ot_multiplier >= 1.00),
    tracks_punch_out        BOOLEAN       NOT NULL DEFAULT FALSE,
    fixed_payroll_only      BOOLEAN       NOT NULL DEFAULT FALSE,
    kpay_account            VARCHAR(50),
    is_active               BOOLEAN       NOT NULL DEFAULT TRUE,
    created_at              TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS employee_biometric_aliases (
    id              SERIAL PRIMARY KEY,
    employee_id     INTEGER     NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    machine_user_id VARCHAR(30),
    machine_code    VARCHAR(30) NOT NULL UNIQUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kpi_criteria (
    id              SERIAL PRIMARY KEY,
    code            VARCHAR(40)  NOT NULL UNIQUE,
    role_group      VARCHAR(40)  NOT NULL,
    title_en        VARCHAR(160) NOT NULL,
    title_my        TEXT         NOT NULL,
    display_order   INTEGER      NOT NULL DEFAULT 1,
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS employee_kpi_allocations (
    id               SERIAL PRIMARY KEY,
    employee_id      INTEGER       NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    kpi_criterion_id INTEGER       NOT NULL REFERENCES kpi_criteria(id) ON DELETE RESTRICT,
    max_bonus_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (max_bonus_amount >= 0),
    UNIQUE (employee_id, kpi_criterion_id)
);

CREATE TABLE IF NOT EXISTS payroll_periods (
    id              SERIAL PRIMARY KEY,
    period_year     INTEGER     NOT NULL CHECK (period_year BETWEEN 2020 AND 2100),
    period_month    INTEGER     NOT NULL CHECK (period_month BETWEEN 1 AND 12),
    start_date      DATE        NOT NULL,
    end_date        DATE        NOT NULL,
    status          VARCHAR(20) NOT NULL DEFAULT 'DRAFT'
                    CHECK (status IN ('DRAFT', 'IMPORTED', 'CALCULATED', 'APPROVED', 'PAID')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (period_year, period_month)
);

CREATE TABLE IF NOT EXISTS biometric_import_batches (
    id                SERIAL PRIMARY KEY,
    payroll_period_id INTEGER      NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
    source_filename   VARCHAR(255) NOT NULL,
    stat_date_range   VARCHAR(60),
    matched_employees INTEGER      NOT NULL DEFAULT 0,
    unmatched_codes   JSONB        NOT NULL DEFAULT '[]'::jsonb,
    total_punches     INTEGER      NOT NULL DEFAULT 0,
    imported_by       VARCHAR(80)  NOT NULL DEFAULT 'HR',
    imported_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS attendance_daily (
    id                SERIAL PRIMARY KEY,
    payroll_period_id INTEGER      NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
    employee_id       INTEGER      NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    work_date         DATE         NOT NULL,
    half_period       SMALLINT     NOT NULL CHECK (half_period IN (1, 2)),
    is_sunday         BOOLEAN      NOT NULL DEFAULT FALSE,
    check_in_time     TIME,
    check_out_time    TIME,
    status            VARCHAR(20)  NOT NULL DEFAULT 'PRESENT',
    late_minutes      INTEGER      NOT NULL DEFAULT 0,
    early_ot_hours    NUMERIC(5,2) NOT NULL DEFAULT 0,
    evening_ot_hours  NUMERIC(5,2) NOT NULL DEFAULT 0,
    manual_ot_hours   NUMERIC(5,2) NOT NULL DEFAULT 0,
    is_sunday_ot      BOOLEAN      NOT NULL DEFAULT FALSE,
    override_note     TEXT,
    UNIQUE (payroll_period_id, employee_id, work_date)
);

CREATE TABLE IF NOT EXISTS monthly_sales_targets (
    id                SERIAL PRIMARY KEY,
    payroll_period_id INTEGER       NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
    employee_id       INTEGER       NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    target_amount     NUMERIC(14,2) NOT NULL DEFAULT 0,
    actual_amount     NUMERIC(14,2) NOT NULL DEFAULT 0,
    UNIQUE (payroll_period_id, employee_id)
);

CREATE TABLE IF NOT EXISTS monthly_kpi_scores (
    id                SERIAL PRIMARY KEY,
    payroll_period_id INTEGER      NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
    employee_id       INTEGER      NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    kpi_criterion_id  INTEGER      NOT NULL REFERENCES kpi_criteria(id) ON DELETE RESTRICT,
    score_pct         NUMERIC(5,4) NOT NULL DEFAULT 0,
    UNIQUE (payroll_period_id, employee_id, kpi_criterion_id)
);

CREATE TABLE IF NOT EXISTS salary_advances (
    id                SERIAL PRIMARY KEY,
    payroll_period_id INTEGER       NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
    employee_id       INTEGER       NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    amount            NUMERIC(14,2) NOT NULL CHECK (amount >= 0),
    advance_date      DATE          NOT NULL DEFAULT CURRENT_DATE,
    note              TEXT
);

CREATE TABLE IF NOT EXISTS monthly_employee_adjustments (
    id                SERIAL PRIMARY KEY,
    payroll_period_id INTEGER       NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
    employee_id       INTEGER       NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    adjustment_type   VARCHAR(20)   NOT NULL CHECK (adjustment_type IN ('ADDITION', 'DEDUCTION')),
    category          VARCHAR(80)   NOT NULL,
    amount            NUMERIC(14,2) NOT NULL CHECK (amount >= 0),
    remark            TEXT,
    created_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payroll_runs (
    id                SERIAL PRIMARY KEY,
    payroll_period_id INTEGER       NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
    run_number        INTEGER       NOT NULL DEFAULT 1,
    total_gross       NUMERIC(16,2) NOT NULL DEFAULT 0,
    total_deductions  NUMERIC(16,2) NOT NULL DEFAULT 0,
    total_net         NUMERIC(16,2) NOT NULL DEFAULT 0,
    employee_count    INTEGER       NOT NULL DEFAULT 0,
    calculated_at     TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    UNIQUE (payroll_period_id, run_number)
);

CREATE TABLE IF NOT EXISTS payroll_lines (
    id                     SERIAL PRIMARY KEY,
    payroll_run_id         INTEGER       NOT NULL REFERENCES payroll_runs(id) ON DELETE CASCADE,
    employee_id            INTEGER       NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    working_days           INTEGER       NOT NULL DEFAULT 0,
    ot_hours               NUMERIC(6,2)  NOT NULL DEFAULT 0,
    sunday_ot_days         NUMERIC(4,1)  NOT NULL DEFAULT 0,
    earned_basic           NUMERIC(14,2) NOT NULL DEFAULT 0,
    no_leave_incentive_pay NUMERIC(14,2) NOT NULL DEFAULT 0,
    on_time_incentive_pay  NUMERIC(14,2) NOT NULL DEFAULT 0,
    sales_bonus_pay        NUMERIC(14,2) NOT NULL DEFAULT 0,
    total_ot_pay           NUMERIC(14,2) NOT NULL DEFAULT 0,
    total_skill_bonus_pay  NUMERIC(14,2) NOT NULL DEFAULT 0,
    adjustment_add         NUMERIC(14,2) NOT NULL DEFAULT 0,
    adjustment_ded         NUMERIC(14,2) NOT NULL DEFAULT 0,
    advance_salary         NUMERIC(14,2) NOT NULL DEFAULT 0,
    late_mins_deduction    NUMERIC(14,2) NOT NULL DEFAULT 0,
    gross_pay              NUMERIC(14,2) NOT NULL DEFAULT 0,
    total_deductions       NUMERIC(14,2) NOT NULL DEFAULT 0,
    net_salary             NUMERIC(14,2) NOT NULL DEFAULT 0,
    payment_status         VARCHAR(20)   NOT NULL DEFAULT 'PENDING',
    UNIQUE (payroll_run_id, employee_id)
);

-- Seed Branches, Departments, Shifts
INSERT INTO branches (code, name, monthly_target) VALUES
  ('HQ', 'Central Kitchen & Office', 0), ('BTT', 'Botahtaung Outlet', 400000),
  ('YMG', 'Yankin / YMG Outlet', 1200000), ('TW', 'Taw Win Center Outlet', 3180000),
  ('MNG', 'Mayangone / MNG Outlet', 1200000), ('HLAING', 'Hlaing Outlet', 500000),
  ('SOAK', 'South Okkalapa Outlet', 350000), ('CM', 'City Mall Outlet', 3100000)
ON CONFLICT (code) DO NOTHING;

INSERT INTO departments (code, name) VALUES
  ('MGMT', 'Management'), ('LOGISTICS', 'Logistics & Delivery'),
  ('FOOD_PROD', 'Food Production'), ('KITCHEN', 'Outlet Kitchen')
ON CONFLICT (code) DO NOTHING;

INSERT INTO shifts (code, name, start_time, end_time, grace_minutes, early_ot_window_start, early_ot_window_end, early_ot_credit_hrs) VALUES
  ('SHIFT_09_18', '09:00 - 18:00 (Standard)',   '09:00', '18:00', 0, '08:00', '08:15', 1.00),
  ('SHIFT_0830',  '08:30 - 17:30 (Early Shop)', '08:30', '17:30', 0, '07:30', '07:45', 1.00)
ON CONFLICT (code) DO NOTHING;

-- Seed 14 Employees with Formal IDs CB-001..CB-014
INSERT INTO employees (emp_id_code, employee_code, full_name, position_title, department_id, branch_id, shift_id, basic_salary, no_leave_incentive_base, on_time_incentive_base, sales_bonus_base, ot_multiplier, tracks_punch_out, fixed_payroll_only, kpay_account) VALUES
  ('CB-001', 'app',  'Aye Pwint Phyu',    'Customer Deal Manager', (SELECT id FROM departments WHERE code='MGMT'),      (SELECT id FROM branches WHERE code='HQ'),  (SELECT id FROM shifts WHERE code='SHIFT_09_18'), 500000, 100000, 50000, 0,     3.00, FALSE, FALSE, NULL),
  ('CB-002', 'apz',  'Aung Phyo Zaw',     'Operation Manager',     (SELECT id FROM departments WHERE code='MGMT'),      (SELECT id FROM branches WHERE code='HQ'),  (SELECT id FROM shifts WHERE code='SHIFT_09_18'), 500000,  50000, 50000, 0,     3.00, FALSE, FALSE, NULL),
  ('CB-003', 'amw',  'Aung Myo Win',      'Driver',                (SELECT id FROM departments WHERE code='LOGISTICS'), (SELECT id FROM branches WHERE code='HQ'),  (SELECT id FROM shifts WHERE code='SHIFT_09_18'), 500000,  80000, 50000, 0,     2.00, TRUE,  FALSE, NULL),
  ('CB-004', 'mzk',  'May Zin Ko',        'Food Maker-1',          (SELECT id FROM departments WHERE code='FOOD_PROD'), (SELECT id FROM branches WHERE code='HQ'),  (SELECT id FROM shifts WHERE code='SHIFT_09_18'), 350000,  50000, 50000, 0,     3.00, FALSE, FALSE, NULL),
  ('CB-005', 'cssh', 'Saw Su Su Htwe',    'Food Maker-2',          (SELECT id FROM departments WHERE code='FOOD_PROD'), (SELECT id FROM branches WHERE code='HQ'),  (SELECT id FROM shifts WHERE code='SHIFT_09_18'), 350000,  50000, 50000, 0,     3.00, FALSE, FALSE, NULL),
  ('CB-006', 'ss',   'Swe Swe',           'Food Maker-4',          (SELECT id FROM departments WHERE code='FOOD_PROD'), (SELECT id FROM branches WHERE code='HQ'),  (SELECT id FROM shifts WHERE code='SHIFT_09_18'), 320000,  40000, 40000, 0,     2.00, FALSE, FALSE, NULL),
  ('CB-007', 'akh',  'Aung Kyaw Hein',    'Kitchen Staff',         (SELECT id FROM departments WHERE code='KITCHEN'),   (SELECT id FROM branches WHERE code='BTT'), (SELECT id FROM shifts WHERE code='SHIFT_09_18'), 350000,  50000, 50000, 80000, 3.00, FALSE, FALSE, NULL),
  ('CB-008', 'tth',  'Thu Thu Han',       'Kitchen Staff',         (SELECT id FROM departments WHERE code='KITCHEN'),   (SELECT id FROM branches WHERE code='YMG'), (SELECT id FROM shifts WHERE code='SHIFT_09_18'), 350000,  50000, 50000, 80000, 3.00, FALSE, FALSE, NULL),
  ('CB-009', 'etrt', 'Eaint Thiri Theim', 'Kitchen Staff',         (SELECT id FROM departments WHERE code='KITCHEN'),   (SELECT id FROM branches WHERE code='TW'),  (SELECT id FROM shifts WHERE code='SHIFT_0830'),  350000,  50000, 50000, 80000, 2.00, FALSE, FALSE, '09781981533'),
  ('CB-010', 'yyt',  'Ye Yint Thu',       'Kitchen Staff',         (SELECT id FROM departments WHERE code='KITCHEN'),   (SELECT id FROM branches WHERE code='MNG'), (SELECT id FROM shifts WHERE code='SHIFT_0830'),  350000,  50000, 50000, 80000, 2.00, FALSE, FALSE, '09428935150'),
  ('CB-011', 'nma',  'Nay Min Aung',      'Kitchen Staff',         (SELECT id FROM departments WHERE code='KITCHEN'),   (SELECT id FROM branches WHERE code='HQ'),  (SELECT id FROM shifts WHERE code='SHIFT_09_18'), 350000,  25000, 25000, 60000, 2.00, TRUE,  FALSE, NULL),
  ('CB-012', 'amh',  'Aung Myo Hein',     'Kitchen Staff',         (SELECT id FROM departments WHERE code='KITCHEN'),   (SELECT id FROM branches WHERE code='HQ'),  (SELECT id FROM shifts WHERE code='SHIFT_09_18'), 700000,      0,     0, 0,     3.00, FALSE, TRUE,  NULL),
  ('CB-013', 'slpo', 'Shin Lae Phyu Oo',  'Management Support',    (SELECT id FROM departments WHERE code='MGMT'),      (SELECT id FROM branches WHERE code='HQ'),  (SELECT id FROM shifts WHERE code='SHIFT_09_18'), 500000,      0,     0, 0,     3.00, FALSE, TRUE,  NULL),
  ('CB-014', 'tpsw', 'Thin Phyu Sin Win', 'Management Support',    (SELECT id FROM departments WHERE code='MGMT'),      (SELECT id FROM branches WHERE code='HQ'),  (SELECT id FROM shifts WHERE code='SHIFT_09_18'), 700000,      0,     0, 0,     3.00, FALSE, TRUE,  NULL)
ON CONFLICT (emp_id_code) DO NOTHING;

INSERT INTO payroll_periods (period_year, period_month, start_date, end_date, status)
VALUES (2026, 11, '2026-11-01', '2026-11-30', 'CALCULATED')
ON CONFLICT (period_year, period_month) DO NOTHING;

COMMIT;
