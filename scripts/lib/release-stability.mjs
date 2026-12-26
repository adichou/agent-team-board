// REQ-20261215-004 版本稳定性与发布检查需求（服务端事实源）。
// 稳定性口径（README SPEC-08）：看板存在「已接受（含完善中）、已计划、开发中（含已上报未合入）」
// 的需求或 Bug 即「版本未稳定」；待接受、已合入、已完成不计入。发布检查需求（标题形如
//「<版本号> 发布检查第 X 次」）不计入稳定性判定，与状态无关（REQ-20261218-013）。判定由
// 条目状态变化驱动（SPEC-10：网页状态流转、新建条目、新建版本计划、服务启动后首次读取；
// BUG-20261219-001 起增加两路：CLI 合回落账置为已合入后即时重判——经 i_registerMergeStabilityRefreshOnMerged
// 登记的合回后钩子；读取版本清单时对缺失 / 陈旧判定补判定自愈——i_backfillVersionStability），
// 结果落盘 version.json 的 stability 字段；界面只读落盘结果，不做专门轮询。
// 每次重新判定发现版本「从不稳定变为稳定」（含创建时就稳定），自动创建一条创建即已接受的
// 留痕需求「<版本号> 发布检查第 X 次」（SPEC-11 / SPEC-12；REQ-20261218-013：创建即置
// accepted，历史留痕「创建并接受」，不阻塞稳定性与发布）；第 2 次起只依据上一条发布检查
// 需求创建之后新建的 Bug（SPEC-14），说明里留痕第几次、依据清单、文档清单与许可证单一正文
// 指引（BUG-20261219-002：只保留一份许可证正文——沿用已有、清理重复副本、条款冲突人工
// 确认、完全缺失才按已声明许可准备）（SPEC-13 / SPEC-15 / SPEC-16）。
// 本模块同时提供一键发布「dev 是干净的」检查（SPEC-19 第 4 步）：未稳定条件 + 在途 AI
// 分析 / AI 开发任务（在途口径与 scheduled-release.f_activeAgentRun 同源：refine 未终态、
// dispatch 未终态非 manual、manual 预留佐新鲜认领锁）；发布检查需求不计入该检查
//（REQ-20261218-013）。REQ-20261220-010 起该检查同时看项目根 git 工作区：未提交的非条目
// 文档（条目目录内的未提交改动豁免）同样算 dev 不干净；git 状态取不到时按「无法判定」
// 跳过本项，不因此判失败。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_AtbError, i_createItem, i_listItems } from './core.mjs';
import { i_BOARD_REL_DIR, i_projectRootOfBoard } from './core-base.mjs';
import { i_registerPostMergeHook } from './merged-status.mjs';
import { i_isReleased, i_listVersions, i_mutateVersion, i_readVersion } from './build-store.mjs';
import { i_autoAssociationIndex, i_commitItemCreation, i_itemMergedIntoDev } from './git-flow.mjs';
import { i_releaseDiffOfVersion } from './release-inspect.mjs';

/* ---------- 版本范围（SPEC-03 / SPEC-24：未发布版本自动为当前已合入条目） ---------- */

// 内部：项目级判定上下文（BUG-20261219-009）：一次请求 / 一次清扫内共用的合入判定输入——
// 自动关联索引（一次 git log）与 dev 可达提交集合（一次 rev-list，藏在 i_itemMergedIntoDev 内）。
// 版本状态读取会对多个版本各做一次兜底判定与范围装配，不共用时同一批 Git 查询按版本重复执行；
// 收敛为项目级一份后，项目级 Git 查询次数不随版本数、条目数、关联提交数增长（README SC-1 / SC-5）。
export function i_mergedContext(dataDir, root) {
  const assoc = i_autoAssociationIndex(dataDir, root);
  const merged = i_itemMergedIntoDev(dataDir, root, { assoc });
  return { assoc, merged };
}

