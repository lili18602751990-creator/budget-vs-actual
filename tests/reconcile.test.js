const assert = require('assert');
const R = require('../js/reconcile.js');

const known = ['差旅费', '办公费', '内容制作'];
const result = R.audit([
  { year: 2026, month: 3, dept: '销售一部', type: '差旅费', amount: 100, channel: '天猫', shop: '旗舰' },
  { year: 2026, month: 3, dept: '', type: '差旅费', amount: 50 },
  { year: 2026, month: 3, dept: '市场部', type: '未知科目', amount: 80 },
  { year: 2026, month: 12, dept: '产品部', type: '内容制作', amount: 30 },
  { year: 2026, month: 5, dept: '财务部', type: '办公费', amount: 20, channel: '京东', shop: '店' },
  { year: 2026, month: 5, dept: '财务部', type: '办公费', amount: 20, channel: '京东', shop: '店' },
  { year: 2026, month: 4, dept: '销售一部', type: '办公费', amount: 15 },
], [
  { year: 2026, month: 3, department: '销售一部', expenseType: '差旅费', budgetAmount: 90 },
  { year: 2026, department: '市场部', expenseType: '差旅费', budgetAmount: 40 },
  { year: 2026, month: 6, department: '财务部', expenseType: '办公费', budgetAmount: 70 },
  { year: 2026, month: 1, department: '履约一部', expenseType: '办公费', budgetAmount: 10 },
], known);

assert.strictEqual(result.expenseCount, 7);
assert.strictEqual(result.classifiedCount, 6);
assert.strictEqual(result.missingDeptCount, 1);
assert.strictEqual(result.duplicateCount, 1);
assert.strictEqual(result.unmatchedCount, 4);
assert.strictEqual(result.monthMismatchCount, 2);
assert.strictEqual(result.budgetOnlyCount, 3);
assert.strictEqual(result.matchedActual, 100);
assert.strictEqual(result.sourceActual, 315);
assert.ok(result.issues.some(row => row.kind === 'actual-only' && row.dept === '产品部' && row.type === '内容制作'));
assert.ok(result.issues.some(row => row.kind === 'budget-only' && row.dept === '履约一部'));
assert.ok(result.issues.some(row => row.kind === 'month-mismatch' && row.dept === '财务部'));
assert.ok(result.issues.some(row => row.kind === 'unclassified' && row.type === '未知科目'));

const annual = R.audit([
  { year: 2026, month: 8, dept: '销售一部', type: '差旅费', amount: 12 },
], [
  { year: 2026, department: '销售一部', expenseType: '差旅费', budgetAmount: 100 },
], known);
assert.strictEqual(annual.unmatchedCount, 0);
assert.strictEqual(annual.matchedActual, 12);
assert.strictEqual(annual.budgetOnlyCount, 0);

console.log('reconcile ok');
