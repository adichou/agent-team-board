// REQ-20260908-020 批量任务设置 —— Agent 展示 + 「任务类型 × Agent」四路子代理模型/智能档位。
// REQ-20260909-005：每路新增模型来源 source（follow=跟随主调度会话（默认）| manual=手动指定），
// follow 时创建任务不再注入固定模型/档位行，改为「与会话一致」指令；manual 沿用固定行。
// REQ-20260909-010：新增 refine 分区——完善完成后自动转入计划（autoPlanAfterDone，默认 false=手动移入计划）。
// 存储：<dataDir>/tasks/settings.json
//   { version: 1,
//     agents:  { refine: ['zcode','codex'], develop: ['zcode','codex'] },   // 任务启动区可见的执行 Agent
//     models:  { refine: { zcode: { source, model, level }, codex: { source, model, level } },
//                develop: { zcode: { source, model, level }, codex: { source, model, level } } },
//     refine:  { autoPlanAfterDone: false } }                               // 完善流转开关
//     litenvi: { enabled: true|false|null }                                 // V1/V2 模式人工指定值（REQ-20261214-004；null=跟随项目依赖）
//     concurrency: { refine: 1~10, develop: 1~10 }                          // AI 分析 / 开发并发度（REQ-20261216-003；默认 3/3）
//     depDebug: { parentDir: '', deps: { '<库名>': true|false } }            // 依赖库本地调试（REQ-20261216-004；父目录空串=未配置）
// level 缺省值（仅为手动档缺省建议，可改）：完善工作流高智能档（补需求/单说明），开发工作流一般智能档。

import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { i_AtbError, i_writeJsonAtomic } from './core-base.mjs';

const f_TASK_KINDS = ['refine', 'develop'];
const f_TASK_AGENTS = ['zcode', 'codex'];
const f_TASK_LEVELS = ['high', 'medium', 'low'];
const f_TASK_LEVEL_LABEL = { high: '高', medium: '中', low: '低' };


// REQ-20260909-005：子代理模型来源（默认 follow——与主调度会话一致；manual——显式覆盖）
const f_TASK_MODEL_SOURCES = ['follow', 'manual'];
const f_TASK_SOURCE_LABEL = { follow: '跟随主调度会话', manual: '手动指定' };
const f_defaultLevelOf = (kind) => (kind === 'refine' ? 'high' : 'medium');

// REQ-20260909-005：跟随主调度会话的提示词指令行（批量开发 / 批量完善共用同一口径）。
// REQ-20260909-011：措辞通用化——不再点名具体执行端参数（如 codex exec 的 --model /
// model_reasoning_effort），也不指向设置「批量任务」静态值（按 Agent 的模型配置已随本需求移除）；
// 语义不变：能显式指定的执行端显式传入与会话一致的值，不能的不另行指定、默认继承主会话配置。
export const i_FOLLOW_SESSION_PROMPT_LINE =
  '子代理模型与智能/推理档位：跟随主调度会话——启动每个子代理时，其模型与智能/推理档位必须与当前主调度会话保持一致：'
  + '执行端支持显式指定时显式传入与会话一致的值，'
  + '不支持的执行端不另行指定、依赖子代理默认继承主会话配置；'
  + '不得改用其他静态值，也不得落到与主会话不同的默认档。';

// BUG-20260909-017：存量完善批次账本冻结的 REQ-20260908-020 时代固定模型行展示归一——
// 读到整行「子代理模型配置：…（来自设置「批量任务」，启动子代理时按此传递）。」时替换为
// FOLLOW_SESSION_PROMPT_LINE，其余行逐字不动。仅作用于展示/回显层，调用方不回写账本（历史原样保留）。
const LEGACY_MODEL_LINE_RE = /^子代理模型配置：.*来自设置「批量任务」.*$/;


// BUG-20260910-008：批量完善提示词「条目状态约束」两态文案——生成层（refine-store 的
// buildRefinePrompt / buildRefineWorkerPrompt）与展示归一层（normalizePromptForDisplay）共用唯一
// 事实源；常量定义在本模块（refine-store 依赖 task-settings，反向定义会环引）。
// - OFF 态（refine.autoPlanAfterDone=false，默认）＝REQ-20260908-020 原约束行，逐字保留（零回归）；
// - ON 态（开启「完善完成后自动转入计划」）＝REQ-20260909-010 系统流转（done 回执核验通过后由系统
//   自动 accepted → planned，非 Agent 操作）被提示词承认并告知：看到「已自动转入计划」或条目变为
//   planned 均属预期系统行为，Agent（主调度与子代理）不得据此暂停/中止/等待人工确认；Agent 自身
//   纪律不放宽（不改 status.json、不执行 atb status——state-guard 拦截规则不变）。
// ON 段整段替换 OFF 行（首行文案与 OFF 行不同，形态互不为前缀，归一双向无歧义）。
export const i_REFINE_SCHEDULER_KEEP_ACCEPTED_LINE = '硬性约束：条目全程保持 accepted（已接受）；不要修改业务源码；不要修改条目 status.json；';
export const i_REFINE_SCHEDULER_AUTO_PLAN_LINES = [
  '硬性约束：完善期间条目保持 accepted（已接受）；不要修改业务源码；不要修改条目 status.json；',
  // REQ-20260913-003：「本批」→「本轮」（去批次概念；存量冻结的「本批已开启」由归一层统一改写）
  '不要执行 atb status（改条目状态仅限人工与系统）；本轮已开启「完善完成后自动转入计划」：',
  '子代理 refine done 回执核验通过后，系统（非 Agent）会自动把条目 accepted → planned（回显「已自动转入计划」）；',
  '看到该输出或条目变为 planned 均属预期系统行为，不要据此暂停、中止或等待人工确认——照常 refine check，',
  'nextAction=continue 时继续派发下一个子代理；',
];

// worker 版互斥行对（OFF = 硬性约束行留在完善子代理提示词；ON = 整段换成自动流转告知——
// 措辞与 scheduler 版同构，作用对象为完善子代理；重建：原定义随误删轮丢失，按消费点
// （f_replaceLineSeq 的锚行机制）与 scheduler 同构恢复）。
const f_REFINE_WORKER_KEEP_ACCEPTED_LINE = '硬性约束：完善期间条目保持 accepted（已接受）；不要修改业务源码；不要修改条目 status.json；';
const f_REFINE_WORKER_AUTO_PLAN_LINES = [
  '硬性约束：完善期间条目保持 accepted（已接受）；不要修改业务源码；不要修改条目 status.json；',
  '不要执行 atb status（改条目状态仅限人工与系统）；本轮已开启「完善完成后自动转入计划」：',
  '你（完善子代理）的 refine done 回执核验通过后，系统（非 Agent）会自动把条目 accepted → planned（回显「已自动转入计划」）；',
  '看到该输出或条目变为 planned 均属预期系统行为，不要据此暂停、中止或等待人工确认——照常 refine check，',
  'nextAction=continue 时继续派发下一个子代理；',
];



// BUG-20260910-011：完善提示词的演示质量门槛与 Bug 分支四行文案——生成层（refine-store 的
// buildRefinePrompt / buildRefineWorkerPrompt）与展示归一层（normalizePromptForDisplay）共用唯一
// 事实源（常量定义在本模块，refine-store 依赖 task-settings，反向定义会环引；沿 REFINE_SCHEDULER_*
// 常量模式）。RFB-20260909-016~022 时代冻结的旧口径（Bug 分支只有「Bug 补现象/复现步骤/期望行为/
// 验收说明。」、约束行演示许可只给需求）由 normalizePromptForDisplay 在展示层归一到本口径（账本不回写）。
export const i_REFINE_UI_DEMO_QUALITY = '单文件 html（内联 CSS/JS）、无外网依赖、无构建步骤、浏览器直接打开可交互，'
  + '覆盖界面布局/交互行为/状态反馈（正常/空/加载/失败等状态切换；深浅色适配可选，ASCII 线框仅作可选补充）';
