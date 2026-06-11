-- Revenue Split Automation Tool - Supabase Database Schema
-- Paste this script into your Supabase SQL Editor and run it to set up the backend.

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
