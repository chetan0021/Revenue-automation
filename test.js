// Test Script to run calculateSettlement diagnostics in Node
const fs = require('fs');
const path = require('path');

function calculateSettlement(state) {
  const retentionPct = Number(state.retentionPct || 0);
  const members = state.members || [];
  const categorySplits = state.categorySplits || [];
  const entries = state.entries || [];
  const entrySplits = state.entrySplits || [];
  const ledgerEntries = state.ledgerEntries || [];
  const funds = state.funds || [];
  const expenses = state.expenses || [];

  // 1. Calculate physical account balance received per member from ledger
  const memberBalances = {};
  members.forEach(m => {
    memberBalances[m.id] = 0;
  });
  ledgerEntries.forEach(le => {
    if (memberBalances[le.received_by_member_id] !== undefined) {
      memberBalances[le.received_by_member_id] += Number(le.amount || 0);
    }
  });

  // 2. Map category splits by category and member
  const splitsMap = {}; 
  categorySplits.forEach(s => {
    if (!splitsMap[s.category]) splitsMap[s.category] = {};
    splitsMap[s.category][s.member_id] = Number(s.share_pct || 0);
  });

  // Map entry split overrides
  const overridesMap = {}; 
  entrySplits.forEach(os => {
    if (!overridesMap[os.entry_id]) overridesMap[os.entry_id] = {};
    overridesMap[os.entry_id][os.member_id] = Number(os.share_pct_override || 0);
  });

  // Calculate gross_earned for each member
  const grossEarned = {};
  members.forEach(m => {
    grossEarned[m.id] = 0;
  });

  let totalRevenue = 0;

  entries.forEach(entry => {
    const amount = Number(entry.amount || 0);
    totalRevenue += amount;

    if (entry.category === 'courses') {
      const splits = splitsMap['courses'] || {};
      members.forEach(m => {
        const pct = splits[m.id] || 0;
        grossEarned[m.id] += amount * (pct / 100);
      });
    } else if (entry.category === 'guided') {
      const splits = splitsMap['guided'] || {};
      members.forEach(m => {
        const pct = splits[m.id] || 0;
        grossEarned[m.id] += amount * (pct / 100);
      });
    } else if (entry.category === 'projects') {
      const overrides = overridesMap[entry.id];
      if (overrides && Object.keys(overrides).length > 0) {
        members.forEach(m => {
          const pct = overrides[m.id] || 0;
          grossEarned[m.id] += amount * (pct / 100);
        });
      } else {
        const splits = splitsMap['projects'] || {};
        members.forEach(m => {
          const pct = splits[m.id] || 0;
          grossEarned[m.id] += amount * (pct / 100);
        });
      }
    }
  });

  // 3. Calculate retention and net payout
  const retentions = {};
  const netPayouts = {};
  let companyPoolNew = 0;

  members.forEach(m => {
    const gross = grossEarned[m.id];
    const retention = gross * (retentionPct / 100);
    const netPayout = gross - retention;

    retentions[m.id] = retention;
    netPayouts[m.id] = netPayout;
    companyPoolNew += retention;
  });

  // 4. Identify Payer
  let payerId = null;
  let maxBalance = -Infinity;
  members.forEach(m => {
    const bal = memberBalances[m.id] || 0;
    if (bal > maxBalance) {
      maxBalance = bal;
      payerId = m.id;
    }
  });

  // 5. Resolve expenses
  const fundBalances = {};
  funds.forEach(f => {
    fundBalances[f.name] = Number(f.opening_balance || 0);
  });

  const reimbursementsOwed = {};
  members.forEach(m => {
    reimbursementsOwed[m.id] = 0;
  });

  expenses.forEach(exp => {
    const amt = Number(exp.amount || 0);
    // Deduct from fund
    if (fundBalances[exp.fund_name] !== undefined) {
      fundBalances[exp.fund_name] -= amt;
    } else {
      fundBalances[exp.fund_name] = -amt; 
    }

    // Reimbursement
    if (exp.reimbursable && exp.paid_by_member_id) {
      if (reimbursementsOwed[exp.paid_by_member_id] !== undefined) {
        reimbursementsOwed[exp.paid_by_member_id] += amt;
      }
    }
  });

  // Calculate adjusted starting balances for redistribution
  const adjustedBalances = {};
  members.forEach(m => {
    adjustedBalances[m.id] = (memberBalances[m.id] || 0) - (reimbursementsOwed[m.id] || 0);
  });

  // Identify company holder
  const companyHolder = members.find(m => m.is_company_holder) || null;
  const companyHolderId = companyHolder ? companyHolder.id : null;

  // 6. Calculate Transfers
  const transfers = [];
  const transferDetails = {};
  members.forEach(m => {
    transferDetails[m.id] = 0;
  });

  let totalTransfersSent = 0;

  // Company holder receives: company_pool_new + remaining fund balance
  let sumRemainingFunds = 0;
  Object.keys(fundBalances).forEach(k => {
    sumRemainingFunds += fundBalances[k];
  });
  const companyHolderReceives = companyPoolNew + sumRemainingFunds;

  members.forEach(m => {
    if (m.id === payerId) return;

    if (m.id === companyHolderId) {
      // Company holder transfer calculation
      const netTransferToCompanyHolder = companyHolderReceives - adjustedBalances[m.id];
      if (netTransferToCompanyHolder > 0) {
        transfers.push({
          from: payerId,
          to: m.id,
          amount: netTransferToCompanyHolder,
          type: 'company_pool',
          description: `${m.name} receives company pool + remaining fund balance`
        });
        totalTransfersSent += netTransferToCompanyHolder;
        transferDetails[m.id] += netTransferToCompanyHolder;
      } else if (netTransferToCompanyHolder < 0) {
        const refund = Math.abs(netTransferToCompanyHolder);
        transfers.push({
          from: m.id,
          to: payerId,
          amount: refund,
          type: 'company_pool_refund',
          description: `${m.name} transfers excess company funds back to Payer`
        });
        totalTransfersSent -= refund;
        transferDetails[m.id] -= refund;
      }
    } else {
      // Standard member payout offset
      const transferNeeded = netPayouts[m.id] - adjustedBalances[m.id];
      if (transferNeeded > 0) {
        transfers.push({
          from: payerId,
          to: m.id,
          amount: transferNeeded,
          type: 'member_net_payout',
          description: `${m.name} receives net payout offset`
        });
        totalTransfersSent += transferNeeded;
        transferDetails[m.id] += transferNeeded;
      } else if (transferNeeded < 0) {
        const refund = Math.abs(transferNeeded);
        transfers.push({
          from: m.id,
          to: payerId,
          amount: refund,
          type: 'member_payout_refund',
          description: `${m.name} transfers surplus back to Payer`
        });
        totalTransfersSent -= refund;
        transferDetails[m.id] -= refund;
      }
    }
  });

  // 7. Calculate Payer's final take-home
  let payerFinalTakeHome = 0;
  if (payerId) {
    const payerPhys = memberBalances[payerId] || 0;
    const payerReimb = reimbursementsOwed[payerId] || 0;
    payerFinalTakeHome = payerPhys + payerReimb - totalTransfersSent;
  }

  // 8. Verification
  const totalNetPayouts = Object.values(netPayouts).reduce((a, b) => a + b, 0);
  const grandTotalDistributed = totalNetPayouts + companyPoolNew;
  const verificationDiff = Math.abs(grandTotalDistributed - totalRevenue);
  const isVerified = verificationDiff < 0.05;

  let openingFundsTotal = 0;
  funds.forEach(f => {
    openingFundsTotal += Number(f.opening_balance || 0);
  });

  let payerMatches = false;
  if (payerId) {
    if (payerId === companyHolderId) {
      const expectedPayerTakeHome = netPayouts[payerId] + companyHolderReceives - openingFundsTotal;
      payerMatches = Math.abs(payerFinalTakeHome - expectedPayerTakeHome) < 0.05;
    } else {
      const expectedPayerTakeHome = netPayouts[payerId];
      payerMatches = Math.abs(payerFinalTakeHome - expectedPayerTakeHome) < 0.05;
    }
  }

  return {
    memberBalances,
    grossEarned,
    retentions,
    netPayouts,
    companyPoolNew,
    payerId,
    fundBalances,
    reimbursementsOwed,
    adjustedBalances,
    transfers,
    transferDetails,
    payerFinalTakeHome,
    totalRevenue,
    totalNetPayouts,
    grandTotalDistributed,
    verificationDiff,
    isVerified,
    payerMatches
  };
}

