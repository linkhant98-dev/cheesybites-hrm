-- ============================================================================
-- Cheesy Bites Co., Ltd. — Seed Data (Grounded from Nov 2026 Payroll Workbook)
-- ============================================================================

INSERT INTO branches (code, name, monthly_target) VALUES
  ('HQ',     'Central Kitchen & Office', 0),
  ('BTT',    'Botahtaung Outlet',        400000),
  ('YMG',    'Yankin / YMG Outlet',      1200000),
  ('TW',     'Taw Win Center Outlet',    3180000),
  ('MNG',    'Mayangone / MNG Outlet',   1200000),
  ('HLAING', 'Hlaing Outlet',            500000),
  ('SOAK',   'South Okkalapa Outlet',    350000),
  ('CM',     'City Mall Outlet',         3100000)
ON CONFLICT (code) DO NOTHING;

INSERT INTO departments (code, name) VALUES
  ('MGMT',      'Management'),
  ('LOGISTICS', 'Logistics & Delivery'),
  ('FOOD_PROD', 'Food Production'),
  ('KITCHEN',   'Outlet Kitchen')
ON CONFLICT (code) DO NOTHING;

INSERT INTO shifts (code, name, start_time, end_time, grace_minutes, early_ot_window_start, early_ot_window_end, early_ot_credit_hrs) VALUES
  ('SHIFT_09_18', '09:00 - 18:00 (Standard)',   '09:00', '18:00', 0, '08:00', '08:15', 1.00),
  ('SHIFT_0830',  '08:30 - 17:30 (Early Shop)', '08:30', '17:30', 0, '07:30', '07:45', 1.00)
ON CONFLICT (code) DO NOTHING;

-- Normalized Bilingual KPI Criteria (replacing 30+ sparse Excel columns)
INSERT INTO kpi_criteria (code, role_group, title_en, title_my, display_order) VALUES
  ('MGR_WHOLESALE', 'MANAGER', 'Wholesale/Franchise Order & Stock Accuracy',
   'Wholesale/Franchise အော်ဒါပို့မှန်ကန်မှု/ဘောက်ချာစာရင်းမှန်ကန်မှု/ပစ္စည်းအဝင်ထွက်အချိန်မှီပြုစုမှု', 1),
  ('MGR_LEADERSHIP', 'MANAGER', 'Independent Leadership & Store Supervision',
   'ခေါင်းဆောင်တယောက်အနေဖြင့် တဦးတယောက်တည်း စီမံခန့်ခွဲနိုင်မှု၊ ဆိုင်လိုအပ်ချက်များစစ်ဆေးဆောင်ရွက်နိုင်မှု', 2),
  ('MGR_FINANCE_OPS', 'MANAGER', 'Accounting Accuracy & Operations Problem Solving',
   'စာရင်းတိကျမှု၊ အချိန်မှီစာရင်းစစ်ဆေးနိုင်မှု/ဆိုင်၏ operation တွင် အသေးစိတ်ပါဝင်ဖြေရှင်းနိုင်မှု', 3),
  ('DRV_OPS_SUPPORT', 'DRIVER', 'Store Operations Cooperation & Support',
   'ဆိုင်၏ operation တွင် မိမိနိုင်ရာဘက်မှ ဝိုင်းဝန်းကူညီဆောင်ရွက်မှု/ပူးပေါင်းဆောင်ရွက်မှု', 1),
  ('FM_OUTPUT', 'FOOD_MAKER', 'Average Production Output Target (Corndog/Cheese Ball)',
   'ပျှမ်းမျှမုန့်အရေတွက်ပြီးအောင်လုပ်နိုင်ခြင်း (corndog/cheese ball)', 1),
  ('FM_HYGIENE', 'FOOD_MAKER', 'Production Equipment Cleanliness & Zero Waste',
   'မုန့်လုပ်ဆက်စပ်ပစ္စည်းများ သန့်ရှင်းမှုနှင့် အလေအလွင့်မရှိခြင်း', 2),
  ('FM_QUALITY', 'FOOD_MAKER', 'Size Accuracy & Zero Packaging Error',
   'မုန့် size မှန်ကန်ပြီး error မရှိခြင်း/မုန့်ထုပ်နှင့် အရည်အသွေးမှန်ကန်ခြင်း', 3),
  ('KIT_CLEAN', 'KITCHEN_STAFF', 'Outlet & Counter Cleanliness',
   'သန့်ရှင်းမှု (ဆိုင်၊ ကောင်တာ၊ အသုံးအဆောင်ပစ္စည်းများ)', 1),
  ('KIT_DAMAGE', 'KITCHEN_STAFF', 'Waste & Damage Control',
   'အလေအလွင့် / Damage ထိန်းသိမ်းမှု', 2),
  ('KIT_PACKAGING', 'KITCHEN_STAFF', 'Packaging Quality & Closing Discipline',
   'ပါကင်ထုပ်ပိုးမှု နှင့် ဆိုင်ပိတ်ချိန်တိကျမှု', 3),
  ('KIT_FEEDBACK', 'KITCHEN_STAFF', 'Customer Feedback & Order Accuracy',
   'Customer feedback နှင့် အော်ဒါမှန်ကန်မှု', 4),
  ('KIT_STOCK', 'KITCHEN_STAFF', 'Daily Sales & Stock Reconciliation',
   'နေ့စဉ်အရောင်းစာရင်း နှင့် Stock စာရင်းတိကျမှု', 5)
