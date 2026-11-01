// REQ-20261031-005 退役核验辅助模块：六模块真缺口退役台账读取、blackbox 用例与紧邻注释解析、
// 回填注解构造与缺口计算。纯函数、无业务断言——断言全部由守卫套件承担；
// 分支覆盖 100% 由守卫套件内 EV 组经 selfverify-hook 插桩自证（REQ-20261021-011）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const here = path.dirname(fileURLToPath(import.meta.url));
export const testsRoot = path.resolve(here, '..');
export const blackboxRoot = path.join(testsRoot, 'blackbox');
export const manifestPath = path.join(here, 'retired-gap-tests-req-20261031-005.json');

// 退役台账（唯一事实源）：{ version, requirement, note, files: [{ name, module, item, gist, scenarios }] }
export function loadManifest(manifestFile) {
  return JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
}

// 从 test( 调用行向上收集紧邻注释（跳过空行，遇到代码即止，最多回看 15 行）。
export function precedingComment(lines, index) {
  const collected = [];
  for (let j = index - 1; j >= 0 && j > index - 16; j -= 1) {
    const trimmed = lines[j].trim();
    if (trimmed === '' || trimmed.startsWith('*') || trimmed.startsWith('/*') || trimmed.startsWith('//')) {
      if (trimmed !== '') collected.unshift(trimmed);
    } else break;
  }
  return collected.join(' ');
}

// 递归收集目录内全部 .test.mjs 的 test() 用例：{ rel, id, comment }（rel 相对传入根，/ 分隔）。
export function blackboxCases(root) {
  const entries = fs.readdirSync(root, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));
  return entries.flatMap((entry) => {
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) return blackboxCases(full);
    if (!entry.name.endsWith('.test.mjs')) return [];
    const lines = fs.readFileSync(full, 'utf8').split('\n');
    return lines.flatMap((line, index) => {
      const match = line.match(/^test\('([^']+)'/);
      return match ? [{ rel: path.relative(root, full).split(path.sep).join('/'), id: match[1].split(' ')[0], comment: precedingComment(lines, index) }] : [];
    });
  });
}

// 单条回填注解（与「已覆盖」退役口径一致）：单号 REQ-…/BUG-…（来源 <文件名>）。
export function annotationFor(file) {
  return `单号 ${file.item}（来源 ${file.name}.test.mjs）`;
}

// 回填缺口：台账每个 (退役文件 × SC 目标) 若用例缺失或注释缺注解则逐条列出。
export function annotationGaps(cases, files) {
  return files.flatMap((file) => file.scenarios.flatMap((sc) => {
    const hit = cases.find((c) => c.id === sc);
    return hit && hit.comment.includes(annotationFor(file)) ? [] : [{ file: file.name, sc, reason: hit ? '注释缺少回填' : 'SC 用例不存在' }];
  }));
}

// 注释一致性缺口：blackbox 用例紧邻注释缺「场景：」或「单号」。
export function commentIssues(cases) {
  return cases
    .filter((c) => !c.comment.includes('场景：') || !c.comment.includes('单号'))
    .map((c) => `${c.rel} ${c.id}`);
}

// 存在性核验（两用）：退役核验传 8 个台账文件名（返回非空 = 未退役的文件）；
// 静态契约保留核验传 topbar-overflow / portrait-board（返回非满 = 保留文件缺失）。
export function presentFiles(testsRoot, names) {
  return names.filter((name) => fs.existsSync(path.join(testsRoot, `${name}.test.mjs`)));
}
