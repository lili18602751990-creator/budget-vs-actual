(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.FinanceImport = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const FIELDS = {
    date: ['凭证日期', '制单日期', '业务日期', '日期'],
    year: ['会计年度', '年度'],
    period: ['会计期间', '期间', '月份'],
    code: ['科目编码', '科目代码', '科目代号'],
    name: ['科目全名', '科目名称', '预算科目', '会计科目'],
    debit: ['借方金额', '本位币借方', '借方'],
    credit: ['贷方金额', '本位币贷方', '贷方'],
    dept: ['核算维度.部门.名称', '部门名称', '预算组织', '预算部门', '核算维度', '核算项目', '辅助核算', '部门'],
    budget: ['预算数', '预算金额', '本期预算'],
    actual: ['实际数', '实际金额', '本期实际', '实际发生额'],
  };

  function norm(value) {
    return String(value == null ? '' : value).replace(/^\uFEFF/, '').replace(/\s/g, '');
  }

  function keysOf(row) {
    const map = {};
    Object.keys(row || {}).forEach(function (key) { map[norm(key)] = key; });
    return map;
  }

  function cell(row, keys, aliases) {
    for (let i = 0; i < aliases.length; i++) {
      const exact = keys[norm(aliases[i])];
      if (exact != null && String(row[exact] == null ? '' : row[exact]).trim() !== '') return row[exact];
    }
    const names = Object.keys(keys);
    for (let i = 0; i < aliases.length; i++) {
      const alias = norm(aliases[i]);
      for (let j = 0; j < names.length; j++) {
        if (names[j].indexOf(alias) >= 0 && String(row[keys[names[j]]] == null ? '' : row[keys[names[j]]]).trim() !== '') {
          return row[keys[names[j]]];
        }
      }
    }
    return '';
  }

  function amount(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    const raw = String(value == null ? '' : value).trim();
    if (!raw) return null;
    const s = raw.replace(/[￥¥,\s]/g, '');
    if (!/^[+-]?\d+(\.\d+)?$/.test(s)) return null;
    return Number(s);
  }

  function pack(year, month) {
    if (year < 1990 || year > 2100 || month < 1 || month > 12) return null;
    return { year: year, month: month };
  }

  function periodOf(dateValue, yearValue, periodValue) {
    const raw = String(dateValue == null ? '' : dateValue).trim();
    let match = raw.match(/^(\d{4})[-/.年](\d{1,2})/);
    if (match) return pack(Number(match[1]), Number(match[2]));
    if (typeof dateValue === 'number' && dateValue >= 20000 && dateValue <= 80000) {
      const utc = new Date(Date.UTC(1899, 11, 30) + Math.round(dateValue) * 86400000);
      return pack(utc.getUTCFullYear(), utc.getUTCMonth() + 1);
    }
    match = String(periodValue || '').trim().match(/^(\d{4})[.\-/年](\d{1,2})/);
    if (match) return pack(Number(match[1]), Number(match[2]));
    const year = Number(String(yearValue || '').slice(0, 4));
    const month = Number(String(periodValue || '').replace(/月/g, ''));
    if (year && month) return pack(year, month);
    return null;
  }

  function departmentOf(value) {
    const text = String(value == null ? '' : value).trim();
    if (!text) return '未分配';
    const marked = text.match(/部门\s*[:：]\s*([^/;；,，]+)/);
    if (marked) return marked[1].trim();
    return text.split(/[/／]/)[0].trim() || '未分配';
  }

  function leaf(name) {
    const parts = String(name || '').split(/[_／/\\|－—\-]/).map(function (part) { return part.trim(); }).filter(Boolean);
    return parts.length ? parts[parts.length - 1] : '';
  }

  function expenseAccount(code, name) {
    const compact = String(code || '').replace(/\./g, '');
    if (/^(6601|6602|6603|6401|6402|6403|5501|5502|5503|5401|5402)/.test(compact)) return true;
    return !compact && /费用|成本/.test(String(name || '')) && !/费用类|成本类/.test(String(name || ''));
  }

  function sourceName(headers) {
    const text = headers.join('|');
    if (text.indexOf('核算维度.部门') >= 0) return '金蝶云星空';
    if (text.indexOf('制单日期') >= 0) return '用友';
    if (text.indexOf('凭证字') >= 0 || text.indexOf('凭证日期') >= 0 || text.indexOf('核算维度') >= 0) return '金蝶';
    if (text.indexOf('预算数') >= 0 || text.indexOf('预算金额') >= 0) return '预算执行表';
    return '财务软件';
  }

  function blank(row) {
    return Object.keys(row || {}).every(function (key) { return String(row[key] == null ? '' : row[key]).trim() === ''; });
  }

  function parseVoucher(rows) {
    const errors = [];
    const expense = [];
    const headers = Object.keys(rows[0] || {}).map(norm);
    rows.forEach(function (source, index) {
      if (blank(source)) return;
      const line = index + 2;
      const keys = keysOf(source);
      const code = cell(source, keys, FIELDS.code);
      const name = cell(source, keys, FIELDS.name);
      if (!expenseAccount(code, name)) return;
      const debitRaw = cell(source, keys, FIELDS.debit);
      const creditRaw = cell(source, keys, FIELDS.credit);
      const debit = debitRaw === '' ? 0 : amount(debitRaw);
      const credit = creditRaw === '' ? 0 : amount(creditRaw);
      if (debit == null || credit == null) {
        errors.push({ line: line, field: '借方/贷方', reason: '金额不是有效数字' });
        return;
      }
      const when = periodOf(cell(source, keys, FIELDS.date), cell(source, keys, FIELDS.year), cell(source, keys, FIELDS.period));
      if (!when) errors.push({ line: line, field: '日期', reason: '缺少凭证日期，或年度和期间' });
      const type = leaf(name);
      if (!type) errors.push({ line: line, field: '科目', reason: '费用科目名称为空' });
      if (!when || !type || debit == null || credit == null) return;
      const net = debit - credit;
      if (!net) return;
      expense.push({
        year: when.year,
        month: when.month,
        dept: departmentOf(cell(source, keys, FIELDS.dept)),
        type: type,
        amount: net,
      });
    });
    if (!expense.length && !errors.length) {
      errors.push({ line: 1, field: '科目', reason: '没有识别到费用类科目。费用编码需以 6601、6602、6603、6401 或旧准则 5501、5401 开头' });
    }
    return { ok: errors.length === 0, errors: errors, expense: errors.length ? [] : expense, budget: [], source: sourceName(headers), kind: '凭证' };
  }

  function parseBudgetSheet(rows) {
    const errors = [];
    const expense = [];
    const budget = [];
    const headers = Object.keys(rows[0] || {}).map(norm);
    rows.forEach(function (source, index) {
      if (blank(source)) return;
      const line = index + 2;
      const keys = keysOf(source);
      const name = cell(source, keys, FIELDS.name);
      const type = leaf(name);
      const dept = departmentOf(cell(source, keys, FIELDS.dept));
      const when = periodOf(cell(source, keys, FIELDS.date), cell(source, keys, FIELDS.year), cell(source, keys, FIELDS.period));
      const budgetRaw = cell(source, keys, FIELDS.budget);
      const actualRaw = cell(source, keys, FIELDS.actual);
      const budgetAmount = budgetRaw === '' ? null : amount(budgetRaw);
      const actualAmount = actualRaw === '' ? null : amount(actualRaw);
      if (!type) errors.push({ line: line, field: '科目', reason: '预算科目为空' });
      if (!when) errors.push({ line: line, field: '期间', reason: '缺少年月，例如 2026-06 或年度加期间' });
      if (budgetRaw !== '' && budgetAmount == null) errors.push({ line: line, field: '预算数', reason: '不是有效金额' });
      if (actualRaw !== '' && actualAmount == null) errors.push({ line: line, field: '实际数', reason: '不是有效金额' });
      if (!type || !when || (budgetRaw !== '' && budgetAmount == null) || (actualRaw !== '' && actualAmount == null)) return;
      if (budgetAmount == null && actualAmount == null) {
        errors.push({ line: line, field: '金额', reason: '预算数和实际数都为空' });
        return;
      }
      if (budgetAmount != null) budget.push({ year: when.year, month: when.month, dept: dept, type: type, amount: budgetAmount });
      if (actualAmount != null && actualAmount !== 0) expense.push({ year: when.year, month: when.month, dept: dept, type: type, amount: actualAmount });
    });
    if (!budget.length && !expense.length && !errors.length) {
      errors.push({ line: 1, field: '文件', reason: '没有可导入的预算或实际行' });
    }
    return { ok: errors.length === 0, errors: errors, expense: errors.length ? [] : expense, budget: errors.length ? [] : budget, source: sourceName(headers), kind: '预算执行表' };
  }

  function parseFinanceRows(rows) {
    const list = rows || [];
    if (!list.length) return { ok: false, errors: [{ line: 1, field: '文件', reason: '没有数据行' }], expense: [], budget: [], source: '', kind: '' };
    const headers = Object.keys(list[0]).map(norm);
    const hasDebit = headers.some(function (header) { return header.indexOf('借方') >= 0; });
    const hasBudget = headers.some(function (header) { return header.indexOf('预算数') >= 0 || header.indexOf('预算金额') >= 0 || header.indexOf('本期预算') >= 0; });
    if (hasBudget && !hasDebit) return parseBudgetSheet(list);
    if (hasDebit) return parseVoucher(list);
    return {
      ok: false,
      errors: [{ line: 1, field: '表头', reason: '没有识别为金蝶或用友导出。凭证需要借方、贷方和科目；预算执行表需要预算数' }],
      expense: [],
      budget: [],
      source: '',
      kind: '',
    };
  }

  return { parseFinanceRows: parseFinanceRows, expenseAccount: expenseAccount, departmentOf: departmentOf };
});
