import { createHash } from 'node:crypto';
import { dirname } from 'node:path';
import { t_BOARD_ROOT, t_PROJECT_ROOT } from '../lite-board.mjs';

export const t_CONFIRM_ID = 'REQ-20261008-001';
const f_ID = t_CONFIRM_ID, f_RUN_ID = 'run-mockconfirm1';
const f_NOW = '2026-10-08T04:00:00.000Z';
const f_boardRootOf = () => t_BOARD_ROOT;
const f_sha1 = content => createHash('sha1').update(content).digest('hex');
const f_GITIGNORE = 'agent-team-board/runtime/\n';
const f_PKG = JSON.stringify({ name: 'mock-project', version: '0.0.0', scripts: { test: 'node mock-test.js' } }, null, 2) + '\n';
const f_FEATURE = 'feature code v1\n';

export function t_seedDevelopConfirm(filesystem) {
  const itemDir = `${f_boardRootOf()}/data/requirements/${f_ID}`;
  filesystem.mkdirSync(itemDir, { recursive: true });
  filesystem.writeFileSync(`${itemDir}/README.md`, `# ${f_ID} 待确认补交需求\n`);
  filesystem.writeFileSync(`${itemDir}/design.md`, `# [设计 —] ${f_ID} 待确认补交需求\n`);
  filesystem.writeFileSync(`${itemDir}/test-cases.md`, `# [测试用例 —] ${f_ID} 待确认补交需求\n`);
  filesystem.writeFileSync(`${f_boardRootOf()}/runtime/status/${f_ID}.json`, JSON.stringify({
    id: f_ID, type: 'requirement', title: '待确认补交需求', status: 'in-progress',
    parent: null, owner: 'codex', createdAt: f_NOW, updatedAt: f_NOW,
    agentCompletedAt: null, lastReport: null,
    history: [
      { at: f_NOW, from: null, to: 'submitted', by: 'board' },
      { at: f_NOW, from: 'submitted', to: 'accepted', by: 'board', note: '' },
      { at: f_NOW, from: 'accepted', to: 'planned', by: 'board', note: '人工置为已计划' },
      { at: f_NOW, from: 'planned', to: 'in-progress', by: 'codex', note: '认领（codex）' },
    ],
  }, null, 2));
  filesystem.writeFileSync(`${t_PROJECT_ROOT}/package.json`, f_PKG);
  filesystem.mkdirSync(`${t_PROJECT_ROOT}/src`, { recursive: true });
  filesystem.writeFileSync(`${t_PROJECT_ROOT}/src/feature.js`, f_FEATURE);
  filesystem.mkdirSync(`${f_boardRootOf()}/runtime/dispatch/runs/${f_RUN_ID}`, { recursive: true });
  filesystem.writeFileSync(`${f_boardRootOf()}/runtime/dispatch/runs/${f_RUN_ID}/run.json`, JSON.stringify({
    runId: f_RUN_ID, itemId: f_ID, owner: 'codex', mode: 'zcode', status: 'reported',
    treeSnapshot: {
      entries: { '.gitignore': '??', 'package.json': '??' },
      untracked: { '.gitignore': f_sha1(f_GITIGNORE), 'package.json': f_sha1(f_PKG) },
      trackedHashes: {},
      at: f_NOW,
    },
  }, null, 2));
  filesystem.mkdirSync(`${f_boardRootOf()}/runtime/confirms`, { recursive: true });
  filesystem.writeFileSync(`${f_boardRootOf()}/runtime/confirms/confirms.json`, JSON.stringify({
    version: 1,
    items: {
      [f_ID]: {
        state: 'waiting', round: 1, kind: 'develop', blockType: 'commit', itemId: f_ID,
        title: '待确认补交需求', runId: f_RUN_ID, batchId: null, owner: 'codex',
        declaredAt: f_NOW, declaredBy: 'auto-commit',
        reason: '自动提交不完整：存在归属不明或暂扣待人工路径', legacy: false,
        projectRoot: t_PROJECT_ROOT,
        fingerprint: { version: 1, files: { 'src/feature.js': f_sha1(f_FEATURE) } },
        committedGroups: [], pendingManual: [], heldGroups: null,
        supplement: null, verify: null, keepNote: null, resolvedAt: null,
        events: [{ at: f_NOW, kind: 'declared', by: 'auto-commit', note: '自动提交不完整' }],
      },
    },
    archived: {},
  }, null, 2));
}

