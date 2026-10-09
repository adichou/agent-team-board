import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  bootBoardActionEnvironment,
  createComponents,
  readRequirements,
  PROJECT_ROOT,
  runCases,
} from './utils.mjs';

const NOW = '2026-10-08T04:00:00.000Z';
const ID = 'REQ-20261008-001';
const RUN_ID = 'run-mockconfirm1';
const boardRootOf = () => `${PROJECT_ROOT}/agent-team-board`;
const sha1 = (content) => createHash('sha1').update(content).digest('hex');

// 世界内容常量：与 fixture 写入字节完全一致，供快照哈希/指纹确定性计算。
const GITIGNORE = 'agent-team-board/runtime/\n'; // 与标准 fixture 写入内容一致
const PKG = `${JSON.stringify({ name: 'mock-project', version: '0.0.0', scripts: { test: 'node mock-test.js' } }, null, 2)}\n`;
const FEATURE = 'feature code v1\n';
const DOC_PATHS = [
  `agent-team-board/data/requirements/${ID}/README.md`,
  `agent-team-board/data/requirements/${ID}/design.md`,
  `agent-team-board/data/requirements/${ID}/test-cases.md`,
];

// 开发侧挂起确认世界：in-progress 条目（文档未入库）+ 自动提交不完整的运行证据 +
// waiting 确认记录（指纹基线只锚 src/feature.js——verify 会刷新全部候选）。
// package.body/.gitignore 以「声明时已脏未跟踪」锚进 run.treeSnapshot：内容不再变化即
// 不进入候选（与真实 git 的未跟踪语义一致）。
function seedConfirmWorld(filesystem) {
  const itemDir = `${boardRootOf()}/data/requirements/${ID}`;
  filesystem.mkdirSync(itemDir, { recursive: true });
  filesystem.writeFileSync(`${itemDir}/README.md`, `# ${ID} 待确认补交需求\n`);
  filesystem.writeFileSync(`${itemDir}/design.md`, `# [设计 —] ${ID} 待确认补交需求\n`);
  filesystem.writeFileSync(`${itemDir}/test-cases.md`, `# [测试用例 —] ${ID} 待确认补交需求\n`);
  filesystem.writeFileSync(`${boardRootOf()}/runtime/status/${ID}.json`, JSON.stringify({
    id: ID, type: 'requirement', title: '待确认补交需求', status: 'in-progress',
    parent: null, owner: 'codex', createdAt: NOW, updatedAt: NOW,
    agentCompletedAt: null, lastReport: null,
    history: [
      { at: NOW, from: null, to: 'submitted', by: 'board' },
      { at: NOW, from: 'submitted', to: 'accepted', by: 'board', note: '' },
      { at: NOW, from: 'accepted', to: 'planned', by: 'board', note: '人工置为已计划' },
      { at: NOW, from: 'planned', to: 'in-progress', by: 'codex', note: '认领（codex）' },
    ],
  }, null, 2));
  filesystem.writeFileSync(`${PROJECT_ROOT}/package.json`, PKG);
  filesystem.mkdirSync(`${PROJECT_ROOT}/src`, { recursive: true });
  filesystem.writeFileSync(`${PROJECT_ROOT}/src/feature.js`, FEATURE);
  filesystem.mkdirSync(`${boardRootOf()}/runtime/dispatch/runs/${RUN_ID}`, { recursive: true });
  filesystem.writeFileSync(`${boardRootOf()}/runtime/dispatch/runs/${RUN_ID}/run.json`, JSON.stringify({
    runId: RUN_ID, itemId: ID, owner: 'codex', mode: 'zcode', status: 'reported',
    treeSnapshot: {
      entries: { '.gitignore': '??', 'package.json': '??' },
      untracked: { '.gitignore': sha1(GITIGNORE), 'package.json': sha1(PKG) },
      trackedHashes: {},
      at: NOW,
    },
  }, null, 2));
  filesystem.mkdirSync(`${boardRootOf()}/runtime/confirms`, { recursive: true });
  filesystem.writeFileSync(`${boardRootOf()}/runtime/confirms/confirms.json`, JSON.stringify({
    version: 1,
    items: {
      [ID]: {
        state: 'waiting', round: 1, kind: 'develop', blockType: 'commit', itemId: ID,
        title: '待确认补交需求', runId: RUN_ID, batchId: null, owner: 'codex',
        declaredAt: NOW, declaredBy: 'auto-commit',
        reason: '自动提交不完整：存在归属不明或暂扣待人工路径', legacy: false,
        projectRoot: PROJECT_ROOT,
        fingerprint: { version: 1, files: { 'src/feature.js': sha1(FEATURE) } },
        committedGroups: [], pendingManual: [], heldGroups: null,
        supplement: null, verify: null, keepNote: null, resolvedAt: null,
        events: [{ at: NOW, kind: 'declared', by: 'auto-commit', note: '自动提交不完整' }],
      },
    },
    archived: {},
  }, null, 2));
}

