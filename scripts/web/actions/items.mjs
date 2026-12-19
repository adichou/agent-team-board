// 条目域 action（View–Action 架构，样板见 board.mjs）：以 components（状态容器 + 界面回调）
// 为参编排完整业务流——新建条目、状态流转与撤销映射、四域批量流转、详情加载与删除、
// 改标题 / 编辑内容 / 文档与附件读取 / 搜索。action 感知并修改组件状态、经自身通道调用 API，
// 不组装 DOM；界面副作用（渲染 / toast / 撤销按钮）一律经 components 回调。
// 例外是「条目文档增强」小节（linkupDocDemo / guardDemoLinkClick / linkupDocImages）：对 View
// 已渲染文档内容做业务性接管改写（链接 / 截图指向本域端点），不承担文档渲染本身。
// API 通道统一 fetchApi 语义：成功返回解析后载荷，非 2xx 抛错（服务端 error 文案优先），
// 错误由调用方承接（View toast、批量失败清单都依赖抛错语义）。行为覆盖见 web-actions/items-business.mjs。
import { i_fetchApi, i_fetchApiResponse, i_apiError, i_apiUrl, i_fetchApiMeasured, i_recordBoardPerf } from './http.mjs';
// REQ-20261217-001 SPEC-03：模块间互调改具名导入，不再经 window.ATBActions 全局（与 app.mjs
// 互为循环导入；双方引用都在函数体内运行期取值，ESM 活绑定安全）。
import { i_appActions } from './app.mjs';

// ---------- 创建（REQ-20260910-015 创建并接受 / REQ-20260909-009 截图 / REQ-20260910-028 讨论单） ----------

// 新建条目业务：需求 / Bug 走 /api/new（本域唯一创建打点；accept 路径带标记一次直达
// accepted）。REQ-20261201-005：讨论单（ask）随讨论模块删除，创建表单不再有讨论类型。
// 截图 attachments 形态 { name, base64 }，此处统一映射为服务端 dataBase64（按添加顺序一次提交）。
// 非 2xx 抛错由调用方承接（保留已填内容与附件供重试；服务端整单拒绝不产生重复条目）。
// 返回 { kind: 'item', item, accepted }。
async function f_submitNewItem(components, payload, { accept = false } = {}) {
  const { type, title, description, attachments = [] } = payload;
  const files = attachments.map((s) => ({ name: s.name, dataBase64: s.base64 }));
  const item = await i_fetchApi('/api/new', {
    method: 'POST',
    body: {
      type,
      title,
      description,
      ...(accept ? { accept: true } : {}),
      attachments: files,
    },
  }, components.state.project);
  return { kind: 'item', item, accepted: !!accept };
}

// REQ-20261211-007 SC-2：一键创建「增加特性开关」需求单（submitted）——标题含原需求编号
//（超条目标题上限 120 字时截断）；描述含原需求编号与标题、开关默认关闭、用户自行启用内测、
// 启用时实验室特性免责声明（不承诺长期演进）、按目标应用形态设计配置方式，末尾机器标记行
//（合回自动登记的唯一判定依据）。浏览器只能加载 scripts/web 下的模块，标记行格式在此与
// scripts/lib/feature-flags.mjs（服务端解析侧）各持一份；格式一致性由 SC-3/SC-6 全链用例
//（页面创建 → 真实 CLI 合回 → 登记）端到端保证。返回 /api/new 的创建结果（含新单 id）；
// 非 2xx 抛错由调用方承接（toast 透出错误、按钮恢复可重试）。
function f_createFeatureFlagItem(components, sourceId, sourceTitle) {
  const fullTitle = `为 ${sourceId} 增加特性开关：${sourceTitle || ''}`.trim();
  const chars = Array.from(fullTitle);
  const title = chars.length > 120 ? chars.slice(0, 120).join('') : fullTitle;
  const description = [
    `本单为 ${sourceId}「${sourceTitle || ''}」增加特性开关（Feature Flag）配置。`,
    '',
    '要求：开关默认关闭；用户在应用内自行启用进行内测；启用时告知用户该特性是实验室特性，不承诺长期演进；配置方式按目标应用形态设计（例如 iOS 应用是设置页面、命令行应用是开关参数等），由开发按应用形态确认。',
    '',
    `<!-- atb:feature-flag source=${sourceId} -->`,
  ].join('\n');
  return i_fetchApi('/api/new', {
    method: 'POST',
    body: { type: 'req', title, description },
  }, components.state.project);
}

// REQ-20261211-007 SC-5：一键创建「去掉特性开关」需求单（submitted）——描述逐条引用被去掉
// 开关的原始需求编号与对应需求条目编号；末尾机器标记行供合回移除登记（格式与 scripts/lib/
// feature-flags.mjs 各持一份，SC-6 全链用例保证一致）。removals 形态与登记记录同构
//（{ sourceReq, sourceTitle, flagReq }）。返回 /api/new 的创建结果；非 2xx 抛错由调用方承接
//（勾选保留、可重试）。
function f_removeFeatureFlagItems(components, removals) {
  const lines = ['本单去掉以下特性开关：', ''];
  for (const r of removals) {
    lines.push(`- 原始需求 ${r.sourceReq}${r.sourceTitle ? `「${r.sourceTitle}」` : ''}（对应需求条目 ${r.flagReq}）`);
  }
  lines.push('');
  lines.push(`<!-- atb:feature-flag-remove ${removals.map((r) => `source=${r.sourceReq} flag=${r.flagReq}`).join('; ')} -->`);
  const picked = removals.map((r) => r.sourceReq).join('、');
  const fullTitle = removals.length === 1 ? `去掉特性开关：${removals[0].sourceReq}` : `去掉特性开关（${removals.length} 项）：${picked}`;
  const chars = Array.from(fullTitle);
  const title = chars.length > 120 ? chars.slice(0, 120).join('') : fullTitle;
  return i_fetchApi('/api/new', {
    method: 'POST',
    body: { type: 'req', title, description: lines.join('\n') },
  }, components.state.project);
}

// REQ-20261126-002 反馈渠道数据薄壳：POST /api/feedback 跨项目落单到 agent-team-board 项目
//（?project= 仍绑定当前项目——Bug 日志采集的「当前项目」口径在服务端按它解析）。
// REQ-20261210-008：截图 attachments 形态 { name, base64 }，与新建表单同一映射为服务端
// dataBase64（按添加顺序一次提交）；无截图时数组为空，服务端按无附件处理。
// 非 2xx 抛错由调用方承接（面板内展示错误、输入保留可重试；服务端整单拒绝不落任何条目）。
// 返回 { id, type, status }（创建在目标项目的条目编号与状态）。
async function f_submitFeedbackItem(components, payload) {
  const { type, title, description, attachments = [] } = payload;
  const files = attachments.map((s) => ({ name: s.name, dataBase64: s.base64 }));
  return i_fetchApi('/api/feedback', { method: 'POST', body: { type, title, description, attachments: files } }, components.state.project);
}

// REQ-20261126-002 SC-09 复制反馈信息只读薄壳：GET /api/feedback/text 取服务端整理好的复制
// 纯文本（Bug 日志只有服务端读得到；服务端不创建条目、不写任何文件）。query 为调用方已
// encodeURIComponent 的查询串（type / title / description）；GET 口径保证复制动作不产生创建
// 请求（POST）。非 2xx 抛错由调用方承接（提示「复制失败」、面板与已填内容保持不变）。
// 返回 { text }（整理好的纯文本）。
async function f_fetchFeedbackText(components, query) {
  return i_fetchApi(`/api/feedback/text?${query}`, {}, components.state.project);
}

// ---------- 状态流转（REQ-20260906-014 免确认 + 撤销 / REQ-20260911-007 确认完成防呆） ----------

// 撤销映射：只走状态机合法回退边（REQ-20260907-011 驳回接受、REQ-20260908-010 移出计划、
// REQ-20260910-011 重新接受/接受撤销）。「确认完成」的撤销（= 驳回完成）随 REQ-20261210-012
// 移除 done → in-progress 边一并取消；退回已计划（in-progress → planned，REQ-20260927-003）
// 不入映射——撤销需重置回开发中并恢复占用，首版仅成功提示（drawerAction 显式跳过）。
const f_ACTION_UNDO = {
  accepted: { to: 'submitted' },      // 撤销「接受」= 驳回接受
  submitted: { to: 'accepted' },      // 撤销「驳回接受」= 重新接受
  planned: { to: 'accepted' },        // 撤销「移入计划」= 移出计划
};
function f_undoTargetFor(to) {
  return f_ACTION_UNDO[to]?.to ?? null;
}

// 原始状态机词表（状态机 submitted → accepted → planned → in-progress → merged → done 的行内文案，
// 详情页「状态」字段共用；档位派生展示词表见 board.mjs LANE_LABEL；merged 为 REQ-20261215-003
// 新增的已合入状态）
const f_STATE_LABEL = {
  submitted: '待接受', accepted: '已接受', planned: '已计划', 'in-progress': '开发中', merged: '已合入', done: '已完成',
};
// 流转动作词表（attemptTransition / drawerAction 的默认按钮标签；REQ-20261210-012 起不再有
// 流转到 in-progress 的看板按钮，「驳回完成」标签随边移除）
const f_ACTION_LABEL = {
  accepted: '接受', done: '确认完成', 'submitted': '驳回接受（退回待接受）',
};

