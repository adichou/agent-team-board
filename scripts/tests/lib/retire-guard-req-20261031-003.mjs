// REQ-20261031-003 退役核验辅助模块：隐藏模块顶层测试退役台账读取、防回潮存在性检查、
// 模块分组计数、官网 lib 建议项筛出与隐藏态承接场景探测。纯函数、无业务断言——断言全部
// 由守卫套件承担；分支覆盖 100% 由守卫套件内 EV 组经 selfverify-hook 插桩自证（REQ-20261021-011）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const here = path.dirname(fileURLToPath(import.meta.url));
export const testsRoot = path.resolve(here, '..');
export const blackboxRoot = path.join(testsRoot, 'blackbox');
export const manifestPath = path.join(here, 'retired-hidden-top-tests-req-20261031-003.json');

// 退役台账（唯一事实源）：{ version, requirement, note, files: [{ name, module, kind, item, gist }] }
export function loadManifest(manifestFile) {
  return JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
}

// 退役文件若仍存在于 tests 根目录则逐一列出（防回潮）。
export function retiredStillPresent(testsRoot, names) {
  return names.filter((name) => fs.existsSync(path.join(testsRoot, `${name}.test.mjs`)));
}

// 按模块分组计数：{ module: count }。
export function countByModule(files) {
  return files.reduce((acc, file) => {
    acc[file.module] = (acc[file.module] ?? 0) + 1;
    return acc;
  }, {});
}

// 官网 lib 建议随组退役项名称（kind === 'site-lib'）。
export function siteLibNames(files) {
  return files.filter((file) => file.kind === 'site-lib').map((file) => file.name);
}

// 隐藏态承接核验：指定 blackbox 文件内是否存在 `test('SC-… '` 场景用例行。
export function scenarioPresent(blackboxRoot, relFile, scenarioId) {
  return fs.readFileSync(path.join(blackboxRoot, relFile), 'utf8').includes(`test('${scenarioId} `);
}