export const i_REFINE_BUG_DOC_LINES = [
  '   design/test-cases 留待开发阶段；Bug 按问题现象、复现步骤、预期行为三段补全，验收条件归入预期行为——涉及 UI 的 Bug',
  '   （现象为界面问题或修复会改动界面）同样须提供界面展示：界面展示节链接 ./ui-demo.html',
  `   并在条目目录创建 ui-demo.html 可交互演示，质量门槛同需求：${i_REFINE_UI_DEMO_QUALITY}，`,
  '   演示建议对照展示缺陷现象与期望修复后状态（如通过状态切换/开关对比）；',
];
// 旧口径整行（RFB-20260909-016~022 冻结原文；更早批次的更旧形态不逐一归一——领取输出始终携带现行口径）
const LEGACY_REFINE_BUG_DOC_LINE = '   design/test-cases 留待开发阶段；Bug 补现象/复现步骤/期望行为/验收说明。';
const LEGACY_REFINE_DEMO_PERMIT_REQ_ONLY = '不要调用 claim/report、不要写 test-report.md、不要 git commit；只编辑条目目录下 markdown（涉及 UI 的需求可另建约定的 ui-demo.html）。';
// 主调度提示词约束行（演示文件许可覆盖需求与 Bug；worker 提示词为另一形态，留在 refine-store）
export const i_REFINE_DEMO_PERMIT_LINE = '不要调用 claim/report、不要写 test-report.md、不要 git commit；只编辑条目目录下 markdown（涉及 UI 的需求或 Bug 可另建约定的 ui-demo.html）。';

// BUG-20260910-001：存量批次冻结提示词的展示/回显层全量归一——在 BUG-20260909-017 模型行归一之上，
// 补齐 REQ-20260909-011 通用化前的执行端专属残留（覆盖 refine/batches 与 dispatch/batches 存量全量变体）：
// - 点名 codex exec 参数的 REQ-20260909-005 旧跟随行 → 现行 FOLLOW_SESSION_PROMPT_LINE；
// - 完善侧「执行 Agent：zcode/codex。在 … 新建会话…（general-purpose 子 Agent）派发一项，」行 → 删除；
// - 完善侧头行「每轮新启动一个( general-purpose)? 子 Agent，按执行流程完善本批一个[待已]接受条目的文档。」
//   → 现行通用句（其后首个非执行端行为旧命名行时按现行两行拆分，否则单行完整句）；
// - 旧命名行「子(代)会话命名统一为：<批次号>-refine-<序号>…」/「子会话命名统一为：<条目编号>（如 …）…」
//   → 「子代理会话命名统一为：<条目编号>（与主调度会话区分）。」（相邻变体带前半句）；
// - codex 模式「codex 口径：领取/回执命令…」说明行 → 通用说明行；
// - 开发侧 general-purpose 两行段 → 现行「每轮新启动一个子代理…」+「每个子代理只做一项；…」两行；
// - 领取前缀 `--by zcode-refine-` / `--by codex-refine-` → `--by refine-`（前缀仅为会话标识字符串，
//   不影响锁与账本语义——REQ-20260909-011 单一通用前缀同口径）。
// 规则均为冻结提示词的整行精确形态匹配，对现行 buildRefinePrompt / generatePrompt 输出幂等；
// 仅作用于展示/回显层，调用方不回写账本（历史原样保留——沿用 BUG-20260909-017 处置口径）。
const LEGACY_FOLLOW_LINE_PREFIX = '子代理模型与智能/推理档位：跟随主调度会话';
const REFINE_HEAD_SPLIT = '在当前项目的 Agent 会话中执行本提示词：每轮新启动一个子代理，按执行流程完善本批';
const REFINE_HEAD_FULL = '在当前项目的 Agent 会话中执行本提示词：每轮新启动一个子代理，按执行流程完善本批一个已接受条目的文档。';
const REFINE_NAME_WITH_BODY = '一个已接受条目的文档。子代理会话命名统一为：<条目编号>（与主调度会话区分）。';
const REFINE_NAME_ONLY = '子代理会话命名统一为：<条目编号>（与主调度会话区分）。';
const DEV_HEAD_LINE = '每轮新启动一个子代理，按执行规范自行选择本批一个可实施条目，认领、实施、测试并上报。';
const DEV_NAME_LINE = '每个子代理只做一项；子代理会话命名统一为：<条目编号>（与主调度会话区分）。';

const f_isLegacyExecLine = (s) => /^执行 Agent：\S+。/.test(s) && s.includes('派发一项');
const f_isLegacyNameLine = (s) =>
  /^子代理会话命名统一为：.*-refine-<序号>，与主调度会话区分。$/.test(s)
  || /^子会话命名统一为：<条目编号>/.test(s);
const f_isLegacyRefineHead = (s) =>
  /^每轮新启动一个( general-purpose)? ?子 Agent，按执行流程完善本批一个[待已]接受条目的文档。$/.test(s);
const LEGACY_DEV_HEAD = '每轮新启动一个 general-purpose 子 Agent，按执行规范自行选择本批';
const LEGACY_DEV_BODY = '一个可实施条目，认领、实施、测试并上报。每个子 Agent 只做一项。';
const LEGACY_CODEX_NOTE_RE = /^codex 口径：领取\/回执命令在子会话内执行（工作目录用 --dir .* 指定）；$/;

// REQ-20260913-003 去批次概念：现行生成层的头行（批量开发 / 批量完善），与 batch.generatePrompt /
// refine.buildRefinePrompt 的现行输出逐字一致——归一层把存量冻结的旧头行（含「本批」口径）统一
// 归一到这两行；旧头行常量（DEV_HEAD_LINE / REFINE_HEAD_* / REFINE_NAME_*）即旧口径的精确形态。
const DEV_HEAD_NOW = '每轮新启动一个子代理，按执行规范领取当前队列中最早的一个可实施条目，认领、实施、测试并上报。';
const REFINE_HEAD_NOW = '在当前项目的 Agent 会话中执行本提示词：每轮新启动一个子代理，按执行流程完善当前队列中最早的一个已接受条目的文档。';
// REQ-20260913-003：存量冻结提示词的批次行删除规则（整行精确/前缀形态，展示层，账本不回写）——
// 「批次：…」「完善批次：…」行删除；nextBatch 排队接续行删除；「只传…批次标识…」行换现行口径。
const LEGACY_BATCH_LINE_RE = /^(批次|完善批次)：\S+/;
const LEGACY_DEV_SCOPE_LINE = '只传本项目、批次标识与规范路径，不复制本会话的历史实施记录。';
const DEV_SCOPE_LINE_NOW = '只传项目根与规范路径，不复制本会话的历史实施记录。';

// BUG-20260910-008：整行连续序列替换（完善约束段 OFF ⇄ ON 两方向归一共用）——命中 from 数组
// 的完整连续行序列时整段替换为 to，全部出现处均替换；未命中原样返回（幂等）。
function f_replaceLineSeq(lines, from, to) {
  if (!Array.isArray(from) || !from.length || !lines.includes(from[0])) return lines;
  const out = [];
  let i = 0;
  while (i < lines.length) {
    if (i + from.length <= lines.length && from.every((s, k) => lines[i + k] === s)) {
      out.push(...to);
      i += from.length;
      continue;
    }
    out.push(lines[i]);
    i++;
  }
  return out;
}