ON CONFLICT (code) DO NOTHING;

-- 14 Active & Fixed-Payroll Cheesy Bites Staff (from Nov 2026 Salary sheet)
INSERT INTO employees (
  employee_code, full_name, position_title, department_id, branch_id, shift_id,
  enrolled_date, basic_salary, no_leave_incentive_base, on_time_incentive_base,
  sales_bonus_base, ot_multiplier, tracks_punch_out, fixed_payroll_only
) VALUES
  ('app',  'Aye Pwint Phyu',    'Customer Deal Manager', (SELECT id FROM departments WHERE code='MGMT'),      (SELECT id FROM branches WHERE code='HQ'),  (SELECT id FROM shifts WHERE code='SHIFT_09_18'), NULL,         500000, 100000, 50000, 0,     3.00, FALSE, FALSE),
  ('apz',  'Aung Phyo Zaw',     'Operation Manager',     (SELECT id FROM departments WHERE code='MGMT'),      (SELECT id FROM branches WHERE code='HQ'),  (SELECT id FROM shifts WHERE code='SHIFT_09_18'), NULL,         500000,  50000, 50000, 0,     3.00, FALSE, FALSE),
  ('amw',  'Aung Myo Win',      'Driver',                (SELECT id FROM departments WHERE code='LOGISTICS'), (SELECT id FROM branches WHERE code='HQ'),  (SELECT id FROM shifts WHERE code='SHIFT_09_18'), '2025-12-05', 500000,  80000, 50000, 0,     2.00, TRUE,  FALSE),
  ('mzk',  'May Zin Ko',        'Food Maker-1',          (SELECT id FROM departments WHERE code='FOOD_PROD'), (SELECT id FROM branches WHERE code='HQ'),  (SELECT id FROM shifts WHERE code='SHIFT_09_18'), '2025-04-01', 350000,  50000, 50000, 0,     3.00, FALSE, FALSE),
  ('cssh', 'Saw Su Su Htwe',    'Food Maker-2',          (SELECT id FROM departments WHERE code='FOOD_PROD'), (SELECT id FROM branches WHERE code='HQ'),  (SELECT id FROM shifts WHERE code='SHIFT_09_18'), '2025-04-01', 350000,  50000, 50000, 0,     3.00, FALSE, FALSE),
  ('ss',   'Swe Swe',           'Food Maker-4',          (SELECT id FROM departments WHERE code='FOOD_PROD'), (SELECT id FROM branches WHERE code='HQ'),  (SELECT id FROM shifts WHERE code='SHIFT_09_18'), '2026-07-24', 320000,  40000, 40000, 0,     2.00, FALSE, FALSE),
  ('akh',  'Aung Kyaw Hein',    'Kitchen Staff',         (SELECT id FROM departments WHERE code='KITCHEN'),   (SELECT id FROM branches WHERE code='BTT'), (SELECT id FROM shifts WHERE code='SHIFT_09_18'), NULL,         350000,  50000, 50000, 80000, 3.00, FALSE, FALSE),
  ('tth',  'Thu Thu Han',       'Kitchen Staff',         (SELECT id FROM departments WHERE code='KITCHEN'),   (SELECT id FROM branches WHERE code='YMG'), (SELECT id FROM shifts WHERE code='SHIFT_09_18'), NULL,         350000,  50000, 50000, 80000, 3.00, FALSE, FALSE),
  ('etrt', 'Eaint Thiri Theim', 'Kitchen Staff',         (SELECT id FROM departments WHERE code='KITCHEN'),   (SELECT id FROM branches WHERE code='TW'),  (SELECT id FROM shifts WHERE code='SHIFT_0830'),  '2026-02-01', 350000,  50000, 50000, 80000, 2.00, FALSE, FALSE),
  ('yyt',  'Ye Yint Thu',       'Kitchen Staff',         (SELECT id FROM departments WHERE code='KITCHEN'),   (SELECT id FROM branches WHERE code='MNG'), (SELECT id FROM shifts WHERE code='SHIFT_0830'),  '2026-02-01', 350000,  50000, 50000, 80000, 2.00, FALSE, FALSE),
  ('nma',  'Nay Min Aung',      'Kitchen Staff',         (SELECT id FROM departments WHERE code='KITCHEN'),   (SELECT id FROM branches WHERE code='HQ'),  (SELECT id FROM shifts WHERE code='SHIFT_09_18'), '2026-07-24', 350000,  25000, 25000, 60000, 2.00, TRUE,  FALSE),
  ('amh',  'Aung Myo Hein',     'Kitchen Staff',         (SELECT id FROM departments WHERE code='KITCHEN'),   (SELECT id FROM branches WHERE code='HQ'),  (SELECT id FROM shifts WHERE code='SHIFT_09_18'), NULL,         700000,      0,     0, 0,     3.00, FALSE, TRUE),
  ('slpo', 'Shin Lae Phyu Oo',  'Management Support',    (SELECT id FROM departments WHERE code='MGMT'),      (SELECT id FROM branches WHERE code='HQ'),  (SELECT id FROM shifts WHERE code='SHIFT_09_18'), NULL,         500000,      0,     0, 0,     3.00, FALSE, TRUE),
  ('tpsw', 'Thin Phyu Sin Win', 'Management Support',    (SELECT id FROM departments WHERE code='MGMT'),      (SELECT id FROM branches WHERE code='HQ'),  (SELECT id FROM shifts WHERE code='SHIFT_09_18'), NULL,         700000,      0,     0, 0,     3.00, FALSE, TRUE)
