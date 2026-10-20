// REQ-20260917-002 流程外 git commit 门禁（原 state-guard-20260917-002.test.mjs 的
// litenvi-node 迁移版）：P 系列放行（条目目录用户数据 + pathspec + 主题含单号）、
// B 系列保护不回退（裸提交 / -a / --amend / 消息来源不可知 / glob / GIT_* 落点 /
// 拼接 / 再解释 / stdin 管道）、N 系列误拦消除、E1 讨论轮守卫裁决。
// 原 E1 的真实 git 落库断言属集成面（pathspec 限定提交的 --only 语义由 git 本身保证，
// 并由收口通道 E2E 覆盖），此处只断言守卫裁决。用法：经 action.test.mjs 聚合执行。
import path from 'node:path';
import { assertAllow, assertDeny, guardFixture, PROJECT_ROOT, runCases } from './utils.mjs';

const REQ = 'REQ-20260917-101';
const NBUG = 'BUG-20260917-102';
const TBUG = 'BUG-20260917-103';
const ITEM = `agent-team-board/data/requirements/${REQ}`;
const NESTED = `${ITEM}/bugs/${NBUG}`;
const TOPBUG = `agent-team-board/data/bugs/${TBUG}`;
const BOARD = `${PROJECT_ROOT}/agent-team-board`;

// 讨论轮常态播种：submitted 条目目录（含嵌套归属 bug、attachments）
const discussionBoard = {
  project: {},
  seed: (fs) => {
    for (const dir of [
      `${BOARD}/runtime/.locks`, `${BOARD}/runtime/status`, `${BOARD}/runtime/commits/batches/CMT-1`,
      `${PROJECT_ROOT}/${ITEM}`, `${PROJECT_ROOT}/${ITEM}/bugs/${NBUG}`, `${PROJECT_ROOT}/${ITEM}/attachments`,
      `${PROJECT_ROOT}/${TOPBUG}`, `${BOARD}/data`,
    ]) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(`${PROJECT_ROOT}/${ITEM}/README.md`, '# 讨论单\n');
  },
};