// 内部：当前已合入条目清单：关联提交（自动关联集）已全部合回 dev，且条目处于「已合入」形态
// ——状态 merged（REQ-20261215-003 起合回即置独立状态），或存量 / 种子数据的旧形态
//（开发中且已上报；本需求 README 依赖节口径：REQ-20261215-003 未上线前沿用该判定，上线后
// 旧形态只来自尚未迁移的存量数据，两者同时接受保证过渡期一致）。每条带编号、标题与全部
// 关联提交（旧→新）。返回 [{ itemId, title, commits }]——创建版本计划、发布运行冻结与
// 「需求和 Bug」页签共用。ctx（BUG-20261219-009）为可选的 i_mergedContext 结果，传入则复用
// 同一请求内已算好的关联索引与合入判定，不再重复执行 Git 查询。
// BUG-20261226-001：已随已发布版本发出的条目不计入——发布成功时自动完成可能被跳过（条目目录有
// 未提交文档等），条目仍是「已合入」，若再装进新版本会被跨版本占用校验拒绝、新版本建不出来。
// 排除依据：已发布版本的固化清单 items.json，缺失 / 损坏时回退版本记录自带清单（与读取已发布
// 版本清单的回退口径一致）；未发布计划不产生排除，占用规则不变。
export function i_mergedScope(dataDir, root, ctx) {
  const merged = (ctx && ctx.merged) || i_itemMergedIntoDev(dataDir, root);
  const assoc = (ctx && ctx.assoc) || i_autoAssociationIndex(dataDir, root);
  const releasedItemIds = f_releasedFixedItemIds(dataDir);
  return i_listItems(dataDir)
    .filter((it) => it && merged.get(it.id) === true
      && !releasedItemIds.has(it.id)
      && (it.status === 'merged' || (it.status === 'in-progress' && it.agentCompletedAt)))
    .map((it) => {
      const a = assoc.get(it.id);
      return {
        itemId: it.id,
        title: it.title || '',
        commits: ((a && Array.isArray(a.auto) ? a.auto.map((x) => x.hash) : [])).filter(Boolean),
      };
    });
}

// 私有（BUG-20261226-001）：已随已发布版本发出的条目编号集合。逐个版本计划按 i_isReleased 判定
// 是否已发布（与页面「已发布」徽标同一判定）；已发布的取固化清单 items.json（发布成功时落盘），
// 缺失或损坏时回退版本记录自带清单。未发布的计划不产生排除。
function f_releasedFixedItemIds(dataDir) {
  const ids = new Set();
  for (const v of i_listVersions(dataDir)) {
    if (!i_isReleased(v, dataDir)) continue;
    const fixed = f_readVersionItemsJson(dataDir, v && v.id);
    const rows = Array.isArray(fixed) ? fixed : (v && Array.isArray(v.items) ? v.items : []);
    for (const row of rows) {
      const id = row && typeof row === 'object' ? row.itemId : null;
      if (id) ids.add(String(id));
    }
  }
  return ids;
}

// 私有（BUG-20261226-001）：已发布版本条目清单固化文件 items.json 读取——缺失 / 损坏返回 null，
// 调用方回退版本记录自带清单（不虚构固化结果）。
function f_readVersionItemsJson(dataDir, id) {
  try {
    const raw = fs.readFileSync(path.join(dataDir, 'runtime', 'builds', 'versions', String(id || ''), 'items.json'), 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.items) ? parsed.items : null;
  } catch { return null; }
}

/* ---------- 稳定性判定（SPEC-08 / SPEC-10） ---------- */

// 私有：是否发布检查需求（REQ-20261218-013）：标题形如「<版本号> 发布检查第 X 次」
//（与 f_lastCheckSeq 同一标题形态识别；人工新建的同标题条目同样按发布检查需求对待，标题即标记）。
function f_isCheckReqTitle(title) {
  return /^.+ 发布检查第 \d+ 次$/.test(String(title || ''));
}

