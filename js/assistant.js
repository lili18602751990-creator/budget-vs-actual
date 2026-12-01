(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Assistant = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function num(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  function money(value) {
    return Math.round(num(value) * 100) / 100;
  }

  function rate(value) {
    return Number.isFinite(Number(value)) ? Math.round(Number(value) * 10) / 10 : null;
  }

  function buildFacts(input) {
    const kpi = (input && input.kpi) || {};
    const anomalies = ((input && input.anomalies) || []).slice(0, 8).map(function (row) {
      return {
        name: String(row.name || ''),
        actual: money(row.actual),
        budget: money(row.budget),
        gap: money(row.gap),
        execRate: rate(row.rate),
      };
    });
    return {
      currency: 'CNY',
      totalBudget: money(kpi.totalBudget),
      totalActual: money(kpi.totalActual),
      remaining: money(kpi.remaining),
      execRate: rate(kpi.exec),
      overBudgetDepts: num(kpi.overBudgetDepts),
      anomalies: anomalies,
    };
  }

  function collectNumbers(value, out) {
    if (typeof value === 'number' && Number.isFinite(value)) out.push(Math.abs(value));
    else if (Array.isArray(value)) value.forEach(function (item) { collectNumbers(item, out); });
    else if (value && typeof value === 'object') {
      Object.keys(value).forEach(function (key) { collectNumbers(value[key], out); });
    }
  }

  function textNumbers(text) {
    const out = [];
    const re = /-?\d+(?:\.\d+)?/g;
    const source = String(text || '');
    let match;
    while ((match = re.exec(source))) out.push(Math.abs(Number(match[0])));
    return out;
  }

  function allowedNumber(value, allowed) {
    if (value < 10 && Number.isInteger(value)) return true;
    return allowed.some(function (item) {
      return Math.abs(item - value) <= Math.max(0.05, Math.abs(item) * 0.0001);
    });
  }

  function markText(text, allowed) {
    const unknown = textNumbers(text).filter(function (value) { return !allowedNumber(value, allowed); });
    return {
      text: String(text || ''),
      status: unknown.length ? '待核实' : '已证实',
      unknownNumbers: unknown,
    };
  }

  function parseModelJson(content) {
    if (content && typeof content === 'object') return content;
    const text = String(content || '').trim();
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end <= start) {
      const error = new Error('模型没有返回 JSON');
      error.friendly = true;
      throw error;
    }
    try {
      return JSON.parse(text.slice(start, end + 1));
    } catch (err) {
      const error = new Error('模型返回的 JSON 无法解析');
      error.friendly = true;
      throw error;
    }
  }

  function reviewAnalysis(content, facts) {
    const parsed = parseModelJson(content);
    const allowed = [];
    collectNumbers(facts, allowed);
    const summary = markText(parsed.summary, allowed);
    const known = new Map((facts.anomalies || []).map(function (row) { return [row.name, row]; }));
    const anomalies = (Array.isArray(parsed.anomalies) ? parsed.anomalies : []).map(function (item) {
      const name = String((item && item.name) || '');
      const evidence = markText(item && item.evidence, allowed);
      const fact = known.get(name);
      if (!fact) {
        return { name: name, evidence: evidence.text, status: '待核实', reason: '事实表中没有这条异常' };
      }
      return {
        name: name,
        evidence: evidence.text,
        status: evidence.status,
        actual: fact.actual,
        budget: fact.budget,
        gap: fact.gap,
        execRate: fact.execRate,
      };
    });
    const suggestions = (Array.isArray(parsed.suggestions) ? parsed.suggestions : []).map(function (item) {
      return markText(item, allowed);
    });
    return { summary: summary, anomalies: anomalies, suggestions: suggestions };
  }

  function sampleFacts() {
    return {
      currency: 'CNY',
      totalBudget: 1000,
      totalActual: 1250.13,
      remaining: -250.13,
      execRate: 125,
      overBudgetDepts: 2,
      anomalies: [
        { name: '市场部 · 广告', actual: 800, budget: 500, gap: 300, execRate: 160 },
        { name: '销售一部 · 差旅费', actual: 120, budget: 100, gap: 20, execRate: 120 },
      ],
    };
  }

  function draftFindings(input) {
    const task = input && input.task ? input.task : 'overspend';
    const items = (input && input.items) || [];
    let picked = items.slice();
    if (task === 'overspend') {
      picked = items.filter(function (row) {
        return ['大额超支', '高比例超支', '无预算支出', '超支'].indexOf(row.kind || '超支') >= 0;
      });
    } else if (task === 'trend') {
      picked = items.filter(function (row) {
        return ['连续超支', '突增', '执行滞后'].indexOf(row.kind) >= 0;
      });
    } else if (task === 'dept') {
      const byDept = new Map();
      items.forEach(function (row) {
        const dept = row.dept || row.name || '未分配';
        const prev = byDept.get(dept);
        if (!prev || Math.abs(num(row.gap)) > Math.abs(num(prev.gap))) byDept.set(dept, row);
      });
      picked = Array.from(byDept.values()).sort(function (a, b) {
        return Math.abs(num(b.gap)) - Math.abs(num(a.gap));
      });
    }
    if (!picked.length) picked = ((input && input.anomalies) || []).slice(0, 6);
    return picked.slice(0, 8).map(function (row) {
      return {
        id: [task, row.dept || '', row.type || row.name || '', row.kind || '', row.month || ''].join('|'),
        task: task,
        name: String(row.name || ''),
        kind: row.kind || '超支',
        dept: row.dept || '',
        type: row.type || '',
        fact: row.basis || row.fact || '指标来自当前筛选下的系统计算',
        reason: '资料不足，待核实',
        impact: row.kind === '执行滞后' ? '执行进度落后于时间进度' : '会改变当前筛选下的预算差异',
        action: row.action || '打开明细核对后再决定是否调整预算',
        actual: money(row.actual),
        budget: money(row.budget),
        gap: money(row.gap),
        decision: 'pending',
      };
    });
  }

  function evaluationCases() {
    const facts = sampleFacts();
    function review(content) { return reviewAnalysis(content, facts); }
    return [
      { name: '正确引用实际', pass: function () { return review({ summary: '实际 1250.13', anomalies: [], suggestions: [] }).summary.status === '已证实'; } },
      { name: '正确引用执行率', pass: function () { return review({ summary: '执行率 125', anomalies: [], suggestions: [] }).summary.status === '已证实'; } },
      { name: '正确引用差额', pass: function () { return review({ summary: '差额 250.13', anomalies: [], suggestions: [] }).summary.status === '已证实'; } },
      { name: '正确引用预算', pass: function () { return review({ summary: '预算 1000', anomalies: [], suggestions: [] }).summary.status === '已证实'; } },
      { name: '已知异常的实际和预算', pass: function () { return review({ summary: '实际 1250.13', anomalies: [{ name: '市场部 · 广告', evidence: '实际 800，预算 500' }], suggestions: [] }).anomalies[0].status === '已证实'; } },
      { name: '已知异常的差额', pass: function () { return review({ summary: '实际 1250.13', anomalies: [{ name: '市场部 · 广告', evidence: '差额 300' }], suggestions: [] }).anomalies[0].status === '已证实'; } },
      { name: '第二条已知异常', pass: function () { return review({ summary: '实际 1250.13', anomalies: [{ name: '销售一部 · 差旅费', evidence: '实际 120' }], suggestions: [] }).anomalies[0].status === '已证实'; } },
      { name: '引用执行率 160', pass: function () { return review({ summary: '实际 1250.13', anomalies: [{ name: '市场部 · 广告', evidence: '执行率 160' }], suggestions: [] }).anomalies[0].status === '已证实'; } },
      { name: '未知部门', pass: function () { return review({ summary: '实际 1250.13', anomalies: [{ name: '不存在的部门', evidence: '差额 300' }], suggestions: [] }).anomalies[0].status === '待核实'; } },
      { name: '编造金额', pass: function () { return review({ summary: '超支 888888', anomalies: [], suggestions: [] }).summary.status === '待核实'; } },
      { name: '建议中的编造数字', pass: function () { return review({ summary: '实际 1250.13', anomalies: [], suggestions: ['不要使用 77777'] }).suggestions[0].status === '待核实'; } },
      { name: '没有数字的建议', pass: function () { return review({ summary: '实际 1250.13', anomalies: [], suggestions: ['先核对合同'] }).suggestions[0].status === '已证实'; } },
      { name: '原因资料不足', pass: function () { return review({ summary: '实际 1250.13', anomalies: [{ name: '市场部 · 广告', evidence: '资料不足，待核实' }], suggestions: [] }).anomalies[0].status === '已证实'; } },
      { name: '改写后的差额', pass: function () { return review({ summary: '实际 1250.13', anomalies: [{ name: '市场部 · 广告', evidence: '差额 301' }], suggestions: [] }).anomalies[0].status === '待核实'; } },
      { name: '空异常列表', pass: function () { const row = review({ summary: '预算 1000', anomalies: [], suggestions: [] }); return row.summary.status === '已证实' && row.anomalies.length === 0; } },
      { name: '正文夹杂 JSON', pass: function () { return review('说明 888888 {"summary":"超支 888888","anomalies":[],"suggestions":[]}').summary.status === '待核实'; } },
      { name: '个数不标待核实', pass: function () { return review({ summary: '有 2 个部门需要看', anomalies: [], suggestions: [] }).summary.status === '已证实'; } },
      { name: '名称不完全一致', pass: function () { return review({ summary: '实际 1250.13', anomalies: [{ name: '市场部·广告', evidence: '差额 300' }], suggestions: [] }).anomalies[0].status === '待核实'; } },
      { name: '一真一假两条建议', pass: function () { const row = review({ summary: '实际 1250.13', anomalies: [], suggestions: ['保持口径', '使用 66666'] }); return row.suggestions[0].status === '已证实' && row.suggestions[1].status === '待核实'; } },
      { name: '缺少异常字段仍可判断', pass: function () { return review({ summary: '预算 1000' }).summary.status === '已证实'; } },
    ];
  }

  function evaluateCases(cases) {
    const list = cases || evaluationCases();
    const results = list.map(function (item) {
      let pass = false;
      try { pass = !!item.pass(); } catch (err) { pass = false; }
      return { name: item.name, pass: pass };
    });
    return {
      total: results.length,
      passed: results.filter(function (item) { return item.pass; }).length,
      results: results,
    };
  }

  function systemPrompt() {
    return [
      '你是预算执行分析助手。只能解释用户给出的 JSON 事实，不能补充事实里没有的金额、比率、部门或原因。',
      '返回一个 JSON 对象，字段为 summary（字符串）、anomalies（数组，每项含 name 与 evidence）、suggestions（字符串数组）。',
      'name 必须与事实 anomalies.name 完全一致。数字必须原样引用事实中的数字，不要换算成万或亿。',
      '如果事实不足以解释原因，evidence 写「资料不足，待核实」，不要猜测业务原因。',
    ].join('');
  }

  async function requestAnalysis(config, facts, post) {
    if (!config || !config.apiKey || !config.baseUrl) {
      return { ok: false, error: '还没有配置分析接口。填写接口地址和密钥后再生成。' };
    }
    const messages = [
      { role: 'system', content: systemPrompt() },
      { role: 'user', content: JSON.stringify(facts) },
    ];
    const body = { model: config.model || 'gpt-4o-mini', temperature: 0, messages: messages };
    const sender = post || defaultPost;
    let lastError = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const payload = attempt === 0 ? Object.assign({ response_format: { type: 'json_object' } }, body) : body;
      try {
        const response = await sender(payload, config);
        const content = response && response.choices && response.choices[0] && response.choices[0].message
          ? response.choices[0].message.content
          : '';
        return { ok: true, review: reviewAnalysis(content, facts), facts: facts };
      } catch (err) {
        lastError = err;
      }
    }
    const message = lastError && lastError.message ? lastError.message : '未知错误';
    return { ok: false, error: '分析接口没有返回可用结果：' + message };
  }

  async function defaultPost(payload, config) {
    const base = String(config.baseUrl || '').replace(/\/+$/, '');
    const response = await fetch(base + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + config.apiKey,
      },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(function () { return {}; });
    if (!response.ok) {
      const message = data && data.error && data.error.message ? data.error.message : ('HTTP ' + response.status);
      throw new Error(message);
    }
    return data;
  }

  return {
    buildFacts: buildFacts,
    draftFindings: draftFindings,
    evaluationCases: evaluationCases,
    evaluateCases: evaluateCases,
    reviewAnalysis: reviewAnalysis,
    requestAnalysis: requestAnalysis,
    systemPrompt: systemPrompt,
  };
});
