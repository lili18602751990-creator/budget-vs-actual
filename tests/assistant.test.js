const assert = require('assert');
const A = require('../js/assistant.js');

const facts = A.buildFacts({
  kpi: { totalBudget: 1000, totalActual: 1250.126, remaining: -250.126, exec: 125.04, overBudgetDepts: 1 },
  anomalies: [
    { name: '市场部 · 广告', actual: 800, budget: 500, gap: 300, rate: 160 },
    { name: '不应进入前八名之后的第9条', actual: 1, budget: 1, gap: 0, rate: 100 },
  ].concat(new Array(8).fill({ name: '填充', actual: 1, budget: 2, gap: -1, rate: 50 })),
});
assert.strictEqual(facts.totalActual, 1250.13);
assert.strictEqual(facts.anomalies.length, 8);
assert.strictEqual(facts.anomalies[0].name, '市场部 · 广告');
assert.strictEqual(facts.currency, 'CNY');

const reviewed = A.reviewAnalysis({
  summary: '实际 1250.13，执行率 125。',
  anomalies: [
    { name: '市场部 · 广告', evidence: '实际 800，预算 500。' },
    { name: '不存在的部门', evidence: '超支 99999。' },
  ],
  suggestions: ['先核对广告合同，不要使用 77777 这个未提供的数。'],
}, facts);
assert.strictEqual(reviewed.summary.status, '已证实');
assert.strictEqual(reviewed.anomalies[0].status, '已证实');
assert.strictEqual(reviewed.anomalies[0].gap, 300);
assert.strictEqual(reviewed.anomalies[1].status, '待核实');
assert.strictEqual(reviewed.suggestions[0].status, '待核实');

const invented = A.reviewAnalysis('说明：本期超支大约 888888。{"summary":"超支 888888","anomalies":[],"suggestions":[]}', facts);
assert.strictEqual(invented.summary.status, '待核实');

(async function () {
  let calls = 0;
  const missing = await A.requestAnalysis({}, facts, async function () { calls += 1; });
  assert.strictEqual(missing.ok, false);
  assert.strictEqual(calls, 0);
  assert.ok(missing.error.indexOf('还没有配置') >= 0);

  const failed = await A.requestAnalysis(
    { apiKey: 'test', baseUrl: 'https://example.invalid/v1', model: 'demo' },
    facts,
    async function () { throw new Error('网络中断'); }
  );
  assert.strictEqual(failed.ok, false);
  assert.ok(failed.error.indexOf('网络中断') >= 0);

  const ok = await A.requestAnalysis(
    { apiKey: 'test', baseUrl: 'https://example.invalid/v1' },
    facts,
    async function () {
      return { choices: [{ message: { content: '{"summary":"实际 1250.13","anomalies":[],"suggestions":["保持现有口径"]}' } }] };
    }
  );
  assert.strictEqual(ok.ok, true);
  assert.strictEqual(ok.review.summary.status, '已证实');
  assert.strictEqual(ok.facts.totalBudget, 1000);
  console.log('assistant ok');
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
