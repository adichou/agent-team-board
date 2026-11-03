// 皮下 TDD 冻结命令授权黑盒用例：真实 state-guard.mjs 守卫进程 bash 模式（hooks.json 的
// Bash matcher 实际调用形态）+ 真实临时项目目录 + 命令授权账本播种（工具/命令绑定按生产
// 账本记录形态构造）。覆盖面：LOCK-05～09 内容绑定命令与所有基线一致授权、LOCK-05-ENTRY
// 实际入口与工作目录绑定、LOCK-05-RUNTIME 工具漂移/缺失与项目外写保护、LOCK-05-SCOPE
// 未绑定入口与只读白名单、空账本与缺账本合同。
// 用例注释格式：用例上方一行「场景」；断言按「预期 1/2/…」逐条注释。
// 单号：REQ-20261007-001；来源 scripts/tests/testing-command-req-20261007-001.test.mjs、
// testing-command-entry / testing-command-runtime / testing-command-scope 同单号测试。
// 说明：非字符串命令等 lib 抛错形态经守卫统一转「测试冻结账本无法核验：」退出 2，断言等价。
import 'litenvi-node/network-guard.cjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { makeProject, seedLedger, seedCommandLedger, deny, allow, cleanup } from './guard-util.mjs';

const ITEM = 'REQ-20261007-001';
const verifySource = 'export const verify=1;';
const runtimeContent = 'runtime-v1';

// 项目夹具：scripts/verify.mjs + tests/locked.test.mjs + <root>/mock/node 工具（绝对路径以 /node 结尾）
function makeCommandProject() {
  const root = makeProject('atb-bb-cmd-');
  fs.mkdirSync(path.join(root, 'scripts'), { recursive: true });
  fs.writeFileSync(path.join(root, 'scripts/verify.mjs'), verifySource);
  fs.writeFileSync(path.join(root, 'tests/locked.test.mjs'), 'export const test=1;');
  fs.mkdirSync(path.join(root, 'mock'), { recursive: true });
  fs.writeFileSync(path.join(root, 'mock/node'), runtimeContent);
  return root;
}

// 读取当前账本记录并变形后回写（负例形状构造）
function mutateLedger(root, name, mutate) {
  const file = path.join(root, 'agent-team-board/runtime/testing/frozen', `${name}.json`);
  const record = JSON.parse(fs.readFileSync(file, 'utf8'));
  mutate(record);
  fs.writeFileSync(file, JSON.stringify(record));
}

/** 场景：LOCK-05 冻结期间系统登记命令可执行；任意 Shell 拼接、重定向与弱化参数拒绝；
 * 所有生效基线均须授权，单一基线满足不能放行；基线形态损坏与内容漂移保守拒绝。 */
test('LOCK-05～09 内容绑定命令、全基线授权与弱化拒绝', () => {
  const root = makeCommandProject();
  try {
    const tool = path.join(root, 'mock/node');
    const command = `${tool} scripts/verify.mjs ${ITEM}`;
    const files = ['scripts/verify.mjs', 'tests/locked.test.mjs'];
    seedCommandLedger(root, { files, tool, toolContent: runtimeContent, commands: [{ command, files }] });
    // 预期 1：完整登记命令（绑定冻结脚本内容）放行
    allow('bash', root, { cmd: command }, '登记命令放行');
    // 预期 2：拼接、重定向、换行、管道、变量、反引号、弱化参数与非字符串命令全部拒绝
    for (const unsafe of [`${command}; echo x`, `${command} > tests/locked.test.mjs`, `${command}\nnode -e "1"`, `${command} | cat`, 'node $HOME/x.mjs', 'node `pwd`/x.mjs', `${command} --skip`]) {
      deny('bash', root, { cmd: unsafe }, /判定|无法核验/, `弱化命令拒绝：${unsafe}`);
    }
    deny('bash', root, { cmd: 5 }, /判定|无法核验/, '非字符串命令拒绝');
    // 预期 3：旧基线（无授权清单）不产生执行能力——命令原样拒绝
    mutateLedger(root, 'baseline', (record) => { delete record.authorizedCommands; });
    deny('bash', root, { cmd: command }, /判定/, '旧基线无授权拒绝');
    // 预期 4：账本命令清单形态损坏（非数组）保守拒绝
    mutateLedger(root, 'baseline', (record) => { record.authorizedCommands = {}; });
    deny('bash', root, { cmd: command }, /无法核验/, '命令清单损坏拒绝');
  } finally { cleanup(root); }
  // 输入：两份基线，其中一份缺授权清单——不能只满足一份就放行
  const mixed = makeCommandProject();
  try {
    const tool = path.join(mixed, 'mock/node');
    const command = `${tool} scripts/verify.mjs ${ITEM}`;
    const files = ['scripts/verify.mjs', 'tests/locked.test.mjs'];
    seedCommandLedger(mixed, { name: 'good', files, tool, toolContent: runtimeContent, commands: [{ command, files }] });
    seedCommandLedger(mixed, { name: 'legacy', files, tool, toolContent: runtimeContent, commands: [{ command, files }] });
    mutateLedger(mixed, 'legacy', (record) => { delete record.authorizedCommands; });
    deny('bash', mixed, { cmd: command }, /判定/, '单一基线满足不放行');
    // 预期 5：登记的脚本内容漂移后命令拒绝（内容绑定核验实际文件字节）
    fs.writeFileSync(path.join(mixed, 'scripts/verify.mjs'), 'export const verify=2;');
    deny('bash', mixed, { cmd: command }, /无法核验|变化/, '内容漂移拒绝');
  } finally { cleanup(mixed); }
});

