// REQ-20261007-001：共享用例与执行结果合同；只核验执行器观察，不生成执行证据。
function requiredText(value, field) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${field} 必须是非空文本`);
}

function relativeFile(value) {
  requiredText(value, '文件路径');
  if (value.startsWith('/') || /[\\\0:]|(^|\/)\.\.?($|\/)/.test(value)) throw new Error(`文件路径越出项目范围：${value}`);
}

function uniqueId(seen, value, label) {
  requiredText(value, `${label}编号`);
  if (seen.has(value)) throw new Error(`${label}编号重复：${value}`);
  seen.add(value);
}

export function validateCaseManifest(manifest) {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) throw new Error('用例清单必须是对象');
  if (manifest.version !== 1) throw new Error('用例清单版本不支持');
  if (!Array.isArray(manifest.methods)) throw new Error('方法计划必须是数组');
  if (!manifest.methods.length) requiredText(manifest.noActionChanges, '无 Action 方法变更的说明');
  if (!Array.isArray(manifest.cases) || !manifest.cases.length) throw new Error('用例清单不能为空');
  const methods = new Set(), cases = new Set(), names = new Set();
  for (const method of manifest.methods) {
    uniqueId(methods, method.id, '方法');
    relativeFile(method.file);
    requiredText(method.factory, 'factory');
    requiredText(method.method, 'method');
    if (!['added', 'changed', 'reused', 'removed', 'moved'].includes(method.change)) throw new Error(`方法变更类型非法：${method.id}`);
  }
  for (const entry of manifest.cases) {
    uniqueId(cases, entry.id, '用例');
    uniqueId(names, entry.file + '\0' + entry.name, '文件内用例名称');
    relativeFile(entry.file);
    for (const field of ['name', 'scenario', 'input', 'expected']) requiredText(entry[field], field);
    if (methods.size ? !methods.has(entry.methodId) : entry.methodId != null) throw new Error(`用例关联的方法未登记：${entry.id}`);
    if (!['new', 'regression'].includes(entry.kind)) throw new Error(`用例类型非法：${entry.id}`);
  }
  return manifest;
}

function correlate(manifest, results) {
  validateCaseManifest(manifest);
  if (!Array.isArray(results)) throw new Error('执行结果必须是数组');
  const observed = new Map();
  for (const result of results) {
    if (observed.has(result.id)) throw new Error(`执行结果重复：${result.id}`);
    const entry = manifest.cases.find(item => item.id === result.id);
    if (!entry) throw new Error(`执行结果含未登记用例：${result.id}`);
    if (result.file !== entry.file || result.name !== entry.name) throw new Error(`执行结果与用例绑定不一致：${result.id}`);
    if (result.executed !== true || !['pass', 'fail'].includes(result.status)) throw new Error(`用例未执行或跳过：${result.id}`);
    observed.set(result.id, result);
  }
  for (const entry of manifest.cases) {
    if (!observed.has(entry.id)) throw new Error(`用例执行结果缺失，未执行：${entry.id}`);
  }
  return observed;
}

export function verifyAnalysisResults(manifest, results) {
  const observed = correlate(manifest, results);
  let added = 0;
  for (const entry of manifest.cases) {
    const result = observed.get(entry.id);
    if (entry.kind === 'regression') {
      if (result.status !== 'pass') throw new Error(`已有回归失败不能作为红灯：${entry.id}`);
      continue;
    }
    added += 1;
    if (result.status === 'pass') throw new Error(`新增未实现用例提前通过：${entry.id}`);
    if (result.error?.code !== 'ERR_ASSERTION') throw new Error(`用例环境或执行错误不能作为有效红灯：${entry.id}`);
    if (result.error.operator === 'fail') throw new Error(`人为强制失败不能作为有效红灯：${entry.id}`);
  }
  return { phase: added ? 'valid-red' : 'regression', added, regression: manifest.cases.length - added, total: manifest.cases.length };
}

export function verifyDevelopmentResults(manifest, results, full) {
  const observed = correlate(manifest, results);
  for (const result of observed.values()) {
    if (result.status !== 'pass') throw new Error(`开发用例未通过：${result.id}`);
  }
  if (!full || full.exitCode !== 0 || !Number.isInteger(full.total) || full.total < manifest.cases.length ||
      full.passed !== full.total || full.failed !== 0 || full.skipped !== 0 || full.unrun !== 0) {
    throw new Error('项目全量结果缺失、未执行、跳过或失败，不能完成');
  }
  return { phase: 'verified', total: full.total, passed: full.passed, added: manifest.cases.filter(entry => entry.kind === 'new').length };
}
