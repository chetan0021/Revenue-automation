# Revenue Split Automation Tool

A complete, single-file Revenue Split Automation Tool for managing revenue distribution across team members, with Supabase backend integration and real-time syncing.

---

## Features

- **Cycle Management** – Open, enter data, settle, and archive revenue cycles
- **Live Account Ledger** – Track client payments as they arrive, linked to specific projects
- **Category Splits** – Configurable revenue shares for Courses, Projects, and Guided Projects
- **Project-Level Overrides** – Override default splits per individual project entry
- **Expense Reimbursements** – Fund-backed expense tracking with automatic reimbursement resolution
- **Step-by-Step Settlement** – Automated 5-step settlement report with audit verification
- **Export to Excel (CSV)** – Download the full settlement sheet with one click
- **Real-time Sync** – Supabase Realtime subscriptions so all open sessions stay in sync
- **Offline Demo Mode** – Fully functional without a database using browser localStorage

---

## Files in This Repository

| File | Description |
|------|-------------|
| `index.html` | Single-file application — all HTML, CSS, and JavaScript |
| `schema.sql` | Supabase database schema — paste into SQL Editor and run |
| `README.md` | This file |
| `implementation_plan.md` | Detailed technical design plan and database schema |
| `task.md` | Implementation task checklist (completed) |
| `walkthrough.md` | Architecture walkthrough, math derivation, and setup guide |
| `test.js` | Node.js unit test script for the pure JS calculation engine |

---

## Quick Start

### Option 1 — Offline Demo (No Setup Required)
1. Download or clone this repository
2. Open `index.html` directly in your web browser
3. The app will automatically load with demo data in offline mode
4. All features are fully functional — data is stored in your browser's localStorage

### Option 2 — Connect to Supabase (Full Backend)
1. **Create a Supabase project** at [supabase.com](https://supabase.com)
2. **Run the schema**: Open your Supabase project → SQL Editor → paste contents of `schema.sql` → Run
3. **Get your API keys**: Project Settings → API → copy Project URL and anon public key
4. **Connect the app**: Open `index.html` → click **Database Settings** (bottom-left) → enter URL and key → Connect & Reload

---

## How It Works

### Revenue Calculation Engine

The core `calculateSettlement(state)` function is a pure JavaScript function with no side effects:

```
For each member:
  gross_earned = sum(entry.amount × split_pct) across all entries
  retention    = gross_earned × global_retention_pct
  net_payout   = gross_earned - retention

company_pool_new = sum(all retentions)

payer = member with highest ledger balance received

For each non-payer member:
  adjusted_balance = ledger_received - reimbursements_owed
  transfer_needed  = net_payout - adjusted_balance
  if > 0: payer sends this amount to them
  if ≤ 0: member has surplus, sends it back to payer

company_holder_receives = company_pool_new + remaining_fund_balances
net_transfer_to_company_holder = company_holder_receives - their_adjusted_balance

Verification:
  sum(net_payouts) + company_pool_new == total_revenue  →  ✓ or ✗
```

### Running Tests

```bash
node test.js
```

Expected output:
```
✓ SUCCESS: All calculation engine math checks passed!
```

---

## Supabase Tables

| Table | Purpose |
|-------|---------|
| `members` | Team members with roles and fund-holder flags |
| `settings` | Global retention percentage |
| `category_splits` | Per-category revenue share configuration |
| `cycles` | Revenue cycles with open/settled status |
| `entries` | Course, project, and guided project entries |
| `entry_splits` | Per-entry split overrides |
| `funds` | Expense fund definitions with opening balances |
| `expenses` | Expense records linked to funds and members |
| `ledger_entries` | Live payment receipt tracking per member |
| `settlements` | Archived cycle settlement snapshots (JSON) |

---

## Technology Stack

- **Frontend**: Vanilla HTML, CSS, and JavaScript (no frameworks)
- **Backend**: Supabase (PostgreSQL + Realtime)
- **Fonts**: Plus Jakarta Sans + Outfit (Google Fonts)
- **Storage**: Supabase or browser localStorage (auto-fallback)
- **Export**: Client-side CSV generation

---

## License

MIT — free to use and modify for your own business needs.