// 展示/回显层归一。opts.autoPlan（BUG-20260910-008，可选）：
// - true：完善提示词的 OFF 约束行（主调度/worker 两形态，含存量冻结原文）替换为 ON 文案
//   （补「完善完成后自动转入计划」系统流转说明——防严格 Agent 把 accepted → planned 当约束违反而暂停）；
// - false：冻结的 ON 文案归一回 OFF 约束行（实时口径两方向，见 refine-store refineAutoPlanOn 注释）；
// - 缺省/null：不触碰约束行（既有调用形态零回归；开发侧提示词不含完善约束行，传值也无影响）。
export function i_normalizePromptForDisplay(prompt, { autoPlan = null } = {}) {
  if (typeof prompt !== 'string' || !prompt) return prompt;
  // 领取前缀归一（字符串级字面量替换，不碰其余文本）
  let text = prompt.split('--by zcode-refine-').join('--by refine-')
    .split('--by codex-refine-').join('--by refine-')
    // REQ-20260913-003：完善领取前缀去批次尾号（refine-<批次尾号>-<序号> → refine-<序号>）
    .split('--by refine-<批次尾号>-<序号>').join('--by refine-<序号>');
  // REQ-20260913-003：核对入口去批次标识——「批次摘要入口」前缀换「调度核对入口」，
  // `--batch <id>` 实参整体移除（含前导空格）；对新版生成输出幂等（新版不含这些形态）。
  if (text.includes('批次')) {
    text = text.split('批次摘要入口：').join('调度核对入口：')
      .replace(/ ?--batch \S+/g, '');
  }
  const lines = text.split('\n');
  let out = [];
  let lastPushed = null;
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i].trim();
    if (LEGACY_MODEL_LINE_RE.test(s)) { out.push(i_FOLLOW_SESSION_PROMPT_LINE); lastPushed = i_FOLLOW_SESSION_PROMPT_LINE; continue; }
    if (s.startsWith(LEGACY_FOLLOW_LINE_PREFIX) && s !== i_FOLLOW_SESSION_PROMPT_LINE) { out.push(i_FOLLOW_SESSION_PROMPT_LINE); lastPushed = i_FOLLOW_SESSION_PROMPT_LINE; continue; }
    if (f_isLegacyExecLine(s)) continue; // 执行端行删除
    // REQ-20260913-003：批次行与排队接续说明行删除（展示层，账本不回写）
    if (LEGACY_BATCH_LINE_RE.test(s)) continue;
    if (s.includes('nextBatch')) continue;
    if (s === LEGACY_DEV_SCOPE_LINE) { out.push(DEV_SCOPE_LINE_NOW); lastPushed = DEV_SCOPE_LINE_NOW; continue; }
    if (LEGACY_CODEX_NOTE_RE.test(s)) {
      out.push('领取/回执命令在子代理会话内执行（工作目录用 --dir 指定）。');
      lastPushed = out[out.length - 1];
      continue;
    }
    if (s === LEGACY_DEV_HEAD && (lines[i + 1] || '').trim() === LEGACY_DEV_BODY) {
      out.push(DEV_HEAD_LINE, DEV_NAME_LINE);
      lastPushed = DEV_NAME_LINE;
      i++; // 消费合并的第二行
      continue;
    }
    if (f_isLegacyRefineHead(s)) {
      // 其后首个非执行端行是旧命名行 → 按现行两行拆分（第二行由命名行规则输出）；否则单行完整句
      let j = i + 1;
      while (j < lines.length && f_isLegacyExecLine(lines[j].trim())) j++;
      const adjacentRename = j < lines.length && f_isLegacyNameLine(lines[j].trim());
      out.push(adjacentRename ? REFINE_HEAD_SPLIT : REFINE_HEAD_FULL);
      lastPushed = out[out.length - 1];
      continue;
    }
    if (f_isLegacyNameLine(s)) {
      const line = lastPushed === REFINE_HEAD_SPLIT ? REFINE_NAME_WITH_BODY : REFINE_NAME_ONLY;
      out.push(line);
      lastPushed = line;
      continue;
    }
    out.push(lines[i]);
    lastPushed = lines[i];
  }
  // BUG-20260910-011：存量长跑批次冻结提示词的 Bug 演示口径归一（展示层，账本不回写）——
  // RFB-20260909-016~022 时代 Bug 分支未含界面展示要求、约束行演示许可只给需求；
  // 归一到现行口径（与生成层共用常量，见 REFINE_BUG_DOC_LINES / REFINE_DEMO_PERMIT_LINE），
  // 对现行生成输出幂等。
  out = f_replaceLineSeq(out, [LEGACY_REFINE_BUG_DOC_LINE], i_REFINE_BUG_DOC_LINES);
  out = f_replaceLineSeq(out, [LEGACY_REFINE_DEMO_PERMIT_REQ_ONLY], [i_REFINE_DEMO_PERMIT_LINE]);
  // REQ-20260913-003：头行归一到现行「当前队列中最早」口径（两行拆分形态与单行旧句均收敛；
  // 对现行生成输出幂等——现行输出即 DEV_HEAD_NOW / REFINE_HEAD_NOW，不再命中旧序列）
  out = f_replaceLineSeq(out, [DEV_HEAD_LINE], [DEV_HEAD_NOW]);
  out = f_replaceLineSeq(out, [REFINE_HEAD_FULL], [REFINE_HEAD_NOW]);
  out = f_replaceLineSeq(out, [REFINE_HEAD_SPLIT, REFINE_NAME_WITH_BODY], [REFINE_HEAD_NOW]);
  // REQ-20260913-003：措辞级收尾（旧头行归一后仍可能残留的批次量词）——「批次调度员」与
  // 存量冻结的「批量开发调度员 / 批量完善调度员」（REQ-20260913-005 改名前口径）统一归一为
  // 「AI 开发调度员 / AI 分析调度员」、「批次计数」→「本轮计数」、「本批」→「本轮」（含 AUTO_PLAN
  // 约束段的「本批已开启」，与 REFINE_SCHEDULER_AUTO_PLAN_LINES 现行「本轮已开启」措辞对齐，使下方
  // 开关分态整段替换仍可命中）。对新版生成输出幂等（新版不含这些措辞）。
  if (out.some((l) => l.includes('批'))) {
    out = out.join('\n')
      .split('批次调度员').join('AI 开发调度员')
      .split('批量开发调度员').join('AI 开发调度员')
      .split('批量完善调度员').join('AI 分析调度员')
      .split('批次计数').join('本轮计数')
      .split('本批').join('本轮')
      .split('\n');
  }
  // BUG-20260910-008：完善约束段按开关分态归一（其余规则之上最后套用；对现行生成输出幂等）。
  // REQ-20261216-011 SPEC-06：调度员 ON 段首行（i_REFINE_SCHEDULER_AUTO_PLAN_LINES[0]）与 worker
  // OFF 约束行文本完全相同，「先展开调度员段、再按 worker OFF 单行规则命中」会把同一段展开两遍
  //（约束段 5 行膨胀成 9 行、混入 worker 口径「你（完善子代理）的 refine done…」）。改为
  // 「先把手头 ON 段折叠回 OFF、再按命中形态各展开一次」：生成层新输出（autoPlan 开启时已含
  // 调度员 ON 段）与冻结账本（OFF / ON 两形态）对本分支均幂等；worker OFF 冻结账本的既有归一
  // 用途不变（worker 单行展开只在折叠后无调度员段文本时命中）。
  if (autoPlan === true) {
    out = f_replaceLineSeq(out, i_REFINE_SCHEDULER_AUTO_PLAN_LINES, [i_REFINE_SCHEDULER_KEEP_ACCEPTED_LINE]);
    out = f_replaceLineSeq(out, f_REFINE_WORKER_AUTO_PLAN_LINES, [f_REFINE_WORKER_KEEP_ACCEPTED_LINE]);
    out = f_replaceLineSeq(out, [f_REFINE_WORKER_KEEP_ACCEPTED_LINE], f_REFINE_WORKER_AUTO_PLAN_LINES);
    out = f_replaceLineSeq(out, [i_REFINE_SCHEDULER_KEEP_ACCEPTED_LINE], i_REFINE_SCHEDULER_AUTO_PLAN_LINES);
  } else if (autoPlan === false) {
    out = f_replaceLineSeq(out, i_REFINE_SCHEDULER_AUTO_PLAN_LINES, [i_REFINE_SCHEDULER_KEEP_ACCEPTED_LINE]);
    out = f_replaceLineSeq(out, f_REFINE_WORKER_AUTO_PLAN_LINES, [f_REFINE_WORKER_KEEP_ACCEPTED_LINE]);
  }
  return out.join('\n');
}

