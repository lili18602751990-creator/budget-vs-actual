const assert = require('assert');
const V = require('../js/validate.js');

assert.strictEqual(V.parseDate('2026-01-05').key, '2026-01-05');
assert.strictEqual(V.parseDate('2026/1/5').key, '2026-01-05');
assert.strictEqual(V.parseDate('2026-02-31'), null);
assert.strictEqual(V.parseDate('昨天'), null);
assert.strictEqual(V.parseDate(46031).key, '2026-01-09');
assert.strictEqual(V.parseAmount('￥1,200.50'), 1200.5);
assert.strictEqual(V.parseAmount('12元'), null);
assert.strictEqual(V.parseAmount(''), null);

const bad = V.validateImport([
  { '日期': '', '部门': '销售一部', '费用类别': '差旅费', '金额': 10, '类型': '实际' },
  { '日期': '2026-13-01', '部门': '销售一部', '费用类别': '差旅费', '金额': 'abc', '类型': '预测' },
  { '日期': '2026-01-01', '部门': '销售一部', '费用类别': '差旅费', '金额': 10, '类型': '实际' },
  { '日期': '2026-01-01', '部门': '销售一部', '费用类别': '差旅费', '金额': 10, '类型': '实际' },
]);
assert.strictEqual(bad.ok, false);
assert.strictEqual(bad.accepted.length, 0);
assert.ok(bad.errors.some(item => item.line === 2 && item.field === '日期' && item.reason === '必填'));
assert.ok(bad.errors.some(item => item.line === 3 && item.field === '日期'));
assert.ok(bad.errors.some(item => item.line === 3 && item.field === '金额'));
assert.ok(bad.errors.some(item => item.line === 3 && item.field === '类型'));
assert.ok(bad.errors.some(item => item.line === 5 && item.reason.indexOf('第 4 行') >= 0));

const onlyActual = V.validateImport([
  { '日期': '2026-01-01', '部门': '销售一部', '费用类别': '差旅费', '金额': 10, '类型': '实际' },
]);
assert.strictEqual(onlyActual.ok, false);
assert.ok(onlyActual.errors.some(item => item.reason.indexOf('同时') >= 0));

const good = V.validateImport([
  { '日期': '', '部门': '', '费用类别': '', '金额': '', '类型': '' },
  { date: '2026-03-01', dept: '市场部', type: '广告', amount: '2,000', kind: '预算' },
  { '日期': 46031, '部门': '市场部', '费用类别': '广告', '金额': 1500, '类型': '实际' },
]);
assert.strictEqual(good.ok, true);
assert.strictEqual(good.accepted.length, 2);
assert.strictEqual(good.accepted[0].kind, '预算');
assert.strictEqual(good.accepted[0].amount, 2000);
assert.strictEqual(good.accepted[1].date.key, '2026-01-09');

assert.strictEqual(V.validateImport([]).ok, false);
console.log('validate ok');
