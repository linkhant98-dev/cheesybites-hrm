-- ============================================================================
-- Cheesy Bites Co., Ltd. — Automated Payroll & Attendance System
-- Migration 001: Fully Normalized (3NF) PostgreSQL 16 Schema
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Organization Reference Tables
CREATE TABLE branches (
    id              SERIAL PRIMARY KEY,
    code            VARCHAR(20)  NOT NULL UNIQUE,
    name            VARCHAR(100) NOT NULL,
    monthly_target  NUMERIC(14,2) DEFAULT 0 CHECK (monthly_target >= 0),
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE departments (
    id              SERIAL PRIMARY KEY,
    code            VARCHAR(30)  NOT NULL UNIQUE,
    name            VARCHAR(100) NOT NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE shifts (
    id                  SERIAL PRIMARY KEY,
    code                VARCHAR(30)  NOT NULL UNIQUE,
    name                VARCHAR(80)  NOT NULL,
    start_time          TIME         NOT NULL,
    end_time            TIME         NOT NULL,
    grace_minutes       INTEGER      NOT NULL DEFAULT 0 CHECK (grace_minutes >= 0),
    early_ot_window_start TIME,
    early_ot_window_end   TIME,
    early_ot_credit_hrs NUMERIC(4,2) NOT NULL DEFAULT 1.00,
    standard_work_hours NUMERIC(4,2) NOT NULL DEFAULT 8.00,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 2. Employee Master & Biometric Alias Mapping (3NF)
CREATE TABLE employees (
    id                      SERIAL PRIMARY KEY,
    employee_code           VARCHAR(20)   NOT NULL UNIQUE,
    full_name               VARCHAR(120)  NOT NULL,
    position_title          VARCHAR(100)  NOT NULL,
    department_id           INTEGER       REFERENCES departments(id),
    branch_id               INTEGER       REFERENCES branches(id),
    shift_id                INTEGER       REFERENCES shifts(id),
    enrolled_date           DATE,
    expired_date            DATE,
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

CREATE TABLE employee_biometric_aliases (
    id              SERIAL PRIMARY KEY,
    employee_id     INTEGER     NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    machine_user_id VARCHAR(30),
    machine_code    VARCHAR(30) NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (machine_code)
);
CREATE INDEX idx_bio_alias_emp ON employee_biometric_aliases(employee_id);
CREATE INDEX idx_bio_alias_code_lower ON employee_biometric_aliases(LOWER(machine_code));

-- 3. Normalized KPI / Skill Bonus Catalog (Replaces 30+ Sparse Excel Columns)
CREATE TABLE kpi_criteria (
    id              SERIAL PRIMARY KEY,
    code            VARCHAR(40)  NOT NULL UNIQUE,
    role_group      VARCHAR(40)  NOT NULL, -- 'MANAGER', 'DRIVER', 'FOOD_MAKER', 'KITCHEN_STAFF'
    title_en        VARCHAR(160) NOT NULL,
    title_my        TEXT         NOT NULL,
    display_order   INTEGER      NOT NULL DEFAULT 1,
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE
);

CREATE TABLE employee_kpi_allocations (
    id               SERIAL PRIMARY KEY,
    employee_id      INTEGER       NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    kpi_criterion_id INTEGER       NOT NULL REFERENCES kpi_criteria(id) ON DELETE RESTRICT,
    max_bonus_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (max_bonus_amount >= 0),
    UNIQUE (employee_id, kpi_criterion_id)
);

-- 4. Payroll Periods & Biometric Imports
CREATE TABLE payroll_periods (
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

CREATE TABLE biometric_import_batches (
    id                  SERIAL PRIMARY KEY,
    payroll_period_id   INTEGER      NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
    source_filename     VARCHAR(255) NOT NULL,
    stat_date_range     VARCHAR(60),
    matched_employees   INTEGER      NOT NULL DEFAULT 0,
    unmatched_codes     JSONB        NOT NULL DEFAULT '[]'::jsonb,
    total_punches       INTEGER      NOT NULL DEFAULT 0,
    imported_by         VARCHAR(80)  NOT NULL DEFAULT 'HR',
    imported_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE attendance_raw_logs (
    id                  SERIAL PRIMARY KEY,
    batch_id            INTEGER      NOT NULL REFERENCES biometric_import_batches(id) ON DELETE CASCADE,
    employee_id         INTEGER      REFERENCES employees(id) ON DELETE SET NULL,
    machine_user_id     VARCHAR(30),
    machine_code        VARCHAR(30)  NOT NULL,
    work_date           DATE         NOT NULL,
    raw_cell_value      VARCHAR(100) NOT NULL,
    parsed_times        JSONB        NOT NULL DEFAULT '[]'::jsonb
);
CREATE INDEX idx_raw_logs_batch ON attendance_raw_logs(batch_id);

CREATE TABLE attendance_daily (
    id                  SERIAL PRIMARY KEY,
    payroll_period_id   INTEGER      NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
    employee_id         INTEGER      NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    work_date           DATE         NOT NULL,
    half_period         SMALLINT     NOT NULL CHECK (half_period IN (1, 2)),
    is_sunday           BOOLEAN      NOT NULL DEFAULT FALSE,
    check_in_time       TIME,
    check_out_time      TIME,
    status              VARCHAR(20)  NOT NULL DEFAULT 'PRESENT'
                        CHECK (status IN ('PRESENT', 'LATE', 'LEAVE', 'OFF', 'SUNDAY_OT')),
    late_minutes        INTEGER      NOT NULL DEFAULT 0 CHECK (late_minutes >= 0),
    early_ot_hours      NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (early_ot_hours >= 0),
    evening_ot_hours    NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (evening_ot_hours >= 0),
    manual_ot_hours     NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (manual_ot_hours >= 0),
    is_sunday_ot        BOOLEAN      NOT NULL DEFAULT FALSE,
    override_note       TEXT,
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    UNIQUE (payroll_period_id, employee_id, work_date)
);
CREATE INDEX idx_att_daily_period_emp ON attendance_daily(payroll_period_id, employee_id);

-- 5. Monthly Variable Inputs (Sales, KPI Scores, Advances, Manual OT Summary)
CREATE TABLE monthly_sales_targets (
    id                  SERIAL PRIMARY KEY,
    payroll_period_id   INTEGER       NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
    employee_id         INTEGER       NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    target_amount       NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (target_amount >= 0),
    actual_amount       NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (actual_amount >= 0),
    UNIQUE (payroll_period_id, employee_id)
);

CREATE TABLE monthly_kpi_scores (
    id                  SERIAL PRIMARY KEY,
    payroll_period_id   INTEGER      NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
    employee_id         INTEGER      NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    kpi_criterion_id    INTEGER      NOT NULL REFERENCES kpi_criteria(id) ON DELETE RESTRICT,
    score_pct           NUMERIC(5,4) NOT NULL DEFAULT 0 CHECK (score_pct >= 0 AND score_pct <= 1.5000),
    UNIQUE (payroll_period_id, employee_id, kpi_criterion_id)
);

CREATE TABLE monthly_employee_adjustments (
    id                       SERIAL PRIMARY KEY,
    payroll_period_id        INTEGER       NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
    employee_id              INTEGER       NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    manual_ot_hours_override NUMERIC(6,2),
    sunday_ot_days_override  NUMERIC(4,1),
    late_times_1_override    INTEGER,
    late_times_2_override    INTEGER,
    late_mins_override       INTEGER,
    leave_days_1_override    NUMERIC(4,1),
    leave_days_2_override    NUMERIC(4,1),
    quarterly_bonus_pct      NUMERIC(5,4)  NOT NULL DEFAULT 0 CHECK (quarterly_bonus_pct >= 0 AND quarterly_bonus_pct <= 1),
    other_deductions         NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (other_deductions >= 0),
    remarks                  TEXT,
    UNIQUE (payroll_period_id, employee_id)
);

CREATE TABLE salary_advances (
    id                  SERIAL PRIMARY KEY,
    payroll_period_id   INTEGER       NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
    employee_id         INTEGER       NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    amount              NUMERIC(14,2) NOT NULL CHECK (amount >= 0),
    advance_date        DATE          NOT NULL DEFAULT CURRENT_DATE,
    note                TEXT
);
CREATE INDEX idx_advances_period_emp ON salary_advances(payroll_period_id, employee_id);

-- 6. Payroll Runs, Immutable Snapshots & Bilingual Payslip Line Items
CREATE TABLE payroll_runs (
    id                  SERIAL PRIMARY KEY,
    payroll_period_id   INTEGER       NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
    run_number          INTEGER       NOT NULL DEFAULT 1,
    total_gross         NUMERIC(16,2) NOT NULL DEFAULT 0,
    total_deductions    NUMERIC(16,2) NOT NULL DEFAULT 0,
    total_net           NUMERIC(16,2) NOT NULL DEFAULT 0,
    employee_count      INTEGER       NOT NULL DEFAULT 0,
    calculated_by       VARCHAR(80)   NOT NULL DEFAULT 'HR',
    calculated_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    UNIQUE (payroll_period_id, run_number)
);

CREATE TABLE payroll_lines (
    id                      SERIAL PRIMARY KEY,
    payroll_run_id          INTEGER       NOT NULL REFERENCES payroll_runs(id) ON DELETE CASCADE,
    employee_id             INTEGER       NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    working_days            INTEGER       NOT NULL DEFAULT 0,
    late_times_1            INTEGER       NOT NULL DEFAULT 0,
    late_times_2            INTEGER       NOT NULL DEFAULT 0,
    total_late_mins         INTEGER       NOT NULL DEFAULT 0,
    leave_days_1            NUMERIC(4,1)  NOT NULL DEFAULT 0,
    leave_days_2            NUMERIC(4,1)  NOT NULL DEFAULT 0,
    ot_hours                NUMERIC(6,2)  NOT NULL DEFAULT 0,
    sunday_ot_days          NUMERIC(4,1)  NOT NULL DEFAULT 0,
    basic_salary            NUMERIC(14,2) NOT NULL DEFAULT 0,
    leave_deduction         NUMERIC(14,2) NOT NULL DEFAULT 0,
    earned_basic            NUMERIC(14,2) NOT NULL DEFAULT 0,
    no_leave_incentive_pay  NUMERIC(14,2) NOT NULL DEFAULT 0,
    on_time_incentive_pay   NUMERIC(14,2) NOT NULL DEFAULT 0,
    sales_bonus_pct         NUMERIC(7,4)  NOT NULL DEFAULT 0,
    sales_bonus_pay         NUMERIC(14,2) NOT NULL DEFAULT 0,
    hourly_ot_pay           NUMERIC(14,2) NOT NULL DEFAULT 0,
    sunday_ot_pay           NUMERIC(14,2) NOT NULL DEFAULT 0,
    total_ot_pay            NUMERIC(14,2) NOT NULL DEFAULT 0,
    total_skill_bonus_pay   NUMERIC(14,2) NOT NULL DEFAULT 0,
    quarterly_bonus_pay     NUMERIC(14,2) NOT NULL DEFAULT 0,
    late_mins_deduction     NUMERIC(14,2) NOT NULL DEFAULT 0,
    advance_salary          NUMERIC(14,2) NOT NULL DEFAULT 0,
    other_deductions        NUMERIC(14,2) NOT NULL DEFAULT 0,
    gross_pay               NUMERIC(14,2) NOT NULL DEFAULT 0,
    total_deductions        NUMERIC(14,2) NOT NULL DEFAULT 0,
    net_salary              NUMERIC(14,2) NOT NULL DEFAULT 0,
    payment_status          VARCHAR(20)   NOT NULL DEFAULT 'PENDING'
                            CHECK (payment_status IN ('PENDING', 'PAID')),
    UNIQUE (payroll_run_id, employee_id)
);

CREATE TABLE payroll_line_kpi_items (
    id                  SERIAL PRIMARY KEY,
    payroll_line_id     INTEGER       NOT NULL REFERENCES payroll_lines(id) ON DELETE CASCADE,
    kpi_criterion_id    INTEGER       NOT NULL REFERENCES kpi_criteria(id) ON DELETE RESTRICT,
    max_bonus_amount    NUMERIC(14,2) NOT NULL DEFAULT 0,
    score_pct           NUMERIC(5,4)  NOT NULL DEFAULT 0,
    payout_amount       NUMERIC(14,2) NOT NULL DEFAULT 0
);

-- 7. Audit Trail
CREATE TABLE audit_logs (
    id              BIGSERIAL PRIMARY KEY,
    entity_type     VARCHAR(50)  NOT NULL,
    entity_id       VARCHAR(50)  NOT NULL,
    action          VARCHAR(40)  NOT NULL,
    actor           VARCHAR(80)  NOT NULL DEFAULT 'HR',
    details         JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