ON CONFLICT (employee_code) DO NOTHING;

-- Biometric Machine ID & Code Aliases (solves sssh/cssh, nMa/nnh/nma mismatches!)
INSERT INTO employee_biometric_aliases (employee_id, machine_user_id, machine_code) VALUES
  ((SELECT id FROM employees WHERE employee_code='app'),  '14', 'app'),
  ((SELECT id FROM employees WHERE employee_code='apz'),  '2',  'apZ'),
  ((SELECT id FROM employees WHERE employee_code='amw'),  '24', 'amW'),
  ((SELECT id FROM employees WHERE employee_code='mzk'),  '15', 'mzK'),
  ((SELECT id FROM employees WHERE employee_code='cssh'), '3',  'sssh'),
  ((SELECT id FROM employees WHERE employee_code='ss'),   '36', 'ss'),
  ((SELECT id FROM employees WHERE employee_code='akh'),  '10', 'akh'),
  ((SELECT id FROM employees WHERE employee_code='tth'),  '8',  'TTH'),
  ((SELECT id FROM employees WHERE employee_code='etrt'), '26', 'etrT'),
  ((SELECT id FROM employees WHERE employee_code='yyt'),  '27', 'yyt'),
  ((SELECT id FROM employees WHERE employee_code='nma'),  '35', 'nMa')
ON CONFLICT (machine_code) DO NOTHING;