// 私有：判定当前看板的未稳定原因。返回 { stable, reasons }——reasons 为进行中条目编号清单
//（含在途形态说明），空即稳定。已合入（待测试且关联提交已合回 dev）与待接受、已完成不计入；
// 发布检查需求（标题识别）不计入且与状态无关（REQ-20261218-013）。ctx（BUG-20261219-009）
// 为可选的 i_mergedContext 结果，传入则复用同一请求内已算好的合入判定，不重复执行 Git 查询。
function f_unstableReasons(dataDir, root, ctx) {
  const merged = (ctx && ctx.merged) || i_itemMergedIntoDev(dataDir, root);
  const reasons = [];
  for (const it of i_listItems(dataDir)) {
    if (!it || !it.status) continue;
    if (f_isCheckReqTitle(it.title)) continue;
    if (it.status === 'accepted' || it.status === 'planned') {
      reasons.push(`${it.id}（${it.status === 'accepted' ? '已接受' : '已计划'}）`);
      continue;
    }
    if (it.status === 'in-progress' && !(it.agentCompletedAt && merged.get(it.id) === true)) {
      reasons.push(`${it.id}（开发中${it.agentCompletedAt ? '已上报未合入' : ''}）`);
    }
  }
  return { stable: reasons.length === 0, reasons };
}