// 状态流转 POST：force 仅为确认完成越过未答决策的显式口径（服务端仍校验状态机）；
// 非 2xx 抛错（非法边 / 守卫拒绝均抛服务端 error 文案）。
async function f_postTransition(components, id, to, { force = false } = {}) {
  return i_fetchApi(`/api/item/${encodeURIComponent(id)}/status`, {
    method: 'POST',
    body: { to, ...(force ? { force: true } : {}) },
  }, components.state.project);
}

// ---------- 批量操作（REQ-20260910-011 四域免确认可撤销 / REQ-20260908-027 按档隔离） ----------

// components 契约（批量域）：
//   state                              状态容器（批量桶 acceptance/plan/impl/reject 同构：
//                                      { selected: Set, pending, message, failures }）
//   candidates.{acceptance,plan,impl}()  勾选资格条目（acceptance=待接受；plan/impl=搜索叠加可见）
//   sync.{acceptance(),plan(notify)}()   控件同步回调（只更新控件，不重建列表行）
//   toast(msg, isErr?, action?)        结果提示回调（single 成功经 undoActionTo 附撤销按钮）
//   undoActionTo?(id, undoTo)          撤销动作工厂
//   poll()                             完成后刷新回调

// 批量流转共用流水线：防重入 → 资格过滤（去重）→ 逐条流转（切换项目身份守卫中止、在途请求
// 仍绑定原项目、失败保留勾选不回滚）→ 完成（single 单条成功按 flows 附撤销语义）。
async function f_runBatchTransition(components, cfg, ids, { single = false } = {}) {
  const { state } = components;
  const m = state[cfg.bucket];
  if (m.pending) return;
  const picked = [...new Set(ids)];
  const eligible = new Set(cfg.candidates(components).map((it) => it.id));
  const selected = picked.filter((id) => eligible.has(id));
  const ineligible = picked.filter((id) => !eligible.has(id));
  if (!selected.length) {
    if (cfg.emptyNotice) cfg.emptyNotice(components);
    return;
  }
  m.pending = true;
  m.failures = [];
  let succeeded = 0;
  m.message = `正在${cfg.verb} 0 / ${selected.length}…`;
  cfg.loopSync(components);
  try {
    for (const id of selected) {
      // 切换项目后停止尚未发送的请求；在途请求仍绑定原项目。
      if (state[cfg.bucket] !== m) return;
      try {
        await f_postTransition(components, id, cfg.to);
        succeeded++;
        cfg.pickSelected(m, state, id);
      } catch (e) {
        m.failures.push({ id, error: e.message });
        cfg.pickFailure(m, state, id); // 失败保留勾选，便于处理完重试
      }
      if (state[cfg.bucket] !== m) return;
      m.message = `正在${cfg.verb} ${succeeded + m.failures.length} / ${selected.length}…`;
      cfg.loopSync(components);
    }
    const isSingle = single && succeeded === 1 && m.failures.length === 0 && !!cfg.singleMessage;
    if (isSingle) {
      m.message = cfg.singleMessage(selected[0]);
    } else {
      m.message = cfg.doneMessage({ succeeded, failed: m.failures.length, ineligible });
    }
    cfg.notify(components, m, { isSingle, firstId: selected[0], failed: m.failures.length, undoTo: cfg.undoTo });
    await components.poll?.();
  } finally {
    m.pending = false;
    if (state[cfg.bucket] === m) cfg.finalSync(components);
  }
}

const BATCH_FLOWS = {
  // 批量接受：待接受勾选逐条 submitted → accepted；无资格静默返回（无空态提示口径）。
  accept: {
    bucket: 'acceptance', to: 'accepted', verb: '接受', undoTo: 'submitted',
    candidates: (c) => c.candidates.acceptance(),
    emptyNotice: null,
    pickSelected: (m, _state, id) => m.selected.delete(id),
    pickFailure: (m, _state, id) => m.selected.add(id),
    loopSync: (c) => c.sync.acceptance(),
    finalSync: (c) => c.sync.acceptance(),
    singleMessage: (id) => `✓ ${id} 已接受`,
    doneMessage: ({ succeeded, failed }) => `接受完成：成功 ${succeeded} 条，失败 ${failed} 条`,
    notify: (c, m, { isSingle, firstId, failed, undoTo }) => {
      if (isSingle) c.toast(m.message, false, c.undoActionTo?.(firstId, undoTo));
      else c.toast(m.message, failed > 0);
    },
  },
  // 批量移入计划：已接受勾选逐条 accepted → planned；无 single 分支（单条入口走 drawerAction）。
  plan: {
    bucket: 'plan', to: 'planned', verb: '移入计划',
    candidates: (c) => c.candidates.plan(),
    emptyNotice: (c) => c.toast('没有可移入计划的已接受条目', true),
    pickSelected: (m, _state, id) => m.selected.delete(id),
    pickFailure: (m, _state, id) => m.selected.add(id),
    loopSync: (c) => c.sync.acceptance(),
    finalSync: (c) => c.sync.plan(false),
    doneMessage: ({ succeeded, failed }) => `移入计划完成：成功 ${succeeded} 条，失败 ${failed} 条`,
    notify: (c, m, { failed }) => c.toast(m.message, failed > 0),
  },
  // 批量移出计划：已计划且未进入开发中的勾选逐条 planned → accepted；混入的开发中单过滤并
  // 在完成消息附注。single（详情页单条入口）成功附「撤销」（重新移入计划）。
  unplan: {
    bucket: 'impl', to: 'accepted', verb: '移出计划', undoTo: 'planned',
    candidates: (c) => c.candidates.impl(),
    emptyNotice: (c) => c.toast('没有可移出计划的已计划条目（已进入开发中的单不能移出计划）', true),
    pickSelected: (m, _state, id) => m.selected.delete(id),
    pickFailure: (m, _state, id) => m.selected.add(id),
    loopSync: (c) => c.sync.acceptance(),
    finalSync: (c) => c.sync.acceptance(),
    singleMessage: (id) => `✓ ${id} 已移出计划`,
    doneMessage: ({ succeeded, failed, ineligible }) => `移出计划完成：成功 ${succeeded} 条，失败 ${failed} 条`
      + (ineligible.length ? `（另 ${ineligible.length} 条已进入开发中，不能移出计划）` : ''),
    notify: (c, m, { isSingle, firstId, failed, undoTo }) => {
      if (isSingle) c.toast(m.message, false, c.undoActionTo?.(firstId, undoTo));
      else c.toast(m.message, failed > 0);
    },
  },
  // 批量驳回待接受：已接受勾选（与移入计划共用 plan.selected）逐条 accepted → submitted；
  // 成功移出 plan.selected、失败保留勾选（完善中单被服务端拦截计入失败）。
  reject: {
    bucket: 'reject', to: 'submitted', verb: '驳回待接受',
    candidates: (c) => c.candidates.plan(),
    emptyNotice: (c) => c.toast('没有可驳回待接受的已接受条目', true),
    pickSelected: (_m, state, id) => state.plan.selected.delete(id),
    pickFailure: (_m, state, id) => state.plan.selected.add(id),
    loopSync: (c) => c.sync.acceptance(),
    finalSync: (c) => c.sync.acceptance(),
    doneMessage: ({ succeeded, failed }) => `驳回待接受完成：成功 ${succeeded} 条，失败 ${failed} 条`,
    notify: (c, m, { failed }) => c.toast(m.message, failed > 0),
  },
};

function f_acceptItems(components, ids, { single = false } = {}) {
  return f_runBatchTransition(components, BATCH_FLOWS.accept, ids, { single });
}
function f_moveToPlanItems(components, ids) {
  return f_runBatchTransition(components, BATCH_FLOWS.plan, ids, {});
}
function f_removeFromPlanItems(components, ids, { single = false } = {}) {
  return f_runBatchTransition(components, BATCH_FLOWS.unplan, ids, { single });
}
function f_rejectToSubmittedItems(components, ids) {
  return f_runBatchTransition(components, BATCH_FLOWS.reject, ids, {});
}

// ---------- 条目详情（抽屉数据通道；渲染归 View） ----------

// 详情纯读：GET /api/item/<id>，返回条目载荷（非 2xx 抛错）。
function f_loadItemDetail(components, id) {
  return i_fetchApi(`/api/item/${encodeURIComponent(id)}`, {}, components.state.project);
}

// 详情加载：纯读收敛进抽屉状态并返回载荷（非 2xx 抛错，View 关抽屉并提示）。
async function f_loadDrawerItem(components, id) {
  const { state } = components;
  const item = await f_loadItemDetail(components, id);
  state.drawer.item = item;
  return item;
}

