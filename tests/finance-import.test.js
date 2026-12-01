const assert = require('assert');
const F = require('../js/finance-import.js');

const kingdee = F.parseFinanceRows([
  { '日期': '2026-03-01', '凭证字': '记', '凭证号': '1', '摘要': '差旅', '科目编码': '660101', '科目全名': '销售费用_差旅费', '借方金额': 100, '贷方金额': 20, '核算维度': '部门:销售一部/项目:无' },
  { '日期': '2026-03-01', '凭证字': '记', '凭证号': '1', '摘要': '付款', '科目编码': '1002', '科目全名': '银行存款', '借方金额': 0, '贷方金额': 80, '核算维度': '' },
]);
assert.strictEqual(kingdee.ok, true);
assert.strictEqual(kingdee.source, '金蝶');
assert.strictEqual(kingdee.expense.length, 1);
assert.strictEqual(kingdee.expense[0].dept, '销售一部');
assert.strictEqual(kingdee.expense[0].type, '差旅费');
assert.strictEqual(kingdee.expense[0].amount, 80);
assert.strictEqual(kingdee.expense[0].month, 3);

const yonyou = F.parseFinanceRows([
  { '制单日期': '2026-04-02', '凭证号': '记-2', '摘要': '办公', '科目编码': '6602.02', '科目名称': '管理费用-办公费', '借方金额': '300.50', '贷方金额': '0', '部门名称': '财务部' },
]);
assert.strictEqual(yonyou.source, '用友');
assert.strictEqual(yonyou.expense[0].type, '办公费');
assert.strictEqual(yonyou.expense[0].dept, '财务部');
assert.strictEqual(yonyou.expense[0].amount, 300.5);

const cloud = F.parseFinanceRows([
  { '日期': '2026-05-01', '科目编码': '6601.01', '科目全名': '销售费用_广告费', '借方金额': 10, '贷方金额': 0, '核算维度.部门.名称': '市场部' },
]);
assert.strictEqual(cloud.source, '金蝶云星空');
assert.strictEqual(cloud.expense[0].dept, '市场部');

const budget = F.parseFinanceRows([
  { '预算组织': '市场部', '预算科目': '销售费用-广告费', '会计年度': 2026, '期间': '6', '预算数': '10,000', '实际数': 8000 },
]);
assert.strictEqual(budget.ok, true);
assert.strictEqual(budget.kind, '预算执行表');
assert.strictEqual(budget.budget[0].amount, 10000);
assert.strictEqual(budget.budget[0].type, '广告费');
assert.strictEqual(budget.expense[0].amount, 8000);
assert.strictEqual(budget.budget[0].month, 6);

const unknown = F.parseFinanceRows([{ '姓名': '张三', '金额': 1 }]);
assert.strictEqual(unknown.ok, false);
assert.ok(unknown.errors[0].reason.indexOf('没有识别') >= 0);

const badAmount = F.parseFinanceRows([
  { '凭证日期': '2026-01-01', '科目代码': '660101', '科目名称': '差旅费', '借方': '十二', '贷方': 0, '部门': '销售一部' },
]);
assert.strictEqual(badAmount.ok, false);
assert.strictEqual(badAmount.expense.length, 0);
assert.strictEqual(badAmount.errors[0].line, 2);

console.log('finance import ok');
