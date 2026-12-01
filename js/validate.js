(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ImportValidate = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const HEADER = {
    '日期': 'date', 'date': 'date',
    '部门': 'dept', 'dept': 'dept', 'department': 'dept',
    '费用类别': 'type', '科目': 'type', 'type': 'type', 'category': 'type',
    '金额': 'amount', 'amount': 'amount',
    '类型': 'kind', 'kind': 'kind',
  };

  function text(value) {
    return value == null ? '' : String(value).trim();
  }

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function pack(year, month, day) {
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const dt = new Date(Date.UTC(year, month - 1, day));
    if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) return null;
    return { year: year, month: month, day: day, key: year + '-' + pad(month) + '-' + pad(day) };
  }

  function parseDate(value) {
    if (value instanceof Date && !isNaN(value.getTime())) {
      return pack(value.getFullYear(), value.getMonth() + 1, value.getDate());
    }
    if (typeof value === 'number' && value >= 20000 && value <= 80000) {
      const utc = new Date(Date.UTC(1899, 11, 30) + Math.round(value) * 86400000);
      return pack(utc.getUTCFullYear(), utc.getUTCMonth() + 1, utc.getUTCDate());
    }
    const raw = text(value);
    if (!raw) return null;
    let m = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
    if (m) return pack(Number(m[1]), Number(m[2]), Number(m[3]));
    m = raw.match(/^(\d{4})[-/.](\d{1,2})$/);
    if (m) return pack(Number(m[1]), Number(m[2]), 1);
    return null;
  }

  function parseAmount(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    const raw = text(value);
    if (!raw) return null;
    const s = raw.replace(/[￥¥,\s]/g, '');
    if (!/^[+-]?\d+(\.\d+)?$/.test(s)) return null;
    return Number(s);
  }

  function canonicalRow(row) {
    const out = { date: '', dept: '', type: '', amount: '', kind: '' };
    Object.keys(row || {}).forEach(function (key) {
      const field = HEADER[text(key).replace(/^\uFEFF/, '')];
      if (field && out[field] === '') out[field] = row[key];
    });
    return out;
  }

  function blank(row) {
    return !text(row.date) && !text(row.dept) && !text(row.type) && !text(row.amount) && !text(row.kind);
  }

  function validateImport(rows) {
    const errors = [];
    const accepted = [];
    const seen = new Map();
    (rows || []).forEach(function (source, index) {
      const line = index + 2;
      const row = canonicalRow(source);
      if (blank(row)) return;
      const problems = [];
      if (!text(row.date)) problems.push({ line: line, field: '日期', reason: '必填' });
      if (!text(row.dept)) problems.push({ line: line, field: '部门', reason: '必填' });
      if (!text(row.type)) problems.push({ line: line, field: '费用类别', reason: '必填' });
      if (row.amount == null || text(row.amount) === '') problems.push({ line: line, field: '金额', reason: '必填' });
      const date = text(row.date) ? parseDate(row.date) : null;
      if (text(row.date) && !date) problems.push({ line: line, field: '日期', reason: '无法识别，请使用 YYYY-MM-DD' });
      const amount = (row.amount == null || text(row.amount) === '') ? null : parseAmount(row.amount);
      if (row.amount != null && text(row.amount) !== '' && amount == null) {
        problems.push({ line: line, field: '金额', reason: '不是有效金额' });
      }
      const kind = text(row.kind);
      if (kind !== '预算' && kind !== '实际') problems.push({ line: line, field: '类型', reason: '只能填写「预算」或「实际」' });
      const key = [date ? date.key : text(row.date), text(row.dept), text(row.type), kind, amount].join('|');
      if (!problems.length && seen.has(key)) {
        problems.push({ line: line, field: '整行', reason: '与第 ' + seen.get(key) + ' 行重复' });
      }
      if (problems.length) {
        problems.forEach(function (item) { errors.push(item); });
        return;
      }
      seen.set(key, line);
      accepted.push({
        line: line,
        date: date,
        dept: text(row.dept),
        type: text(row.type),
        amount: amount,
        kind: kind,
      });
    });
    if (!accepted.length && !errors.length) {
      errors.push({ line: 1, field: '文件', reason: '没有可导入的数据行' });
    }
    const hasActual = accepted.some(function (row) { return row.kind === '实际'; });
    const hasBudget = accepted.some(function (row) { return row.kind === '预算'; });
    if (accepted.length && !errors.length && (!hasActual || !hasBudget)) {
      errors.push({ line: 1, field: '类型', reason: '同一文件里需要同时有「预算」和「实际」' });
    }
    return { ok: errors.length === 0, errors: errors, accepted: errors.length ? [] : accepted };
  }

  return { parseDate: parseDate, parseAmount: parseAmount, validateImport: validateImport };
});