const MODEL_ID_MAX_CHARS = 120;

function f_taskSettingsPath(dataDir) {
  return path.join(dataDir, 'runtime', 'tasks', 'settings.json');
}

// REQ-20261007-001：项目代码质量与开发测试规范设置（三组独立开关，默认关闭、严格布尔）。
//   quality.enforceChangedBranch100 —— 项目分支覆盖率 100% 门槛（只控本次变更门槛，不联动其他）。
//   developmentTesting.subcutaneousTdd / .meit —— 皮下 TDD 与 MEIT 两个项目级开关；
//   MEIT 首期仅 Node.js（stack 固定 'node-js'），库来源 local / github，关闭允许空地址草稿。
const MEIT_STACKS = ['node-js'];
const MOCK_LIBRARY_SOURCES = ['local', 'github'];
const MOCK_LIBRARY_FIELD_MAX = { name: 120, location: 500, revision: 200 };

function f_defaultDevelopmentTesting() {
  return {
    subcutaneousTdd: { enabled: false },
    meit: {
      enabled: false,
      stack: 'node-js',
      library: { name: 'litenvi-node', source: 'local', location: '', revision: '' },
    },
  };
}

const f_cloneDevelopmentTesting = (dt) => JSON.parse(JSON.stringify(dt));

// REQ-20261203-001 测试运行器分区（testing）：自动推断不出测试位置时，按项目声明执行复验。
//   testing: { testDirs: ['Tests/AppTests', ...],          // 测试目录（仓库根相对路径，收口分组与复验范围共用）
//              swiftTargets: ['AppTests', ...],            // Swift 测试 target（数组） }
// REQ-20261216-009：tsTestCommand（TypeScript 测试命令，字符串，如 `node --import tsx --test`）——
// .ts 用例运行器的显式声明，优先于清单推断（package.json 声明 tsx → 默认形态）；留空 = 清除声明、
// 跟随推断。
// REQ-20261218-001：pythonCommand 随「删除 Python 命令配置」整体移除——归一读不再收该字段，
// 存量旧值在下一次保存时自然清除（不需要迁移）；scheme / destination 无读取方，界面不再显示，
// 已保存的值原样保留并在归一读中按原键返回（保存过该键才收录，未保存过键不出现——隐藏字段
// 保値；缺省分区不含这两键）。
const TESTING_FIELD_MAX = { scheme: 120, destination: 200, tsTestCommand: 200 };
const TESTING_LIST_MAX = 50;

function f_defaultTesting() {
  return { testDirs: [], swiftTargets: [], tsTestCommand: '' };
}

// 列表字段归一：只保留非空字符串并去首尾空白，截断到上限。
function f_normalizeStringList(list) {
  return Array.isArray(list)
    ? list.filter((d) => typeof d === 'string' && d.trim()).map((d) => d.trim()).slice(0, TESTING_LIST_MAX)
    : [];
}

// 宽松读归一：非法 / 缺失形态回落默认（与 agents / refine 读取口径一致）；testDirs /
// swiftTargets 是字符串数组，其余字符串字段截断到上限。scheme / destination 为隐藏保留字段
//（REQ-20261218-001）：归一形态只按原文收录——保存过该键（含显式空串）时键与值原样返回，
// 从未保存时键不出现在归一形态里（缺省分区不含这两键，保存分区外的隐藏值原样保留）。
function f_normalizeTesting(saved) {
  const out = f_defaultTesting();
  const t = saved && typeof saved.testing === 'object' && !Array.isArray(saved.testing) ? saved.testing : null;
  if (!t) return out;
  out.testDirs = f_normalizeStringList(t.testDirs);
  out.swiftTargets = f_normalizeStringList(t.swiftTargets);
  for (const [field, max] of Object.entries(TESTING_FIELD_MAX)) {
    if (typeof t[field] !== 'string') continue;
    const value = t[field].trim();
    if (value || field === 'scheme' || field === 'destination') out[field] = value.slice(0, max);
  }
  return out;
}

// REQ-20261210-013 定时发布分区（scheduledRelease）：{ enabled: boolean, intervalWeeks: 1|2|3|4 }。
// 缺省启用、每 1 周（存量用户从未保存过本分区按缺省处理——SC-1）；周期以周为维度、最长 4 周，
// 触发时刻固定为每周六 09:00（看板所在机器当地时间），不作为配置项。
const f_SCHEDULE_WEEKS = [1, 2, 3, 4];

function f_defaultScheduledRelease() {
  return { enabled: true, intervalWeeks: 1 };
}

// 宽松读归一：非法 / 缺失形态回落启用与每 1 周（与 agents / refine 读取口径一致）。
function f_normalizeScheduledRelease(saved) {
  const out = f_defaultScheduledRelease();
  const s = saved && typeof saved.scheduledRelease === 'object' && !Array.isArray(saved.scheduledRelease)
    ? saved.scheduledRelease
    : null;
  if (!s) return out;
  if (typeof s.enabled === 'boolean') out.enabled = s.enabled;
  if (f_SCHEDULE_WEEKS.includes(s.intervalWeeks)) out.intervalWeeks = s.intervalWeeks;
  return out;
}

// REQ-20261214-004 litenvi 模式分区（V1 / V2 模式开关）：{ enabled: boolean|null }。
// enabled 是人工指定值：true=V2（litenvi 测试驱动）、false=V1（仅文档完善）、null=跟随项目依赖
//（清单推导，从未人工指定也是 null）。只持久化 enabled；当前生效模式（mode）与来源（source）
// 由清单推导现算（见 litenvi-policy 的分区视图），不落盘。
function f_defaultLitenvi() {
  return { enabled: null };
}

// 宽松读归一：只认严格布尔；null / 缺失 / 非法形态一律回落「跟随项目依赖」（null）。
function f_normalizeLitenvi(saved) {
  const out = f_defaultLitenvi();
  const lit = saved && typeof saved.litenvi === 'object' && !Array.isArray(saved.litenvi) ? saved.litenvi : null;
  if (lit && (lit.enabled === true || lit.enabled === false)) out.enabled = lit.enabled;
  return out;
}