const mockState = {
  retentionPct: 15,
  members: [
    { id: "m1", name: "Yasmeen", role: "Instructor", is_account_holder: true, is_company_holder: true },
    { id: "m2", name: "Rachana", role: "Instructor", is_account_holder: true, is_company_holder: false },
    { id: "m3", name: "Chethan", role: "Coordinator", is_account_holder: false, is_company_holder: false }
  ],
  categorySplits: [
    { category: "courses", member_id: "m1", share_pct: 50 },
    { category: "courses", member_id: "m2", share_pct: 50 },
    { category: "projects", member_id: "m1", share_pct: 90 },
    { category: "projects", member_id: "m2", share_pct: 10 },
    { category: "guided", member_id: "m1", share_pct: 100 }
  ],
  entries: [
    { id: "e1", category: "courses", name: "Courses Total", amount: 10000 },
    { id: "e2", category: "projects", name: "Client Website", amount: 20000, instructor_member_id: "m1" },
    { id: "e3", category: "projects", name: "Custom Script", amount: 5000, instructor_member_id: "m2" }
  ],
  ledgerEntries: [
    { received_by_member_id: "m1", amount: 25000 },
    { received_by_member_id: "m2", amount: 10000 }
  ],
  funds: [
    { name: "Old Company Balance", opening_balance: 50000 }
  ],
  expenses: [
    { description: "Server hosting", amount: 2000, paid_by_member_id: "m2", fund_name: "Old Company Balance", reimbursable: true }
  ]
};

const result = calculateSettlement(mockState);
console.log("Calculations result output:", JSON.stringify(result, null, 2));

const checks = {
  totalRevenue: result.totalRevenue === 35000,
  netPayoutsSum: Math.abs(result.totalNetPayouts - 29750) < 0.01,
  companyPool: result.companyPoolNew === 5250,
  payer: result.payerId === "m1",
  reimbursements: result.reimbursementsOwed["m2"] === 2000,
  verified: result.isVerified === true,
  payerMatches: result.payerMatches === true
};

console.log("Checks report:", checks);
const allPassed = Object.values(checks).every(v => v);
if (allPassed) {
  console.log("✓ SUCCESS: All calculation engine math checks passed!");
  process.exit(0);
} else {
  console.error("✗ FAILURE: Mathematical checks failed!");
  process.exit(1);
}