// 删除待接受条目（REQ-20260908-003 / REQ-20260923-004）：返回 gitCommit 留痕反馈
// （committed 含 shortHash / failed 带 reason / skipped 说明原因）+ worktree 清理反馈
// （REQ-20261126-005：有关联工作区时为 { path }）；被工作区核对阻止（409）时返回
// { blocked }（原因代码 + 工作区路径，调用方弹「无法删除」对话框）；其余非 2xx 抛错
// （非待接受守卫、条目不存在）。
// force（REQ-20261216-013）：强制删除——请求体带 {"force": true}（服务端与终端 --force
// 同口径）；不带 force 时与原来完全一致（请求无请求体）。
async function f_deleteItemFlow(components, id, { force = false } = {}) {
  const { state } = components;
  const r = await i_fetchApiResponse(`/api/item/${encodeURIComponent(id)}`, force ? { method: 'DELETE', body: { force: true } } : { method: 'DELETE' }, state.project);
  if (r.ok) return { ...r.body, gitCommit: r.body?.gitCommit ?? null, worktree: r.body?.worktree ?? null };
  if (r.status === 409 && r.body?.blocked) return { blocked: r.body.blocked };
  throw i_apiError(r.status, r.statusText, r.body);
}

// REQ-20261126-005：删除进行中标记（卡片「删除中」标注 + 两个删除入口禁用 + 防重复提交）。
// 忙态事实在本域，渲染经 deleteBusyOf 读取、paintDeleteBusy 回调即时重绘；请求返回
//（无论成败）即解除。同一条目在途时 deleteItem 直接早退，不再发第二次请求。
const f_deleteBusy = new Set();
function f_deleteBusyOf(id) {
  return f_deleteBusy.has(id);
}

// ---------- 改标题 / 编辑内容 / 文档与附件 / 搜索（读取与更新通道；渲染归 View） ----------

// 改标题：仅待接受可改（服务端守卫），文档首行三份同步；返回更新后条目。
function f_renameItemTitle(components, id, title) {
  return i_fetchApi(`/api/item/${encodeURIComponent(id)}/title`, {
    method: 'POST',
    body: { title },
  }, components.state.project);
}

// 编辑内容：部分更新（title / description 至少其一）；返回更新后条目。
// project 可选：条目编辑侧栏可跨项目编辑他项目条目（缺省用当前项目）。
function f_editItemContent(components, id, payload, project) {
  return i_fetchApi(`/api/item/${encodeURIComponent(id)}/content`, {
    method: 'POST',
    body: payload ?? {},
  }, project ?? components.state.project);
}

// 文档读取：仅条目目录白名单文档（服务端守卫）；返回文档载荷。
// project 可选：同上（编辑侧栏预读他项目条目 README）。
function f_loadItemDoc(components, id, name, project, source = null) {
  // REQ-20261125-005：source=worktree 读工作区里的条目文档（详情抽屉「切换到工作区」）
  const suffix = source ? `?source=${encodeURIComponent(source)}` : '';
  return i_fetchApi(`/api/item/${encodeURIComponent(id)}/doc/${encodeURIComponent(name)}${suffix}`, {}, project ?? components.state.project);
}

// REQ-20261031-001：测试报告一键生成（基本信息「代码检视」按钮）——服务端先出开发代码变更
//（纯 git 分析）再跑覆盖率（整体测试运行），两块独立返回；覆盖率失败不吞掉变更报告。
function f_generateItemReport(components, id) {
  return i_fetchApi('/api/testing/case-report', { method: 'POST', body: { item: id } }, components.state.project);
}

// 服务版本预检探针（BUG-20260909-010 / REQ-20260910-028）：GET 占位附件端点，原始响应形态
// （不抛错）。命中「未知接口：」404 = 服务进程早于截图功能上线；保守放行口径（2xx / 业务
// 4xx / 网络异常）归 View 判定。
function f_probeItemAttachmentRoute(components) {
  return i_fetchApiResponse('/api/item/REQ-20990101-999/attachment/probe.png', {}, components.state.project);
}
// 附件读取：收敛为 { contentType, content }（View 展示图片 / 下载所需最小元数据）；
// 非 2xx 抛错（扩展名白名单守卫）。
async function f_loadItemAttachment(components, id, name) {
  const res = await i_fetchApiResponse(
    `/api/item/${encodeURIComponent(id)}/attachment/${encodeURIComponent(name)}`,
    {},
    components.state.project,
  );
  if (!res.ok) throw i_apiError(res.status, res.statusText, res.body);
  return { contentType: res.headers['Content-Type'], content: res.text ?? '' };
}

// ---------- 条目文档增强（已渲染文档的业务性接管；BUG-20260908-021 / BUG-20260909-005 / REQ-20260909-009） ----------

// 文档资源路径规则与链接能力预检：返回数据，不接收 DOM 节点。
function f_docDemoUrl(components, itemId, name) {
  return i_apiUrl(`/api/item/${encodeURIComponent(itemId)}/demo/${encodeURIComponent(name)}`, components.state.project);
}

// REQ-20261107-003：界面演示内嵌——demo-embed 端点 URL（iframe src）与预检原始响应形态
// （不抛错保留状态码；失败态与重试数据源由编排层判定）。均固定约定文件 ui-demo.html。
// BUG-20261126-007：source=worktree 时追加 ?source=worktree（工作区视图装载工作区条目目录
// 里的演示，i_apiUrl 对已带查询串的路径自动改用 & 拼 project 参数）。
function f_uiDemoEmbedUrl(components, itemId, source = null) {
  const suffix = source ? `?source=${encodeURIComponent(source)}` : '';
  return i_apiUrl(`/api/item/${encodeURIComponent(itemId)}/demo-embed/ui-demo.html${suffix}`, components.state.project);
}
function f_probeUiDemoEmbed(components, itemId, source = null) {
  const suffix = source ? `?source=${encodeURIComponent(source)}` : '';
  return i_fetchApiResponse(`/api/item/${encodeURIComponent(itemId)}/demo-embed/ui-demo.html${suffix}`, {}, components.state.project);
}
function f_docAttachmentUrl(components, itemId, name) {
  return i_apiUrl(`/api/item/${encodeURIComponent(itemId)}/attachment/${encodeURIComponent(name)}`, components.state.project);
}
function f_probeDemoLink(href) { return fetch(href); }

// 新建表单的业务入口：校验、附件能力预检和防重复提交统一处理。
// View 提供输入值与界面回调；请求固定使用开始提交时的项目，切项目后不改新页面。
function f_createNewFormActions(components) {
  let busy = false;
  async function submit(input, { accept = false } = {}) {
    if (busy) return;
    const { type, title: rawTitle, description: rawDescription, attachments = [], targetConfirmed } = input;
    const title = String(rawTitle || '').trim(), description = String(rawDescription || '').trim();
    if (!targetConfirmed) { components.toast('目标项目未确认，无法创建', true); return; }
    if (!title) { components.toast('标题不能为空', true); return; }
    const project = components.state.project;
    const requestComponents = { state: { project } };
    const current = () => components.state.project === project;
    busy = true;
    components.setBusy(true);
    try {
      if (attachments.length) {
        const supported = await f_itemAttachmentSupport(requestComponents);
        if (!current()) return;
        if (!supported) {
          components.toast('创建失败：看板服务版本过旧，提交会丢弃截图。请在终端运行 atb serve 自动重启过旧服务，然后重试', true);
          return;
        }
      }
      const result = await f_submitNewItem(requestComponents, { type, title, description, attachments }, { accept });
      if (!current()) return;
      components.closeModal();
      components.toast(accept ? `✓ 已创建 ${result.item.id}（已接受）` : `✓ 已创建 ${result.item.id}（待接受）`);
      if (components.state.view !== 'status') components.setView('status');
      await components.poll();
    } catch (error) {
      if (current()) components.toast(`创建失败：${error.message}`, true);
    } finally {
      busy = false;
      components.setBusy(false);
    }
  }
  return { submit };
}

// ---------- 条目域纯规则（无状态数据 / 文案 / 解析规则；View 留同名薄壳委托） ----------

// 描述节标题：需求 / Bug 的 README 首节数据口径（编辑面板读取与保存共用）。
function f_descHeadingOf(it) {
  return it.type === 'bug' ? '## 现象' : '## 描述';
}

// 从 README 全文截取描述节原文（去首尾空行）；缺节返回 null。
function f_extractDocSection(text, heading) {
  const lines = String(text ?? '').split('\n');
  const start = lines.findIndex((l) => l.trim() === heading);
  if (start === -1) return null;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^##\s/.test(lines[i])) { end = i; break; }
  }
  return lines.slice(start + 1, end).join('\n').replace(/^\n+/, '').replace(/\n+$/, '');
}