// litenvi 保存（REQ-20261214-004）：分区缺省时保値；enabled 必须是布尔或 null（null=清除人工
// 指定、回到跟随依赖），其他值整体拒绝（不产生半截配置，其他分区不受影响）。
function f_applyLitenviPatch(cur, patchLitenvi) {
  if (!patchLitenvi || typeof patchLitenvi !== 'object' || Array.isArray(patchLitenvi)) {
    throw new i_AtbError('litenvi 必须是对象（{ enabled: true|false|null }）');
  }
  if (patchLitenvi.enabled === undefined) return; // 分区缺省：保値
  if (patchLitenvi.enabled !== null && typeof patchLitenvi.enabled !== 'boolean') {
    throw new i_AtbError(`litenvi.enabled 必须是布尔值或 null（true=V2、false=V1、null=跟随项目依赖），得到：${JSON.stringify(patchLitenvi.enabled)}`);
  }
  cur.litenvi = { enabled: patchLitenvi.enabled };
}

// REQ-20261216-003 并发度分区（concurrency）：{ refine: 1~10, develop: 1~10 }，默认 3/3——
// AI 分析（refine loop 在途子代理上限）与 AI 开发（开发 loop 并发位上限）两路并发度。
// 读取侧缺省透出 3/3；开发侧「未保存时沿用旧派发设置 codex.devConcurrency」的回退链在
// i_devConcurrency（core-base）按原文文件实现——本分区的归一读只服务展示与保存合并，
// 因此保存时缺省形态不回写（见 i_saveTaskSettings 的按需落盘），避免「未保存」被无关
// 分区保存升格为「已保存缺省」，悄悄丢掉回退链。
function f_defaultConcurrency() {
  return { refine: 3, develop: 3 };
}

// REQ-20261216-004 依赖库调试分区（depDebug）：{ parentDir: '<三方库父目录，空串=未配置>',
// deps: { '<库名>': true|false } }——deps 只记各库调试开关，缺键＝从未操作过＝关闭；
// 关闭保留 false 记录。开发目录识别结果现算不落盘（识别逻辑在 dep-debug.mjs）。
function f_defaultDepDebug() {
  return { parentDir: '', deps: {} };
}

// 宽松读归一：分区整体合法（parentDir 是字符串、deps 是「库名→布尔」对象）才采信；从未保存
// 与损坏形态（任一子键非法，如 parentDir 非字符串、deps 值非布尔）都按缺省透出、不报错。
function f_normalizeDepDebug(saved) {
  const out = f_defaultDepDebug();
  const d = saved && typeof saved.depDebug === 'object' && !Array.isArray(saved.depDebug) ? saved.depDebug : null;
  if (!d) return out;
  const depsOk = d.deps !== undefined
    && d.deps !== null && typeof d.deps === 'object' && !Array.isArray(d.deps)
    && Object.values(d.deps).every((v) => typeof v === 'boolean');
  if (typeof d.parentDir !== 'string' || !depsOk) return out;
  out.parentDir = d.parentDir;
  out.deps = { ...d.deps };
  return out;
}

// 原文文件里是否已有 depDebug 分区（对象形态，含损坏值也算「保存过」）——与 concurrency 同口径：
// 归一读无法区分「已保存缺省」与「从未保存」，按原文判定是否随无关保存保値。
function f_rawHasDepDebug(dataDir) {
  try {
    const saved = JSON.parse(fs.readFileSync(f_taskSettingsPath(dataDir), 'utf8'));
    return Boolean(saved && typeof saved.depDebug === 'object' && !Array.isArray(saved.depDebug));
  } catch {
    return false; // 文件缺失或 JSON 损坏：按未保存处理
  }
}

// depDebug 保存（REQ-20261216-004）：子键可局部提交（缺省保値）；parentDir 必须是字符串
//（显式空串视为清除）、deps 必须是「库名→布尔」对象（按库合并），任一非法时整体拒绝
//（不产生半截配置，其他分区不受影响）。
function f_applyDepDebugPatch(cur, patchDepDebug) {
  if (!patchDepDebug || typeof patchDepDebug !== 'object' || Array.isArray(patchDepDebug)) {
    throw new i_AtbError('depDebug 必须是对象（{ parentDir?, deps? }）');
  }
  if (patchDepDebug.parentDir !== undefined) {
    if (typeof patchDepDebug.parentDir !== 'string') {
      throw new i_AtbError(`depDebug.parentDir 必须是字符串（三方库父目录，空串=未配置），得到：${JSON.stringify(patchDepDebug.parentDir)}`);
    }
    cur.depDebug.parentDir = patchDepDebug.parentDir.trim();
  }
  if (patchDepDebug.deps !== undefined) {
    if (!patchDepDebug.deps || typeof patchDepDebug.deps !== 'object' || Array.isArray(patchDepDebug.deps)
      || !Object.values(patchDepDebug.deps).every((v) => typeof v === 'boolean')) {
      throw new i_AtbError(`depDebug.deps 必须是「库名→布尔」对象（各库调试开关），得到：${JSON.stringify(patchDepDebug.deps)}`);
    }
    cur.depDebug.deps = { ...cur.depDebug.deps, ...patchDepDebug.deps };
  }
}

// 宽松读归一：只认 1～10 的整数；缺失 / 损坏形态（字符串、小数、0、99 等）一律回默认 3，
// 不透出脏值、不报错（与 agents / refine 等分区读取口径一致）。
function f_normalizeConcurrency(saved) {
  const out = f_defaultConcurrency();
  const c = saved && typeof saved.concurrency === 'object' && !Array.isArray(saved.concurrency) ? saved.concurrency : null;
  if (!c) return out;
  for (const key of ['refine', 'develop']) {
    const v = c[key];
    if (Number.isInteger(v) && v >= 1 && v <= 10) out[key] = v;
  }
  return out;
}

// 原文文件里是否已有 concurrency 分区（对象形态，含损坏值也算「保存过」）。
// 归一读无法区分「已保存缺省 3」与「从未保存」，这里按原文判定是否随保存保値。
function f_rawHasConcurrency(dataDir) {
  try {
    const saved = JSON.parse(fs.readFileSync(f_taskSettingsPath(dataDir), 'utf8'));
    return Boolean(saved && typeof saved.concurrency === 'object' && !Array.isArray(saved.concurrency));
  } catch {
    return false; // 文件缺失或 JSON 损坏：按未保存处理
  }
}

// concurrency 保存（REQ-20261216-003）：子键可局部提交（缺省保値——只提交一路时另一路保値，
// 不回退默认）；任一路的值不是 1～10 的整数（含小数、字符串、0、11 等非法形态）时整体拒绝
//（不产生半截配置，既有分区不受影响）。
function f_applyConcurrencyPatch(cur, patchConcurrency) {
  if (!patchConcurrency || typeof patchConcurrency !== 'object' || Array.isArray(patchConcurrency)) {
    throw new i_AtbError('concurrency 必须是对象（{ refine?, develop? }）');
  }
  for (const key of ['refine', 'develop']) {
    if (patchConcurrency[key] === undefined) continue;
    const v = patchConcurrency[key];
    if (!Number.isInteger(v) || v < 1 || v > 10) {
      throw new i_AtbError(`concurrency.${key} 必须是 1～10 的整数（AI 并发度，默认 3），得到：${JSON.stringify(v)}`);
    }
    cur.concurrency[key] = v;
  }
}

// scheduledRelease 保存（REQ-20261210-013）：子键可局部提交（缺省保値）；enabled 必须布尔、
// intervalWeeks 必须是 1～4 的整数（周期以周为维度，最长 4 周）；非法值整体拒绝（不产生半截
// 配置，既有分区不受影响——SC-11）。
function f_applyScheduledReleasePatch(cur, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new i_AtbError('scheduledRelease 必须是对象');
  if (patch.enabled !== undefined) {
    if (typeof patch.enabled !== 'boolean') {
      throw new i_AtbError(`scheduledRelease.enabled 必须是布尔值（定时发布启用开关），得到：${JSON.stringify(patch.enabled)}`);
    }
    cur.scheduledRelease.enabled = patch.enabled;
  }
  if (patch.intervalWeeks !== undefined) {
    const weeks = patch.intervalWeeks;
    if (!Number.isInteger(weeks) || !f_SCHEDULE_WEEKS.includes(weeks)) {
      throw new i_AtbError(`scheduledRelease.intervalWeeks 必须是 1～4 的整数周数（发布周期以周为维度，最长 4 周），得到：${JSON.stringify(weeks)}`);
    }
    cur.scheduledRelease.intervalWeeks = weeks;
  }
}

