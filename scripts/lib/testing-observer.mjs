// REQ-20261007-001：执行器事件采集——只解析官方 Node 测试事件流；控制台文本与伪造摘要不构成证据。
import { validateCaseManifest } from './testing-results.mjs';

const IGNORED_EVENTS = new Set(['test:enqueue', 'test:dequeue', 'test:start', 'test:plan', 'test:complete']);
const LOG_EVENTS = new Set(['test:stdout', 'test:stderr']);

function countOf(counts, key) {
  const value = counts[key];
  if (!Number.isInteger(value) || value < 0) throw new Error(`执行摘要计数非法：${key}=${String(value)}`);
  return value;
}

export function observeNodeTests(events, { projectRoot, manifest }) {
  validateCaseManifest(manifest);
  if (typeof projectRoot !== 'string' || !projectRoot.startsWith('/')) throw new Error('项目根必须是绝对路径');
  if (projectRoot.endsWith('/')) throw new Error('项目根不能以斜杠结尾');
  if (!Array.isArray(events)) throw new Error('执行器事件流必须是数组');
  const cases = new Map();
  for (const entry of manifest.cases) cases.set(entry.file + '\0' + entry.name, entry);
  const results = new Map();
  const logs = [];
  let summary = null;
  for (const event of events) {
    if (!event || typeof event !== 'object' || typeof event.type !== 'string') throw new Error('执行器事件损坏');
    if (event.type === 'test:summary') {
      const data = event.data;
      if (!data || typeof data !== 'object' || typeof data.success !== 'boolean' || !data.counts || typeof data.counts !== 'object') throw new Error('执行摘要事件损坏');
      summary = data; // 官方流先发按文件摘要再发总摘要，保留最后一份即全量口径。
      continue;
    }
    if (IGNORED_EVENTS.has(event.type)) continue;
    if (LOG_EVENTS.has(event.type)) {
      const data = event.data;
      if (!data || typeof data.message !== 'string') throw new Error('日志事件损坏');
      logs.push({ type: event.type, message: data.message });
      continue;
    }
    if (event.type !== 'test:pass' && event.type !== 'test:fail') throw new Error(`执行器事件类型未知：${event.type}`);
    const data = event.data;
    if (!data || typeof data !== 'object' || typeof data.name !== 'string' || !data.name || typeof data.file !== 'string') throw new Error('测试事件缺少用例身份');
    if (!data.file.startsWith(projectRoot + '/')) throw new Error(`测试事件越出项目范围：${data.file}`);
    if (!data.details || typeof data.details !== 'object') throw new Error(`测试事件缺少详情：${data.file} ${data.name}`);
    if (data.details.type === 'suite') continue; // suite 是结构容器不是用例，先于清单关联排除。
    const entry = cases.get(data.file.slice(projectRoot.length + 1) + '\0' + data.name);
    if (!entry) throw new Error(`测试事件未登记为用例：${data.file} ${data.name}`);
    if (data.details.type !== 'test') throw new Error(`用例未执行或跳过：${entry.id}`);
    if (results.has(entry.id)) throw new Error(`用例重复执行：${entry.id}`);
    const result = { id: entry.id, file: entry.file, name: entry.name, kind: entry.kind, executed: true, status: event.type === 'test:pass' ? 'pass' : 'fail' };
    if (event.type === 'test:fail') {
      const wrapper = data.details.error;
      if (!wrapper || typeof wrapper !== 'object') throw new Error(`失败事件缺少错误详情：${entry.id}`);
      const cause = wrapper.cause && typeof wrapper.cause === 'object' ? wrapper.cause : wrapper;
      result.error = { code: cause.code, operator: cause.operator, message: cause.message };
    }
    results.set(entry.id, result);
  }
  for (const entry of manifest.cases) {
    if (!results.has(entry.id)) throw new Error(`用例执行结果缺失，未执行：${entry.id}`);
  }
  if (!summary) throw new Error('执行摘要缺失，事件流不完整');
  const full = {
    exitCode: summary.success ? 0 : 1,
    total: countOf(summary.counts, 'tests'),
    passed: countOf(summary.counts, 'passed'),
    failed: countOf(summary.counts, 'failed'),
    skipped: countOf(summary.counts, 'skipped'),
    unrun: countOf(summary.counts, 'todo') + countOf(summary.counts, 'cancelled'),
  };
  let failedCases = 0;
  for (const result of results.values()) {
    if (result.status === 'fail') failedCases += 1;
  }
  // 事件层的 skip/todo 无标记，跳过与未执行只能由摘要计数暴露；三方计数不一致同样不可采信。
  if (full.skipped > 0) throw new Error('执行摘要含跳过用例，不能采信');
  if (full.unrun > 0) throw new Error('执行摘要含未执行用例，不能采信');
  if (full.total !== results.size) throw new Error('执行摘要与逐例事件不一致，不能采信');
  if (full.failed !== failedCases) throw new Error('执行摘要与逐例结果不一致，不能采信');
  if (full.passed + full.failed !== full.total) throw new Error('执行摘要计数不自洽，不能采信');
  return { results: manifest.cases.map(entry => results.get(entry.id)), full, logs };
}
