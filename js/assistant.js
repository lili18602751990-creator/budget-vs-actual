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
    reviewAnalysis: reviewAnalysis,
    requestAnalysis: requestAnalysis,
    systemPrompt: systemPrompt,
  };
});
