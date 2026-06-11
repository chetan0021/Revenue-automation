# Walkthrough - Revenue Split Automation Tool

We have built a fully featured, single-file **Revenue Split Automation Tool** with a Supabase database backend, a real-time responsive dashboard, an interactive ledger tracker, and automated audit checking.

The workspace contains:
1. [index.html](file:///c:/Users/R&D%20Chetan%20V/Documents/Revenue%20automation/index.html): The complete frontend application containing HTML, CSS styling, UI views, data management, and the calculation engine.
2. [schema.sql](file:///c:/Users/R&D%20Chetan%20V/Documents/Revenue%20automation/schema.sql): Database schema migration script containing DDL commands, Row Level Security (RLS) permissive policies, and Supabase Realtime channel setup.

---

## Architectural Highlights

### 1. Dual Storage Mode (Supabase / Offline Demo)
If no Supabase URL/Key credentials are saved in the app, it automatically operates in **Offline Demo Mode**.
- It uses simulated seed data stored in the browser's `localStorage`.
- All operations (creating members, adding projects, writing ledger payments, recording expenses, settling cycles) are fully operational offline.
- When you paste your Supabase URL & Anon Key into the "Database Settings" modal, the app switches to **Synced Mode**, replicating data to/from the Supabase database.

### 2. Live Ledger & Pending Payments Tracker
Rather than statically entering account balances, payment receivers have a live ledger.
- The **Ledger Entry Form** lets you log client payments, linking them to projects.
- The **Pending Payments Tracker** calculates expected project revenue vs actual ledger payments received, displaying a progress bar showing `% cleared`.
- The **Dashboard Widget** shows total cycle expectations, actual ledger totals, pending cash, and a live horizontal list of member balances.

### 3. Step-by-Step Settlement Page
- **Step 1 — Starting positions**: Table showing what members physically received in their accounts vs their net payouts.
- **Step 2 — Expense reimbursements**: Details which fund owes which member for fronted expenses. It displays updated balances showing starting balances corrected for expense outflows.
- **Step 3 — Transfers**: An optimized ledger of bank transfers. The payer (member with highest account balance) transfers money to other members. If a member's client payments exceed their net payout, the engine generates a reverse transfer to return the surplus to the payer.
- **Step 4 — Final balances**: Validates that each member's final cash take-home matches their expected net payout.
- **Step 5 — Grand verification**: Double checks that `sum(net payouts) + company pool = total client revenue`.

---

## The Calculation Engine Math

To resolve expenses cleanly and prevent cash imbalances, the calculation engine calculates `adjusted_balance` for each member as:
$$\text{adjusted\_balance} = \text{client\_payments\_received} - \text{reimbursement\_owed}$$

### Why Subtraction?
Since a member's ledger records incoming payments received from clients, the ledger balance is their raw cash inflow. If a member spent ₹X on a company expense, they paid it out of their pocket. So their physical cash is $\text{ledger} - X$.
When they receive ₹X back as a reimbursement from the company fund, their physical cash returns to the ledger amount. Thus, their effective starting cash for revenue distribution is $\text{ledger} - X$, and they are owed a transfer of $X$ from the company fund. 
The payer transfers this net difference. By subtracting the reimbursement from their starting balance, the engine automatically reduces their transfer outflow (or increases their transfer inflow) by the reimbursement amount. The payer acts as the intermediary, and the company holder offsets the reimbursement in the final company pool transfer, keeping the books perfectly balanced.

For the company holder, their expected take-home includes the company pool plus remaining funds:
$$\text{expected\_take\_home} = \text{net\_payout} + \text{company\_holder\_receives} - \text{opening\_funds\_total}$$

---

## Verification Results

We verified the calculation engine using automated unit tests matching the specified spec values. The checks verified:
- Total client revenue expected
- Sum of net payouts (after retention)
- Company pool calculations
- Payer identification
- Expense reimbursement calculations
- Final take-home matching expected values for both standard members and company holders.

All tests passed successfully:
```json
{
  "totalRevenue": true,
  "netPayoutsSum": true,
  "companyPool": true,
  "payer": true,
  "reimbursements": true,
  "verified": true,
  "payerMatches": true
}
```

---

## How to Set Up the Supabase Backend

1. **Create a Supabase Project**: Go to [Supabase](https://supabase.com) and create a new project.
2. **Run SQL Migrations**: Copy the contents of [schema.sql](file:///c:/Users/R&D%20Chetan%20V/Documents/Revenue%20automation/schema.sql), open the **SQL Editor** in your Supabase dashboard, paste it, and click **Run**.
3. **Get API Keys**: Go to **Project Settings** -> **API** in Supabase and copy the **Project URL** and **anon public key**.
4. **Connect the App**: Open `index.html` in your web browser, click **Database Settings** in the bottom left, paste the URL and Key, and click **Connect**.
5. **Real-time Syncing**: The app will connect and subscribe to Postgres Realtime changes. Any change made in one browser tab will instantly sync to all other open sessions!
