(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Reconcile = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function num(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  function text(value) {
    return value == null ? '' : String(value).trim();
  }

  function deptOf(row) {
    return text(row && (row.dept || row.department));
  }

  function typeOf(row) {
    return text(row && (row.type || row.expenseType));
  }

  function amountOf(row) {
    if (!row) return 0;
    if (row.amount != null && row.amount !== '') return num(row.amount);
    return num(row.budgetAmount);
  }

  function yearOf(row) {
    if (!row || row.year == null || row.year === '') return '';
    return String(row.year);
  }

  function monthOf(row) {
    if (!row || row.month == null || row.month === '') return '';
    const n = Number(row.month);
    return Number.isFinite(n) ? String(n) : '';
  }

  function bump(map, key, issue) {
    const hit = map.get(key);
    if (hit) {
      hit.amount += issue.amount;
      hit.count += issue.count;
      return;
    }
    map.set(key, {
      kind: issue.kind,
      dept: issue.dept,
      type: issue.type,
      year: issue.year,
      month: issue.month,
      amount: issue.amount,
      count: issue.count,
    });
  }

  function takeIssues(map) {
    return Array.from(map.values()).sort(function (a, b) {
      if (b.amount !== a.amount) return b.amount - a.amount;
      return String(a.dept).localeCompare(String(b.dept), 'zh');
    }).slice(0, 40);
  }

  function audit(expense, budget, knownTypes) {
    const expenses = expense || [];
    const budgets = budget || [];
    const known = Array.isArray(knownTypes) ? new Set(knownTypes) : null;
    const budgetExact = new Map();
    const budgetLoose = new Map();

    budgets.forEach(function (row) {
      const dept = deptOf(row) || '未分配';
      const type = typeOf(row) || '未分类';
      const year = yearOf(row);
      const month = monthOf(row);
      const amount = amountOf(row);
      const loose = year + '|' + dept + '|' + type;
      budgetExact.set(loose + '|' + month, (budgetExact.get(loose + '|' + month) || 0) + amount);
      let bag = budgetLoose.get(loose);
      if (!bag) {
        bag = { annual: 0, months: new Set() };
        budgetLoose.set(loose, bag);
      }
      if (!month) bag.annual += amount;
      else bag.months.add(month);
    });

    const seen = new Map();
    const expenseExact = new Set();
    const expenseLoose = new Set();
    const buckets = {
      'missing-dept': new Map(),
      unclassified: new Map(),
      duplicate: new Map(),
      'actual-only': new Map(),
      'budget-only': new Map(),
      'month-mismatch': new Map(),
    };
    let expenseCount = 0;
    let classifiedCount = 0;
    let missingDeptCount = 0;
    let duplicateCount = 0;
    let unmatchedCount = 0;
    let monthMismatchCount = 0;
    let sourceActual = 0;
    let matchedActual = 0;

    expenses.forEach(function (row) {
      expenseCount += 1;
      const dept = deptOf(row);
      const type = typeOf(row);
      const year = yearOf(row);
      const month = monthOf(row);
      const amount = amountOf(row);
      const deptLabel = dept || '未分配';
      const typeLabel = type || '未分类';
      sourceActual += amount;
      if (!dept) {
        missingDeptCount += 1;
        bump(buckets['missing-dept'], deptLabel + '|' + typeLabel + '|' + year + '|' + month, {
          kind: 'missing-dept', dept: deptLabel, type: typeLabel, year: year, month: month, amount: amount, count: 1,
        });
      }
      const classified = !!type && (!known || known.has(type));
      if (classified) classifiedCount += 1;
      else {
        bump(buckets.unclassified, deptLabel + '|' + typeLabel + '|' + year + '|' + month, {
          kind: 'unclassified', dept: deptLabel, type: typeLabel, year: year, month: month, amount: amount, count: 1,
        });
      }
      const sig = [year, month, deptLabel, typeLabel, amount, text(row.channel), text(row.shop), text(row.brand), text(row.line)].join('|');
      const times = seen.get(sig) || 0;
      seen.set(sig, times + 1);
      if (times >= 1) {
        duplicateCount += 1;
        bump(buckets.duplicate, sig, {
          kind: 'duplicate', dept: deptLabel, type: typeLabel, year: year, month: month, amount: amount, count: 1,
        });
      }
      const loose = year + '|' + deptLabel + '|' + typeLabel;
      const exact = loose + '|' + month;
      expenseLoose.add(loose);
      if (month) expenseExact.add(exact);
      const looseBag = budgetLoose.get(loose);
      const exactAmt = budgetExact.get(exact) || 0;
      const annual = looseBag ? looseBag.annual : 0;
      if (exactAmt > 0 || annual > 0 || (!month && looseBag)) {
        matchedActual += amount;
        return;
      }
      if (looseBag && month && looseBag.months.size && !looseBag.months.has(month)) {
        monthMismatchCount += 1;
        bump(buckets['month-mismatch'], loose + '|' + month, {
          kind: 'month-mismatch', dept: deptLabel, type: typeLabel, year: year, month: month, amount: amount, count: 1,
        });
        return;
      }
      unmatchedCount += 1;
      bump(buckets['actual-only'], loose + '|' + month, {
        kind: 'actual-only', dept: deptLabel, type: typeLabel, year: year, month: month, amount: amount, count: 1,
      });
    });

    let sourceBudget = 0;
    let matchedBudget = 0;
    let budgetOnlyCount = 0;
    budgets.forEach(function (row) {
      const amount = amountOf(row);
      const dept = deptOf(row) || '未分配';
      const type = typeOf(row) || '未分类';
      const year = yearOf(row);
      const month = monthOf(row);
      const loose = year + '|' + dept + '|' + type;
      sourceBudget += amount;
      const matched = month ? expenseExact.has(loose + '|' + month) : expenseLoose.has(loose);
      if (matched) {
        matchedBudget += amount;
        return;
      }
      budgetOnlyCount += 1;
      bump(buckets['budget-only'], loose + '|' + month, {
        kind: 'budget-only', dept: dept, type: type, year: year, month: month, amount: amount, count: 1,
      });
    });

    const order = ['actual-only', 'budget-only', 'month-mismatch', 'missing-dept', 'unclassified', 'duplicate'];
    const issues = [];
    order.forEach(function (kind) {
      takeIssues(buckets[kind]).forEach(function (row) { issues.push(row); });
    });

    return {
      expenseCount: expenseCount,
      budgetCount: budgets.length,
      classifiedCount: classifiedCount,
      missingDeptCount: missingDeptCount,
      unmatchedCount: unmatchedCount,
      duplicateCount: duplicateCount,
      monthMismatchCount: monthMismatchCount,
      budgetOnlyCount: budgetOnlyCount,
      sourceActual: sourceActual,
      matchedActual: matchedActual,
      sourceBudget: sourceBudget,
      matchedBudget: matchedBudget,
      issues: issues,
    };
  }

  return { audit: audit };
});
