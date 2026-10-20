#!/usr/bin/env node
// PreToolUse 守卫 —— 确定性拦截 Agent 的越权操作（REQ-20260901-003 扩展后含两层）。
// 本文件是进程薄壳：stdin JSON 读取、模式分发与退出码映射；全部决策逻辑在
// scripts/cli/actions/guard-core.mjs（结构化裁决，litenvi-node VM 直测），
// 测试用例集在 scripts/tests/cli-actions/（经 action.test.mjs 聚合，REQ-20261014-001）。
// 由 hooks 配置以两种模式调起（ZCode 用 hooks/hooks.json 的 process schema，
// Codex 用 hooks/codex.json 的 command schema——BUG-20260906-014），hook 输入 JSON 从 stdin 读取：
//   state-guard.mjs file  ① Write/Edit 直写 agent-team-board/runtime/status/**.json（条目实时状态）
//                         ② 无有效认领锁时 Write/Edit 本插件源码（scripts/commands/skills/hooks/manifest 等；
//                            插件根第一层发布文档例外——REQ-20260918-002 根 README.md，REQ-20260923-001
//                            扩展到四类标准发布文档 CHANGELOG/FEATURES/AGENTS 与版本记录 v.customDocs
//                            清单内自定义文档：纯文档，无锁即可更新）
//   state-guard.mjs bash  ① 改写 intent 触碰 status.json（cat 等只读放行）
//                         ② atb status <ID> accepted|planned|done（人工专属）
//                         ③ curl 打 Status Board 人工 API
//                         ④ 无有效认领锁时 Bash 改写本插件源码（sed/tee/重定向等；发布文档同口径豁免）
//                         ⑤ 流程外 git commit（REQ-20260911-009；REQ-20260917-002 / REQ-20260918-002 /
//                            REQ-20260923-001 / BUG-20260927-001 放行通道见 COMMIT_SCOPE_HINT）
// 放行条件（源码保护）：当前项目看板 .locks/ 下存在未过期（24h）认领锁。
// REQ-20261008-001（分支豁免）：写目标所属的实际插件 Git 工作区在明确的非 dev/main
// 本地分支（如 codex/tdd-mock）时，豁免该写目标的认领锁要求；仅放宽源码写入的锁要求——
// runtime/status 直写、人工专属状态、git 提交门禁与收口规则不变。
// 锁生命周期（BUG-20260903-002）：claim 创建 → report / 确认完成 / 驳回 即释放，
// 残留锁可用 atb prune-locks 清理。
// 退出码：0 放行；2 拒绝（stderr 原因会反馈给 Agent）；其他非零视为错误。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGuardCore } from './cli/actions/guard-core.mjs';
import { hookTestingWriteReason } from './lib/testing-hook.mjs';

const mode = process.argv[2];

let raw = '';
try {
  raw = fs.readFileSync(0, 'utf8');
} catch {}
let hook = {};
try {
  hook = JSON.parse(raw);
} catch {}

const toolInput = hook.tool_input || {};
if (!toolInput.command && toolInput.cmd) toolInput.command = toolInput.cmd;

const pluginRoot = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
const core = createGuardCore({ cwd: hook.cwd, pluginRoot, hookTestingWriteReason });
const result = core.evaluate(mode, toolInput);

if (result && result.decision === 'deny') {
  process.stderr.write(`[agent-team-board] 已拦截：${result.reason}\n`);
  process.exit(2);
}
process.exit(0);