// testing 保存（REQ-20261203-001）：子键可局部提交（缺省保値）；testDirs / swiftTargets 必须是
// 字符串数组，其余字段必须是字符串（显式空串视为清除）；非法值整体拒绝（不产生半截配置）。
function f_applyTestingPatch(cur, patchTesting) {
  if (!patchTesting || typeof patchTesting !== 'object' || Array.isArray(patchTesting)) {
    throw new i_AtbError('testing 必须是对象');
  }
  const merged = { ...f_defaultTesting(), ...(cur.testing || {}) };
  for (const field of ['testDirs', 'swiftTargets']) {
    if (patchTesting[field] === undefined) continue;
    if (!Array.isArray(patchTesting[field])) throw new i_AtbError(`testing.${field} 必须是字符串数组，得到：${JSON.stringify(patchTesting[field])}`);
    const bad = patchTesting[field].filter((d) => typeof d !== 'string');
    if (bad.length) throw new i_AtbError(`testing.${field} 只能包含字符串，得到：${JSON.stringify(bad)}`);
    merged[field] = f_normalizeStringList(patchTesting[field]);
  }
  for (const field of Object.keys(TESTING_FIELD_MAX)) {
    if (patchTesting[field] === undefined) continue;
    if (typeof patchTesting[field] !== 'string') {
      throw new i_AtbError(`testing.${field} 必须是字符串，得到：${JSON.stringify(patchTesting[field])}`);
    }
    const value = patchTesting[field].trim();
    if ([...value].length > TESTING_FIELD_MAX[field]) {
      throw new i_AtbError(`testing.${field} 不能超过 ${TESTING_FIELD_MAX[field]} 字符`);
    }
    merged[field] = value;
  }
  cur.testing = f_normalizeTesting({ testing: merged });
}

// 宽松读归一：非法/缺失形态一律回落关闭与默认（与 agents/models/refine 读取口径一致）。
function f_normalizeDevelopmentTesting(saved) {
  const out = f_defaultDevelopmentTesting();
  const dt = saved && typeof saved.developmentTesting === 'object' ? saved.developmentTesting : null;
  if (!dt) return out;
  if (dt.subcutaneousTdd && typeof dt.subcutaneousTdd === 'object' && dt.subcutaneousTdd.enabled === true) {
    out.subcutaneousTdd.enabled = true;
  }
  const meit = dt.meit && typeof dt.meit === 'object' ? dt.meit : null;
  if (!meit) return out;
  if (meit.enabled === true) out.meit.enabled = true;
  if (meit.stack === 'node-js') out.meit.stack = meit.stack;
  const lib = meit.library && typeof meit.library === 'object' ? meit.library : null;
  if (!lib) return out;
  if (typeof lib.name === 'string' && lib.name.trim()) out.meit.library.name = lib.name.trim().slice(0, MOCK_LIBRARY_FIELD_MAX.name);
  if (MOCK_LIBRARY_SOURCES.includes(lib.source)) out.meit.library.source = lib.source;
  if (typeof lib.location === 'string' && lib.location.trim()) out.meit.library.location = lib.location.trim().slice(0, MOCK_LIBRARY_FIELD_MAX.location);
  if (typeof lib.revision === 'string' && lib.revision.trim()) out.meit.library.revision = lib.revision.trim().slice(0, MOCK_LIBRARY_FIELD_MAX.revision);
  return out;
}

// quality 保存（REQ-20261007-001）：必须 { enforceChangedBranch100: boolean }——非法值整体拒绝。
function f_applyQualityPatch(cur, patchQuality) {
  if (!patchQuality || typeof patchQuality !== 'object') throw new i_AtbError('quality 必须是对象');
  if (typeof patchQuality.enforceChangedBranch100 !== 'boolean') {
    throw new i_AtbError(`quality.enforceChangedBranch100 必须是布尔值（项目分支覆盖率 100% 开关），得到：${JSON.stringify(patchQuality.enforceChangedBranch100)}`);
  }
  cur.quality.enforceChangedBranch100 = patchQuality.enforceChangedBranch100;
}

// developmentTesting 保存（REQ-20261007-001）：子键可局部提交（缺省保値），布尔字段严格校验，
// MEIT 开启必须有库地址与可复现版本信息；非法值整体拒绝（不产生半截配置）。
function f_applyDevelopmentTestingPatch(cur, patchDt) {
  if (!patchDt || typeof patchDt !== 'object') throw new i_AtbError('developmentTesting 必须是对象');
  const next = f_cloneDevelopmentTesting(cur.developmentTesting);
  if (patchDt.subcutaneousTdd !== undefined) {
    const st = patchDt.subcutaneousTdd;
    if (!st || typeof st !== 'object') throw new i_AtbError('developmentTesting.subcutaneousTdd 必须是对象');
    if (typeof st.enabled !== 'boolean') {
      throw new i_AtbError(`developmentTesting.subcutaneousTdd.enabled 必须是布尔值，得到：${JSON.stringify(st.enabled)}`);
    }
    next.subcutaneousTdd.enabled = st.enabled;
  }
  if (patchDt.meit !== undefined) {
    const meit = patchDt.meit;
    if (!meit || typeof meit !== 'object') throw new i_AtbError('developmentTesting.meit 必须是对象');
    if (meit.enabled !== undefined) {
      if (typeof meit.enabled !== 'boolean') {
        throw new i_AtbError(`developmentTesting.meit.enabled 必须是布尔值，得到：${JSON.stringify(meit.enabled)}`);
      }
      next.meit.enabled = meit.enabled;
    }
    if (meit.stack !== undefined) {
      if (!MEIT_STACKS.includes(meit.stack)) {
        throw new i_AtbError(`developmentTesting.meit.stack 技术栈非法：${meit.stack}（首期仅支持 ${MEIT_STACKS.join(' / ')}）`);
      }
      next.meit.stack = meit.stack;
    }
    if (meit.library !== undefined) {
      const lib = meit.library;
      if (!lib || typeof lib !== 'object') throw new i_AtbError('developmentTesting.meit.library 必须是对象');
      for (const [field, max] of Object.entries(MOCK_LIBRARY_FIELD_MAX)) {
        if (lib[field] === undefined) continue;
        if (typeof lib[field] !== 'string') throw new i_AtbError(`developmentTesting.meit.library.${field} 必须是字符串`);
        const value = lib[field].trim();
        if ([...value].length > max) throw new i_AtbError(`developmentTesting.meit.library.${field} 不能超过 ${max} 字符`);
        next.meit.library[field] = value;
      }
      if (lib.source !== undefined && !MOCK_LIBRARY_SOURCES.includes(lib.source)) {
        throw new i_AtbError(`developmentTesting.meit.library.source 来源非法：${lib.source}（只能是 ${MOCK_LIBRARY_SOURCES.join(' / ')}）`);
      }
    }
  }
  if (next.meit.enabled === true && (!next.meit.library.location || !next.meit.library.revision)) {
    throw new i_AtbError('MEIT 开启必须提供 Mock 库地址（library.location）与可复现版本信息（library.revision）');
  }
  cur.developmentTesting = next;
}

