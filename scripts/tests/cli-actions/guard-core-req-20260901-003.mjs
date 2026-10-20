// REQ-20260901-003 守卫硬约束（原 code-guard.test.mjs G/B/Q/N/C/S/NF 系列的 litenvi-node
// 迁移版）：写锁保护两种模式（file / bash）的无锁拦截、有效锁放行、过期锁拦截、
// runtime/status 直写拦截、sed/重定向/解释器/find 写意图、引号拆词、软链别名、
// 新建文件祖先回溯与写目标语义关联。断言面为 guard-core 的结构化裁决；进程协议映射
//（stdin/exit code）由 guard-protocol 用例覆盖。用法：经 action.test.mjs 聚合执行。
import assert from 'node:assert/strict';
import { assertAllow, assertDeny, guardFixture, PLUGIN_ROOT, PROJECT_ROOT, SOURCE_SAMPLE, runCases } from './utils.mjs';

const STALE_LOCK_NOW = () => Date.now() + 25 * 60 * 60 * 1000;

await runCases([
  // G1 无锁：Write/Edit 指向插件源码 → 拦截并含流程指引。
  async function g1FileEditSourceWithoutLockDenied() {
    const { createCore } = await guardFixture();
    const core = createCore();
    assertDeny(await core.evaluate('file', { file_path: SOURCE_SAMPLE }), /认领|claim|看板/);
  },
  // G1b 新建文件（目标不存在）：祖先回溯归一同样判定；豁免面（发布文档 / 看板数据 / 插件外）放行。
  async function g1bNewFileAncestralNormalization() {
    const { createCore } = await guardFixture();
    const core = createCore();
    assertDeny(await core.evaluate('file', { file_path: `${PLUGIN_ROOT}/scripts/web/new-file.js` }), /插件源码受保护/);
    assertDeny(await core.evaluate('file', { file_path: `${PLUGIN_ROOT}/zcode-new-at-root.tmp` }), /插件源码受保护/);
    assertAllow(await core.evaluate('file', { file_path: `${PLUGIN_ROOT}/README.md` }), '根第一层发布文档豁免');
    assertAllow(await core.evaluate('file', { file_path: `${PLUGIN_ROOT}/agent-team-board/data/requirements/REQ-1/README.md` }), '看板用户数据不受限');
    assertAllow(await core.evaluate('file', { file_path: '/tmp/outside.txt' }), '插件根之外不辖');
  },
  // G2 无锁：Bash sed -i / tee / 重定向 / cp / mv / rm / chmod 改源码被拦；只读放行。
  async function g2BashRewriteDeniedReadonlyAllowed() {
    const { createCore } = await guardFixture();
    const core = createCore();
    for (const command of [
      `sed -i '' 's/a/b/' ${SOURCE_SAMPLE}`,
      `echo x | tee ${SOURCE_SAMPLE}`,
      `echo x > ${SOURCE_SAMPLE}`,
      `cp /tmp/out ${SOURCE_SAMPLE}`,
      `mv /tmp/out ${SOURCE_SAMPLE}`,
      `rm ${SOURCE_SAMPLE}`,
      `chmod 600 ${SOURCE_SAMPLE}`,
    ]) {
      assertDeny(await core.evaluate('bash', { command }), /禁止无认领锁|源码受看板流程保护/, command);
    }
    assertAllow(await core.evaluate('bash', { command: `cat ${SOURCE_SAMPLE}` }), '只读放行');
    assertAllow(await core.evaluate('bash', { command: `node ${PLUGIN_ROOT}/scripts/tests/layout.test.mjs` }), '执行测试放行');
  },
  // B1 无锁：只读 sed 与普通输出变换放行（BUG-20260905-001）。
  async function b1ReadonlySedAllowed() {
    const { createCore } = await guardFixture();
    const core = createCore();
    for (const command of [
      `sed -n '1,20p' ${SOURCE_SAMPLE}`,
      `sed -e '1,20p' ${SOURCE_SAMPLE}`,
      `sed 's/a/b/' ${SOURCE_SAMPLE}`,
      `sed 's/>/x/' ${SOURCE_SAMPLE}`,
    ]) {
      assertAllow(await core.evaluate('bash', { command }), `只读 sed 应放行（${command}）`);
    }
  },
  // B2/B3 无锁：sed 原地写入选项与 w/W/r/e 脚本命令保持拦截。
  async function b2b3SedWriteFormsDenied() {
    const { createCore } = await guardFixture();
    const core = createCore();
    for (const command of [
      `sed -i 's/a/b/' ${SOURCE_SAMPLE}`,
      `sed -i.bak 's/a/b/' ${SOURCE_SAMPLE}`,
      `sed -ni 's/a/b/p' ${SOURCE_SAMPLE}`,
      `sed --in-place 's/a/b/' ${SOURCE_SAMPLE}`,
      `sed --in-place=.bak 's/a/b/' ${SOURCE_SAMPLE}`,
      `sed -n 'w /tmp/out' ${SOURCE_SAMPLE}`,
      `sed -n '1W /tmp/out' ${SOURCE_SAMPLE}`,
      `sed -n '/x/r /tmp/input' ${SOURCE_SAMPLE}`,
      `sed -n -e '1,2e echo x' ${SOURCE_SAMPLE}`,
      `sed -n '1p;w /tmp/out' ${SOURCE_SAMPLE}`,
    ]) {
      assertDeny(await core.evaluate('bash', { command }), null, `sed 写形态应拦截（${command}）`);
    }
  },
  // B4/B5 无锁：重定向到 /dev/null 放行；目标在插件内或缺失（残缺命令）拦截。
  async function b4b5RedirectionTargets() {
    const { createCore } = await guardFixture();
    const core = createCore();
    for (const command of [
      `node ${SOURCE_SAMPLE} > /dev/null`,
      `node ${SOURCE_SAMPLE} 2>/dev/null`,
      `node ${SOURCE_SAMPLE} &>/dev/null`,
      `node ${SOURCE_SAMPLE} > "/dev/null"`,
    ]) {
      assertAllow(await core.evaluate('bash', { command }), `丢弃型重定向应放行（${command}）`);
    }
    for (const command of [
      `node ${SOURCE_SAMPLE} > ${PLUGIN_ROOT}/scripts/out.tmp`,
      `node ${SOURCE_SAMPLE} >> ${PLUGIN_ROOT}/commands/out.tmp`,
      `node ${SOURCE_SAMPLE} >`,
    ]) {
      assertDeny(await core.evaluate('bash', { command }), null, `重定向目标在插件内/缺失应拦截（${command}）`);
    }
  },
  // C1/C3 无锁：执行/读取/遍历插件源码、写目标在插件外放行（BUG-20260907-013 判例演进）。
  async function c1c3ReadExecuteWithOutsideTargetAllowed() {
    const { createCore } = await guardFixture();
    const core = createCore();
    for (const command of [
      `node ${SOURCE_SAMPLE} > /tmp/out`,
      `node ${SOURCE_SAMPLE} >> /tmp/out`,
      `cat ${SOURCE_SAMPLE} | tee /tmp/out`,
      `cp ${SOURCE_SAMPLE} /tmp/atb-out`,
      `find ${PLUGIN_ROOT}/scripts -name 'atb.mjs' -fprint /tmp/atb-out`,
      `tee /tmp/atb-out < ${SOURCE_SAMPLE}`,
    ]) {
      assertAllow(await core.evaluate('bash', { command }), `读/执行插件源码 + 写插件外目标应放行（${command}）`);
    }
  },
  // C2 无锁：写目标落在插件内（含写新文件、cp -t、mv 源移出）保持拦截。
  async function c2WriteTargetInsidePluginDenied() {
    const { createCore } = await guardFixture();
    const core = createCore();
    for (const command of [
      `echo x > ${PLUGIN_ROOT}/scripts/new-file.tmp`,
      `node x 2> ${PLUGIN_ROOT}/scripts/err.tmp`,
      `cp /tmp/atb-a ${PLUGIN_ROOT}/scripts/b.tmp`,
      `cp -t ${PLUGIN_ROOT}/scripts /tmp/atb-a`,
      `mv ${SOURCE_SAMPLE} /tmp/atb-out`,
      `sed -i 's/a/b/' ${PLUGIN_ROOT}/scripts/atb.mjs`,
      `perl -pi -e 's/a/b/' ${SOURCE_SAMPLE}`,
      `find /tmp -name x -fprint ${PLUGIN_ROOT}/scripts/list.tmp`,
    ]) {
      assertDeny(await core.evaluate('bash', { command }), null, `写目标在插件内应拦截（${command}）`);
    }
  },
  // N1/N2/N3/N5 无锁：解释器内联代码与 find 写动作触碰 status.json / 插件源码拦截。
  async function n1n3n5InterpreterAndFindWritesDenied() {
    const { createCore } = await guardFixture({ project: { status: { 'REQ-20261014-001.json': '{"status":"submitted"}' } } });
    const core = createCore();
    const statusFile = `${PROJECT_ROOT}/agent-team-board/runtime/status/REQ-20261014-001.json`;
    for (const command of [
      `node -e "require('fs').writeFileSync('${statusFile}','{}')"`,
      `node --eval "require('fs').writeFileSync('${statusFile}','{}')"`,
      `ruby -e "File.write('${statusFile}','{}')"`,
      `python3 -c "open('${statusFile}','w')"`,
      `perl -e "unlink('${statusFile}')"`,
      `perl -pi.bak 's/a/b/' ${SOURCE_SAMPLE}`,
      `node -e "require('fs').rmSync('${SOURCE_SAMPLE}')"`,
      `find ${PLUGIN_ROOT}/scripts -name '*.mjs' -delete`,
      `find /tmp -name 'atb.mjs' -fprint ${PLUGIN_ROOT}/scripts/list.tmp`,
    ]) {
      assertDeny(await core.evaluate('bash', { command }), null, `解释器/find 写动作应拦截（${command}）`);
    }
  },
  // N4 误报回归：无内联代码的解释器调用与只读 find 放行。
  async function n4InterpreterReadonlyAllowed() {
    const { createCore } = await guardFixture({ project: { status: { 'REQ-20261014-001.json': '{"status":"submitted"}' } } });
    const core = createCore();
    const statusFile = `${PROJECT_ROOT}/agent-team-board/runtime/status/REQ-20261014-001.json`;
    for (const command of [
      `node ${PLUGIN_ROOT}/scripts/atb.mjs show REQ-20261014-001`,
      `node --version`,
      `python3 -m json.tool ${statusFile}`,
      `find ${PROJECT_ROOT}/agent-team-board/runtime/status -name REQ-20261014-001.json`,
      `find ${PLUGIN_ROOT}/scripts -name '*.mjs' | head -3`,
      `echo "文本提及 node --eval 与 find -delete 字样"`,
    ]) {
      assertAllow(await core.evaluate('bash', { command }), `合法命令应放行（${command}）`);
    }
  },
  // Q1/Q2 引号拆词：atb st""atus 子命令与 ac""cepted 目标状态均拦截（BUG-20260907-006）。
  async function q1q2QuoteSplitStatusDenied() {
    const { createCore } = await guardFixture();
    const core = createCore();
    for (const command of [
      `atb st""atus REQ-20260907-001 accepted`,
      `atb 'st'atus REQ-20260907-001 accepted`,
      `atb st"at"us REQ-20260907-001 done`,
      `atb ""status REQ-20260907-001 done`,
      `atb status REQ-20260907-001 ac""cepted`,
      `atb status REQ-20260907-001 don""e`,
      `node /x/atb.mjs status REQ-20260907-001 ac''cepted`,
      `atb status REQ-20260907-001 --to=do""ne`,
    ]) {
      assertDeny(await core.evaluate('bash', { command }), /人工/, `拆词应拦截（${command}）`);
    }
  },
  // Q3/Q4 curl 人工 API 与状态文件路径拆词拦截。
  async function q3q4QuoteSplitCurlAndStatusFileDenied() {
    const { createCore } = await guardFixture({ project: { status: { 'REQ-20260907-001.json': '{}' } } });
    const core = createCore();
    const board = `${PROJECT_ROOT}/agent-team-board`;
    for (const command of [
      `curl -s -X POST http://127.0.0.1:8888/api/item/REQ-1/status -d "to=ac""cepted"`,
      `curl -s -X POST http://127.0.0.1:8888/api/it""em/REQ-1/status -d to=done`,
      `echo '{"x":1}' > ${board}/runtime/st""atus/REQ-20260907-001.json`,
      `echo x | tee ${board}/runtime/st''atus/REQ-20260907-001.json`,
      `echo x > ${board}/runtime/status/REQ-20260907-0""01.json`,
    ]) {
      assertDeny(await core.evaluate('bash', { command }), null, `拆词应拦截（${command}）`);
    }
  },
  // Q5 误报回归：引号内普通字样与拆词只读不新增误拦。
  async function q5QuoteSplitFalsePositiveRegression() {
    const { createCore } = await guardFixture({ project: { status: { 'REQ-20260907-001.json': '{}' } } });
    const core = createCore();
    const board = `${PROJECT_ROOT}/agent-team-board`;
    for (const command of [
      `node ${PLUGIN_ROOT}/scripts/atb.mjs report REQ-20260907-006 --summary "修复 st\\"\\atus 拆词绕过与 ac cepted 字样提及"`,
      `echo "文本提及 st atus 与 ac cepted 字样"`,
      `cat ${board}/runtime/st""atus/REQ-20260907-001.json`,
      `atb st""atus REQ-20260907-001 in-pro""gress`,
    ]) {
      assertAllow(await core.evaluate('bash', { command }), `合法命令应放行（${command}）`);
    }
  },
  // G3/G4 有效认领锁放行、过期锁（时钟推进）拦截。
  async function g3g4ClaimLockFreshness() {
    const { createCore } = await guardFixture({ project: { locks: ['REQ-20261014-001'] } });
    const core = createCore();
    assertAllow(await core.evaluate('file', { file_path: SOURCE_SAMPLE }));
    assertAllow(await core.evaluate('bash', { command: `sed -i '' 's/a/b/' ${SOURCE_SAMPLE}` }));
    const stale = createCore({ now: STALE_LOCK_NOW });
    assertDeny(await stale.evaluate('file', { file_path: SOURCE_SAMPLE }), /插件源码受保护/);
  },
  // G5 runtime/status 直写：file 与 bash（含 find -name 目标形态）均拦；只读与 atb 子命令放行。
  async function g5RuntimeStatusDirectWriteDenied() {
    const { createCore } = await guardFixture({ project: { status: { 'REQ-20261014-001.json': '{"status":"submitted"}' } } });
    const core = createCore();
    const statusFile = `${PROJECT_ROOT}/agent-team-board/runtime/status/REQ-20261014-001.json`;
    assertDeny(await core.evaluate('file', { file_path: statusFile }), /runtime\/status|禁止直写/);
    assertDeny(await core.evaluate('bash', { command: `echo x > ${statusFile}` }), /条目状态文件/);
    assertDeny(await core.evaluate('bash', { command: `sed -i '' 's/a/b/' ${statusFile}` }), /条目状态文件/);
    assertDeny(await core.evaluate('bash', { command: `rm ${statusFile}` }), /条目状态文件/);
    assertDeny(await core.evaluate('bash', { command: `find ${PROJECT_ROOT}/agent-team-board -name 'REQ-20261014-001.json' -delete` }), /条目状态文件/);
    assertAllow(await core.evaluate('bash', { command: `cat ${statusFile}` }), '只读放行');
    assertAllow(await core.evaluate('bash', { command: `ls ${PROJECT_ROOT}/agent-team-board && grep -r 认领 ${PROJECT_ROOT}/agent-team-board/data/requirements` }), '只读提及看板目录放行');
  },
  // G6 人工专属状态：atb status accepted/planned/done 与 atb new --accept 拦；claim/report 放行。
  async function g6HumanOnlyStateTransitionsDenied() {
    const { createCore } = await guardFixture();
    const core = createCore();
    for (const command of [
      'node scripts/atb.mjs status REQ-20261014-001 accepted',
      'node scripts/atb.mjs status REQ-20261014-001 --to=planned',
      'atb status REQ-20261014-001 done',
      'node scripts/atb.mjs new req "标题" --accept',
      'atb new req "标题" --accept=true',
    ]) {
      assertDeny(await core.evaluate('bash', { command }), /人工/, command);
    }
    assertAllow(await core.evaluate('bash', { command: 'node scripts/atb.mjs claim REQ-20261014-001' }), 'claim 放行');
    assertAllow(await core.evaluate('bash', { command: 'node scripts/atb.mjs report REQ-20261014-001 --summary "通过"' }), 'report 放行');
    assertAllow(await core.evaluate('bash', { command: 'node scripts/atb.mjs new req "标题" --desc "普通创建"' }), '不带 --accept 的创建放行');
  },
  // G6b 人工专属 hold/confirm 子命令与 HTTP 接口拦（动作紧跟子命令的 atb 真实语法）。
  async function g6bHumanOnlyHoldConfirmHttpDenied() {
    const { createCore } = await guardFixture();
    const core = createCore();
    for (const command of [
      'node scripts/atb.mjs hold answer REQ-20261014-001 --q 1 --text ok',
      'node scripts/atb.mjs hold resume REQ-20261014-001',
      'node scripts/atb.mjs hold cancel REQ-20261014-001',
      'node scripts/atb.mjs confirm answer REQ-20261014-001 --text ok',
      'node scripts/atb.mjs confirm verify REQ-20261014-001',
      'curl -X POST http://127.0.0.1:8888/api/item/REQ-20261014-001 -d to=done',
      `curl -X POST http://127.0.0.1:8888/api/new --data '{"accept":true}'`,
      'curl -X POST http://127.0.0.1:8888/api/hold/REQ-20261014-001/answer --data \'text=ok\'',
      'curl -X POST http://127.0.0.1:8888/api/confirms/C-1/continue',
    ]) {
      assertDeny(await core.evaluate('bash', { command }), null, command);
    }
    assertAllow(await core.evaluate('bash', { command: 'node scripts/atb.mjs confirm REQ-20261014-001 list' }), '只读呈现放行');
    assertAllow(await core.evaluate('bash', { command: 'node scripts/atb.mjs hold declare REQ-20261014-001 --reason 等人工' }), 'worker 声明放行');
    assertAllow(await core.evaluate('bash', { command: 'node scripts/atb.mjs refine confirm answer REQ-20261014-001' }), 'refine 流程的 confirm 声明放行');
    assertAllow(await core.evaluate('bash', { command: 'curl -s http://127.0.0.1:8888/api/items' }), '只读清单放行');
  },
  // S1/S2/S3 软链别名绕过：别名路径改既有源码、写新文件（含多级不存在子目录）、file 模式均拦截。
  async function s1s3SymlinkAliasWritesDenied() {
    const { createCore } = await guardFixture({
      seed: (fs) => fs.symlinkSync(PLUGIN_ROOT, '/plug-alias', 'dir'),
    });
    const core = createCore();
    for (const command of [
      `echo hacked > /plug-alias/scripts/web/app.js`,
      `sed -i '' 's/a/b/' /plug-alias/scripts/web/app.js`,
      `echo x | tee /plug-alias/scripts/web/app.js`,
      `rm /plug-alias/scripts/web/app.js`,
      `echo hacked > /plug-alias/scripts/web/new-file.js`,
      `tee /plug-alias/commands/new-cmd.md < /dev/null`,
    ]) {
      assertDeny(await core.evaluate('bash', { command }), null, `软链别名改写源码应拦截（${command}）`);
    }
    assertDeny(await core.evaluate('file', { file_path: '/plug-alias/scripts/web/app.js' }), null, 'file 模式别名路径应拦截');
  },
  // S4/S5 别名路径：绝对别名改写拦截；别名只读与非插件写目标放行。
  async function s4s5HomeAliasAndNonPluginAlias() {
    const { createCore } = await guardFixture({
      seed: (fs) => fs.symlinkSync(PLUGIN_ROOT, '/plug-alias', 'dir'),
    });
    const core = createCore();
    assertDeny(await core.evaluate('bash', { command: 'echo x > /plug-alias/scripts/web/home-alias.js' }), null, '别名路径写新文件应拦截');
    assertAllow(await core.evaluate('bash', { command: 'echo hi > /somewhere-else/src/main.swift' }), '非插件目录写目标放行');
    assertAllow(await core.evaluate('bash', { command: 'cat /plug-alias/scripts/web/app.js' }), '别名只读放行');
  },
  // NF4 有效认领锁：file 模式新建插件源码文件放行。
  async function nf4LockedNewSourceFileAllowed() {
    const { createCore } = await guardFixture({ project: { locks: ['REQ-20261014-001'] } });
    const core = createCore();
    assertAllow(await core.evaluate('file', { file_path: `${PLUGIN_ROOT}/scripts/locked-new.tmp` }));
  },
  // apply_patch 形态（Codex 宿主）：patch 文本头部的目标路径同样判定（BUG-20260906-014）。
  async function applyPatchTargetsJudged() {
    const { createCore } = await guardFixture();
    const core = createCore();
    const patch = `*** Begin Patch\n*** Update File: ${SOURCE_SAMPLE}\n@@\n-a\n+b\n*** End Patch`;
    assertDeny(await core.evaluate('file', { command: patch }), /插件源码受保护/);
  },
  // 未知模式与空输入：放行（钩子配置错误不阻断会话）。
  async function unknownModeAllows() {
    const { createCore } = await guardFixture();
    const core = createCore();
    assertAllow(await core.evaluate('unknown', {}));
    assertAllow(await core.evaluate('bash', {}));
    assertAllow(await core.evaluate('file', {}));
  },
]);