/** 场景：LOCK-05-ENTRY 命令账本绑定实际执行入口——非 Node 解释器、未冻结脚本、错误入口与
 * 工作目录错绑拒绝；带空格的已冻结入口安全引用可执行。 */
test('LOCK-05-ENTRY 命令实际入口及工作目录绑定', () => {
  const root = makeCommandProject();
  try {
    const tool = path.join(root, 'mock/node');
    const space = `${tool} "scripts/space name.mjs"`;
    fs.writeFileSync(path.join(root, 'scripts/space name.mjs'), verifySource);
    const spaceEntry = { command: space, files: ['scripts/verify.mjs', 'scripts/space name.mjs'] };
    const soloEntry = { command: `${tool} 'scripts/space name.mjs'`, files: ['scripts/verify.mjs', 'scripts/space name.mjs'] };
    const absoluteEntry = { command: `${tool} ${path.join(root, 'scripts/verify.mjs')}`, files: ['scripts/verify.mjs'] };
    seedCommandLedger(root, {
      files: ['scripts/verify.mjs', 'scripts/space name.mjs'], tool, toolContent: runtimeContent,
      commands: [spaceEntry, soloEntry, absoluteEntry],
    });
    // 预期 1：非 Node 入口、未冻结脚本、错误入口与注入变体拒绝（不可借用无关冻结文件授权任意命令）
    for (const unsafe of ['touch tests/locked.test.mjs', 'node scripts/unrelated.mjs', 'node -e "1"', 'node scripts/verify.mjs\\ extra', 'node "scripts/verify.mjs', 'python scripts/verify.mjs', '/bin/bash scripts/verify.mjs']) {
      deny('bash', root, { cmd: unsafe }, /判定|无法核验/, `入口绑定拒绝：${unsafe}`);
    }
    // 预期 2：工作目录变化后相对脚本失配，不能执行其他目录脚本
    fs.mkdirSync(path.join(root, 'nested'));
    deny('bash', path.join(root, 'nested'), { cmd: `${tool} scripts/verify.mjs ${ITEM}` }, /判定/, '工作目录错绑拒绝');
    // 预期 3：安全引用的带空格冻结入口与绝对路径冻结入口可执行
    allow('bash', root, { cmd: space }, '带空格引用放行');
    allow('bash', root, { cmd: `${tool} 'scripts/space name.mjs'` }, '单引号引用放行');
    allow('bash', root, { cmd: `${tool} ${path.join(root, 'scripts/verify.mjs')}` }, '绝对脚本路径放行');
  } finally { cleanup(root); }
});

/** 场景：LOCK-05-RUNTIME 工具内容漂移与缺失拒绝执行；裸 node 与未绑定解释器不产生能力；
 * 相对工具路径拒绝；项目外运行时与父目录直接写拒绝。 */