// 异步任务收尾等待：假 npm test 在宿主 setImmediate 完成，逐轮让渡后轮询任务账本。
async function waitTaskDone(environment, components) {
  for (let i = 0; i < 25; i++) {
    await new Promise((resolve) => setImmediate(resolve));
    const task = await environment.exports.confirms.fetchConfirmTask(components, ID);
    if (task.body.task && task.body.task.status !== 'running') return task.body.task;
  }
  throw new Error('核验/确认任务未在预期轮询内完成');
}

/**
 * 场景：重新核验（API 口径：POST /api/confirms/:id/verify 异步任务落账，重算候选并刷新指纹）。
 * 输入：挂起确认世界 → POST verify（runTests: false，尚有候选不触发测试）→ 轮询任务至 done →
 *   重复 verify 验证幂等刷新。
 * 预期：
 *   - verify 返回 200 accepted 且任务 running；任务完成后 status done、result.ok false
 *   - 核验结果：4 个候选路径未入库（本单可归属 4）、remaining 含 src/feature.js 与三份文档
 *   - 重复 verify 幂等刷新（仍是 waiting + 同样候选），无新增留痕提交
 * 单号：REQ-20261007-001
 */
async function verifyTaskRefreshesFingerprint() {
  const environment = await bootBoardActionEnvironment({ seed: seedConfirmWorld });
  const { confirmContinue, fetchConfirmTask, fetchConfirms, triggerConfirmVerify } = environment.exports.confirms;
  const components = createComponents();
  try {
    const list = await environment.exports.confirms.fetchConfirms(components);
    assert.equal(list.status, 200, '确认清单读取应成功');
    assert.equal(list.body.count, 1, '应有一条挂起确认');
    assert.equal(list.body.items[0].state, 'waiting', '确认记录应为 waiting');

    const started = await environment.exports.confirms.triggerConfirmVerify(components, ID, { runTests: false });
    assert.equal(started.status, 200, `verify 应返回 200，实际响应：${JSON.stringify(started.body)}`);
    assert.equal(started.body.accepted, true, 'verify 应被受理');
    assert.equal(started.body.task.status, 'running', '任务应处于运行中');

    const task = await waitTaskDone(environment, components);
    assert.equal(task.status, 'done', '核验任务应完成');
    assert.equal(task.result.ok, false, '尚有候选未入库，核验应为未通过');
    assert.equal(task.result.remaining.length, 4, '候选应为 4 条（三份文档 + 业务改动）');
    assert.ok(task.result.remaining.includes('src/feature.js'), 'remaining 应含业务改动文件');

    const repeat = await environment.exports.confirms.triggerConfirmVerify(components, ID, { runTests: false });
    assert.equal(repeat.status, 200, '重复核验应受理（幂等刷新）');
    const repeatTask = await waitTaskDone(environment, components);
    assert.equal(repeatTask.result.remaining.length, 4, '重复核验候选应一致');
    assert.equal(environment.git.log().length, 0, '核验不产生留痕提交');
    console.log('✓ 重新核验：异步任务落账，候选与指纹刷新正确，重复核验幂等');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：确认并继续守卫（API 口径：不携带内容指纹的 continue 无效，挂起保持）。
 * 输入：挂起确认世界 → POST continue（空 body）→ 轮询任务 → 清单终态核对。
 * 预期：
 *   - 任务完成但 result.ok false，原因说明「未携带内容指纹（无效确认）」
 *   - 确认记录保持 waiting（不得被无效确认闭环），条目保持 in-progress
 * 单号：REQ-20261007-001
 */
async function continueWithoutFingerprintRejected() {
  const environment = await bootBoardActionEnvironment({ seed: seedConfirmWorld });
  const { confirmContinue, fetchConfirmTask, fetchConfirms, triggerConfirmVerify } = environment.exports.confirms;
  const components = createComponents();
  try {
    await environment.exports.confirms.confirmContinue(components, ID, {});
    const task = await waitTaskDone(environment, components);
    assert.equal(task.status, 'done', '守卫任务应完成（拒绝也是完成态）');
    assert.equal(task.result.ok, false, '未携带指纹的确认应失败');
    assert.match(String(task.result.reasons[0]), /未携带内容指纹/, '原因应说明指纹无效');

    const list = await environment.exports.confirms.fetchConfirms(components, '1' === '1');
    assert.equal(list.body.items[0].state, 'waiting', '无效确认后挂起应保持 waiting');
    assert.equal(readRequirements(environment).find((x) => x.id === ID).status, 'in-progress', '条目状态不应被改写');
    assert.equal(environment.git.log().length, 0, '被拒确认不应产生补交提交');
    console.log('✓ 确认守卫：未携带指纹被拒，挂起与条目状态保持');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：确认并继续全闭环（API 口径：携带指纹 → 授权补交（doc/fix 两组提交）→ 真 npm test → resolved；
 *   运行中重复触发 409 互斥；resolved 后 verify 幂等）。
 * 输入：挂起确认世界 → POST continue（携带指纹）→ 立即重复 POST（应 409）→ 轮询任务 →
 *   沙盒提交历史、清单终态、resolved 幂等逐项核对。
 * 预期：
 *   - 第二次触发返回 409 conflict（任务运行中互斥）
 *   - 任务完成 result.ok true：doc/fix 两组补交提交落沙盒（主题含单号），npm test 退出 0
 *   - 确认记录 resolved；verify 幂等返回 idempotent
 * 单号：REQ-20261007-001
 */
async function continueCommitsAndResolves() {
  const environment = await bootBoardActionEnvironment({ seed: seedConfirmWorld });
  const { confirmContinue, fetchConfirmTask, fetchConfirms, triggerConfirmVerify } = environment.exports.confirms;
  const components = createComponents();
  try {
    const started = await environment.exports.confirms.confirmContinue(components, ID, {
      fingerprint: { version: 1, files: { 'src/feature.js': sha1(FEATURE) } },
    });
    assert.equal(started.status, 200, `continue 应返回 200，实际响应：${JSON.stringify(started.body)}`);
    assert.equal(started.body.accepted, true, 'continue 应被受理');

    const conflict = await environment.exports.confirms.confirmContinue(components, ID, {
      fingerprint: { version: 1, files: { 'src/feature.js': sha1(FEATURE) } },
    });
    assert.equal(conflict.status, 409, '任务运行中重复触发应返回 409');
    assert.match(String(conflict.body.error), /确认任务运行中/, '错误信息应说明任务运行中');

    const task = await waitTaskDone(environment, components);
    assert.equal(task.status, 'done', '确认任务应完成');
    assert.equal(task.result.ok, true, '指纹一致 + 测试通过应确认成功');
    assert.equal(task.result.supplementCommits.length, 2, '应产生 doc/fix 两组补交提交');

    const commits = environment.git.log();
    assert.equal(commits.length, 2, '沙盒应恰有两条补交提交');
    assert.equal(commits[0].subject, `doc: 待确认补交需求 ${ID}`, '第一组应为文档补交提交');
    assert.deepEqual(commits[0].paths.slice().sort(), DOC_PATHS.slice().sort(), '文档组应恰含三份条目文档');
    assert.equal(commits[1].subject, `fix: 人工确认补交 ${ID}`, '第二组应为业务补交提交');
    assert.deepEqual(commits[1].paths, ['src/feature.js'], '业务组应恰含 feature.js');

    const list = await environment.exports.confirms.fetchConfirms(components, '1' === '1');
    assert.equal(list.body.items[0].state, 'resolved', '确认记录应闭环 resolved');

    const idempotent = await environment.exports.confirms.triggerConfirmVerify(components, ID, {});
    const idempotentTask = await waitTaskDone(environment, components);
    assert.equal(idempotentTask.result.ok, true, 'resolved 后重复核验应幂等成功');
    assert.equal(idempotentTask.result.idempotent, true, 'resolved 后核验应带幂等标记');
    console.log('✓ 确认并继续：409 互斥、doc/fix 补交、真 npm test、resolved 闭环全部正确');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：确认测试失败分支（API 口径：setCommandExitCode 注入 npm test 退出码 1，补交后复验失败）。
 * 输入：挂起确认世界 + 命令退出码开关置 1 → POST continue（携带指纹）→ 轮询任务。
 * 预期：
 *   - 补交已完成（git log 两条）但测试未通过：任务 result.ok false，原因含退出码
 *   - 确认记录保持 waiting（不闭环）；verify.ok 落盘为 false
 * 单号：REQ-20261007-001
 */
async function continueFailsWhenNpmTestFails() {
  const environment = await bootBoardActionEnvironment({ seed: seedConfirmWorld });
  const { confirmContinue, fetchConfirmTask, fetchConfirms, triggerConfirmVerify } = environment.exports.confirms;
  const components = createComponents();
  environment.setCommandExitCode('npm test --silent', 1);
  try {
    const started = await environment.exports.confirms.confirmContinue(components, ID, {
      fingerprint: { version: 1, files: { 'src/feature.js': sha1(FEATURE) } },
    });
    assert.equal(started.status, 200, 'continue 应被受理');

    const task = await waitTaskDone(environment, components);
    assert.equal(task.status, 'done', '失败分支任务同样应完成落账');
    assert.equal(task.result.ok, false, '测试未通过时确认应失败');
    assert.match(String(task.result.reasons[0]), /测试未通过（npm test 退出码 1）/, '原因应含命令与退出码');

    const commits = environment.git.log();
    assert.equal(commits.length, 2, '补交在测试复验前已完成（提交与测试解耦口径）');

    const list = await environment.exports.confirms.fetchConfirms(components, '1' === '1');
    assert.equal(list.body.items[0].state, 'waiting', '测试失败应保持挂起等待重试');
    console.log('✓ 确认测试失败分支：补交完成但保持挂起，原因含退出码');
  } finally {
    await environment.dispose();
  }
}

await runCases([
  verifyTaskRefreshesFingerprint,
  continueWithoutFingerprintRejected,
  continueCommitsAndResolves,
  continueFailsWhenNpmTestFails,
]);