await runCases([
  // P1–P4：显式 pathspec / 目录整体 / 嵌套 bug / 附件与演示页放行。
  async function p1p4ItemUserDataCommitsAllowed() {
    const { createCore } = await guardFixture(discussionBoard);
    const core = createCore();
    for (const command of [
      `git commit -m "doc: 讨论轮更新 ${REQ}" ${ITEM}/README.md`,
      `git commit -m "doc: 讨论轮更新 ${REQ}" ${ITEM}/design.md ${ITEM}/test-cases.md`,
      `git commit -m "doc: 条目目录整体 ${REQ}" ${ITEM}`,
      `git commit -m "doc: 顶层 bug 目录 ${TBUG}" ${TOPBUG}`,
      `git commit -m "fix: 归属 bug 文档 ${NBUG}" ${NESTED}/README.md`,
      `git commit -m "fix: 归属 bug 目录 ${NBUG}" ${NESTED}`,
      `git commit -m "doc: 附件与演示 ${REQ}" ${ITEM}/attachments/a.png ${ITEM}/ui-demo.html`,
    ]) {
      assertAllow(await core.evaluate('bash', { command }), `条目数据提交应放行（${command}）`);
    }
  },
  // P5–P9：-- 分隔、git -C 基准、板根 cwd 相对路径、绝对路径、多段 -m、--message=、env 前缀。
  async function p5p9PathspecBaseAndMessageFormsAllowed() {
    const { createCore } = await guardFixture(discussionBoard);
    const core = createCore();
    const boardCwd = BOARD;
    const abs = `${BOARD}/data/requirements/${REQ}/README.md`;
    for (const [command, cwd] of [
      [`git commit -m "doc: 双横线分隔 ${REQ}" -- ${ITEM}/README.md`, PROJECT_ROOT],
      [`git -C ${PROJECT_ROOT} commit -m "doc: 指定仓库目录 ${REQ}" ${ITEM}/README.md`, PROJECT_ROOT],
      [`git commit -m "doc: 绝对路径 ${REQ}" ${abs}`, PROJECT_ROOT],
      [`git commit -m "doc: 多段消息" -m "讨论单 ${REQ}" ${ITEM}/README.md`, PROJECT_ROOT],
      [`git commit --message="doc: 长选项 ${REQ}" ${ITEM}/README.md`, PROJECT_ROOT],
      [`LC_ALL=C git commit -m "doc: env 前缀 ${REQ}" ${ITEM}/README.md`, PROJECT_ROOT],
    ]) {
      assertAllow(await core.evaluate('bash', { command }), `应放行（${command}）`);
    }
    const boardCore = createCore({ cwd: boardCwd });
    assertAllow(await boardCore.evaluate('bash', { command: `git commit -m "doc: 板根相对路径 ${REQ}" data/requirements/${REQ}/README.md` }), '板根 cwd 相对 pathspec 放行');
  },
  // B1–B2：裸提交与 -a / --all 暂存区整体形态拦截。
  async function b1b2BareAndStagedCommitsDenied() {
    const { createCore } = await guardFixture(discussionBoard);
    const core = createCore();
    for (const command of [
      `git commit -m "doc: 裸提交 ${REQ}"`,
      `git commit -a -m "doc: 全量暂存 ${REQ}"`,
      `git commit --all -m "doc: 全量暂存 ${REQ}"`,
    ]) {
      assertDeny(await core.evaluate('bash', { command }), /流程外 git commit/, command);
    }
  },
  // B3–B6：pathspec 含源码 / status.json / runtime 应用数据 / 越出条目目录（data 整体、.. 逃逸）拦截。
  async function b3b6ScopeEscapeDenied() {
    const { createCore } = await guardFixture(discussionBoard);
    const core = createCore();
    for (const command of [
      `git commit -m "feat: 源码 ${REQ}" scripts/lib/core.mjs`,
      `git commit -m "doc: 混合 ${REQ}" ${ITEM}/README.md scripts/state-guard.mjs`,
      `git commit -m "chore: 状态文件 ${REQ}" agent-team-board/runtime/status/${REQ}.json`,
      `git commit -m "chore: 配置 ${REQ}" agent-team-board/runtime/config.json`,
      `git commit -m "chore: 账本 ${REQ}" agent-team-board/runtime/commits/batches/CMT-1/batch.json`,
      `git commit -m "doc: 数据根 ${REQ}" agent-team-board/data`,
      `git commit -m "doc: 需求根 ${REQ}" agent-team-board/data/requirements`,
      `git commit -m "doc: 逃逸 ${REQ}" ${ITEM}/../../README.md`,
    ]) {
      assertDeny(await core.evaluate('bash', { command }), /流程外 git commit/, command);
    }
  },
  // B7–B9：主题无单号、--amend / --only / -i / -p / --fixup、消息来源不可知（-F / -t / -C / 无 -m）拦截。
  async function b7b9SubjectAndFormDenials() {
    const { createCore } = await guardFixture(discussionBoard);
    const core = createCore();
    for (const command of [
      `git commit -m "doc: 忘记单号" ${ITEM}/README.md`,
      `git commit --amend -m "doc: 改写 ${REQ}" ${ITEM}/README.md`,
      `git commit --only -m "doc: only ${REQ}" ${ITEM}/README.md`,
      `git commit -i -m "doc: include ${REQ}" ${ITEM}/README.md`,
      `git commit -p -m "doc: patch ${REQ}" ${ITEM}/README.md`,
      `git commit --fixup=HEAD~1 ${ITEM}/README.md`,
      `git commit -F msg.txt ${ITEM}/README.md`,
      `git commit --file=msg.txt ${ITEM}/README.md`,
      `git commit -t tpl.txt -m "doc: 模板 ${REQ}" ${ITEM}/README.md`,
      `git commit -C HEAD~1 ${ITEM}/README.md`,
      `git commit ${ITEM}/README.md`,
    ]) {
      assertDeny(await core.evaluate('bash', { command }), /流程外 git commit|无法静态核验/, command);
    }
  },
  // B10–B11：glob / magic 前缀 / --git-dir / --work-tree / GIT_* 赋值拦截。
  async function b10b11GlobAndRepoTargetDenied() {
    const { createCore } = await guardFixture(discussionBoard);
    const core = createCore();
    for (const command of [
      `git commit -m "doc: 通配 ${REQ}" ${ITEM}/*.md`,
      `git commit -m "doc: 排除 ${REQ}" ${ITEM} ':(exclude)'${ITEM}/x.md`,
      `git commit -m "doc: 排除 ${REQ}" ${ITEM} '^'${ITEM}/x.md`,
      `git --git-dir=.git commit -m "doc: 落点 ${REQ}" ${ITEM}/README.md`,
      `git --work-tree=. commit -m "doc: 落点 ${REQ}" ${ITEM}/README.md`,
      `GIT_DIR=.git git commit -m "doc: 落点 ${REQ}" ${ITEM}/README.md`,
    ]) {
      assertDeny(await core.evaluate('bash', { command }), /流程外 git commit|无法静态核验/, command);
    }
  },
  // B12–B15：拼接分段、再解释执行、xargs / find -exec、echo 管道喂 stdin shell。
  async function b12b15CompositeAndReinterpretDenied() {
    const { createCore } = await guardFixture(discussionBoard);
    const core = createCore();
    for (const command of [
      `git add -A; git commit -m "doc: 分号拼接 ${REQ}"`,
      `git add -A && git commit -m "doc: 与拼接 ${REQ}"`,
      `bash -c 'git commit -m "doc: 再解释 ${REQ}"'`,
      `eval "git commit -m 'doc: eval ${REQ}'"`,
      `git add -A | xargs git commit -m "doc: xargs ${REQ}"`,
      `find agent-team-board/data -name '*.md' -exec git commit -m "doc: fexec ${REQ}" \\;`,
      `echo "git commit -m 'doc: 管道 ${REQ}'" | bash`,
    ]) {
      assertDeny(await core.evaluate('bash', { command }), /流程外 git commit|疑似经间接执行/, command);
    }
  },
  // N1–N5 误拦消除：参数文本引用、grep/echo/sed 字样、非看板项目、非提交子命令、只读子命令。
  async function n1n5FalsePositiveElimination() {
    const { createCore } = await guardFixture(discussionBoard);
    const core = createCore();
    for (const command of [
      `node scripts/atb.mjs new req --title "示例" --desc "流程外 git commit 已拦截：提交通道为系统自动提交"`,
      `grep "git commit" README.md`,
      `echo "git commit -m x"`,
      `sed -n '/git commit/p' docs/faq.md`,
      'git add -A && git status --short',
      `git add ${ITEM}/README.md`,
      'git log --oneline -5',
      'git diff HEAD',
    ]) {
      assertAllow(await core.evaluate('bash', { command }), `应放行（${command}）`);
    }
    const { createCore: createOutside } = await guardFixture({ cwd: '/elsewhere', seed: (fs) => fs.mkdirSync('/elsewhere', { recursive: true }) });
    assertAllow(await createOutside().evaluate('bash', { command: 'git commit -m "chore: 别的项目正常提交"' }), '非看板项目不管辖');
  },
  // E1 讨论轮守卫裁决：submitted 条目文档带 pathspec 提交放行（真实落库断言属集成面）。
  async function e1DiscussionRoundGuardAllows() {
    const { createCore } = await guardFixture(discussionBoard);
    const core = createCore();
    assertAllow(
      await core.evaluate('bash', { command: `git commit -m "doc: 讨论轮更新 ${REQ}" agent-team-board/data/requirements/${REQ}/README.md` }),
      '讨论轮提交放行',
    );
  },
]);
