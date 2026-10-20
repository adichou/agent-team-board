// REQ-20260918-002 / REQ-20260923-001 / BUG-20260927-001 发布文档豁免（原三个用例文件的
// litenvi-node 迁移版）：插件根第一层四类标准发布文档 + v.customDocs 清单内自定义文档
// 提交与无锁写入放行；语言变体 / 小写变体 / LICENSE.md / 非清单文件不豁免；被发布文档
// 正文引用的本地图片随文档放行（写入与提交两侧），未引用图片与源码不豁免；主题须符合
// 「类型: 描述 单号」提交规范（复用 commit-store 校验）。用法：经 action.test.mjs 聚合执行。
import { assertAllow, assertDeny, guardFixture, PLUGIN_ROOT, runCases } from './utils.mjs';

const README_BODY = '# 插件\n\n![架构图](image/architecture.png)\n\n![新插图](image/new-shot.png)\n';
const subject = (type, text) => `git commit -m "${type}: ${text} REQ-20261014-001"`;

// 插件树：四类标准文档 + customDocs（MIGRATION.md）+ 被引用图片 + 未引用图片 + 源码样本。
function releaseFixture() {
  return guardFixture({
    plugin: {
      docs: {
        'README.md': README_BODY,
        'CHANGELOG.md': '# 变更\n',
        'FEATURES.md': '# 功能\n',
        'AGENTS.md': '# 协作\n',
        'MIGRATION.md': '# 迁移\n',
      },
      versions: { 'BLD-20261014-001': { version: '1.0.2', customDocs: ['MIGRATION'] } },
      images: { 'image/architecture.png': 'png', 'image/new-shot.png': 'png', 'docs/unreferenced.png': 'png' },
    },
  });
}

