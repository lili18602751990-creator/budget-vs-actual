const assert = require('assert');
const A = require('../js/assistant.js');

const score = A.evaluateCases();
assert.strictEqual(score.total, 20);
assert.strictEqual(score.passed, 20, score.results.filter(item => !item.pass).map(item => item.name).join(','));

const rows = [
  { name: '销售一部 · 差旅费', dept: '销售一部', type: '差旅费', kind: '大额超支', basis: '实际明显高于预算', action: '核对新增事项', actual: 300000, budget: 100000, gap: 200000 },
  { name: '产品部 · 临时咨询费', dept: '产品部', type: '临时咨询费', kind: '无预算支出', basis: '预算为 0', action: '确认是否入账', actual: 86000, budget: 0, gap: 86000 },
  { name: '市场部 · 办公费', dept: '市场部', type: '办公费', kind: '执行滞后', basis: '进度落后', action: '确认季节性', actual: 8000, budget: 160000, gap: 152000 },
  { name: '销售一部 · 差旅费', dept: '销售一部', type: '差旅费', kind: '连续超支', basis: '连续三个月', action: '按月份看', actual: 300000, budget: 100000, gap: 200000 },
];
const overspend = A.draftFindings({ task: 'overspend', items: rows });
assert.ok(overspend.every(row => row.kind !== '执行滞后' && row.kind !== '连续超支'));
assert.ok(overspend.every(row => row.reason === '资料不足，待核实'));
assert.strictEqual(overspend.length, 2);

const trend = A.draftFindings({ task: 'trend', items: rows });
assert.deepStrictEqual(trend.map(row => row.kind).sort(), ['执行滞后', '连续超支']);

const dept = A.draftFindings({ task: 'dept', items: rows });
assert.strictEqual(dept.length, 3);
assert.strictEqual(dept[0].dept, '销售一部');
assert.ok(!dept.some(row => row.dept === '财务部'));

console.log('assistant eval ok');
