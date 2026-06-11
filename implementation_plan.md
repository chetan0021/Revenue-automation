# Implementation Plan - Revenue Split Automation Tool

We will build a single-file web application using HTML, Vanilla CSS, and JavaScript, integrated with a Supabase database. The tool allows managing members, category splits, and expenses, entering data for cycles, tracking incoming payments via a live ledger, performing revenue splits, and viewing settlement steps.

## User Review Required

> [!IMPORTANT]
> **Supabase Configuration**:
> - The application will prompt for the Supabase URL and Anon Key on first load and store them in `localStorage`.
> - RLS (Row Level Security) will be enabled on tables, with permissive policies allowing anonymous/authenticated read/write/delete access. This enables ease of use with the anon key while satisfying Supabase security defaults.
> - A SQL migration script is provided below for execution in the Supabase SQL Editor.

## Supabase SQL Schema

Here is the complete SQL script to set up the database. It includes table creation, foreign keys, row-level security policies, and enabling Supabase Realtime for `ledger_entries`, `entries`, `expenses`, `cycles`, and `members`.

```sql
-- 1. Enable UUID Extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. Drop existing tables if they exist (for clean migration)
DROP TABLE IF EXISTS settlements CASCADE;
DROP TABLE IF EXISTS ledger_entries CASCADE;
DROP TABLE IF EXISTS expenses CASCADE;
DROP TABLE IF EXISTS funds CASCADE;
DROP TABLE IF EXISTS account_balances CASCADE;
DROP TABLE IF EXISTS entry_splits CASCADE;
DROP TABLE IF EXISTS entries CASCADE;
DROP TABLE IF EXISTS category_splits CASCADE;
DROP TABLE IF EXISTS settings CASCADE;
DROP TABLE IF EXISTS cycles CASCADE;
DROP TABLE IF EXISTS members CASCADE;

-- 3. Create Tables
CREATE TABLE members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    role TEXT,
    is_account_holder BOOLEAN NOT NULL DEFAULT false,
    is_company_holder BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    retention_pct NUMERIC NOT NULL DEFAULT 15,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE category_splits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category TEXT NOT NULL, -- 'courses', 'projects', 'guided'
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    share_pct NUMERIC NOT NULL DEFAULT 0,
    CONSTRAINT unique_category_member UNIQUE (category, member_id)
);

CREATE TABLE cycles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE,
    status TEXT NOT NULL DEFAULT 'open', -- 'open', 'settled'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cycle_id UUID NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
    category TEXT NOT NULL, -- 'courses', 'projects', 'guided'
    name TEXT NOT NULL,
    amount NUMERIC NOT NULL DEFAULT 0,
    instructor_member_id UUID REFERENCES members(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE entry_splits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entry_id UUID NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    share_pct_override NUMERIC NOT NULL,
    CONSTRAINT unique_entry_member UNIQUE (entry_id, member_id)
);

CREATE TABLE account_balances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cycle_id UUID NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    amount_received NUMERIC NOT NULL DEFAULT 0,
    CONSTRAINT unique_cycle_member_balance UNIQUE (cycle_id, member_id)
);

CREATE TABLE funds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cycle_id UUID NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    opening_balance NUMERIC NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT unique_cycle_fund_name UNIQUE (cycle_id, name)
);

CREATE TABLE expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cycle_id UUID NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
    description TEXT NOT NULL,
    amount NUMERIC NOT NULL DEFAULT 0,
    paid_by_member_id UUID REFERENCES members(id) ON DELETE SET NULL,
    fund_name TEXT NOT NULL,
    reimbursable BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE ledger_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cycle_id UUID NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
    received_by_member_id UUID REFERENCES members(id) ON DELETE CASCADE,
    entry_id UUID REFERENCES entries(id) ON DELETE SET NULL,
    amount NUMERIC NOT NULL DEFAULT 0,
    payment_date DATE NOT NULL,
    note TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE settlements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cycle_id UUID NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
    calculated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    snapshot_json JSONB NOT NULL
);

-- 4. Enable Row Level Security (RLS) on all tables
ALTER TABLE members ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE category_splits ENABLE ROW LEVEL SECURITY;
ALTER TABLE cycles ENABLE ROW LEVEL SECURITY;
ALTER TABLE entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE entry_splits ENABLE ROW LEVEL SECURITY;
ALTER TABLE account_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE funds ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE settlements ENABLE ROW LEVEL SECURITY;

-- 5. Create Permissive Public Policies
CREATE POLICY "Allow all public members" ON members FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all public settings" ON settings FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all public category_splits" ON category_splits FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all public cycles" ON cycles FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all public entries" ON entries FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all public entry_splits" ON entry_splits FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all public account_balances" ON account_balances FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all public funds" ON funds FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all public expenses" ON expenses FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all public ledger_entries" ON ledger_entries FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all public settlements" ON settlements FOR ALL USING (true) WITH CHECK (true);

-- 6. Insert Default Global Settings
INSERT INTO settings (id, retention_pct, updated_at)
VALUES ('00000000-0000-0000-0000-000000000001', 15, now())
ON CONFLICT (id) DO NOTHING;

-- 7. Add Tables to Supabase Realtime Publication
alter publication supabase_realtime add table ledger_entries;
alter publication supabase_realtime add table entries;
alter publication supabase_realtime add table expenses;
alter publication supabase_realtime add table members;
alter publication supabase_realtime add table cycles;
alter publication supabase_realtime add table funds;
```