await runCases([
  // W1 无锁写入：四类标准文档 + customDocs 清单文档放行；变体 / LICENSE.md / 非清单文件拦。
  async function w1RootDocWritesWithoutLock() {
    const { createCore } = await releaseFixture();
    const core = createCore();
    for (const name of ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'MIGRATION.md']) {
      assertAllow(await core.evaluate('file', { file_path: `${PLUGIN_ROOT}/${name}` }), `发布文档写入应放行（${name}）`);
    }
    assertDeny(await core.evaluate('file', { file_path: `${PLUGIN_ROOT}/README_en.md` }), /插件源码受保护/, '语言变体不豁免');
    assertDeny(await core.evaluate('file', { file_path: `${PLUGIN_ROOT}/LICENSE.md` }), /插件源码受保护/, 'LICENSE.md 不豁免');
    assertDeny(await core.evaluate('file', { file_path: `${PLUGIN_ROOT}/MIGRATION_en.md` }), /插件源码受保护/, 'customDocs 语言变体不豁免');
    assertDeny(await core.evaluate('file', { file_path: `${PLUGIN_ROOT}/scripts/state-guard.mjs` }), /插件源码受保护/, '源码仍拦');
    assertAllow(await core.evaluate('file', { file_path: 'docs/architecture.png' }), '插件外路径不辖');
  },
  // W2 无锁写入：被引用图片放行（含文档已引用但尚未存在的新图）；未引用图片 / 源码目录内
  // 图片不豁免；docs/ 历史前缀整体豁免不受引用集合影响。
  async function w2ReferencedImageWrites() {
    const { createCore } = await releaseFixture();
    const core = createCore();
    assertAllow(await core.evaluate('file', { file_path: `${PLUGIN_ROOT}/image/architecture.png` }), 'README 引用的图片放行');
    assertAllow(await core.evaluate('file', { file_path: `${PLUGIN_ROOT}/image/new-shot.png` }), '文档已引用的新图放行');
    assertDeny(await core.evaluate('file', { file_path: `${PLUGIN_ROOT}/image/unreferenced.png` }), /插件源码受保护/, '未引用图片不豁免');
    assertDeny(await core.evaluate('file', { file_path: `${PLUGIN_ROOT}/scripts/diagram.png` }), /插件源码受保护/, '源码目录内图片不入引用通道');
    assertAllow(await core.evaluate('file', { file_path: `${PLUGIN_ROOT}/docs/anything.png` }), 'docs/ 历史前缀整体豁免');
  },
  // C1 提交：标准文档 / customDocs / 引用图片 pathspec + 合规主题放行；五类前缀均可。
  async function c1ReleaseDocCommitsAllowed() {
    const { createCore } = await releaseFixture();
    const core = createCore({ cwd: PLUGIN_ROOT });
    for (const command of [
      subject('doc', '发布说明更新') + ' README.md',
      subject('feat', '功能清单') + ' FEATURES.md',
      subject('fix', '协作规则勘误') + ' AGENTS.md',
      subject('chore', '变更记录') + ' CHANGELOG.md',
      subject('test', '迁移指南') + ' MIGRATION.md',
      subject('doc', '文档与插图') + ' README.md image/architecture.png',
    ]) {
      assertAllow(await core.evaluate('bash', { command }), `发布文档提交应放行（${command}）`);
    }
  },
  // C2 提交：混合源码、未引用图片、语言变体、LICENSE.md、无单号 / 非法前缀 / 裸提交拦截。
  async function c2ReleaseDocCommitDenials() {
    const { createCore } = await releaseFixture();
    const core = createCore({ cwd: PLUGIN_ROOT });
    for (const [command, pattern] of [
      [`${subject('doc', '混合源码')} README.md scripts/state-guard.mjs`, /流程外 git commit/],
      [`${subject('doc', '未引用图片')} image/unreferenced.png`, /流程外 git commit/],
      [`${subject('doc', '语言变体')} README_en.md`, /流程外 git commit/],
      [`${subject('doc', '许可证')} LICENSE.md`, /流程外 git commit/],
      [`git commit -m "doc: 忘记单号" README.md`, /流程外 git commit/],
      [`git commit -m "update: 非法前缀 REQ-20261014-001" README.md`, /流程外 git commit/],
      [`git commit -m "doc: 裸提交 REQ-20261014-001"`, /流程外 git commit/],
    ]) {
      assertDeny(await core.evaluate('bash', { command }), pattern, command);
    }
  },
  // C3 提交：customDocs 以版本记录为事实源——无版本记录（纯四类）时 MIGRATION.md 不豁免。
  async function c3CustomDocsFactsFromVersionRecord() {
    const bare = await guardFixture({
      plugin: { docs: { 'README.md': README_BODY, 'MIGRATION.md': '# 迁移\n' } },
    });
    const bareCore = bare.createCore();
    assertAllow(await bareCore.evaluate('file', { file_path: `${PLUGIN_ROOT}/README.md` }), '标准文档仍豁免');
    assertDeny(await bareCore.evaluate('file', { file_path: `${PLUGIN_ROOT}/MIGRATION.md` }), /插件源码受保护/, '无版本记录时 customDocs 不豁免');
    assertDeny(await bareCore.evaluate('bash', { command: `${subject('doc', '迁移指南')} MIGRATION.md` }), /流程外 git commit/, '无版本记录时 MIGRATION.md 提交拦');
  },
  // C4 cwd 相对 pathspec：cwd 在插件根时相对路径按落点判定放行。
  async function c4CwdRelativePathspec() {
    const { createCore } = await releaseFixture();
    const core = createCore({ cwd: PLUGIN_ROOT });
    assertAllow(await core.evaluate('bash', { command: 'git commit -m "doc: 相对路径 REQ-20261014-001" README.md' }), '插件根 cwd 相对 pathspec 放行');
  },
  // W3 写入形态回归：软链别名 / 相对路径的 file 与 Bash 改写发布文档放行；目录内同名 README.md 与
  // 插件根同级文件仍拦（REQ-20260918-002 R1/R2/X1/X2）。
  async function w3AliasAndRelativeWriteForms() {
    const { createCore } = await releaseFixture({
      seed: (fs) => {
        fs.symlinkSync(PLUGIN_ROOT, '/plug-alias', 'dir');
        fs.writeFileSync(`${PLUGIN_ROOT}/scripts/README.md`, '# 非豁免\n');
      },
    });
    const core = createCore({ cwd: PLUGIN_ROOT });
    assertDeny(await core.evaluate('file', { file_path: `${PLUGIN_ROOT}/scripts/README.md` }), /插件源码受保护/, '目录内同名 README.md 不豁免');
    assertAllow(await core.evaluate('bash', { command: `sed -i '' 's/a/b/' /plug-alias/CHANGELOG.md` }), '别名 sed 改发布文档放行');
    assertAllow(await core.evaluate('bash', { command: 'echo x >> AGENTS.md' }), 'cwd 相对重定向改发布文档放行');
    assertDeny(await core.evaluate('bash', { command: `echo x > ${PLUGIN_ROOT}/scripts/README.md` }), /源码受看板流程保护/, '目录内同名 README.md Bash 改写仍拦');
  },
  // C5 主题校验细节：描述空 / 超长（>120 字）/ 单号不在主题行（多段 -m 首行无单号）拦截。
  async function c5SubjectValidationDetails() {
    const { createCore } = await releaseFixture();
    const core = createCore({ cwd: PLUGIN_ROOT });
    const longDesc = '超'.repeat(121);
    for (const [command, pattern] of [
      [`git commit -m "doc: REQ-20261014-001" README.md`, /流程外 git commit/],
      [`git commit -m "doc: ${longDesc} REQ-20261014-001" README.md`, /流程外 git commit/],
      [`git commit -m "doc: 标题在主题行无单号" -m "正文提及 REQ-20261014-001" README.md`, /流程外 git commit/],
    ]) {
      assertDeny(await core.evaluate('bash', { command }), pattern, command);
    }
  },
  // C6 仅图片配套授权提交放行（文档已在库）；非图片扩展名不入图片通道。
  async function c6ImageOnlyCommitAndNonImageExt() {
    const { createCore } = await releaseFixture();
    const core = createCore({ cwd: PLUGIN_ROOT });
    assertAllow(await core.evaluate('bash', { command: subject('doc', '插图配套') + ' image/architecture.png' }), '仅被引用图片提交放行');
    assertDeny(await core.evaluate('bash', { command: subject('doc', '非图片') + ' image/notes.txt' }), /流程外 git commit/, '非图片扩展名不豁免');
  },
]);