function f_defaultSettings() {
  const models = {};
  for (const kind of f_TASK_KINDS) {
    models[kind] = {};
    for (const agent of f_TASK_AGENTS) {
      models[kind][agent] = { source: 'follow', model: '', level: f_defaultLevelOf(kind) };
    }
  }
  return {
    version: 1,
    agents: { refine: [...f_TASK_AGENTS], develop: [...f_TASK_AGENTS] },
    models,
    // REQ-20260909-010：完善完成后自动转入计划——默认关闭（= 手动移入计划，保持现状）
    refine: { autoPlanAfterDone: false },
    // REQ-20261007-001：三组独立开关默认全关（口径见 defaultDevelopmentTesting / applyQualityPatch）
    quality: { enforceChangedBranch100: false },
    developmentTesting: f_defaultDevelopmentTesting(),
    // REQ-20261203-001：测试运行器分区默认形态（未配置时 testDirs / swiftTargets 为空；
    // REQ-20261218-001 起 pythonCommand 字段移除，复验按「没有对应运行器」跳过 .py）
    testing: f_defaultTesting(),
    // REQ-20261210-013：定时发布分区默认形态——启用、每 1 周（设置分区缺省按 enabled: true、
    // intervalWeeks: 1 处理；触发时刻固定周六 09:00 当地时间，不作为配置项）
    scheduledRelease: f_defaultScheduledRelease(),
    // REQ-20261214-004：V1 / V2 模式分区默认形态——从未人工指定（null=跟随项目依赖推导）
    litenvi: f_defaultLitenvi(),
    // REQ-20261216-003：并发度分区默认形态——两路均 3（1～10；读取归一详见 f_normalizeConcurrency）
    concurrency: f_defaultConcurrency(),
    // REQ-20261216-004：依赖库调试分区默认形态——父目录未配置、各库开关全关
    depDebug: f_defaultDepDebug(),
  };
}

// 读取（缺省合并默认值；存量字段缺失回退默认，不整体覆盖）
// REQ-20260908-026：全部隐藏是合法持久态（启动区据此禁用并提示），空列表不再回退全量
export function i_loadTaskSettings(dataDir) {
  const def = f_defaultSettings();
  let saved = null;
  try {
    saved = JSON.parse(fs.readFileSync(f_taskSettingsPath(dataDir), 'utf8'));
  } catch {
    saved = null; // 设置未初始化或文件损坏：按默认设置处理
  }
  if (!saved || typeof saved !== 'object') return def;
  const out = def;
  if (saved.agents && typeof saved.agents === 'object') {
    for (const kind of f_TASK_KINDS) {
      const list = saved.agents[kind];
      if (Array.isArray(list)) {
        out.agents[kind] = f_TASK_AGENTS.filter((a) => list.includes(a));
      }
    }
  }
  if (saved.models && typeof saved.models === 'object') {
    for (const kind of f_TASK_KINDS) {
      const km = saved.models[kind];
      if (!km || typeof km !== 'object') continue;
      for (const agent of f_TASK_AGENTS) {
        const m = km[agent];
        if (!m || typeof m !== 'object') continue;
        const hasSource = f_TASK_MODEL_SOURCES.includes(m.source);
        // REQ-20260909-005 迁移：存量无 source 字段时按值判定——model 非空或档位偏离该类缺省
        // 即视为手工配置痕迹 → manual（值原样保留）；缺省形态与「从未保存」在存储上不可区分
        //（REQ-20260909-001 起 agents-only 保存同样写入缺省形态），一律落新默认 follow。
        if (typeof m.model === 'string' && m.model.trim()) out.models[kind][agent].model = m.model.trim().slice(0, MODEL_ID_MAX_CHARS);
        if (f_TASK_LEVELS.includes(m.level)) out.models[kind][agent].level = m.level;
        if (hasSource) out.models[kind][agent].source = m.source;
        else out.models[kind][agent].source = (out.models[kind][agent].model || out.models[kind][agent].level !== f_defaultLevelOf(kind)) ? 'manual' : 'follow';
      }
    }
  }
  // REQ-20260909-010：完善流转开关——宽松读（仅严格 true 视为开启），存量缺字段按默认关闭回退
  if (saved.refine && typeof saved.refine === 'object' && saved.refine.autoPlanAfterDone === true) {
    out.refine.autoPlanAfterDone = true;
  }
  // REQ-20261007-001：quality 同口径宽松读（仅严格 true 视为开启）；developmentTesting 归一读
  if (saved.quality && typeof saved.quality === 'object' && saved.quality.enforceChangedBranch100 === true) {
    out.quality.enforceChangedBranch100 = true;
  }
  out.developmentTesting = f_normalizeDevelopmentTesting(saved);
  // REQ-20261203-001：testing 分区归一读（未知形态回默认；声明目录供收口分组与复验消费）
  out.testing = f_normalizeTesting(saved);
  // REQ-20261210-013：定时发布分区归一读（未知形态回默认启用 / 每 1 周——SC-1 缺省口径）
  out.scheduledRelease = f_normalizeScheduledRelease(saved);
  // REQ-20261214-004：V1 / V2 模式分区归一读（人工指定值；null / 非法形态回「跟随项目依赖」。
  // 注意：这里的 litenvi 是本单新语义——只存人工指定值 enabled，与 REQ-20261031-001 时代
  // 按清单推导的旧 litenvi 开关无关；mode / source 由清单推导在 API 层现算，不落盘）
  out.litenvi = f_normalizeLitenvi(saved);
  // REQ-20261216-003：并发度分区归一读（未保存 / 损坏形态按默认 3/3 透出；开发侧「未保存时
  // 沿用旧派发设置」的生效值回退链在 i_devConcurrency 按原文实现，这里只管展示与保存合并）
  out.concurrency = f_normalizeConcurrency(saved);
  // REQ-20261216-004：依赖库调试分区归一读（从未保存与损坏形态按缺省透出，见 f_normalizeDepDebug）
  out.depDebug = f_normalizeDepDebug(saved);
  // 未知分区（如过渡期残留的 commit / eslint，随 REQ-20261031-001 去配置化下线）
  // 按既有口径忽略：读取不透出、保存不写回
  return out;
}