// 1 基源行块解析（适配自 req-disc parseBlocks，为与 marked 顶层节点 1:1 配对做了 CommonMark 化增强：
// 松散列表跨空行合并、缩进续行/嵌套栅栏并入、段后未缩进懒续行并入、围栏按开栏记号长度收束、
// 引用跨空行分块、异族列表相邻分块。返回 {kind, start, end, text}，start/end 为 1 基闭区间）
function f_docKindOfLine(l) {
  if (/^\s*(```|~~~)/.test(l)) return 'fence';
  if (/^#{1,6}\s+\S/.test(l)) return 'heading';
  if (/^\s*([-*+]|\d+[.)])\s+/.test(l)) return 'list';
  if (/^>/.test(l)) return 'quote';
  if (/^\s*\|.*\|/.test(l)) return 'table';
  if (/^(---|\*\*\*|___)\s*$/.test(l)) return 'hr';
  if (/^<\/?\w+/.test(String(l).trim())) return 'html';
  return 'para';
}

function f_parseDocBlocks(md) {
  const lines = String(md ?? '').split('\n');
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    if (!lines[i].trim()) { i++; continue; }
    const start = i; // 0 基
    const kind = f_docKindOfLine(lines[i]);
    if (kind === 'fence') {
      const open = /^\s*(`{3,}|~{3,})/.exec(lines[i])[1];
      i++;
      while (i < lines.length) {
        const cl = /^\s*(`{3,}|~{3,})\s*$/.exec(lines[i]);
        if (cl && cl[1][0] === open[0] && cl[1].length >= open.length) { i++; break; } // 同字符且不短于开栏记号
        i++;
      }
      blocks.push({ kind, start: start + 1, end: i, text: lines.slice(start, i).join('\n') });
      continue;
    }
    if (kind === 'heading' || kind === 'hr') {
      blocks.push({ kind, start: start + 1, end: start + 1, text: lines[start] });
      i++;
      continue;
    }
    if (kind === 'list' || kind === 'quote') {
      const fam = (l) => (/^\s*\d+[.)]\s/.test(l) ? 'ol' : 'ul'); // 列表族（有序/无序）
      const family = fam(lines[start]);
      let last = lines[start]; // 上一吸收行：懒续行只跟在段文本后，不跟在围栏收束行后
      i++;
      while (i < lines.length) {
        const l = lines[i];
        if (!l.trim()) {
          // 空行前瞻：松散列表跨空行合并同类同族行/缩进续行；引用跨空行即分块（marked 同口径）
          if (kind === 'quote') break;
          let j = i;
          while (j < lines.length && !lines[j].trim()) j++;
          if (j < lines.length && ((f_docKindOfLine(lines[j]) === 'list' && fam(lines[j]) === family) || /^\s+\S/.test(lines[j]))) { i = j; last = lines[j - 1]; continue; }
          break;
        }
        const lk = f_docKindOfLine(l);
        if (/^\s+\S/.test(l)) { i++; last = l; continue; } // 缩进续行（含嵌套栅栏/子列表）
        if (lk === kind && fam(l) === family) { i++; last = l; continue; } // 同族同类行
        if (lk === 'para' && last.trim() && f_docKindOfLine(last) !== 'fence') { i++; last = l; continue; } // 懒续行
        break; // 其余（异族列表/标题/围栏/表格等）：顶层新块
      }
      blocks.push({ kind, start: start + 1, end: i, text: lines.slice(start, i).join('\n') });
      continue;
    }
    // para / table / html：连续同类非空行合并
    i++;
    while (i < lines.length && lines[i].trim() && f_docKindOfLine(lines[i]) === kind) i++;
    blocks.push({ kind, start: start + 1, end: i, text: lines.slice(start, i).join('\n') });
  }
  return blocks;
}

// 配对校验：渲染元素文本应是块源文本（仅留字母数字后）的子序列——marked 只删改标记不改字符顺序
function f_docBlockMatches(elText, blockText) {
  const hay = String(blockText ?? '').replace(/[^\p{L}\p{N}]/gu, '');
  const needle = String(elText ?? '').replace(/[^\p{L}\p{N}]/gu, '');
  if (!needle) return true; // hr 等无文本元素
  let k = 0;
  for (const ch of hay) {
    if (ch === needle[k] && ++k >= needle.length) return true;
  }
  return false;
}

// 选区 → 源行范围换算（段内/围栏内精确到行，其余取整块）。
// BUG-20261204-009 恢复：REQ-20261201-005（3d417870）删讨论模块时误删，文档右键引用仍依赖。
// BUG-20261204-009 补口径（SC-08）：跨源行段落在渲染里合并成单行，行数换算探不到末行；
// 选区一直取到块末时，行范围应覆盖到源文件的块末行（endAtBlockEnd 由调用方按选区终点判定）。
function f_docSelLines(blockStart, blockEnd, kind, beforeText, selText, endAtBlockEnd = false) {
  if (kind !== 'para' && kind !== 'fence') return { start: blockStart, end: blockEnd };
  const off = kind === 'fence' ? 1 : 0; // 围栏渲染文本不含首行 ``` 围栏
  const start = blockStart + off + beforeText.split('\n').length - 1;
  const end = endAtBlockEnd
    ? Math.max(start, blockEnd - off)
    : Math.min(blockEnd - off, start + selText.split('\n').length - 1);
  return { start, end };
}

// 文档讨论引用的磁盘路径：需求单 / 独立 Bug / 归属需求 Bug 三态；无项目根给相对路径。
function f_docRefPath(projectRoot, itemId, name, parent = null) {
  let rel;
  if (itemId.startsWith('REQ-')) {
    rel = `agent-team-board/data/requirements/${itemId}/${name}`;
  } else if (parent) {
    rel = `agent-team-board/data/requirements/${parent}/bugs/${itemId}/${name}`;
  } else {
    rel = `agent-team-board/data/bugs/${itemId}/${name}`;
  }
  return projectRoot ? `${projectRoot}/${rel}` : rel;
}

// 组装剪贴板文本：自包含（分区标记+单号+文档名+行范围+路径[+原文]），Agent 不打开看板也能定位；
// REQ-20260914-004 追加「讨论要求」：改文件同轮同步 commit、message 含单号+问题摘要+回答摘要、
// 回显本轮 commit log 与 commit 号（约定层面，看板不校验执行结果）；
// BUG-20260914-019 末尾恰追加一个换行：用户粘贴后光标已在新行，随后输入的问题与提示词明确分行
function f_buildDocRef({ id, name, path, start, end, text, workspace }) {
  const lines = [
    '【文档讨论引用】',
    `${id} / ${name} ${start === end ? `第 ${start} 行` : `第 ${start}–${end} 行`}`,
    `文档：${path}`,
  ];
  if (workspace) lines.push(`工作区：${workspace.root}`, `工作区文档：${workspace.document}`);
  if (text != null && text !== '') lines.push('原文：', text);
  if (workspace) {
    lines.push('', '【讨论要求】以该工作区里的代码和文档为准。若上方引用来自看板目录，先在工作区文档核对对应段落；确认后的修改写回该工作区，由条目流程统一停放或收口。');
    return lines.join('\n') + '\n';
  }
  lines.push(
    '',
    '【讨论要求】请在本轮及后续讨论中遵守：',
    '1. 围绕上方引用（文档路径 + 源码行范围）展开讨论与修改。',
    '2. 每轮回答中如需修改相关文件：修改完成后同轮同步执行 git commit，不留未提交改动。',
    `3. commit message 须包含：条目单号（如 ${id}）、本轮用户问题摘要、本轮回答（改动）摘要。`,
    '4. 每轮回答回显本轮 commit log 与 commit 号（短哈希即可）。',
  );
  return lines.join('\n') + '\n';
}

// ---------- 截图本地规则（新建表单；白名单 / 命名 / 大小与张数上限归条目域） ----------

const f_SHOT_MAX_COUNT = 9;               // 张数上限（design.md 定稿：README 建议 ≤9）
const f_SHOT_MAX_BYTES = 8 * 1024 * 1024; // 单张上限，与 core.ATTACHMENT_MAX_BYTES / /api/fs/raw 一致
const f_SHOT_IMAGE_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico', 'bmp', 'avif'];
const f_SHOT_MIME_EXT = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp',
  'image/svg+xml': 'svg', 'image/x-icon': 'ico', 'image/bmp': 'bmp', 'image/avif': 'avif',
};

function f_shotExtOf(name) {
  const m = /\.([a-z0-9]+)$/i.exec(String(name || '').trim());
  return m ? m[1].toLowerCase() : '';
}

// 粘贴的剪贴板图片自动命名：paste-<毫秒时间戳>.<后缀>（MIME 推断，未知兜底 png；无路径、白名单后缀）
function f_shotPasteName(file) {
  const fromName = f_shotExtOf(file.name);
  const ext = f_SHOT_IMAGE_EXT.includes(fromName)
    ? fromName
    : (f_SHOT_MIME_EXT[String(file.type || '').toLowerCase()] || 'png');
  return `paste-${Date.now()}.${ext}`;
}

function f_shotSizeText(n) {
  return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`;
}

// 本地即时校验规则：返回错误文案或 null。count 为当前已入列张数（View 状态经参传入，
// action 不持有列表状态）；不合法的项不进入缩略图列表，单张失败不影响其余。
function f_shotValidate(name, size, count) {
  if (!f_SHOT_IMAGE_EXT.includes(f_shotExtOf(name))) return `仅支持 ${f_SHOT_IMAGE_EXT.join(' / ')}：${name}`;
  if (size > f_SHOT_MAX_BYTES) return `截图 ${(size / 1024 / 1024).toFixed(1)}MB 超过 8MB 上限（${name}）`;
  if (count >= f_SHOT_MAX_COUNT) return `截图最多 ${f_SHOT_MAX_COUNT} 张，已达上限`;
  return null;
}

// ---------- 附件端点版本预检（BUG-20260909-010 / REQ-20260910-028 判定口径收归本域） ----------

// 带截图提交前的服务能力预检：探针（probeItemAttachmentRoute / probeDiscussionAttachmentRoute）
// 命中「未知接口」= 服务进程早于附件功能上线 → false（View 拒绝提交给自愈指引，不静默丢截图）；
// 保守放行口径：2xx / 业务 4xx / 网络异常一律 true，不放大误伤面。
async function f_itemAttachmentSupport(components) {
  try {
    const r = await f_probeItemAttachmentRoute(components);
    if (r.ok) return true;
    return !(typeof r.body?.error === 'string' && r.body.error.startsWith('未知接口：'));
  } catch {
    return true; // 预检网络异常等：放行，不放大误伤面
  }
}

// ---------- 反馈截图能力预检（REQ-20261210-008 判定口径收归本域） ----------

// 能力探针：GET /api/feedback/capability（本功能上线的服务返回成功；服务进程早于本功能上线时
// 该路由未注册，落进统一「未知接口」404 兜底）。原始响应形态（不抛错），判定归 feedbackShotSupport。
function f_probeFeedbackCapability(components) {
  return i_fetchApiResponse('/api/feedback/capability', {}, components.state.project);
}

// 带截图反馈提交前的服务能力预检：探针命中「未知接口」= 服务进程早于反馈截图功能上线，
// 提交会静默丢图 → false（View 拦截提交给 atb serve 自愈指引）；不指向条目附件探针——
// 只靠条目附件探针会放过「支持条目附件但不支持反馈截图」的中间版本服务。
// 保守放行口径与 f_itemAttachmentSupport 一致：2xx / 业务 4xx / 网络异常一律 true。
async function f_feedbackShotSupport(components) {
  try {
    const r = await f_probeFeedbackCapability(components);
    if (r.ok) return true;
    return !(typeof r.body?.error === 'string' && r.body.error.startsWith('未知接口：'));
  } catch {
    return true; // 预检网络异常等：放行，不放大误伤面
  }
}

// ---------- 条目列表状态查询 / 资格口径（读 components.state，无 DOM；View 留同名薄壳委托） ----------

// 搜索叠加已随 REQ-20261207-002 取消：列表与各勾选池恒为全量（关键词命中只呈现在右侧
// #searchPanel 结果面板，不再充当筛选器），函数保留为恒等薄壳以维持既有调用点。
function f_searchVisibleItems(components, items) {
  void components;
  return items;
}

// 待接受池：批量接受只作用于搜索可见行；档位不收窄勾选资格（REQ-20260906-015 / BUG-20260907-016：
// 否则默认待接受档下待接受勾选与可实施勾选无法并存，切档即丢选择）。
function f_submittedItems(components) {
  return f_searchVisibleItems(components, components.state.board?.items || []).filter((it) => it.status === 'submitted');
}

// 已接受池（批量移入计划 / 驳回待接受的资格口径）。
function f_planCandidates(components) {
  return f_searchVisibleItems(components, components.state.board?.items || []).filter((it) => it.status === 'accepted');
}

// 已计划未认领池（批量移出计划 / 开发启动的资格口径）。
function f_implCandidates(components) {
  return f_searchVisibleItems(components, components.state.board?.items || []).filter((it) => it.status === 'planned' && !it.owner);
}

// 开发启动队列预览：已计划未认领，最旧（创建时间）优先，与调度口径一致（REQ-20260908-010）。
function f_plannedQueue(components) {
  return [...(components.state.board?.items || [])]
    .filter((it) => it.status === 'planned' && !it.owner)
    .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a.id).localeCompare(String(b.id)));
}

// REQ-20260908-027 选择按档隔离：当前筛选档 → 勾选集合模块映射；
// 开发中 / 待测试 / 已完成档无可勾选条目，不参与工具条计数与操作。
const f_LANE_SELECTION = { submitted: 'acceptance', accepted: 'plan', planned: 'impl' };
function f_currentLaneSelection(components) {
  const key = f_LANE_SELECTION[components.state.reqFilter];
  return key ? components.state[key].selected : null;
}

// 详情导航：同状态遍历范围（打开时刻冻结，scopeIdsFor 供 openDrawer 落快照）。
function f_scopeIdsFor(components, id) {
  const all = components.state.board?.items || [];
  const me = all.find((it) => it.id === id);
  if (!me) return null;
  return all.filter((it) => it.status === me.status).map((it) => it.id);
}

// 相邻条目计算：优先用打开时冻结的快照（状态流转后导航不漂移，BUG-20260903-001）；
// 快照里的单号可能已被删除，按存活条目剔除防点空；快照缺失回退实时同状态过滤。
function f_drawerNeighbors(components) {
  const { state } = components;
  const all = state.board?.items || [];
  const me = all.find((it) => it.id === state.drawer.id);
  if (!me) return { idx: -1, prev: null, next: null, total: 0 };
  const fallback = all.filter((it) => it.status === me.status).map((it) => it.id);
  const alive = new Set(all.map((it) => it.id));
  const ids = (state.drawer.navIds?.length ? state.drawer.navIds : fallback).filter((id) => alive.has(id));
  const idx = ids.indexOf(me.id);
  const at = (i) => all.find((it) => it.id === ids[i]) || null;
  return {
    idx,
    total: ids.length,
    prev: idx > 0 ? at(idx - 1) : null,
    next: idx >= 0 && idx < ids.length - 1 ? at(idx + 1) : null,
  };
}

// ---------- 条目详情抽屉：文档页签展示规则（规则归 action，View 只按规则渲染） ----------

// 页签文案（页名词 → 中文标签）：固定页签（info）、文档页签与结构化测试页签统一归 action 管理
const f_DOC_LABEL = {
  info: '基本信息',
  'README.md': '说明',
  'ui-demo': '界面演示', // REQ-20261107-003：条目目录存在 ui-demo.html 时显示的内嵌演示页签
  'design.md': '设计',
  'licenses.md': '开源许可', // REQ-20260909-015：条目引用开源库时维护 licenses.md，页签插在「设计」之后
  cases: '测试用例', // REQ-20261007-001：结构化测试用例页签（原 test-cases.md 文档页签升级）
  'test-report.md': '自测报告',
  coverage: '代码检视', // REQ-20261031-001：覆盖率页签升级为代码检视（用例覆盖率 + 关键代码变更两块；与基本信息「代码检视」按钮同名）
};
// 固定文档/结构化页签（必显；证据缺失时渲染层给空态提示，不隐藏——TAB-02）。
// BUG-20261202-005 EXPECT-11：「代码检视」（coverage）页签取消——检视报告只在基本信息
// 摘要区显示，不再作为页签。
const f_DRAWER_FIXED_DOC_TABS = ['README.md', 'design.md', 'cases', 'test-report.md'];
// 结构化测试页签（证据经 testing 域读取展示，不按 docs 存在性判定）。
const f_DRAWER_STRUCTURED_TABS = ['cases'];
// 旧页签名 → 结构化页签映射（旧快照与深链恢复——TAB-03）。
// BUG-20261202-005 EXPECT-13：coverage 归一为 info——旧浏览快照停在已删除的「代码检视」
// 页签时回落基本信息，恢复过程不修改条目、不触发生成。
const f_LEGACY_TAB_ALIASES = { 'test-cases.md': 'cases', coverage: 'info' };
const f_normalizeDrawerTab = (tab) => f_LEGACY_TAB_ALIASES[tab] || tab;

// REQ-20261107-001：结构化页签 → 条目目录 backing 文档映射（cases 页签内容来自 test-cases.md）。
const f_STRUCTURED_BACKING_DOC = { cases: 'test-cases.md' };
function f_backingDocOf(tab) {
  return f_STRUCTURED_BACKING_DOC[tab] || tab;
}

// 文档页签序列：固定序列 + 条件附加——ui-demo（条目载荷 uiDemo 标记，REQ-20261107-003）插
//「说明」之后；licenses.md 插「设计」之后。cases/coverage 为固定结构化页签（REQ-20261007-001）。
// 自测报告为固定页签，直接读取当前查看目录的 test-report.md。
// BUG-20261126-007：演示页签与文档页签同规则——显隐按当前查看目录取标记（工作区视图取
// worktree.uiDemo），该显示时没有、不该显示时有、内容取错目录的三种失真都由此消除。
function f_drawerDocTabs(it, { worktree = false } = {}) {
  const docs = worktree ? it.worktree?.docs : it.docs;
  const demo = worktree ? it.worktree?.uiDemo : it.uiDemo;
  const tabs = [...f_DRAWER_FIXED_DOC_TABS];
  if ((docs || []).includes('licenses.md')) {
    tabs.splice(tabs.indexOf('design.md') + 1, 0, 'licenses.md');
  }
  if (demo) tabs.splice(tabs.indexOf('README.md') + 1, 0, 'ui-demo');
  return tabs;
}

// 页签激活态有效性：info 恒有效；文档/结构化页签以当前序列为准，旧页签名先归一
//（REQ-20261007-001：test-cases.md 深链回落 cases），失效由 View 回落「基本信息」。
// REQ-20261201-005：disc（讨论纪要）页签随讨论模块删除不再存在。
function f_drawerTabValid(tab, it, { worktree = false } = {}) {
  if (tab === 'info') return true;
  return f_drawerDocTabs(it, { worktree }).includes(f_normalizeDrawerTab(tab));
}

// 全局搜索：条目 / 文档 / 文件三路命中；返回搜索载荷。
function f_searchItems(components, q) {
  return i_fetchApi(`/api/search?q=${encodeURIComponent(q ?? '')}`, {}, components.state.project);
}

// REQ-20261007-001：主页面items交互流程，View 注入输入收集与展示回调。
function f_createItemInteractionActions(components) {
  const {
    prepareEditRead, setEditView, fillEditForm, editReadError,
    renderDrawer, activateDrawerTab, showDocPlaceholder, renderItemDoc, showDocState,
    showUiDemoLoading, showUiDemoFrame, showUiDemoFailed, // REQ-20261107-003：演示内嵌三态视图
    focusEditTitle,
    acceptItems: f_acceptItems,
    closeDrawer,
    closeEditPanel,
    confirmDoneGuard,
    editMsg,
    editSide,
    openEditPanel,
    poll,
    postTransition: f_postTransition,
    readEditInput,
    refreshAfterTransition,

    removeFromPlan,
    restoreEditFocus,
    setEditBusy,
    state,
    toast,
    uiConfirm,
    // REQ-20261126-005：删除被工作区核对阻止的对话框 + 删除进行中的忙态重绘回调
    uiDeleteBlocked,
    // REQ-20261216-013：强制删除的危险二次确认框
    uiDeleteForceConfirm,
    paintDeleteBusy
  } = components;

  async function submitEditPanel() {
    if (!editSide.open || editSide.busy) return;
    const { id, project } = editSide;
    const input = readEditInput();
    const title = String(input.title || '').trim(), desc = String(input.desc || '');
    if (!title) {
      editMsg('标题不能为空', true); // 面板内反馈，不发写请求
      focusEditTitle();
      return;
    }
    if (title === editSide.origTitle && desc.trim() === editSide.origDesc.trim()) {
      editMsg('标题与描述均无变化'); // 明确提示，不发写请求，面板保持
      return;
    }
    editSide.busy = true; setEditBusy(true);
    editMsg('保存中…');
    try {
      await i_itemsActions.editItemContent({ state }, id, { title, description: desc.trim() }, project);
    } catch (e) {
      editSide.busy = false; setEditBusy(false); // 失败恢复操作且保留草稿，可重试或取消
      editMsg(`保存失败：${e.message}`, true);
      return;
    }
    const opener = editSide.opener;
    closeEditPanel({ focus: false });
    toast(`✓ ${id} 标题与描述已更新`);
    await poll();
    if (state.drawer.id === id) await refreshDrawer(); // 详情打开该条目：编辑层关闭后详情仍保留并刷新
    restoreEditFocus(opener, id); // 看板已重渲染：入口失联时按编号回落找回
  }

  async function editItem(id, opener = null) {
    const it = (state.board?.items || []).find((x) => x.id === id) || state.drawer.item;
    if (!it || it.status !== 'submitted') return;
    if (editSide.busy) {
      toast('正在保存上一条编辑，请稍候', true); // 保存中不得被静默覆盖（草稿取舍待确认口径下的保守策略）
      return;
    }
    if (editSide.open && editSide.id === id) return; // 重复点击同一入口不叠加面板、不重置草稿
    await openEditPanel(id, it, opener);
  }

  async function deleteItem(id) {
    const it = (state.board?.items || []).find((x) => x.id === id) || state.drawer.item;
    if (!it || it.status !== 'submitted') return;
    if (f_deleteBusy.has(id)) return; // 删除进行中：重复点击不再发请求（REQ-20261126-005）
    // 条目有关联工作区时确认框多一行「删除时将一并清理」说明并给出工作区路径
    const ok = await uiConfirm({
      title: `删除 ${id}？`,
      message: `「${it.title}」仍在待接受阶段；删除将移除整个条目目录（含全部文档），并一并删除归属本条目、专属且已提交的测试文件；测试文件有未提交改动时会阻止删除；看板层面不可恢复，并将同步产生一条 git 提交留痕。`,
      confirmText: '删除',
      danger: true,
      worktree: it.worktree?.path ? { path: it.worktree.path } : null,
    });
    if (!ok) return;
    let r = null;
    let fetchError = null;
    let force = false; // REQ-20261216-013：被拦对话框确认强制后，重试请求带 force:true
    while (true) {
      f_deleteBusy.add(id);
      paintDeleteBusy?.(id, true); // 忙态标注与入口禁用随渲染写入
      r = null;
      fetchError = null;
      try {
        // 删除委托 action（gitCommit 留痕反馈归一：committed/failed/skipped/null；blocked 为
        // 工作区核对阻止，条目与工作区原样保留）
        r = await i_itemsActions.deleteItemFlow({ state }, id, force ? { force: true } : {});
      } catch (e) {
        fetchError = e;
      }
      f_deleteBusy.delete(id);
      paintDeleteBusy?.(id, false); // 忙态解除（含被阻止路径：条目还在，入口恢复可用）
      if (fetchError) {
        toast(fetchError.message, true);
        return;
      }
      if (!r.blocked) break;
      // REQ-20261216-013：被拦对话框——「强制删除」入口返回 'force'；人工在危险二次确认框
      // 确认后带 force 重试，取消则不发任何请求、现场原样（原删除入口仍可用）。强制后再被拦
      //（仅 Git 硬故障一种可能）回到同一对话框，原因更新为 Git 错误，仍走同一条确认通道。
      const choice = await uiDeleteBlocked?.({ id, blocked: r.blocked });
      if (choice !== 'force') return;
      if (!await uiDeleteForceConfirm?.({ id })) return;
      force = true;
    }
    const gc = r.gitCommit;
    const cleaned = r.worktree ? '，已清理关联工作区' : '';
    const lines = [];
    if (gc?.status === 'failed') lines.push(`已删除 ${id}${cleaned}，但${gc.reason || '同步提交失败：请在终端人工补提交该删除差异'}`);
    else if (gc?.status === 'committed') lines.push(`✓ 已删除 ${id}${cleaned}（提交 ${gc.shortHash}）`);
    else if (gc) lines.push(`✓ 已删除 ${id}${cleaned}（${gc.reason || '已跳过同步提交'}）`);
    else lines.push(`✓ 已删除 ${id}${cleaned}`);
    if (r.removed?.length) {
      lines.push(`同步删除 ${r.removed.length} 个测试文件：`, ...r.removed);
    }
    if (r.manual?.length) {
      lines.push('未自动删除，请人工检查：');
      for (const m of r.manual) lines.push(`${m.path}（${m.reason}）`);
    }
    if (lines.length > 1) {
      lines.push('（不带单号也未登记为独占的夹具，系统无法识别，请人工检查）');
      toast(lines[0], gc?.status === 'failed', null, { lines, stayMs: 8500 });
    } else toast(lines[0], gc?.status === 'failed');
    if (state.drawer.id === id) closeDrawer();
    await poll();
  }

  async function attemptTransition(id, to, label) {
    if (to === 'accepted') {
      const cur = (state.board?.items || []).find((x) => x.id === id);
      if (cur && cur.status === 'planned') return removeFromPlan([id]); // 已计划 → 已接受 = 移出计划
      return f_acceptItems([id]);
    }
    label = label || i_itemsActions.ACTION_LABEL[to] || to;
    // BUG-20260907-009：window.confirm 冻结内置浏览器，改页面内异步确认对话框
    if (!await uiConfirm({ title: `确定「${label}」 ${id}？`, confirmText: label })) return;
    try {
      if (to === 'done') {
        // REQ-20260911-007：确认完成再经待人工决策防呆（未答项二次确认 → force）
        const guard = await confirmDoneGuard(id);
        if (!guard.proceed) return;
        await f_postTransition(id, to, { force: guard.force });
      } else {
        await f_postTransition(id, to);
      }
      toast(`✓ ${id} 已${label}`);
      await refreshAfterTransition();
    } catch (e) {
      toast(e.message, true);
    }
  }

  function undoActionTo(id, undoTo) {
    return {
      label: '撤销',
      run: async () => {
        try {
          await f_postTransition(id, undoTo);
          toast(`↩ 已撤销 ${id}，状态已回退`);
          await refreshAfterTransition();
        } catch (e) {
          // 常见：超过撤销窗口后状态已被其他操作变更，服务端按状态机拒绝
          toast(`撤销失败：${e.message}`, true);
        }
      },
    };
  }

  function undoActionFor(id, to) {
    // 撤销映射委托 action（undoTargetFor）
    const undoTo = i_itemsActions.undoTargetFor(to);
    return undoTo ? undoActionTo(id, undoTo) : null;
  }

  async function drawerAction(id, to, label) {
    label = label || i_itemsActions.ACTION_LABEL[to] || to;
    try {
      if (to === 'accepted') {
        // accepted 目标有三种来源：待接受「接受」走批量接受；已计划「移出计划」走批量移入
        //（REQ-20260910-011）；待测试（开发中已上报）「退回已接受（交回分析）」走直接流转
        //（REQ-20261204-005）——免确认点击即流转（与「退回已计划」同形态），成功 toast 首版
        // 不附撤销（撤销需恢复上报标记与实施占用，语义复杂，口径同退回已计划）；未上报的
        // 开发中条目不会走到这里（按钮不渲染），服务端仍按状态机防呆兜底拒绝。
        const cur = (state.board?.items || []).find((x) => x.id === id) || state.drawer.item;
        if (cur && cur.status === 'planned') return await removeFromPlan([id], { single: true });
        if (cur && cur.status === 'in-progress') {
          await f_postTransition(id, to);
          toast(`✓ ${id} 已${label}`);
          await refreshAfterTransition();
          return;
        }
        return await f_acceptItems([id], { single: true });
      }
      if (to === 'done') {
        const guard = await confirmDoneGuard(id);
        if (!guard.proceed) return;
        await f_postTransition(id, to, { force: guard.force });
      } else {
        await f_postTransition(id, to);
      }
      // REQ-20260927-003：退回已计划（in-progress → planned）首版不附撤销——撤销需把单重新
      // 置回开发中并恢复占用，语义复杂；「移入计划」（accepted → planned）的撤销口径不变。
      const cur = (state.board?.items || []).find((x) => x.id === id) || state.drawer.item;
      const undo = (to === 'planned' && cur && cur.status === 'in-progress') ? null : undoActionFor(id, to);
      toast(`✓ ${id} 已${label}`, false, undo);
      await refreshAfterTransition();
    } catch (e) {
      toast(e.message, true);
    }
  }


  async function loadEditContent() {
    const token = editSide.seq, { id, project, heading } = editSide;
    editSide.busy = false; setEditBusy(false); prepareEditRead(); setEditView('loading');
    try {
      const res = await f_loadItemDoc({ state }, id, 'README.md', project);
      if (!editSide.open || token !== editSide.seq) return;
      const desc = f_extractDocSection(res.content, heading);
      if (desc == null) throw new Error(`README 缺少「${heading}」节，无法编辑描述`);
      editSide.origDesc = desc; fillEditForm(editSide.origTitle, desc); setEditView('form'); focusEditTitle();
    } catch (e) { if (editSide.open && token === editSide.seq) { editReadError(e.message); setEditView('error'); } }
  }
  // 私有：清理只操作已合回的条目，并刷新当前详情。atCurrent（BUG-20261129-008）：
  // 人工已在确认框里选定当前 dev 版本，请求体声明 atCurrent，服务端在该版本上重新复验。
  // BUG-20261202-007：接口改为异步任务——立即返回句柄（accepted + task）后不再同步等结论，
  // 进行中阶段与最终结论由详情提示条的任务轮询展示与提示；互斥冲突（conflict）如实提示不新起任务。
  async function retryWorkspaceCleanup(id, { atCurrent = false } = {}) {
    try {
      const result = await i_fetchApi(`/api/item/${encodeURIComponent(id)}/worktree-cleanup`,
        { method: 'POST', ...(atCurrent ? { body: { atCurrent: true } } : {}) }, state.project);
      if (result.conflict) { toast(result.reason || '该条目的收口复验已在进行中，请等待完成后再发起', true); return; }
      if (state.drawer.id === id) await refreshDrawer();
    } catch (e) { toast(e.message, true); }
  }
  // BUG-20261202-007：收口复验任务运行态轮询（详情提示条进行中阶段 / 结论回填的数据源）。
  async function fetchCleanupTask(id) {
    return i_fetchApi(`/api/item/${encodeURIComponent(id)}/worktree-cleanup/task`, {}, state.project);
  }
  // BUG-20261204-004：解除清理记录（人工专属，看板确认框发起）——服务端同步解除并返回与 CLI
  // --release --json 同族的结果对象；被拒绝时非 2xx 抛错，error 文案由确认框原样展示并保留
  // 已填原因供重试。
  async function releaseWorktreeCleanup(id, reason) {
    return i_fetchApi(`/api/item/${encodeURIComponent(id)}/worktree-cleanup/release`,
      { method: 'POST', body: { reason } }, state.project);
  }
  // REQ-20261210-002：取消合入（人工专属，看板弹窗发起）——服务端创建回退单与复制单两个待接受
  // 需求单并返回结果对象（source / reason / revert / copy）；被拒绝时非 2xx 抛错，error 文案由
  // 弹窗原样展示并保持可重试。
  async function cancelMerge(id, reason) {
    return i_fetchApi(`/api/item/${encodeURIComponent(id)}/cancel-merge`,
      { method: 'POST', body: { reason } }, state.project);
  }
  // REQ-20261210-012：取消发布（人工专属，看板弹窗发起）——已完成条目回退的唯一通道，与取消合入
  // 同构（服务端共用回退单 + 复制单创建逻辑）；被拒绝时非 2xx 抛错，error 文案由弹窗原样展示
  // 并保持可重试。
  async function cancelPublish(id, reason) {
    return i_fetchApi(`/api/item/${encodeURIComponent(id)}/cancel-publish`,
      { method: 'POST', body: { reason } }, state.project);
  }
  // BUG-20261130-003：详情首屏不内联核对 dev 提交——工作区复验视图（含同步 Git 核对）经本动作
  // 在抽屉打开后异步补齐；Git 失败向上抛错，由调用方降级为复验信息区提示，不影响详情其余部分。
  async function fetchWorktreeView(id) {
    return i_fetchApi(`/api/item/${encodeURIComponent(id)}/worktree`, {}, state.project);
  }
  async function refreshDrawer() {
    const drawer = state.drawer, project = state.project;
    if (!drawer.id) return;
    const wasDemoTab = drawer.tab === 'ui-demo'; // REQ-20261107-003：进入时是否在演示页签（回落判定基准）
    const mine = () => state.drawer === drawer && state.project === project;
    try {
      // BUG-20261203-005：详情改走带耗时观测的读取——requestMs 覆盖 fetch 发起到响应体读完
      // （含网络投递的端到端耗时），请求 ID 取自回包 x-request-id，与服务端 perf.log 关联。
      const detail = await i_fetchApiMeasured(`/api/item/${encodeURIComponent(drawer.id)}`, {}, project);
      const item = detail.body;
      if (!mine()) return;
      drawer.item = item;
      // REQ-20261125-005：查看期间工作区被合回删除 → 自动切回看板目录并提示（SPEC-09 异常）。
      // 工作区字段消失必然改变详情载荷，重渲染后下方既有的 doc 重载按新数据源取看板目录内容。
      if (i_appActions.syncWorktreeOnDetail) i_appActions.syncWorktreeOnDetail(item);
      const j = JSON.stringify(item);
      // BUG-20261203-005：浏览器侧耗时记录——renderMs 为数据就绪到详情渲染完成；记录只留
      // 浏览器内存诊断入口 window.boardPerf，不上报服务端。
      const dataReadyAt = performance.now();
      const f_recordBoardPerfEntry = () => i_recordBoardPerf({
        requestId: detail.requestId,
        requestMs: detail.requestMs,
        renderMs: performance.now() - dataReadyAt,
      });
      if (j === drawer.itemJson) { f_recordBoardPerfEntry(); return; }
      drawer.itemJson = j; renderDrawer();
      f_recordBoardPerfEntry();
      if (drawer.doc) {
        const cur = drawer.doc;
        if (i_appActions.wtDrawerSourceOf?.(drawer.id) === 'worktree' || item.docs.includes(f_backingDocOf(cur))) await loadDoc(cur, false);
        else { drawer.doc = null; if (drawer.tab === cur) activateDrawerTab(cur === 'test-report.md' ? cur : 'info'); else showDocPlaceholder(); }
      }
      // REQ-20261107-003：演示页签刷新重建——详情重渲染后仍在演示页签则重新预检装载内嵌框架；
      // 演示文件被删除时页签已回落「说明」，补载说明内容，不残留旧演示画面。
      if (drawer.tab === 'ui-demo') await loadUiDemoFrame();
      else if (wasDemoTab) await loadDoc(drawer.tab, false);
    } catch (e) { if (mine()) { toast(e.message, true); closeDrawer(); } }
  }
  async function loadDoc(name, setActive) {
    const drawer = state.drawer, project = state.project;
    if (!drawer.id) return;
    const seq = drawer.docSeq = (drawer.docSeq || 0) + 1;
    // 迟到的回包复核当前页签：文档区此刻归另一个页签（如「界面演示」的加载态/画面）时不得覆盖它，
    // 与 loadUiDemoFrame 的页签复核同口径。「基本信息」「讨论」页签不占文档区，仍按原逻辑渲染进隐藏的文档区。
    const mine = () => state.drawer === drawer && state.project === project && drawer.docSeq === seq
      && (drawer.tab === 'info' || drawer.tab === 'disc' || f_normalizeDrawerTab(drawer.tab) === name);
    // REQ-20261125-005：工作区数据源（切换后或重试时）——文档缺失/读取失败在文档区如实提示
    const source = i_appActions.wtDrawerSourceOf?.(drawer.id) || null;
    try {
      // REQ-20261107-001：结构化页签按 backing 文档名读取（cases → test-cases.md），页签态仍按页签名键控
      const res = await f_loadItemDoc({ state }, drawer.id, f_backingDocOf(name), project, source);
      if (!mine()) return;
      drawer.doc = name; drawer.docContents ||= {}; drawer.docContents[name] = res.content;
      renderItemDoc(res.content, name);
      if (setActive) activateDrawerTab(name);
    } catch (e) {
      if (!mine()) return;
      if (source === 'worktree' && showDocState) {
        // 工作区读取失败：目录无效（409）/ 文档缺失（404）/ 其他失败都在文档区如实提示。
        // drawer.doc 记为该文档：当前页签展示的就是它的错误态，「重试」按它重读。
        const message = String(e.message || e);
        drawer.doc = name;
        showDocState(message.includes('工作区中未找到') ? 'missing' : (message.includes('工作区目录无效') ? 'missing-invalid' : 'failed'), message.includes('工作区目录无效') ? message : '');
        return;
      }
      toast(e.message, true);
    }
  }

  // REQ-20261125-005：切换数据源 / 点「重试」后重读当前页签文档（保持停留页签不变）。
  // 经模块级引用暴露给 View 层（导出对象在模块顶层静态装配，闭包函数运行期挂接）。
  function reloadDrawerDoc() {
    const drawer = state.drawer;
    if (!drawer.id || !drawer.doc) return;
    return loadDoc(drawer.doc, false);
  }
  f_reloadDrawerDocRef = reloadDrawerDoc;

  // REQ-20261107-003：界面演示内嵌装载——预检 demo-embed 端点（原始响应），成功装载 iframe，
  // 失败保留页签给失败态与重试。seq + 页签复核隔离迟到回调（切页签 / 切条目后旧预检不落画面）。
  // BUG-20261126-007：按当前查看目录取显隐标记与数据源——工作区视图取 worktree.uiDemo 并带
  // source=worktree 预检/装载；工作区目录无效（409）或文件缺失（404）时失败态直接展示原因，
  // 「重试」按同一数据源重读（refreshDrawer / 页签重建路径读取本函数，自动携带新数据源）。
  async function loadUiDemoFrame() {
    const drawer = state.drawer, project = state.project, id = drawer.id, it = drawer.item;
    if (!id || !it) return;
    const source = i_appActions.wtDrawerSourceOf?.(drawer.id) || null;
    if (!(source === 'worktree' ? it.worktree?.uiDemo : it.uiDemo)) return;
    if (drawer.tab !== 'ui-demo') return;
    const seq = drawer.uiDemoSeq = (drawer.uiDemoSeq || 0) + 1;
    const mine = () => state.drawer === drawer && state.project === project
      && drawer.uiDemoSeq === seq && drawer.tab === 'ui-demo';
    showUiDemoLoading();
    let res;
    try {
      res = await f_probeUiDemoEmbed({ state }, id, source);
    } catch {
      if (mine()) showUiDemoFailed('网络异常或看板服务不可用');
      return;
    }
    if (!mine()) return;
    if (res.ok) {
      showUiDemoFrame(f_uiDemoEmbedUrl({ state }, id, source));
      return;
    }
    showUiDemoFailed(res.body && typeof res.body.error === 'string' ? res.body.error : `${res.status} ${res.statusText}`);
  }

  return { loadEditContent, refreshDrawer, retryWorkspaceCleanup, releaseWorktreeCleanup, cancelMerge, cancelPublish, fetchWorktreeView, fetchCleanupTask, loadDoc, loadUiDemoFrame, submitEditPanel, editItem, deleteItem, attemptTransition, undoActionTo, undoActionFor, drawerAction,
    // REQ-20261211-007 SC-2：一键创建特性开关需求单（闭包形态转发到导出面的 f_createFeatureFlagItem）
    createFeatureFlagItem: (id, title) => f_createFeatureFlagItem({ state }, id, title) };
}

// 完善徽标的三态与存量缺字段回退口径。
const REFINE_BADGE = {
  unrefined: { label: '未完善', cls: 'rf-unrefined', hint: '已接受未完善：可由 AI 分析任务补全文档；点击查看 AI 分析面板' },
  refining: { label: '完善中', cls: 'rf-refining', hint: '子代理正在完善本文档；点击查看 AI 分析面板' },
  refined: { label: '已完善', cls: 'rf-refined', hint: '文档已由 AI 分析补全；点击查看 AI 分析面板' },
};
function f_refineBadgeInfo(item) {
  if (item.status !== 'accepted') return null;
  return REFINE_BADGE[item.refineState] || REFINE_BADGE.unrefined;
}

// 文档 URL 资格与演示服务响应由条目域统一判定，View 只接管浏览器导航。
function f_docDemoName(raw) {
  if(!raw||raw.startsWith('#')||/^[a-z][a-z0-9+.-]*:/i.test(raw))return null;
  const name=raw.replace(/^\.\//,'');return /^[A-Za-z0-9][A-Za-z0-9._-]*\.(html|htm)$/i.test(name)?name:null;
}
function f_docImageName(raw) {return /^(?:\.\/)?attachments\/([^/]+)$/.exec(raw||'')?.[1]||null;}
async function f_demoNavigation(href) {
  try {const r=await f_probeDemoLink(href);if(!r.ok&&(r.headers.get('content-type')||'').includes('application/json')){const j=await r.json();if(typeof j.error==='string'&&j.error.startsWith('未知接口：'))return {navigate:false,error:`${j.error}。看板服务版本过旧：请在终端运行 atb serve 自动重启过旧服务，然后重试`};}}catch{return {navigate:true};/* 探测失败：按可导航处理，交给目标页自身兜底 */}
  return {navigate:true};
}

// 内部：聚合本域 action，供同包桥接层通过具名导入使用。
// REQ-20261125-005：抽屉文档重读的运行期引用（由 createItemInteractionActions 闭包挂接）
let f_reloadDrawerDocRef = null;

export const i_itemsActions = { submitNewItem: f_submitNewItem, submitFeedbackItem: f_submitFeedbackItem, fetchFeedbackText: f_fetchFeedbackText, createFeatureFlagItem: f_createFeatureFlagItem, removeFeatureFlagItems: f_removeFeatureFlagItems, ACTION_UNDO: f_ACTION_UNDO, undoTargetFor: f_undoTargetFor, STATE_LABEL: f_STATE_LABEL, ACTION_LABEL: f_ACTION_LABEL, postTransition: f_postTransition, acceptItems: f_acceptItems, moveToPlanItems: f_moveToPlanItems, removeFromPlanItems: f_removeFromPlanItems, rejectToSubmittedItems: f_rejectToSubmittedItems, loadItemDetail: f_loadItemDetail, loadDrawerItem: f_loadDrawerItem, deleteItemFlow: f_deleteItemFlow, deleteBusyOf: f_deleteBusyOf, renameItemTitle: f_renameItemTitle, editItemContent: f_editItemContent, loadItemDoc: f_loadItemDoc, reloadDrawerDoc: (...args) => f_reloadDrawerDocRef?.(...args), generateItemReport: f_generateItemReport, probeItemAttachmentRoute: f_probeItemAttachmentRoute, loadItemAttachment: f_loadItemAttachment, docDemoUrl: f_docDemoUrl, docAttachmentUrl: f_docAttachmentUrl, uiDemoEmbedUrl: f_uiDemoEmbedUrl, probeUiDemoEmbed: f_probeUiDemoEmbed, probeDemoLink: f_probeDemoLink, createNewFormActions: f_createNewFormActions, descHeadingOf: f_descHeadingOf, extractDocSection: f_extractDocSection, docKindOfLine: f_docKindOfLine, parseDocBlocks: f_parseDocBlocks, docBlockMatches: f_docBlockMatches, docSelLines: f_docSelLines, docRefPath: f_docRefPath, buildDocRef: f_buildDocRef, SHOT_MAX_COUNT: f_SHOT_MAX_COUNT, SHOT_MAX_BYTES: f_SHOT_MAX_BYTES, SHOT_IMAGE_EXT: f_SHOT_IMAGE_EXT, SHOT_MIME_EXT: f_SHOT_MIME_EXT, shotExtOf: f_shotExtOf, shotPasteName: f_shotPasteName, shotSizeText: f_shotSizeText, shotValidate: f_shotValidate, itemAttachmentSupport: f_itemAttachmentSupport, probeFeedbackCapability: f_probeFeedbackCapability, feedbackShotSupport: f_feedbackShotSupport, searchVisibleItems: f_searchVisibleItems, submittedItems: f_submittedItems, planCandidates: f_planCandidates, implCandidates: f_implCandidates, plannedQueue: f_plannedQueue, LANE_SELECTION: f_LANE_SELECTION, currentLaneSelection: f_currentLaneSelection, scopeIdsFor: f_scopeIdsFor, drawerNeighbors: f_drawerNeighbors, DOC_LABEL: f_DOC_LABEL, DRAWER_FIXED_DOC_TABS: f_DRAWER_FIXED_DOC_TABS, DRAWER_STRUCTURED_TABS: f_DRAWER_STRUCTURED_TABS, STRUCTURED_BACKING_DOC: f_STRUCTURED_BACKING_DOC, LEGACY_TAB_ALIASES: f_LEGACY_TAB_ALIASES, normalizeDrawerTab: f_normalizeDrawerTab, backingDocOf: f_backingDocOf, drawerDocTabs: f_drawerDocTabs, drawerTabValid: f_drawerTabValid, searchItems: f_searchItems, createItemInteractionActions: f_createItemInteractionActions, refineBadgeInfo: f_refineBadgeInfo, docDemoName: f_docDemoName, docImageName: f_docImageName, demoNavigation: f_demoNavigation };
