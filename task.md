# Implementation Tasks

- [x] Create SQL Schema (`schema.sql`) for Supabase database tables, RLS policies, and realtime replication
- [x] Implement `index.html` structure with modern styling and sidebar navigation
- [x] Write CSS for the dashboard layout, custom typography, member color badges, and interactive animations
- [x] Implement the core calculation engine in JS (`calculateSettlement(state)`)
- [x] Implement Supabase API client wrapper with a fallback to `localStorage` for offline use and testing
- [x] Build the interactive UI panels:
  - [x] Header Widget (realtime dashboard showing totals and member balances)
  - [x] Settings Page (member table, global retention %, category splits with 100% validation, expense funds)
  - [x] Data Entry Page (active cycle management, courses total, projects list with override splits, expenses list, live ledger input and view, pending payments tracker with progress bars)
  - [x] Settlement Page (step-by-step resolution, payer calculation, transfers list, export to CSV, and settle/archive cycle action)
  - [x] History Page (viewing past settled cycles)
- [x] Add Realtime event handling (Supabase subscriptions) to automatically recalculate on changes
- [x] Include calculation engine diagnostic tests in the UI
- [x] Verify functionality (run diagnostics, verify UI rendering, check data persistency)