// 保存：各设置分区局部合并，含项目级 litenvi；非法值整体拒绝（不产生半截配置）。
// 未知分区键（如过渡期残留的 commit）按 agents/models 先例忽略：不落盘、不报错。
export function i_saveTaskSettings(dataDir, patch = {}) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    throw new i_AtbError('patch 必须是对象（{ agents?, models?, refine? }）');
  }
  const cur = i_loadTaskSettings(dataDir);
  const next = {
    version: 1,
    agents: { refine: [...cur.agents.refine], develop: [...cur.agents.develop] },
    models: {
      refine: { zcode: { ...cur.models.refine.zcode }, codex: { ...cur.models.refine.codex } },
      develop: { zcode: { ...cur.models.develop.zcode }, codex: { ...cur.models.develop.codex } },
    },
    refine: { ...cur.refine },
    // REQ-20261007-001：三组独立开关随既有分区一并保値（合并保存不丢字段）
    quality: { ...cur.quality },
    developmentTesting: f_cloneDevelopmentTesting(cur.developmentTesting),
    // REQ-20261203-001：测试运行器分区随既有分区一并保値（合并保存不丢字段）
    testing: f_normalizeTesting({ testing: cur.testing }),
    // REQ-20261210-013：定时发布分区随既有分区一并保値（合并保存不丢字段）
    scheduledRelease: { ...cur.scheduledRelease },
    // REQ-20261214-004：V1 / V2 模式分区随既有分区一并保値（合并保存不丢字段）
    litenvi: { ...cur.litenvi },
  };
  // REQ-20261216-003：并发度分区只在显式提交或存量已保存时随保存落盘（缺省形态不回写）——
  // 无关分区保存时把缺省 3/3 写进文件，会把「未保存」升格为「已保存缺省」，在 i_devConcurrency
  // 的回退链里悄悄压过旧派发设置 codex.devConcurrency（SPEC-07 / UC-02 存量兼容）。
  if (patch.concurrency !== undefined || f_rawHasConcurrency(dataDir)) {
    next.concurrency = { ...cur.concurrency };
  }
  // REQ-20261216-004：依赖库调试分区只在显式提交或存量已保存时随保存落盘（缺省形态不回写）——
  // 与 concurrency 同口径：无关分区保存时把缺省写进文件，会把「从未保存」升格为「已保存缺省」。
  if (patch.depDebug !== undefined || f_rawHasDepDebug(dataDir)) {
    next.depDebug = { parentDir: cur.depDebug.parentDir, deps: { ...cur.depDebug.deps } };
  }
  if (patch.agents !== undefined) {
    if (!patch.agents || typeof patch.agents !== 'object') throw new i_AtbError('agents 必须是对象');
    for (const kind of f_TASK_KINDS) {
      const list = patch.agents[kind];
      if (list === undefined) continue;
      if (!Array.isArray(list)) throw new i_AtbError(`agents.${kind} 必须是数组`);
      const bad = list.filter((x) => !f_TASK_AGENTS.includes(x));
      if (bad.length) throw new i_AtbError(`agents.${kind} 含非法 Agent：${bad.join('、')}（只能是 ${f_TASK_AGENTS.join(' / ')}）`);
      // REQ-20260908-026：允许全部隐藏（启动区禁用并提示到任务设置取消隐藏），不再拒绝空列表
      const uniq = f_TASK_AGENTS.filter((a) => list.includes(a));
      next.agents[kind] = uniq;
    }
  }
  if (patch.models !== undefined) {
    if (!patch.models || typeof patch.models !== 'object') throw new i_AtbError('models 必须是对象');
    for (const kind of f_TASK_KINDS) {
      const km = patch.models[kind];
      if (km === undefined) continue;
      if (!km || typeof km !== 'object') throw new i_AtbError(`models.${kind} 必须是对象`);
      for (const agent of f_TASK_AGENTS) {
        const m = km[agent];
        if (m === undefined) continue;
        if (!m || typeof m !== 'object') throw new i_AtbError(`models.${kind}.${agent} 必须是对象`);
        // REQ-20260909-005：模型来源。显式 follow 不清空既有 model/level（保値，切回手动回显）；
        // 非法值整体拒绝（沿用「不产生半截配置」口径）。
        if (m.source !== undefined) {
          if (!f_TASK_MODEL_SOURCES.includes(m.source)) {
            throw new i_AtbError(`models.${kind}.${agent}.source 来源非法：${m.source}（只能是 ${f_TASK_MODEL_SOURCES.map((x) => `${x}（${f_TASK_SOURCE_LABEL[x]}）`).join(' / ')}）`);
          }
          next.models[kind][agent].source = m.source;
        }
        if (m.model !== undefined) {
          const model = String(m.model ?? '').trim();
          if ([...model].length > MODEL_ID_MAX_CHARS) throw new i_AtbError(`模型标识不能超过 ${MODEL_ID_MAX_CHARS} 字符`);
          next.models[kind][agent].model = model;
        }
        if (m.level !== undefined) {
          if (!f_TASK_LEVELS.includes(m.level)) {
            throw new i_AtbError(`models.${kind}.${agent}.level 档位非法：${m.level}（只能是 ${f_TASK_LEVELS.map((x) => `${x}（${f_TASK_LEVEL_LABEL[x]}）`).join(' / ')}）`);
          }
          next.models[kind][agent].level = m.level;
        }
        // 兼容旧客户端（REQ-20260908-020 API 语义不回退）：不带 source 写入非空 model → 视为手动
        if (m.source === undefined && next.models[kind][agent].model) {
          next.models[kind][agent].source = 'manual';
        }
      }
    }
  }
  if (patch.refine !== undefined) {
    // REQ-20260909-010：完善流转开关。必须是 { autoPlanAfterDone: boolean }——非法值整体拒绝
    // （沿「不产生半截配置」口径，agents/models 分区不受影响）。
    if (!patch.refine || typeof patch.refine !== 'object') throw new i_AtbError('refine 必须是对象');
    if (patch.refine.autoPlanAfterDone === undefined) throw new i_AtbError('refine.autoPlanAfterDone 必须是布尔值（完善完成后自动转入计划开关）');
    if (typeof patch.refine.autoPlanAfterDone !== 'boolean') {
      throw new i_AtbError(`refine.autoPlanAfterDone 必须是布尔值，得到：${JSON.stringify(patch.refine.autoPlanAfterDone)}`);
    }
    next.refine.autoPlanAfterDone = patch.refine.autoPlanAfterDone;
  }
  // REQ-20261007-001：quality / developmentTesting 局部保存（缺省保値；非法整体拒绝见两个 apply 函数）
  if (patch.quality !== undefined) f_applyQualityPatch(next, patch.quality);
  if (patch.developmentTesting !== undefined) f_applyDevelopmentTestingPatch(next, patch.developmentTesting);
  // REQ-20261203-001：testing 局部保存（缺省保値；非法整体拒绝见 f_applyTestingPatch）
  if (patch.testing !== undefined) f_applyTestingPatch(next, patch.testing);
  // REQ-20261210-013：scheduledRelease 局部保存（缺省保値；非法整体拒绝见 f_applyScheduledReleasePatch）
  if (patch.scheduledRelease !== undefined) f_applyScheduledReleasePatch(next, patch.scheduledRelease);
  // REQ-20261214-004：litenvi（V1 / V2 模式人工指定值）局部保存（分区缺省保値；
  // enabled 非布尔且非 null 时整体拒绝，见 f_applyLitenviPatch）
  if (patch.litenvi !== undefined) f_applyLitenviPatch(next, patch.litenvi);
  // REQ-20261216-003：并发度（AI 分析 / 开发两路 1～10）局部保存（子键缺省保値；任一路非法
  // 时整体拒绝，见 f_applyConcurrencyPatch）
  if (patch.concurrency !== undefined) f_applyConcurrencyPatch(next, patch.concurrency);
  // REQ-20261216-004：依赖库调试（父目录 + 各库开关）局部保存（子键缺省保値；父目录非字符串
  // 或开关值非布尔时整体拒绝，见 f_applyDepDebugPatch）
  if (patch.depDebug !== undefined) f_applyDepDebugPatch(next, patch.depDebug);
  fs.mkdirSync(path.dirname(f_taskSettingsPath(dataDir)), { recursive: true });
  i_writeJsonAtomic(f_taskSettingsPath(dataDir), next);
  return next;
}

// 任务启动区可见的执行 Agent（隐藏的 Agent 不出现在启动选项）


// REQ-20260909-005：某路子代理模型配置的规范化读取（缺省合并 + 来源归一）。
// 返回 { source, model, level }——供创建任务的两条路径（server / CLI）统一取值。


// REQ-20260909-010：完善完成后自动转入计划开关的规范化读取（缺省/异常形态一律关闭）。
// 供完善回执两条路径（zcode finishRefineRun / codex server settle）统一取值。
export function i_autoPlanAfterRefineDone(settings) {
  return !!(settings && settings.refine && typeof settings.refine === 'object'
    && settings.refine.autoPlanAfterDone === true);
}