test('LOCK-05-RUNTIME 工具内容、解释器路径与项目外写保护', () => {
  const root = makeCommandProject();
  try {
    const tool = path.join(root, 'mock/node');
    const command = `${tool} ${path.join(root, 'scripts/verify.mjs')}`;
    const files = ['scripts/verify.mjs'];
    seedCommandLedger(root, { files, tool, toolContent: runtimeContent, commands: [{ command, files }] });
    // 预期 1：工具内容漂移后拒绝（冻结工具内容已经变化）
    fs.writeFileSync(tool, 'runtime-v2');
    deny('bash', root, { cmd: command }, /无法核验|变化/, '工具漂移拒绝');
    fs.writeFileSync(tool, runtimeContent);
    // 预期 2：恢复后放行；toolFiles 缺失形态不产生执行能力
    allow('bash', root, { cmd: command }, '工具恢复放行');
    mutateLedger(root, 'baseline', (record) => { delete record.toolFiles; });
    deny('bash', root, { cmd: command }, /判定/, '缺工具绑定拒绝');
    // 预期 3：相对工具路径保守拒绝（已绑定工具仍在，附加相对键命中绝对路径校验）
    seedCommandLedger(root, { files, tool, toolContent: runtimeContent, commands: [{ command, files }] });
    mutateLedger(root, 'baseline', (record) => { record.toolFiles['relative/tool'] = record.toolFiles[tool]; });
    deny('bash', root, { cmd: command }, /无法核验/, '相对工具路径拒绝');
    // 预期 4：裸 node 与未绑定解释器不产生执行能力
    seedCommandLedger(root, { files, tool, toolContent: runtimeContent, commands: [{ command, files }] });
    deny('bash', root, { cmd: `node ${path.join(root, 'scripts/verify.mjs')}` }, /判定/, '裸 node 拒绝');
    deny('bash', root, { cmd: `/untrusted/node ${path.join(root, 'scripts/verify.mjs')}` }, /判定/, '未绑定解释器拒绝');
    // 预期 5：项目外运行时与父目录的 file 写入同样拒绝（工具面纳入冻结）
    deny('file', root, { file_path: tool }, /冻结|工具/, '运行时直写拒绝');
    deny('file', root, { file_path: path.join(root, 'mock') }, /冻结|工具/, '工具父目录拒绝');
  } finally { cleanup(root); }
  // 输入：工具文件整体缺失
  const missing = makeCommandProject();
  try {
    const tool = path.join(missing, 'mock/node');
    const command = `${tool} ${path.join(missing, 'scripts/verify.mjs')}`;
    seedCommandLedger(missing, { files: ['scripts/verify.mjs'], tool, toolContent: runtimeContent, commands: [{ command, files: ['scripts/verify.mjs'] }] });
    fs.unlinkSync(tool);
    deny('bash', missing, { cmd: command }, /无法核验|缺失/, '工具缺失拒绝');
  } finally { cleanup(missing); }
});

/** 场景：LOCK-05-SCOPE 脚本存在但未纳入冻结仍不可执行；只读检查命令白名单保持可用；
 * 空账本不产生授权也不接管。 */
test('LOCK-05-SCOPE 未绑定入口、只读白名单与空账本合同', () => {
  const root = makeCommandProject();
  try {
    const tool = path.join(root, 'mock/node');
    fs.writeFileSync(path.join(root, 'scripts/unbound.mjs'), 'export const other=1;');
    const unbound = `${tool} scripts/unbound.mjs`;
    seedCommandLedger(root, { files: ['scripts/verify.mjs'], tool, toolContent: runtimeContent, commands: [{ command: unbound, files: ['scripts/verify.mjs'] }] });
    // 预期 1：存在但未绑定的入口拒绝
    deny('bash', root, { cmd: unbound }, /判定/, '未绑定入口拒绝');
    // 预期 2：只读命令的写入或外部执行参数拒绝，明确只读保持可用
    for (const unsafe of ['git diff --output=scripts/verify.mjs', 'git log --output scripts/verify.mjs', 'git show --ext-diff', 'git diff --textconv', 'rg --pre=python pattern scripts/verify.mjs']) {
      deny('bash', root, { cmd: unsafe }, /判定/, `只读命令副作用拒绝：${unsafe}`);
    }
    for (const safe of ['git status --short', 'git diff --no-ext-diff --no-textconv', 'cat scripts/verify.mjs', 'rg -n value scripts/verify.mjs']) {
      allow('bash', root, { cmd: safe }, `明确只读放行：${safe}`);
    }
    // 预期 3：账本清空后同一命令不再接管（空账本合同）
    fs.rmSync(path.join(root, 'agent-team-board/runtime/testing/frozen/baseline.json'));
    allow('bash', root, { cmd: unbound }, '空账本放行');
  } finally { cleanup(root); }
});
