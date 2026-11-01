// REQ-20261031-004 退役核验辅助模块：部分覆盖退役台账读取、blackbox 用例与紧邻注释解析、
// 回填注解构造与缺口计算、模块分组计数、特例落位核验。纯函数、无业务断言——断言全部由
// 守卫套件承担；分支覆盖 100% 由守卫套件内 EV 组经 selfverify-hook 插桩自证（REQ-20261021-011）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const here = path.dirname(fileURLToPath(import.meta.url));
export const testsRoot = path.resolve(here, '..');
export const blackboxRoot = path.join(testsRoot, 'blackbox');
export const manifestPath = path.join(here, 'retired-partial-tests.json');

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
// scenarios 为空（如已是黑盒形态直接归组的 build-snapshot）不产生缺口。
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

// 退役核验：台账内仍存在于 scripts/tests/ 的文件名（空数组 = 全部退役）。
export function retiredStillPresent(testsRoot, names) {
  return names.filter((name) => fs.existsSync(path.join(testsRoot, `${name}.test.mjs`)));
}

// 模块分组计数：README「范围清单」分节数（build 49 / requirements 34 / tasks 16 / confirms 7 / dispatch 1 / setting 13 / project 2 / commands 1）。
export function countByModule(files) {
  return files.reduce((acc, file) => {
    acc[file.module] = (acc[file.module] || 0) + 1;
    return acc;
  }, {});
}

// 特例落位核验：blackbox 下相对路径文件是否存在（如 build-snapshot 原样迁入 blackbox/build/）。
export function blackboxFilePresent(blackboxRoot, relFile) {
  return fs.existsSync(path.join(blackboxRoot, relFile));
}