const f_analysisFiles = {
  "/mock/project/agent-team-board/data/requirements/REQ-20261008-001/README.md": "# REQ-20261008-001 分析等待确认\n\n- 状态：submitted（待人工接受）\n- 创建：2026-10-08T04:00:00.000Z\n\n## 描述\n\n（待补充）\n\n## 验收标准\n\n- [ ] （待补充）\n",
  "/mock/project/agent-team-board/data/requirements/REQ-20261008-001/design.md": "# 设计 — REQ-20261008-001 分析等待确认\n\n> 由 Agent 在 /dev 开发前补充，人可随时批注。\n\n## 背景\n\n## 方案\n\n（技术选型、接口设计、影响面）\n\n**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入\n（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道\n且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：\nMIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等\n强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /\n引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），\n未使用开源库的条目不创建该文件。\n\n## 风险与边界\n",
  "/mock/project/agent-team-board/data/requirements/REQ-20261008-001/test-cases.md": "# 测试用例 — REQ-20261008-001 分析等待确认\n\n> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。\n\n| # | 用例 | 优先级 | 结果 |\n| -- | ---- | ------ | ---- |\n",
  "/mock/project/agent-team-board/runtime/.gitignore": "\nrefine/runs/\nrefine/batches/\nrefine/states.json\nconfirms/\n",
  "/mock/project/agent-team-board/runtime/config.json": "{\n  \"version\": 1,\n  \"date\": \"20261008\",\n  \"counters\": {\n    \"requirement\": 1,\n    \"bug\": 0\n  }\n}\n",
  "/mock/project/agent-team-board/runtime/confirms/confirmations/REQ-20261008-001.md": "# 人工确认记录 — REQ-20261008-001 分析等待确认\n\n> 由 atb 挂起确认机制维护（REQ-20260914-001）：自动提交不完整 / 分析问题挂起 → 人工核对与确认 → 恢复闭环全程留痕（BUG-20260918-003 起属应用数据，落 runtime 不进 git）。请勿手改。\n\n## 第 1 轮（当前） · 待人工确认 · 待人工确认分析\n\n- 声明：2026-10-08T04:00:00.000Z（分析代理） · 运行 run-20261008-120000-0202\n- 原因：等待方案确认\n\n- 问题 2 项：已答 0 · 必答未答 1\n\n| # | 问题 | 必答 | 选项 | 人工答复 | 作答 |\n| -- | ---- | ---- | ---- | -------- | ---- |\n| Q1 | 采用哪种存储方案？ | 是 | 方案 A（推荐） / 方案 B | （待人工答复） | — |\n| Q2 | 补充兼容要求 | 否 | — | （待人工答复） | — |\n\n事件留痕：\n- 2026-10-08 04:00:00 declared（分析代理）：等待方案确认\n",
  "/mock/project/agent-team-board/runtime/confirms/confirms.json": "{\n  \"version\": 1,\n  \"items\": {\n    \"REQ-20261008-001\": {\n      \"state\": \"waiting\",\n      \"round\": 1,\n      \"kind\": \"analyze\",\n      \"blockType\": \"analysis\",\n      \"itemId\": \"REQ-20261008-001\",\n      \"title\": \"分析等待确认\",\n      \"runId\": \"run-20261008-120000-0202\",\n      \"batchId\": \"RFB-20261008-001\",\n      \"owner\": null,\n      \"declaredAt\": \"2026-10-08T04:00:00.000Z\",\n      \"declaredBy\": \"分析代理\",\n      \"reason\": \"等待方案确认\",\n      \"legacy\": false,\n      \"background\": null,\n      \"questions\": [\n        {\n          \"id\": \"Q1\",\n          \"text\": \"采用哪种存储方案？\",\n          \"required\": true,\n          \"options\": [\n            {\n              \"label\": \"方案 A\",\n              \"impact\": null,\n              \"recommended\": true\n            },\n            {\n              \"label\": \"方案 B\",\n              \"impact\": null,\n              \"recommended\": false\n            }\n          ],\n          \"answer\": null,\n          \"answeredAt\": null,\n          \"answeredBy\": null,\n          \"note\": null\n        },\n        {\n          \"id\": \"Q2\",\n          \"text\": \"补充兼容要求\",\n          \"required\": false,\n          \"options\": [],\n          \"answer\": null,\n          \"answeredAt\": null,\n          \"answeredBy\": null,\n          \"note\": null\n        }\n      ],\n      \"docsFingerprint\": \"a823de5d491bf385d34c47f69939db2901b26595\",\n      \"confirmedAt\": null,\n      \"events\": [\n        {\n          \"at\": \"2026-10-08T04:00:00.000Z\",\n          \"kind\": \"declared\",\n          \"by\": \"分析代理\",\n          \"note\": \"等待方案确认\"\n        }\n      ],\n      \"questionsVersion\": \"r1@2026-10-08T04:00:00.000Z@a823de5d491bf385d34c47f69939db2901b26595\",\n      \"updatedAt\": \"2026-10-08T04:00:00.000Z\"\n    }\n  },\n  \"archived\": {}\n}\n",
  "/mock/project/agent-team-board/runtime/refine/batches/RFB-20261008-001/batch.json": "{\"version\":1,\"batchId\":\"RFB-20261008-001\",\"kind\":\"refine\",\"mode\":\"subagent\",\"agent\":\"subagent\",\"projectRoot\":\"/mock/project\",\"createdAt\":\"2026-10-08T04:00:00.000Z\",\"lastActivityAt\":\"2026-10-08T04:00:00.000Z\",\"status\":\"paused\",\"pauseRequested\":true,\"abortRequested\":false,\"currentRunId\":\"run-20261008-120000-0202\",\"candidates\":[{\"id\":\"REQ-20261008-001\",\"type\":\"requirement\",\"title\":\"分析等待确认\",\"reasons\":[\"README 描述待补充\",\"验收标准待补充\",\"README 说明过简\"],\"baseline\":\"v2:a823de5d491bf385d34c47f69939db2901b26595\"}],\"prompt\":\"初始分析主调度提示词 /mock/project\",\"activeRunIds\":[\"run-20261008-120000-0202\"]}",
  "/mock/project/agent-team-board/runtime/refine/runs/run-20261008-120000-0202/run.json": "{\n  \"version\": 1,\n  \"runId\": \"run-20261008-120000-0202\",\n  \"batchId\": \"RFB-20261008-001\",\n  \"itemId\": \"REQ-20261008-001\",\n  \"owner\": \"分析代理\",\n  \"mode\": \"subagent\",\n  \"phase\": \"reserved\",\n  \"createdAt\": \"2026-10-08T04:00:00.000Z\",\n  \"startedAt\": null,\n  \"finishedAt\": null,\n  \"threadId\": null,\n  \"reason\": null,\n  \"summary\": null,\n  \"attempts\": [],\n  \"itemTitle\": \"分析等待确认\",\n  \"updatedAt\": \"2026-10-08T04:00:00.000Z\"\n}\n",
  "/mock/project/agent-team-board/runtime/refine/settings.json": "{\n  \"version\": 1,\n  \"counters\": {\n    \"batch\": 1,\n    \"run\": 0\n  }\n}\n",
  "/mock/project/agent-team-board/runtime/refine/states.json": "{\n  \"version\": 1,\n  \"items\": {\n    \"REQ-20261008-001\": {\n      \"state\": \"refining\",\n      \"updatedAt\": \"2026-10-08T04:00:00.000Z\",\n      \"runId\": \"run-20261008-120000-0202\"\n    }\n  }\n}\n",
  "/mock/project/agent-team-board/runtime/status/REQ-20261008-001.json": "{\n  \"id\": \"REQ-20261008-001\",\n  \"type\": \"requirement\",\n  \"title\": \"分析等待确认\",\n  \"status\": \"accepted\",\n  \"parent\": null,\n  \"owner\": null,\n  \"createdAt\": \"2026-10-08T04:00:00.000Z\",\n  \"updatedAt\": \"2026-10-08T04:00:00.000Z\",\n  \"agentCompletedAt\": null,\n  \"lastReport\": null,\n  \"history\": [\n    {\n      \"at\": \"2026-10-08T04:00:00.000Z\",\n      \"from\": null,\n      \"to\": \"submitted\",\n      \"by\": \"atb-1008-0101\"\n    },\n    {\n      \"at\": \"2026-10-08T04:00:00.000Z\",\n      \"from\": \"submitted\",\n      \"to\": \"accepted\",\n      \"by\": \"atb-1008-0101\",\n      \"note\": \"创建并接受\"\n    }\n  ]\n}\n"
};

export function t_seedAnalysisConfirm(filesystem) {
  for (const [file, content] of Object.entries(f_analysisFiles)) {
    filesystem.mkdirSync(dirname(file), { recursive: true });
    filesystem.writeFileSync(file, content);
  }
}