// 私有：从看板清单统计某版本号下已有的发布检查需求最大序号（标题形如
//「<版本号> 发布检查第 X 次」）；没有返回 0。
function f_lastCheckSeq(dataDir, version) {
  const re = new RegExp(`^${String(version).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} 发布检查第 (\\d+) 次$`);
  let max = 0;
  for (const it of i_listItems(dataDir)) {
    const m = re.exec(String(it?.title || ''));
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max;
}

// 私有：发布检查需求说明里的「本次发布变更清单（清单对比）」节（BUG-20261220-015）。
// diff 为 i_releaseDiffOfVersion 返回；状态 A / M / D 用「新增 / 修改 / 删除」文案，与清单
// 对比页一致。四组均空时写「四组均无变更，按既有清单复查」并保持零条目（不虚构变更行）；
// 带提示（锚点无法还原等）时照搬提示口径，不声称无变更。REQ-20261221-004：分组名与清单
// 对比页签四组一致（SKILLS 文件 / 配置文件 / 产品使用文档 / 对外接口文件），检查维度照旧：
// 对外接口与配置核路径可达性，产品文档核描述准确性。
function f_diffSectionText(diff, targetBranch) {
  const base = targetBranch || 'main';
  const head = [
    '### 二、本次发布变更清单（清单对比）',
    '',
    `- 以下变更清单与清单对比页同源（未发布版本以 ${base} 为基准比较 dev），按 SKILLS 文件 / 配置文件 / 产品使用文档 / 对外接口文件四组逐项列出，每个变更项都要检查到。`,
    '- 对外接口与配置文件逐项核对路径可达性：文件在仓库里真实存在，package.json（bin、exports 等声明入口）等清单声明能找到它。',
    '- 产品使用文档逐项核对描述准确性：文档内容与这一版实际行为一致。',
  ];
  const groups = diff && diff.groups ? diff.groups : { skills: [], config: [], docs: [], api: [] };
  const notices = (diff && diff.stack && Array.isArray(diff.stack.notices)) ? diff.stack.notices : [];
  const total = groups.skills.length + groups.config.length + groups.docs.length + groups.api.length;
  if (total === 0) {
    if (notices.length) {
      head.push(`- ${notices.join(' ')}按既有发布文档清单复查，不虚构变更项。`);
    } else {
      head.push('- 四组均无变更，按既有发布文档清单复查，不虚构变更项。');
    }
    return head.join('\n');
  }
  const f_statusText = (s) => (s === 'A' ? '新增' : s === 'D' ? '删除' : '修改');
  const rows = [];
  const f_group = (title, list) => {
    if (!list.length) return;
    rows.push(`#### ${title}`, '');
    for (const row of list) rows.push(`- ${f_statusText(row.status)} ${row.path}`);
    rows.push('');
  };
  f_group('SKILLS 文件', groups.skills);
  f_group('配置文件', groups.config);
  f_group('产品使用文档', groups.docs);
  f_group('对外接口文件', groups.api);
  return [...head, ...rows.slice(0, -1)].join('\n');
}

// 私有：发布检查需求说明（SPEC-13 / SPEC-14 / SPEC-15 / SPEC-16 留痕要素全在正文）。
// first 为真依据当前已合入条目；否则依据上一条发布检查需求之后新建的 Bug。
// diff（BUG-20261220-015）为清单对比同源结果（i_releaseDiffOfVersion 返回）：三组变更逐项
// 进正文并写明检查维度与留痕要求；取不到时按提示口径如实表述，不放空清单误导。
function f_checkRequirementText({ version, bldId, seq, first, basisRows, sinceIso, diff, targetBranch }) {
  const basis = first
    ? `依据当前已合入条目（${basisRows.length} 个）：${basisRows.length ? basisRows.map((r) => `${r.itemId}${r.title ? `（${r.title}）` : ''}`).join('、') : '（当前没有已合入条目）'}`
    : `依据上一条发布检查（${sinceIso || '时间未知'}）之后新建的 Bug（${basisRows.length} 个）：${basisRows.length ? basisRows.map((r) => `${r.itemId}${r.title ? `（${r.title}）` : ''}`).join('、') : '本次之后没有新建 Bug，按无新增缺陷复查'}`;
  return [
    '本需求由看板在版本从不稳定变为稳定时自动创建，创建即置为已接受，仅作本次发布检查的留痕记录，不阻塞版本稳定性与发布；发布动作清单如下，如需执行可交 AI 开发按说明处理，处理结论写进本需求的 test-report.md。',
    '',
    `## 发布检查（第 ${seq} 次）`,
    '',
    `- 版本计划：${bldId} · ${version}`,
    `- 本次是第 ${seq} 次发布检查。`,
    `- ${basis}`,
    '',
    '### 一、把版本号写入 dev 并提交',
    '',
    `- 把版本号 ${version} 写入项目里所有带版本字段的位置（package.json、package-lock.json、存在的插件清单等），并提交到 dev 分支。其中 package.json 的顶层 version 字段按栈目录 package-info 的定点写回口径（setVersion：只替换 version 字符串值、保留文件原格式与其余内容）写入；写回失败（清单读不到、没有可写回的 version 字段等）即停在这里如实说明，不得跳过或伪造，后续发布动作不再执行。`,
    '',
    f_diffSectionText(diff, targetBranch),
    '',
    '### 三、逐份核对发布文档是否需要优化',
    '',
    '- 逐份核对以下发布文档是否需要随本版内容优化（不存在的自动创建）：README.md、GUIDE.md、CHANGELOG.md、FEATURES.md、AGENTS.md、DESIGN.md 及其语言变体。',
    `- CHANGELOG.md 需要有版本 ${version} 对应的变更记录段落。`,
    '- 根目录只保留一份许可证正文：许可证文件恒为根目录无扩展名的 LICENSE（REQ-20261220-007 口径）；先检查 LICENSE 是否已存在，已有合法许可证时沿用其原许可与版权信息，不再另生成一份。',
    '- 存在多份重复许可证正文时，保留有效主文件并删除多余副本，同步更新发布文档清单与引用；候选文件许可条款有实质差异时，先由人工确认有效许可再清理。',
    '- 完全没有许可证文件时才准备一份：沿用项目清单已声明的许可协议；项目未声明时默认按 MIT 协议准备。',
    '- 需要优化的文档随本需求的 AI 开发完成修改，并完成各语言翻译；翻译沿用「文档与翻译」页签的翻译流程。',
    '',
    '### 四、处理结论留痕',
    '',
    '- 开发完成后在本需求 test-report.md 写明：本次是第几次、依据了哪些条目或 Bug、每份文档的处理结论，以及本次发布变更清单里每个变更项的检查结论（路径可达性 / 描述准确性，按变更项逐项留痕；四组均无变更时写明已按既有清单复查）。',
  ].join('\n');
}

// 私有：收集第二次及以后的依据 Bug（SPEC-14）：创建时间晚于上一条发布检查需求创建时点的
// Bug 单（按条目创建时间判断）。first 为真时返回当前已合入条目（SPEC-13）。
function f_checkBasisRows(dataDir, root, { first, sinceIso }, ctx) {
  if (first) return i_mergedScope(dataDir, root, ctx);
  return i_listItems(dataDir)
    .filter((it) => it && it.type === 'bug' && it.createdAt && (!sinceIso || String(it.createdAt) > String(sinceIso)))
    .map((it) => ({ itemId: it.id, title: it.title || '' }));
}

// 私有：创建发布检查需求（创建即已接受，REQ-20261218-013：accept 走 i_createItem 与页面
//「创建并接受」同口径——history 追加 submitted → accepted、备注「创建并接受」、操作者为
// release-check；accept 环节失败回滚整单）并把创建事实记进版本计划 checkReqs 留痕。
// 任何一步失败抛 AtbError（调用方兜住留警告，不影响条目状态变化本身）。
function f_createCheckRequirement(dataDir, root, v, seq, ctx) {
  const prev = Array.isArray(v.checkReqs) ? v.checkReqs[v.checkReqs.length - 1] : null;
  const first = seq === 1;
  const basisRows = f_checkBasisRows(dataDir, root, { first, sinceIso: prev?.at || null }, ctx);
  // 清单对比同源变更（BUG-20261220-015）：仅在本节点执行一次（内部含 git diff / ls-tree），
  // 失败不阻断需求创建，按提示口径如实进正文。
  let diff = null;
  try {
    diff = i_releaseDiffOfVersion(dataDir, root, v.id);
  } catch (error) {
    diff = { groups: { config: [], api: [], docs: [] }, stack: { notices: [`清单对比获取失败：${error && error.message ? error.message : error}。`] } };
  }
  const description = f_checkRequirementText({
    version: v.version, bldId: v.id, seq, first, basisRows, sinceIso: prev?.at || null, diff, targetBranch: v.targetBranch,
  });
  const st = i_createItem(dataDir, {
    type: 'requirement',
    title: `${v.version} 发布检查第 ${seq} 次`,
    description,
    by: 'release-check',
    accept: true,
  });
  // 创建即留痕提交（与 /api/new 同通道口径；失败不阻断需求创建本身）
  try {
    const folder = 'requirements';
    const itemDir = path.join(dataDir, 'data', folder, st.id);
    i_commitItemCreation({ projectRoot: root, itemId: st.id, itemDir });
  } catch (error) {
    console.warn(`发布检查需求创建留痕提交失败（不阻断）：${error && error.message ? error.message : error}`);
  }
  i_mutateVersion(dataDir, v.id, (cur) => {
    cur.checkReqs = [...(Array.isArray(cur.checkReqs) ? cur.checkReqs : []), {
      seq, itemId: st.id, basis: first ? 'merged-items' : 'new-bugs', at: st.createdAt,
    }];
  });
  return st;
}

// 内部：对单个版本计划重新判定稳定性并落盘（SPEC-10）。判定触发面由调用方保证：网页条目
// 状态流转、新建条目、新建版本计划、服务启动后首次读取。返回更新后的版本记录（未发布才判定）。
// 落盘形态 version.json stability = { stable, reasons, at }。从不稳定变为稳定（含创建时就
// 稳定的首次观察）自动创建下一条发布检查需求（SPEC-11 / SPEC-12）。
export function i_evaluateVersionStability(dataDir, root, versionOrId, { atCreate = false, ctx } = {}) {
  const v = typeof versionOrId === 'string' ? i_readVersion(dataDir, versionOrId) : versionOrId;
  if (!v || i_isReleased(v, dataDir)) return v; // 已发布版本不再判定（状态已固化 items.json）
  const prevStable = v.stability && typeof v.stability.stable === 'boolean' ? v.stability.stable : null;
  const { stable, reasons } = f_unstableReasons(dataDir, root, ctx);
  const next = i_mutateVersion(dataDir, v.id, (cur) => {
    cur.stability = { stable, reasons, at: new Date().toISOString() };
  });
  if (stable && (atCreate || prevStable === false)) {
    const seq = f_lastCheckSeq(dataDir, next.version) + 1;
    f_createCheckRequirement(dataDir, root, next, seq, ctx);
  }
  return next;
}

// 内部：读取兜底（服务启动后首次读取与 /api/build/state 每次读取共用）。BUG-20261219-001 起从
// 「仅缺 stability 才补」扩展为「缺失或与当前条目状态不一致（陈旧，典型为 CLI 合回落账遗留的
// 旧未稳定判定）时按当前状态重新判定并落盘」；落盘判定与当前状态一致时零写入（stability.at 与
// 版本记录 updatedAt 保持原值，/api/build/state 是高频读取，一致路径不产生额外业务写入）。
// 缺失视为首次观察（稳定触发第 1 次发布检查需求，与「版本计划创建时就已稳定」同口径，atCreate）；
// 陈旧纠正走普通重判（从不稳定变为稳定时触发下一条发布检查需求，SPEC-11 / SPEC-12）。
export function i_backfillVersionStability(dataDir, root, v, { ctx } = {}) {
  if (!v) return v;
  const { stable, reasons } = f_unstableReasons(dataDir, root, ctx);
  const cur = v.stability;
  const fresh = cur && typeof cur.stable === 'boolean' && cur.stable === stable
    && Array.isArray(cur.reasons) && cur.reasons.length === reasons.length
    && reasons.every((reason, i) => reason === cur.reasons[i]);
  if (fresh) return v;
  return i_evaluateVersionStability(dataDir, root, v, { atCreate: !cur });
}

// 内部：对全部未发布版本计划重新判定（条目状态变化事件 / 新建版本计划 / 定时发布创建后调用）。
// 单个版本失败不阻断其余版本（留警告）。返回处理数。多个版本共用同一份项目级判定上下文
//（BUG-20261219-009：关联索引与 dev 可达集合各查一次，判定结论项目级唯一，不按版本重复执行 Git 查询）。
export function i_sweepVersionStability(dataDir, root) {
  let n = 0;
  const ctx = i_mergedContext(dataDir, root);
  for (const v of i_listVersions(dataDir)) {
    try {
      if (i_isReleased(v, dataDir)) continue;
      i_evaluateVersionStability(dataDir, root, v, { ctx });
      n += 1;
    } catch (error) {
      console.warn(`版本 ${v && v.id} 稳定性判定失败（不阻断其余版本）：${error && error.message ? error.message : error}`);
    }
  }
  return n;
}

// 内部：登记「条目合回落账置为已合入后刷新版本稳定性」钩子（BUG-20261219-001）。CLI 合回落账
//（上报收口即合回、loop mergeback、run autocommit 重试与确认补交）直接置状态、不经网页状态流转
// 接口，旧判定因此无人刷新——钩子由两个落账点（worktree.f_writeMergeLedger 与
// git-flow.f_writeAutoCommitLedger 的完整落账分支）在落账成功、条目置为已合入之后，经
// merged-status 的合回后通路调用，对项目内全部未发布版本按当前条目状态重判并落盘（已发布版本
// 既有口径不参与；多个未发布计划逐份判定同一份项目级结论，单版本失败不阻断其余版本）。刷新失败
// 只留警告、不回传合回结果（README EXPECT-02：代码已实际合回 dev，展示层判定失败若报
// 「合回失败」会误导重复合回；失败遗留的旧判定由下一次读取的 i_backfillVersionStability 自愈）。
// 启动存量迁移（i_migrateLegacyMergedItems）不触发钩子——它在服务启动路径上，紧随其后的启动
// sweep 已兜底重判。本函数幂等（重复登记只生效一次），由 atb.mjs 与 server.mjs 两个真实入口在
// 装载时调用，保证 CLI 与看板服务的全部合回通路都生效。
export function i_registerMergeStabilityRefreshOnMerged() {
  i_registerPostMergeHook((dataDir) => {
    try {
      i_sweepVersionStability(dataDir, i_projectRootOfBoard(dataDir));
    } catch (error) {
      console.warn(`合回落账后版本稳定性刷新失败（不阻断合回，待读取自愈）：${error && error.message ? error.message : error}`);
    }
  });
}

/* ---------- 在途任务与「dev 是干净的」检查（SPEC-19 第 4 步） ---------- */

// 私有：读运行账本目录里的全部 run.json（目录缺失按空处理；与 scheduled-release 同款只读探测）。
function f_readRunDirEntries(dir) {
  let names = [];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  const out = [];
  for (const name of names) {
    let rec = null;
    try { rec = JSON.parse(fs.readFileSync(path.join(dir, name, 'run.json'), 'utf8')); } catch { rec = null; }
    if (rec) out.push(rec);
  }
  return out;
}

// 私有：认领锁是否新鲜（与 scheduled-release 同款阈值 24 小时；手工 AI 开发的预留记录需新鲜锁佐证）。
const f_CLAIM_LOCK_STALE_MS = 24 * 60 * 60 * 1000;
function f_claimLockFresh(dataDir, itemId) {
  if (!itemId) return false;
  let stat = null;
  try {
    stat = fs.statSync(path.join(dataDir, 'runtime', '.locks', `${itemId}.lock`));
  } catch {
    return false;
  }
  const ageMs = Date.now() - stat.mtimeMs;
  return Number.isFinite(ageMs) && ageMs < f_CLAIM_LOCK_STALE_MS;
}

// 私有：当前在途的 AI 分析 / AI 开发任务清单（口径与 scheduled-release.f_activeAgentRun 同源）。
// 返回 [{ kind: 'refine'|'develop', runId, at }]；kind 用于检查不通过时的点名说明。
function f_inFlightTasks(dataDir) {
  const inFlight = [];
  for (const r of f_readRunDirEntries(path.join(dataDir, 'runtime', 'refine', 'runs'))) {
    if (!['done', 'failed', 'skipped', 'interrupted'].includes(r.phase)) {
      inFlight.push({ kind: 'refine', runId: r.runId || null, at: r.startedAt || r.createdAt || '' });
    }
  }
  const manualReserved = [];
  for (const r of f_readRunDirEntries(path.join(dataDir, 'runtime', 'dispatch', 'runs'))) {
    if (r.executor === 'manual') {
      if (r.phase === 'reserved' && r.itemId) manualReserved.push(r);
      continue;
    }
    if (!['reported', 'blocked', 'failed', 'interrupted', 'skipped', 'returned'].includes(r.phase)) {
      inFlight.push({ kind: 'develop', runId: r.runId || null, at: r.startedAt || r.createdAt || '' });
    }
  }
  for (const r of manualReserved) {
    if (f_claimLockFresh(dataDir, r.itemId)) {
      inFlight.push({ kind: 'develop', runId: r.runId || null, at: r.startedAt || r.createdAt || '' });
    }
  }
  inFlight.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
  return inFlight;
}

// 私有：项目根 git 工作区的未提交非条目文档检查（REQ-20261220-010）。执行
// `git status --porcelain -uall`，返回 { checked, paths }——checked 为假表示 git 状态取不到
//（非 git 仓库、命令失败 / 超时 / 被信号打断，对齐 build-publish.f_gitUnknown 的判定形态），
// 调用方按「无法判定」跳过；paths 为过滤掉条目目录
//（agent-team-board/data/requirements/<编号>/、agent-team-board/data/bugs/<编号>/，含未跟踪
// 文件）与看板运行应用数据目录（agent-team-board/runtime/——仅本地留存、按仓库口径不进 Git，
// 正常环境已被 .gitignore 排除，这里显式豁免保证口径不随环境漂移）后的未提交路径，按
// porcelain 输出顺序。
function f_uncommittedDocCheck(root) {
  let r = null;
  try {
    r = liteChildProcess.spawnSync('git', ['status', '--porcelain', '-uall'], { cwd: root, encoding: 'utf8', timeout: 60000, maxBuffer: 8 * 1024 * 1024 });
  } catch {
    return { checked: false, paths: [] };
  }
  const unknown = !r || r.status !== 0 || r.status === null || !!r.signal
    || ['ETIMEDOUT', 'ESOCKETTIMEDOUT'].includes(String(r.error?.code || ''));
  if (unknown) return { checked: false, paths: [] };
  const itemPrefixes = [`${i_BOARD_REL_DIR}/data/requirements/`, `${i_BOARD_REL_DIR}/data/bugs/`, `${i_BOARD_REL_DIR}/runtime/`];
  const paths = [];
  for (const line of String(r.stdout || '').split('\n')) {
    if (!line.trim()) continue;
    let p = line.slice(3).trim(); // 去掉 XY 状态码与空格
    if (p.includes(' -> ')) p = p.split(' -> ').pop(); // 重命名条目取新路径
    if (/^".*"$/.test(p)) p = p.slice(1, -1); // porcelain 对含特殊字符的路径加引号
    p = p.split('\\').join('/'); // 统一 posix 形式便于前缀匹配
    if (itemPrefixes.some((pre) => p.startsWith(pre))) continue; // 条目目录内的未提交改动豁免
    paths.push(p);
  }
  return { checked: true, paths };
}

// 内部：「dev 是干净的」检查（一键发布第 4 步与合并前复核共用，SPEC-19 / SPEC-21）：
// 没有已接受 / 已计划 / 开发中（含已上报未合入）条目，没有在途 AI 分析 / AI 开发任务，
// 也没有未提交的非条目文档（REQ-20261220-010；条目目录内的未提交改动豁免）。发布检查需求
// 不计入（REQ-20261218-013：按标题识别、与状态无关）。通过返回说明文案；不通过抛 AtbError
// 并点名条目、任务或未提交路径（未提交路径最多点名 10 个，超出以「等 N 个」说明总数）。
export function i_assertDevClean(dataDir, root) {
  const { reasons } = f_unstableReasons(dataDir, root);
  const tasks = f_inFlightTasks(dataDir);
  const docCheck = f_uncommittedDocCheck(root);
  const docNote = docCheck.checked
    ? (docCheck.paths.length ? null : '无非条目的未提交文档')
    : '未能检查未提交文档（非 git 仓库或 git 不可用）';
  const docBlockers = docCheck.paths.slice(0, 10).map((p) => `未提交的非条目文档 ${p}`);
  if (docCheck.paths.length > 10) docBlockers.push(`等 ${docCheck.paths.length} 个未提交的非条目文档`);
  const blockers = [
    ...reasons.map((r) => `条目 ${r}`),
    ...tasks.map((t) => `在途${t.kind === 'refine' ? 'AI 分析' : 'AI 开发'}任务 ${t.runId || '（编号未知）'}`),
    ...docBlockers,
  ];
  if (blockers.length) {
    throw new i_AtbError(`dev 不干净，暂不能发布（${blockers.length} 项）：${blockers.join('；')}`);
  }
  return `无进行中条目与在途 AI 任务${docNote ? `；${docNote}` : ''}`;
}