-- KPI Allocations per Employee (exact caps from Nov 2026 Salary sheet)
INSERT INTO employee_kpi_allocations (employee_id, kpi_criterion_id, max_bonus_amount) VALUES
  -- app (Customer Deal Manager)
  ((SELECT id FROM employees WHERE employee_code='app'), (SELECT id FROM kpi_criteria WHERE code='MGR_WHOLESALE'),  100000),
  ((SELECT id FROM employees WHERE employee_code='app'), (SELECT id FROM kpi_criteria WHERE code='MGR_LEADERSHIP'), 100000),
  -- apz (Operation Manager)
  ((SELECT id FROM employees WHERE employee_code='apz'), (SELECT id FROM kpi_criteria WHERE code='MGR_LEADERSHIP'),  150000),
  ((SELECT id FROM employees WHERE employee_code='apz'), (SELECT id FROM kpi_criteria WHERE code='MGR_FINANCE_OPS'), 150000),
  -- amw (Driver)
  ((SELECT id FROM employees WHERE employee_code='amw'), (SELECT id FROM kpi_criteria WHERE code='DRV_OPS_SUPPORT'),  50000),
  -- mzk & cssh (Food Makers)
  ((SELECT id FROM employees WHERE employee_code='mzk'),  (SELECT id FROM kpi_criteria WHERE code='FM_OUTPUT'),  80000),
  ((SELECT id FROM employees WHERE employee_code='mzk'),  (SELECT id FROM kpi_criteria WHERE code='FM_HYGIENE'), 50000),
  ((SELECT id FROM employees WHERE employee_code='mzk'),  (SELECT id FROM kpi_criteria WHERE code='FM_QUALITY'), 50000),
  ((SELECT id FROM employees WHERE employee_code='cssh'), (SELECT id FROM kpi_criteria WHERE code='FM_OUTPUT'),  80000),
  ((SELECT id FROM employees WHERE employee_code='cssh'), (SELECT id FROM kpi_criteria WHERE code='FM_HYGIENE'), 50000),
  ((SELECT id FROM employees WHERE employee_code='cssh'), (SELECT id FROM kpi_criteria WHERE code='FM_QUALITY'), 50000),
  -- ss (Food Maker-4)
  ((SELECT id FROM employees WHERE employee_code='ss'), (SELECT id FROM kpi_criteria WHERE code='FM_OUTPUT'),  40000),
  ((SELECT id FROM employees WHERE employee_code='ss'), (SELECT id FROM kpi_criteria WHERE code='FM_HYGIENE'), 30000),
  ((SELECT id FROM employees WHERE employee_code='ss'), (SELECT id FROM kpi_criteria WHERE code='FM_QUALITY'), 30000),
  -- Kitchen Staff (akh, tth, etrt, yyt = 30k x 5; nma = 20k x 5)
  ((SELECT id FROM employees WHERE employee_code='akh'),  (SELECT id FROM kpi_criteria WHERE code='KIT_CLEAN'),     30000),
  ((SELECT id FROM employees WHERE employee_code='akh'),  (SELECT id FROM kpi_criteria WHERE code='KIT_DAMAGE'),    30000),
  ((SELECT id FROM employees WHERE employee_code='akh'),  (SELECT id FROM kpi_criteria WHERE code='KIT_PACKAGING'), 30000),
  ((SELECT id FROM employees WHERE employee_code='akh'),  (SELECT id FROM kpi_criteria WHERE code='KIT_FEEDBACK'),  30000),
  ((SELECT id FROM employees WHERE employee_code='akh'),  (SELECT id FROM kpi_criteria WHERE code='KIT_STOCK'),     30000),
  ((SELECT id FROM employees WHERE employee_code='tth'),  (SELECT id FROM kpi_criteria WHERE code='KIT_CLEAN'),     30000),
  ((SELECT id FROM employees WHERE employee_code='tth'),  (SELECT id FROM kpi_criteria WHERE code='KIT_DAMAGE'),    30000),
  ((SELECT id FROM employees WHERE employee_code='tth'),  (SELECT id FROM kpi_criteria WHERE code='KIT_PACKAGING'), 30000),
  ((SELECT id FROM employees WHERE employee_code='tth'),  (SELECT id FROM kpi_criteria WHERE code='KIT_FEEDBACK'),  30000),
  ((SELECT id FROM employees WHERE employee_code='tth'),  (SELECT id FROM kpi_criteria WHERE code='KIT_STOCK'),     30000),
  ((SELECT id FROM employees WHERE employee_code='etrt'), (SELECT id FROM kpi_criteria WHERE code='KIT_CLEAN'),     30000),
  ((SELECT id FROM employees WHERE employee_code='etrt'), (SELECT id FROM kpi_criteria WHERE code='KIT_DAMAGE'),    30000),
  ((SELECT id FROM employees WHERE employee_code='etrt'), (SELECT id FROM kpi_criteria WHERE code='KIT_PACKAGING'), 30000),
  ((SELECT id FROM employees WHERE employee_code='etrt'), (SELECT id FROM kpi_criteria WHERE code='KIT_FEEDBACK'),  30000),
  ((SELECT id FROM employees WHERE employee_code='etrt'), (SELECT id FROM kpi_criteria WHERE code='KIT_STOCK'),     30000),
  ((SELECT id FROM employees WHERE employee_code='yyt'),  (SELECT id FROM kpi_criteria WHERE code='KIT_CLEAN'),     30000),
  ((SELECT id FROM employees WHERE employee_code='yyt'),  (SELECT id FROM kpi_criteria WHERE code='KIT_DAMAGE'),    30000),
  ((SELECT id FROM employees WHERE employee_code='yyt'),  (SELECT id FROM kpi_criteria WHERE code='KIT_PACKAGING'), 30000),
  ((SELECT id FROM employees WHERE employee_code='yyt'),  (SELECT id FROM kpi_criteria WHERE code='KIT_FEEDBACK'),  30000),
  ((SELECT id FROM employees WHERE employee_code='yyt'),  (SELECT id FROM kpi_criteria WHERE code='KIT_STOCK'),     30000),
  ((SELECT id FROM employees WHERE employee_code='nma'),  (SELECT id FROM kpi_criteria WHERE code='KIT_CLEAN'),     20000),
  ((SELECT id FROM employees WHERE employee_code='nma'),  (SELECT id FROM kpi_criteria WHERE code='KIT_DAMAGE'),    20000),
  ((SELECT id FROM employees WHERE employee_code='nma'),  (SELECT id FROM kpi_criteria WHERE code='KIT_PACKAGING'), 20000),
  ((SELECT id FROM employees WHERE employee_code='nma'),  (SELECT id FROM kpi_criteria WHERE code='KIT_FEEDBACK'),  20000),
  ((SELECT id FROM employees WHERE employee_code='nma'),  (SELECT id FROM kpi_criteria WHERE code='KIT_STOCK'),     20000)