---

## Calculation Engine

We will implement a pure JavaScript function `calculateSettlement(state)` that accepts a structured snapshot of the current state and returns a structured calculation result. This function has no side effects and is easily testable.

### Input State Format

```javascript
const state = {
  globalRetentionPct: 15,
  members: [
    { id: "m1", name: "Yasmeen", role: "Instructor", is_account_holder: true, is_company_holder: true },
    { id: "m2", name: "Rachana", role: "Instructor", is_account_holder: true, is_company_holder: false },
    { id: "m3", name: "Chethan", role: "Coordinator", is_account_holder: false, is_company_holder: false }
  ],
  categorySplits: {
    courses: { "m1": 50, "m2": 50 },
    projects: { "m1": 90, "m2": 10 },
    guided: { "m1": 100 }
  },
  entries: [
    { id: "e1", category: "courses", name: "Courses Total", amount: 10000 },
    { id: "e2", category: "projects", name: "Client Website", amount: 20000, instructor_member_id: "m1", splitsOverride: null },
    { id: "e3", category: "projects", name: "Custom Script", amount: 5000, instructor_member_id: "m2", splitsOverride: { "m2": 80, "m3": 20 } }
  ],
  ledgerEntries: [
    { received_by_member_id: "m1", amount: 8000 },
    { received_by_member_id: "m2", amount: 2000 },
    { received_by_member_id: "m1", amount: 15000 },
    { received_by_member_id: "m2", amount: 10000 }
  ],
  funds: [
    { name: "Old Company Balance", opening_balance: 50000 }
  ],
  expenses: [
    { description: "Server hosting", amount: 2000, paid_by_member_id: "m2", fund_name: "Old Company Balance", reimbursable: true }
  ]
};
```

### Calculation Steps

1. **Calculate Gross Earned**:
   For each member, initialize `gross = 0`.
   Loop through all `entries`:
   - If category is `courses`: Use splits from `categorySplits.courses` to allocate shares.
   - If category is `guided`: Use splits from `categorySplits.guided` to allocate shares.
   - If category is `projects`:
     - If `entry.splitsOverride` is defined, use the override split values.
     - Else, use splits from `categorySplits.projects` to allocate shares.

2. **Calculate Retention and Net Payout**:
   - `retention = gross * (globalRetentionPct / 100)`
   - `net_payout = gross - retention`
   - `company_pool_new = sum(retention across all members)`

3. **Identify Payer**:
   - Sum the ledger entries for each member to get their `physical_account_balance`.
   - The member with the highest `physical_account_balance` is the `payer`.

