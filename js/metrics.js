(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Metrics = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function num(value) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (value == null || value === '') return 0;
    const n = Number(String(value).replace(/[￥¥,\s]/g, ''));
    return Number.isFinite(n) ? n : 0;
  }

  function budgetDiff(budget, actual) {
    return num(budget) - num(actual);
  }

  function execRate(actual, budget, emptyAsZero) {
    const b = num(budget);
    const a = num(actual);
    if (b > 0) return a / b * 100;
    if (emptyAsZero) return 0;
    return a > 0 ? Infinity : 0;
  }

  function diffRate(actual, budget) {
    const b = num(budget);
    if (b <= 0) return null;
    return (num(actual) - b) / b * 100;
  }

  function changeRate(current, base) {
    const b = num(base);
    if (b <= 0) return null;
    return (num(current) - b) / b * 100;
  }

  function sharePct(part, total) {
    const t = num(total);
    if (t <= 0) return 0;
    return num(part) / t * 100;
  }

  function feeRate(cost, revenue) {
    const r = num(revenue);
    if (r <= 0) return null;
    return num(cost) / r * 100;
  }

  function isOverspend(row) {
    const actual = num(row && row.actual);
    const budget = num(row && row.budget);
    if (budget > 0) return actual > budget;
    return actual > 0;
  }

  function withVariance(row, emptyAsZero) {
    const actual = num(row && row.actual);
    const budget = num(row && row.budget);
    return Object.assign({}, row, {
      actual: actual,
      budget: budget,
      diff: budgetDiff(budget, actual),
      diffRate: diffRate(actual, budget),
      rate: execRate(actual, budget, emptyAsZero),
    });
  }

  function anomalyName(row) {
    if (row && row.name) return String(row.name);
    const parts = [row && row.dept, row && (row.type || row.category), row && row.channel].filter(Boolean);
    return parts.join(' · ') || '未命名';
  }

  function rankAnomalies(rows) {
    return (rows || []).filter(isOverspend).map(function (row) {
      const actual = num(row.actual);
      const budget = num(row.budget);
      return Object.assign({}, row, {
        name: anomalyName(row),
        actual: actual,
        budget: budget,
        gap: actual - budget,
        diff: budgetDiff(budget, actual),
        rate: execRate(actual, budget),
      });
    }).sort(function (a, b) {
      if (b.gap !== a.gap) return b.gap - a.gap;
      return String(a.name).localeCompare(String(b.name), 'zh');
    });
  }

  function simulateBudget(actual, budget, nextBudget) {
    const before = withVariance({ actual: actual, budget: budget });
    const after = withVariance({ actual: actual, budget: nextBudget });
    const rateChange = Number.isFinite(before.rate) && Number.isFinite(after.rate)
      ? after.rate - before.rate
      : null;
    return {
      before: before,
      after: after,
      budgetChange: num(nextBudget) - num(budget),
      diffChange: after.diff - before.diff,
      rateChange: rateChange,
    };
  }

  function groupMonths(expenses, budgets) {
    const bag = new Map();
    function take(row, field) {
      const dept = row && (row.dept || row.department) ? String(row.dept || row.department) : '未分配';
      const type = row && (row.type || row.expenseType) ? String(row.type || row.expenseType) : '未分类';
      const year = row && row.year != null && row.year !== '' ? row.year : '';
      const month = row && row.month != null && row.month !== '' ? Number(row.month) : '';
      const key = year + '|' + month + '|' + dept + '|' + type;
      let group = bag.get(key);
      if (!group) {
        group = {
          dept: dept,
          type: type,
          category: row && row.category ? row.category : '',
          year: year,
          month: month,
          actual: 0,
          budget: 0,
        };
        bag.set(key, group);
      }
      group[field] += num(row && (field === 'actual' ? (row.amount != null ? row.amount : row.actual) : (row.amount != null ? row.amount : row.budgetAmount)));
    }
    (expenses || []).forEach(function (row) { take(row, 'actual'); });
    (budgets || []).forEach(function (row) { take(row, 'budget'); });
    return Array.from(bag.values());
  }

  function classifyAnomalies(rows) {
    const groups = new Map();
    (rows || []).forEach(function (row) {
      const dept = row.dept || '未分配';
      const type = row.type || '未分类';
      const year = row.year == null ? '' : String(row.year);
      const key = year + '|' + dept + '|' + type;
      let group = groups.get(key);
      if (!group) {
        group = { dept: dept, type: type, category: row.category || '', year: year, months: [] };
        groups.set(key, group);
      }
      group.months.push({
        month: row.month === '' || row.month == null ? null : Number(row.month),
        actual: num(row.actual),
        budget: num(row.budget),
      });
    });
    const cards = [];
    groups.forEach(function (group) {
      let actual = 0;
      let budget = 0;
      let latest = 0;
      const overMonths = [];
      group.months.forEach(function (month) {
        actual += month.actual;
        budget += month.budget;
        if (month.month && month.month > latest) latest = month.month;
        if (month.budget > 0 && month.actual > month.budget) overMonths.push(month.month);
      });
      const gap = actual - budget;
      const name = [group.dept, group.type].filter(Boolean).join(' · ');
      function card(kind, level, basis, action, extra) {
        cards.push(Object.assign({
          kind: kind,
          level: level,
          name: name,
          dept: group.dept,
          type: group.type,
          category: group.category,
          year: group.year,
          actual: actual,
          budget: budget,
          gap: extra && extra.gap != null ? extra.gap : gap,
          rate: execRate(extra && extra.actual != null ? extra.actual : actual, extra && extra.budget != null ? extra.budget : budget),
          basis: basis,
          action: action,
          month: extra && extra.month ? extra.month : null,
        }, extra || {}));
      }
      if (budget <= 0 && actual > 0) {
        card('无预算支出', '高', '预算为 0，但已经发生支出', '确认是否该入账，或补上对应预算');
      } else if (gap >= 100000) {
        card('大额超支', gap >= 500000 ? '高' : '中', '实际明显高于预算', '核对新增事项和费用归属');
      } else if (budget > 0 && gap >= 10000 && gap / budget >= 0.2) {
        card('高比例超支', '中', '执行率 ' + (actual / budget * 100).toFixed(1) + '%', '核对预算口径是否偏低');
      }
      if (overMonths.length >= 3) {
        card('连续超支', '中', '有 ' + overMonths.length + ' 个月实际高于预算', '按月份看是持续偏高，还是某几个月集中发生', { gap: gap });
      }
      const positive = group.months.filter(function (month) { return month.actual > 0 && month.month; });
      if (positive.length >= 3) {
        let worst = null;
        positive.forEach(function (month) {
          const others = positive.filter(function (item) { return item !== month; });
          const avg = others.reduce(function (sum, item) { return sum + item.actual; }, 0) / others.length;
          if (avg > 0 && month.actual > avg * 1.8 && month.actual > month.budget && month.actual - month.budget >= 10000) {
            if (!worst || month.actual - avg > worst.actual - worst.avg) worst = { month: month, avg: avg };
          }
        });
        if (worst) {
          card('突增', '中', worst.month.month + '月实际明显高于其他月份', '核对该月是否有一次性支出', {
            month: worst.month.month,
            actual: worst.month.actual,
            budget: worst.month.budget,
            gap: worst.month.actual - worst.month.budget,
          });
        }
      }
      if (latest >= 6 && budget > 0 && actual < budget && actual / budget < latest / 12 - 0.25) {
        card('执行滞后', '中', '已到 ' + latest + ' 月，执行进度明显低于时间进度', '确认是季节性未发生，还是预算没有执行', { gap: budget - actual });
      }
    });
    const rank = { '高': 0, '中': 1 };
    cards.sort(function (a, b) {
      if (rank[a.level] !== rank[b.level]) return rank[a.level] - rank[b.level];
      return b.gap - a.gap;
    });
    const picked = [];
    const seen = {};
    ['无预算支出', '大额超支', '高比例超支', '连续超支', '突增', '执行滞后'].forEach(function (kind) {
      const hit = cards.find(function (card) { return card.kind === kind; });
      if (!hit) return;
      const key = hit.kind + '|' + hit.dept + '|' + hit.type + '|' + (hit.month || '');
      seen[key] = true;
      picked.push(hit);
    });
    cards.forEach(function (card) {
      if (picked.length >= 12) return;
      const key = card.kind + '|' + card.dept + '|' + card.type + '|' + (card.month || '');
      if (seen[key]) return;
      seen[key] = true;
      picked.push(card);
    });
    return picked.slice(0, 12);
  }

  function kpiFromTotals(totalActual, totalBudget) {
    return {
      totalActual: num(totalActual),
      totalBudget: num(totalBudget),
      remaining: budgetDiff(totalBudget, totalActual),
      exec: execRate(totalActual, totalBudget, true),
    };
  }

  return {
    num: num,
    budgetDiff: budgetDiff,
    execRate: execRate,
    diffRate: diffRate,
    changeRate: changeRate,
    sharePct: sharePct,
    feeRate: feeRate,
    isOverspend: isOverspend,
    withVariance: withVariance,
    rankAnomalies: rankAnomalies,
    groupMonths: groupMonths,
    classifyAnomalies: classifyAnomalies,
    simulateBudget: simulateBudget,
    kpiFromTotals: kpiFromTotals,
  };
});