ON CONFLICT (employee_id, kpi_criterion_id) DO NOTHING;

-- Default November 2026 Payroll Period + Verified Nov 2026 Variable Inputs
INSERT INTO payroll_periods (period_year, period_month, start_date, end_date, status)
VALUES (2026, 11, '2026-11-01', '2026-11-30', 'DRAFT')
ON CONFLICT (period_year, period_month) DO NOTHING;

INSERT INTO monthly_sales_targets (payroll_period_id, employee_id, target_amount, actual_amount) VALUES
  ((SELECT id FROM payroll_periods WHERE period_year=2026 AND period_month=11), (SELECT id FROM employees WHERE employee_code='akh'),  400000,  664500),
  ((SELECT id FROM payroll_periods WHERE period_year=2026 AND period_month=11), (SELECT id FROM employees WHERE employee_code='tth'),  1200000, 1872000),
  ((SELECT id FROM payroll_periods WHERE period_year=2026 AND period_month=11), (SELECT id FROM employees WHERE employee_code='etrt'), 3180000, 7457000),
  ((SELECT id FROM payroll_periods WHERE period_year=2026 AND period_month=11), (SELECT id FROM employees WHERE employee_code='yyt'),  1200000, 1589000),
  ((SELECT id FROM payroll_periods WHERE period_year=2026 AND period_month=11), (SELECT id FROM employees WHERE employee_code='nma'),  1600000, 1822500)
ON CONFLICT (payroll_period_id, employee_id) DO NOTHING;

INSERT INTO salary_advances (payroll_period_id, employee_id, amount, advance_date, note) VALUES
  ((SELECT id FROM payroll_periods WHERE period_year=2026 AND period_month=11), (SELECT id FROM employees WHERE employee_code='app'),  280000, '2026-11-15', '200000 advance + balance'),
  ((SELECT id FROM payroll_periods WHERE period_year=2026 AND period_month=11), (SELECT id FROM employees WHERE employee_code='cssh'), 100000, '2026-11-15', 'Mid-month advance'),
  ((SELECT id FROM payroll_periods WHERE period_year=2026 AND period_month=11), (SELECT id FROM employees WHERE employee_code='ss'),   200000, '2026-11-15', '50000 + 150000'),
  ((SELECT id FROM payroll_periods WHERE period_year=2026 AND period_month=11), (SELECT id FROM employees WHERE employee_code='nma'),   70000, '2026-11-15', 'Mid-month advance');