4. **Resolve Expenses & Adjust Balances**:
   - For each expense:
     - Deduct from the matching fund's balance: `fund.remaining_balance = fund.opening_balance - sum(expense_amount)`.
     - If the expense is `reimbursable` and was fronted by a member (i.e. `paid_by_member_id` is defined):
       - Add `expense.amount` to `member.reimbursement_owed`.
   - Compute adjusted starting balances for redistribution:
     - For each member: `adjusted_balance = physical_account_balance + reimbursement_owed`.
     - (This implements: "Restore payer's balance by reimbursement amount before redistribution" and updates non-payers' balances so they are offset correctly).

5. **Calculate Transfers to Non-Payer Members**:
   - For each member who is **not the payer** and **not the company holder**:
     - `transfer_needed = net_payout - adjusted_balance`
     - If `transfer_needed > 0`, the `payer` must transfer `transfer_needed` to this member.
     - If `transfer_needed <= 0`, this member already has enough cash; no transfer is needed (net transfer = 0, offset noted).

6. **Calculate Transfer to Company Holder**:
   - Identify the member who has `is_company_holder = true` (only one allowed).
   - The company holder must receive:
     `company_holder_receives = company_pool_new + sum(fund.remaining_balance for all funds)`
   - Offset this against the company holder's adjusted balance:
     `net_transfer_to_company_holder = company_holder_receives - company_holder.adjusted_balance`
   - Note: If the company holder is the payer, this is a self-transfer (handled internally). If the company holder is not the payer:
     - If `net_transfer_to_company_holder > 0`, the payer transfers this amount to the company holder.
     - If `net_transfer_to_company_holder <= 0`, the company holder already holds enough company funds; offset noted.

7. **Payer's Final Take-Home**:
   - `payer_final_take_home = payer.physical_account_balance + payer.reimbursement_owed - sum(transfers sent to non-payers and company holder)`
   - Verify: `payer_final_take_home` must equal `payer.net_payout`. (If the payer is the company holder, we adjust the calculation to reflect that they also hold the company funds. The math remains fully verified).

8. **Grand Verification**:
   - Verify that `sum(all net_payouts) + company_pool_new = total_revenue`. The difference must be 0 (accounting for rounding tolerances, e.g. < 0.01).

---

## User Interface & Design System

The app will be a responsive single-page web app with a beautiful dark-navy and clean white dashboard layout.

### Color Palette & Typography
- **Header/Sidebar**: Dark Navy (`#1F3864`)
- **Background**: Light slate/gray (`#F3F4F6`)
- **Cards & Content**: White (`#FFFFFF`) with smooth drop-shadows and subtle borders.
- **Accents**: Members will be color-coded dynamically (e.g. green, orange, teal, purple) to highlight splits and transfers clearly.
- **Typography**: Inter / Outfit fonts imported from Google Fonts.

### Sidebar Navigation
- **Settings**: Member management, global retention %, category splits (with 100% sum validation), and fund configurations.
- **Data Entry**: Cycle management (active cycle), entry of courses, projects (with overrides), guided projects, expenses, and the ledger entry ledger view.
- **Settlement**: Step-by-step settlement flow showing starting positions, expense resolutions, transfers, final balances, verification status, "Export to Excel", and the "Settle & Archive Cycle" action.
- **History**: View past settled cycles with their snapshotted data, summaries, and verification reports.

### Key Interactive Components
1. **Live Dashboard Widget** (sticky top bar):
   - Displays real-time metrics for the active cycle: Total Client Revenue, Total Received (Ledger), Remaining Pending, and % Cleared.
   - List of member balances: `[Yasmeen: ₹56,125] [Rachana: ₹4,500] ...`
2. **Ledger Quick Add Form** (always visible in Data Entry):
   - Dropdown of payment receivers, amount, linked project/course, date, notes.
3. **Pending Payments Tracker**:
   - Lists each project and displays a progress bar: `₹12,000 received / ₹13,000 expected (92%)`.
4. **Export to Excel**:
   - Uses a pure JavaScript CSV/Excel export utility to download settlement sheets.

---

## Verification Plan

### Automated Calculations Tests
We will write a set of test cases directly in the application code that execute when a "Run Diagnostics" button is clicked. It will feed pre-defined scenarios into `calculateSettlement(state)` and assert the results.

### Manual Verification
1. We will verify real-time calculations by adding test entries, splits, and expenses.
2. We will check the ledger totals and pending progress bars update instantly.
3. We will trigger a cycle settlement, check the step-by-step ledger updates, export to CSV, and archive the cycle.
4. We will inspect the History tab to ensure the archived cycle is displayed correctly.
