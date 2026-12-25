'use strict';

// View 的输入与显示能力集中传入，业务域之间的装配归 application action。
let applicationActionsInstance;
let classicViewsWired = false;
function f_applicationActions() {
  if (!applicationActionsInstance) {
    // REQ-20261217-001：经典脚本模块句柄装配期注入——actions ES 模块（app.mjs / board.mjs）
    // 不再直读 window.pkg_ATB* 全局（页面全局写入检查口径），首次装配时把本页已挂载的
    // 构建 / 命令模块句柄传给 action 层，此后模块内按注入句柄联动，行为不变。
    if (!classicViewsWired) {
      classicViewsWired = true;
      window.ATBActions.app.wireClassicViews({ buildView: window.pkg_ATBBuild, commandsView: window.pkg_ATBCommands });
      window.ATBActions.board.wireBuildView?.(window.pkg_ATBBuild);
    }
    applicationActionsInstance = window.ATBActions.application.createApplicationActions({
    state,
    projPanel,
    editSide,
    holdSide,
    confirmSide,
    releaseTargetSettings,
    VIEWS,
    TASK_PANES,
    syncAcceptance: (...args) => f_syncAcceptance(...args),
    syncPlan: (...args) => f_syncPlan(...args),
    syncImpl: (...args) => f_syncImpl(...args),
    toast: (...args) => f_toast(...args),
    renderHolds: (...args) => f_renderHolds(...args),
    renderBatchDrawer: (...args) => f_renderBatchDrawer(...args),
    refreshCronTasks: (...args) => f_refreshCronTasks(...args), // BUG-20261212-006：任务页签 / 轻量节拍进入定时任务页签的取数入口
    syncCronBanner: (...args) => f_syncCronBanner(...args), // BUG-20261212-007：当前轮数据收敛后就地同步 AI 页签横幅
    renderProjScanBar: (...args) => f_renderProjScanBar(...args),
    renderProjPanelList: (...args) => f_renderProjPanelList(...args),
    projNotice: (...args) => f_projNotice(...args),
    shortProject: (...args) => f_shortProject(...args),
    renderProjectSel: (...args) => f_renderProjectSel(...args),
    updateSearchPlaceholder: (...args) => f_updateSearchPlaceholder(...args),
    syncProjectUrl: (...args) => f_syncProjectUrl(...args),
    renderSettingsView: (...args) => f_renderSettingsView(...args),
    renderBoard: (...args) => f_renderBoard(...args),
    closeDocCtxMenu: (...args) => f_closeDocCtxMenu(...args),
    renderDrawerEmpty: (...args) => f_renderDrawerEmpty(...args),
    setEditBusy: (...args) => f_setEditBusy(...args),
    restoreEditFocus: (...args) => f_restoreEditFocus(...args),
    renderConfirmForm: (...args) => f_renderConfirmForm(...args),
    setConfirmPanelView: (...args) => f_setConfirmPanelView(...args),
    showProjTarget: (...args) => f_showProjTarget(...args),
    focusProjPath: (...args) => f_focusProjPath(...args),
    showConfirmReadError: (...args) => f_showConfirmReadError(...args),
    showDrawerLoading: (...args) => f_showDrawerLoading(...args),
    hideDrawer: (...args) => f_hideDrawer(...args),
    showEditPanel: (...args) => f_showEditPanel(...args),
    hideEditPanel: (...args) => f_hideEditPanel(...args),
    showHoldPanel: (...args) => f_showHoldPanel(...args),
    hideHoldPanel: (...args) => f_hideHoldPanel(...args),
    showConfirmPanel: (...args) => f_showConfirmPanel(...args),
    hideConfirmPanel: (...args) => f_hideConfirmPanel(...args),
    paintView: (...args) => f_paintView(...args),
    showProjBatchConfirm: (...args) => f_showProjBatchConfirm(...args),
    hideProjBatchConfirm: (...args) => f_hideProjBatchConfirm(...args),
    showProjRemoveConfirm: (...args) => f_showProjRemoveConfirm(...args),
    hideProjRemoveConfirm: (...args) => f_hideProjRemoveConfirm(...args),
    projSetBusy: (...args) => f_projSetBusy(...args),
    uiConfirm: (...args) => f_uiConfirm(...args),
    // REQ-20261126-005：删除被工作区核对阻止的对话框 + 删除进行中的忙态重绘
    uiDeleteBlocked: (...args) => f_uiDeleteBlocked(...args),
    // REQ-20261216-013：强制删除的危险二次确认框
    uiDeleteForceConfirm: (...args) => f_uiDeleteForceConfirm(...args),
    paintDeleteBusy: (...args) => f_paintDeleteBusy(...args),
    showDispatchBadge: (...args) => f_showDispatchBadge(...args),
    paintRunLog: (...args) => f_paintRunLog(...args),
    paintProbeBusy: (...args) => f_paintProbeBusy(...args),
    bindSearchOnce: (...args) => f_bindSearchOnce(...args),
    syncSearchClearBtn: (...args) => f_syncSearchClearBtn(...args),
    renderGlobalView: (...args) => f_renderGlobalView(...args),
    showGlobalPanel: (...args) => f_showGlobalPanel(...args),
    hideGlobalPanel: (...args) => f_hideGlobalPanel(...args),
    copyDispatchText: (...args) => f_copyDispatchText(...args),
    copyPlain: (...args) => f_copyPlain(...args),
    uiCopyBox: (...args) => f_uiCopyBox(...args),
    showProjPanel: (...args) => f_showProjPanel(...args),
    rememberNavigation: (...args) => f_rememberNavigation(...args),
    clearProjectPreviewView: (...args) => f_clearProjectPreviewView(...args),
    hideProjectManagementPanel: (...args) => f_hideProjectManagementPanel(...args),
    restoreProjectManagementFocus: (...args) => f_restoreProjectManagementFocus(...args),
    collectHoldAnswers: (...args) => f_collectHoldAnswers(...args),
    holdPanelMsg: (...args) => f_holdPanelMsg(...args),
    setHoldSaveBusy: (...args) => f_setHoldSaveBusy(...args),
    setHoldPanelView: (...args) => f_setHoldPanelView(...args),
    renderHoldQuestions: (...args) => f_renderHoldQuestions(...args),
    renderHoldProgress: (...args) => f_renderHoldProgress(...args),
    requestSessionOpen: (...args) => f_requestSessionOpen(...args),
    setQuickEntryBusy: (...args) => f_setQuickEntryBusy(...args),
    closeModal: (...args) => f_closeModal(...args),
    setNewFormBusy: (...args) => f_setNewFormBusy(...args),
    prepareEditRead: (...args) => f_prepareEditRead(...args),
    setEditView: (...args) => f_setEditView(...args),
    fillEditForm: (...args) => f_fillEditForm(...args),
    editReadError: (...args) => f_editReadError(...args),
    renderDrawer: (...args) => f_renderDrawer(...args),
    activateDrawerTab: (...args) => f_activateDrawerTab(...args),
    showDocPlaceholder: (...args) => f_showDocPlaceholder(...args),
    showDocState: (...args) => f_showDocState(...args), // REQ-20261125-005：工作区文档错误态
    renderItemDoc: (...args) => f_renderItemDoc(...args),
    showUiDemoLoading: (...args) => f_showUiDemoLoading(...args), // REQ-20261107-003：演示内嵌三态视图
    showUiDemoFrame: (...args) => f_showUiDemoFrame(...args),
    showUiDemoFailed: (...args) => f_showUiDemoFailed(...args),
    focusEditTitle: (...args) => f_focusEditTitle(...args),
    editMsg: (...args) => f_editMsg(...args),
    openEditPanel: (...args) => f_openEditPanel(...args),
    readEditInput: (...args) => f_readEditInput(...args),
    beginConfirmContinue: (...args) => f_beginConfirmContinue(...args),
    collectAnalysisAnswers: (...args) => f_collectAnalysisAnswers(...args),
    confirmPanelMsg: (...args) => f_confirmPanelMsg(...args),
    endConfirmContinue: (...args) => f_endConfirmContinue(...args),
    renderConfirmResumeCard: (...args) => f_renderConfirmResumeCard(...args),
    readConfirmNote: (...args) => f_readConfirmNote(...args),
    setConfirmButtonsDisabled: (...args) => f_setConfirmButtonsDisabled(...args),
    setConfirmCancelBusy: (...args) => f_setConfirmCancelBusy(...args), // BUG-20261128-006 解除挂起按钮在途态
    restoreSearchInput: (...args) => f_restoreSearchInput(...args),
    restoreGlobalSearchInput: (...args) => f_restoreGlobalSearchInput(...args),
    clearSearchInput: (...args) => f_clearSearchInput(...args),
    markConnection: (...args) => f_markConnection(...args),
    readSearchQuery: (...args) => f_readSearchQuery(...args),
    renderSearchHits: (...args) => f_renderSearchHits(...args),
    setSearchLoading: (...args) => f_setSearchLoading(...args),
    renderNewProjBanner: (...args) => f_renderNewProjBanner(...args),
    renderBetaBadge: (...args) => f_renderBetaBadge(...args), // REQ-20261206-002：beta 徽标随健康结论增删
    renderProjectTitle: (...args) => f_renderProjectTitle(...args), // BUG-20261217-016：标签页标题随当前项目重绘（健康结论不再影响标题）
    renderFeedbackEntry: (...args) => f_renderFeedbackEntry(...args), // REQ-20261126-002：反馈入口随健康载荷显隐
    renderModuleNav: (...args) => f_renderModuleNav(...args), // REQ-20261219-004：发布模块页签随特性开关增删（action 透传 health）
    moduleFlagEnabled: () => f_moduleFlagEnabled(), // REQ-20261219-004：发布模块特性开关当前生效值（setView 守卫消费）
    showScheduledReleaseReminder: (...args) => f_showScheduledReleaseReminder(...args), // REQ-20261210-013：定时发布提醒提示框
    renderConfirmArea: (...args) => f_renderConfirmArea(...args),
    paintSettingsView: () => f_paintSettingsView(f_$('#settingsView')),
    hideBoard: () => f_$('#board').classList.add('hidden')
  });
  }
  return applicationActionsInstance;
}


function f_clearSearchInput() {
  const input = f_$('#searchInput');
  if (!input) return;
  input.value = '';
  input.closest('.search-dock')?.classList.remove('loading');
  input.focus();
}

function f_readEditInput() { return { title: f_$('#eTitle').value || '', desc: String(f_$('#eDesc').value || '') }; }
function f_focusEditTitle() { f_$('#eTitle').focus(); }
function f_readSearchQuery() { return f_$('#searchInput')?.value || ''; }
function f_setSearchLoading(loading) { f_$('#searchInput')?.closest('.search-dock')?.classList.toggle('loading', loading); }
// REQ-20261211-009 SPEC-03：连接圆点的悬停提示按当前所在模块如实提示——需求模块主刷新每
// 2 秒一轮，提示「实时连接：每 2 秒自动刷新」；其他模块主刷新已完全停止（仅顶栏徽标独立
// 刷新，SPEC-03a），提示「需求列表刷新已暂停，回到需求模块后恢复」。离线提示不变。文案以
// 中文原文写入 title，翻译与语言切换由外置翻译层接管（本文件不引用翻译机制，W1c 口径）。
function f_markConnection(online) { const i_el = f_$('#pollState'); if (!i_el) return; i_el.textContent = online ? '●' : '○'; i_el.title = online ? (state.view === 'status' ? '实时连接：每 2 秒自动刷新' : '需求列表刷新已暂停，回到需求模块后恢复') : '服务离线：数据停止刷新'; i_el.classList.toggle('off', !online); }

// REQ-20261206-002 beta 徽标：仅健康接口 mode=beta 时在顶栏品牌区（.brand）标题旁渲染 pill
// 形态标识，default 或健康读取失败（health=null）时移除——默认形态与无徽标的历史页面完全一致。
// 纯展示不可点；徽标文本 beta 为产品标识不随语言变化，悬停提示以中文原文写入 title 属性，
// 翻译与语言切换由外置翻译层接管（本文件不引用翻译机制）。幂等：重复调用不重复创建。
function f_renderBetaBadge(health) {
  const brand = document.querySelector('.brand');
  if (!brand) return;
  let badge = document.getElementById('betaBadge');
  if (health && health.mode === 'beta') {
    if (!badge) {
      badge = document.createElement('span');
      badge.id = 'betaBadge';
      badge.className = 'beta-badge';
      badge.textContent = 'beta';
      badge.title = 'beta 模式：源码启动的 ATB 开发看板，可查看和使用所有项目';
      brand.appendChild(badge);
    }
    return;
  }
  if (badge) badge.remove();
}

/* ---------- REQ-20261219-004 发布模块特性开关 ---------- */
// 显式选择优先、未显式选择按启动形态默认：显式选择存 localStorage 键 atb.moduleFlags.build
// （'on' / 'off'，本机界面偏好，不进看板数据）；键不存在 = 未显式选择，按 /api/health 下发的
// mode 计算默认——default（标准模式）关、beta（调试模式）开。前端不自行实现启动形态判定，
// 一律以 /api/health 的 mode 为准（f_renderModuleNav 随健康结论刷新留存的 mode；健康读取失败
// 时 mode 置 null，按 default 同口径给关）。
const f_MODULE_FLAG_STORAGE_KEY = 'atb.moduleFlags.build';
let f_healthMode = null; // /api/health mode 留存（default / beta；null = 未知，按标准模式兜底）

// 私有：读显式选择——'on' / 'off' 返回布尔，键不存在或存储不可读返回 null（跟随模式默认）。
function f_moduleFlagExplicit() {
  try {
    const value = window.localStorage.getItem(f_MODULE_FLAG_STORAGE_KEY);
    if (value === 'on') return true;
    if (value === 'off') return false;
  } catch (error) {
    // 存储被禁用等读不出显式选择：按「未显式选择」显式预期失败处理——跟随模式默认，
    // 不上抛（开关读取失败不该打断页面引导）；写入失败另有就近回弹提示承接。
    void error;
  }
  return null;
}

// 私有：当前生效值（显式选择优先，未显式选择按模式默认；mode 未知按标准模式兜底给关）。
function f_moduleFlagEnabled() {
  const explicit = f_moduleFlagExplicit();
  if (explicit !== null) return explicit;
  return f_healthMode === 'beta';
}

// 发布模块特性开关的顶栏渲染（components.renderModuleNav(health)）：开关关闭时「发布」页签
// 从 DOM 移除（不渲染，非隐藏占位）；开启时插回任务页签之前（与原静态导航同序）。健康结论
// 携带 mode 时同步留存（读取失败传 null 按标准模式兜底）；开关切换后经 f_renderModuleNav()
// 无参调用按当前生效值重绘（mode 不变）。页签插入后即时绑定点击（静态页签的绑定在脚本加载
// 期完成，动态页签不经过那条路径）。
function f_renderModuleNav(health) {
  if (arguments.length > 0)
    f_healthMode = health && typeof health.mode === 'string' ? health.mode : null;
  const nav = document.querySelector('.module-nav');
  if (!nav) return;
  const existing = nav.querySelector('[data-view="build"]');
  if (f_moduleFlagEnabled()) {
    if (existing) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'view-tab';
    btn.setAttribute('data-view', 'build');
    btn.textContent = '发布';
    btn.addEventListener('click', () => f_applicationActions().app.setView('build'));
    nav.insertBefore(btn, nav.querySelector('[data-view="runs"]'));
    return;
  }
  if (existing) existing.remove();
}

// 设置页「特性开关」面板（REQ-20261219-004 交付时名「模块开关」，BUG-20261225-004 改名）：
// 发布模块开关一行项，勾选态如实反映当前生效值
// （显式选择或模式默认）；说明文字标注默认口径。切换与失败回弹绑定见 f_bindModuleFlagSettings。
function f_moduleFlagsSettingsHtml() {
  const checked = f_moduleFlagEnabled() ? ' checked' : '';
  return `
    <section class="cx-config module-flags">
      <h4>特性开关</h4>
      <div class="ts-block">
        <label class="module-flag-item" style="display:flex;align-items:flex-start;gap:8px;margin:4px 0">
          <input type="checkbox" data-module-flag="build"${checked}>
          <span><b>发布模块</b><span class="muted small" style="display:block;margin:2px 0 0">发布模块特性开关。标准模式默认关，调试模式默认开；关闭后顶栏不显示发布页签。</span></span>
        </label>
        <span class="muted small" id="moduleFlagMsg" role="status"></span>
      </div>
    </section>`;
}

// 「特性开关」面板开关项绑定（REQ-20261219-004 交付时名「模块开关」，BUG-20261225-004 改名）：切换即写 localStorage 并立即生效（重绘顶栏
// 页签；当前停在发布模块且被关闭时回落需求模块）——无需刷新页面。写入失败（存储被禁用等）
// 开关回弹为原值并就近提示「保存失败：<原因>」，不出现假成功。
function f_bindModuleFlagSettings(view) {
  const sw = view.querySelector('#settings-modules [data-module-flag="build"]');
  if (!sw) return;
  sw.addEventListener('change', () => {
    const msg = view.querySelector('#moduleFlagMsg');
    try {
      window.localStorage.setItem(f_MODULE_FLAG_STORAGE_KEY, sw.checked ? 'on' : 'off');
      if (msg) msg.textContent = '';
    } catch (error) {
      sw.checked = !sw.checked; // 回弹：显示已开但刷新后变回属假成功，一律以落盘结果为准
      if (msg) msg.textContent = `保存失败：${error instanceof Error ? error.message : String(error)}`;
      return;
    }
    f_renderModuleNav(); // 无参调用：按当前生效值重绘页签（留存 mode 不变）
    if (!sw.checked && state.view === 'build')
      f_applicationActions().app.setView('status');
  });
}

// BUG-20261217-016 标题随当前项目重绘：标签页标题只显示当前项目名（REQ-20261216-010 的「ATB · 」
// 前缀与 REQ-20261210-007 的「 beta」字样整体退出标题，健康结论不再影响标题——健康载荷只管页内
// 徽标 renderBetaBadge 与反馈入口 renderFeedbackEntry）。在两类当前项目变化链路后按当前项目派发
// atb:title-project 事件（同 atb:overlay-open 先例，事件名与消费方解耦，View 不引用翻译层）：
// ① 注册表重拉回调点（boot / 切换 / 面板操作，绘制时 state.project 已就绪——切换链路先改
// state.project 再重拉）；② 无注册表重拉随行的补绘链路（boot 注册表重拉早于项目落定，由 boot
// 在项目落定后显式调用；移出最后一项进无项目空态）。detail.project 携带当前项目短名（与顶栏
// 切换器同源，f_shortProject 路径末段；未选中项目为 null，标题回退固定全名「Agent Team Board」）。
// 标题绘制在外置翻译层内与语言切换共用一条路径（REQ-20260911-005 W1c 解耦口径），语言覆写不洗掉
// 项目名；CustomEvent 缺失（Node 测试环境导入）是显式预期分支：跳过派发，页面路径不受影响。
function f_renderProjectTitle() {
  if (typeof CustomEvent === 'undefined' || typeof window === 'undefined') return;
  const project = state.project ? f_shortProject(state.project) : null;
  window.dispatchEvent(new CustomEvent('atb:title-project', { detail: { project } }));
}

/* ---------- REQ-20261126-002 默认模式反馈渠道：入口显隐、目标项目条三态、面板开合与提交 ---------- */

// 健康载荷留存的反馈目标信息（renderFeedbackEntry 随每次注册表重拉刷新；反馈面板目标条按它
// 渲染，打开面板不单独请求）。health=null（读取失败）时置 null——无法排除「当前项目是 ATB
// 项目」，入口按保守口径隐藏。
let f_feedbackHealth = null;

// 反馈入口显隐（BUG-20261211-002：不再区分运行模式）：当前项目不是满足识别标准的
// agent-team-board 项目（health.feedback.atbRoots 不含 state.project）时显示——beta 模式同样
// 显示，方便开发调试中验证反馈功能；ATB 项目自身看板（无论模式）与健康读取失败一律隐藏
// （REQ-20261126-002 SC-02）。显示不依赖反馈目标是否可识别（target=null 照常显示，
// 提交时由服务端校验并给恢复指引，SC-05）。面板开着时同步重绘目标条（切项目不关面板也跟随）。
function f_renderFeedbackEntry(health) {
  f_feedbackHealth = health && health.feedback ? health.feedback : null;
  const btn = document.getElementById('btnFeedback');
  if (!btn) return;
  const atbRoots = f_feedbackHealth ? (Array.isArray(f_feedbackHealth.atbRoots) ? f_feedbackHealth.atbRoots : []) : [];
  const visible = !!f_feedbackHealth && !atbRoots.includes(state.project);
  btn.classList.toggle('hidden', !visible);
  if (!visible) btn.setAttribute('aria-expanded', 'false');
  if (!f_$('#feedbackPanelWrap').classList.contains('hidden')) f_renderFeedbackBanner();
}

// 私有：同步「复制反馈信息」按钮（SC-09）——按钮只在目标未识别态存在于面板内容区首行；
// 其余两态从 DOM 移除（护栏口径：目标可识别时面板内没有该按钮，不存在而非仅隐藏）。
// 创建时即绑点击并写入中文原文，外置翻译层接住动态节点（面板打开的 atb:overlay-open
// 同步翻译覆盖首帧英文界面）。
function f_syncFeedbackCopyButton(show) {
  const existing = document.getElementById('fbCopy');
  if (!show) {
    existing?.remove();
    return;
  }
  if (existing) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'fbCopy';
  btn.className = 'btn fb-copy';
  btn.textContent = '复制反馈信息';
  btn.addEventListener('click', f_copyFeedbackInfo);
  f_$('#feedbackPanelWrap .side-panel-body')?.prepend(btn);
}

// 反馈面板目标项目条三态（复用新建面板 .proj-banner 形态：正常蓝底信息条 / loading / error 警示）：
// 确认中（健康未就绪）→「确认反馈目标中…」；目标可识别 →「提交目标：agent-team-board（<路径>）」；
// 未识别 → 警示「未找到 agent-team-board 项目：提交会被拒绝，请先在「管理项目」导入或初始化」，
// 且仅此态存在「复制反馈信息」按钮（SC-09：目标发不出去时复制表单自行发送；确认中 / 可识别
// 无此按钮——可识别时直接提交即可）。提交按钮不因目标条状态禁用——提交一律发往服务端校验
//（SC-05 明确拒绝而非前端吞掉）。
function f_renderFeedbackBanner() {
  const banner = f_$('#fbBanner');
  if (!banner) return;
  banner.classList.remove('loading', 'error');
  if (state.projectsState === 'loading' || !f_feedbackHealth) {
    f_syncFeedbackCopyButton(false);
    banner.classList.add('loading');
    banner.innerHTML =
      '<span class="proj-banner-ico proj-banner-spin" aria-hidden="true"></span>' +
      '<div class="proj-banner-main">' +
      '<div class="proj-banner-cap">确认反馈目标中…</div>' +
      '</div>';
    return;
  }
  const target = f_feedbackHealth.target;
  if (!target || !target.root) {
    f_syncFeedbackCopyButton(true);
    banner.classList.add('error');
    banner.innerHTML =
      '<span class="proj-banner-ico" aria-hidden="true">⚠</span>' +
      '<div class="proj-banner-main">' +
      '<div class="proj-banner-cap">未找到 agent-team-board 项目：提交会被拒绝，请先在「管理项目」导入或初始化</div>' +
      '</div>';
    return;
  }
  f_syncFeedbackCopyButton(false);
  banner.innerHTML =
    '<span class="proj-banner-ico" aria-hidden="true">▣</span>' +
    '<div class="proj-banner-main" title="' + f_esc(target.root) + '">' +
    `<div class="proj-banner-cap">提交目标：agent-team-board（${f_esc(target.root)}）</div>` +
    '</div>';
}
function f_readConfirmNote() { return f_$('#confirmForm #confirmNote')?.value || ''; }
// BUG-20261224-006：end 新增 keepRendered 选项——确认动作 await 期间面板可能因详情回读重渲染
//（renderConfirmForm 重建 #confirmFormFoot），重试被受保护拦截回写 protectedBlock 后，新按钮文案
// 已按最新记录渲染为「确认合回」（人工的确认合回入口）；此时以 keepRendered 保留重渲染文案，
// 不回填忙前「确认并继续」。默认仍回填忙前文案（BUG-20261204-008 SC-08 的既有确认成功即时
// 形态：按钮文字维持原文案，不随已确认态重渲染变化），既有场景行为不变。
function f_beginConfirmContinue(isDev) { const btn = f_$('#confirmContinueBtn'); const prev = btn?.textContent; if (btn) { btn.disabled = true; btn.textContent = isDev ? '正在核验提交与测试…' : '确认中…'; } return prev; }
function f_endConfirmContinue(prev, disabled, { keepRendered = false } = {}) { const btn = f_$('#confirmContinueBtn'); if (btn) { btn.disabled = disabled; if (!keepRendered) btn.textContent = prev || '确认并继续'; } }

// Status Board 前端 —— 每 2 秒轮询 /api/board；人工操作走 POST API。

const f_$ = (s, i_el = document) => i_el.querySelector(s);

// REQ-20261215-003 SPEC-14：详情头部与下属 Bug 行的「待测试」小旗（testFlag）随「待测试」
// 口径退出整体移除——已上报未合入的条目就是开发中，上报只是条目信息（上报时间、摘要、
// 测试报告照常展示），界面不再有任何「待测试」状态或栏名。
// REQ-20261215-003 SPEC-11：「已合入 / 未合入」徽标（mergeState）同步取消——已合入由状态本身
// 表达（status=merged，状态行与已合入档承载），未合入就是开发中，不再另渲染徽标。

/* ---------- 刷新状态快照（REQ-20260910-001：Cmd+R 刷新回到刷新前界面） ---------- */

// 看板浏览状态快照协议（键 / 版本 / 读写容错 / 载荷 schema / 档位合法性）归 action 管理
//（actions/board.mjs）：View 只在各交互挂点采集落盘、恢复时落位，不感知协议本身。
// 文件模块失效回落文案：刷新前查看的文件在刷新间隙被删时的查看器引导（静默降级，非报错）

const state = window.ATBActions?.app?.createState() || {};

// REQ-20261125-005：详情抽屉头部下方的常驻提示条（SPEC-09 界面 A）。
//   active         —— 显示工作区在途内容：说明 + 工作区路径（等宽可选中）+ 纯图标「复制完整路径」（BUG-20261126-004）
//   merged-removed —— 查看期间工作区被合回删除：固定文案，切换按钮同时消失
//   invalid        —— 目录存在但不再是有效工作区：提示 + 路径，仍可切回
// 收口待处理且 dev 已在合回提交之后前进（修复已入库）时，多一个「在当前 dev 上重新复验」入口
//（BUG-20261129-008）；目标分支没有被任何目录检出时拿不到当前提交，按钮置灰并说明原因。
// BUG-20261212-001：详情抽屉停放提示条的覆盖面——交回分析停放的条目（工作区原因以
// 「交回分析：」开头，三个交回通道同形）。其余停放沿用现状，见 f_wtNoticeHtml 内注释。
function f_wtParkedNoticeApplies(it) {
  return it.worktree?.state === 'parked' && String(it.worktree.reason || '').startsWith('交回分析：');
}

function f_wtNoticeHtml(it) {
  if (it.worktree?.state === 'cleanup-pending') {
    const title = it.worktree.verificationPending ? '已合回，收口待处理' : '已合回，清理待处理';
    const retry = it.worktree.verificationPending ? '重试收口' : '重试清理';
    const w = it.worktree;
    // BUG-20261202-007：收口复验异步任务——进行中显示蓝色信息条与当前阶段（lint / 测试），
    // 复验按钮不出现可点的二次入口（互斥）；服务重启中断显示红色警示条（不记通过，可直接再次复验）。
    const task = w.cleanupTask;
    if (task?.status === 'running') {
      const label = task.atCurrent ? '重新复验中…' : '收口处理中…';
      const stageText = task.stage === 'lint' ? 'lint' : (task.stage === 'test' ? '测试' : '');
      return `<div class="notice info wt-notice" data-wt-notice="cleanup-task"><span class="proj-banner-spin" aria-hidden="true"></span> <span>${label}</span>${stageText ? ` <span class="wt-task-stage" data-wt-task-stage>${stageText}</span>` : ''}</div>`;
    }
    const standard = () => {
      // BUG-20261130-003：targetTip 改为抽屉打开后异步核对——进行中按钮先以等待态同步渲染
      //（点击会等待核对完成再弹确认框），失败只影响复验信息区，详情与其余区块照常可用。
      const tipNote = w.targetTipPending
        ? '<span class="muted" data-wt-tip-loading>正在核对 dev 提交…</span>'
        : (w.targetTipFailed ? '<span class="muted" data-wt-tip-failed>Git 查询失败，复验信息暂不可用</span>' : '');
      const reverify = w.verificationPending && w.mergedTip && !w.targetTipFailed && (w.targetTip ? w.targetTip !== w.mergedTip : true)
        ? `<button type="button" class="btn small primary" data-wt-reverify${w.targetTip ? '' : ` disabled title="${w.targetTipPending ? '正在核对 dev 提交…' : 'dev 未检出，无法确定要验证的提交'}"`}>在当前 dev 上重新复验</button>`
        : '';
      // BUG-20261204-004：人工专属的解除清理记录入口（确认框必填原因）——放在既有恢复按钮右侧；
      // 收口任务进行中时本函数已提前返回蓝色进行条，三个按钮天然互斥不出现。
      const release = '<button type="button" class="btn small" data-wt-release>解除清理记录</button>';
      return `<div class="notice warn wt-notice"><span>${title}</span> <button type="button" class="btn small" data-wt-cleanup>${retry}</button>${reverify}${release}${tipNote}<div>${f_esc(it.worktree.reason || '')}</div></div>`;
    };
    if (task?.status === 'interrupted') {
      // BUG-20261202-007：中断说明并入同一条提示条（单元素），打断结论与收口待处理一起显示
      const base = standard();
      return base.replace(
        '<div class="notice warn wt-notice">',
        '<div class="notice warn wt-notice" data-wt-notice="cleanup-interrupted"><div>⚠ 上次复验被打断，未得出结论（不计通过）</div>',
      );
    }
    return standard();
  }
  // BUG-20261212-001：交回分析停放的工作区在详情顶部提示条说明「已停放」并给出完整交回原因
  // ——此前这类停放打开详情没有任何位置显示原因，交回原因只能在卡片悬停提示里看到（README
  // EXPECT-02）。受阻、失败、「清理记录已解除」等其余停放沿用现状（REQ-20261125-005 SC-37
  // 已确认停放工作区打开详情显示在途内容提示条；BUG-20261204-004 SC-11 已确认解除后详情
  // 不再有任何提示条），不新增停放提示。橙色警示条沿用现有提示条样式；原因是用户或 Agent
  // 写的数据原样显示不翻译（带原因的整句进动态词条，纯标题句进静态词条）；原因读不到
  // 时只显示标题句、不留空白行；目录已失效仍显示（原因来自工作区记录，不依赖目录存在）。
  if (f_wtParkedNoticeApplies(it)) {
    const reason = String(it.worktree.reason || '');
    const wtPath = String(it.worktree.path || '');
    return `<div class="notice warn wt-notice" data-wt-notice="parked">工作区已停放${reason ? `：${f_esc(reason)}` : ''}${wtPath ? `<div class="wt-path mono small">${f_esc(wtPath)}</div>` : ''}</div>`;
  }
  const notice = f_wtDrawerState.notice;
  if (!notice || f_wtDrawerState.id !== it.id) return '';
  const w = it.worktree;
  if (notice === 'merged-removed') {
    return `<div class="notice wt-notice" data-wt-notice="merged-removed">工作区已合回并删除，已切回看板目录</div>`;
  }
  if (notice === 'invalid') {
    return `<div class="notice warn wt-notice" data-wt-notice="invalid">⚠ 工作区目录无效${w ? `<div class="wt-path mono small">${f_esc(String(w.path || ''))}</div>` : ''}</div>`;
  }
  if (!w) return '';
  // 「ⓘ」独立成元素：外置翻译层按文本节点全文匹配，图标与文案粘连会导致整句不译
  // BUG-20261126-004：路径与复制图标同排（.wt-path-row），图标紧贴路径，不再独占一行
  return `<div class="notice info wt-notice" data-wt-notice="active"><span aria-hidden="true">ⓘ</span> <span class="wt-notice-text">当前显示工作区里的在途内容，尚未合回 ${f_esc(w.targetBranch || 'dev')}</span><div class="wt-path-row"><div class="wt-path mono small">${f_esc(String(w.path || ''))}</div>${f_wtCopyButtonHtml('notice')}</div></div>`;
}

// 私有：详情里可以展示路径的工作区（BUG-20261126-004）——目录有效且不在清理中才返回路径；
// 已合回删除、目录失效、等待清理时返回 null，界面据此不显示路径和复制入口。
function f_wtUsablePath(it) {
  const w = it.worktree;
  return w?.valid && w.state !== 'cleanup-pending' ? String(w.path || '') : null;
}

// 私有：工作区路径旁的复制入口（BUG-20261126-004）——紧凑纯图标，沿用 icon-btn 的外观与键盘
// 焦点样式；可访问名称与悬停提示由 aria-label / title 承载（两个属性都会被外置翻译层译成英文）。
// where：'notice' 为顶部提示条里的入口（data-copy-wt-notice），其余为基本信息里的入口（data-copy-wt）。
function f_wtCopyButtonHtml(where) {
  const marker = where === 'notice' ? 'data-copy-wt-notice' : 'data-copy-wt';
  return `<button type="button" class="icon-btn wt-copy" ${marker} aria-label="复制完整路径" title="复制完整路径"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="5" y="5" width="9" height="9" rx="1"/><path d="M2 11V2h9"/></svg></button>`;
}

// 私有：警示工作区状态判定（REQ-20261218-012）——停放 / 合回失败 / 清理待处理三类状态在基本
// 信息用「工作区状态」整行取代「工作区」字段；在途 active（独立工作区）不属于警示状态，呈现
// 保持现状；无工作区返回 null。
function f_wtWarningState(it) {
  const st = it.worktree?.state;
  return (st === 'parked' || st === 'merge-failed' || st === 'cleanup-pending') ? st : null;
}

// 私有：基本信息的「工作区状态」整行（REQ-20261218-012）——卡片标注上的警示详情此前各有缺口
//（受阻与合回失败原因只在悬停提示、清理待处理的路径在详情里完全不显示），本行把状态词、完整
// 原因、完整路径收进一处，面板与卡片信息一致：
//   - 状态词徽标复用卡片标注观感（停放 hold-flag 橙黄描边、合回失败与清理待处理 confirm-flag
//     红底），文案同卡片；不携带 data-wt-flag 属性——那是卡片标注点击打开详情的语义；
//   - 原因显示工作区记录的完整全文，卡片上的缩写摘要与视觉截断不带入；重新进计划处理过的
//     交回停放按卡片口径不带原因（returnReplanned，BUG-20261212-001 同一判定）；无原因时不
//     渲染原因栏、不留空行；
//   - 路径等宽可选中并带「复制完整路径」入口（沿用 data-copy-wt 既有绑定）；详情只来自工作区
//     记录，目录失效仍显示；路径缺失时不渲染路径行、不留空行。
// 顶部提示条（f_wtNoticeHtml）与卡片标注（f_wtFlagHtml）的既有展示不改。
function f_wtStatusRowHtml(it) {
  const st = f_wtWarningState(it);
  if (!st) return '';
  const w = it.worktree;
  const word = st === 'parked' ? '已停放' : (st === 'merge-failed' ? '合回失败' : '已合回，清理待处理');
  const flagCls = st === 'parked' ? 'hold-flag' : 'confirm-flag';
  const reason = (st === 'parked' && w.returnReplanned === true) ? '' : String(w.reason || '');
  const wtPath = String(w.path || '');
  return `<div class="wt-status-row" data-wt-status><label>工作区状态</label><div class="wt-status-detail"><span class="flag ${flagCls}">${word}</span>${reason ? `<div class="wt-status-reason" data-wt-status-reason>${f_esc(reason)}</div>` : ''}${wtPath ? `<div class="wt-path-row"><span class="wt-path mono" data-wt-path title="${f_esc(wtPath)}">${f_esc(wtPath)}</span>${f_wtCopyButtonHtml('info')}</div>` : ''}</div></div>`;
}

// BUG-20261130-003：工作区复验信息的异步补齐（详情首屏不再内联核对）。每条目在途去重；
// 成功后把完整视图并入当前抽屉条目并重渲染（按钮按真实 targetTip 启停），失败降级为
// 复验信息区提示（targetTipFailed），不阻塞详情与其余请求。
const f_wtTipLoads = new Map();
function f_loadWtTargetTip(it) {
  const id = it.id;
  let load = f_wtTipLoads.get(id);
  if (!load) {
    load = f_applicationActions().items.fetchWorktreeView(id)
      .then((view) => {
        if (state.drawer.item?.id === id && state.drawer.item.worktree) {
          Object.assign(state.drawer.item.worktree, view, { targetTipPending: false });
          delete state.drawer.item.worktree.targetTipFailed;
          f_renderDrawer();
          f_activateDrawerTab(state.drawer.tab);
        }
      })
      .catch(() => {
        if (state.drawer.item?.id === id && state.drawer.item.worktree) {
          state.drawer.item.worktree.targetTipFailed = true;
          delete state.drawer.item.worktree.targetTipPending;
          f_renderDrawer();
          f_activateDrawerTab(state.drawer.tab);
        }
      })
      .finally(() => f_wtTipLoads.delete(id));
    f_wtTipLoads.set(id, load);
  }
  return load;
}

// BUG-20261202-007：收口复验任务轮询——详情提示条进行中显示当前阶段（lint / 测试），结束后按
// 任务结论提示（口径与同步版一致：通过或失败原因）。每条目一个 2 秒定时器，抽屉切走或任务终态
// 即停；阶段 / 结论变化才重渲染（比对任务视图 JSON，不干扰文档区交互）。
const f_wtTaskPolls = new Map();
function f_pollCleanupTask(id) {
  if (f_wtTaskPolls.has(id)) return;
  let armed = true; // 轮询只在任务运行中被拉起（抽屉打开时已在运行，或本页刚发起）：首个终态即提示
  const timer = setInterval(async () => {
    const drawer = state.drawer;
    if (drawer?.item?.id !== id) { clearInterval(timer); f_wtTaskPolls.delete(id); return; }
    let task = null;
    try { task = (await f_applicationActions().items.fetchCleanupTask(id))?.task || null; } catch { return; } // 网络抖动：下一轮再试
    if (!task) return;
    // 任务终态先处理（BUG-20261202-007）：成功路径上工作区记录与目录被清理，条目载荷可能不再带
    // worktree——终态提示不能依赖 worktree 存在，否则通过 toast 永远不出现。
    if (task.status && task.status !== 'running') {
      const wNow = drawer.item?.worktree;
      const snapshot = JSON.stringify(task);
      if (!wNow || wNow.cleanupTaskJson !== snapshot || armed) {
        if (wNow) { wNow.cleanupTaskJson = snapshot; wNow.cleanupTask = task; }
        if (armed) {
          armed = false;
          const ok = task.status === 'done' && task.result && !task.result.reason;
          f_toast(ok ? (task.atCurrent ? '已在当前 dev 上重新复验通过' : '工作区和临时分支已清理')
            : (task.result?.reason || task.reason || task.error || '复验未完成'), !ok);
        }
        clearInterval(timer);
        f_wtTaskPolls.delete(id);
      }
      f_renderDrawer();
      f_activateDrawerTab(state.drawer.tab);
      return;
    }
    const w = drawer.item?.worktree;
    if (!w) return; // 运行中但载荷还没有 worktree：下一轮再试
    const snapshot = JSON.stringify(task);
    if (w.cleanupTaskJson === snapshot) return;
    w.cleanupTaskJson = snapshot;
    w.cleanupTask = task;
    f_renderDrawer();
    f_activateDrawerTab(state.drawer.tab);
  }, 2000);
  f_wtTaskPolls.set(id, timer);
}

// 切换 / 复制 / 重试的事件绑定（renderDrawer 装配后调用）。
function f_bindWorktreeWidgets(drawer, it) {
  drawer.querySelector('[data-wt-cleanup]')?.addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try { await f_applicationActions().items.retryWorkspaceCleanup(it.id); }
    finally { button.disabled = false; }
  });
  // BUG-20261130-003：详情首屏不再内联核对 dev 提交——抽屉装配后异步补齐复验信息（每条目在途
  // 去重），完成或失败都只更新提示条区域；点击「重新复验」时会先等待在途核对再弹确认框。
  if (it.worktree?.targetTipPending) f_loadWtTargetTip(it);
  // BUG-20261202-007：详情打开即有进行中的收口复验任务（刷新后重开、其它入口发起）时继续轮询。
  if (it.worktree?.cleanupTask?.status === 'running') f_pollCleanupTask(it.id);
  // BUG-20261129-008：「在当前 dev 上重新复验」先弹确认框列出原合回提交与本次要验证的提交，确认后才发请求。
  drawer.querySelector('[data-wt-reverify]')?.addEventListener('click', async event => {
    const button = event.currentTarget;
    // BUG-20261130-003：核对可能在途（按钮为等待态）——先等它完成再弹确认框，避免用空提交信息确认。
    if (it.worktree?.targetTipPending) {
      button.disabled = true;
      try { await f_loadWtTargetTip(it); } finally { button.disabled = false; }
    }
    const w = it.worktree || {};
    if (w.targetTipFailed) { f_toast('Git 查询失败，复验信息暂不可用', true); return; }
    if (w.targetTipPending) return; // 核对仍未完成（异常兜底）：不弹空信息的确认框
    const ok = await f_uiConfirm({
      title: '在当前 dev 上重新复验',
      lines: [
        `原合回提交：${w.mergedTip || ''}`,
        `本次验证的提交：${w.targetTip || ''}`,
        '将在该版本上重新运行 lint 和本单登记用例。复验期间 dev 再次前进时，本次结果作废。',
      ],
      confirmText: '开始复验',
    });
    if (!ok) return;
    button.disabled = true;
    try {
      await f_applicationActions().items.retryWorkspaceCleanup(it.id, { atCurrent: true });
      // BUG-20261202-007：发起复验后无条件挂轮询——任务可能在抽屉刷新前就已跑完（替身/快任务），
      // 只在 running 时挂轮询会错过终态提示（toast）。
      f_pollCleanupTask(it.id);
    } finally { button.disabled = false; }
  });
  // BUG-20261204-004：解除清理记录（人工专属）——确认框说明影响并要求必填原因；成功后提示并
  // 刷新详情（清理记录消失，收口待处理提示条随详情重渲染消失），取消或失败不改动现场。
  // 第二轮（SC-27）：成功后走 refreshAfterTransition——主轮询拉取看板数据并按签名重绘卡片列表，
  // 卡片标注随之从「已合回，清理待处理」变为「已停放 · 清理记录已解除：…」；只刷详情不刷列表
  // 会留下过期的「已合回」标注。
  drawer.querySelector('[data-wt-release]')?.addEventListener('click', async () => {
    const released = await f_uiReleaseCleanupConfirm({ id: it.id, mergedTip: it.worktree?.mergedTip || '' });
    if (!released) return;
    f_toast('已解除清理记录，可重新认领后继续开发', false);
    await f_applicationActions().app.refreshAfterTransition();
  });
  drawer.querySelector('[data-wt-switch]')?.addEventListener('click', () => {
    const toWorktree = f_wtDrawerState.source !== 'worktree';
    f_wtDrawerState.source = toWorktree ? 'worktree' : 'board';
    f_wtDrawerState.notice = toWorktree ? (it.worktree?.valid ? 'active' : 'invalid') : null;
    state.drawer.doc = null;
    state.drawer.docCache = {};
    state.drawer.docSeq = (state.drawer.docSeq || 0) + 1;
    f_renderDrawer();
    f_activateDrawerTab(state.drawer.tab);
  });
  drawer.querySelector('[data-copy-wt-conflict]')?.addEventListener('click', async () => {
    const { path, syncConflict: conflict } = it.worktree;
    const prompt = [
      `请处理 ${it.id} 的 Git 合并冲突。`,
      `工作区：${path}`,
      `合并方向：${conflict.source} → ${conflict.target}`,
      `冲突文件：${conflict.files.join('、') || '请以 git status 为准'}`,
      '',
      'Git 输出：',
      conflict.output,
      '',
      '请在该工作区运行 git status 核对现场，解决冲突并保留双方有效改动。重跑 lint 与关联用例，通过后重新上报。若业务取舍不明确，请列出分歧交人工决定。',
    ].join('\n');
    const ok = await f_copyPlain(prompt);
    f_toast(ok ? '已复制' : '复制失败', !ok);
  });
  const copyPath = String(it.worktree?.path || '');
  for (const btn of drawer.querySelectorAll('[data-copy-wt],[data-copy-wt-notice]')) {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const ok = await f_copyPlain(copyPath);
      f_toast(ok ? '已复制' : '复制失败', !ok);
    });
  }
}

// 详情重载后的工作区联动（SPEC-09 异常）：查看期间工作区被合回删除 → 自动切回看板目录并提示；
// 记录仍存在但目录已失效（valid=false）且正在查看时按目录无效提示。返回是否发生了切换（需重渲染）。
function f_syncWorktreeOnDetail(it) {
  if (f_wtDrawerState.id !== it.id) return false;
  if (f_wtDrawerState.source === 'worktree' && (!it.worktree || (it.worktree.state === 'cleanup-pending' && !it.worktree.valid))) {
    f_wtDrawerState.source = 'board';
    f_wtDrawerState.notice = 'merged-removed';
    return true;
  }
  return false;
}

// REQ-20261125-005 详情抽屉的工作区视图状态（SPEC-09）：id = 当前条目（换条目复位），
// source = 数据源（board / worktree），notice = 提示条形态（active / merged-removed / invalid / null）。
// 跨自动刷新保持（同一 id 重渲染不复位）；合回删除后在下次刷新时自动切回并提示。
const f_wtDrawerState = { id: null, source: 'board', notice: null };

function f_esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

// 私有：dv 行的复制纯文本（REQ-20261125-002，+ 绿行 / − 红行 / 灰注原样）——弹层右栏
// 单项复制与区域分框复制共用
function f_copyLineOf(r) {
  return r.kind === 'add' ? `+ ${r.text}` : r.kind === 'del' ? `− ${r.text}` : r.text;
}

function f_fmtTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function f_shortOwner(o) {
  return String(o || '').length > 18 ? String(o).slice(0, 17) + '…' : o;
}

// 本地看板的内容来自自己仓库的 markdown；这里做一层轻量兜底防注入
function f_sanitizeHtml(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
}

function f_renderMd(md) {
  try {
    return f_sanitizeHtml(window.marked.parse(md || ''));
  } catch {
    return `<pre>${f_esc(md)}</pre>`;
  }
}

let toastTimer = null;
// BUG-20261124-002：opts.lines 带多行清单时逐行渲染（.toast-lines 纵向排版），opts.stayMs
// 自定义停留时长——带清单的删除结果提示停留更久，读得完再自动消失。
function f_toast(msg, isErr = false, action = null, opts = null) {
  const i_el = f_$('#toast');
  i_el.classList.toggle('err', isErr);
  i_el.classList.remove('hidden');
  i_el.classList.toggle('toast-lines', Boolean(opts && Array.isArray(opts.lines) && opts.lines.length > 1));
  if (action) {
    const text = document.createElement('span');
    text.textContent = msg;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-act';
    btn.textContent = action.label;
    btn.addEventListener('click', async () => {
      clearTimeout(toastTimer);
      i_el.classList.add('hidden');
      i_el.replaceChildren();
      try { await action.run(); } catch (e) { f_toast(e.message, true); }
    });
    i_el.replaceChildren(text, btn);
  } else if (opts && Array.isArray(opts.lines) && opts.lines.length > 1) {
    const lines = opts.lines.map((line) => {
      const el = document.createElement('span');
      el.className = 'toast-line';
      el.textContent = line;
      return el;
    });
    i_el.replaceChildren(...lines);
  } else {
    i_el.replaceChildren();
    i_el.textContent = msg;
  }
  clearTimeout(toastTimer);
  const stay = action ? 8000 : (opts && opts.stayMs) || 3200;
  toastTimer = setTimeout(() => i_el.classList.add('hidden'), stay);
}

/* ---------- 页内确认对话框（BUG-20260907-009） ---------- */

// 同步 window.confirm 在 ZCode 内置浏览器（IAB）中会冻结主线程且无可见弹窗，
// 导致整页卡死、轮询停摆。uiConfirm 是异步页面内自绘对话框：返回 Promise<boolean>，
// 不阻塞事件循环；样式复用 .modal-wrap / .modal / .modal-foot / .btn。
let confirmActive = null; // 未决确认的收尾函数：同屏互斥，后来者自动取消旧框
// 代码检视生成中条目（REQ-20261031-001）：忙态进模块级状态——生成期间主轮询会整体重建
// 抽屉（留痕提交落库 → 提交状态签名变化），忙态只挂在按钮节点上会被重建冲掉，看起来像
// 提前完成；按条目记录，重建后的按钮渲染据此恢复「检视中…」禁用态。
const reportGenBusy = new Set();
// lines：多行说明（BUG-20261129-008），每行独立一个说明节点——页面按整个文本节点处理文案，
// 带提交号的行与固定说明句分开后各自独立；与 message 同时给出时先渲染 message。
function f_uiConfirm({ title, message = '', lines = [], confirmText = '确定', cancelText = '取消', danger = false, worktree = null } = {}) {
  return new Promise((resolve) => {
    if (confirmActive) confirmActive(false); // 同屏至多一个确认框
    const close = (ok) => {
      window.removeEventListener('keydown', onKey, true);
      overlay.remove();
      confirmActive = null;
      resolve(ok);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(false); }
      else if (e.key === 'Enter') { e.preventDefault(); close(true); }
    };
    const overlay = document.createElement('div');
    overlay.className = 'modal-wrap confirm-wrap';
    const box = document.createElement('div');
    box.className = 'modal confirm-box';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    const head = document.createElement('div');
    head.className = 'confirm-title';
    head.textContent = title;
    box.appendChild(head);
    if (message) {
      const body = document.createElement('div');
      body.className = 'confirm-message';
      body.textContent = message;
      box.appendChild(body);
    }
    for (const line of lines) {
      const body = document.createElement('div');
      body.className = 'confirm-message';
      body.textContent = line;
      box.appendChild(body);
    }
    // REQ-20261126-005：条目有关联工作区时多一行说明「删除时将一并清理」并给出工作区路径；
    // 没有关联工作区的条目不出现这一行。说明文案与路径分节点渲染（路径是数据不翻译）。
    if (worktree?.path) {
      const hint = document.createElement('div');
      hint.className = 'confirm-worktree';
      hint.setAttribute('data-confirm-worktree', '');
      hint.append(
        '该条目有关联的独立工作区，删除时将一并清理：',
        Object.assign(document.createElement('span'), { className: 'confirm-worktree-path', textContent: worktree.path }),
      );
      box.appendChild(hint);
    }
    const actions = document.createElement('div');
    actions.className = 'modal-foot';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'btn';
    cancel.textContent = cancelText;
    cancel.addEventListener('click', () => close(false));
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = `btn ${danger ? 'danger' : 'primary'}`;
    ok.textContent = confirmText;
    ok.addEventListener('click', () => close(true));
    actions.appendChild(cancel);
    actions.appendChild(ok);
    box.appendChild(actions);
    overlay.appendChild(box);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(false); });
    document.body.appendChild(overlay);
    window.dispatchEvent?.(new CustomEvent('atb:overlay-open', { detail: overlay })); // 弹层打开即派发打开事件（语言翻译层据此就地翻译弹层文案）
    window.addEventListener('keydown', onKey, true);
    confirmActive = close;
    ok.focus(); // 打开即聚焦确认按钮，Enter/Escape 可达
  });
}

/* ---------- 定时发布提醒提示框（REQ-20261210-013，全局面板层） ---------- */

// 「定时发布提醒」自绘弹层：存在未发布的定时发布计划时由任务启动按钮（AI 分析 / AI 开发的
// 「开始」「启动新一轮」）与主轮询（检测在途运行）两条路径触发，何时弹由定时发布域 action
// 判定（同一（计划, 运行）只弹一次的记录归 action）。提示框不阻塞任何任务执行：仅展示计划
// 与建议，「去发布」跳转发布模块版本计划、「知道了」仅关闭；点遮罩 / Esc 同「知道了」。
// 同一时刻至多一个提醒框——再次提醒先收旧框，不叠加。
let f_scheduledReleaseReminderEl = null;

function f_closeScheduledReleaseReminder() {
  const cur = f_scheduledReleaseReminderEl;
  if (!cur) return;
  f_scheduledReleaseReminderEl = null;
  window.removeEventListener('keydown', cur.onKey, true);
  cur.overlay.remove();
}

function f_showScheduledReleaseReminder({ plan, onGoRelease } = {}) {
  if (!plan || !plan.id) return;
  f_closeScheduledReleaseReminder(); // 单例：重复提醒先收旧框
  const overlay = document.createElement('div');
  overlay.className = 'modal-wrap confirm-wrap';
  const box = document.createElement('div');
  box.className = 'modal confirm-box';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', '定时发布提醒');
  const head = document.createElement('div');
  head.className = 'confirm-title';
  head.textContent = '定时发布提醒';
  box.appendChild(head);
  const planLine = document.createElement('div');
  planLine.className = 'confirm-message';
  planLine.textContent = `计划 ${plan.id} · ${plan.name || ''}`;
  box.appendChild(planLine);
  const adviseLine = document.createElement('div');
  adviseLine.className = 'confirm-message';
  adviseLine.textContent = '检测到定时发布计划尚未发布，建议先完成发布再继续。本次启动不受影响。';
  box.appendChild(adviseLine);
  const actions = document.createElement('div');
  actions.className = 'modal-foot';
  const goRelease = document.createElement('button');
  goRelease.type = 'button';
  goRelease.className = 'btn primary';
  goRelease.textContent = '去发布';
  goRelease.addEventListener('click', () => {
    f_closeScheduledReleaseReminder();
    onGoRelease?.(); // 跳转发布模块版本计划（导航归定时发布域 action 回调，不影响任务执行）
  });
  const know = document.createElement('button');
  know.type = 'button';
  know.className = 'btn';
  know.textContent = '知道了';
  know.addEventListener('click', () => f_closeScheduledReleaseReminder());
  actions.appendChild(goRelease);
  actions.appendChild(know);
  box.appendChild(actions);
  overlay.appendChild(box);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) f_closeScheduledReleaseReminder(); });
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); f_closeScheduledReleaseReminder(); }
  };
  window.addEventListener('keydown', onKey, true);
  f_scheduledReleaseReminderEl = { overlay, onKey };
  document.body.appendChild(overlay);
  window.dispatchEvent?.(new CustomEvent('atb:overlay-open', { detail: overlay })); // 弹层打开即派发打开事件（语言翻译层据此就地翻译弹层文案）
  know.focus();
}

/* ---------- 解除清理记录确认框（BUG-20261204-004，人工专属操作的最后一步） ---------- */

// 列出原合回提交（短号展示、悬停 title 看完整号）与两行影响说明，原因必填（空白时「确认解除」
// 不可用）；请求失败时确认框与已填原因保留、框内显示失败原因，可直接再次确认或取消；成功关闭
// 并返回 true（调用方负责成功提示与详情刷新）。取消 / Esc / 点击遮罩不发请求。
function f_uiReleaseCleanupConfirm({ id, mergedTip } = {}) {
  return new Promise((resolve) => {
    if (confirmActive) confirmActive(false); // 同屏至多一个确认框
    let busy = false; // 请求进行中：取消与确认置灰、Esc / 遮罩不关闭（等待服务返回）
    const close = (released) => {
      window.removeEventListener('keydown', onKey, true);
      overlay.remove();
      confirmActive = null;
      resolve(released);
    };
    // Esc 在 window 捕获阶段消费：stopPropagation 拦住事件继续传到 document 的全局关闭链
    //（f_onGlobalKeydown），否则按 Esc 会把确认框和详情抽屉一起关掉，违反「一次只关一层」
    //（BUG-20261204-004 第二轮，SC-28）。
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy) { e.preventDefault(); e.stopPropagation(); close(false); }
    };
    const overlay = document.createElement('div');
    overlay.className = 'modal-wrap confirm-wrap';
    const box = document.createElement('div');
    box.className = 'modal confirm-box';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    const head = document.createElement('div');
    head.className = 'confirm-title';
    head.textContent = '解除清理记录';
    box.appendChild(head);
    const mergedLine = document.createElement('div');
    mergedLine.className = 'confirm-message';
    mergedLine.textContent = `原合回提交：${String(mergedTip || '').slice(0, 7)}`;
    mergedLine.title = String(mergedTip || '');
    box.appendChild(mergedLine);
    for (const line of ['这次合回的提交保留在 dev 上，不再复验。', '工作区和工作分支保留；解除后可以重新认领，继续开发。']) {
      const body = document.createElement('div');
      body.className = 'confirm-message';
      body.textContent = line;
      box.appendChild(body);
    }
    const reasonInput = document.createElement('textarea');
    reasonInput.className = 'release-reason';
    reasonInput.placeholder = '解除原因（必填）';
    reasonInput.rows = 3;
    reasonInput.addEventListener('input', () => { ok.disabled = !reasonInput.value.trim(); });
    box.appendChild(reasonInput);
    const errorLine = document.createElement('div');
    errorLine.className = 'confirm-message release-error';
    errorLine.style.display = 'none';
    box.appendChild(errorLine);
    const actions = document.createElement('div');
    actions.className = 'modal-foot';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'btn';
    cancel.textContent = '取消';
    cancel.addEventListener('click', () => { if (!busy) close(false); });
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'btn danger';
    ok.textContent = '确认解除';
    ok.disabled = true; // 原因为空时不可用
    ok.addEventListener('click', async () => {
      const reason = reasonInput.value.trim();
      if (!reason || busy) return;
      busy = true;
      cancel.disabled = true;
      ok.disabled = true;
      errorLine.style.display = 'none';
      try {
        await f_applicationActions().items.releaseWorktreeCleanup(id, reason);
        busy = false;
        close(true);
      } catch (e) {
        busy = false;
        cancel.disabled = false;
        ok.disabled = false;
        errorLine.textContent = String(e && e.message ? e.message : e);
        errorLine.style.display = '';
      }
    });
    actions.appendChild(cancel);
    actions.appendChild(ok);
    box.appendChild(actions);
    overlay.appendChild(box);
    overlay.addEventListener('click', (e) => { if (e.target === overlay && !busy) close(false); });
    document.body.appendChild(overlay);
    window.dispatchEvent?.(new CustomEvent('atb:overlay-open', { detail: overlay })); // 弹层打开即派发打开事件（语言翻译层据此就地翻译弹层文案）
    window.addEventListener('keydown', onKey, true);
    confirmActive = (value) => close(Boolean(value));
    reasonInput.focus();
  });
}

/* ---------- 取消合入 / 取消发布弹窗（REQ-20261210-002 / REQ-20261210-012，人工专属操作） ---------- */

// 原因选项固定三项（与服务端取消原因同一清单；选项固定、默认不选）。
const f_CANCEL_MERGE_REASONS = ['需求不合理', '实现不合理', '质量不过关'];

// 「取消合入」（已合入待测试条目放弃本次合入，REQ-20261210-002）与「取消发布」（已完成条目
// 回退的唯一通道，REQ-20261210-012）共用同一弹窗构建：三选一原因（默认不选，未选时确认按钮
// 不可用）；确认后服务端创建回退单与复制单两个待接受需求单，成功关闭弹窗、toast（cfg.successToast）
// 并刷新看板；失败时弹窗保持、错误原样展示、按钮恢复可用可重试。点「取消」/ Esc / 遮罩不发请求、
// 不创建任何条目（异常流程：放弃操作无副作用）。cfg.ns 是 DOM 属性命名空间（两侧测试各自锚定）。
function f_openCancelSourceModal(cfg) {
  return new Promise((resolve) => {
    if (confirmActive) confirmActive(false); // 同屏至多一个确认框
    let busy = false; // 请求进行中：取消与确认置灰、Esc / 遮罩不关闭（等待服务返回）
    const close = (created) => {
      window.removeEventListener('keydown', onKey, true);
      overlay.remove();
      confirmActive = null;
      resolve(created);
    };
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy) { e.preventDefault(); e.stopPropagation(); close(null); }
    };
    const overlay = document.createElement('div');
    overlay.className = 'modal-wrap confirm-wrap';
    const box = document.createElement('div');
    box.className = 'modal confirm-box';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute(`data-${cfg.ns}-modal`, '');
    const head = document.createElement('div');
    head.className = 'confirm-title';
    head.textContent = cfg.title;
    box.appendChild(head);
    // 说明文字写清点确认后会发生什么（新提回退单 + 新建复制单；item ID 是数据不翻译，单独成行）
    const introLine = document.createElement('div');
    introLine.className = 'confirm-message';
    introLine.setAttribute(`data-${cfg.ns}-intro`, '');
    introLine.textContent = cfg.intro;
    box.appendChild(introLine);
    for (const line of cfg.notes) {
      const body = document.createElement('div');
      body.className = 'confirm-message';
      body.textContent = line;
      box.appendChild(body);
    }
    let selected = '';
    const reasonBox = document.createElement('div');
    reasonBox.className = 'cancel-merge-reasons'; // 两类取消弹窗共用同一选项行样式
    for (const reason of f_CANCEL_MERGE_REASONS) {
      const label = document.createElement('label');
      label.className = 'confirm-option'; // 复用确认面板的选项行形态（统一样式）
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = `${cfg.ns}-reason`;
      input.value = reason;
      input.addEventListener('change', () => { selected = input.value; ok.disabled = false; });
      const text = document.createElement('span');
      text.textContent = reason;
      label.append(input, text);
      reasonBox.appendChild(label);
    }
    box.appendChild(reasonBox);
    const errorLine = document.createElement('div');
    errorLine.className = 'confirm-message release-error';
    errorLine.style.display = 'none';
    box.appendChild(errorLine);
    const actions = document.createElement('div');
    actions.className = 'modal-foot';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'btn';
    cancel.setAttribute(`data-${cfg.ns}-cancel`, '');
    cancel.textContent = cfg.cancelText;
    cancel.addEventListener('click', () => { if (!busy) close(null); });
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'btn danger';
    ok.setAttribute(`data-${cfg.ns}-confirm`, '');
    ok.textContent = cfg.confirmText;
    ok.disabled = true; // 默认不选原因，未选时不可用
    ok.addEventListener('click', async () => {
      if (!selected || busy) return;
      busy = true;
      cancel.disabled = true;
      ok.disabled = true;
      ok.textContent = '提交中…'; // 防重复提交
      errorLine.style.display = 'none';
      try {
        const r = await cfg.submit(selected);
        busy = false;
        close(r);
        f_toast(cfg.successToast(r));
        await f_applicationActions().app.refreshAfterTransition(); // 看板待接受档出现两个新条目
      } catch (e) {
        busy = false;
        cancel.disabled = false;
        ok.disabled = false;
        ok.textContent = cfg.confirmText;
        errorLine.textContent = String(e && e.message ? e.message : e);
        errorLine.style.display = '';
      }
    });
    actions.appendChild(cancel);
    actions.appendChild(ok);
    box.appendChild(actions);
    overlay.appendChild(box);
    overlay.addEventListener('click', (e) => { if (e.target === overlay && !busy) close(null); });
    document.body.appendChild(overlay);
    window.dispatchEvent?.(new CustomEvent('atb:overlay-open', { detail: overlay })); // 弹层打开即派发打开事件（语言翻译层据此就地翻译弹层文案）
    window.addEventListener('keydown', onKey, true);
    confirmActive = (value) => close(value || null);
    ok.focus();
  });
}

// REQ-20261211-007：「增加特性开关」创建中的条目编号（模块级单值——同一时刻只允许一个创建
// 在途；抽屉随轮询重建时按钮按此渲染禁用态，忙态期间重复点击不产生重复请求与重复条目）。
let f_flagAddPending = null;

// REQ-20261211-007 SC-2：详情抽屉点「增加特性开关」——为已合入需求单一键创建特性开关需求单
//（submitted；标题与描述在 action 层拼装，见 actions/items.mjs f_createFeatureFlagItem）。
// 成功 toast 写明新单编号并刷新看板（待接受档可见新单，原需求单状态与内容不变）；
// 失败 toast 透出错误且按钮恢复可用，可重试。
async function f_createFeatureFlagItem(it) {
  if (f_flagAddPending) return; // 忙态防重复点击
  f_flagAddPending = it.id;
  f_renderDrawer(); // 按钮即时转禁用（创建中…）
  try {
    const created = await f_applicationActions().items.createFeatureFlagItem(it.id, it.title);
    f_toast(`✓ 已创建特性开关需求单 ${created.id}`);
    await f_applicationActions().app.refreshAfterTransition(); // 看板待接受档出现新单
  } catch (e) {
    f_toast(String(e && e.message ? e.message : e), true);
  } finally {
    f_flagAddPending = null;
    f_renderDrawer(); // 按钮恢复可用（轮询重建与手动恢复双口径一致）
  }
}

// 取消合入弹窗（REQ-20261210-002）：已合入待测试条目放弃本次合入。
function f_openCancelMergeModal(it) {
  return f_openCancelSourceModal({
    ns: 'cancel-merge',
    title: '取消合入',
    intro: `确认后将创建两个待接受需求单：一个回退 ${it.id} 合回 dev 的全部提交，一个复制原条目内容用于重新登记。`,
    notes: ['回退前请先评估是否涉及其他条目的代码调整；回退不能在 AI 分析或开发任务实施中进行。'],
    cancelText: '关闭',
    confirmText: '确认取消合入',
    submit: (reason) => f_applicationActions().items.cancelMerge(it.id, reason),
    successToast: (r) => `✓ 已创建回退单 ${r.revert.id} 与复制单 ${r.copy.id}（均为待接受需求单）`,
  });
}

// 取消发布弹窗（REQ-20261210-012）：已完成条目回退的唯一通道，产物与取消合入同构；
// 说明额外写明「原条目保持已完成」。
function f_openCancelPublishModal(it) {
  return f_openCancelSourceModal({
    ns: 'cancel-publish',
    title: `取消发布 · ${it.id}`,
    intro: `确认后将创建两个待接受需求单：一个回退 ${it.id} 已发布的全部提交，一个复制原条目内容用于重新登记。`,
    notes: [
      '回退前请先评估是否涉及其他条目的代码调整；回退不能在 AI 分析或开发任务实施中进行。',
      '原条目保持已完成不变。',
    ],
    cancelText: '取消',
    confirmText: '确认取消发布',
    submit: (reason) => f_applicationActions().items.cancelPublish(it.id, reason),
    successToast: (r) => `✓ ${it.id} 已发起取消发布：回退需求 ${r.revert.id}、复制需求 ${r.copy.id}`,
  });
}

/* ---------- 强制收尾在途运行（REQ-20261206-001，人工专属操作） ---------- */

// 私有：面板「强制收尾」的入口流程——打开带必填原因的确认框，成功后提示并刷新面板。
async function f_forceCloseoutFromPanel() {
  const current = state.batchData?.current;
  if (!current) return;
  const r = await f_uiForceCloseoutConfirm({ current });
  if (!r) return;
  f_toast(`已收尾 ${r.runId}，实施锁已释放`);
  state.batchSig = '';
  await f_applicationActions().app.refreshBatch();
}

// 强制收尾确认框：写明条目编号、运行编号、占用者与收尾后果，原因必填（最多 200 字，空白时
// 「确认强制收尾」不可用）；请求失败时确认框与已填原因保留、框内显示失败原因，可直接重试；
// 请求进行中按钮显示「收尾中…」并禁用，防重复提交。取消 / Esc / 点击遮罩不发请求。
// 返回收尾结果；取消返回 false。
function f_uiForceCloseoutConfirm({ current }) {
  return new Promise((resolve) => {
    if (confirmActive) confirmActive(false); // 同屏至多一个确认框
    const f_MAX = 200; // 原因字数上限（与服务端一致）
    let busy = false; // 请求进行中：取消与确认置灰、Esc / 遮罩不关闭（等待服务返回）
    const close = (result) => {
      window.removeEventListener('keydown', onKey, true);
      overlay.remove();
      confirmActive = null;
      resolve(result);
    };
    const onKey = (e) => { if (e.key === 'Escape' && !busy) { e.preventDefault(); close(false); } };
    const overlay = document.createElement('div');
    overlay.className = 'modal-wrap confirm-wrap';
    const box = document.createElement('div');
    box.className = 'modal confirm-box';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'forceCloseoutTitle');
    const head = document.createElement('div');
    head.className = 'confirm-title';
    head.id = 'forceCloseoutTitle';
    head.textContent = '强制收尾这条执行？';
    box.appendChild(head);
    const lines = [
      `条目：${current.itemId} · 运行：${current.runId} · 占用者：${current.owner || '—'}`,
      '收尾后会释放实施锁，条目回到已计划队列，可以被重新领取。',
      '仅在确认执行子代理的会话已经结束（会话被关掉、不再响应）时使用；子代理还在运行时收尾，两个执行会撞在一起。',
    ];
    // 已认领的运行多一句工作区说明；服务端的「已认领」口径是条目不是已接受且占用者与运行一致
    if (current.phase !== 'reserved') lines.push('该条目的工作区会停放，已写入的改动保留。');
    for (const line of lines) {
      const body = document.createElement('div');
      body.className = 'confirm-message';
      body.textContent = line;
      box.appendChild(body);
    }
    // 说明行用与其他行同款的文本节点（页面按整个文本节点处理文案）；输入框靠 id 与读屏名称关联
    const label = document.createElement('div');
    label.className = 'confirm-message';
    label.textContent = '原因（必填）';
    box.appendChild(label);
    const reasonInput = document.createElement('textarea');
    reasonInput.className = 'release-reason';
    reasonInput.id = 'forceCloseoutReason';
    reasonInput.setAttribute('aria-label', '原因（必填）');
    reasonInput.placeholder = '原因（必填）';
    reasonInput.maxLength = f_MAX; // 超过 200 字不允许输入，服务端同样拒绝
    reasonInput.rows = 3;
    box.appendChild(reasonInput);
    const counter = document.createElement('div');
    counter.className = 'muted small';
    counter.id = 'forceCloseoutCount';
    box.appendChild(counter);
    const errorLine = document.createElement('div');
    errorLine.className = 'confirm-message release-error';
    errorLine.setAttribute('role', 'alert');
    errorLine.style.display = 'none';
    box.appendChild(errorLine);
    const actions = document.createElement('div');
    actions.className = 'modal-foot';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'btn';
    cancel.textContent = '取消';
    cancel.addEventListener('click', () => { if (!busy) close(false); });
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'btn danger';
    ok.textContent = '确认强制收尾';
    ok.disabled = true; // 原因为空时不可用
    const sync = () => {
      const n = [...reasonInput.value.trim()].length;
      counter.textContent = `已填 ${n}/${f_MAX} 字`;
      ok.disabled = busy || n === 0 || n > f_MAX;
    };
    reasonInput.addEventListener('input', sync);
    ok.addEventListener('click', async () => {
      const reason = reasonInput.value.trim();
      if (!reason || [...reason].length > f_MAX || busy) return;
      busy = true;
      sync();
      cancel.disabled = true;
      ok.textContent = '收尾中…';
      errorLine.style.display = 'none';
      try {
        const r = await f_applicationActions().tasks.forceCloseoutFlow({ state }, current.runId, reason);
        busy = false;
        close(r);
      } catch (e) {
        busy = false;
        cancel.disabled = false;
        ok.textContent = '确认强制收尾';
        sync();
        errorLine.textContent = String(e && e.message ? e.message : e);
        errorLine.style.display = '';
      }
    });
    actions.appendChild(cancel);
    actions.appendChild(ok);
    box.appendChild(actions);
    overlay.appendChild(box);
    overlay.addEventListener('click', (e) => { if (e.target === overlay && !busy) close(false); });
    document.body.appendChild(overlay);
    window.dispatchEvent?.(new CustomEvent('atb:overlay-open', { detail: overlay })); // 弹层打开即派发打开事件（语言翻译层据此就地翻译弹层文案）
    window.addEventListener('keydown', onKey, true);
    confirmActive = close;
    sync();
    reasonInput.focus();
  });
}

/* ---------- 删除被工作区核对阻止的对话框（REQ-20261126-005） ---------- */

// 私有：按服务端 blocked.reason 映射四种阻止原因的说明文案（Git 原文经 detail 单独一行展示）。
function f_deleteBlockedReasonText(reason) {
  switch (reason) {
    case 'uncommitted-changes': return '工作区里有未提交改动（含未跟踪文件），暂时无法删除';
    case 'unique-commits': return '工作区里有尚未合入目标分支的独有提交（书签分支可能存有尚未采纳的分析产出）';
    case 'git-failed': return 'Git 清理工作区失败';
    case 'invalid-worktree': return '工作区目录无效（不是有效的 git 工作区）';
    default: return '工作区未能清理，暂时无法删除';
  }
}

// 页内自绘「无法删除」对话框（自绘原因同 uiConfirm）：说明原因、工作区路径与处理指引，
// 提供复制工作区路径；关闭后原删除入口仍可用，人工处理完可从原入口重试。
// REQ-20261216-013：新增危险按钮「强制删除」（data-delete-force，复制按钮之后、关闭之前）——
// 人工确认放弃工作区内容时点它，对话框以 'force' 关闭，由调用方再弹危险二次确认；其余关闭
// 路径（关闭按钮 / Esc / 点遮罩）以 undefined 关闭，行为不变。
function f_uiDeleteBlocked({ id, blocked = {} } = {}) {
  return new Promise((resolve) => {
    if (confirmActive) confirmActive(false); // 同屏至多一个确认框
    const close = (choice) => {
      window.removeEventListener('keydown', onKey, true);
      overlay.remove();
      confirmActive = null;
      resolve(choice);
    };
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    const overlay = document.createElement('div');
    overlay.className = 'modal-wrap confirm-wrap';
    const box = document.createElement('div');
    box.className = 'modal confirm-box';
    box.setAttribute('data-delete-blocked', '');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    const head = document.createElement('div');
    head.className = 'confirm-title';
    head.textContent = `无法删除 ${id}`;
    box.appendChild(head);
    const reason = document.createElement('div');
    reason.className = 'confirm-message';
    reason.setAttribute('data-block-reason', '');
    reason.textContent = f_deleteBlockedReasonText(blocked.reason);
    if (blocked.detail) {
      // Git 原文如实带回（BLOCK-GIT），供人工定位；单独节点，不参与翻译
      reason.appendChild(Object.assign(document.createElement('div'), { className: 'confirm-blocked-detail', textContent: blocked.detail }));
    }
    box.appendChild(reason);
    if (blocked.path) {
      const pathEl = document.createElement('div');
      pathEl.className = 'confirm-blocked-path';
      pathEl.setAttribute('data-block-path', '');
      pathEl.textContent = blocked.path;
      box.appendChild(pathEl);
    }
    const guide = document.createElement('div');
    guide.className = 'confirm-message';
    guide.textContent = '条目与工作区均已保留，处理后可回到原入口重新删除。';
    box.appendChild(guide);
    const actions = document.createElement('div');
    actions.className = 'modal-foot';
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'btn';
    copy.setAttribute('data-delete-copy-path', '');
    copy.textContent = '复制工作区路径';
    copy.addEventListener('click', async () => {
      const okCopy = await f_copyPlain(blocked.path || '');
      f_toast(okCopy ? `已复制 ${blocked.path}` : '复制失败，请手动复制', !okCopy);
    });
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn';
    closeBtn.textContent = '关闭';
    closeBtn.addEventListener('click', () => close());
    // REQ-20261216-013：强制删除入口（危险样式，与看板既有危险按钮同配色）——点击后以
    // 'force' 关闭本对话框，由调用方弹危险二次确认框；不做任何请求。
    const forceBtn = document.createElement('button');
    forceBtn.type = 'button';
    forceBtn.className = 'btn danger';
    forceBtn.setAttribute('data-delete-force', '');
    forceBtn.textContent = '强制删除';
    forceBtn.addEventListener('click', () => close('force'));
    actions.appendChild(copy);
    actions.appendChild(forceBtn);
    actions.appendChild(closeBtn);
    box.appendChild(actions);
    overlay.appendChild(box);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    document.body.appendChild(overlay);
    window.dispatchEvent?.(new CustomEvent('atb:overlay-open', { detail: overlay })); // 弹层打开即派发打开事件（语言翻译层据此就地翻译弹层文案）
    window.addEventListener('keydown', onKey, true);
    confirmActive = close;
    closeBtn.focus();
  });
}

// REQ-20261216-013：「强制删除」危险二次确认框（data-delete-force-confirm）——标题点名条目，
// 说明完整列出让步的内容（未提交改动、未合入提交、整个工作区目录与条目）并以「不可恢复」
// 收尾；按钮行与看板删除确认框同次序「取消在左、确认在右」，确认按钮为危险主按钮。
// 返回 Promise<boolean>：确认 true；取消 / Esc / 点遮罩 false——取消后不发任何请求，现场原样。
function f_uiDeleteForceConfirm({ id } = {}) {
  return new Promise((resolve) => {
    if (confirmActive) confirmActive(false); // 同屏至多一个确认框
    const close = (ok) => {
      window.removeEventListener('keydown', onKey, true);
      overlay.remove();
      confirmActive = null;
      resolve(ok);
    };
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(false); } };
    const overlay = document.createElement('div');
    overlay.className = 'modal-wrap confirm-wrap';
    const box = document.createElement('div');
    box.className = 'modal confirm-box';
    box.setAttribute('data-delete-force-confirm', '');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    const head = document.createElement('div');
    head.className = 'confirm-title';
    head.textContent = `强制删除 ${id}？`;
    box.appendChild(head);
    const body = document.createElement('div');
    body.className = 'confirm-message';
    body.textContent = '将丢弃工作区里的全部未提交改动，以及工作分支、书签分支上尚未合入目标分支的提交；整个工作区目录连同条目一并删除，不可恢复。';
    box.appendChild(body);
    const actions = document.createElement('div');
    actions.className = 'modal-foot';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'btn';
    cancel.textContent = '取消';
    cancel.addEventListener('click', () => close(false));
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'btn danger';
    ok.textContent = '强制删除';
    ok.addEventListener('click', () => close(true));
    actions.appendChild(cancel);
    actions.appendChild(ok);
    box.appendChild(actions);
    overlay.appendChild(box);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(false); });
    document.body.appendChild(overlay);
    window.dispatchEvent?.(new CustomEvent('atb:overlay-open', { detail: overlay })); // 弹层打开即派发打开事件（语言翻译层据此就地翻译弹层文案）
    window.addEventListener('keydown', onKey, true);
    confirmActive = close;
    ok.focus();
  });
}

// 私有：REQ-20261126-005 删除进行中的忙态随渲染写入——重绘看板卡片（「删除中」标注与
// 两个删除入口的禁用按 deleteBusyOf 渲染恢复，主轮询重建卡片不冲掉），详情打开时同步
// 更新抽屉删除入口的禁用态；忙态事实由 actions 层 deleteBusyOf 提供。忙态不在列表内容
// 签名里，先清签名再重绘，保证本次重绘不被增量渲染门禁跳过。
function f_paintDeleteBusy(id, on) {
  state.listSig = '';
  f_renderBoard();
  const btn = f_$('#drawer')?.querySelector('[data-delete-id]');
  if (btn && state.drawer.id === id) btn.disabled = on;
}

/* ---------- 项目定位与切换 ---------- */

function f_shortProject(p) {
  const parts = String(p).split('/').filter(Boolean);
  return parts.length ? parts[parts.length - 1] : String(p);
}

function f_syncProjectUrl() {
  const q = f_applicationActions().app.navigationQuery();
  history.replaceState(null, '', location.pathname + (q ? `?${q}` : ''));
}

function f_renderNewProjBanner({ flash = false } = {}) {
  const wrap = f_$('#modalWrap');
  if (!wrap || wrap.classList.contains('hidden')) return;
  const banner = f_$('#newProjBanner');
  if (!banner) return;
  const submit = f_$('#fSubmit');
  const accept = f_$('#fSubmitAccept');
  const note = f_$('#fSubmitNote');
  const setSubmit = (on) => {
    if (submit) submit.disabled = !on;
    if (accept) accept.disabled = !on;
    if (note) note.textContent = on ? '提交目标以上方项目条为准' : '目标项目未确认，提交已禁用';
  };
  banner.classList.remove('loading', 'error');
  const model = f_applicationActions().app.newProjectPresentation();
  if (model.phase === 'loading') {
    banner.classList.add('loading');
    banner.innerHTML =
      '<span class="proj-banner-ico proj-banner-spin" aria-hidden="true"></span>' +
      '<div class="proj-banner-main">' +
      '<div class="proj-banner-cap">正在确认目标项目…</div>' +
      '<div class="proj-banner-path">项目列表加载中，暂不显示猜测性项目名</div>' +
      '</div>';
    setSubmit(false);
    return;
  }
  if (!model.canCreate) {
    banner.classList.add('error');
    banner.innerHTML =
      '<span class="proj-banner-ico" aria-hidden="true">⚠</span>' +
      '<div class="proj-banner-main">' +
      '<div class="proj-banner-cap">无法确认目标项目（项目列表加载失败）</div>' +
      '<div class="proj-banner-path">请在顶栏项目选择器重试后继续；提交已暂停，不会静默创建到旧项目</div>' +
      '</div>';
    setSubmit(false);
    return;
  }
  const p = model.project;
  banner.innerHTML =
    '<span class="proj-banner-ico" aria-hidden="true">▣</span>' +
    '<div class="proj-banner-main">' +
    '<div class="proj-banner-cap">将创建到项目</div>' +
    `<div class="proj-banner-name" title="${f_esc(p)}">${f_esc(f_shortProject(p))}</div>` +
    `<div class="proj-banner-path" title="${f_esc(p)}">${f_esc(p)}</div>` +
    (flash ? '<div class="proj-banner-switched">目标已切换（已填内容保留）</div>' : '') +
    '</div>';
  setSubmit(true);
  if (flash) {
    banner.classList.remove('flash');
    void banner.offsetWidth; // 重启动画：面板开着连续切换，每次都有高亮
    banner.classList.add('flash');
  }
}

function f_renderProjectSel() {
  const sel = f_$('#projectSel');
  if (!sel) return;
  const { list, loading, error } = f_applicationActions().app.projectSelectionModel();
  sel.innerHTML = '';
  const placeholder = (text, title) => {
    const o = document.createElement('option');
    o.textContent = text;
    o.title = title || text;
    sel.appendChild(o);
    return o;
  };
  if (loading) {
    // 尚不能确认项目：明确提示并禁用，不允许选择未加载的选项；
    // 已知项目（URL 深链 / 上次选择）显示其名称并标明加载中
    placeholder(
      state.project ? `${f_shortProject(state.project)}（加载中…）` : '加载项目中…',
      state.project || '正在加载项目列表…',
    );
    sel.disabled = true;
    sel.title = state.project || '正在加载项目列表…';
  } else if (error) {
    placeholder('加载失败，点此重试', '项目列表加载失败，点击本选择器重试').value = '__retry__';
    sel.disabled = false; // 保留交互：选中占位即触发重试（见 onProjectSelChange）
    sel.title = '项目列表加载失败，点击本选择器重试';
  } else if (!list.length) {
    placeholder('暂无项目', '暂无项目：打开「管理项目」初始化或导入');
    sel.disabled = true; // 无可选项：禁用但保留占位，管理项目入口不受影响
    sel.title = '暂无项目：打开「管理项目」初始化或导入';
  } else {
    for (const p of list) {
      const opt = document.createElement('option');
      opt.value = p;
      opt.textContent = f_shortProject(p);
      opt.title = p;
      opt.selected = p === state.project;
      sel.appendChild(opt);
    }
    sel.disabled = false;
    sel.title = state.project || '切换项目看板'; // 长名截断时悬浮可看完整路径
  }
}

/* ---------- 项目管理（REQ-20260910-005）：初始化 / 导入 / 移出 ---------- */

// 面板内交互态（列表数据用 state.projects / state.project，与切换器同源）
const projPanel = {};

function f_projNotice(text, isErr = false) {
  const i_el = f_$('#projNotice');
  i_el.textContent = text || '';
  i_el.classList.toggle('err', !!(isErr && text));
}

function f_syncProjSubmitLabel() {
  const s = f_$('#projSubmit');
  s.textContent = f_applicationActions().app.projectSubmitLabel();
}

// busy 态：提交按钮 + 表单 + 列表操作 + 单项/批量移出确认整体禁用，完成后恢复
function f_projSetBusy(on, label) {
  const s = f_$('#projSubmit');
  s.disabled = on;
  if (on) s.textContent = label || '处理中…';
  else f_syncProjSubmitLabel();
  f_$('#projMode').disabled = on;
  f_$('#projPath').disabled = on;
  f_$('#projRemoveOk').disabled = on;
  f_$('#projRemoveCancel').disabled = on;
  f_$('#projBatchOk').disabled = on;
  f_$('#projBatchCancel').disabled = on;
  for (const b of f_$('#projList').querySelectorAll('button')) b.disabled = on;
  f_renderProjScanBar(); // 检测条按钮随 busy 与检测态一并刷新
}

// 检测摘要 + 「重新检测」「移出所有不存在目录（N）」按钮状态
function f_renderProjScanBar() { const sum = f_$('#projScanSummary'), scanBtn = f_$('#projScanBtn'), rmBtn = f_$('#projRemoveMissingBtn'); if (!sum || !scanBtn || !rmBtn) return; const m = f_applicationActions().app.projectScanSummary(); sum.textContent = m.text; scanBtn.disabled = m.busy; rmBtn.textContent = m.removeLabel; rmBtn.disabled = m.removeDisabled; }

function f_renderProjPanelList() {
  const listEl = f_$('#projList');
  const projects = state.projects;
  if (!projects.length) {
    listEl.innerHTML = '<div class="notice">暂无项目。使用上方表单初始化或导入项目。</div>';
    return;
  }
  // 同名目录靠完整路径区分；路径可换行不被截断（.proj-path overflow-wrap:anywhere）
  listEl.innerHTML = projects.map((p) => {
    const st = f_applicationActions().app.projScanState(p);
    return `
    <div class="proj-row">
      <div class="proj-info">
        <div class="proj-name">${f_esc(f_shortProject(p))}${p === state.project ? '<span class="proj-cur">当前</span>' : ''}</div>
        <div class="proj-path" title="${f_esc(p)}">${f_esc(p)}</div>
        <div class="proj-scan-state ${st.cls}">${f_esc(st.text)}</div>
      </div>
      <div class="proj-acts">
        <button type="button" class="btn small"${projPanel.busy ? ' disabled' : ''} data-pj-switch="${f_esc(p)}">切换</button>
        <button type="button" class="btn small warn"${projPanel.busy ? ' disabled' : ''} data-pj-remove="${f_esc(p)}">移出</button>
      </div>
    </div>`;
  }).join('');
}

async function f_openProjPanel() {
  if (!f_$('#projModalWrap').classList.contains('hidden')) return;
  projPanel.opener = document.activeElement; // 记录打开入口（顶栏 / 空态卡），关闭后焦点返回
  return f_applicationActions().app.openProjectManagement();
}

async function f_submitProjForm(e) { e.preventDefault(); return f_applicationActions().app.submitProjForm(f_$('#projPath').value);
}

async function f_projListClick(e) { const sw = e.target.closest?.('[data-pj-switch]'); if (sw) return f_applicationActions().app.switchProjectFromPanel(sw.dataset.pjSwitch); const rm = e.target.closest?.('[data-pj-remove]'); if (rm) return f_applicationActions().app.requestRemoveProject(rm.dataset.pjRemove); }

/* ---------- File Board：横幅文件浏览 + 语法高亮（REQ-20260906-007） ---------- */

const MODULE_SUB = {
  commands: 'atb 命令统一入口：选择命令，按提示填参执行',
};

const VIEWS = ['status', 'build', 'runs', 'commands', 'settings'];



// 第三行内容同步：副标题整行显隐（REQ-20261124-001：无副标题的模块整行收起、不占高度）
function f_updatePageHead() {
  const sub = f_$('#moduleSub');
  const text = MODULE_SUB[state.view] || '';
  if (sub) sub.textContent = text;
  f_$('#pageHead')?.classList.toggle('hidden', !text);
}

/* ---------- 左下角搜索工具条（REQ-20261124-001：搜索入口从副标题行移到窗口左下角悬浮，
   默认收起只显示图标，点击图标或非输入态按「/」展开；搜索行为本身不变） ---------- */

// 展开状态为页面会话内的界面状态：刷新后由快照恢复的关键词在 f_paintView 里重新展开
let searchDockExpanded = false;

// 工具条显隐与开合同步：命令 / 设置（及隐藏的营销 / 发布模块）不显示搜索，与调整前口径一致
function f_syncSearchDock() {
  const dock = f_$('#searchDock');
  if (!dock) return;
  const searchable = state.view !== 'settings' && state.view !== 'commands';
  dock.classList.toggle('hidden', !searchable);
  dock.classList.toggle('expanded', searchDockExpanded);
  f_$('#searchToggle')?.setAttribute('aria-expanded', String(searchDockExpanded));
}

function f_setSearchDockExpanded(open) {
  searchDockExpanded = !!open;
  f_syncSearchDock();
}

function f_syncReqSortEntry() {
  const toggle = f_$('#reqSortToggle');
  if (!toggle) return;
  // BUG-20261021-001 同口径：app.js（同步脚本）先于 deferred 的 action 桥执行时 state.reqSort
  // 尚未恢复 localStorage 记忆；boot 恢复后经 renderBoard / setView 到达这里回写——
  // 刷新后图标提示与菜单选中项回显已记忆排序（REQ-20260908-002）。
  const sort = state.reqSort || 'updated-desc';
  const label = REQ_SORT_LABEL[sort];
  if (label) {
    const name = `排序：${label}`;
    const changed = toggle.getAttribute('aria-label') !== name || toggle.getAttribute('title') !== name;
    if (toggle.getAttribute('aria-label') !== name) toggle.setAttribute('aria-label', name);
    if (toggle.getAttribute('title') !== name) toggle.setAttribute('title', name);
    // 重设成中文原文后立即请翻译层就地翻译一次：等 MutationObserver 的异步重翻，英文界面会短暂
    // 读到中文提示（点选排序后当场读到）。事件同弹层打开所用，翻译层不认识排序入口
    if (changed) window.dispatchEvent?.(new CustomEvent('atb:overlay-open', { detail: toggle }));
  }
  // 只改选中项，不重建菜单——看板自动刷新期间展开的菜单与选中标记保持不变（REQ-20261124-001）
  const menu = f_$('#reqSortMenu');
  if (menu) {
    const target = menu.querySelector(`input[data-sort="${sort}"]`);
    const current = menu.querySelector('input[data-sort]:checked');
    if (target && current !== target) {
      if (current) current.checked = false;
      target.checked = true;
    }
  }
}

// 五个排序键的读屏名称文案（与菜单选项一致；「排序：」+ 选项名的动态拼接句由外置翻译层的动态词典翻译）
const REQ_SORT_LABEL = {
  'updated-desc': '最新更新',
  'updated-asc': '最早更新',
  'created-desc': '最新创建',
  'created-asc': '最早创建',
  'id-asc': '单号',
};

/* ---------- 模块搜索（REQ-20260906-015；REQ-20260907-004 移至第三行随模块解释） ---------- */


const SEARCH_PLACEHOLDER = {
  status: '搜需求 / Bug / 文档…',
  build: '搜版本 / 单号 / 分支…',
  runs: '搜任务、编号或执行器…',
};

const SEARCH_SCOPE = {
  status: '需求',
  build: '发布',
  runs: '任务',
};

function f_updateSearchPlaceholder() {
  const input = f_$('#searchInput');
  if (!input) return;
  input.placeholder = SEARCH_PLACEHOLDER[state.view] || '';
  const scope = f_$('#searchScope');
  const label = SEARCH_SCOPE[state.view] || '';
  if (scope) scope.textContent = label;
  if (label) input.setAttribute('aria-label', `在${label}中搜索`); // 范围随模块同步到输入框无障碍名称
}

function f_syncSearchClearBtn() {
  const btn = f_$('#searchClear');
  if (!btn) return;
  btn.classList.toggle('hidden', !window.ATBActions.board.normalizeSearchQuery(f_$('#searchInput')?.value));
}

function f_bindSearchOnce() {
  const input = f_$('#searchInput');
  if (!input || input.dataset.searchBound) return;
  input.dataset.searchBound = '1';
  input.addEventListener('input', () => f_applicationActions().app.scheduleSearch(input.value));
  input.addEventListener('search', () => f_applicationActions().board.clearSearch());
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      f_applicationActions().app.scheduleSearch(input.value, true);
    }
    if (e.key === 'Escape') {
      e.stopPropagation();
      if (input.value) f_applicationActions().board.clearSearch();
      else {
        f_setSearchDockExpanded(false); // REQ-20261124-001：空词 Esc 收起工具条，焦点交还图标
        f_$('#searchToggle')?.focus();
      }
    }
  });
  f_$('#searchClear')?.addEventListener('click', () => f_applicationActions().board.clearSearch());
}

// 按当前视图渲染搜索结果面板（REQ-20261207-002：命中统一呈现在右侧 #searchPanel，
// 内容区顶部的 #searchFeedback 反馈条与三模块列表的就地过滤已一并移除——面板可见 ⇔ 有关键词，
// ✕ 与输入框有词 Esc 同效：清空搜索并关闭面板；与 #globalPanel 同侧互斥）。
// 面板节点动态创建：远端搜索响应未到时不挂载（避免出现「面板在但只有加载态」的空窗——
// 读取方按面板出现即有内容消费）；加载态超过 f_SEARCH_PANEL_LOADING_DELAY 才兜底挂出，
// 覆盖响应被长时间挂起（人工闸门 / 慢网）仍能看见「正在搜索……」的场景。
const f_SEARCH_PANEL_LOADING_DELAY = 300;
let f_searchPanelTimer = null;

function f_renderSearchHits() {
  f_renderSearchPanel();
}

function f_renderSearchPanel() {
  const s = state.search, scope = SEARCH_SCOPE[state.view] || '';
  const visible = !!s.q && !!scope && !s.panelSuppressed; // 无词 / 命令与设置模块 / 被全局面板顶掉时不显示
  if (visible && state.global.open) f_closeGlobalPanel({ focus: false }); // 同侧互斥：搜索面板打开即关全局面板
  const panel = f_$('#searchPanel');
  if (!visible) {
    if (f_searchPanelTimer) { clearTimeout(f_searchPanelTimer); f_searchPanelTimer = null; }
    if (s.loadingSince && !s.loading) s.loadingSince = null;
    panel?.remove();
    return;
  }
  // 已挂载时原位重绘（改词 / 迟到响应淘汰 / 状态迁移不拆节点，保持连续可读）
  const loadingRemote = state.view !== 'build' && state.view !== 'runs' && s.loading;
  if (loadingRemote && !s.loadingSince) s.loadingSince = Date.now();
  if (!loadingRemote && s.loadingSince) s.loadingSince = null;
  const waited = s.loadingSince ? Date.now() - s.loadingSince : 0;
  if (loadingRemote && waited < f_SEARCH_PANEL_LOADING_DELAY) {
    panel?.remove(); // 新一轮远端搜索响应未到：面板先摘下（读取方按「面板出现即有内容」消费，旧词结果不滞留）
    if (!f_searchPanelTimer) { // 响应迟迟未到（人工闸门 / 慢网）：到兜底时限挂出加载态
      f_searchPanelTimer = setTimeout(() => { f_searchPanelTimer = null; f_renderSearchHits(); }, f_SEARCH_PANEL_LOADING_DELAY - waited);
    }
    return;
  }
  if (f_searchPanelTimer) { clearTimeout(f_searchPanelTimer); f_searchPanelTimer = null; }
  const body = state.view === 'build'
    ? f_searchPanelBuildHtml(s)
    : state.view === 'runs'
      ? f_searchPanelTasksHtml(s)
      : f_searchPanelRemoteHtml(s);
  if (panel) { // 已挂载：只更新头部回显与内容区
    f_$('#searchPanelScope').textContent = `「${s.q}」 · ${scope}`;
    f_$('#searchPanelBody').innerHTML = body;
    f_bindSearchPanelBody(f_$('#searchPanelBody'));
    return;
  }
  const wrap = document.createElement('aside');
  wrap.id = 'searchPanel';
  wrap.className = 'global-panel search-panel';
  wrap.setAttribute('role', 'region');
  wrap.setAttribute('aria-label', '搜索结果');
  wrap.innerHTML = `
    <header class="global-panel-head">
      <div class="global-panel-title">
        <h2>搜索结果</h2>
      </div>
      <button type="button" id="searchPanelClose" class="icon-btn" aria-label="关闭搜索结果面板" title="关闭搜索结果（清空搜索）">✕</button>
    </header>
    <div class="global-panel-tools">
      <p id="searchPanelScope" class="global-panel-scope"></p>
    </div>
    <div id="searchPanelBody" class="global-panel-body search-panel-body" aria-label="搜索命中列表"></div>`;
  document.body.appendChild(wrap);
  wrap.querySelector('#searchPanelClose').addEventListener('click', () => f_applicationActions().board.clearSearch()); // ✕ 与输入框有词 Esc / #searchClear 同效：清词关面板
  f_$('#searchPanelScope').textContent = `「${s.q}」 · ${scope}`;
  f_$('#searchPanelBody').innerHTML = body;
  f_bindSearchPanelBody(f_$('#searchPanelBody'));
}

// 私有：从搜索面板命中打开条目详情（REQ-20261207-002 SC-04）。
function f_openSearchItemDrawer(id) {
  const s = state.search;
  if (s.q && s.resQ !== s.q) s.resQ = s.q; // 跨模块切换后不重复解释当前关键词（任务 / 发布搜索本就不发请求）
  return f_applicationActions().app.openDrawer(id);
}

// 私有：绑定面板内命中行与重试按钮（每次内容重绘后调用；行元素随之重建）
function f_bindSearchPanelBody(body) {
  body.querySelector('.hits-retry')?.addEventListener('click', () => f_applicationActions().app.retrySearch());
  for (const b of body.querySelectorAll('.hit-row.item, .hit-row.task')) {
    b.addEventListener('click', () => f_openSearchItemDrawer(b.dataset.hitId)); // 条目 / 任务命中打开对应条目详情
  }
  for (const b of body.querySelectorAll('.hit-row.doc')) {
    b.addEventListener('click', () => f_applicationActions().app.openDocumentHit(b.dataset.hitId, b.dataset.hitDoc)); // 文档命中开详情并定位文档页签
  }
  for (const b of body.querySelectorAll('.hit-row.version')) {
    b.addEventListener('click', () => f_applicationActions().app.openSearchBuildHit(b.dataset.hitId)); // 版本命中切到发布模块并打开版本详情
  }
}

// 私有：命中分组头（组名 + 命中数；被截断的子组在组头追加截断提示）
function f_searchPanelGroupHtml(title, count, rows, truncated) {
  const trunc = truncated ? '<span class="hits-trunc">仅显示部分结果（每类前 50 条），请缩小关键词</span>' : '';
  return `<div class="hits-group"><span class="hits-group-title">${f_esc(title)} ${count}${trunc}</span>${rows}</div>`;
}

// 私有：需求（status）模块的远端搜索命中——条目 / 文档两个子组；文件桶维持「仅后端保留、页面不展示」
// 的既有口径（REQ-20261031-004）。加载中只显示加载态；旧词结果保留并标注为旧结果；失败显示原因与重试。
function f_searchPanelRemoteHtml(s) {
  if (s.error) {
    return `<p class="hits-state"><span class="hits-error">搜索失败：${f_esc(s.error)}</span><button type="button" class="btn small warn hits-retry">重试</button></p>
      <p class="hits-note">关键词已保留：点击「重试」用当前词重新搜索，或修改关键词后再试。</p>`;
  }
  const stale = !!s.res && s.resQ !== s.q;
  if (s.loading) return '<p class="hits-loading">正在搜索……</p>'; // 结果未到 / 加载新词：只显示加载态
  if (stale) return `<p class="hits-stale">旧结果（「${f_esc(s.resQ)}」）</p>`;
  if (!s.res) return '';
  const r = s.res, items = r.items || [], docs = r.docs || [], files = r.files || [];
  const truncList = r.truncated || [];
  // 截断提示在面板顶部总提示（任一类别超 50 条即出现——文件桶不在页面展示，SC-10 的文件截断面也由它承接）
  const truncNote = truncList.length ? '<p class="hits-trunc">仅显示部分结果（每类前 50 条），请缩小关键词</p>' : '';
  if (!items.length && !docs.length) {
    // 条目 / 文档桶无命中：文件桶仍可能有命中（仅后端保留、页面不展示，REQ-20261031-004）——
    // 如实提示文件命中数，不冒充「未找到」
    const fileNote = files.length
      ? `<p class="hits-note">另有 ${files.length} 条项目文件命中：文件桶仅后端保留，页面不展示，可缩小关键词。</p>`
      : '';
    return truncNote + (fileNote || '<p class="hits-note">未找到匹配结果：换个关键词试试，或清除搜索恢复模块内容。</p>');
  }
  const truncated = new Set(truncList);
  const itemRows = items.map((it) => `
      <button type="button" class="hit-row item" data-hit-id="${f_esc(it.id)}" title="${f_esc(it.id)} ${f_esc(it.title)}">
        <span class="hit-id">${f_esc(it.id)}</span><span class="hit-text">${f_esc(it.title)}</span>
      </button>`).join('');
  const docRows = docs.map((d) => `
      <button type="button" class="hit-row doc" data-hit-id="${f_esc(d.id)}" data-hit-doc="${f_esc(d.name)}" title="${f_esc(d.id)} / ${f_esc(d.name)}:${d.line}">
        <span class="hit-id">${f_esc(d.id)}</span><span class="hit-doc">${f_esc(d.name)}:${d.line}</span>
        <span class="hit-text">${f_esc(d.text)}</span>
      </button>`).join('');
  return `<p class="hits-total">共 ${items.length + docs.length} 条命中</p>${truncNote}`
    + (items.length ? f_searchPanelGroupHtml('条目', items.length, itemRows, truncated.has('items')) : '')
    + (docs.length ? f_searchPanelGroupHtml('文档', docs.length, docRows, truncated.has('docs')) : '');
}

// 私有：发布（build）模块的版本命中——按版本号 / 版本名 / 关联单号前端匹配，不发搜索请求。
function f_searchPanelBuildHtml(s) {
  const hits = window.pkg_ATBBuild?.searchHits?.() || [];
  if (!hits.length) {
    return '<p class="hits-note">未找到匹配结果：换个关键词试试，或清除搜索恢复模块内容。</p>';
  }
  const rows = hits.map((v) => `
      <button type="button" class="hit-row version" data-hit-id="${f_esc(v.id)}" title="${f_esc(v.id)} ${f_esc(v.name)}">
        <span class="hit-id">${f_esc(v.name)}</span><span class="hit-doc">${f_esc(v.id)}</span><span class="hit-text">${f_esc(v.statusText)}</span>
      </button>`).join('');
  return `<p class="hits-total">共 ${hits.length} 条命中</p>${f_searchPanelGroupHtml('版本', hits.length, rows, false)}`;
}

// 私有：任务（runs）模块的队列 / 记录命中——按单号 / 标题与执行编号 / 单号 / 标题 / 执行器前端匹配，
// 不发搜索请求。队列与执行记录保持全量（SC-02），命中只呈现在面板。
function f_searchPanelTasksHtml(s) {
  const { queue, records } = f_applicationActions().app.taskSearchHits();
  const ql = String(s.q || '').trim().toLowerCase();
  const mQueue = queue.filter((x) => [x.id, x.title].some((f) => String(f || '').toLowerCase().includes(ql)));
  const mRecords = records.filter((r) => [r.runId, r.itemId, r.title, r.owner].some((f) => String(f || '').toLowerCase().includes(ql)));
  if (!mQueue.length && !mRecords.length) {
    return '<p class="hits-note">未找到匹配结果：换个关键词试试，或清除搜索恢复模块内容。</p>';
  }
  // 队列行取条目 id（x.id），记录行取条目编号（x.itemId）——两类行都跳转对应条目详情
  const taskRow = (x) => `
      <button type="button" class="hit-row task" data-hit-id="${f_esc(x.itemId || x.id)}" title="${f_esc(x.itemId || x.id)} ${f_esc(x.title || '')}">
        <span class="hit-id">${f_esc(x.itemId || x.id)}</span><span class="hit-text">${f_esc(f_shortOwner(x.title || ''))}</span>
      </button>`;
  return `<p class="hits-total">共 ${mQueue.length + mRecords.length} 条命中</p>`
    + (mQueue.length ? f_searchPanelGroupHtml('队列', mQueue.length, mQueue.map(taskRow).join(''), false) : '')
    + (mRecords.length ? f_searchPanelGroupHtml('记录', mRecords.length, mRecords.map(taskRow).join(''), false) : '');
}



// 目录/文件 chip：data-path 为从项目根起的完整路径，data-kind 区分动作


// 查看器工具条：当前文件相对路径 + 复制路径（md 追加 源码/渲染 切换；源码态追加 自动换行 开关）
// wrap 仅源码视图调用点传入（boolean）：渲染态 md / 图片不传（undefined）→ 按钮不出现


// 源码视图：行号槽 + 语法高亮代码。两栏同一字体行高、代码不换行（水平滚动），
// 行号与内容恒 1:1 对齐；行号槽 sticky 跟随，横向滚动时保持可见。
// wrap=true（REQ-20260906-021）时容器挂 wrap class → CSS 软换行并隐藏行号槽

// 讨论引用格式：相对路径:行号（如 scripts/web/app.js:123）

// 通用剪贴板复制：经 ATBActions 剪贴板域（REQ-20261208-005 起页面生产代码统一经
// lite-browser 剪贴板门面写入）；门面写入失败时 execCommand 降级等完整逻辑见 actions/clipboard.mjs
async function f_copyPlain(text) {
  return window.ATBActions.clipboard.copyText(text);
}


// 幂等：首次进入加载根层，并逐层展开默认路径（与旧目录树行为一致）；
// 默认路径任一层缺失（如未初始化看板的项目）时静默停在已展开层

function f_renderFilterBar() {
  // REQ-20261124-001：六档 chips 收进 #filterChips 内层容器重写——排序图标与浮层菜单不随刷新重建
  const chips = f_$('#filterChips');
  if (!chips) return;
  const items = state.board?.items || [];
  // chips 数据由 action 提供（key/label/count/active）
  const laneChips = window.ATBActions.board.laneCounts({ state }, items);
  chips.innerHTML = laneChips.map(({ key, label, count }) =>
    `<button type="button" class="filter-chip${state.reqFilter === key ? ' active' : ''}" data-filter="${key}">${label} <span class="filter-count">${count}</span></button>`).join('');
}


function f_refineBadgeHtml(it, { clickable = true } = {}) {
  const m = window.ATBActions.items.refineBadgeInfo(it);
  if (!m) return '';
  return `<button type="button" class="refine-badge ${m.cls}" ${clickable ? 'data-goto-refine' : 'disabled'} title="${f_esc(m.hint)}">${m.label}</button>`;
}

// 私有：基本信息「AI 开发前的用例执行情况」取值文案（REQ-20261124-007）。只读展示最近一次
// 成功分析上报的核验结果：执行计数带完成时间；声明无红灯带原始声明原因；无记录显示灰字空态。
// 查看本身不触发测试，也不改写上报账本。
function f_analysisTestResultHtml(result) {
  if (!result) return '暂无分析用例执行记录';
  if (result.kind === 'declared') {
    return `未执行 · 已声明无红灯用例${result.reason ? `<div class="analysis-test-extra">${f_esc(result.reason)}</div>` : ''}`;
  }
  return `已执行 ${result.executed} 条 · 预期红灯 ${result.expectedRed} 条${result.at ? `<time class="analysis-test-extra">${f_esc(f_fmtTime(result.at))}</time>` : ''}`;
}

// REQ-20261125-005 卡片工作区标注（SPEC-10）：在途「独立工作区」（信息蓝）、停放「已停放」+ 原因
//（开发中橙）、合回失败「合回失败」+ 原因（警示红）。原因过长截断，悬停 title 带完整原因与
// 工作区路径；点击打开详情并直接切到工作区视图（SC-37）。没有工作区的条目不渲染（无占位）。
function f_wtFlagHtml(it) {
  const w = it.worktree;
  if (!w) return '';
  const idAttr = f_esc(it.id);
  const hoverPath = `工作区路径：${String(w.path || '')}`;
  if (w.state === 'parked') {
    const reason = String(w.reason || '');
    // BUG-20261212-001：交回分析后条目重新进过计划（服务端按状态历史算好的 returnReplanned）
    // 时，这次交回已被重新分析处理过，标注只显示「已停放」、不再带「交回分析：<原因>」——
    // 之后被移出计划也保持；刚交回、受阻、失败等其余停放照旧带原因。完整原因仍在悬停提示
    // 与详情抽屉的停放提示条里，工作区记录本身不改写。
    const replanned = w.returnReplanned === true;
    // 原因全文进入 DOM 文本：视觉截断交给 .wt-flag 的 CSS 收缩省略（BUG-20261126-008），
    // 完整原因与工作区路径仍在悬停提示里。此前 JS 侧再截 17 字会把「清理记录已解除：<原因>」
    // 截到看不到解除原因（BUG-20261204-004 第二轮，SC-27）。
    return `<span class="flag hold-flag wt-flag" data-wt-flag="${idAttr}" title="${f_esc(`已停放：${reason || '（无原因）'}；${hoverPath}`)}" data-wt-open="${idAttr}">已停放${reason && !replanned ? ` · ${f_esc(reason)}` : ''}</span>`;
  }
  if (w.state === 'cleanup-pending') {
    return `<span class="flag confirm-flag wt-flag" data-wt-flag="${idAttr}" title="${f_esc(w.reason || '')}">已合回，清理待处理</span>`;
  }
  if (w.state === 'merge-failed') {
    const reason = String(w.reason || '');
    return `<span class="flag confirm-flag wt-flag" data-wt-flag="${idAttr}" title="${f_esc(`合回失败：${reason || '（无原因）'}；${hoverPath}`)}" data-wt-open="${idAttr}">合回失败${reason ? ` · ${f_esc(f_shortOwner(reason))}` : ''}</span>`;
  }
  return `<span class="flag info-flag wt-flag" data-wt-flag="${idAttr}" title="${f_esc(`独立工作区；${hoverPath}`)}" data-wt-open="${idAttr}">独立工作区</span>`;
}

function f_reqRowEl(it) {
  const im = f_applicationActions().app.itemPresentation(it);
  const i_el = document.createElement('article');
  const lane = window.ATBActions.board.laneOf(it);
  const picked = state.drawer.id === it.id;
  i_el.className = `req-row s-${it.status}${picked ? ' picked' : ''}`;
  i_el.dataset.id = it.id;
  const laneHint = window.ATBActions.board.LANE_HINT[lane] || '';
  i_el.title = picked ? `${laneHint ? `${laneHint}；` : ''}详情打开中（右侧抽屉正展示此条目）` : laneHint;
  i_el.innerHTML = `
    <div class="card-top">
      ${im.submitted ? `<input type="checkbox" class="accept-check" data-select-id="${f_esc(it.id)}" aria-label="选择 ${f_esc(it.id)}">` : ''}
      ${im.accepted ? `<input type="checkbox" class="accept-check" data-plan-id="${f_esc(it.id)}" aria-label="选择 ${f_esc(it.id)}">` : ''}
      ${im.planned ? `<input type="checkbox" class="accept-check" data-impl-id="${f_esc(it.id)}" aria-label="选择 ${f_esc(it.id)}">` : ''}
      ${f_itemIdHtml(it.id, { copy: false })} <!-- REQ-20260910-006：单号归信息区；BUG-20260910-007：操作图标化并与单号同排 -->
      ${f_refineBadgeHtml(it)}
      ${f_commitBadgeHtml(it)} <!-- BUG-20260912-003 → BUG-20261129-010：卡片只留「未提交」标记与重试按钮，不再直显短提交号 -->
      ${it.hold ? `<span class="flag hold-flag" title="待人工决策：${it.hold.unanswered} 项未答；到列表下方「待人工确认」区补决策并复工">⚠ 等人工决策</span>` : ''}
      ${it.status === 'merged' && state.board?.fulltestRunning ? '<span class="flag info-flag" data-fulltest-flag title="合回后的全量测试正在运行：结果留痕后本标注消失">全量测试中</span>' : ''} <!-- REQ-20261220-001：合回后全量测试运行中的临时标注（纯展示，结果留痕后消失） -->
      ${f_wtFlagHtml(it)} <!-- REQ-20261125-005：工作区状态标注（独立工作区 / 已停放 / 合回失败） -->
      ${im.confirmWaiting ? `<span class="flag confirm-flag${im.confirmProtected ? ' confirm-protected-flag' : ''}" title="${im.confirmProtected ? '本次改动触及受保护路径，须人工确认差异后才能合回：' : im.confirmDevelop ? '自动提交不完整，队列已挂起' : '分析问题待人工确认，队列已挂起'}${it.confirm.reason || ''}；到任务页「待人工确认」完成确认">⚠ ${im.confirmProtected ? '等待确认受保护改动' : im.confirmDevelop ? '待确认提交' : '待确认分析'}</span>` : ''}
      ${state.codexPending.byItem.has(it.id) ? '<span class="flag warn" title="模型配置待处理：点击行查看，或到设置模块的「模型与推理强度」处理">模型配置待处理</span>' : ''}
      ${im.submitted && window.ATBActions.items.deleteBusyOf(it.id) ? `<span class="flag info-flag" data-delete-busy="${f_esc(it.id)}" title="删除请求进行中">删除中</span>` : ''}
      <!-- BUG-20260910-007：四操作仅图标（⧉/✓/✎/🗑），动作与单号由 aria-label/title 提示，顺序与显隐规则不变 -->
      <span class="row-acts">
        ${f_copyIdBtnHtml(it.id, { icon: true })}
        ${im.submitted ? `<button type="button" class="btn small card-accept-btn icon-act" data-accept-id="${f_esc(it.id)}" aria-label="接受 ${f_esc(it.id)}" title="接受（仅待接受）">✓</button>` : ''}
        ${im.submitted ? `<button type="button" class="btn small card-rename-btn icon-act" data-rename-id="${f_esc(it.id)}" aria-label="编辑 ${f_esc(it.id)} 标题与描述" title="编辑标题与描述（仅待接受）">✎</button>` : ''}
        ${im.submitted ? `<button type="button" class="btn small card-del-btn icon-act" data-delete-id="${f_esc(it.id)}" aria-label="删除 ${f_esc(it.id)}" title="删除（仅待接受，移除整个条目目录且不可恢复）"${window.ATBActions.items.deleteBusyOf(it.id) ? ' disabled' : ''}>🗑</button>` : ''}
      </span>
    </div>
    <div class="card-title">${f_esc(it.title)}</div>
    <div class="card-meta">
      ${im.isRequirement && it.bugCount
        ? `<span title="下属 Bug">🛠 ${it.bugCount}${it.openBugCount ? ` 未完成 ${it.openBugCount}` : ''}</span>` : ''}
      ${it.owner ? `<span title="认领者">👤 ${f_esc(f_shortOwner(it.owner))}</span>` : ''}
      <span class="m-time">${f_fmtTime(it.updatedAt)}</span>
    </div>`;
  const cid = i_el.querySelector('.cid');
  if (cid) cid.title = it.id;
  if (im.submitted) {
    const check = i_el.querySelector('[data-select-id]');
    check.checked = state.acceptance.selected.has(it.id);
    check.disabled = state.acceptance.pending;
    check.addEventListener('click', (e) => e.stopPropagation());
    check.addEventListener('change', () => {
      f_applicationActions().app.setSelection('acceptance', it.id, check.checked);
      f_syncAcceptance();
    });
    const accept = i_el.querySelector('[data-accept-id]');
    accept.disabled = state.acceptance.pending;
    accept.addEventListener('click', (e) => {
      e.stopPropagation();
      return f_applicationActions().acceptItems([it.id], { single: true }); // REQ-20260910-011：免确认，成功 toast 附撤销
    });
    f_bindRenameButtons(i_el); // REQ-20260908-011：待接受卡片编辑标题/描述（点击不冒泡打开详情）
    f_bindDeleteButtons(i_el); // REQ-20260908-003：待接受卡片删除（点击不冒泡打开详情）
  }
  if (im.accepted) {
    const check = i_el.querySelector('[data-plan-id]');
    check.checked = state.plan.selected.has(it.id);
    check.disabled = state.plan.pending;
    check.addEventListener('click', (e) => e.stopPropagation());
    check.addEventListener('change', () => {
      f_applicationActions().app.setSelection('plan', it.id, check.checked);
      f_syncPlan(false);
    });
    // REQ-20260908-020：完善徽标点击跳任务模块「批量完善」面板（不冒泡打开详情）
    const badge = i_el.querySelector('[data-goto-refine]');
    if (badge) badge.addEventListener('click', (e) => {
      e.stopPropagation();
      f_applicationActions().app.gotoRuns('refine');
    });
  }
  if (im.planned) {
    const check = i_el.querySelector('[data-impl-id]');
    check.checked = state.impl.selected.has(it.id);
    check.addEventListener('click', (e) => e.stopPropagation());
    check.addEventListener('change', () => {
      f_applicationActions().app.setSelection('impl', it.id, check.checked);
      f_syncImpl(false);
    });
  }
  f_bindCopyIdButtons(i_el);
  f_bindCommitWidgets(i_el); // BUG-20260910-014：提交号复制 / 徽标重试不冒泡打开详情
  i_el.addEventListener('click', () => f_applicationActions().app.openDrawer(it.id));
  // REQ-20261125-005：点击工作区标注打开详情并直接切到工作区视图（SC-37）；不冒泡触发卡片默认打开
  i_el.querySelector('[data-wt-open]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    f_wtDrawerState.id = it.id;
    f_wtDrawerState.source = 'worktree';
    f_wtDrawerState.notice = 'active';
    f_applicationActions().app.openDrawer(it.id);
  });
  return i_el;
}

// BUG-20261211-003：已移出项目提示卡的动态挂载/移除与按钮接线——恢复（重新导入 / 刷新重试
// 成功）后元素从 DOM 退场（不只是隐藏），文案随挂载经运行时翻译层观察器即时翻译
function f_bindProjectRemovedCard() {
  // 入口按钮：打开管理项目面板并进入导入模式、预填当前深链项目
  f_$('#btnProjReimport')?.addEventListener('click', () => {
    f_$('#projMode').value = 'import';
    f_$('#projPath').value = state.project || '';
    f_applicationActions().app.projectPreviewInput(f_$('#projMode').value);
    f_openProjPanel();
  });
  // 刷新重试：重新拉取当前项目数据（另一窗口重新导入后不刷新页面即可就近恢复）
  f_$('#btnProjRetry')?.addEventListener('click', () => f_applicationActions().app.refreshAfterTransition());
}

function f_syncEmptyCards() {
  const noProject = !!state.board?.noProject;
  const removed = !!state.projectRemoved; // BUG-20261211-003：已移出项目提示卡与空态双卡互斥（同容器三选一）
  f_$('#initCard')?.classList.toggle('hidden', noProject || removed);
  f_$('#noProjectCard')?.classList.toggle('hidden', !noProject || removed);
  const container = f_$('#emptyState');
  if (!container) return;
  const existing = container.querySelector('#projectRemovedCard');
  if (removed && !existing) {
    container.insertAdjacentHTML('beforeend', `
      <div class="empty-card" id="projectRemovedCard">
        <h2>该项目已被移出项目列表</h2>
        <p>当前链接指向的项目已被移出项目列表，条目数据仍保留在磁盘；到「管理项目」重新导入即可恢复，条目与状态和移出前一致。</p>
        <button id="btnProjReimport" class="btn primary" type="button">管理项目</button>
        <button id="btnProjRetry" class="btn" type="button">刷新重试</button>
      </div>`);
    f_bindProjectRemovedCard();
  } else if (!removed && existing) {
    existing.remove();
  }
}

function f_renderBoard() {
  const b = state.board;
  // BUG-20261211-003：当前深链项目已被移出——空态容器显示提示卡，列表区不渲染条目（半可用收敛）；
  // 移出态下看板载荷不可得（数据接口统一拒绝），按「未初始化」同口径收敛空态显示。
  const removed = !!state.projectRemoved;
  const initialized = !removed && !!b && !!b.initialized;
  f_$('#dataDir').textContent = b?.noProject ? '暂无项目：打开「管理项目」初始化或导入' : '';
  const showStatus = state.view === 'status';
  f_$('#board').classList.toggle('hidden', !showStatus || !initialized);
  f_$('#emptyState').classList.toggle('hidden', !showStatus || initialized);
  f_syncEmptyCards(); // 未初始化 / 无项目 / 已移出共用空态容器，按状态切换卡片
  f_$('#filterBar')?.classList.toggle('hidden', !showStatus || !initialized); // BUG-20260907-016 恢复第四行筛选条
  f_syncReqSortEntry(); // REQ-20261124-001：排序图标提示与菜单选中项随看板数据同步（入口显隐随整栏）
  f_renderHolds(); // REQ-20260911-007：待人工确认聚合区随看板渲染（未初始化 / 非需求模块隐藏）
  if (!initialized) return;

  f_renderFilterBar(); // BUG-20260907-016：五档 chips 带计数，随轮询刷新
  const items = f_applicationActions().app.visibleItems();
  const countHint = f_$('#reqCount');
  if (countHint) {
    const hintText = f_applicationActions().app.boardCountHint(items);
    if (countHint.textContent !== hintText) countHint.textContent = hintText;
    countHint.classList.toggle('hidden', !hintText);
  }
  const sig = f_applicationActions().app.boardRenderSignature(items);
  if (sig !== state.listSig) {
    f_applicationActions().app.rememberBoardSignature(sig);
    const list = f_$('#reqList');
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'notice req-empty';
      empty.textContent = (b.items || []).length ? '当前筛选与搜索下没有条目。' : '暂无需求或 Bug：点击右上「＋ 新建」创建第一条。';
      list.replaceChildren(empty);
    } else {
      list.replaceChildren(...items.map(f_reqRowEl));
    }
  }
  f_syncAcceptance();
  f_syncImpl();
  f_syncPlan(); // REQ-20260908-018：已接受勾选随轮询剪枝（对齐 impl 的 notify 语义）
}

/* ---------- 单号显式复制按钮（REQ-20260906-006） ---------- */

function f_copyIdBtnHtml(id, { icon = false } = {}) {
  return icon
    ? `<button type="button" class="btn copy-id-btn icon-act" data-copy-id="${f_esc(id)}" aria-label="复制单号 ${f_esc(id)}" title="复制单号 ${f_esc(id)}" aria-live="polite">⧉</button>`
    : `<button type="button" class="btn copy-id-btn" data-copy-id="${f_esc(id)}" aria-label="复制单号 ${f_esc(id)}" aria-live="polite">复制</button>`;
}

// REQ-20261124-003：icon 透传给复制按钮——详情抽屉头部与需求列表同款 ⧉ 图标，其余入口保持文字
function f_itemIdHtml(id, { copy = true, icon = false } = {}) {
  return `<span class="item-id"><span class="cid">${f_esc(id)}</span>${copy ? f_copyIdBtnHtml(id, { icon }) : ''}</span>`;
}

function f_bindCopyIdButtons(root) {
  for (const button of root.querySelectorAll('[data-copy-id]')) {
    button.addEventListener('click', (e) => {
      e.stopPropagation();
      return f_copyId(button.dataset.copyId, button);
    });
  }
}

async function f_copyId(id, i_el) {
  if (!i_el || i_el.disabled || i_el.dataset.copied) return;
  i_el.disabled = true; // 异步复制和反馈期间防止重复提交
  // 经 ATBActions 剪贴板域复制（REQ-20261208-005）：门面写入失败时 execCommand 降级，返回布尔
  const ok = await window.ATBActions.clipboard.copyText(id);
  if (ok) {
    i_el.dataset.copied = '1';
    const original = i_el.textContent;
    const originalTitle = i_el.title || '';
    if (i_el.classList.contains('icon-act')) {
      i_el.textContent = '✓';
      i_el.title = `已复制 ${id}`;
    } else {
      i_el.textContent = '已复制 ✓';
    }
    i_el.classList.add('copied');
    setTimeout(() => {
      i_el.textContent = original;
      i_el.title = originalTitle;
      i_el.classList.remove('copied');
      delete i_el.dataset.copied;
      i_el.disabled = false;
    }, 1200);
  } else {
    i_el.disabled = false;
    f_toast('复制失败，请手动框选单号', true);
  }
}

function f_navDrawer(dir) {
  const n = f_applicationActions().drawerNeighbors();
  const target = dir === 'prev' ? n.prev : n.next;
  if (target) f_applicationActions().app.openDrawer(target.id, true); // 沿用冻结范围，不按目标条目实时状态重算
}

function f_drawerNavBtn(dir, target) {
  const isPrev = dir === 'prev';
  const label = isPrev ? '← 上一条' : '下一条 →';
  const disabled = target ? '' : ' aria-disabled="true" data-disabled="1"';
  // REQ-20260910-007：标注键盘可达的方向键（快捷键说明 + aria-keyshortcuts；边界提示不循环）
  const keyHint = isPrev ? '快捷键 ←' : '快捷键 →';
  const title = target
    ? `${target.id} ${target.title}（${keyHint}）`
    : `${isPrev ? '已是第一条' : '已是最后一条'}（${keyHint}）`;
  return `<button type="button" class="btn drawer-nav-btn" data-nav="${dir}"${disabled} title="${f_esc(title)}" aria-keyshortcuts="${isPrev ? 'ArrowLeft' : 'ArrowRight'}">${label}</button>`;
}

/* ---------- 快捷键（REQ-20260910-007：/ 聚焦搜索、? 帮助面板、方向键与 Esc 收敛守卫） ---------- */

// 输入态判定：焦点在可编辑控件（含 contenteditable）时不响应单键快捷键，
// 也不 preventDefault——输入的 / ? 等字符照常上屏（不吞字符）
function f_isEditableTarget(i_t) {
  if (!i_t) return false;
  if (i_t.isContentEditable) return true;
  const tag = i_t.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

  // 任一弹窗 / 面板开启（统一新建 / 项目管理 / 待接受编辑侧拉面板 / 页内确认弹层）→ 单键快捷键让位，
  // Escape 沿用下方既有关闭优先级链
  function f_anyModalOpen() {
    if (!f_$('#modalWrap').classList.contains('hidden')) return true;
    if (!f_$('#projModalWrap').classList.contains('hidden')) return true;
    if (!f_$('#editModalWrap').classList.contains('hidden')) return true; // REQ-20260911-001 编辑侧拉面板
    if (!f_$('#holdPanel').classList.contains('hidden')) return true; // REQ-20260911-007 人工决策侧拉面板
    if (!f_$('#confirmPanel').classList.contains('hidden')) return true; // REQ-20260914-001 挂起确认侧拉面板
    return !!document.querySelector('.confirm-wrap'); // uiConfirm 动态弹层
  }

// 当前模块搜索入口可用（REQ-20261124-001：命令 / 设置模块左下角工具条隐藏时不响应 /）
function f_searchEntryAvailable() {
  const dock = f_$('#searchDock');
  return !!dock && !dock.classList.contains('hidden');
}

// 快捷键帮助面板：节点常驻 index.html；打开记录入口焦点，关闭恢复；重复打开直接返回（不叠加面板）
const shortcutHelp = { opener: null };

function f_shortcutHelpOpen() {
  const wrap = f_$('#shortcutHelpWrap');
  return !!wrap && !wrap.classList.contains('hidden');
}

function f_openShortcutHelp() {
  if (f_shortcutHelpOpen()) return; // 重复按 ? / 重复点击按钮不叠加面板
  shortcutHelp.opener = document.activeElement;
  f_$('#shortcutHelpWrap').classList.remove('hidden');
  f_$('#shortcutHelpClose').focus(); // 焦点进入帮助（关闭按钮即首个可达控件）
}

function f_closeShortcutHelp() {
  if (!f_shortcutHelpOpen()) return;
  f_$('#shortcutHelpWrap').classList.add('hidden');
  const opener = shortcutHelp.opener;
  shortcutHelp.opener = null;
  if (opener && opener.isConnected) opener.focus(); // 关闭恢复至打开入口
  else f_$('#btnShortcuts')?.focus(); // 入口已从 DOM 移除：回落始终可见的帮助按钮
}

// 帮助模态开启期间 Tab / Shift+Tab 圈定在面板内（首末回绕，Shift 反向）
function f_trapShortcutHelpFocus(e) {
  if (e.key !== 'Tab') return;
  const panel = f_$('#shortcutHelpWrap');
  const focusables = [...panel.querySelectorAll('button, [href], input, select, textarea')]
    .filter((i_el) => !i_el.disabled && !i_el.closest('.hidden'));
  if (!focusables.length) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;
  const inPanel = focusables.includes(active);
  if (e.shiftKey) {
    if (!inPanel || active === first) { e.preventDefault(); last.focus(); }
  } else if (!inPanel || active === last) {
    e.preventDefault();
    first.focus();
  }
}

// 全局单键快捷键处理器（REQ-20260910-007 收敛既有匿名处理器；document 冒泡阶段全页唯一注册点，
// 单次按键只触发一次）。只触发现有界面入口对应行为（聚焦搜索 / 打开帮助 / 抽屉导航 / 关闭最上层
// 面板），不发业务请求，不直接接受、计划、删除条目或启动批次。
function f_onGlobalKeydown(e) {
  // 带 Ctrl / ⌘ / Alt 的组合键保留浏览器默认行为
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  // 帮助模态处于最上层：Tab 焦点圈定、Esc 只关帮助（一次只关一层），其余单键不响应
  if (f_shortcutHelpOpen()) {
    if (e.key === 'Tab') { f_trapShortcutHelpFocus(e); return; }
    if (e.key === 'Escape') { e.preventDefault(); f_closeShortcutHelp(); return; }
    return;
  }
  // 按住不放产生的重复事件与中文输入法组合输入不触发（长按不连发）
  if (e.repeat || e.isComposing) return;
  const typing = f_isEditableTarget(e.target);
  const modalOpen = f_anyModalOpen();
  if (e.key === '/' && !typing && !modalOpen) {
    if (state.view === 'commands') {
      e.preventDefault();
      window.pkg_ATBCommands?.focusSearch();
      return;
    }
    if (f_searchEntryAvailable()) {
      e.preventDefault(); // 阻止 / 落入页面；展开工具条并聚焦后输入不受影响
      f_setSearchDockExpanded(true); // REQ-20261124-001：先展开左下角工具条再聚焦输入框
      f_$('#searchInput')?.focus();
      return;
    }
  }
  // `?` 打开快捷键帮助：非输入态且无其他弹窗
  if (e.key === '?' && !typing && !modalOpen) {
    e.preventDefault();
    f_openShortcutHelp();
    return;
  }
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && state.drawer.id && !typing && !modalOpen) {
    e.preventDefault();
    f_navDrawer(e.key === 'ArrowLeft' ? 'prev' : 'next');
    return;
  }
  // Escape 关闭最上层可关闭面板（一次只关一层）：
  // REQ-20260911-001：待接受编辑面板位于详情抽屉之上（卡片 / 详情入口均可打开），先于抽屉关闭；
  // 保存中（editSide.busy）暂不可关闭——忽略本次 Esc，也不关其他层。
  // REQ-20260910-005：项目管理面板处于最上层优先关（内嵌移出确认随面板一起取消），
  // 关闭后才走既有链（新建面板 → 全局面板 → 详情抽屉）。
  // BUG-20260910-004：全局任务面板覆盖主工作区（含需求抽屉），优先于抽屉关闭；
  // REQ-20260910-014：新建 / 项目管理已迁侧拉面板，链序不变
  if (e.key === 'Escape') {
    // REQ-20261124-001：排序菜单开启时 Esc 只收起菜单（焦点回图标），不关抽屉 / 面板；
    // 焦点在菜单内时由菜单自身 keydown 先行拦截，此处为焦点落在图标等位置的兜底
    if (f_reqSortMenuOpen()) {
      f_closeReqSortMenu(true);
      return;
    }
    // BUG-20261206-001：批量操作菜单与排序菜单同一 Esc 口径——只收起菜单（焦点回触发按钮），
    // 不关抽屉 / 面板；菜单内按键由菜单自身 keydown 先行拦截，此处为焦点在触发按钮等位置的兜底
    if (f_batchMenuOpen()) {
      f_closeBatchMenu(true);
      return;
    }
    // REQ-20260910-017：截图预览处于最上层（覆盖新建面板）→ 只关预览一次只关一层；
    // 正常路径由 onShotPreviewKey 窗口捕获先拦截，此处为同一语义的链上兜底
    if (f_shotPreviewOpen()) {
      f_shotPreviewClose();
      return;
    }
    if (f_editPanelOpen()) { // REQ-20260911-001：编辑面板层，详情保留
      f_applicationActions().app.requestClosePanel('edit');
      return;
    }
    if (f_holdPanelOpen()) { // REQ-20260911-007：人工决策面板层（保存中暂不可关闭）
      f_applicationActions().app.requestClosePanel('hold');
      return;
    }
    if (f_confirmPanelOpen()) { // BUG-20260923-001：挂起确认面板层随时可关——服务端确认/核验任务照常执行，进度与结论由任务页卡片轮询回填
      f_applicationActions().app.closeConfirmPanel();
      return;
    }
    if (!f_$('#projModalWrap').classList.contains('hidden')) {
      f_applicationActions().app.closeProjectPanel();
      return;
    }
    if (!f_$('#feedbackPanelWrap').classList.contains('hidden')) { // REQ-20261126-002：反馈面板层，Esc 与「＋ 新建」面板同效
      f_closeFeedbackPanel();
      return;
    }
    if (!f_$('#modalWrap').classList.contains('hidden')) {
      f_closeModal();
      return;
    }
    if (state.global.open) {
      f_closeGlobalPanel();
      return;
    }
    f_applicationActions().app.closeDrawer();
  }
}

/* ---------- 剪贴板（REQ-20260907-007 起详情页一键派单已删除，现役调用方为批量开发提示词复制） ---------- */

// 复制成功与否都返回布尔，失败给 toast（写剪贴板经 ATBActions 剪贴板域，REQ-20261208-005；
// 此入口无 execCommand 降级，失败语义与迁移前直写 navigator.clipboard 一致）
function f_copyDispatchText(text) {
  return window.ATBActions.clipboard.writeText(text)
    .then(() => true)
    .catch(() => { f_toast('复制失败，请手动复制提示词', true); return false; });
}

// BUG-20261209-004：AI 快捷入口三档图标（16×16 视框内的图形内容，视框 / 描边 / 线框规格由
// 按钮内既有 <svg> 属性承载，与排序等既有线框图标同规格）：已接受档（AI 分析）「文档 + 笔」、
// 已计划档（AI 开发）「尖括号 + 斜杆 </>」。待测试档的「清单 + 勾」随 AI 测试功能下线一并退场
//（REQ-20261210-011：该档不再渲染快捷入口）。
// 旧「圆圈 + 实心播放三角」写死图标退场。按钮内任一时刻恰一棵内联 SVG（BUG-20261206-001
// 确认用例口径），因此按档整棵替换 SVG 子节点，不做多棵并存 hidden 切换。
const LANE_QUICK_ICON_MARKUP = {
  accepted: '<path d="M8.3 1.5H4.5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/><path d="M8.3 1.5v1.9a1.6 1.6 0 0 0 1.6 1.6h1.9"/><path d="M12.8 8.2 9.2 11.8l-.6 2 2-.6 3.6-3.6a1.13 1.13 0 0 0-1.4-1.4z"/>',
  planned: '<polyline points="5.4 5.2 2.9 8 5.4 10.8"/><polyline points="10.6 5.2 13.1 8 10.6 10.8"/><path d="M9.3 3.5 6.7 12.5"/>',
};

// 只更新控件，不重建列表行，避免轮询打断焦点；新到条目不会继承全选。
function f_syncAcceptance() {
  const { a, lane, plan, cur, curCount, busy } = f_applicationActions().app.selectionModel();
  const controls = f_applicationActions().app.selectionControls();
  // BUG-20261206-001：批量操作入口从平铺按钮组（#selGroup，已退场）收敛为「批量操作」触发按钮 +
  // 浮层二级菜单 #batchMenu——菜单项保留原按钮 id，显隐 / 启停 / 忙碌文案逻辑不变，只换容器；
  // 与旧 #selGroup「零选择整组隐藏」不同，菜单项恒在场（无勾选时流转项禁用），触发按钮随
  // 「当前档可勾选」显隐，勾选数由菜单状态行与触发按钮角标表达。
  const menu = f_$('#batchMenu');
  if (menu) {
    const count = f_$('#batchSelCount');
    if (count) count.textContent = `已选 ${curCount} 项`;
    const laneOfBtn = { '#acceptSelected': 'submitted', '#planAdd': 'accepted', '#planReject': 'accepted', '#planRemove': 'planned' };
    for (const [sel, laneKey] of Object.entries(laneOfBtn)) {
      f_$(sel)?.classList.toggle('hidden', lane !== laneKey);
    }
    const submit = f_$('#acceptSelected');
    if (submit) {
      submit.disabled = controls.acceptDisabled;
      submit.textContent = a.pending ? '接受中…' : '接受所选';
    }
    const planAdd = f_$('#planAdd');
    if (planAdd) {
      planAdd.disabled = controls.planDisabled;
      planAdd.textContent = plan.pending ? '移入中…' : '移入计划';
    }
    const planReject = f_$('#planReject');
    if (planReject) {
      planReject.disabled = controls.rejectDisabled;
      planReject.textContent = state.reject.pending ? '驳回中…' : '驳回待接受';
    }
    const planRemove = f_$('#planRemove');
    if (planRemove) {
      planRemove.disabled = controls.removeDisabled;
      planRemove.textContent = state.impl.pending ? '移出中…' : '移出计划';
    }
  }
  const toggle = f_$('#batchMenuToggle');
  if (toggle) {
    toggle.classList.toggle('hidden', !controls.selectable);
    // 非可勾选档触发按钮整组退场，展开中的菜单一并收起（与隐藏同源，不留悬空浮层）
    if (!controls.selectable) f_closeBatchMenu(false);
    const badge = f_$('#batchCountBadge');
    if (badge) {
      badge.textContent = String(curCount);
      badge.classList.toggle('hidden', curCount === 0);
    }
  }
  // 结果区按档呈现：只显示当前档对应模块的批量反馈（切档不打扰，切回仍可见）；
  // 入口改菜单后反馈区不再依赖旧 #selGroup 容器，独立照常更新（BUG-20261206-001）
  const resultMods = controls.resultMods;
  const result = f_$('#acceptResult');
  const html = resultMods.map((m) => `${f_esc(m.message)}${m.failures.length ? `<ul>${m.failures.map((f) => `<li>${f_esc(f.id)}：${f_esc(f.error)}</li>`).join('')}</ul>` : ''}`).join('');
  if (result.innerHTML !== html) result.innerHTML = html;
  const feedback = f_applicationActions().app.batchResultPresentation(resultMods);
  result.classList.toggle('hidden', feedback.hidden);
  result.classList.toggle('err', feedback.error);
  const quick = f_$('#laneQuickEntry');
  if (quick) {
    const conf = f_applicationActions().app.laneQuickModel(lane);
    quick.classList.toggle('hidden', !conf);
    if (conf) {
      // BUG-20261206-001：入口改图标按钮，label 只作为读屏名称（aria-label）同步，
      // 不再写入按钮内容（可见内容由内联 SVG 承载）
      if (quick.getAttribute('aria-label') !== conf.label) quick.setAttribute('aria-label', conf.label);
      if (quick.title !== conf.title) quick.title = conf.title;
      // BUG-20261209-004：图标随档位切换——按档整棵替换 SVG 内图形（按钮内恒一棵 SVG），
      // 仅档位变化时写入：f_syncAcceptance 随轮询高频执行，档位未变不重写 DOM
      const svg = quick.querySelector('svg');
      if (svg && quick.dataset.laneIcon !== lane) {
        svg.innerHTML = LANE_QUICK_ICON_MARKUP[lane] || '';
        quick.dataset.laneIcon = lane;
      }
      quick.disabled = state.laneQuick.pending || !conf.ok;
    }
  }
  const laneSelectable = controls.selectable;
  const selectBtn = f_$('#selectOperable');
  if (selectBtn) {
    selectBtn.classList.toggle('hidden', !laneSelectable);
    selectBtn.disabled = controls.selectDisabled;
  }
  const selectNoneBtn = f_$('#selectNone');
  if (selectNoneBtn) {
    selectNoneBtn.classList.toggle('hidden', !laneSelectable);
    selectNoneBtn.disabled = controls.deselectDisabled;
  }
  for (const check of document.querySelectorAll('[data-select-id]')) {
    check.checked = a.selected.has(check.dataset.selectId);
    check.disabled = busy;
  }
  // REQ-20261204-005：详情抽屉「退回已接受（交回分析）」按钮同属 [data-act="accepted"]，
  // 但它的禁用还受待人工决策约束（渲染时按 holding 写入 disabled 与 tooltip）——同步改为
  // 「批量 pending ∨ 决策禁用」，不让批量接受 pending 覆写决策禁用态。
  const drawerIt = state.drawer.item;
  const returnAcceptedHoldDisabled = !!(drawerIt && drawerIt.hold && drawerIt.hold.state === 'holding');
  for (const button of document.querySelectorAll('[data-accept-id], [data-act="accepted"]')) {
    button.disabled = a.pending || (button.dataset.returnAccepted != null && returnAcceptedHoldDisabled);
  }
}

const editSide = {};

function f_editPanelOpen() {
  return !f_$('#editModalWrap').classList.contains('hidden');
}

// 内容区三态切换：loading（读取中）/ error（读取失败或缺节）/ form（可编辑表单）
function f_setEditView(mode) {
  f_$('#editLoading').classList.toggle('hidden', mode !== 'loading');
  f_$('#editError').classList.toggle('hidden', mode !== 'error');
  f_$('#editForm').classList.toggle('hidden', mode !== 'form');
}

// 面板反馈消息（校验 / 保存结果）：可被辅助技术读取（role=status aria-live=polite）
function f_editMsg(text, isErr = false) {
  const i_el = f_$('#editMsg');
  i_el.textContent = text;
  i_el.classList.toggle('err', isErr);
}

// 保存中锁定：禁用字段与全部关闭入口（✕ / 取消 / Esc），防未完成请求被误认为取消；
// 读取中的禁用由 setEditView 隐藏表单 + disabled 兜底（保留关闭入口）。
function f_setEditBusy(on) {
  f_$('#eTitle').disabled = on;
  f_$('#eDesc').disabled = on;
  f_$('#editSave').disabled = on;
  f_$('#editCancel').disabled = on;
  f_$('#editClose').disabled = on;
  f_$('#editSave').textContent = on ? '保存中…' : '保存';
}

// 焦点返回发起入口；看板重渲染后原按钮被替换时，按条目编号找回当前 DOM 的编辑入口
function f_restoreEditFocus(opener, id) {
  if (opener && opener.isConnected) { opener.focus?.(); return; }
  const sel = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(id) : String(id).replace(/["\\]/g, '\\$&');
  document.querySelector(`[data-rename-id="${sel}"]`)?.focus?.();
}

async function f_openEditPanel(id, it, opener) {
  return f_applicationActions().app.openEditPanel(id, it, opener || document.activeElement);
}

function f_bindRenameButtons(root) {
  for (const button of root.querySelectorAll('[data-rename-id]')) {
    button.addEventListener('click', (e) => {
      e.stopPropagation();
      return f_applicationActions().items.editItem(button.dataset.renameId, button); // 入口按钮作为关闭后焦点返回锚点
    });
  }
}

function f_bindDeleteButtons(root) {
  for (const button of root.querySelectorAll('[data-delete-id]')) {
    button.addEventListener('click', (e) => {
      e.stopPropagation();
      return f_applicationActions().items.deleteItem(button.dataset.deleteId);
    });
  }
}

/* ---------- 待人工决策承接（REQ-20260911-007）：持久聚合区 + 决策侧拉面板 + 复工 + 确认完成防呆 ---------- */

// 事件类型 → 中文标签（详情时间线用；与 hold-states 事件 kinds 一一对应）

function f_fmtWait(iso) {
  const i_t = Date.parse(iso || '');
  if (!Number.isFinite(i_t)) return '—';
  let s = Math.max(0, Math.floor((Date.now() - i_t) / 1000));
  if (s < 60) return '刚刚';
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  const d = Math.floor(h / 24);
  if (d >= 1) return `${d} 天`;
  if (h >= 1) return `${h} 小时`;
  return `${m} 分`;
}

function f_holdTimelineHtml(h) {
  const events = f_applicationActions().app.holdTimelineModel(h.itemId);
  const rows = events.map((e) => {
    const label = e.label;
    return `<li>${f_esc(f_fmtTime(e.at))} · ${f_esc(label)}${e.by ? `（${f_esc(e.by)}）` : ''}</li>`;
  }).join('');
  const runLine = h.runId ? `<p class="hold-run">运行：${f_esc(h.runId)}（详情见 agent-team-board/runtime/dispatch/runs/，决策留痕见 agent-team-board/runtime/holds/decisions/）</p>` : '<p class="hold-run">决策留痕见 agent-team-board/runtime/holds/decisions/</p>';
  return `<div class="hold-timeline" data-hold-timeline="${f_esc(h.itemId)}">
    ${h.reason ? `<p class="hold-reason">受阻原因：${f_esc(h.reason)}</p>` : ''}
    ${runLine}
    ${rows ? `<ul class="hold-events">${rows}</ul>` : '<p class="muted small">（暂无事件）</p>'}
  </div>`;
}

function f_holdCardHtml(h) {
  const { expanded, foldOpen, openQs, answeredQs } = f_applicationActions().app.holdCardModel(h);
  const resume = f_applicationActions().app.holdResumeModel(h);
  const resumeDisabled = resume.disabled ? ' disabled' : '';
  const resumeTitle = ` title="${f_esc(resume.title)}"`;
  const openRows = openQs.map((q) => `<li class="open" title="未答">○ ${f_esc(q.text)}</li>`).join('');
  const answeredRows = answeredQs.map((q) => `<li class="answered" title="已答：${f_esc(q.answer)}">✓ ${f_esc(q.text)}</li>`).join('');
  // 已答组折叠行：默认收起控制卡片高度；展开态经 answeredOpen 记录（轮询重绘不丢）
  const foldRow = answeredQs.length
    ? `<li class="hold-fold-row"><button type="button" class="hold-fold" data-hold-fold="${f_esc(h.itemId)}" aria-expanded="${foldOpen}" title="展开 / 收起已答问题"><span class="fold-arrow" aria-hidden="true">${foldOpen ? '▾' : '▸'}</span>已答 ${answeredQs.length} 项</button>${foldOpen ? `<ul class="hold-qs hold-qs-nested">${answeredRows}</ul>` : ''}</li>`
    : '';
  return `<article class="hold-card" data-hold-id="${f_esc(h.itemId)}">
    <div class="card-top">
      ${f_itemIdHtml(h.itemId)}
      <span class="flag hold-flag" title="worker 已声明待人工决策">⚠ 等人工决策</span>
      <span class="muted small hold-wait">已等待 ${f_esc(f_fmtWait(h.declaredAt))}</span>
    </div>
    <div class="card-title">${f_esc(h.title || '（条目已删除）')}</div>
    <div class="hold-q-summary">
      <span class="unanswered-count">未答 ${h.unanswered}/${h.total}</span>
      <ul class="hold-qs">${openRows}${foldRow}</ul>
    </div>
    <div class="hold-acts">
      <span class="acts-primary">
        <button type="button" class="btn small primary" data-hold-answer="${f_esc(h.itemId)}">补决策</button>
        <button type="button" class="btn small accent" data-hold-resume="${f_esc(h.itemId)}"${resumeDisabled}${resumeTitle}>复工</button>
      </span>
      <span class="acts-secondary">
        <button type="button" class="btn small ghost" data-hold-toggle="${f_esc(h.itemId)}">${expanded ? '收起记录' : '查看进展记录'}</button>
        <button type="button" class="btn small ghost" data-hold-done="${f_esc(h.itemId)}">确认完成</button>
      </span>
    </div>
    ${expanded ? f_holdTimelineHtml(h) : ''}
  </article>`;
}

// 聚合区渲染：仅需求模块且已初始化时可见；空态整体隐藏（不占版面）；
// 加载失败显示错误条 + 重试；签名剪枝避免轮询打断展开 / 点击
function f_renderHolds() {
  const area = f_$('#holdArea');
  if (!area) return;
  const showStatus = state.view === 'status';
  const b = state.board;
  if (!showStatus || !b?.initialized || state.holds.error) {
    // 清空或替换卡片后，使相同数据的下一轮渲染重新生效。
    delete area.dataset.rendered;
    if (state.holds.error && showStatus && b?.initialized) {
      area.classList.remove('hidden');
      area.innerHTML = `<div class="hold-error" role="alert">
        <span>待确认清单加载失败：${f_esc(state.holds.error)}</span>
        <button type="button" class="btn small" data-hold-retry>重试</button>
      </div>`;
      area.querySelector('[data-hold-retry]')?.addEventListener('click', () => f_applicationActions().refreshHolds());
      return;
    }
    area.classList.add('hidden');
    area.replaceChildren();
    return;
  }
  const items = state.holds.data?.items || [];
  if (!items.length) {
    delete area.dataset.rendered;
    area.classList.add('hidden');
    area.replaceChildren();
    return;
  }
  const sig = f_applicationActions().app.holdsRenderSignature(items);
  if (sig === state.holds.sig && area.dataset.rendered === '1') return;
  f_applicationActions().app.rememberRenderSignature('holds', sig);
  area.dataset.rendered = '1';
  area.classList.remove('hidden');
  area.innerHTML = `<header class="hold-area-head"><span class="hold-area-title">⚠ 待人工确认</span><span class="hold-count">${items.length}</span></header>
    <p class="muted small hold-area-sub">worker 声明受阻待人工决策的条目在此承接：补决策 → 复工回已计划队列；清单不随本轮任务结束消失</p>
    ${items.map((h) => f_holdCardHtml(h)).join('')}`;
  for (const btn of area.querySelectorAll('[data-hold-toggle]')) {
    btn.addEventListener('click', () => f_applicationActions().app.toggleHoldTimeline(btn.dataset.holdToggle));
  }
  for (const btn of area.querySelectorAll('[data-hold-fold]')) {
    btn.addEventListener('click', () => f_applicationActions().app.toggleHoldAnswered(btn.dataset.holdFold));
  }
  for (const btn of area.querySelectorAll('[data-hold-answer]')) {
    btn.addEventListener('click', () => f_openHoldPanel(btn.dataset.holdAnswer, btn));
  }
  for (const btn of area.querySelectorAll('[data-hold-resume]')) {
    btn.addEventListener('click', () => f_resumeHoldItem(btn.dataset.holdResume, btn));
  }
  for (const btn of area.querySelectorAll('[data-hold-done]')) {
    btn.addEventListener('click', () => f_applicationActions().app.holdCardConfirmDone(btn.dataset.holdDone));
  }
}

// ---------- 决策侧拉面板（补决策）：读取 → 表单 → 保存草稿 ----------

const holdSide = {};

function f_holdPanelOpen() {
  const p = f_$('#holdPanel');
  return !!p && !p.classList.contains('hidden');
}

function f_questionCopySection(question, answer, note) {
  const heading = `${question.id} · ${question.text}${question.required === false ? '（选答）' : ''}`;
  const lines = [heading];
  if (question.options?.length) {
    lines.push('  选项：');
    for (const option of question.options) {
      const recommended = option.recommended ? '（推荐）' : '';
      const impact = option.impact ? `——${option.impact}` : '';
      lines.push(`  - ${option.label}${recommended}${impact}`);
    }
  }
  lines.push(`  答复：${answer || '（未答复）'}`);
  if (note) lines.push(`  补充说明：${note}`);
  return lines.join('\n');
}

// REQ-20261203-004：tail 为可选拖尾段——分析确认面板复制时追加「直接写入问题文件」指令
// （问题文件绝对路径与书写格式）；决策（hold）面板复制不传，保持原固定格式不变。
async function f_copyPanelQuestions(title, background, questions, tail = null) {
  const sections = [title];
  if (background) sections.push(`背景：${background}`);
  sections.push(...questions);
  if (tail) sections.push(tail);
  const ok = await f_copyPlain(sections.join('\n\n'));
  f_toast(ok ? '已复制问题和背景' : '复制失败，请手动框选', !ok);
}

function f_setHoldPanelView(mode, error) {
  if (error) f_$('#holdPanelErrorText').textContent = `决策项读取失败：${error}`;
  f_$('#holdPanelLoading').classList.toggle('hidden', mode !== 'loading');
  f_$('#holdPanelError').classList.toggle('hidden', mode !== 'error');
  f_$('#holdForm').classList.toggle('hidden', mode !== 'form');
  // REQ-20260919-002：常驻进度条与保存按钮随表单态显隐（底部区本身常驻不滚动）
  f_$('#holdProgress').classList.toggle('hidden', mode !== 'form');
  f_$('#holdCopyQuestionsBtn').classList.toggle('hidden', mode !== 'form');
  f_$('#holdLoadAnswersBtn').classList.toggle('hidden', mode !== 'form'); // REQ-20261207-003：加载答案随表单态显隐
  f_$('#holdPanelSave').classList.toggle('hidden', mode !== 'form');
}

function f_renderHoldProgress(unanswered, total) {
  const box = f_$('#holdProgress');
  if (!box) return;
  const m = f_applicationActions().app.holdProgressModel(unanswered, total);
  box.innerHTML = `<span class="hold-progress-pill${m.done ? ' done' : ''}">未答 ${unanswered}/${total}</span>
    <span class="muted small">${f_esc(m.hint)}</span>`;
}

// REQ-20260919-002 答复框随内容增高（最小 2 行由 CSS 保障；上限 12 行后内部滚动）
function f_holdAutoGrow(ta) {
  ta.style.height = 'auto';
  ta.style.height = `${ta.scrollHeight}px`;
}

// BUG-20261222-009：反馈区改经 innerText 写入——\n 会被浏览器转成 <br>，每行成为独立文本节点，
// 外置翻译层（整节点整句命中）才能对多行消息逐行命中动态词条（textContent 整串匹配会漏译多行）；
// 单行消息行为与原 textContent 一致。
function f_holdPanelMsg(text, isErr = false) {
  const i_el = f_$('#holdPanelMsg');
  i_el.innerText = text;
  i_el.classList.toggle('err', isErr);
}

async function f_openHoldPanel(id, opener) {
  return f_applicationActions().app.openHoldPanel(id, opener || document.activeElement);
}

// 复工：决策齐备后条目回已计划队列；失败（如状态已变化）如实提示、不静默变更
async function f_resumeHoldItem(id, btn) {
  const prev = btn?.textContent;
  return f_applicationActions().holds.resumeHoldItem(id, { disabled: !!btn?.disabled, setBusy: (on) => {
    if (btn) { btn.disabled = on; btn.textContent = on ? '复工中…' : prev || '复工'; }
  } });
}

function f_confirmKindChip(c) {
  return `<span class="chip confirm-kind k-${f_esc(c.kind)}" title="${f_esc(c.kindLabel)}阻塞">${f_esc(c.kindLabel)}</span>`;
}

// BUG-20260915-004 归类结论条（琥珀条，默认展示层）：归类输入优先 error.full（完整原始
// stderr）→ error.summary → reason；侧拉面板的完整输出折叠区由 Git 失败错误块提供，不重复。
// BUG-20261224-007：Swift 收口聚合的结论按类别拆成独立节点（causeParts）——每类「分类 N 条」
// 各自整词命中翻译词条；单一类别与旧记录沿用整段 cause，渲染结果视觉不变。
function f_confirmClassifyBarHtml(c) {
  const { classification: cls } = f_applicationActions().app.confirmReasonModel(c);
  if (!cls) return '';
  const causeHtml = Array.isArray(cls.causeParts) && cls.causeParts.length
    ? cls.causeParts.map((part) => `<span class="cls-cause-part">${f_esc(part)}</span>`).join('<span class="cls-cause-sep"> · </span>')
    : f_esc(cls.cause);
  return `<p class="confirm-classify k-${f_esc(cls.kind)}"><span class="cls-mark" aria-hidden="true">⚠ </span><span class="cls-cause">${causeHtml}</span><span class="cls-hint">${f_esc(cls.hint)}</span></p>`;
}

// BUG-20260915-004 挂起原因分层块（任务页卡片 / 队列横幅共用）：默认一行归类结论 +
// <details> 折叠完整原始输出（不截断不丢段；reason 现象句与原始 stderr 一并保留）。
function f_confirmReasonLayeredHtml(c) {
  const { body, n } = f_applicationActions().app.confirmReasonModel(c);
  if (!body) return '';
  return `<div class="confirm-reason-layered">
    ${f_confirmClassifyBarHtml(c)}
    <details class="confirm-reason-full"><summary>完整原始输出（${n} 字符，不截断）</summary><pre>${f_esc(body)}</pre></details>
  </div>`;
}

// REQ-20261101-001 测试用例行（✓ 通过 / ✗ 失败）：用例名来自测试输出（用户数据），转义后放进
// <code>（与模型 ID / 会话 ID 等标识同口径）——翻译层对 code 元素按约定不处理，用例名不会被误翻译。
function f_confirmTestCaseRowsHtml(rows) {
  return rows.map((row) => `<div class="tp-row ${row.ok ? 'pass' : 'fail'}"><span class="tp-mark" aria-hidden="true">${row.ok ? '✓' : '✗'}</span><code class="tp-name">${f_esc(row.name)}</code></div>`).join('');
}

// REQ-20261101-001 测试用例计数行（运行中进度块与完成后的用例汇总共用）：
// 「标签（共 N 个 ·）通过 X · 失败 Y」。每段各自是独立文本节点——界面词典按整句替换，
// 段间空格与分隔点不参与翻译；total 为 null 时不显示总数段。
function f_confirmTestCountHtml(label, total, pass, fail) {
  const totalHtml = total == null ? '' : `<span class="tc-total">共 ${total} 个</span><span class="tc-sep" aria-hidden="true"> · </span>`;
  return `<span class="tc-label">${f_esc(label)}</span>${totalHtml}<span class="tc-pass">通过 ${pass}</span><span class="tc-sep" aria-hidden="true"> · </span><span class="tc-fail">失败 ${fail}</span>`;
}

// REQ-20261101-001 运行中的测试用例进度块：计数行 + 最近用例行（数据见 confirmTaskModel 的
// testProgress）。没有可识别用例时返回空串——卡片与现状零差异，不显示虚构的 0。
function f_confirmTestProgressHtml(progress) {
  if (!progress) return '';
  return `<div class="test-progress">
    <div class="tp-count">${f_confirmTestCountHtml('测试用例：', null, progress.pass, progress.fail)}</div>
    <div class="tp-list">${f_confirmTestCaseRowsHtml(progress.rows)}</div>
  </div>`;
}

// REQ-20261101-001 完成后的用例汇总：计数行 + 失败用例清单（卡片「最近核验」行下方、侧拉面板
// 「测试输出」折叠区上方）。数据是核验结论里的 verify.test.cases；缺失或没有可识别用例（无测试
// 脚本 / 非 TAP 输出 / 旧记录）时不渲染。失败用例名超过保留上限时如实注明未列出条数。
function f_confirmTestSummaryHtml(cases) {
  const total = cases && Number.isFinite(cases.total) ? cases.total : 0;
  if (total <= 0) return '';
  const failures = (Array.isArray(cases.failures) ? cases.failures : []).map(String);
  const fail = Number.isFinite(cases.fail) ? cases.fail : failures.length;
  const unlisted = Math.max(0, fail - failures.length);
  return `<div class="test-summary">
    <div class="ts-count">${f_confirmTestCountHtml('用例汇总：', total, Number.isFinite(cases.pass) ? cases.pass : 0, fail)}</div>
    ${failures.length ? `<div class="tp-list">${f_confirmTestCaseRowsHtml(failures.map((name) => ({ name, ok: false })))}</div>` : ''}
    ${unlisted > 0 ? `<p class="ts-more">另有 ${unlisted} 个失败用例未列出</p>` : ''}
  </div>`;
}

// BUG-20260915-008 核验任务进度块（任务页卡片与侧拉面板共用）：阶段进度条 + 运行时长/超时上限。
// BUG-20261124-003 界面词典按整段文本节点精确匹配（词典层不翻译一句话中间的片段）：
// 阶段名与标记、阶段状态与计时各自拆成独立小段，让每段单独命中既有词条——阶段名命中「核验」等
// 静态词条，阶段状态命中「测试运行中」等静态词条，计时段命中动态词条「已运行 ◇ 秒 / 超时上限 ◇ 秒」。
// 段间不得加空白（阶段名与标记之间出现空格会显示成「verify ✓」）；中文原文与既有显示逐字一致，
// 内层均为行内元素，视觉无变化。
function f_confirmTaskHtml(task) {
  const model = f_applicationActions().app.confirmTaskModel(task);
  if (!model) return '';
  const { stages: steps, stageText, elapsed, limitSec, testProgress } = model;
  const stages = steps.map(({ label, mark, cls }) => `<span class="task-stage ${cls}"><span>${label}</span><span>${mark}</span></span>`).join('');
  return `<div class="confirm-task" role="status">
    <span class="task-stages">${stages}</span>
    <span class="task-elapsed">⟳ <span>${stageText}</span> · <span>已运行 ${elapsed} 秒 / 超时上限 ${limitSec} 秒</span></span>
    ${f_confirmTestProgressHtml(testProgress)}
  </div>`;
}

function f_confirmCardHtml(c) {
  const cm = f_applicationActions().app.confirmPresentation(c);
  const taskRunning = cm.taskRunning;
  const busy = cm.cardBusy;
  const isDev = cm.isDev;
  const badge = c.partialBadge && isDev
    ? '<span class="flag confirm-flag" title="部分提交，开发未完成——文档或部分文件提交不构成完成">部分提交，开发未完成</span>'
    : '';
  // REQ-20261220-004：受保护挂起卡片带琥珀徽标（与「待确认提交」的红色提示旗区分），并按
  // 受保护 / 普通改动计数给出人话结论行。
  const protectedFlag = isDev && c.protectedBlock
    ? '<span class="flag confirm-protected-flag" title="本次改动触及受保护路径：须人工确认差异后才能合回">等待确认受保护改动</span>'
    : '';
  let bodyLine = '';
  if (isDev) {
    bodyLine = c.protectedBlock
      ? `受保护改动 ${(c.protectedBlock.files || []).length} 个 · 普通改动 ${(c.protectedBlock.others || []).length} 个——整体转人工确认，确认前不写入 dev${c.legacy ? ' · 历史账本恢复' : ''}`
      : `已提交：${c.committedCount} 组（补交 ${cm.supplementCount} 组）· ${window.ATBActions.confirms.confirmScopeText(c)}${c.legacy ? ' · 历史账本恢复' : ''}`;
  } else {
    const miss = cm.miss;
    bodyLine = `${c.total} 项问题（必答未答 ${miss}）${cm.confirmed ? ' · 已确认，续跑中' : ''}`;
  }
  const verifyLine = isDev && c.verify && c.verify.lastCheckAt
    ? `<p class="confirm-verify ${c.verify.ok ? 'ok' : 'bad'}">最近核验（${f_fmtTime(c.verify.lastCheckAt)}）：${c.verify.ok ? '通过' : `未通过——${(c.verify.reasons || [])[0] || '见面板明细'}`}</p>`
    : '';
  // REQ-20261101-001：最近一次核验的用例汇总（结论行文案不变；有可识别用例才多出这一块）
  const testSummary = isDev ? f_confirmTestSummaryHtml(c.verify && c.verify.test && c.verify.test.cases) : '';
  // BUG-20260915-004：git 失败现场（error 存在）改分层呈现——归类结论条 + 折叠完整原始输出，
  // 不再裸透传（历史上被拦腰截断的）机器报错；其余挂起原因已是人话，维持原段落。
  const reasonHtml = isDev && c.error
    ? f_confirmReasonLayeredHtml(c)
    : `<p class="confirm-reason">${f_esc(c.reason || '')}</p>`;
  return `<article class="confirm-card" data-confirm-card="${f_esc(c.itemId)}">
    <header class="confirm-card-head">
      <div>
        ${f_confirmKindChip(c)}
        <span class="chip confirm-type t-${f_esc(c.blockType)}">${f_esc(c.blockTypeLabel)}</span>
        <span class="cid link" data-goto-item="${f_esc(c.itemId)}" role="button">${f_esc(c.itemId)}</span>
        <span class="confirm-title">${f_esc(f_shortOwner(c.title))}</span>
        ${badge}
        ${protectedFlag}
      </div>
      <span class="muted small">已等待 ${f_fmtElapsed(c.declaredAt)}</span>
    </header>
    ${reasonHtml}
    <p class="confirm-counts">${f_esc(bodyLine)}</p>
    ${verifyLine}
    ${testSummary}
    ${f_confirmTaskHtml(c.task)}
    ${c.keepNote ? `<p class="confirm-keep-note muted small">保持挂起说明：${f_esc(c.keepNote)}</p>` : ''}
    <div class="confirm-acts">
      <button type="button" class="btn small" data-confirm-panel="${f_esc(c.itemId)}" title="${isDev ? '打开侧拉面板：核对文件、差异与核验结论后处理' : '打开侧拉面板：查看问题并逐项作答后确认'}">查看并确认</button>
      ${isDev ? `<button type="button" class="btn small" data-confirm-verify="${f_esc(c.itemId)}"${busy ? ' disabled' : ''} title="重新核验：只检查不改现场（重算候选路径并运行测试）；终端已自行补交后或怀疑状态已变化时，用它刷新「最近核验」结论" aria-label="重新核验：只检查不改现场（重算候选路径并运行测试）；终端已自行补交后或怀疑状态已变化时，用它刷新「最近核验」结论">${busy ? '正在核验提交与测试…' : '重新核验'}</button>` : ''}
    </div>
  </article>`;
}

// 任务页置顶渲染（renderBatchDrawer 调用；无活动挂起时隐藏，不影响既有面板）
function f_renderConfirmArea() {
  const area = f_$('#confirmArea');
  if (!area) return;
  const items = f_applicationActions().app.confirmationList();
  if (state.confirms.error && !state.confirms.data) {
    // 错误条不代表卡片已渲染，恢复后不能复用旧签名剪枝。
    delete area.dataset.rendered;
    area.classList.remove('hidden');
    area.innerHTML = `<div class="hold-error" role="alert">
      <span>挂起确认清单加载失败：${f_esc(state.confirms.error)}</span>
      <button type="button" class="btn small" data-confirm-retry>重试</button>
    </div>`;
    area.querySelector('[data-confirm-retry]')?.addEventListener('click', () => f_applicationActions().app.refreshConfirms(true));
    return;
  }
  if (!items.length) {
    delete area.dataset.rendered;
    area.classList.add('hidden');
    area.replaceChildren();
    f_syncConfirmQueueBanner(); // 确认清单清空：概况区队列横幅随之移除（BUG-20261204-005）
    return;
  }
  const sig = f_applicationActions().app.confirmationRenderSignature(items);
  if (sig === state.confirms.sig && area.dataset.rendered === '1') return;
  f_applicationActions().app.rememberRenderSignature('confirms', sig);
  area.dataset.rendered = '1';
  area.classList.remove('hidden');
  area.innerHTML = `<header class="hold-area-head">⚠ 待人工确认（${items.length}）——阻塞队列，确认后才继续</header>
    ${items.map((c) => f_confirmCardHtml(c)).join('')}`;
  f_syncConfirmQueueBanner(); // 概况区队列横幅随确认清单就地刷新，不整板重建（BUG-20261204-005）
  for (const btn of area.querySelectorAll('[data-confirm-panel]')) {
    btn.addEventListener('click', () => f_openConfirmPanel(btn.dataset.confirmPanel, btn));
  }
  for (const btn of area.querySelectorAll('[data-confirm-verify]')) {
    btn.addEventListener('click', () => f_verifyConfirmItem(btn.dataset.confirmVerify, btn));
  }
}

// 队列区待人工确认横幅（develop / refine 面板 overview 共用）。
// REQ-20261129-001：挂起只针对单条、其余条目继续——不再显示「队列：已暂停 · 阻塞于」。
// 队列仍在往下派（还有可派发条目，或在途执行等回执后继续补派）时说明后续条目继续；人工
// 暂停、终止、失败待核对由各自的状态提示单独显示，这里只报待确认数量。条目编号可点击跳转。
// data 为所在面板的当前轮数据（batch / nextAction）；没有任何待确认项时不显示。
function f_confirmQueueBannerHtml(kind, data) {
  const items = f_applicationActions().app.confirmationList(kind);
  if (!items.length) return '';
  const b = (data && data.batch) || {};
  const nextAction = (data && data.nextAction) || '';
  const flowing = !b.pauseRequested && !b.aborted && !b.abortRequested && b.status !== 'needs_attention'
    && (nextAction === 'continue' || nextAction === 'needs_attention');
  const isDev = kind === 'develop';
  const head = isDev
    ? `开发队列：${items.length} 项待确认提交${flowing ? '，后续条目继续派发' : ''}`
    : `${items.length} 项待人工确认${flowing ? '，后续条目继续处理' : ''}`;
  const ids = items.map((c) => `<span class="cid" data-goto-item="${f_esc(c.itemId)}" role="button">${f_esc(c.itemId)}</span>`).join('、');
  // BUG-20260915-004：git 失败现场与卡片同款分层（归类结论条 + 折叠完整原始输出），
  // 不再裸透传截断串；无 error 的挂起原因维持括号短句。
  const first = items[0];
  const reasonPart = !isDev ? ''
    : first.error ? f_confirmReasonLayeredHtml(first) : `（${f_esc(first.reason || '')}）`;
  return `<div class="notice warn confirm-queue-banner">${head} · ${ids}${isDev ? ` · ${reasonPart}` : ''}</div>`;
}

// 队列横幅就地同步（BUG-20261204-005）：确认清单变化随轮询由 renderConfirmArea 驱动，而
// AI 分析 / AI 开发概况区的队列横幅原本只能靠面板整板重建更新——整板重建会抹掉面板内未保存
// 输入与焦点（SC-DISPATCH-17 同类问题）。这里按现行面板数据就地替换横幅节点并补绑条目跳转，
// 与置顶卡片区共用同一确认清单数据源（confirms.mjs components 契约）。面板尚无在途轮次时
// （启动区形态）没有横幅槽位，交由面板自身渲染语义，不在此插入。
function f_syncConfirmQueueBanner() {
  const mode = state.batch.mode;
  if (mode !== 'refine' && mode !== 'develop') return;
  const kind = mode === 'refine' ? 'analyze' : 'develop';
  const data = mode === 'refine' ? state.refine.data : state.batchData;
  if (!data?.batch) return;
  const overview = f_$('#batchDrawer')?.querySelector(`.task-pane[data-pane="overview"][data-pane-scope="${mode}"]`);
  if (!overview) return;
  const prev = overview.querySelector('.confirm-queue-banner');
  const html = f_confirmQueueBannerHtml(kind, data);
  if (prev) {
    if (!html || prev.outerHTML !== html) {
      prev.insertAdjacentHTML('afterend', html);
      prev.remove();
    } else {
      return;
    }
  } else {
    if (!html) return;
    overview.querySelector('.batch-status-line')?.insertAdjacentHTML('afterend', html);
  }
  for (const i_el of overview.querySelectorAll('.confirm-queue-banner [data-goto-item]')) {
    i_el.addEventListener('click', () => f_applicationActions().app.openDrawer(i_el.dataset.gotoItem));
  }
}

async function f_verifyConfirmItem(id, btn) {
  return f_applicationActions().confirms.verifyConfirmItem(id, !!btn?.disabled);
}

/* ---------- 挂起确认侧拉面板（统一入口：提交核验 / 分析表单按阻塞类型分形态） ---------- */

const confirmSide = {};


function f_confirmPanelOpen() {
  const p = f_$('#confirmPanel');
  return !!p && !p.classList.contains('hidden');
}

function f_setConfirmPanelView(mode) {
  f_$('#confirmPanelLoading').classList.toggle('hidden', mode !== 'loading');
  f_$('#confirmPanelError').classList.toggle('hidden', mode !== 'error');
  f_$('#confirmForm').classList.toggle('hidden', mode !== 'form');
  // BUG-20261031-002：反馈节点与表单尾区同为静态壳节点，随表单态同进退（loading/error 不显示）
  f_$('#confirmFormFoot').classList.toggle('hidden', mode !== 'form');
  f_$('#confirmPanelMsg').classList.toggle('hidden', mode !== 'form');
}

function f_confirmPanelMsg(text, isErr = false) {
  const i_el = f_$('#confirmPanelMsg');
  // 首次打开时表单尚未渲染，消息节点不存在，不应阻断详情加载。
  if (!i_el) return;
  // BUG-20261222-009：改经 innerText 写入，多行消息按行成节点（与 f_holdPanelMsg 同口径，
  // 供外置翻译层逐行命中动态词条）；单行消息行为与原 textContent 一致。
  i_el.innerText = text;
  i_el.classList.toggle('err', isErr);
}

async function f_openConfirmPanel(id, opener) {
  return f_applicationActions().app.openConfirmPanel(id, opener || document.activeElement);
}

function f_renderConfirmForm(d) {
  const cm = f_applicationActions().app.confirmPresentation(d);
  const controls = f_applicationActions().app.confirmationControls(d);
  f_$('#confirmPanelTitle').textContent = `${d.blockTypeLabel} · ${d.itemId}`;
  f_$('#confirmPanelScope').textContent = cm.isDev
    ? '核对文件与差异后确认：服务端将重新核验、补交并验证测试，通过后恢复队列'
    : '逐项作答后确认：答案回传当前条目继续分析，未决问题清零才处理下一条';
  const form = f_$('#confirmForm');
  const busy = cm.busy;
  const resolved = cm.resolved;
  if (cm.isDev) {
    const { files, own, undet, undetActive, unresolved } = f_applicationActions().app.confirmationFilesModel(d);
    const kindCls = (k) => (k === '新增' ? 'k-add' : k === '删除' ? 'k-del' : 'k-mod');
    const fileRow = (f, withAttr) => `
      <tr>
        <td class="cfile-path" title="${f_esc(f.path)}">${f_esc(f.path)}</td>
        <td><span class="chg ${kindCls(f.kind)}">${f_esc(f.kind)}</span></td>
        <td class="${f.committed ? 'st-in' : 'st-out'}">${f.committed ? '已入库' : '未提交'}</td>
        <td>${f.committed ? '<span class="muted small">—</span>' : `<button type="button" class="btn small" data-confirm-diff="${f_esc(f.path)}">查看差异</button>`}</td>
        ${withAttr ? `<td><select class="attr-select" data-confirm-attr="${f_esc(f.path)}" aria-label="归属选择"${controls.actionDisabled ? ' disabled' : ''}>
          <option value="">待选择（归属待确认）</option>
          <option value="include"${f_applicationActions().app.confirmAttrOf(f.path) === 'include' ? ' selected' : ''}>计入本次补交</option>
          <option value="exclude"${f_applicationActions().app.confirmAttrOf(f.path) === 'exclude' ? ' selected' : ''}>排除（保持工作区）</option>
        </select></td>` : ''}
      </tr>`;

    let filesHtml = '';
    if (d.protectedBlock) {
      // REQ-20261220-004：受保护挂起按「受保护改动 + 普通改动」呈现（SPEC-02 界面）——每行
      // 受保护文件带变更类型与 +/− 差异摘要、可展开完整差异（查看差异经服务端按条目工作区读）；
      // 普通改动整体列出（SPEC-05 不拆分）。不按候选范围口径渲染，避免工作区运行显示误导性的 0。
      const pb = d.protectedBlock;
      const statText = (f) => (f.adds == null ? '行数待核对' : `+${f.adds} −${f.dels}`);
      const kindCls2 = (k) => (k === '新增' ? 'k-add' : k === '删除' ? 'k-del' : 'k-mod');
      const protectedTable = (pb.files || []).length ? `
        <div class="confirm-group-head">受保护改动（${(pb.files || []).length}）——逐文件核对差异后确认</div>
        <table class="confirm-files"><thead><tr><th>文件</th><th>变更</th><th>摘要</th><th>差异</th></tr></thead><tbody>
          ${pb.files.map((f) => `
            <tr>
              <td class="cfile-path" title="${f_esc(f.path)}">${f_esc(f.path)}</td>
              <td><span class="chg ${kindCls2(f.kind)}">${f_esc(f.kind)}</span></td>
              <td class="mono">${f_esc(statText(f))}</td>
              <td><button type="button" class="btn small" data-confirm-diff="${f_esc(f.path)}">查看差异</button></td>
            </tr>`).join('')}
        </tbody></table>` : '';
      const othersTable = (pb.others || []).length ? `
        <div class="confirm-group-head">普通改动（${(pb.others || []).length}）——整体一并确认，不拆分合回</div>
        <ul class="confirm-plain-list">${pb.others.map((p) => `<li class="mono cfile-path" title="${f_esc(p)}">${f_esc(p)}</li>`).join('')}</ul>` : '';
      // BUG-20261224-001 / REQ-20261224-004：内置人工确认（无清单命中）按命中的来源如实标注
      // ——ESLint 配置 / package.json（可同时命中，两句都点名），不再回退只写 ESLint 配置
      // （历史记录无 builtins 字段时按旧口径回退）；package.json 确认后合回前验证按工作区版
      // 清单执行。两句各成一行，保持整句可翻译。
      const builtins = Array.isArray(pb.builtins) && pb.builtins.length
        ? pb.builtins
        : (pb.listPath ? [] : ['eslint']);
      const builtinHints = [
        builtins.includes('eslint') ? '本次改动触及 ESLint 配置，需要人工确认后才能合回；确认后合回前验证按工作区版配置执行' : null,
        builtins.includes('manifest') ? '本次改动触及 package.json，需要人工确认后才能合回；确认后合回前验证按工作区版清单执行' : null,
      ].filter(Boolean);
      const protectedHintText = pb.listPath
        ? `本次改动触及受保护路径（清单 ${f_esc(pb.listPath)}），需要人工确认后才能合回${pb.unparsable ? `；清单无法解析${pb.parseError ? `（${f_esc(pb.parseError)}）` : ''}——宁可误拦、不可漏放，本次改动整体转人工确认` : ''}`
        : builtinHints.join('<br>');
      filesHtml = `
        <div class="confirm-protected-hint" role="alert">${protectedHintText}</div>
        ${protectedTable}
        ${othersTable}`;
    } else if (cm.scopeUnknown) {
      filesHtml = '<p class="muted small confirm-empty">待核对：无法扫描工作区确定候选范围（非 git 仓库 / 缺少预留快照 / 运行记录缺失）——请人工核对后确认，不显示误导性 0。</p>';
    } else if (!files.length) {
      filesHtml = '<p class="muted small confirm-empty">无待提交文件：全部路径已入库。核验口径与计数一致。</p>';
    } else {
      const ownTable = own.length ? `
        <div class="confirm-group-head">本单可归属（${own.length}）</div>
        <table class="confirm-files"><thead><tr><th>文件</th><th>变更</th><th>状态</th><th>差异</th></tr></thead><tbody>${own.map((f) => fileRow(f, false)).join('')}</tbody></table>` : '';
      const batchBar = undet.length ? `
        <div class="confirm-batch-bar" role="group" aria-label="归属待确认批量选择">
          <span class="confirm-batch-label">批量选择：</span>
          <button type="button" class="btn small" data-confirm-batch="include"${controls.batchDisabled ? ' disabled' : ''} title="批量计入：把归属待确认的全部未入库路径显式选为「计入本次补交」，仍可逐项覆盖" aria-label="批量计入：把归属待确认的全部未入库路径显式选为「计入本次补交」，仍可逐项覆盖">全部计入</button>
          <button type="button" class="btn small" data-confirm-batch="exclude"${controls.batchDisabled ? ' disabled' : ''} title="批量排除：把归属待确认的全部未入库路径显式选为「排除（保持工作区）」，仍可逐项覆盖" aria-label="批量排除：把归属待确认的全部未入库路径显式选为「排除（保持工作区）」，仍可逐项覆盖">全部排除</button>
          <span class="confirm-batch-hint">作用于归属待确认的未入库路径；批量后仍可逐项覆盖</span>
        </div>` : '';
      const undetTable = undet.length ? `
        <div class="confirm-group-head">归属待确认（${undet.length}）——全局 / 来源不明，不得静默归为本单</div>
        ${batchBar}
        <table class="confirm-files"><thead><tr><th>文件</th><th>变更</th><th>状态</th><th>差异</th><th>归属处理</th></tr></thead><tbody>${undet.map((f) => fileRow(f, true)).join('')}</tbody></table>` : '';
      filesHtml = ownTable + undetTable;
    }
    // BUG-20261224-007：Swift 收口失败的详情呈现——完整标识清单常超短原因预算（200 字），原因区
    // 改用完整原因渲染（分类计数头 + 逐行完整标识，每条只显示一次）；错误块省去会重复标识的摘要
    // 行，原始输出仍保留在下方可展开区域。其余挂起维持短原因与既有错误块。
    const swiftCloseout = Boolean(d.error)
      && f_applicationActions().app.confirmReasonModel(d).classification?.kind === 'swift-closeout';
    const reasonText = swiftCloseout && d.error.full ? d.error.full : (d.reason || '');
    // Git 失败错误区：摘要 + 可折叠全文 + 复制；历史截断错误（无全文）明确说明信息不足。
    const errBlock = d.error ? `
      <div class="confirm-err-block" role="alert">
        ${swiftCloseout ? '' : `<p class="confirm-err-summary">Git 失败摘要：${f_esc(d.error.summary || '（无摘要）')}</p>`}
        ${d.error.full ? `
          <details class="confirm-err-full"><summary>完整错误（点击展开 · 原始输出保留用于诊断）</summary><pre>${f_esc(d.error.full)}</pre></details>
          <div class="confirm-err-actions"><button type="button" class="btn small" id="confirmCopyErrBtn">复制完整错误</button><span class="muted small">摘要可折叠，全文可展开 / 复制</span></div>`
  : '<p class="muted small">此记录只有上面的摘要，没有附加 Git 输出。</p>'}
      </div>` : '';
    const countsLine = d.protectedBlock
      ? '本次改动集整体转人工确认：受保护与普通改动一起等待确认，确认前不写入 dev'
      : `已提交：${d.committedCount} 组（补交 ${cm.supplementCount} 组）· ${window.ATBActions.confirms.confirmScopeText(d)}`
      + (cm.scopeUnknown ? '' : ' <span class="muted small">｜口径：与文件表 / 最近核验同源</span>');
    const needReverify = cm.needReverify;
    const verifyRows = d.verify && d.verify.lastCheckAt
      ? `<p class="confirm-verify ${d.verify.ok ? 'ok' : 'bad'}">最近核验（${f_fmtTime(d.verify.lastCheckAt)}）：${d.verify.ok ? '通过' : '未通过'}</p>
        ${(d.verify.reasons || []).map((r) => `<p class="confirm-verify-reason">· ${f_esc(r)}</p>`).join('')}
        ${f_confirmTestSummaryHtml(d.verify.test && d.verify.test.cases)}
        ${d.verify.test && d.verify.test.tail ? `<details class="confirm-test-tail"><summary>测试输出（${f_esc(d.verify.test.cmd || 'npm test')} 退出码 ${d.verify.test.exitCode ?? '—'}）</summary><pre>${f_esc(d.verify.test.tail)}</pre></details>` : ''}`
      : '<p class="muted small">尚未核验：确认时将自动重新核验并运行测试</p>';
    // BUG-20261031-002：表单拆两段渲染——内容区（至处理说明）入 #confirmForm，尾部（范围摘要 /
    // 任务卡 / 对照说明 / 按钮区）入静态壳 #confirmFormFoot；动作反馈 #confirmPanelMsg 独立
    // 驻留两段之间的静态壳，不随 innerHTML 重建（成功提示在详情回读后驻留，live region 节点
    // 身份稳定），视觉位置保持处理说明下方、按钮区上方。
    form.innerHTML = `
      ${d.error ? f_confirmClassifyBarHtml(d) : ''}
      <p class="confirm-reason">${f_esc(reasonText)}${d.legacy ? '（历史账本恢复）' : ''}</p>
      <p class="confirm-counts">${countsLine}</p>
      ${errBlock}
      ${filesHtml}
      <p class="confirm-unresolved hidden" id="confirmUnresolved"></p>
      <div id="confirmDiffBox" class="confirm-diff-box"></div>
      ${verifyRows}
      <label class="field">处理说明（保持挂起时记录；确认时可留空）
        <textarea id="confirmNote" rows="2" placeholder="如：已核对归属，整文件归本单">${f_esc(d.keepNote || '')}</textarea>
      </label>`;
    f_$('#confirmFormFoot').innerHTML = `
      <p class="confirm-scope-summary" id="confirmScopeSummary"></p>
      ${d.task ? f_confirmTaskHtml(d.task) : ''}
      ${resolved ? '' : (d.protectedBlock
        ? '<p class="muted small confirm-btn-guide">确认合回＝看过差异后整个改动集按原有流程合回（其余核验照常）· 退回修改＝填写原因后退回开发，工作区保留，可修改后重新上报 · 保持挂起＝暂不处理，说明留档</p>'
        : '<p class="muted small confirm-btn-guide">保持挂起＝暂不处理，说明留档，现场与队列暂停保留 · 重新核验＝只检查不改现场，重核提交状态并跑测试，刷新「最近核验」结论 · 确认并继续＝授权补交剩余路径＋复验测试＋恢复队列</p>')}
      <!-- BUG-20261204-008 开发确认形态同批统一小号规范（同壳 #confirmFormFoot 同口径，README 范围外不设验收） -->
      ${cm.waiting && d.protectedBlock && !resolved ? `
      <div class="confirm-return-block hidden" id="confirmReturnBlock">
        <label class="field">退回原因（必填，写明为什么退回）
          <textarea id="confirmReturnReason" rows="2" placeholder="如：受保护文件的改动会放松守卫，请恢复原配置后重新上报"></textarea>
        </label>
        <button type="button" class="btn small warn" id="confirmReturnSubmitBtn">确认退回</button>
      </div>` : ''}
      <footer class="modal-foot">
        <button type="button" class="btn small" id="confirmPanelCancel">关闭</button>
        ${cm.waiting ? `<button type="button" class="btn small" id="confirmCancelBtn"${controls.actionDisabled ? ' disabled' : ''} title="解除挂起：作废这条待人工确认提交记录，队列恢复派发；不核验、不补交、不运行测试，条目状态不变（不可撤销）" aria-label="解除挂起：作废这条待人工确认提交记录，队列恢复派发；不核验、不补交、不运行测试，条目状态不变（不可撤销）">解除挂起</button>` : ''}
        <button type="button" class="btn small" id="confirmKeepBtn"${controls.actionDisabled ? ' disabled' : ''} title="保持挂起：暂不处理，处理说明留档，现场与队列暂停保留，稍后再来" aria-label="保持挂起：暂不处理，处理说明留档，现场与队列暂停保留，稍后再来">保持挂起</button>
        ${cm.waiting && d.protectedBlock ? `<button type="button" class="btn small warn" id="confirmReturnBtn"${controls.actionDisabled ? ' disabled' : ''} title="退回修改：填写原因后退回开发，工作区现场保留，开发方可修改后重新上报" aria-label="退回修改：填写原因后退回开发，工作区现场保留，开发方可修改后重新上报">退回修改</button>` : ''}
        <button type="button" class="btn small" id="confirmVerifyBtn"${controls.actionDisabled ? ' disabled' : ''} title="重新核验：只检查不改现场（重算候选路径并运行测试）；终端已自行补交后或怀疑状态已变化时，用它刷新「最近核验」结论" aria-label="重新核验：只检查不改现场（重算候选路径并运行测试）；终端已自行补交后或怀疑状态已变化时，用它刷新「最近核验」结论">${busy ? '正在核验提交与测试…' : '重新核验'}</button>
        <button type="button" class="btn small primary" id="confirmContinueBtn"${controls.continueDisabled ? ' disabled' : ''} title="${d.protectedBlock
          ? (needReverify ? '内容已变化：先「重新核验」核对最新差异' : '确认合回：看过受保护差异后，整个改动集按原有流程合回（其余核验照常）')
          : (needReverify ? '内容或候选范围已变化：先「重新核验」核对最新差异' : '确认并继续：授权补交选中文件、复验测试，通过后恢复队列，一步闭环')}" aria-label="${d.protectedBlock ? '确认合回：看过受保护差异后，整个改动集按原有流程合回（其余核验照常）' : '确认并继续：授权补交选中文件、复验测试，通过后恢复队列，一步闭环'}">${resolved ? (d.protectedBlock ? '已确认合回' : '已确认恢复') : (d.protectedBlock ? '确认合回' : '确认并继续')}</button>
      </footer>`;
    f_updateConfirmScopeSummary(d);
    f_bindConfirmFormActions(d);
  } else {
    const qs = (d.questions || []).map((q) => {
      const opts = (q.options || []).map((o, i) => `
        <label class="confirm-option">
          <input type="radio" name="cq-${f_esc(q.id)}" value="${f_esc(o.label)}"${(q.answer || '') === o.label ? ' checked' : ''}>
          <span>${f_esc(o.label)}${o.recommended ? '<em class="confirm-rec">（推荐）</em>' : ''}${o.impact ? `<small class="muted">——${f_esc(o.impact)}</small>` : ''}</small></span>
        </label>`).join('');
      return `
      <fieldset class="hold-q confirm-q">
        <legend class="${q.answer ? 'answered' : 'open'}">${q.answer ? '✓' : '○'} ${f_esc(q.id)} · ${f_esc(q.text)}${q.required ? '' : '（选答）'}</legend>
        ${opts || ''}
        <textarea rows="2" data-cq="${f_esc(q.id)}" placeholder="${(q.options || []).length ? '选择方案，可在此补充意见' : '人工答复（必答）'}">${f_esc(q.answer || '')}</textarea>
      </fieldset>`;
    }).join('');
    const miss = cm.miss;
    // BUG-20261031-002：同开发形态拆两段——尾区（续跑卡挂载点 / 对照说明 / 按钮区）入静态壳
    // #confirmFormFoot，反馈节点驻留两段之间不随重建
    form.innerHTML = `
      ${d.background ? `<p class="confirm-background">背景：${f_esc(d.background)}</p>` : ''}
      <p class="confirm-counts">问题 ${d.total} 项 · 已答 ${d.answered} · 必答未答 ${miss}${cm.confirmed ? ' · 已确认，答案续跑中' : ''}</p>
      ${qs}
      <label class="field">处理说明（保持挂起时记录）
        <textarea id="confirmNote" rows="2" placeholder="可留空">${f_esc(d.keepNote || '')}</textarea>
      </label>`;
    f_$('#confirmFormFoot').innerHTML = `
      <div id="confirmResumeCard"></div>
      ${resolved ? '' : '<p class="muted small confirm-btn-guide">保持挂起＝暂不处理，说明留档，队列保持暂停 · 保存草稿＝暂存作答，不确认不续跑 · 确认并继续＝答案回传当前条目继续分析，未决问题清零才处理下一条</p>'}
      <!-- BUG-20261204-008 尾区六按钮复用 .btn.small 小号规范（12px / 4px 10px）：一行放不下时
           由样式层的整颗换行与文字锁单行接住，文案与行为零改动 -->
      <footer class="modal-foot">
        <button type="button" class="btn small" id="confirmCopyQuestionsBtn" title="复制标题、背景、问题和当前答复，贴到 Agent 中分析">复制问题与背景</button>
        <button type="button" class="btn small" id="confirmLoadAnswersBtn" title="加载答案：读取问题文件 confirm-answers.md，把各题答复回填到输入框（只改显示不落盘，保存草稿或确认并继续后才生效）">加载答案</button>
        <button type="button" class="btn small" id="confirmPanelCancel">关闭</button>
        <button type="button" class="btn small" id="confirmKeepBtn"${controls.actionDisabled ? ' disabled' : ''} title="保持挂起：暂不处理，处理说明留档，现场与队列暂停保留，稍后再来" aria-label="保持挂起：暂不处理，处理说明留档，现场与队列暂停保留，稍后再来">保持挂起</button>
        <button type="button" class="btn small" id="confirmDraftBtn"${controls.actionDisabled ? ' disabled' : ''} title="保存草稿：暂存当前作答，不确认不续跑，稍后可继续作答" aria-label="保存草稿：暂存当前作答，不确认不续跑，稍后可继续作答">保存草稿</button>
        <button type="button" class="btn small primary" id="confirmContinueBtn"${controls.actionDisabled ? ' disabled' : ''} title="确认并继续：答案回传当前条目继续分析；必答项全部作答才能确认" aria-label="确认并继续：答案回传当前条目继续分析；必答项全部作答才能确认">${resolved ? '已确认续跑' : '确认并继续'}</button>
      </footer>`;
    f_bindConfirmFormActions(d);
    f_renderConfirmResumeCard(d);
  }
}

// 确认范围摘要（提交前展示实际将提交的文件）：本单可归属 N + 归属待确认已计入 M；
// 归属待确认逐项选择后即时更新，未处理完提示须补选。
// BUG-20261031-002：摘要节点随尾区渲染进 #confirmFormFoot，改按全局 id 查找（id 全页唯一）。
function f_updateConfirmScopeSummary(d) { const i_el = f_$('#confirmScopeSummary'); if (!i_el) return; const m = f_applicationActions().app.confirmScopeModel(d); i_el.textContent = m.text; const hint = f_$('#confirmForm #confirmUnresolved'); if (hint) { hint.textContent = m.hint || ''; hint.classList.toggle('hidden', !m.unresolved); } }

// 面板动作绑定（归属选择 / 差异查看与重试 / 错误复制 / 保持挂起 / 重新核验 / 保存草稿 / 确认并继续）。
// BUG-20261031-002：表单拆内容区（#confirmForm）与尾区（#confirmFormFoot，动作按钮所在）两个
// 容器，绑定按元素所在容器分别挂接；四个动作开始时先清空上次反馈——提示只反映最近一次动作
// 结果，不出现旧结论滞留误导。
function f_bindConfirmFormActions(d) {
  const form = f_$('#confirmForm');
  const foot = f_$('#confirmFormFoot');
  foot.querySelector('#confirmCopyQuestionsBtn')?.addEventListener('click', () => {
    const answers = new Map([...form.querySelectorAll('[data-cq]')].map((field) => [field.dataset.cq, field.value]));
    const questions = (d.questions || []).map((question) => f_questionCopySection(question, answers.get(question.id)));
    // REQ-20261203-004：分析面板复制在原固定格式末尾追加「直接写入问题文件」指令（问题文件绝对
    // 路径与书写格式），Agent 把答复写进文件、人工在面板点「加载答案」读取；原格式内容与取值口径不变。
    const tail = d.answerFile ? [
      '请把每个问题的答复直接写入问题文件（Agent 直接写入，无需人工抄回面板）：',
      `问题文件（绝对路径）：${d.answerFile}`,
      // BUG-20261222-009：行内写明两栏字数上限（与 confirm-store 保存校验同口径，两栏同为 400 字，
      // 无需归属引导）——Agent 按提示词作答时即可预判字数，不再等保存才被拦；保持单行、保持本行
      // 为提示词全文最后一行（REQ-20261203-004 SC-AF-07 契约不变）。
      '书写格式：每题一节，以「## 问题ID」为标题，其下「答复：」一行（≤400 字），必要时加「补充说明：」一行（≤400 字）。',
    ].join('\n') : null;
    return f_copyPanelQuestions(f_$('#confirmPanelTitle').textContent, d.background, questions, tail);
  });
  // REQ-20261203-004 加载答案：读问题文件回填各题输入框（动作实现在 confirms 交互 action，View 只触发）
  foot.querySelector('#confirmLoadAnswersBtn')?.addEventListener('click', () => f_applicationActions().confirms.confirmLoadAnswersAction(d));
  foot.querySelector('#confirmPanelCancel')?.addEventListener('click', () => f_applicationActions().app.closeConfirmPanel());
  foot.querySelector('#confirmKeepBtn')?.addEventListener('click', () => { f_confirmPanelMsg(''); f_applicationActions().confirms.confirmKeepAction(d); });
  // BUG-20261128-006 解除挂起（仅提交挂起面板渲染该按钮；分析面板没有此节点，绑定自然落空）
  foot.querySelector('#confirmCancelBtn')?.addEventListener('click', () => { f_confirmPanelMsg(''); f_applicationActions().confirms.confirmCancelAction(d); });
  // REQ-20261220-004：退回修改（受保护挂起的人工处置）——按钮先展开原因填写区，确认退回走
  // confirmReturnAction（原因必填由动作层校验，空原因就地提示不发请求）。
  foot.querySelector('#confirmReturnBtn')?.addEventListener('click', () => {
    f_confirmPanelMsg('');
    document.getElementById('confirmReturnBlock')?.classList.toggle('hidden');
  });
  foot.querySelector('#confirmReturnSubmitBtn')?.addEventListener('click', () => { f_confirmPanelMsg(''); f_applicationActions().confirms.confirmReturnAction(d); });
  foot.querySelector('#confirmVerifyBtn')?.addEventListener('click', () => { f_confirmPanelMsg(''); f_verifyConfirmItem(d.itemId, null).then(() => {}); });
  foot.querySelector('#confirmDraftBtn')?.addEventListener('click', () => { f_confirmPanelMsg(''); f_applicationActions().confirms.confirmDraftAction(d); });
  foot.querySelector('#confirmContinueBtn')?.addEventListener('click', () => { f_confirmPanelMsg(''); f_applicationActions().confirms.confirmContinueAction(d); });
  form.querySelector('#confirmCopyErrBtn')?.addEventListener('click', async () => {
    const text = d.error?.full;
    if (!text) return;
    try {
      // 能力探测仍看真实全局；写入经 ATBActions 剪贴板域（REQ-20261208-005）
      if (navigator.clipboard?.writeText) await window.ATBActions.clipboard.writeText(text);
      else {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      f_toast('已复制完整 Git 错误（原始输出保留用于诊断）');
    } catch {
      f_toast('复制失败：浏览器未授予剪贴板权限（可手动选中展开区复制）', true);
    }
  });
  // 归属待确认：计入 / 排除显式选择（不整页重渲染，处理说明等输入保留）
  for (const sel of form.querySelectorAll('[data-confirm-attr]')) {
    sel.addEventListener('change', () => {
      f_applicationActions().app.setConfirmAttribution(sel.dataset.confirmAttr, sel.value);
      f_updateConfirmScopeSummary(d);
    });
  }
  for (const btn of form.querySelectorAll('[data-confirm-batch]')) {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      const selection = f_applicationActions().app.batchConfirmAttribution(d, btn.dataset.confirmBatch);
      if (!selection) return;
      for (const sel of form.querySelectorAll('[data-confirm-attr]')) { if (selection.paths.includes(sel.dataset.confirmAttr)) sel.value = selection.value; }
      f_updateConfirmScopeSummary(d);
    });
  }
  for (const btn of form.querySelectorAll('[data-confirm-diff]')) {
    btn.addEventListener('click', () => f_loadConfirmDiff(d.itemId, btn.dataset.confirmDiff));
  }
}

// BUG-20261031-002：面板内任何输入即清空上次动作反馈——提示只反映最近一次动作结果，
// 不出现「必答已齐」等旧结论滞留而用户已改动作答的误导。监听一次性绑在静态壳容器上，
// 不随表单 innerHTML 重建重复绑定；反馈节点缺失（防御）与已空时不重复写。
function f_bindConfirmMsgClearOnInput() {
  for (const root of [f_$('#confirmForm'), f_$('#confirmFormFoot')]) {
    root.addEventListener('input', () => {
      const msg = f_$('#confirmPanelMsg');
      if (msg && msg.textContent) f_confirmPanelMsg('');
    });
  }
}

// 差异查看（BUG-20260915-003）：读取失败显示明确错误 + 重试，不冒充无差异；
// 空差异只表示工作区与 Git 基线一致（如已补交入库）。
// REQ-20260916-006：成功路径交给语义渲染层（行级着色 / 行号 / 上下文折叠 / 统一并排 /
// 字符级高亮）；渲染层缺失时回退纯文本 <pre>（优雅降级，加载 / 失败 / 重试语义不变）。
async function f_loadConfirmDiff(itemId, p) { const box = f_$('#confirmForm #confirmDiffBox'); if (!box) return; box.innerHTML = '<p class="muted small">正在读取差异…</p>'; return f_applicationActions().app.loadConfirmDiff(itemId, p, (result) => { if (result.phase === 'error') { box.innerHTML = `<p class="edit-error-text">差异读取失败：${f_esc(result.error)}（读取失败不冒充无差异）</p><button type="button" class="btn small" id="confirmDiffRetry">重试</button>`; box.querySelector('#confirmDiffRetry')?.addEventListener('click', () => f_loadConfirmDiff(itemId, p)); return; } if (window.ATBDiffView?.mount) { window.ATBDiffView.mount(box, { path: p, diff: result.diff }); return; } box.innerHTML = `<details open class="confirm-diff"><summary>${f_esc(p)}（工作区 vs Git 基线）</summary><pre>${f_esc(result.diff || '（与 HEAD 一致：无差异——可能已补交入库）')}</pre></details>`; }); }

// 分析草稿：收集选项 + 文本（文本优先；选了方案又有补充意见时合并），保存不解除阻塞
function f_collectAnalysisAnswers() {
  const form = f_$('#confirmForm');
  const inputs = [...form.querySelectorAll('textarea[data-cq]')].map(ta => ({
    q: ta.dataset.cq, text: ta.value,
    picked: form.querySelector(`input[name="cq-${CSS.escape(ta.dataset.cq)}"]:checked`)?.value || ''
  }));
  return window.ATBActions.confirms.normalizeAnalysisAnswers(inputs);
}

function f_setConfirmButtonsDisabled(disabled) {
  // REQ-20261220-004：退回修改两键（展开 / 确认退回）随动作在途态一并禁用。
  for (const sel of ['#confirmCancelBtn', '#confirmKeepBtn', '#confirmVerifyBtn', '#confirmDraftBtn', '#confirmContinueBtn', '#confirmReturnBtn', '#confirmReturnSubmitBtn']) {
    const i_el = f_$(sel);
    if (i_el) i_el.disabled = disabled;
  }
}

// BUG-20261128-006「解除挂起」按钮在途态：请求进行中禁用并显示「正在解除…」；结束后恢复文字——
// 记录已作废（done）时保持停用（面板内已无可操作对象），失败时恢复可用以便重试。
function f_setConfirmCancelBusy(busy, done = false) {
  const btn = f_$('#confirmCancelBtn');
  if (!btn) return;
  btn.textContent = busy ? '正在解除…' : '解除挂起';
  btn.disabled = busy || done;
}

/* ---------- BUG-20260920-003 分析确认续跑提示词（确认成功自动复制一次 + 面板常驻引导卡） ----------
   人工确认分析成功且当前条目已进入续跑队列后，自动复制当前项目、当前分析批次的完整主调度
   提示词（/api/refine/current?batchId= 与批量完善面板「提示词」页签同一事实源：沿用现有
   生成口径与归一展示，不另拼简化指令、不创建新批次），并在确认面板常驻「去 AI Agent 粘贴
   发送」引导。区分「已进入续跑队列」与「Agent 已开始执行」；仅确认动作触发这一次自动复制，
   普通轮询 / 刷新 / 重开已确认面板不自动覆盖剪贴板（重开只提供显式复制入口）。 ---------- */


// 续跑提示词卡（分析确认面板内，确认成功后常驻）：状态取 state.confirms.resume；
// 已确认但无状态（页面重载 / 重开面板）渲染显式复制入口。只更新卡容器，不打断作答输入。
function f_renderConfirmResumeCard(d, busy = !!state.confirms.resumeBusy) {
  const model = f_applicationActions().app.confirmResumeModel(d);
  if (!model) return;
  const box = f_$('#confirmResumeCard'); // BUG-20261031-002：卡挂载点随尾区渲染进 #confirmFormFoot，按全局 id 查找
  if (!box) return;
  const { st, meta } = model;
  if (!model.visible) { box.innerHTML = ''; return; }
  const agentNote = '<p class="muted small">「已进入续跑队列」不等于 Agent 已开始执行：提示词需人工到 AI Agent 会话粘贴发送后，续跑才继续。</p>';
  let body = '';
  if (!st) {
    body = `
      <p class="cr-line">已确认并加入续跑队列。续跑提示词需人工复制：重开面板不会自动复制。</p>
      <p class="cr-meta">${f_esc(meta)}</p>
      ${agentNote}
      <div class="dep-toolbar">
        <button type="button" class="btn" id="confirmResumeCopy"${busy ? ' disabled' : ''} title="复制当前分析任务的续跑提示词（不新建任务、不重复确认）：需人工到 AI Agent 会话粘贴发送">复制续跑提示词</button>
      </div>`;
  } else if (model.fetching) {
    body = `
      <p class="cr-line">已确认并加入续跑队列，正在获取并自动复制续跑提示词…（仅本次确认自动复制一次；轮询 / 刷新不会覆盖剪贴板）</p>
      <p class="cr-meta">${f_esc(meta)}</p>
      ${agentNote}`;
  } else if (model.copyResult) {
    const ok = model.copied;
    body = `
      <p class="cr-line ${ok ? 'ok' : 'bad'}">${ok
        ? '✓ 已确认并加入续跑队列。续跑提示词已复制，请到当前项目的 AI Agent 调度会话粘贴并发送，继续当前条目分析。'
        : '已确认并加入续跑队列，但续跑提示词复制失败：请手动选中下方提示词复制，或点「重新复制」（不会重复确认、不回滚答案、不新建任务）'}</p>
      <p class="cr-meta">${f_esc(meta)}</p>
      ${agentNote}
      <div class="dep-toolbar">
        <span class="muted small">续跑提示词（当前分析任务，完整文本可选中手动复制）：</span>
        <button type="button" class="btn" id="confirmResumeRecopy"${busy ? ' disabled' : ''} title="重试复制同一份续跑提示词：不会重复确认、不创建新任务、不丢失答案">重新复制</button>
      </div>
      <pre id="confirmResumePrompt" class="batch-prompt" tabindex="0">${f_esc(st.prompt || '')}</pre>`;
  } else {
    // fetch-failed | empty：不复制空文本、不显示复制成功；保留已确认与排队结果，给重新获取
    const line = model.empty
      ? '当前分析任务的提示词为空：不复制空文本、不显示复制成功。已确认与排队结果保留，可点「重新获取」。'
      : `续跑提示词获取失败：${st.error || '未知原因'}。已确认与排队结果保留（不会重复确认），可点「重新获取」。`;
    body = `
      <p class="cr-line bad">${f_esc(line)}</p>
      <p class="cr-meta">${f_esc(meta)}</p>
      ${agentNote}
      <div class="dep-toolbar">
        <button type="button" class="btn" id="confirmResumeRefetch"${busy ? ' disabled' : ''} title="重新获取当前分析任务提示词并尝试复制：不会重复确认、不新建任务">重新获取</button>
      </div>`;
  }
  box.innerHTML = `<div class="confirm-resume" data-status="${st ? f_esc(st.status) : 'manual'}">${body}</div>`;
  box.querySelector('#confirmResumeRecopy')?.addEventListener('click', () => f_applicationActions().confirms.recopyResumePrompt(d));
  box.querySelector('#confirmResumeRefetch')?.addEventListener('click', () => f_applicationActions().confirms.fetchAndCopyResumePrompt(d, d.batchId || null));
  box.querySelector('#confirmResumeCopy')?.addEventListener('click', () => f_applicationActions().confirms.fetchAndCopyResumePrompt(d, d.batchId || null));
}

// 只更新控件，不重建列表行（对齐批量接受的同步策略）；
// notify=true（轮询路径）时失效剔除给 toast，用户主动操作传 false 不打扰
function f_syncImpl(notify = true) {
  const { m } = f_applicationActions().app.pruneImplSelection(notify);
  for (const check of document.querySelectorAll('[data-impl-id]')) {
    check.checked = m.selected.has(check.dataset.implId);
    check.disabled = f_applicationActions().app.anyBatchPending(); // REQ-20260908-027：批量进行中复选框防误触；勾选不再加行级边框
  }
  f_syncAcceptance(); // 选择工具条按当前档收窄（REQ-20260908-027）
}

// 只更新控件，不重建列表行（对齐 syncImpl 的同步策略）；
// notify=true（轮询路径）时失效剔除给 toast，用户主动操作传 false 不打扰
function f_syncPlan(notify = true) {
  const { m } = f_applicationActions().app.prunePlanSelection(notify);
  for (const check of document.querySelectorAll('[data-plan-id]')) {
    check.checked = m.selected.has(check.dataset.planId);
    check.disabled = m.pending || state.reject.pending; // REQ-20260908-027：移入计划/驳回进行中防误触；勾选不再加行级边框
  }
  f_syncAcceptance(); // 选择工具条按当前档收窄（REQ-20260908-027）
}

// REQ-20260909-002：「清空选择」入口移除——清除选择统一用「全不选」图标按钮（REQ-20260910-026
// 起去文字仅图标，aria-label=全不选；BUG-20260910-019 起图标为内联 SVG 空方框；deselectOperable，仅清当前档）。
// BUG-20260909-006：列表「进入批量开发」入口与勾选范围推送链路整体移除——批量开发入口唯一收敛
// 任务模块（gotoRuns('develop')），口径唯一化为已计划队列（最旧优先、运行中新置计划自动进入队列）。

/* ---------- 需求完善入口（REQ-20260907-003）：REQ-20260908-027 起选择工具条不再设「批量完善」按钮
   （REQ-20260908-020 起批量完善面向已接受未完善单、与勾选无关）——入口收敛为任务模块
   「批量完善」面板与已接受行/详情页完善徽标（gotoRuns('refine')，见 refineBadgeHtml 绑定）。 ---------- */

/* ---------- 抽屉 ---------- */

function f_drawerOverlayMode() {
  return window.matchMedia ? window.matchMedia('(max-width: 1020px)').matches : true;
}

// 详情空态：宽屏常驻右栏显示引导；窄屏由 has-item 控制滑出，空态不覆盖列表
function f_renderDrawerEmpty() {
  const drawer = f_$('#drawer');
  if (drawer) drawer.innerHTML = '<div class="drawer-empty muted">选择左侧列表中的条目查看详情</div>';
}

function f_drawerActionsNoticeHtml(it) {
  const im = f_applicationActions().app.itemPresentation(it);
  switch (im.actionLayout) {
    case 'accepted':
      return `<div class="notice info">未入计划。可点「移入计划」排入开发计划（开发启动后最旧优先处理），或在您使用的 Agent 会话运行 <code>/dev ${f_esc(it.id)}</code> 让 Agent 直接认领。</div>`;
    case 'planned': {
      return `<div class="notice info">已排入开发计划，开发启动后最旧优先自动处理；未进入开发中前可「移出计划」退回已接受。</div>`;
    }
    default:
      return '';
  }
}

function f_drawerActionsButtonHtml(it) {
  const im = f_applicationActions().app.itemPresentation(it);
  switch (im.actionLayout) {
    case 'submitted':
      return `<button class="btn primary" data-act="accepted">✓ 接受</button>
        <button class="btn" data-rename-id="${f_esc(it.id)}" aria-label="编辑 ${f_esc(it.id)} 标题与描述" title="编辑标题与描述（仅待接受）">✎ 修改</button>
        <button class="btn danger" data-delete-id="${f_esc(it.id)}" aria-label="删除 ${f_esc(it.id)}" title="删除（仅待接受，移除整个条目目录且不可恢复）"${window.ATBActions.items.deleteBusyOf(it.id) ? ' disabled title="删除进行中"' : ''}>🗑 删除</button>`;
    case 'accepted': {
      const refining = im.refining;
      return `<button class="btn" data-act="planned" data-label="移入计划">➤ 移入计划</button>
        <button class="btn warn" data-act="submitted" data-label="驳回接受（退回待接受）"${refining ? ' disabled title="完善中，待本轮 AI 分析结束后再驳回"' : ''}>↩ 驳回接受</button>`;
    }
    case 'planned':
      return `<button class="btn warn" data-act="accepted" data-label="移出计划（退回已接受）">↩ 移出计划</button>`;
    case 'merged':
      // REQ-20261215-003 SPEC-13：已合入条目的操作入口随状态归位——强制收尾、退回已计划 /
      // 退回已接受、交回分析、重新认领等开发中专属操作一律不渲染，只留「取消合入」与查看类
      // 入口（提交状态、代码检视、最近报告由上方既有渲染按 commitVisible / merged 提供，SPEC-12）。
      // REQ-20261211-007：需求单在「取消合入」右侧保留「增加特性开关」——为原需求一键创建
      // 特性开关需求单（开关默认关闭、用户自行启用内测、启用时实验室特性免责）；忙态（创建中）
      // 随抽屉重建保持禁用，防重复创建；Bug 单不进本分支。
      {
        const flagBusy = f_flagAddPending === it.id;
        return `<button class="btn danger" data-cancel-merge title="放弃本次合入：新提一个回退该条目全部提交的需求单，并新建一个复制原条目内容的需求单">取消合入</button>${im.isRequirement
          ? `<button class="btn" data-flag-add${flagBusy ? ' disabled title="创建中…"' : ' title="为该需求创建一个「增加特性开关」需求单：开关默认关闭，用户在应用内自行启用进行内测，启用时提示实验室特性（不承诺长期演进）"'}>增加特性开关</button>`
          : ''}`;
      }
    case 'in-progress': {
      const holding = im.holding;
      // REQ-20261204-005：已上报条目（开发中且已上报，含未合入——REQ-20261215-003 起这就是
      // 开发中栏的常态）追加「退回已接受（交回分析）」，与「退回已计划」同样式（warn）并列在
      // 其右侧；待人工决策中两个「↩」按钮同禁用 + tooltip。开发中未上报条目不渲染新按钮。
      // REQ-20261210-002：已上报条目整体移除「✓ 确认完成」（完成改由发布流程自动处理，终端
      // 与状态接口同口径拦截）；已合入（merged）条目连退回按钮一并移除，只留「取消合入」
      // （见 merged 分支）；未合入条目保留两个退回入口（REQ-20261204-005 现状不变）。
      if (it.agentCompletedAt) {
        return `<button class="btn warn" data-act="planned" data-label="退回已计划"${holding ? ' disabled title="待人工决策中，请在『待人工确认』补齐决策后复工"' : ''}>↩ 退回已计划</button>
        <button class="btn warn" data-act="accepted" data-label="退回已接受（交回分析）" data-return-accepted="1"${holding ? ' disabled title="待人工决策中，请在『待人工确认』补齐决策后复工"' : ''}>↩ 退回已接受（交回分析）</button>`;
      }
      return `<button class="btn primary" data-act="done">✓ 确认完成</button>
        <button class="btn warn" data-act="planned" data-label="退回已计划"${holding ? ' disabled title="待人工决策中，请在『待人工确认』补齐决策后复工"' : ''}>↩ 退回已计划</button>`;
    }
    case 'done':
      // REQ-20261210-012：驳回完成随 done → in-progress 边移除；已完成条目唯一的状态出口是
      // 「取消发布」（与取消合入同构：新建回退单 + 复制单，原条目保持已完成），警示色样式。
      return `<button class="btn warn" data-cancel-publish title="取消发布：新提一个回退该条目已发布提交的需求单，并新建一个复制原条目内容的需求单">取消发布</button>`;
    default:
      return '';
  }
}

function f_renderDrawer() {
  const it = state.drawer.item;
  if (!it) return;
  const im = f_applicationActions().app.itemPresentation(it);
  f_closeDocCtxMenu(); // BUG-20261204-009 恢复：抽屉重渲染即收起右键菜单（菜单引用的 DOM 已重建，REQ-20260909-014）
  const drawer = f_$('#drawer');
  // REQ-20261107-001 重建保位：提交状态轮询等会整抽屉重建——同条目重建时记录用户当前
  // 滚动位置并在重建后恢复，不把视图拽回顶部（页面跳动）；按条目判定（页签切换不经
  // renderDrawer，实时滚动即当前页签的正确位置）；换条目归零（新上下文）
  const prevBody = drawer.querySelector('.drawer-body');
  const sameItemRebuild = Boolean(prevBody) && f_renderDrawer.prevItemId === state.drawer.id;
  const restoreScroll = sameItemRebuild ? prevBody.scrollTop : 0;
  f_renderDrawer.prevItemId = state.drawer.id;
  // REQ-20261124-004 起检视报告摘要区随基本信息异步装载：重建瞬间的同步恢复会被「摘要区
  // 尚未装载」的短内容钳住（BUG-20261204-005 登记的滚动回弹回归），把待恢复值留给摘要区
  // 装载完成后补一次（f_renderReportSummary 消费）。
  // BUG-20261205-003 SC-05：装载窗口内又发生同条目重建时，正文 scrollTop 已被短内容钳低，
  // 是重建自己的中间态而不是用户新位置——保留在途待恢复值（EXPECT-02：恢复目标只取重建前
  // 用户所在位置）；换条目或新开条目仍归零。
  const flight = f_renderDrawer.flightScroll;
  f_renderDrawer.pendingScroll = sameItemRebuild && flight && flight.id === state.drawer.id && flight.value > restoreScroll
    ? flight.value
    : restoreScroll;
  // 新打开条目时优先看可用工作区；自动重绘保留用户选择。
  if (f_wtDrawerState.id !== state.drawer.id) {
    const available = it.worktree?.valid && it.worktree.state !== 'cleanup-pending';
    f_wtDrawerState.id = state.drawer.id;
    f_wtDrawerState.source = available ? 'worktree' : 'board';
    f_wtDrawerState.notice = available ? 'active' : null;
  }
  const wtViewing = f_wtDrawerState.source === 'worktree';
  // BUG-20261126-004：有效工作区的完整路径只展示一处——顶部提示条（active）已显示路径时
  // 基本信息不再重复；目录已删除、失效或等待清理时不占「工作区」字段，也不提供复制入口。
  // BUG-20261212-001：交回分析停放的提示条同样带完整路径，这类条目的路径固定在提示条展示。
  const wtInfoPath = f_wtUsablePath(it);
  const wtPathAtTop = f_wtDrawerState.id === it.id && (f_wtDrawerState.notice === 'active' || f_wtParkedNoticeApplies(it));
  // REQ-20261218-012：警示工作区状态（停放 / 合回失败 / 清理待处理）的路径只在「工作区状态」
  // 整行一处展示，「工作区」字段让位不渲染；在途独立工作区保持现状。
  const wtStatusWarning = f_wtWarningState(it);
  f_applicationActions().app.normalizeDrawerTab(state.drawer.tab);
  const tab = state.drawer.tab;
  drawer.innerHTML = `
    <header class="drawer-head">
      <div class="card-top">
        ${f_itemIdHtml(it.id, { icon: true })}<!-- REQ-20261124-003：详情顶部复制与需求列表同款图标，下属 Bug 行内仍为文字 -->
        <nav class="tabs drawer-tabs" role="tablist" aria-label="详情分页">
          <button type="button" class="tab drawer-tab${tab === 'info' ? ' active' : ''}" role="tab" aria-selected="${tab === 'info' ? 'true' : 'false'}" data-tab="info">${f_esc(window.ATBActions.items.DOC_LABEL.info)}</button>
          ${window.ATBActions.items.drawerDocTabs(it, { worktree: wtViewing }).map((d) => `<button type="button" class="tab drawer-tab${tab === d ? ' active' : ''}" role="tab" aria-selected="${tab === d ? 'true' : 'false'}" data-tab="${f_esc(d)}">${f_esc(window.ATBActions.items.DOC_LABEL[d] || d)}</button>`).join('')}
        </nav>
        ${it.worktree && it.worktree.state !== 'cleanup-pending' ? `<button type="button" class="btn small" data-wt-switch title="查看该条目独立工作区里的在途内容，尚未合回 ${f_esc(it.worktree.targetBranch || 'dev')}">${wtViewing ? '切回看板目录' : '切换到工作区'}</button>` : ''}
        <button class="icon-btn" id="drawerClose" title="关闭" aria-label="关闭">✕</button>
      </div>
      <div class="drawer-title-row">
        <h2>${f_esc(it.title)}</h2>
        <div class="cr-toolbar-host" data-cr-toolbar-host="1"></div>
      </div>
      ${f_wtNoticeHtml(it)}
      ${it.worktree?.valid && it.worktree.syncConflict ? '<div class="notice warn wt-notice"><span>同步目标分支时遇到 Git 内容冲突</span> <button type="button" class="btn small" data-copy-wt-conflict>复制给 Agent</button></div>' : ''}
    </header>
    <div class="drawer-body">
      <section class="drawer-pane${tab === 'info' ? '' : ' hidden'}" data-pane="info" role="tabpanel" aria-label="基本信息">
      <section class="meta-grid">
        <div><label>状态</label><span class="state s-${it.status}">${window.ATBActions.items.STATE_LABEL[it.status]}</span>${im.accepted ? f_refineBadgeHtml(it) : ''}${it.status === 'merged' && state.board?.fulltestRunning ? '<span class="flag info-flag" data-fulltest-flag title="合回后的全量测试正在运行：结果留痕后本标注消失">全量测试中</span>' : ''}</div> <!-- REQ-20261220-001：已合入条目在全量测试运行中于状态行旁显示临时标注（与完善徽标同级，纯展示） -->
        <div><label>类型</label><span>${im.isRequirement ? '需求' : 'Bug'}</span></div>
        ${it.parent ? `<div><label>归属</label><span class="link" data-goto="${f_esc(it.parent)}">${f_esc(it.parent)}</span></div>` : ''}
        <div><label>认领者</label><span>${f_esc(it.owner || '—')}</span></div>
        ${wtInfoPath && !wtPathAtTop && !wtStatusWarning ? `<div><label>工作区</label><div class="wt-path-row"><span class="wt-path mono" data-wt-path title="${f_esc(wtInfoPath)}">${f_esc(wtInfoPath)}</span>${f_wtCopyButtonHtml('info')}</div></div>` : ''}
        <div><label>创建</label><span>${f_fmtTime(it.createdAt)}</span></div>
        <div><label>更新</label><span>${f_fmtTime(it.updatedAt)}</span></div>
        ${it.lastReport ? `<div><label>最近报告</label><span>${f_fmtTime(it.lastReport.at)}${it.lastReport.framework ? ` · ${it.lastReport.framework}` : ''}</span></div>` : ''}
        ${im.commitVisible // REQ-20260911-009：已上报条目同样展示提交状态；REQ-20261215-003：已合入条目照常保留（SPEC-12）
          ? `<div class="commit-status-cell-wide">${f_commitStatusToggleHtml(it)}</div>` : ''}
        ${f_wtStatusRowHtml(it)} <!-- REQ-20261218-012：警示工作区状态的「工作区状态」整行（取代「工作区」字段），在途 / 无工作区不渲染 -->
        ${(im.isRequirement || it.analysisTestResult) // REQ-20261124-007：网格底部只读整行——需求恒显（无记录为空态），Bug 仅在有记录时显示
          ? `<div class="analysis-test-row"><label>AI 开发前的用例执行情况</label><span class="analysis-test-value${it.analysisTestResult ? '' : ' muted'}">${f_analysisTestResultHtml(it.analysisTestResult)}</span></div>` : ''}
      </section>
      ${im.developing && it.agentCompletedAt // REQ-20260907-005：已完成界面去掉上报待确认提示；REQ-20261215-003：提示只属开发中条目（已合入等待随版本发布，不再提示人工测试）
        ? '<div class="notice ok">⚑ Agent 已上报完成，请人工测试。</div>' // REQ-20261210-011：AI 测试三态提示随功能下线，统一上报文案
        : ''}
      ${f_drawerActionsNoticeHtml(it)}
      <div class="drawer-actions">
        ${f_drawerNavBtn('prev', f_applicationActions().drawerNeighbors().prev)}
        <div class="drawer-actions-center">
          ${(im.developing || im.merged) && it.agentCompletedAt // REQ-20261031-001：测试报告按钮随上报出现；REQ-20261215-003 SPEC-12：已合入条目照常保留（代码检视入口不随状态消失）
            ? `<button type="button" class="btn accent" data-report-gen${reportGenBusy.has(it.id) ? ' disabled' : ''} title="代码检视（生成评审报告：用例统计 + 覆盖率 + 代码变更）">${reportGenBusy.has(it.id) ? '检视中…' : '代码检视'}</button>`
            : ''}
          ${f_drawerActionsButtonHtml(it) || '<span class="muted" style="font-size:12px">—</span>'}
          <span class="drawer-nav-pos">${f_applicationActions().drawerNeighbors().idx + 1} / ${f_applicationActions().drawerNeighbors().total}</span>
        </div>
        ${f_drawerNavBtn('next', f_applicationActions().drawerNeighbors().next)}
      </div>
      ${im.isRequirement && it.bugs && it.bugs.length
        ? `<section>
            <h4 style="margin:4px 0 6px">下属 Bug（${it.bugCount}，未完成 ${it.openBugCount}）</h4>
            <ul class="bug-list">
              ${it.bugs.map((b) => `
                <li class="link" data-goto="${f_esc(b.id)}">
                  <span class="state-dot s-${b.status}"></span>
                  ${f_itemIdHtml(b.id)}
                  <span>${f_esc(b.title)}</span>
                </li>`).join('')}
            </ul>
          </section>`
        : ''}
      ${f_reportSummaryHtml()}
      </section>
      <section class="drawer-pane${tab !== 'info' ? '' : ' hidden'}" data-pane="doc" role="tabpanel" aria-label="文档">
        <article id="docView" class="md"><p class="muted">选择上方文档查看</p></article>
      </section>
    </div>`;

  f_$('#drawerClose').addEventListener('click', (...args) => f_applicationActions().app.closeDrawer(...args)); // 唯一头部关闭出口；窄屏另有 Escape / 遮罩（BUG-20260909-007 移除冗余返回按钮）
  for (const b of drawer.querySelectorAll('[data-nav]')) {
    b.addEventListener('click', () => {
      if (!b.dataset.disabled) f_navDrawer(b.dataset.nav);
    });
  }
  for (const b of drawer.querySelectorAll('[data-goto]')) {
    b.addEventListener('click', () => f_applicationActions().app.openDrawer(b.dataset.goto));
  }
  f_bindCopyIdButtons(drawer);
  f_bindRenameButtons(drawer); // REQ-20260908-011：详情页待接受编辑标题/描述
  f_bindDeleteButtons(drawer); // REQ-20260908-003：详情页待接受删除
  f_bindCommitWidgets(drawer); // BUG-20260910-014：详情页提交号复制与提交状态重试
  for (const b of drawer.querySelectorAll('[data-act]')) {
    b.addEventListener('click', () => f_applicationActions().items.drawerAction(it.id, b.dataset.act, b.dataset.label));
  }
  for (const b of drawer.querySelectorAll('[data-cancel-merge]')) {
    b.addEventListener('click', () => f_openCancelMergeModal(it)); // REQ-20261210-002：取消合入弹窗
  }
  for (const b of drawer.querySelectorAll('[data-flag-add]')) {
    b.addEventListener('click', () => f_createFeatureFlagItem(it)); // REQ-20261211-007：一键创建特性开关需求单
  }
  for (const b of drawer.querySelectorAll('[data-cancel-publish]')) {
    b.addEventListener('click', () => f_openCancelPublishModal(it)); // REQ-20261210-012：取消发布弹窗
  }
  for (const b of drawer.querySelectorAll('.drawer-tab')) {
    b.addEventListener('click', () => f_activateDrawerTab(b.dataset.tab));
  }
  for (const b of drawer.querySelectorAll('[data-goto-refine]')) {
    b.addEventListener('click', () => f_applicationActions().app.gotoRuns('refine'));
  }
  f_bindReportSummary(it);
  f_bindWorktreeWidgets(drawer, it); // REQ-20261125-005：切换 / 复制 / 重试
  // REQ-20261031-001 / REQ-20261124-004：基本信息「代码检视」按钮与摘要区按钮——一键生成测试报告
  //（开发代码变更 + 覆盖率），见 f_generateItemReport。
  f_bindReportGeneration(drawer, it);
  f_syncAcceptance();
  // REQ-20261107-001：覆盖率页签随抽屉重建自装载——提交状态轮询（refreshCommitStatus）等
  // 路径会整体重建抽屉，报告页签不恢复即空白（生成完成 ≤2s 内恰有一次此类重建）；
  // 传入重建前滚动位置，报告为异步渲染，装载完成后恢复（此处先行恢复会被短占位截断）。
  if (state.drawer.tab === 'coverage') f_renderCoveragePane(restoreScroll); // REQ-20261031-001：测试报告两块自装载
  const body = drawer.querySelector('.drawer-body');
  if (body && restoreScroll) body.scrollTop = restoreScroll; // 同步内容即时恢复（异步页签由装载函数补齐）
}

function f_activateDrawerTab(tab) {
  const drawer = f_$('#drawer');
  f_closeDocCtxMenu(); // BUG-20261204-009 恢复：切换页签收起右键菜单（不执行，REQ-20260909-014）
  // REQ-20261107-001：头部工具栏宿主随页签切换清空——仅测试用例页签渲染后由 case-ref 增强层
  // 在解析落定时回填，切走即消失，不残留旧工具栏
  drawer.querySelector('[data-cr-toolbar-host]')?.replaceChildren();
  const it = state.drawer.item;
  tab = f_applicationActions().app.normalizeDrawerTab(tab);
  window.ATBActions.board.saveViewSnapshot({ state }); // REQ-20260910-001：详情页签进入快照（失效页签已按回落值落盘）
  for (const b of drawer.querySelectorAll('.drawer-tab')) {
    const on = b.dataset.tab === tab;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  }
  const paneKey = tab === 'info' || tab === 'disc' ? tab : 'doc';
  for (const p of drawer.querySelectorAll('.drawer-pane')) p.classList.toggle('hidden', p.dataset.pane !== paneKey);
  if (paneKey !== 'doc') return;
  const view = f_$('#docView');
  if (!view) return;
  if (tab === 'ui-demo') drawer.doc = null; // REQ-20261107-003：演示不走文档缓存位，避免残留旧文档键
  const result = f_applicationActions().app.drawerDocument(tab);
  if (result.phase === 'absent') {
    // REQ-20261107-001：测试用例页签缺 test-cases.md 时给明确空态，不用占位提示
    if (tab === 'test-report.md') {
      view.innerHTML = '<p class="muted">尚无自测报告</p>';
      return;
    }
    view.innerHTML = tab === 'cases' ? '<p class="muted" data-cases-empty="1">暂无测试用例文档</p>' : '<p class="muted">尚未创建，开发阶段补充。</p>';
    return;
  }
  if (result.phase === 'unchanged') return;
  if (result.phase === 'cached') {
    view.innerHTML = result.content;
    window.ATBDocView.linkupDocDemo({ state, toast: f_toast }, view, state.drawer.id);
    window.ATBDocView.linkupDocImages({ state }, view, state.drawer.id); // REQ-20260909-009：回填内容重新接管相对截图
    globalThis.ATBMdRich?.enhance(view);
    return;
  }
  view.innerHTML = '<p class="muted">加载中…</p>';
  // REQ-20261107-003：界面演示页签走内嵌装载（预检 → 三态视图）；REQ-20261107-001：测试
  // 覆盖率页签自装载（报告展示/空态 + 头部生成工具栏）；其余文档页签走文档读取
  if (tab === 'ui-demo') f_applicationActions().items.loadUiDemoFrame();
  else if (tab === 'coverage') f_renderCoveragePane();
  else f_applicationActions().items.loadDoc(tab, false);
}


/* ---------- 开源许可页签展示层警示（REQ-20260909-015） ----------
   licenses.md 表格按 License 列（表头含 license / 许可）逐行标注：禁用名单（GPL / LGPL / AGPL / SSPL 等
   强传染许可）行尾红标「禁止引入，请替换」；白名单（MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC /
   0BSD / Unlicense）无警示；白名单外未知 / 待裁定许可（如 MPL-2.0）黄标「待确认」。纯展示层提示，不做
   合规硬校验、不阻塞阅读；无 License 列的表格整表跳过，不误标。 */

function f_decorateLicensesDoc(view) {
  if (!view) return;
  for (const table of view.querySelectorAll('table')) {
    const rows = [...table.querySelectorAll('tr')];
    if (!rows.length) continue;
    const heads = [...rows[0].querySelectorAll('th')].map((th) => th.textContent.trim());
    const licCol = heads.findIndex((h) => /licen[cs]e|许可/i.test(h));
    if (licCol < 0) continue;
    for (const tr of rows.slice(1)) {
      const cells = [...tr.querySelectorAll('td')];
      const licCell = cells[licCol];
      const assessment = f_applicationActions().app.licenseAssessment(licCell?.textContent);
      if (!assessment) continue;
      const { cls, text } = assessment;
      const flag = document.createElement('span');
      flag.className = cls;
      flag.textContent = text;
      (cells[cells.length - 1] || licCell).appendChild(flag);
    }
  }
}

// 渲染后标注：#docView 顶层元素与块按序 1:1 配对写 data-doc-*。一旦失准立即停止——失准区域
// 右键不弹菜单（宁缺勿错，绝不给错行号）。lineOffset（BUG-20261204-009）：cases 页签渲染前
// 剥除文档首个一级标题（f_stripCasesDocTitle，REQ-20261107-001）后块行号整体前移，须把剥掉的
// 前缀行数补回——右键引用的行号必须等于源文件里的物理行号，剥标题只影响展示不影响行号语义。
function f_annotateDocLines(view, md, lineOffset = 0) {
  if (!view) return;
  const blocks = window.ATBActions.items.parseDocBlocks(md);
  const tops = [...view.children];
  let bi = 0;
  for (const i_el of tops) {
    if (bi >= blocks.length) break;
    if (!window.ATBActions.items.docBlockMatches(i_el.textContent, blocks[bi].text)) break;
    i_el.dataset.docStart = String(blocks[bi].start + lineOffset);
    i_el.dataset.docEnd = String(blocks[bi].end + lineOffset);
    i_el.dataset.docKind = blocks[bi].kind;
    bi++;
  }
}

// REQ-20261124-005：需求说明 / 设计文档「待确认」高亮的源解析计划——返回整块待确认的块下标
// 集合（full）与列表项级待确认映射（items：块下标 → 顶层 li 序号集合）。三类来源：
// 1) 标题恰为「待确认」/「待确认事项」：标题及其所属正文高亮，遇同级或更高层级标题结束；
// 2) 「待确认：」标签独占一段：标签必高亮，下一块是列表时一并高亮；
// 3) 段落 / 列表条目以「待确认：」或「待确认:」开头（容忍既有加粗前缀写法）：仅该项高亮。
// 围栏代码块与不以标记开头的普通提及（含解释文字）不命中，保持既有样式。
function f_docPendingPlan(blocks) {
  const full = new Set();
  const items = new Map();
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.kind === 'heading') {
      const h = /^(#{1,6})\s+(.+?)\s*$/.exec(b.text);
      const title = h ? h[2].replace(/\s+#+\s*$/, '') : '';
      if (title === '待确认' || title === '待确认事项') {
        const level = h[1].length;
        full.add(i);
        for (let j = i + 1; j < blocks.length; j++) {
          const nh = blocks[j].kind === 'heading' ? /^(#{1,6})\s/.exec(blocks[j].text) : null;
          if (nh && nh[1].length <= level) break; // 同级或更高层级标题：小节高亮到此为止
          full.add(j);
        }
        continue;
      }
    }
    if (b.kind === 'para') {
      const t = b.text.trim();
      const bare = /^\*\*.*\*\*$/.test(t) ? t.slice(2, -2).trim() : t;
      if (/^待确认[：:]$/.test(bare)) {
        full.add(i); // SPEC-01：独占一段的标签本身高亮
        if (blocks[i + 1]?.kind === 'list') full.add(i + 1); // 下一块是列表：标签与紧邻列表一并
        continue;
      }
      if (/^\s*(?:\*\*)?\s*待确认[：:]/.test(b.text)) full.add(i); // SPEC-02：显式前缀开头的段落
      continue;
    }
    if (b.kind === 'list' && !full.has(i)) {
      const marks = new Set();
      let idx = -1;
      for (const line of b.text.split('\n')) {
        const m = /^(?:[-*+]|\d+[.)])\s+(.*)$/.exec(line);
        if (!m) continue; // 续行 / 嵌套行归当前项，不新开序号
        idx++;
        if (/^\s*(?:\*\*)?\s*待确认[：:]/.test(m[1])) marks.add(idx);
      }
      if (marks.size) items.set(i, marks);
    }
  }
  return { full, items };
}

// REQ-20261124-005：把待确认计划落到已渲染文档——按 data-doc-start（f_annotateDocLines 的 1:1
// 配对结果）定位块元素：整块待确认在原块挂 doc-pending，仅部分条目待确认的列表逐 li 挂。
// 不改 DOM 结构（列表保持一个元素、链接与加粗等格式原样保留）；未配对区域不标注（宁缺勿错）。
function f_decorateDocPending(view, md) {
  if (!view) return;
  const blocks = window.ATBActions.items.parseDocBlocks(md);
  const plan = f_docPendingPlan(blocks);
  if (!plan.full.size && !plan.items.size) return; // 无标记：整篇保持普通正文
  const indexOfStart = new Map(blocks.map((b, i) => [b.start, i]));
  for (const el of view.children) {
    const bi = indexOfStart.get(Number(el.dataset.docStart));
    if (bi == null) continue;
    if (plan.full.has(bi)) { el.classList.add('doc-pending'); continue; }
    const marks = plan.items.get(bi);
    if (!marks) continue;
    [...el.children].forEach((li, idx) => { if (marks.has(idx)) li.classList.add('doc-pending'); });
  }
}

// 选文节点 → 所在已标注块元素（选区端点常是文本节点，需上溯其元素）
function f_docBlockElFromNode(node, view) {
  const i_el = node && node.nodeType === 3 ? node.parentElement : node;
  if (!i_el || !i_el.closest || !view.contains(i_el)) return null;
  return i_el.closest('[data-doc-start]');
}

// 选区 → 源行映射：两端都落在已标注块内才可用；单块段落/代码内精确到行，跨块/富文本取覆盖范围
function f_resolveDocSelection(sel, view) {
  if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
  const range = sel.getRangeAt(0);
  const sEl = f_docBlockElFromNode(range.startContainer, view);
  const eEl = f_docBlockElFromNode(range.endContainer, view);
  if (!sEl || !eEl) return null; // 选区越出文档区或落在未标注内容：交回落点模式
  const text = sel.toString();
  if (!text.trim()) return null;
  const kind = sEl.dataset.docKind;
  if (sEl === eEl && (kind === 'para' || kind === 'fence')) {
    const before = range.cloneRange();
    before.selectNodeContents(sEl);
    before.setEnd(range.startContainer, range.startOffset);
    const rest = range.cloneRange();
    rest.selectNodeContents(sEl);
    rest.setStart(range.endContainer, range.endOffset);
    // BUG-20261204-009：跨源行的段落渲染后合并为单行，行数换算探不到末行；
    // 选区取到块末即覆盖源文件的块末行，显式告诉换算方（SC-08 口径）
    return { ...window.ATBActions.items.docSelLines(Number(sEl.dataset.docStart), Number(sEl.dataset.docEnd), kind, before.toString(), text, rest.toString().length === 0), text };
  }
  return { // 跨块或列表/表格等富文本：可确定的行范围（整块覆盖）
    start: Math.min(Number(sEl.dataset.docStart), Number(eEl.dataset.docStart)),
    end: Math.max(Number(sEl.dataset.docEnd), Number(eEl.dataset.docEnd)),
    text,
  };
}

// BUG-20261204-009 恢复：文档右键「💬 讨论」引用菜单整链（REQ-20260914-004 / REQ-20260909-014）。
// REQ-20261201-005（3d417870）删讨论模块时误删其中 action 段与样式、BUG-20261204-005（773f78ea）
// 又把此处残留的菜单渲染与监听清理；本单按删除前实现恢复整链——引用是复制给 Agent 会话的一段
// 文字，不依赖看板内讨论模块。块标注机制（parseDocBlocks / docBlockMatches / doc-pending）共用。
let docCtxMenuEl = null;      // 菜单浮层单例
let docCtxMenuInfo = null;    // 打开时的引用快照（点击时使用，防点击清除文档选区丢内容）
let docCtxMenuCleanup = null; // 打开期间注册的临时监听清理函数

function f_closeDocCtxMenu() {
  if (docCtxMenuCleanup) { docCtxMenuCleanup(); docCtxMenuCleanup = null; }
  docCtxMenuEl?.remove();
  docCtxMenuEl = null;
  docCtxMenuInfo = null;
}

function f_openDocCtxMenu(x, y, info) {
  // 单例：再次右键先关旧菜单，位置跟随更新
  f_closeDocCtxMenu();
  docCtxMenuInfo = info;
  const menu = document.createElement('div');
  menu.className = 'doc-ctx-menu';
  menu.setAttribute('role', 'menu');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'doc-ctx-item';
  btn.setAttribute('role', 'menuitem');
  btn.textContent = '💬 讨论';
  btn.addEventListener('click', f_onDocCtxDiscuss);
  menu.appendChild(btn);
  document.body.appendChild(menu);
  const r = menu.getBoundingClientRect();
  // 视口贴边内收（BUG-20261204-009 SC-10 口径）：右/下越界时收到距边至少 8px；左/上下限同为 8px。
  // 尺寸向上取整再计算，防浮点擦边导致实距略小于 8px
  menu.style.left = `${x + r.width > window.innerWidth - 8 ? Math.max(8, window.innerWidth - Math.ceil(r.width) - 8) : Math.max(8, x)}px`;
  menu.style.top = `${y + r.height > window.innerHeight - 8 ? Math.max(8, window.innerHeight - Math.ceil(r.height) - 8) : Math.max(8, y)}px`;
  docCtxMenuEl = menu;
  // 收起通道：点外部 / Esc / 任意滚动（含文档区滚动）/ 视口变化——关闭且不执行；不阻止滚动与选择
  const onDown = (e) => { if (!docCtxMenuEl?.contains(e.target)) f_closeDocCtxMenu(); };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); f_closeDocCtxMenu(); }
  };
  const onScroll = () => f_closeDocCtxMenu();
  document.addEventListener('pointerdown', onDown, true);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('scroll', onScroll, true);
  window.addEventListener('resize', onScroll);
  docCtxMenuCleanup = () => {
    document.removeEventListener('pointerdown', onDown, true);
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('resize', onScroll);
  };
}

async function f_onDocCtxDiscuss() { const info = docCtxMenuInfo; f_closeDocCtxMenu(); return f_applicationActions().app.copyDocumentReference(info); }

function f_onDocCtxMenu(e) {
  const view = f_$('#docView');
  if (!view || !e.target || typeof e.target.closest !== 'function' || !view.contains(e.target)) return;
  if (!f_applicationActions().app.docContextAvailable()) return;
  if (e.target.closest('a, img')) return; // 链接/图片：放行原生菜单（复制链接/存图保留）
  const name = state.drawer.doc;

  const selInfo = f_resolveDocSelection(window.getSelection(), view);
  const pointEl = e.target.closest('[data-doc-start]');
  let ref = null;
  if (selInfo) ref = selInfo; // 有选中：所选文字 + 对应源行（范围）
  else if (pointEl) ref = { start: Number(pointEl.dataset.docStart), end: Number(pointEl.dataset.docEnd), text: null }; // 无选中：落点块行范围
  if (!ref) return; // 落点未标注（占位/配对失准区）：放行原生
  const item = state.drawer.item;
  const items = window.ATBActions.items;
  const filename = items.backingDocOf(name);
  const worktree = item.worktree?.valid && item.worktree.state !== 'cleanup-pending' ? item.worktree.path : null;
  const workspace = worktree ? { root: worktree, document: items.docRefPath(worktree, item.id, filename, item.parent) } : null;
  const fromWorktree = f_wtDrawerState.source === 'worktree';
  const path = fromWorktree && workspace ? workspace.document : items.docRefPath(state.project, item.id, filename, item.parent);

  e.preventDefault();
  f_openDocCtxMenu(e.clientX, e.clientY, {
    name: filename, // BUG-20261204-009（SC-13）：成功提示写页签背后的实际文件名，不是页签内部键
    rangeLabel: ref.start === ref.end ? `第 ${ref.start} 行` : `第 ${ref.start}–${ref.end} 行`,
    text: f_applicationActions().buildDocRef({ id: item.id, name: filename, path, start: ref.start, end: ref.end, text: ref.text, workspace }),
  });
}

// 页内自绘手动复制引导（自绘原因同 uiConfirm：IAB 内同步 window.prompt 会冻结页面）
function f_uiCopyBox(title, text, ariaLabel) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-wrap confirm-wrap';
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
  const close = () => {
    window.removeEventListener('keydown', onKey, true);
    overlay.remove();
  };
  const box = document.createElement('div');
  box.className = 'modal confirm-box';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  const head = document.createElement('div');
  head.className = 'confirm-title';
  head.textContent = title;
  box.appendChild(head);
  const area = document.createElement('textarea');
  area.rows = 8;
  area.readOnly = true;
  area.value = text;
  if (ariaLabel) area.setAttribute('aria-label', ariaLabel); // 读屏与自动化定位（如定时结果手动复制框）
  area.style.cssText = 'width:100%;box-sizing:border-box;font:12px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;resize:vertical'; // 等宽便于核对行号
  box.appendChild(area);
  const foot = document.createElement('div');
  foot.className = 'modal-foot';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn primary';
  btn.textContent = '关闭';
  btn.addEventListener('click', close);
  foot.appendChild(btn);
  box.appendChild(foot);
  overlay.appendChild(box);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  document.body.appendChild(overlay);
  window.addEventListener('keydown', onKey, true);
  area.focus();
  area.select(); // 全选便于直接 Ctrl/⌘+C
}

function f_shotError(msg) {
  const i_el = f_$('#fShotError');
  if (!i_el) return;
  i_el.textContent = msg || '';
  i_el.classList.toggle('hidden', !msg);
}

// 就地校验 + 入列 + 重渲染（dataUrl 已由 FileReader 读好，缩略图与提交共用一次读取）
function f_shotAddFile(shot) { const result = f_applicationActions().app.addShot(shot); if (!result.ok) { if (result.error) f_shotError(result.error); return false; } f_shotError(''); f_renderShots(); return true; }

// 读文件为 dataURL 后入列（文件选择与粘贴共用；nameOverride 供粘贴自动命名）
function f_addShotFile(file, nameOverride) {
  return new Promise((resolve) => {
    const name = nameOverride || file.name;
    const reader = new FileReader();
    reader.onload = () => resolve(f_shotAddFile({ name, size: file.size, dataUrl: String(reader.result || '') }));
    reader.onerror = () => {
      f_shotError(`读取 ${name} 失败，请重试`);
      resolve(false);
    };
    reader.readAsDataURL(file);
  });
}

function f_shotRemove(i) { if (f_applicationActions().app.removeShot(i)) f_renderShots(); }

function f_renderShots() {
  const controls = f_applicationActions().app.shotControls();
  const { shots, busy } = controls;
  const count = f_$('#fShotCount');
  if (count) count.textContent = `${shots.length} / ${window.ATBActions.items.SHOT_MAX_COUNT}`;
  const empty = f_$('#fShotEmpty');
  if (empty) empty.classList.toggle('hidden', shots.length > 0);
  const list = f_$('#fShotList');
  if (!list) return;
  list.classList.toggle('hidden', shots.length === 0);
  // REQ-20260910-017：缩略图带「查看大图」入口（type=button 不提交表单）与双击提示；
  // 无截图时列表整体隐藏，不渲染预览入口
  list.innerHTML = shots.map((s, i) => `
      <div class="shot-item" data-shot-i="${i}" title="${f_esc(s.name)} · 双击查看大图">
        <img src="${s.dataUrl}" alt="${f_esc(s.name)}">
        <span class="shot-meta">${f_esc(s.name)} · ${window.ATBActions.items.shotSizeText(s.size)}</span>
        <button type="button" class="shot-view" data-shot-view="${i}" aria-label="查看大图 ${f_esc(s.name)}">查看大图</button>
        <button type="button" class="shot-x" data-shot-i="${i}" aria-label="移除 ${f_esc(s.name)}"${busy ? ' disabled' : ''}>✕</button>
      </div>`).join('');
  const pick = f_$('#fShotPick');
  if (pick) pick.disabled = controls.pickDisabled; // 达上限禁用入口（粘贴路径仍有提示兜底）
  for (const b of list.querySelectorAll('.shot-x')) {
    b.addEventListener('click', () => f_shotRemove(Number(b.dataset.shotI)));
  }
  // REQ-20260910-017：双击缩略图查看大图（键盘路径走「查看大图」按钮）；
  // 双击落在移除 / 查看按钮上不触发（按钮有自己的单击行为）
  for (const item of list.querySelectorAll('.shot-item')) {
    item.addEventListener('dblclick', (e) => {
      if (e.target && e.target.closest && e.target.closest('.shot-x, .shot-view')) return;
      f_shotPreviewShow(Number(item.dataset.shotI), item.querySelector('.shot-view'));
    });
  }
  for (const b of list.querySelectorAll('.shot-view')) {
    b.addEventListener('click', () => f_shotPreviewShow(Number(b.dataset.shotView), b));
  }
}

/* ---------- REQ-20261210-008 反馈面板截图区（与新建表单同口径：校验 / 缩略图 / 预览复用既有实现） ---------- */

function f_fbShotError(msg) {
  const i_el = f_$('#fbShotError');
  if (!i_el) return;
  i_el.textContent = msg || '';
  i_el.classList.toggle('hidden', !msg);
}

// 就地校验 + 入列 + 重渲染（反馈草稿独立于新建表单，规则走同一套 addShot → shotValidate）
function f_fbShotAddFile(shot) { const result = f_applicationActions().app.addFeedbackShot(shot); if (!result.ok) { if (result.error) f_fbShotError(result.error); return false; } f_fbShotError(''); f_fbRenderShots(); return true; }

// 读文件为 dataURL 后入列（文件选择与粘贴共用；nameOverride 供粘贴自动命名 paste-<时间戳>.<后缀>）
function f_fbAddShotFile(file, nameOverride) {
  return new Promise((resolve) => {
    const name = nameOverride || file.name;
    const reader = new FileReader();
    reader.onload = () => resolve(f_fbShotAddFile({ name, size: file.size, dataUrl: String(reader.result || '') }));
    reader.onerror = () => {
      f_fbShotError(`读取 ${name} 失败，请重试`);
      resolve(false);
    };
    reader.readAsDataURL(file);
  });
}

function f_fbShotRemove(i) { if (f_applicationActions().app.removeFeedbackShot(i)) f_fbRenderShots(); }

// 反馈截图区渲染：结构、控件与样式与新建表单 renderShots 同款（.shot-item / .shot-view / .shot-x），
// 数据源为反馈草稿；大图预览复用既有 #shotPreview 层（数据源由 f_shotPreviewShots 按面板切换）
function f_fbRenderShots() {
  const controls = f_applicationActions().app.feedbackShotControls();
  const { shots, busy } = controls;
  const count = f_$('#fbShotCount');
  if (count) count.textContent = `${shots.length} / ${window.ATBActions.items.SHOT_MAX_COUNT}`;
  const empty = f_$('#fbShotEmpty');
  if (empty) empty.classList.toggle('hidden', shots.length > 0);
  const list = f_$('#fbShotList');
  if (!list) return;
  list.classList.toggle('hidden', shots.length === 0);
  list.innerHTML = shots.map((s, i) => `
      <div class="shot-item" data-shot-i="${i}" title="${f_esc(s.name)} · 双击查看大图">
        <img src="${s.dataUrl}" alt="${f_esc(s.name)}">
        <span class="shot-meta">${f_esc(s.name)} · ${window.ATBActions.items.shotSizeText(s.size)}</span>
        <button type="button" class="shot-view" data-shot-view="${i}" aria-label="查看大图 ${f_esc(s.name)}">查看大图</button>
        <button type="button" class="shot-x" data-shot-i="${i}" aria-label="移除 ${f_esc(s.name)}"${busy ? ' disabled' : ''}>✕</button>
      </div>`).join('');
  const pick = f_$('#fbShotPick');
  if (pick) pick.disabled = controls.pickDisabled; // 达上限 / 提交中禁用入口
  for (const b of list.querySelectorAll('.shot-x')) {
    b.addEventListener('click', () => f_fbShotRemove(Number(b.dataset.shotI)));
  }
  for (const item of list.querySelectorAll('.shot-item')) {
    item.addEventListener('dblclick', (e) => {
      if (e.target && e.target.closest && e.target.closest('.shot-x, .shot-view')) return;
      f_shotPreviewShow(Number(item.dataset.shotI), item.querySelector('.shot-view'));
    });
  }
  for (const b of list.querySelectorAll('.shot-view')) {
    b.addEventListener('click', () => f_shotPreviewShow(Number(b.dataset.shotView), b));
  }
}

/* ---------- REQ-20260910-017 新建表单截图双击放大预览 ---------- */

// 只查看本次表单已添加的截图（草稿 shots 的 dataUrl），不创建条目、不新增附件、不改顺序；
// 预览层 #shotPreview 常驻 index.html，覆盖在新建侧拉面板之上（style.css z-index 35 > 25）。
// idx：当前预览的草稿 shots 下标；token：打开 / 关闭 / 重试时递增，使迟到的 load / error
// 回调失效（关闭或切换图片后不再被旧结果显示）；opener：触发入口（关闭后恢复焦点）。
const shotPreview = { idx: -1, token: 0, opener: null };

function f_shotPreviewOpen() {
  const i_el = f_$('#shotPreview');
  return !!i_el && !i_el.classList.contains('hidden');
}

// REQ-20261210-008：预览数据源按当前打开的面板取——反馈面板打开时读反馈截图草稿，
// 否则读新建表单草稿（两套草稿独立，预览层共用一套打开 / 关闭 / 重试逻辑）
function f_shotPreviewShots() {
  const app = f_applicationActions().app;
  return f_$('#feedbackPanelWrap').classList.contains('hidden') ? app.shotDraft().shots : app.feedbackShotDraft().shots;
}

// 打开第 i 张：先渲染「图片加载中」（图片隐藏挂载，load 后显示），失败换失败态（重试仅重载）
function f_shotPreviewShow(i, opener) {
  const shot = f_shotPreviewShots()[i];
  const box = f_$('#shotPreview');
  if (!shot || !box) return;
  shotPreview.idx = i;
  if (opener) shotPreview.opener = opener; // 重试路径不传：保留首次打开的触发入口
  const token = ++shotPreview.token; // 旧预览的迟到加载结果自此全部失效
  f_$('#shotPreviewName').textContent = shot.name;
  const body = f_$('#shotPreviewBody');
  const img = document.createElement('img');
  img.alt = `放大查看 ${shot.name}`;
  img.classList.add('hidden'); // 解码完成前不显示，先出「图片加载中」
  img.src = shot.dataUrl;
  const tip = document.createElement('p');
  tip.className = 'shot-preview-msg';
  tip.textContent = '图片加载中…';
  body.replaceChildren(img, tip);
  box.classList.remove('hidden');
  window.addEventListener?.('keydown', f_onShotPreviewKey, true); // Esc / Tab 捕获（对齐 uiConfirm 先例）
  f_$('#shotPreviewClose').focus(); // 焦点进入预览（关闭按钮即首个可达控件）
  img.addEventListener('load', () => {
    if (token !== shotPreview.token) return; // 迟到结果忽略：已关闭 / 已切换 / 已重试
    img.classList.remove('hidden');
    body.replaceChildren(img);
  });
  img.addEventListener('error', () => {
    if (token !== shotPreview.token) return;
    const err = document.createElement('p');
    err.className = 'shot-preview-msg shot-preview-err';
    err.textContent = `图片无法加载：${shot.name}`;
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'btn small';
    retry.textContent = '重试';
    retry.addEventListener('click', () => f_shotPreviewShow(shotPreview.idx)); // 仅重载当前图，不新增附件
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'btn small';
    close.textContent = '关闭';
    close.addEventListener('click', () => f_shotPreviewClose());
    body.replaceChildren(err, retry, close);
  });
}

// 关闭预览：只关一层（新建面板保持），恢复触发点焦点；restoreFocus=false 供退出整个表单时
// 由 closeModal / openModal 走各自焦点口径
function f_shotPreviewClose({ restoreFocus = true } = {}) {
  const box = f_$('#shotPreview');
  if (!box || box.classList.contains('hidden')) return; // 幂等：未开不做事
  box.classList.add('hidden');
  shotPreview.token++; // 在途加载结果全部失效
  shotPreview.idx = -1;
  const body = f_$('#shotPreviewBody');
  if (body) body.replaceChildren(); // 不遗留上一张大图
  window.removeEventListener?.('keydown', f_onShotPreviewKey, true);
  const opener = shotPreview.opener;
  shotPreview.opener = null;
  if (restoreFocus && opener && opener.isConnected) opener.focus(); // 关闭后回到触发入口
}

// 预览打开期间 Esc / Tab 的窗口捕获处理：Esc 只关预览（stopPropagation 不外溢关闭背景新建
// 面板——一次只关一层），Tab 圈定在预览内循环不落背景表单
function f_onShotPreviewKey(e) {
  if (!f_shotPreviewOpen()) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    f_shotPreviewClose();
    return;
  }
  if (e.key === 'Tab') f_trapShotPreviewFocus(e);
}

// Tab / Shift+Tab 在预览内首末回绕（对齐快捷键帮助面板圈定先例；仅关闭与失败态按钮可达）
function f_trapShotPreviewFocus(e) {
  if (e.key !== 'Tab') return;
  const panel = f_$('#shotPreview');
  const focusables = [...panel.querySelectorAll('button')]
    .filter((i_el) => !i_el.disabled && !i_el.closest('.hidden'));
  if (!focusables.length) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;
  const inPanel = focusables.includes(active);
  if (e.shiftKey) {
    if (!inPanel || active === first) { e.preventDefault(); last.focus(); }
  } else if (!inPanel || active === last) {
    e.preventDefault(); first.focus();
  }
}

function f_syncNewFormFields() {
  const model = f_applicationActions().app.newFormPresentation(f_$('#fType').value);
  f_$('#fSubmitAccept')?.classList.toggle('hidden', model.isDiscussion);
  f_$('#fDescLabel').textContent = model.label;
  f_$('#fDesc').placeholder = model.placeholder;
}

function f_openModal(type) {
  const model = f_applicationActions().app.beginNewForm(type, !f_$('#modalWrap').classList.contains('hidden'));
  if (!model) return;
  f_$('#fType').value = model.type;
  f_$('#fTitle').value = '';
  f_$('#fDesc').value = '';
  f_shotError('');
  f_shotPreviewClose({ restoreFocus: false }); // REQ-20260910-017：重开面板不遗留预览遮罩（随后焦点进标题框）
  f_renderShots();
  f_syncNewFormFields();
  const submit = f_$('#fSubmit');
  submit.disabled = false;
  submit.textContent = '创建';
  const acceptBtn = f_$('#fSubmitAccept'); // REQ-20260910-015：重开弹窗同步重置「创建并接受」按钮
  if (acceptBtn) {
    acceptBtn.disabled = false;
    acceptBtn.textContent = '创建并接受';
  }
  f_$('#modalWrap').classList.remove('hidden');
  f_$('#btnNew')?.setAttribute('aria-expanded', 'true'); // REQ-20260910-014：入口开合联动
  f_renderNewProjBanner(); // REQ-20260930-006：打开即渲染常驻目标项目条（置于按钮复位后，未确认态的禁用不被覆盖）
  f_$('#fTitle').focus(); // 焦点进入面板首控件（沿弹窗先例：标题输入框）
}

function f_closeModal({ focus = true } = {}) {
  f_shotPreviewClose({ restoreFocus: false }); // REQ-20260910-017：退出整个新建表单同步清理预览遮罩
  f_$('#modalWrap').classList.add('hidden');
  f_$('#btnNew')?.setAttribute('aria-expanded', 'false'); // REQ-20260910-014：入口开合联动
  if (focus) f_$('#btnNew')?.focus?.(); // 焦点返回入口
}

async function f_submitNew(e, { accept = false } = {}) {
  e.preventDefault();
  return f_applicationActions().app.submitNew({
    type: f_$('#fType').value, title: f_$('#fTitle').value, description: f_$('#fDesc').value,
  }, { accept });
}

function f_setNewFormBusy(busy) {
  f_renderShots();
  const btn = f_$('#fSubmit');
  btn.disabled = busy;
  btn.textContent = busy ? '创建中…' : '创建';
  const acceptBtn = f_$('#fSubmitAccept');
  if (acceptBtn) { acceptBtn.disabled = busy; acceptBtn.textContent = busy ? '创建中…' : '创建并接受'; }
  if (!busy) f_renderNewProjBanner();
}

// REQ-20261126-002 反馈面板打开：表单复位（类型需求、标题/描述清空、必填提示与错误行收起）、
// 目标项目条重绘、入口 aria-expanded 联动、焦点进标题框；派发 atb:overlay-open 让外置翻译层
// 就地翻译弹层文案（与确认框同口径）。每次打开全量复位——上次会话的输入与错误不残留。
// REQ-20261210-008：截图草稿同步复位（0 / 9 空态）并清理可能遗留的预览层（与新建面板同口径）。
function f_openFeedbackPanel() {
  f_$('#fbType').value = 'requirement';
  f_$('#fbTitle').value = '';
  f_$('#fbDesc').value = '';
  f_$('#fbTitleHint').classList.add('hidden');
  const err = f_$('#fbErrorText');
  err.classList.add('hidden');
  err.textContent = '';
  f_applicationActions().app.resetFeedbackShotDraft();
  f_fbShotError('');
  f_shotPreviewClose({ restoreFocus: false }); // 重开面板不遗留预览遮罩（沿新建面板先例）
  f_fbRenderShots();
  f_syncFeedbackFields();
  const submit = f_$('#fbSubmit');
  submit.disabled = false;
  submit.textContent = '提交反馈';
  f_renderFeedbackBanner();
  f_$('#feedbackPanelWrap').classList.remove('hidden');
  f_$('#btnFeedback')?.setAttribute('aria-expanded', 'true');
  window.dispatchEvent?.(new CustomEvent('atb:overlay-open', { detail: f_$('#feedbackPanelWrap') }));
  f_$('#fbTitle').focus();
}

// 反馈面板关闭：Esc / ✕ / 取消同一出口；焦点返回入口按钮（沿新建面板先例）。
// REQ-20261210-008：退出时同步清理预览遮罩（预览可能由反馈截图打开）。
function f_closeFeedbackPanel({ focus = true } = {}) {
  f_shotPreviewClose({ restoreFocus: false });
  f_$('#feedbackPanelWrap').classList.add('hidden');
  f_$('#btnFeedback')?.setAttribute('aria-expanded', 'false');
  if (focus) f_$('#btnFeedback')?.focus?.();
}

// 类型字段联动：描述占位随类型切换（需求=效果与场景 / Bug=现象与复现步骤）；
// Bug 类型显示「自动附带日志」说明行（无开关控件，自动附带不可关闭），需求类型隐藏。
function f_syncFeedbackFields() {
  const isBug = f_$('#fbType').value === 'bug';
  f_$('#fbDesc').placeholder = isBug ? '现象与复现步骤（提交时自动附带看板日志）' : '希望的效果、场景（可留空）';
  f_$('#fbLogNote').classList.toggle('hidden', !isBug);
}

// 提交反馈：标题为空前端拦截——必填提示可见、不发任何请求（SC-06）；提交中按钮禁用并显示
//「提交中…」防重复提交（截图移除同步禁用防并发改动）；成功 toast 含新单号并关面板（截图草稿
// 清空，当前项目列表不出现该条目——落单在 agent-team-board 项目）；失败错误行（role=alert）
// 面板内展示文案，已填标题、描述与截图保留可重试（SC-05 / SC-09）。REQ-20261210-008：带截图
// 提交前先探测服务能力（GET /api/feedback/capability），命中「未知接口」= 服务进程早于本功能
// 上线、提交会静默丢截图 → 拦截（零创建请求）并给 atb serve 重启指引；不带截图的提交不做探测、
// 照常提交（不受旧服务影响）。截图 { name, base64 } 随单一次提交，按添加顺序落盘目标条目。
let f_feedbackBusy = false;
const f_FB_SHOT_STALE_SERVICE_MSG = '反馈未提交：看板服务版本过旧，提交会丢弃截图。请在终端运行 atb serve 自动重启过旧服务，然后重试';
async function f_submitFeedback(e) {
  e.preventDefault();
  if (f_feedbackBusy) return;
  const title = String(f_$('#fbTitle').value || '').trim();
  if (!title) {
    f_$('#fbTitleHint').classList.remove('hidden');
    return;
  }
  f_$('#fbTitleHint').classList.add('hidden');
  const err = f_$('#fbErrorText');
  err.classList.add('hidden');
  err.textContent = '';
  const payload = {
    type: f_$('#fbType').value === 'bug' ? 'bug' : 'requirement',
    title,
    description: String(f_$('#fbDesc').value || '').trim(),
    attachments: f_applicationActions().app.feedbackShotDraft().shots,
  };
  f_feedbackBusy = true;
  f_applicationActions().app.setFeedbackShotBusy(true);
  f_fbRenderShots(); // 提交中：移除按钮随忙态禁用（防截图在途被改导致请求与界面不一致）
  const submit = f_$('#fbSubmit');
  submit.disabled = true;
  submit.textContent = '提交中…';
  try {
    if (payload.attachments.length) {
      const supported = await window.ATBActions.items.feedbackShotSupport({ state: { project: state.project } });
      if (!supported) {
        err.textContent = f_FB_SHOT_STALE_SERVICE_MSG; // 拦截：零创建请求，输入与截图全保留可重试（SC-08）
        err.classList.remove('hidden');
        return;
      }
    }
    const r = await window.ATBActions.items.submitFeedbackItem({ state: { project: state.project } }, payload);
    f_applicationActions().app.resetFeedbackShotDraft(); // 提交成功清空截图草稿（重开面板不残留）
    f_closeFeedbackPanel({ focus: false });
    f_toast(`已反馈到 agent-team-board：${r.id}`);
  } catch (error) {
    err.textContent = error.message;
    err.classList.remove('hidden');
  } finally {
    f_feedbackBusy = false;
    f_applicationActions().app.setFeedbackShotBusy(false);
    f_fbRenderShots();
    submit.disabled = false;
    submit.textContent = '提交反馈';
  }
}

// 复制反馈信息（SC-09）：目标未识别时把当前表单整理成纯文本写入剪贴板，由用户自行经微信 /
// 邮件等渠道发给 agent-team-board 开发者。标题为空前端拦截——必填提示可见、不发任何请求
//（与提交同口径 SC-06）；文本经只读 GET /api/feedback/text 服务端整理（Bug 的两来源日志只有
// 服务端读得到；GET 不产生创建请求），写入剪贴板复用 f_copyPlain（clipboard 优先、不可用时
// 降级）。成功 toast「已复制，请粘贴发给 agent-team-board 开发者」，失败（含取文失败）toast
// 「复制失败」；面板不关闭、已填内容保留可重试，全程不产生任何条目。
let f_feedbackCopyBusy = false;
async function f_copyFeedbackInfo() {
  if (f_feedbackCopyBusy) return;
  const title = String(f_$('#fbTitle').value || '').trim();
  if (!title) {
    f_$('#fbTitleHint').classList.remove('hidden');
    return;
  }
  f_$('#fbTitleHint').classList.add('hidden');
  f_feedbackCopyBusy = true;
  try {
    const type = f_$('#fbType').value === 'bug' ? 'bug' : 'requirement';
    const description = String(f_$('#fbDesc').value || '').trim();
    const query = `type=${encodeURIComponent(type)}&title=${encodeURIComponent(title)}&description=${encodeURIComponent(description)}`;
    const r = await window.ATBActions.items.fetchFeedbackText({ state: { project: state.project } }, query);
    const ok = await f_copyPlain(String(r.text || ''));
    f_toast(ok ? '已复制，请粘贴发给 agent-team-board 开发者' : '复制失败', !ok);
  } catch {
    f_toast('复制失败', true);
  } finally {
    f_feedbackCopyBusy = false;
  }
}

/* ---------- REQ-20260908-026：任务面板共用渲染（计数行 / 最近两条 / 耗时 / 重新执行） ---------- */

// 当前项耗时：mm:ss（满 1 小时 h:mm:ss）；随 2s 轮询自然刷新
function f_fmtElapsed(fromIso, nowMs = Date.now()) {
  const i_t = Date.parse(fromIso);
  if (!Number.isFinite(i_t) || i_t > nowMs) return '—';
  let s = Math.floor((nowMs - i_t) / 1000);
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  s -= m * 60;
  const p = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
}

// 运行面板计数行：已处理 / 异常 / 处理中 / 待处理（真实计数；终态待处理记 0，账面以附注保留）
function f_taskStatsLine({ done, abnormal, active, remaining, total, extra = '' }) {
  return `
    <div class="task-stats">
      <span>已处理 <b>${done}</b></span>
      <span>异常 <b>${abnormal}</b></span>
      <span>处理中 <b>${active}</b></span>
      <span>待处理 <b>${remaining}</b></span>
      <span class="muted small">共 ${total}${extra}</span>
    </div>`;
}

function f_pendingQueueHtml(pending, { action = '待处理' } = {}) {
  // REQ-20261207-002：队列不再随搜索收窄（命中只进右侧结果面板），恒显全量
  const { items, total, recent } = f_applicationActions().app.pendingQueueModel(pending);
  const rows = recent.map((x) => `
    <li class="task-queue-item">
      <span class="cid link" data-goto-item="${f_esc(x.id)}" role="button" title="查看条目">${f_esc(x.id)}</span>
      <span class="dep-title" title="${f_esc(x.title || '')}">${f_esc(f_shortOwner(x.title || ''))}</span>
      ${(x.reasons || []).length ? `<span class="task-queue-reasons">${x.reasons.map((rr) => `<span class="chip refine-lack" title="缺失原因">${f_esc(rr)}</span>`).join('')}</span>` : ''}
      <span class="muted small">${f_esc(action)}</span>
    </li>`).join('');
  return `
    <section class="task-queue">
      <div class="dep-toolbar">
        <span class="muted small">待处理队列</span>
        <span class="muted small">最近 ${recent.length} 条 / 共 ${items.length} 条</span>
      </div>
      ${total
        ? `<ul class="task-queue-list">${rows}</ul>${items.length > 2 ? '<p class="muted small" style="margin:2px 0 0">仅显示最近 2 条；其余条目仍在本轮处理范围内，实际领取顺序不变。</p>' : ''}`
        : '<p class="muted small" style="margin:2px 0 0">暂无待处理条目。</p>'}
    </section>`;
}

// REQ-20261125-005 运行记录的「工作区」一格（SPEC-11）：状态标注（在途 / 已停放 / 合回失败 /
// 已合回并删除）+ 悬停提示给完整路径；没有工作区信息的运行显示「—」。
function f_wtRunCellHtml(r) {
  const w = r.worktree;
  if (!w || !w.path) return '<span class="muted small">—</span>';
  const label = window.ATBActions.tasks.WORKTREE_STATE_LABEL[w.state] || (w.state || '—');
  return `<span data-wt-run="${f_esc(r.runId)}" title="${f_esc(String(w.path || ''))}"><span class="chip rs-${f_esc(w.state || '')}">${f_esc(label)}</span></span>`;
}

// REQ-20261206-001：运行记录里标注「人工强制收尾 · 操作人 · 时间」（原因已在上面的原因行展示）。
// 操作人与时间是数据，不翻译；时间经既有的本地时间标注层处理。
function f_manualCloseoutLabel(mc) {
  return `人工强制收尾 · ${mc.by || '—'} · ${f_fmtTime(mc.at)}`;
}

// 私有：人工强制收尾标注的悬停全文（来源 + 操作人 + 时间）。
function f_manualCloseoutTitle(mc) {
  return `来源：${mc.source === 'task-panel' ? '任务面板' : String(mc.source || '—')} · 操作人：${mc.by || '—'} · 时间：${mc.at || '—'}`;
}

function f_runAttemptsHtml(records, total, kind) {
  // REQ-20261207-002：执行记录不再随搜索收窄（命中只进右侧结果面板），恒显全量
  const { all, n, recent } = f_applicationActions().app.runAttemptsModel(records, total);
  const retryable = (r) => f_applicationActions().app.attemptPresentation(r).retryable;
  const cancelledNote = (r) => f_applicationActions().app.attemptPresentation(r).cancelledNote;
  const rows = recent.map((r) => `
    <tr>
      <td>
        <span class="chip kind-chip">${f_esc(window.ATBActions.tasks.itemKindLabel(r.itemId))}</span>
        <span class="cid link" data-goto-item="${f_esc(r.itemId)}" role="button" title="查看条目">${f_esc(r.itemId)}</span>
        <span class="small rec-title" title="${f_esc(r.title || '')}">${f_esc(f_shortOwner(r.title || ''))}</span>
      </td>
      <td>${f_wtRunCellHtml(r)}</td>
      <td>
        <span class="chip rs-${f_esc(r.result)}">${f_esc(window.ATBActions.tasks.ATTEMPT_RESULT_LABEL[r.result] || r.result)}</span>
        ${cancelledNote(r) ? `<div class="muted small" title="${f_esc(cancelledNote(r))}">${f_esc(cancelledNote(r))}</div>` : ''}
        ${r.summary ? `<div class="muted small" title="${f_esc(r.summary)}">${f_esc(f_shortOwner(String(r.summary)))}</div>` : ''}
        ${r.reason ? `<div class="muted small" title="${f_esc(r.reason)}">${f_esc(f_shortOwner(String(r.reason)))}</div>` : ''}
        ${r.manualCloseout ? `<div class="muted small" title="${f_esc(f_manualCloseoutTitle(r.manualCloseout))}">${f_esc(f_manualCloseoutLabel(r.manualCloseout))}</div>` : ''}
        ${r.autoPlan && window.ATBActions.tasks.autoPlanNoteOf(r.autoPlan) ? `<div class="muted small" title="${f_esc(window.ATBActions.tasks.autoPlanNoteOf(r.autoPlan))}">${f_esc(f_shortOwner(window.ATBActions.tasks.autoPlanNoteOf(r.autoPlan)))}</div>` : ''}
      </td>
      <td>第 ${f_applicationActions().app.attemptPresentation(r).attempt} 次</td>
      <td>—</td>
    </tr>`).join('');
  return `
    <section class="task-records">
      <div class="dep-toolbar">
        <span class="muted small">本轮处理记录</span>
        <span class="muted small">最近 ${recent.length} 条 / 共 ${n} 条</span>
      </div>
      <div class="attempt-table-wrap"><table class="attempt-table">
        <thead><tr><th>需求 / Bug</th><th>工作区</th><th>执行状态</th><th>次数</th><th>操作</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5" class="muted small">暂无执行记录</td></tr>'}</tbody>
      </table></div>
    </section>`;
}
/* ---------- 全局任务总览（REQ-20260910-003）：跨项目只读聚合 + 跳转 ---------- */

// 面板开合（顶栏 #btnGlobal ↔ #globalPanel）。打开幂等（重复点击不叠加面板）；
// 关闭归还焦点给入口；面板为临时层，不写入地址栏（旧 view=global 深链进入后由 syncProjectUrl 规范化）
function f_openGlobalPanel() { if (!f_$('#globalPanel')) return; const r = f_applicationActions().app.openGlobalPanel(); f_suppressSearchPanel(); return r; }
// REQ-20261207-002：搜索结果面板与全局面板同侧互斥——打开全局面板时收起搜索面板（关键词保留，
// 再次搜索即重开），避免两个通高面板叠在窗口同一侧
function f_suppressSearchPanel() { const s = state.search; if (!s.q || s.panelSuppressed) return; s.panelSuppressed = true; f_renderSearchHits(); }

function f_closeGlobalPanel({ focus = true } = {}) { if (f_$('#globalPanel')) return f_applicationActions().app.closeGlobalPanel({ focus }); }

// 面板内独立搜索（前端过滤，不发请求）：词存 state.global.q，与第三行模块搜索互不影响；
// 防抖复用 SEARCH_DEBOUNCE_MS；输入框内 Esc 只清空不冒泡（不触发全局关面板链）
function f_bindGlobalPanelOnce() { const input = f_$('#globalSearchInput'); if (!input || input.dataset.searchBound) return; input.dataset.searchBound = '1'; input.addEventListener('input', () => f_applicationActions().app.setGlobalQuery(input.value)); input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); f_applicationActions().app.setGlobalQuery(input.value, true); } if (e.key === 'Escape') { e.stopPropagation(); if (input.value) { input.value = ''; f_applicationActions().app.setGlobalQuery('', true); } } }); f_$('#globalPanelClose')?.addEventListener('click', () => f_closeGlobalPanel()); }

function f_globalFilterChipsHtml() {
  const g = state.global;
  const chip = ({ key, label }, cur) =>
    `<button type="button" class="filter-chip${cur === key ? ' active' : ''}" data-gfilter="${f_esc(key)}">${f_esc(label)}</button>`;
  return `
    <nav class="global-filters" aria-label="全局任务筛选">
      ${window.ATBActions.tasks.GLOBAL_STATUS_FILTERS.map((f) => chip(f, g.statusFilter)).join('')}
      <span class="global-filter-sep" aria-hidden="true"></span>
      ${window.ATBActions.tasks.GLOBAL_KIND_FILTERS.map((f) => chip(f, g.kindFilter)).join('')}
    </nav>`;
}

// 项目组内单条任务行（纯展示 + 跳转挂点，无任何写操作入口）
function f_globalTaskRowHtml(task) {
  const stKey = window.ATBActions.tasks.globalTaskStatusKey(task);
  const { kind: effKind, inferred, label: kindLabel, unknown, rawLabel, documentTask } = f_applicationActions().app.globalRowPresentation(task); // BUG-20260911-007：类型兜底
  const cnt = window.ATBActions.tasks.globalCountsParts(task);
  const cur = task.current;
  const kindWarn = inferred
    ? `<span class="flag" title="${f_esc(`简报类型字段缺失或未知（${rawLabel}），已按账本标识前缀${unknown ? '未能识别类型，按「未知类型」兜底展示（仅在「全部类型」筛选下可见）' : `推断为${kindLabel}`}。常驻看板服务的路由在启动时固化而静态前端实时读盘，服务进程可能旧于前端：请重启看板服务（atb serve / npm run app）后刷新；若重启后仍出现请在看板登记 Bug 反馈`)}">${unknown ? '类型未知' : '类型推断'}</span>`
    : '';
  const sumCurFilePart = task.currentFile ? ` · 当前文件 ${f_esc(task.currentFile)}` : '';
  const sumMid = documentTask // REQ-20260921-012：AI 翻译行同 summary 口径（版本号 + 进度 + 当前文件）
    ? `<span class="muted">版本：</span><span class="cid">${f_esc(task.verId || (task.current && task.current.itemId) || '—')}</span><span class="muted small"> · 进度 ${cnt.done}/${cnt.total}<span>${sumCurFilePart}</span> · 执行会话 ${f_esc(f_shortOwner((task.current && task.current.owner) || '—'))}</span>`
    : null;
  return `
    <article class="global-task" data-ggoto-runs="${f_esc(effKind)}" data-gproject="${f_esc(task.root || '')}"
             title="点击进入该项目任务模块（${f_esc(kindLabel)}）">
      <div class="global-task-top">
        <span class="chip batch-st ${task.aborted ? 's-aborted' : `s-${f_esc(stKey)}`}">${f_esc(window.ATBActions.tasks.batchStatusLabel(task.status))}</span>
        ${task.pauseRequested ? '<span class="flag" title="已请求暂停后续领取：当前项继续，完成后暂停">已请求暂停</span>' : ''}
        <span class="chip kind-chip">${f_esc(kindLabel)}</span>
        ${kindWarn}
        <button type="button" class="btn small global-enter">进入项目任务</button>
      </div>
      <div class="global-task-mid">
        ${sumMid !== null
          ? sumMid
          : cur
            ? `<span class="muted">当前：</span><span class="cid link" data-ggoto-item="${f_esc(cur.itemId)}" data-gproject="${f_esc(task.root || '')}" role="button" title="查看条目 ${f_esc(cur.itemId)}">${f_esc(cur.itemId)}</span><span class="dep-title" title="${f_esc(cur.title || '')}">${f_esc(f_shortOwner(cur.title || ''))}</span><span class="muted small">子代理会话 ${f_esc(f_shortOwner(cur.owner || ''))}</span>`
            : '<span class="muted small">待启动：请在对应项目的 Agent 会话粘贴调度提示词后登记运行</span>'}
      </div>
      <div class="global-task-meta">
        <span>${cnt.doneLabel} <b>${cnt.done}</b></span>
        <span>异常 <b>${cnt.abnormal}</b></span>
        <span>待处理 <b>${cnt.remaining}</b></span>
        <span class="muted small">共 ${cnt.total}</span>
        <span>创建 ${f_fmtTime(task.createdAt)}</span>
        <span>活动 ${f_fmtTime(task.lastActivityAt)}</span>
      </div>
    </article>`;
}

function f_renderGlobalView() {
  const view = f_$('#globalPanelBody');
  if (!view) return;
  const { g, q, sig } = f_applicationActions().app.globalRenderModel();
  if (sig === g.sig) return;
  f_applicationActions().app.rememberGlobalSignature(sig);

  if (!g.data) {
    // 首载：骨架占位（不阻塞头部导航切换）；失败给错误说明（下轮轮询自动重试）
    view.innerHTML = g.loading
      ? `<div class="global-wrap">${[1, 2, 3].map(() => '<div class="global-skeleton-row"></div>').join('')}</div>`
      : `<div class="global-wrap"><div class="notice warn">全局任务加载失败：${f_esc(g.error || '未知原因')}。正在随轮询自动重试；也可刷新页面重试。</div></div>`;
    return;
  }

  const projects = g.data.projects || [];
  if (!projects.length) {
    view.innerHTML = `
      <div class="global-wrap">
        <div class="empty global-empty"><div class="empty-card">
          <h2>尚无注册项目</h2>
          <p>全局总览聚合所有已注册项目的批量任务。请先在顶栏「＋ 新建」旁的项目选择器打开 / 注册项目，或运行 <code>atb serve</code> 在项目内初始化看板。</p>
        </div></div>
      </div>`;
    return;
  }

  const { filtered, taskTotal, hasTasks } = f_applicationActions().app.globalTasksModel(projects, g, q);
  // 汇总条计数按「全部在工作的任务」口径（不随筛选缩减，与需求筛选条计数口径一致）
  const groupsHtml = filtered.map((p) => {
    if (p.failed) {
      return `
        <section class="global-group">
          <header class="global-group-head">
            <span class="global-proj-name" title="${f_esc(p.root)}">${f_esc(p.name || f_shortProject(p.root))}</span>
            <span class="cid" title="${f_esc(p.root)}">${f_esc(p.root)}</span>
          </header>
          <div class="notice warn global-error-row">读取失败：${f_esc(p.error || '未知原因')}（随下轮轮询自动重试）</div>
        </section>`;
    }
    if (!p.matched.length) return '';
    return `
      <section class="global-group">
        <header class="global-group-head">
          <span class="global-proj-name">${f_esc(p.name || f_shortProject(p.root))}</span>
          <span class="muted small" title="${f_esc(p.root)}">${f_esc(p.root)}</span>
          <span class="muted small">${p.matched.length} 个任务</span>
        </header>
        ${p.matched.map(f_globalTaskRowHtml).join('')}
      </section>`;
  }).join('');

  view.innerHTML = `
    <div class="global-wrap">
      ${g.error ? `<div class="notice warn">刷新失败，正在重试：${f_esc(g.error)}（已保留上一次数据）</div>` : ''}
      <div class="global-summary">
        <span>${projects.length} 个项目 · <b>${taskTotal}</b> 个在工作的批量任务</span>
        <span class="global-summary-detail">${window.ATBActions.tasks.globalSummaryText(projects)}</span>
      </div>
      ${f_globalFilterChipsHtml()}
      ${hasTasks
        ? (groupsHtml || '<div class="notice">当前筛选与搜索下没有匹配的任务。</div>')
        : '<div class="empty global-empty"><div class="empty-card"><h2>所有项目的批量任务均已收尾</h2><p>到各项目的任务模块（「任务」页签）可启动新的 AI 开发 / AI 分析任务（AI 总结到发布模块「文档编写」页启动）；新任务登记运行后会自动出现在这里。</p></div></div>'}
      <p class="muted small global-note">数据随看板轮询自动刷新（2 秒）；「暂停 / 终止 / 删除」等操作请点击任务进入对应项目的任务模块执行。</p>
    </div>`;
  f_bindGlobalView(view);
  f_renderCronRegion(); // 结果区容器在面板上常驻（index.html），此处用已缓存的聚合数据立即填充
}

function f_bindGlobalView(view) {
  // 筛选 chips：纯前端过滤（汇总条「全部在工作」计数不变，任务列表随筛选联动）
  for (const chip of view.querySelectorAll('[data-gfilter]')) {
    chip.addEventListener('click', () => {
      f_applicationActions().app.setGlobalFilter(chip.dataset.gfilter);
    });
  }
  // 当前条目编号：进入对应项目并打开条目详情（复用 data-goto-item 跳转语义）
  for (const i_el of view.querySelectorAll('[data-ggoto-item]')) {
    i_el.addEventListener('click', (e) => {
      e.stopPropagation();
      f_applicationActions().app.gotoProjectTask(i_el.dataset.gproject, i_el.closest('.global-task')?.dataset.ggotoRuns, i_el.dataset.ggotoItem);
    });
  }
  // 任务行 / 「进入项目任务」按钮：切换项目 → 任务模块对应子面板
  for (const row of view.querySelectorAll('.global-task')) {
    row.addEventListener('click', () => f_applicationActions().app.gotoProjectTask(row.dataset.gproject, row.dataset.ggotoRuns));
  }
  for (const btn of view.querySelectorAll('.global-enter')) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const row = btn.closest('.global-task');
      f_applicationActions().app.gotoProjectTask(row?.dataset.gproject, row?.dataset.ggotoRuns);
    });
  }
}

window.addEventListener('popstate', () => f_applicationActions().app.navigateFromHistory(new URLSearchParams(location.search)));


/* ---------- 开发启动（REQ-20260908-010；REQ-20260909-011 去 Agent 化）：统一入口 ---------- */

function f_renderDevStartBar() {
  const { queue, enabled, previewIds, overflow } = f_applicationActions().app.devStartModel();
  const preview = enabled
    ? `${previewIds.map(f_esc).join('、')}${overflow ? ` 等 ${queue.length} 项` : ''}`
    : '（空，等待已计划条目）';
  // REQ-20261201-012：启动即开一轮实时 loop，无需创建批次——「开始」复制调度提示词，
  // 子代理领取直到队列取空；另有「复制调度提示词」单独复制入口。
  return `
    <section class="dev-start">
      <h4 class="dev-loop">AI 开发 loop</h4>
      <div class="cx-head-line">
        <button type="button" class="btn primary" id="devStart" ${enabled ? '' : 'disabled title="暂无已计划候选：请先在看板接受条目并「移入计划」"'}>开始</button>
        <button type="button" class="btn" id="devCopyPrompt" title="复制调度提示词，粘贴到任意 Agent 会话即可开始领取">复制调度提示词</button>
      </div>
      <p class="muted small">已计划队列（最旧优先）：${preview}——运行中新置计划的条目自动进入队列。开始即开一轮：复制调度提示词并粘贴进 Agent 会话，子代理会一直领取到队列取空（复制成功 ≠ 执行中，登记运行后才算执行中）；提示词通用，可在任意一种 Agent 会话粘贴执行。</p>
    </section>`;
}

// 开始一轮 = 复制通用主调度提示词（子代理模式；模型跟随主调度会话；无需创建批次）。
async function f_startDevelopment() {
  await f_applicationActions().tasks.createBatchAndCopy();
}

// REQ-20261201-012（README 界面展示 · 加载中 / 读取失败）：AI 开发 loop 面板首帧态——当前轮数据还没
// 读到（或读取失败）时不冒充任何运行状态：读取期间状态行显示「读取中…」，失败显示「读取失败：原因」
// 并提供「重试」；「开始」「复制调度提示词」保持可见但不可点，防止在状态不明时误开一轮。下一次读取
// 成功自动进入正常面板并清除失败原因（不清空上一次已读到的结果）。「开始」的禁用提示沿用启动区同款
// 口径（队列空 = 暂无已计划候选），数据就绪前后语义一致，不因首帧切换文案。
function f_developLoopPlaceholderHtml() {
  const error = state.batch.error;
  const statusLine = error
    ? `<div class="notice warn" id="devReadError">读取失败：${f_esc(error)}</div>`
    : '<div class="batch-status-line"><span class="muted small">读取中…</span></div>';
  const startTitle = error
    ? '面板状态读取失败，点「重试」恢复后再开始'
    : (f_applicationActions().app.devStartModel().enabled ? '面板状态读取中，等读取完成后再开始' : '暂无已计划候选：请先在看板接受条目并「移入计划」');
  return `
    <section class="dev-start">
      <h4 class="dev-loop">AI 开发 loop</h4>
      ${statusLine}
      <div class="cx-head-line">
        <button type="button" class="btn primary" id="devStart" disabled title="${f_esc(startTitle)}">开始</button>
        <button type="button" class="btn" id="devCopyPrompt" title="复制调度提示词，粘贴到任意 Agent 会话即可开始领取">复制调度提示词</button>
      </div>
      ${error ? '<div class="drawer-actions batch-actions"><button type="button" class="btn" id="devRetry">重试</button></div>' : ''}
    </section>`;
}

// REQ-20261201-012（README 界面展示 · 加载中 / 读取失败）：AI 分析 loop 面板首帧态，口径与 AI 开发
// 分区一致（读取中… / 读取失败：原因 + 重试；开始保持可见但不可点）。分析分区的轮询并行拉当前轮与
// 候选两个请求，任一失败都按读取失败处理。
function f_refineLoopPlaceholderHtml() {
  const error = state.refine.error;
  const statusLine = error
    ? `<div class="notice warn" id="refineReadError">读取失败：${f_esc(error)}</div>`
    : '<div class="batch-status-line"><span class="muted small">读取中…</span></div>';
  const startTitle = error ? '面板状态读取失败，点「重试」恢复后再开始' : '面板状态读取中，等读取完成后再开始';
  return `
    <section class="dev-start">
      <h4 class="dev-loop">AI 分析 loop</h4>
      ${statusLine}
      <div class="cx-head-line">
        <button type="button" class="btn primary" id="refineCreate" disabled title="${f_esc(startTitle)}">开始</button>
      </div>
      ${error ? '<div class="drawer-actions batch-actions"><button type="button" class="btn" id="refineRetry">重试</button></div>' : ''}
    </section>`;
}

// REQ-20261201-012（README 界面展示 · 复制调度提示词）：复制成功后按钮短暂显示「已复制」再回弹，
// 给点击即时反馈；闪烁期间重复点击不重复闪烁。失败不闪烁（失败提示由 toast 说明）。
function f_flashCopiedButton(button) {
  if (!button || button.dataset.atbCopiedFlash) return;
  const original = button.textContent;
  button.dataset.atbCopiedFlash = '1';
  button.textContent = '已复制';
  setTimeout(() => {
    button.textContent = original;
    delete button.dataset.atbCopiedFlash;
  }, 1500);
}

function f_bindDevStart(drawer) {
  const start = drawer.querySelector('#devStart');
  if (start) start.addEventListener('click', () => f_startDevelopment());
  const copyPrompt = drawer.querySelector('#devCopyPrompt');
  if (copyPrompt) copyPrompt.addEventListener('click', async () => {
    // REQ-20261201-012：复制成功后按钮短暂显示「已复制」（README 界面展示）
    const copied = await f_applicationActions().tasks.copyBatchPrompt('已复制调度提示词；请在当前项目的 Agent 会话粘贴发送');
    if (copied) f_flashCopiedButton(copyPrompt);
  });
  const devRetry = drawer.querySelector('#devRetry');
  if (devRetry) devRetry.addEventListener('click', () => { state.batch.error = null; f_applicationActions().app.refreshBatch(); });
}

// AI 开发分区主体（REQ-20261201-012）：当前轮数据还没读到时显示「读取中… / 读取失败」首帧态
// （f_developLoopPlaceholderHtml），不再渲染启动区 + 「加载中…」占位两截；读到数据后回到
// 启动区 / 运行面板。codex 存量深链面板保留原渲染分支（devStartBar 前缀 + codex 面板），行为不变。
function f_renderDevelopBody(q) {
  const mode = state.batch.mode;
  if (mode === 'develop' && !state.batchData) return f_developLoopPlaceholderHtml();
  return `${!state.batchData?.batch ? f_renderDevStartBar() : ''}${mode === 'codex' ? f_renderCodexPanel(q) : f_renderZcodeBatchPanel()}`;
}

function f_renderBatchDrawer() {
  const drawer = f_$('#batchDrawer');
  const mode = state.batch.mode;
  const q = f_applicationActions().app.normalizedTaskQuery(); // 任务搜索（REQ-20260907-004）：编号/标题/执行器前端过滤
  // BUG-20260910-009：q 只传给存量 Codex 深链面板；批量完善 / 批量开发面板各自在函数体内
  // 消费 state.search?.q 过滤列表（renderRefinePanel / renderZcodeBatchPanel，见各函数头注释）
  // REQ-20260908-020：任务模块收敛为「批量完善 / 批量开发」两类子面板；
  // REQ-20260911-010：「批量 Commit」页签与面板随人工批量提交流程回退移除（无禁用态残留）；
  // Codex 后台自动派发入口隐藏（面板代码与 'codex' 渲染分支保留给存量执行记录深链，不再提供入口）。
  // REQ-20260908-026：无进行中任务时才渲染启动区（有批次由运行面板承接）。
  // REQ-20261212-002：布局改「左缘竖向导航 + 右侧内容」两列（对齐需求模块左缘档位栏与发布模块
  // 左缘导航）——五个子模块入口迁左缘竖栏 nav.batch-rail（沿用 tabs batch-modes 类名与入口 .tab
  // 类名、data-bmode 属性与文字不变，保住既有页签绑定、面板打开等待与页签枚举断言的契约选择器；
  // codex 存量深链打开时内容区照常渲染 Codex 面板，左缘导航无高亮项）；原顶部头部行 .drawer-head
  // （横排页签 + 会话链接）退场；「去新建 Zcode / Codex 会话」链接组（BUG-20260910-005 引入）
  // 随迁内容区顶部右对齐工具行，位于待人工确认区、定时任务横幅之后、子面板内容之前。
  drawer.innerHTML = `
    <nav class="tabs batch-modes batch-rail" aria-label="任务模块导航">
      <button class="tab ${mode === 'refine' ? 'active' : ''}" data-bmode="refine">AI 分析</button>
      <button class="tab ${mode === 'develop' ? 'active' : ''}" data-bmode="develop">AI 开发</button>
      <button class="tab ${mode === 'summary' ? 'active' : ''}" data-bmode="summary">AI 总结</button>
      <button class="tab ${mode === 'translate' ? 'active' : ''}" data-bmode="translate">AI 翻译</button>
      <button class="tab ${mode === 'cron' ? 'active' : ''}" data-bmode="cron">定时任务</button>
    </nav>
    <div class="drawer-body">
      <div id="confirmArea" class="confirm-area hidden" role="region" aria-label="待人工确认" aria-live="polite"></div>
      ${f_cronRunBannerHtml()}
      <div class="batch-tools"><div class="ws-entry">${f_newSessionLinksHtml()}</div></div>
      ${mode === 'cron' ? f_renderCronPanel() : mode === 'refine' ? f_renderRefinePanel() : mode === 'summary' ? f_renderSummaryPanel() : mode === 'translate' ? f_renderTranslatePanel() : f_renderDevelopBody(q)}
    </div>`;
  f_renderConfirmArea(); // REQ-20260914-001：任务页置顶「待人工确认」挂起卡片
  f_bindBatchDrawer();
  f_bindDevStart(drawer); // REQ-20260908-010：统一开发启动入口（执行 Agent zcode / codex，仅子代理模式）
  if (mode === 'codex') f_bindCodexPanel(drawer);
  if (mode === 'cron') f_bindCronPanel(drawer); // REQ-20261030-001：定时任务面板交互绑定
}

/* ---------- REQ-20260906-024 模型与推理强度 ---------- */

// 目录 datalist：可搜索选择，也允许手动输入（标注尚未验证）——不把固定清单当账户可用列表
function f_cxModelDatalistHtml(listId) {
  const models = f_applicationActions().app.modelCatalog();
  return `<datalist id="${listId}">${models.map((m) => `<option value="${f_esc(m.slug)}">${f_esc(m.displayName || '')}</option>`).join('')}</datalist>`;
}

function f_cxInheritInfoHtml() {
  const { inh, i, loaded, resolved, missing, modelSource, effortSource } = f_applicationActions().app.inheritPresentation();
  if (!loaded) return '<p class="muted small">继承值未加载：点击「刷新配置」解析本机有效配置。</p>';
  if (!resolved) {
    return `<div class="notice warn">无法解析继承值（缺失：${f_esc(missing)}）。已阻止依赖该配置的新派发；可刷新配置或改为显式选择，不猜测默认模型。</div>`
      + `<p class="muted small">配置层：${(inh.layers || []).map((l) => `${f_esc(l.kind)}${l.exists ? '' : '（缺）'}`).join(' → ') || '无'} · 解析时间 ${f_fmtTime(inh.resolvedAt)}</p>`;
  }
  return `
    <div class="meta-grid cx-inherit-info">
      <div><label>模型</label><span><code>${f_esc(i.modelId)}</code>${f_applicationActions().app.cxModelInfo(i.modelId) ? '' : ' <span class="muted small">（目录未收录）</span>'}</span></div>
      <div><label>推理强度</label><span>${f_esc(i.reasoningEffort || '未设置')}</span></div>
      <div><label>来源</label><span>${f_esc(modelSource)} / 强度 ${f_esc(effortSource)}</span></div>
      <div><label>解析时间</label><span>${f_fmtTime(inh.resolvedAt)}</span></div>
    </div>
    <p class="muted small">按实际 CLI、CODEX_HOME、Profile 与项目 .codex 配置层解析；模型列表存在不等于账户可用。</p>`;
}

// 验证结果展示：绑定模型/强度；当前表单值与验证时不一致 → 标注需要重新验证（旧响应不覆盖新配置）
function f_cxVerificationHtml(modelId, effort) {
  const { lv, stale, passed } = f_applicationActions().app.verificationModel(modelId, effort);
  if (!lv) return '<p class="muted small">尚未进行真实验证（验证会产生一次模型请求，仅按钮触发）。</p>';
  const label = stale ? '需要重新验证（配置已变化，旧结果不适用）'
    : lv.ok ? `验证通过 · ${f_fmtTime(lv.at)}${lv.error ? '' : ''}`
    : `验证失败 · ${f_fmtTime(lv.at)}${lv.error ? ` · ${f_esc(String(lv.error).slice(0, 120))}` : ''}`;
  return `<div class="notice ${passed ? 'ok' : 'warn'}">${stale ? '⏳ ' : ''}${label}</div>`;
}

function f_cxModelBlockHtml(cfg) {
  const { sel, explicit, modelsOk, models, info, efforts } = f_applicationActions().app.modelBlockPresentation(cfg);
  return `
    <label class="field-inline">配置方式
      <select id="cxModelMode">
        <option value="inherit" ${explicit ? '' : 'selected'}>沿用本机配置</option>
        <option value="explicit" ${explicit ? 'selected' : ''}>指定模型</option>
      </select>
    </label>
    ${explicit ? `
      <div class="cx-model-form">
        <label class="field-inline">模型（可搜索，或手动输入 ID）
          <input id="cxModelId" list="cxModelList" value="${f_esc(sel.modelId || '')}" placeholder="如 gpt-6-astra" size="24">
          ${f_cxModelDatalistHtml('cxModelList')}
          ${info ? '' : '<span class="muted small">尚未验证（目录未收录或未加载；验证按钮可真实触发一次）</span>'}
        </label>
        <label class="field-inline">推理强度
          <input id="cxEffortId" list="cxEffortList" value="${f_esc(sel.reasoningEffort || '')}" placeholder="如 high" size="12">
          <datalist id="cxEffortList">${efforts.map((e) => `<option value="${f_esc(e)}">`).join('')}</datalist>
          ${info && info.efforts.length ? `<span class="muted small">该模型支持：${f_esc(info.efforts.join(' / '))}${info.defaultEffort ? `（默认 ${f_esc(info.defaultEffort)}）` : ''}</span>` : '<span class="muted small">该模型能力未知：强度不做兼容性冒认</span>'}
        </label>
        <div id="cxModelEffortHint" class="dep-error" aria-live="polite"></div>
        ${f_cxVerificationHtml(sel.modelId, sel.reasoningEffort)}
      </div>
    ` : `
      ${f_cxInheritInfoHtml()}
      <div class="dep-toolbar">
        <button type="button" class="btn" id="cxModelRefresh" title="重新解析本机有效配置（只读，不发模型请求）">刷新配置</button>
      </div>
      ${f_cxVerificationHtml('', '')}
    `}
    ${state.codex.models && !state.codex.models.ok
      ? `<div class="notice warn">模型目录加载失败：${f_esc(state.codex.models.reason || '未知原因')}。可手动输入模型 ID（标注尚未验证）。</div>`
      : ''}
    ${modelsOk ? `<p class="muted small">目录 ${models.length} 个模型（CLI 只读能力，${f_esc(state.codex.models.loadedAt ? f_fmtTime(state.codex.models.loadedAt) : '')}）；账户可用性以真实验证与实际运行为准。</p>` : ''}`;
}

// 待处理区（M11）：持久提示；关闭抽屉只关闭展示，修复并执行成功后才自动关闭
function f_renderCxPendingSection() {
  const items = state.codexPending.items || [];
  if (!items.length) return '';
  return `
    <section class="cx-pending">
      <h4>模型配置待处理（${items.length}）</h4>
      <ul class="cx-pending-list">
        ${items.map((p) => `
          <li class="batch-record">
            <span class="chip rs-blocked">${f_esc(window.ATBActions.dispatch.CX_PENDING_LABEL[p.kind] || p.kind)}</span>
            <span class="cid link" data-goto-item="${f_esc(p.itemId)}" role="button">${f_esc(p.itemId)}</span>
            ${p.runId ? `<span class="cid link" data-cxrun="${f_esc(p.runId)}" role="button" title="查看执行详情与日志">${f_esc(p.runId)}</span>` : '<span class="muted small">未启动执行</span>'}
            <span class="muted small">${f_esc(String(p.summary || '').slice(0, 120))} · ${f_fmtTime(p.updatedAt)}</span>
          </li>`).join('')}
      </ul>
      <p class="muted small">已暂停本项目 Codex 自动派发（不自动换模型/降级强度）。修复后在下方「检查设置」「重新验证」，或到执行详情「按原配置恢复本项 / 以新配置重试本项」。</p>
    </section>`;
}

// 任务模块 Codex 面板；q 为任务搜索词（runId/itemId/标题/执行来源，前端过滤，不匹配的执行记录隐藏）
function f_renderCodexPanel(q = '') {
  const c = state.codex;
  if (!c.status) return '<p class="muted">加载中…</p>';
  const st = c.status;
  const cfg = f_applicationActions().app.dispatchConfiguration();
  const pre = c.preflight;
  const cur = st.current;
  return `
    <section>
      <p class="muted small" style="margin:0 0 6px">Codex 后台自动派发：每项直接启动独立 codex exec 会话，事件与错误日志落盘、进程受管回收，结果在看板查看。</p>
      <div class="cx-head-line">
        <label class="switch-line" title="开启后看板服务串行取单：每项后台启动独立 codex exec 会话；关闭只停止领取新项，当前项继续">
          <input type="checkbox" id="cxToggle" ${st.enabled ? 'checked' : ''}>
          <b>自动派发</b>
        </label>
        <span class="muted small">项目并发 1 · 全服务并发 1</span>
      </div>
      ${st.paused ? `<div class="notice warn">${f_esc(st.pauseReason || '执行器已暂停')}</div>` : ''}
      ${st.recoveryNote && !cur ? `<div class="notice info">${f_esc(st.recoveryNote)}</div>` : ''}
      ${!cur && st.waiting ? `<div class="notice">${window.ATBActions.dispatch.cxWaitingText(st.waiting)}</div>` : ''}
    </section>
    ${cur ? f_renderCxCurrent(cur) : ''}
    ${f_renderCxPendingSection()}
    <section class="cx-config">
      <h4>运行配置</h4>
      <div class="cx-model-block">
        <h5>模型与推理强度</h5>
        ${f_cxModelBlockHtml(cfg)}
      </div>
      <label class="field-inline">CLI 路径
        <input id="cxCliPath" type="text" placeholder="自动探测（PATH / ChatGPT.app 内置）" value="${f_esc(cfg.cliPath || '')}" size="34">
      </label>
      <label class="field-inline">单项时限（分钟）
        <input id="cxTimeout" type="number" min="5" max="240" value="${cfg.timeoutMin}">
      </label>
      <label class="field-inline">网络重试次数
        <input id="cxRetries" type="number" min="0" max="3" value="${cfg.retries}">
      </label>
      <label class="field-inline" title="服务重启后核对通过时自动恢复取单（默认关闭）">
        <input type="checkbox" id="cxResumeRestart" ${cfg.resumeAfterRestart ? 'checked' : ''}> 重启后自动继续
      </label>
      <label class="field-inline" title="允许 Codex 在此项目没有 Git 仓库时执行，沙箱和审批沿用本机设置">
        <input type="checkbox" id="cxAllowNonGit" ${cfg.allowNonGit ? 'checked' : ''}> 允许非 Git 项目执行
      </label>
      <div class="dep-toolbar">
        <button type="button" class="btn" id="cxSaveCfg">保存配置</button>
        <span class="muted small">不在此收集任何密钥；沿用本机 codex 登录与模型配置。</span>
      </div>
    </section>
    <section class="cx-preflight">
      <h4>运行环境</h4>
      <div class="dep-toolbar">
        <button type="button" class="btn" id="cxPreflight">检查运行环境（静态）</button>
        <button type="button" class="btn" id="cxModelProbe" ${c.probing ? 'disabled' : ''} title="会真实发起一次最小 codex exec（消耗一次模型请求），需明确点击触发">验证模型可达</button>
      </div>
      ${pre ? `<ul class="cx-checks">${pre.checks.map((x) => `
        <li class="${x.ok ? 'ok' : 'bad'}">${x.ok ? '✓' : '✗'} ${f_esc(x.label)}<span class="muted small"> ${f_esc(x.detail || '')}</span></li>`).join('')}
      </ul><p class="muted small">${f_esc(pre.note || '')}</p>` : ''}
      ${c.modelProbe ? `<div class="notice ${c.modelProbe.ok ? 'ok' : 'warn'}">模型验证${c.modelProbe.ok ? '通过' : '失败'}：${f_fmtTime(new Date().toISOString())}${c.modelProbe.durationMs ? ` · ${Math.round(c.modelProbe.durationMs / 100) / 10}s` : ''}${c.modelProbe.finalMessage ? ` · 回复「${f_esc(c.modelProbe.finalMessage.slice(0, 40))}」` : c.modelProbe.error ? `<br>${f_esc(c.modelProbe.error)}` : ''}</div>` : ''}
    </section>
    ${f_renderCxRuns(q)}
    ${c.detail ? f_renderCxDetail() : ''}`;
}

function f_renderCxCurrent(cur) {
  const { phase, stopping } = f_applicationActions().app.codexCurrentModel(cur);
  return `
    <section class="cx-current">
      <h4>当前执行</h4>
      <div class="meta-grid">
        <div><label>条目</label><span><span class="cid link" data-goto-item="${f_esc(cur.itemId)}" role="button">${f_esc(cur.itemId)}</span> ${f_esc(f_shortOwner(cur.title || ''))}</span></div>
        <div><label>阶段</label><span>${stopping ? '<b>停止中…</b>' : f_esc(phase)}</span></div>
        <div><label>开始时间</label><span>${f_fmtTime(cur.startedAt)}</span></div>
        <div><label>最后事件</label><span>${cur.lastEventAt ? f_fmtTime(cur.lastEventAt) : '—'}</span></div>
        <div><label>尝试次数</label><span>${cur.attempts}（续跑/重试计入）</span></div>
        <div><label>会话 ID</label><span title="thread.started 提供的确切 ID；未获得不显示假 ID">${cur.threadId ? `<code>${f_esc(cur.threadId)}</code>` : '等待会话创建'}</span></div>
        <div><label>模型</label><span title="本次执行创建时的配置快照；续跑/重试保持不变">${cur.model ? `<code>${f_esc(cur.model)}</code> / ${f_esc(cur.reasoningEffort || '')} · ${f_esc(window.ATBActions.dispatch.CX_SOURCE_LABEL[cur.modelSource] || cur.modelSource || '')}` : '未记录'}</span></div>
      </div>
      <div class="drawer-actions batch-actions">
        <button type="button" class="btn warn" id="cxStopCurrent" ${stopping ? 'disabled' : ''}>停止当前执行</button>
        <span class="muted small">先请求中断，确认回收后显示「已中断」；收尾未确认不放锁、不派下一项。</span>
      </div>
    </section>`;
}

function f_renderCxRuns(q = '') {
  const { c, runs, hidden, moreAvailable } = f_applicationActions().app.codexRunsModel(q);
  const rows = runs.map((r) => `
    <li class="batch-record">
      <span class="chip rs-${f_esc(r.phase)}">${window.ATBActions.dispatch.CX_PHASE_LABEL[r.phase] || f_esc(r.phase)}</span>
      <span class="cid link" data-goto-item="${f_esc(r.itemId)}" role="button">${f_esc(r.itemId)}</span>
      <span class="cid link" data-cxrun="${f_esc(r.runId)}" role="button" title="查看执行详情（摘要/日志/最终回复/测试报告）">${f_esc(r.runId)}</span>
      <span class="muted small">${r.threadId ? '' : '无会话 ID · '}${(r.attempts || []).length || 0} 次尝试 · ${r.startedAt ? f_fmtTime(r.startedAt) : '—'}${r.result?.reason ? ` · ${f_esc(r.result.reason)}` : ''}</span>
    </li>`).join('');
  const more = moreAvailable
    ? `<button type="button" class="btn" id="cxMoreRuns">加载更多（${c.runs.length}/${c.runsTotal}）</button>`
    : `<span class="muted small">共 ${c.runsTotal} 条</span>`;
  return `
    <section>
      <h4>执行记录${hidden ? ` <span class="muted small">（${hidden} 条被搜索过滤）</span>` : ''}</h4>
      ${c.runsTotal ? `${runs.length ? `<ul class="batch-record-list">${rows}</ul>` : '<p class="muted small">没有匹配的执行记录，清空搜索恢复。</p>'}<div class="dep-foot">${more}</div>` : '<p class="muted small">（暂无执行记录）</p>'}
    </section>`;
}

// 以新配置重试本项（M12）：当前执行已收尾时展开新配置表单；按钮旁直接展示目标与影响范围
function f_cxRetryFormHtml(r) {
  if (!f_applicationActions().app.runDetailPresentation(r).canRetry) return '';
  const lastModel = r.modelSnapshot ? `${r.modelSnapshot.modelId} / ${r.modelSnapshot.reasoningEffort}` : '历史记录未记录';
  return `
    <details class="dep-settings cx-retry" id="cxRetryForm">
      <summary>需要改模型？以新配置重试本项</summary>
      <p class="muted small">原执行（${f_esc(r.runId)}，模型 ${f_esc(lastModel)}）与记录保留；本操作为本项建立关联的新执行，仍受互斥与会话恢复检查约束，重复点击只产生一次执行。</p>
      <label class="field-inline">配置方式
        <select id="cxRetryMode">
          <option value="explicit" selected>本项指定</option>
          <option value="inherit">继承项目设置 / 本机配置</option>
        </select>
      </label>
      <label class="field-inline">模型
        <input id="cxRetryModel" list="cxModelList" value="${f_esc(r.modelSnapshot ? r.modelSnapshot.modelId : '')}" placeholder="模型 ID" size="24">
      </label>
      <label class="field-inline">推理强度
        <input id="cxRetryEffort" value="${f_esc(r.modelSnapshot ? r.modelSnapshot.reasoningEffort : '')}" placeholder="如 high" size="12">
      </label>
      <div class="dep-foot">
        <span id="cxRetryTarget" class="muted small"></span>
        <button type="button" class="btn" id="cxRetryItem">以新配置重试本项</button>
      </div>
    </details>`;
}

function f_bindCxRetryForm(drawer, r) {
  const form = drawer.querySelector('#cxRetryForm');
  if (!form) return;
  const mode = drawer.querySelector('#cxRetryMode');
  const model = drawer.querySelector('#cxRetryModel');
  const effort = drawer.querySelector('#cxRetryEffort');
  const target = drawer.querySelector('#cxRetryTarget');
  const update = () => {
    if (target) target.textContent = f_applicationActions().app.retryTargetText(r.itemId, { mode: mode.value, modelId: model.value, reasoningEffort: effort.value });
  };
  for (const i_el of [mode, model, effort]) i_el.addEventListener('input', update);
  update();
  const btn = drawer.querySelector('#cxRetryItem');
  if (btn) btn.addEventListener('click', () => f_applicationActions().app.retryCodex(r.runId, { mode: mode.value, modelId: model.value, reasoningEffort: effort.value }, (busy) => { btn.disabled = busy; }));
}

// 读取模型表单为 modelSelection（显式时模型+强度成对；缺一按未填处理，后端 400 就地提示）
function f_cxReadModelForm(drawer, { forVerify = false } = {}) {
  return f_applicationActions().app.readModelForm({ mode: drawer.querySelector('#cxModelMode')?.value, modelId: drawer.querySelector('#cxModelId')?.value, reasoningEffort: drawer.querySelector('#cxEffortId')?.value });
}

function f_bindCxModelBlock(drawer, onRerender) {
  const modeSel = drawer.querySelector('#cxModelMode'), modelInput = drawer.querySelector('#cxModelId'), effortInput = drawer.querySelector('#cxEffortId');
  if (!modeSel) return;
  modeSel.addEventListener('change', () => { f_applicationActions().app.setModelDraft('mode', modeSel.value); (onRerender || f_renderBatchDrawer)(); });
  const refresh = drawer.querySelector('#cxModelRefresh');
  refresh?.addEventListener('click', () => f_applicationActions().app.refreshModelCatalog(onRerender || f_renderBatchDrawer, (busy) => { refresh.disabled = busy; }));
  modelInput?.addEventListener('input', () => {
    if (!effortInput) return;
    const { info, reset, hint } = f_applicationActions().app.updateModelEffort(modelInput.value, effortInput.value);
    const list = drawer.querySelector('#cxEffortList');
    if (list && info) list.innerHTML = info.efforts.map((e) => `<option value="${f_esc(e)}">`).join('');
    if (reset) effortInput.value = '';
    const i_el = drawer.querySelector('#cxModelEffortHint'); if (i_el) i_el.textContent = hint;
  });
  effortInput?.addEventListener('input', () => f_applicationActions().app.setModelDraft('effortId', effortInput.value));
}

function f_renderCxDetail() {
  const d = state.codex.detail;
  const r = d.run;
  const tabs = [
    ['summary', '摘要'], ['events', '执行日志'], ['stderr', '错误输出'], ['final', '最终回复'], ['report', '测试报告'],
  ];
  return `
    <section class="cx-detail">
      <h4>执行详情 · ${f_esc(r.runId)}</h4>
      <div class="batch-status-line">
        <span class="chip rs-${f_esc(r.phase)}">${window.ATBActions.dispatch.CX_PHASE_LABEL[r.phase] || f_esc(r.phase)}</span>
        <span class="cid link" data-goto-item="${f_esc(r.itemId)}" role="button">${f_esc(r.itemId)}</span>
        <span class="muted small">${r.threadId ? `会话 ${f_esc(r.threadId)}` : '无会话 ID'} · ${(r.attempts || []).length} 次尝试${r.result?.reason ? ` · ${f_esc(r.result.reason)}` : ''}</span>
        <button type="button" class="icon-btn" id="cxCloseDetail" title="收起详情">✕</button>
      </div>
      ${r.recoveryNote ? `<div class="notice info">${f_esc(r.recoveryNote)}</div>` : ''}
      <div class="drawer-actions batch-actions">
        ${f_applicationActions().app.runDetailPresentation(r).canResume
          ? '<button type="button" class="btn primary" id="cxResumeItem" title="使用已记录的确切会话 ID 与原配置快照续跑本项（不新开上下文）">按原配置恢复本项</button>'
          : '<span class="muted small">（仅记录了会话 ID 且已收尾的执行可恢复）</span>'}
        <button type="button" class="btn" disabled title="普通 codex exec 会话默认不进入桌面侧栏；可见性未验证前不提供跳转，请在看板查看日志">桌面入口未接通，请查看看板日志</button>
      </div>
      ${f_cxRetryFormHtml(r)}
      <nav class="tabs">${tabs.map(([k, label]) => `<button class="tab ${d.logName === k ? 'active' : ''}" data-cxlog="${k}">${label}</button>`).join('')}</nav>
      <div id="cxDetailBody">${f_cxDetaiBodyHtml()}</div>
    </section>`;
}

function f_cxDetaiBodyHtml() {
  const d = state.codex.detail;
  const r = d.run;
  if (d.logName === 'summary') {
    const ms = r.modelSnapshot || null;
    return `<pre class="batch-prompt" tabindex="0">${f_esc(JSON.stringify({
      runId: r.runId, itemId: r.itemId, phase: r.phase, threadId: r.threadId,
      startedAt: r.startedAt, endedAt: r.endedAt, retriesUsed: r.retriesUsed,
      cancelRequested: r.cancelRequested, result: r.result,
      modelSnapshot: ms || '历史记录未记录（创建于模型配置记录之前）',
      modelConfirmed: r.modelConfirmed || null, // M17：null = 按记录配置请求，实际模型未返回
      supersedes: r.supersedes || null,
      attempts: (r.attempts || []).map((a) => ({ no: a.attemptNo, kind: a.kind, pid: a.pid, exitCode: a.exitCode, signal: a.signal, lingerKilled: a.lingerKilled })),
    }, null, 2))}</pre>
    ${ms ? `<p class="muted small">请求模型 <code>${f_esc(ms.modelId)}</code> / 强度 ${f_esc(ms.reasoningEffort)} · 来源 ${f_esc(window.ATBActions.dispatch.CX_SOURCE_LABEL[ms.source] || ms.source || '')} · 快照时间 ${f_fmtTime(ms.resolvedAt)}${r.modelConfirmed ? ` · 运行时确认 <code>${f_esc(r.modelConfirmed)}</code>` : ' · 按记录配置请求，实际模型未返回'}</p>`
      : '<p class="muted small">该执行缺少模型快照（历史记录未记录）；恢复前需以新配置重试建立一次明确选择，不伪造旧模型。</p>'}`;
  }
  if (d.logName === 'report') {
    return d.testReport == null
      ? '<p class="muted">尚无测试报告（条目未上报）</p>'
      : `<pre class="batch-prompt" tabindex="0">${f_esc(d.testReport)}</pre>`;
  }
  if (d.logName === 'final') {
    return `<pre class="batch-prompt" tabindex="0">${d.logData ? f_esc(d.logData) : '尚无最终回复'}</pre>`;
  }
  return `<pre id="cxLogPre" class="batch-prompt" tabindex="0">${f_esc(d.logData || '')}</pre>
    <div class="dep-foot">${d.logEof && !d.logData ? '<span class="muted small">（暂无内容）</span>' : ''}${d.logEof ? '<span class="muted small">已到末尾</span>' : '<button type="button" class="btn" id="cxMoreLog">加载更多日志</button>'} <span class="muted small">已加载 ${d.logData.length} 字符（增量读取，不整载全量）</span></div>`;
}

function f_bindCodexPanel(drawer) {
  const toggle = drawer.querySelector('#cxToggle');
  toggle?.addEventListener('change', () => f_applicationActions().app.toggleDispatch(toggle.checked, (value) => { toggle.checked = value; }));
  drawer.querySelector('#cxSaveCfg')?.addEventListener('click', () => f_applicationActions().app.saveCodexSettings({
    cliPath: drawer.querySelector('#cxCliPath').value, timeoutMin: drawer.querySelector('#cxTimeout').value, retries: drawer.querySelector('#cxRetries').value,
    resumeAfterRestart: drawer.querySelector('#cxResumeRestart').checked, allowNonGit: drawer.querySelector('#cxAllowNonGit').checked, modelSelection: f_cxReadModelForm(drawer),
  }));
  f_bindCxModelBlock(drawer);
  drawer.querySelector('#cxPreflight')?.addEventListener('click', () => f_applicationActions().app.preflightDispatch());
  const probe = drawer.querySelector('#cxModelProbe');
  probe?.addEventListener('click', () => f_applicationActions().app.probeModel(f_cxReadModelForm(drawer), (busy) => { probe.disabled = busy; probe.textContent = busy ? '验证中…（真实最小执行）' : '验证模型可达'; }));
  drawer.querySelector('#cxStopCurrent')?.addEventListener('click', () => f_applicationActions().app.stopCodex());
  for (const i_el of drawer.querySelectorAll('[data-cxrun]')) i_el.addEventListener('click', () => f_applicationActions().app.openRunDetail(i_el.dataset.cxrun));
  drawer.querySelector('#cxMoreRuns')?.addEventListener('click', () => f_applicationActions().app.moreCodexRuns());
  drawer.querySelector('#cxCloseDetail')?.addEventListener('click', () => f_applicationActions().app.closeCodexDetail());
  for (const b of drawer.querySelectorAll('[data-cxlog]')) b.addEventListener('click', () => f_applicationActions().app.switchRunLog(b.dataset.cxlog));
  drawer.querySelector('#cxMoreLog')?.addEventListener('click', () => f_applicationActions().app.moreRunLog());
  drawer.querySelector('#cxResumeItem')?.addEventListener('click', () => f_applicationActions().app.resumeCodex());
  if (state.codex.detail?.run) f_bindCxRetryForm(drawer, state.codex.detail.run);
}


/* ---------- 任务运行面板二级页签（REQ-20260909-008） ---------- */

// 运行态四分区：概况（状态/通知/详情/计数/操作）、队列（待处理）、提示词、记录。
// 启动态（无进行中任务）不拆页签，保持启动区 + 队列单屏。
const TASK_PANES = [
  { key: 'overview', label: '概况' },
  { key: 'queue', label: '队列' },
  { key: 'prompt', label: '提示词' },
  { key: 'records', label: '记录' }];

// 二级页签壳：渲染页签行 + 四个分区，当前分区无 hidden、其余隐藏（沿用 .hidden class 口径）。
// 只组织布局，不拉数据（数据随 2 秒轮询更新，签名变化触发重渲染后按 store.pane 恢复当前分区）。
function f_taskPaneShell(scope, store, panes) {
  const cur = f_applicationActions().app.taskPaneOf(store);
  const tabs = TASK_PANES.map((p) => `<button type="button" class="tab task-pane-tab${cur === p.key ? ' active' : ''}" role="tab" aria-selected="${cur === p.key ? 'true' : 'false'}" data-task-pane="${p.key}" data-task-scope="${scope}">${p.label}</button>`).join('');
  const wrap = (p) => `<section class="task-pane${cur === p.key ? '' : ' hidden'}" data-pane="${p.key}" data-pane-scope="${scope}" role="tabpanel" aria-label="${p.label}">${panes[p.key] || ''}</section>`;
  return `
    <nav class="tabs task-subtabs" role="tablist" aria-label="任务分区">${tabs}</nav>
    ${TASK_PANES.map(wrap).join('')}`;
}

// 二级页签切换：纯前端行为（不发起请求、不弹确认）；当前页签写入对应面板的记忆
// （批量开发 state.batch.pane / 批量完善 state.refine.pane），一级页签来回切换与
// 轮询重渲染均不重置；失效页签（含 Codex 深链等无归属入口）回落「概况」。
function f_activateTaskPane(scope, pane) {
  pane = f_applicationActions().app.selectTaskPane(scope, pane);
  const drawer = f_$('#batchDrawer');
  if (!drawer) return;
  for (const b of drawer.querySelectorAll('.task-pane-tab')) {
    if (b.dataset.taskScope !== scope) continue; // 只动当前面板的页签（另一面板记忆不受影响）
    const on = b.dataset.taskPane === pane;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  }
  for (const p of drawer.querySelectorAll('.task-pane')) {
    if (p.dataset.paneScope !== scope) continue;
    p.classList.toggle('hidden', p.dataset.pane !== pane);
  }
}

/* ---------- 头部「去新建 XX 会话」入口（BUG-20260910-005，批量完善 / 批量开发共用） ---------- */

function f_newSessionLinksHtml() {
  const model = f_applicationActions().app.workspaceEntriesModel();
  if (model.failed) {
    return '<span class="ws-entry-state muted small">客户端检测失败：无法确认本机 Zcode / Codex 是否可用</span>'
      + '<a class="ws-entry-link" href="#" data-ws-retry title="重新检测本机 Zcode / Codex 客户端（只读存在性检查）">重新检测</a>'
      + '<span class="ws-entry-state muted small">或直接打开您使用的 Agent 客户端手动新建会话并粘贴提示词</span>';
  }
  if (!model.ready) {
    return '<span class="ws-entry-state muted small">正在检测本机 Agent 客户端…</span>';
  }
  return model.entries.map((c) => {
    if (c.missing) {
      return `<a class="ws-entry-link is-off" aria-disabled="true" data-new-session="${c.agent}" title="${f_esc(c.missingTitle)}">${c.label}<span class="ws-entry-note">（未检测到）</span></a>`;
    }
    if (c.noProject) {
      return `<a class="ws-entry-link is-off" aria-disabled="true" data-new-session="${c.agent}" title="未选择项目：请先在顶栏选择项目后再新建会话">${c.label}</a>`;
    }
    const url = c.url;
    return `<a class="ws-entry-link" href="${url}" data-new-session="${c.agent}" title="${f_esc(c.okTitle)}">${c.label}</a>`;
  }).join('');
}

function f_renderZcodeBatchPanel() {
  const data = state.batchData;
  // REQ-20261201-012：首帧占位已上移到 f_renderDevelopBody（「读取中… / 读取失败」），
  // 此分支仅作防御兜底，正常路径不可达。
  if (!data) return '<p class="muted">读取中…</p>';
  // REQ-20261201-012（README 界面展示 · 读取失败）：已有结果后刷新失败不清空上一次读取的内容，
  // 顶部提示失败原因；下一次读取成功自动消失。
  const refreshError = state.batch.error
    ? `<div class="notice warn">读取失败：${f_esc(state.batch.error)}（显示的是上一次读取的结果）</div>`
    : '';
  if (!data.batch) {
    // 无任务：启动区（renderDevStartBar 已含「启动」按钮）+ 待处理队列（最近 2 条）
    const { stats, queue } = f_applicationActions().app.developmentStartModel(data);
    return `${refreshError}
      <section class="batch-create">
        <div class="batch-stats">已计划候选 <b>${stats.candidates}</b>（最旧优先，实时读取；运行中新置计划的条目自动进入队列）</div>
        ${stats.candidates ? '' : '<div class="notice">暂无已计划候选：请先在看板接受条目，并在详情页「移入计划」（仅已计划且未被认领的条目进入实时队列）。</div>'}
      </section>
      ${f_pendingQueueHtml(queue, { action: '待开发' })}`;
  }
  const { b, counts, rec, nextCandidates, terminal, batchDone, abnormal, extraParts, nextDisabled, nextTitle, currentLabel } = f_applicationActions().app.developPanelModel(data);
  const currentText = rec
    ? `<span class="cid link" data-goto-item="${f_esc(rec.itemId)}" role="button">${f_esc(rec.itemId)}</span> ${f_esc(f_shortOwner(rec.title))}`
    : currentLabel;
  // REQ-20260909-008：运行态按二级页签归组（概况/队列/提示词/记录），单屏切换不再长滚动；
  // 当前分区记忆在 state.batch.pane，一级页签切换与轮询重渲染均不重置
  // REQ-20260913-003：去批次概念——概况不再显示轮次编号 chip；轮次排队节与相关排队/删除
  // 入口随批次排队能力一并移除；队列分区仅保留实时待处理队列。
  return f_taskPaneShell('develop', state.batch, {
    overview: `
      ${refreshError}
      <h4 class="dev-loop">AI 开发 loop</h4>
      <div class="batch-status-line">
        <span class="chip batch-st ${b.aborted ? 's-aborted' : `s-${f_esc(b.status)}`}">${b.aborted ? '已终止' : window.ATBActions.tasks.batchStatusLabel(b.status)}</span>
        <span class="muted small">${window.ATBActions.tasks.taskAgentModeText(b)} · 创建 ${f_fmtTime(b.createdAt)}</span>
      </div>
      ${data.nextAction === 'needs_attention' ? `<div class="notice warn">${f_esc(data.notice || '执行状态待核对')}</div>` : ''}
      ${f_confirmQueueBannerHtml('develop', data)}
      ${b.aborted ? '<div class="notice warn">任务已人工终止：本轮全部处理记录已保留；在途子代理请在对应子代理会话人工停止。</div>' : ''}
      ${b.pauseRequested ? '<div class="notice info">已请求暂停后续领取：当前项继续执行，完成后暂停，不再领取下一项。</div>' : ''}
      ${batchDone && !b.aborted ? `<div class="notice ok">${f_esc(data.notice || '本轮已处理完毕')}</div>` : ''}
      ${batchDone || b.aborted ? `<div class="drawer-actions batch-actions">
        <button type="button" class="btn primary" id="batchNext" ${nextDisabled ? `disabled title="${nextTitle}"` : `title="${nextTitle}"`}>启动新一轮</button>
      </div>` : ''}
      <section class="meta-grid">
        <div><label>当前条目</label><span>${currentText}</span></div>
        <div><label>子代理会话</label><span>${rec ? f_esc(rec.owner) : '—'}</span></div>
        <div><label>开始时间</label><span>${rec ? f_fmtTime(rec.createdAt) : '—'}</span></div>
        <div><label>耗时</label><span>${rec ? `已用时 ${f_fmtElapsed(rec.createdAt)}` : '—'}</span></div>
        <div><label>最后活动</label><span>${f_fmtTime(b.lastActivityAt)}</span></div>
      </section>
      ${f_taskStatsLine(f_applicationActions().app.developPanelModel().stats)}
      <div class="drawer-actions batch-actions">
        ${data.current ? `<button type="button" class="btn" id="batchForceCloseout" title="子代理会话已意外中断、不再交回执时使用：释放实施锁，条目回到已计划，可重新领取">强制收尾</button>` : ''}
        ${!batchDone && !b.aborted ? '<button type="button" class="btn danger" id="batchAbort" title="停止派发后续项；本轮记录保留；在途子代理需在对应会话人工停止">终止本轮</button>' : ''}
      </div>
      <p class="muted small">「暂停后续领取」只阻止领取下一项（当前项继续）；立即停止正在运行的工具请到 Zcode 原生任务界面操作。</p>`,
    // 队列分区：仅实时待处理队列（终态待处理记 0，给空态说明而非空白）
    queue: !terminal
      ? f_pendingQueueHtml(data.pending || [], { action: '待开发' })
      : '<p class="muted small" style="margin:2px 0 0">任务已收尾：本轮待处理队列已清空。</p>',
    prompt: `
      <div class="batch-prompt-block">
        <div class="dep-toolbar">
          <span class="muted small">主调度提示词（在本项目的 Agent 会话粘贴发送，提示词通用）：</span>
          <button type="button" class="btn" id="batchRecopy" title="复制失败可重试；重试复制不会创建新任务">重新复制</button>
          <button type="button" class="btn" id="batchResumeCopy" title="主会话退出/压缩后，新会话用同一提示词续接">复制续接提示词</button>
        </div>
        <pre id="batchPrompt" class="batch-prompt" tabindex="0">${f_esc(b.prompt)}</pre>
      </div>`,
    records: f_runAttemptsHtml(data.records, data.recordsTotal, 'develop'),
  });
}


function f_renderRefinePanel() {
  // REQ-20261216-003：AI 分析并行上限按任务设置「AI 分析并发度」生效值展示——服务端随
  // /api/refine/current 下发（refineConcurrency），旧缓存无该字段时回退 3，不再用前端写死常量。
  const data = state.refine.data;
  const i_REFINE_PARALLEL_LIMIT = Number(data && data.refineConcurrency) || 3;
  // REQ-20261201-012（README 界面展示 · 加载中 / 读取失败）：首帧显示「读取中…」、失败显示
  // 「读取失败：原因」+「重试」（f_refineLoopPlaceholderHtml），不再停在「加载中…」。
  if (!data) return f_refineLoopPlaceholderHtml();
  const { candidates: cands, canStart } = f_applicationActions().app.refineStartModel(data);
  // REQ-20261201-012：已有结果后刷新失败不清空上一次读取的内容，顶部提示失败原因；下一次读取成功自动消失。
  const refreshError = state.refine.error
    ? `<div class="notice warn">读取失败：${f_esc(state.refine.error)}（显示的是上一次读取的结果）</div>`
    : '';
  if (!data.batch) {
    return `${refreshError}
      <section class="batch-create refine-create">
        <h4 class="dev-loop">AI 分析 loop</h4>
        <p class="muted small" style="margin:0 0 6px">AI 分析：对已接受条目批量补全文档——需求补 README（描述 + 验收标准；涉及 UI 需含界面展示），Bug 补现象/复现步骤/期望行为/验收说明（涉及 UI 的 Bug 同样须提供可交互 ui-demo.html 演示）。派子代理只补文档：条目保持已接受、不写业务源码、未知事实标「待确认」。</p>
        <div class="batch-stats">候选：已接受未完善 <b>${cands.length}</b> 项（每轮实时读取，含本轮新接受的单）</div>
        ${canStart ? `
        <div class="dep-toolbar">
          <button type="button" class="btn primary" id="refineCreate" title="复制调度提示词并开始一轮（子代理模型跟随主调度会话）">开始</button>
        </div>
        <p class="muted small">启动 = 创建任务并复制主调度提示词（复制成功 ≠ 执行中，登记运行后才算执行中）；提示词通用，可在任意一种 Agent 会话粘贴执行；条目保持 accepted，不占实施互斥。</p>` : `<div class="notice">暂无可完善候选：已接受条目均已完善（或尚无已接受条目）。</div>`}
      </section>
      ${f_pendingQueueHtml(cands, { action: '待完善' })}`;
  }
  const { b, counts, actives, lastReceipt, batchDone, doneNoticeOnly, batchTerminal, nextCands, nextDisabled, nextTitle, currentText } = f_applicationActions().app.refinePanelModel(data);
  const activeCardsHtml = actives.map((r) => `
      <div class="refine-run-card">
        <span class="cid link" data-goto-item="${f_esc(r.itemId)}" role="button" title="点击跳转条目详情">${f_esc(r.itemId)}</span>
        <span class="refine-run-title">${f_esc(f_shortOwner(r.title || ''))}</span>
        <span class="kv">子代理会话 ${f_esc(r.owner)}</span>
        <span class="kv">开始时间 ${f_fmtTime(r.createdAt)}</span>
        <span class="kv">已用时 ${f_fmtElapsed(r.createdAt)}</span>
      </div>`).join('');
  return f_taskPaneShell('refine', state.refine, {
    overview: `
      ${refreshError}
      <h4 class="dev-loop">AI 分析 loop</h4>
      <div class="batch-status-line">
        <span class="chip batch-st ${b.aborted ? 's-aborted' : `s-${f_esc(b.status)}`}">${b.aborted ? '已终止' : window.ATBActions.tasks.batchStatusLabel(b.status)}</span>
        <span class="muted small">${window.ATBActions.tasks.taskAgentModeText(b)} · 创建 ${f_fmtTime(b.createdAt)}</span>
      </div>
      ${data.notice && !doneNoticeOnly ? `<div class="notice">${f_esc(data.notice)}</div>` : ''}
      ${f_confirmQueueBannerHtml('analyze', data)}
      ${b.aborted ? '<div class="notice warn">任务已人工终止：本轮全部处理记录已保留；在途子代理请在对应子代理会话人工停止；终止后可立即「启动新一轮」。</div>' : ''}
      ${b.pauseRequested ? '<div class="notice info">已请求暂停后续领取：当前项继续执行，完成后暂停，不再领取下一项。</div>' : ''}
      ${batchDone && !b.aborted ? `<div class="notice ok">${f_esc(data.notice || '本轮完善队列已处理完毕（条目均保持已接受，后续流转由人工判断）')}</div>` : ''}
      ${batchDone || b.aborted ? `<div class="drawer-actions batch-actions">
        <button type="button" class="btn primary" id="refineNext" ${nextDisabled ? `disabled title="${nextTitle}"` : `title="${nextTitle}"`}>启动新一轮</button>
      </div>` : ''}
      ${actives.length ? `
      <div class="refine-active-head" title="并行槽位：同时在途上限 ${i_REFINE_PARALLEL_LIMIT}，超出时 refine next 返回等待回执提示">在途子代理 <b>${actives.length}</b>/${i_REFINE_PARALLEL_LIMIT}</div>
      ${activeCardsHtml}
      <section class="meta-grid">
        <div><label>最近回执</label><span class="small" title="${f_esc(String(lastReceipt ? (lastReceipt.summary || lastReceipt.reason || '') : ''))}">${f_esc(f_shortOwner(String(lastReceipt ? (lastReceipt.summary || lastReceipt.reason || '—') : '—')))}</span></div>
        <div><label>最后活动</label><span>${f_fmtTime(b.lastActivityAt)}</span></div>
      </section>` : `
      <section class="meta-grid">
        <div><label>当前条目</label><span>${currentText}</span></div>
        <div><label>子代理会话</label><span>—</span></div>
        <div><label>开始时间</label><span>—</span></div>
        <div><label>耗时</label><span>—</span></div>
        <div><label>最近回执</label><span class="small" title="${f_esc(String(lastReceipt ? (lastReceipt.summary || lastReceipt.reason || '') : ''))}">${f_esc(f_shortOwner(String(lastReceipt ? (lastReceipt.summary || lastReceipt.reason || '—') : '—')))}</span></div>
        <div><label>最后活动</label><span>${f_fmtTime(b.lastActivityAt)}</span></div>
      </section>`}
      ${f_taskStatsLine(f_applicationActions().app.refinePanelModel().stats)}
      <div class="drawer-actions batch-actions">
        ${!batchDone && !b.aborted ? '<button type="button" class="btn danger" id="refineAbort" title="停止派发后续项；本轮记录保留；在途子代理需在对应会话人工停止">终止本轮</button>' : ''}
      </div>`,
    // 队列分区：待完善队列（终态给空态说明而非空白）
    queue: !batchTerminal
      ? f_pendingQueueHtml(data.candidates || [], { action: '待完善' })
      : '<p class="muted small" style="margin:2px 0 0">任务已收尾：待完善队列已清空（条目保持已接受）。</p>',
    prompt: b.prompt ? `
      <div class="batch-prompt-block">
        <div class="dep-toolbar">
          <span class="muted small">主调度提示词（在本项目的 Agent 会话粘贴发送，提示词通用）：</span>
          <button type="button" class="btn" id="refineRecopy" title="重试复制不会创建新任务">重新复制</button>
        </div>
        <pre id="refinePrompt" class="batch-prompt" tabindex="0">${f_esc(b.prompt)}</pre>
      </div>` : '<p class="muted small">暂无调度提示词。</p>',
    records: f_runAttemptsHtml(data.records, data.recordsTotal, 'refine'),
  });
}

// AI 总结面板：进行中（进度条 + 当前文件 + 独立锁标注）/ 失败（原因 + 可重启指引）/
// 已完成 / 空态。入口在发布模块「文档编写」页（点击 AI 总结复制提示词启动），本面板只读展示。
const SUMMARY_PHASE_LABEL = { running: '进行中', done: '已完成', failed: '失败' };

function f_renderSummaryPanel() {
  const { run, n, total, pct, running, failed } = f_applicationActions().app.docsTaskPresentation('summary');
  if (!run) {
    return `
      <section class="batch-create summary-create">
        <p class="muted small" style="margin:0 0 6px">AI 总结：发布文档流水线「总结 → 审查 → 提交」的第一段——对当前版本发布文档（README / CHANGELOG / FEATURES / AGENTS × 语言集，默认中英）逐文件总结，完成后进入人工审查。使用独立锁（summary.lock），与 AI 分析、AI 开发互不占用，三者可同时进行。</p>
        <div class="notice">暂无进行中的 AI 总结任务（空态）——到发布模块「文档编写」页点击「AI 总结」启动。</div>
      </section>`;
  }
  const head = `
      <div class="batch-status-line">
        <span class="chip batch-st ${running ? 's-running' : failed ? 's-aborted' : 's-finished'}">${SUMMARY_PHASE_LABEL[run.phase] || run.phase}</span>
        <span class="muted small">AI 总结 · ${f_esc(run.verId)} · 执行 ${f_esc(run.runId)} · 创建 ${f_fmtTime(run.createdAt)}</span>
      </div>`;
  if (running) {
    return `
      <section>
        ${head}
        <div class="task-progress"><div class="task-progress-bar"><i style="width:${pct}%"></i></div><span class="muted small">${n}/${total}</span></div>
        <p class="small" style="margin:6px 0">当前：<code>${f_esc(run.currentFile || '—')}</code>${run.currentFile ? '（正在总结）' : '（等待下一文件回执）'}</p>
        <p class="muted small">锁：summary（独立锁，与 AI 分析 / AI 开发隔离，互不占用） · 执行会话 ${f_esc(run.owner)}</p>
        <p class="muted small">进度由执行子代理经 atb summary file 逐文件回执，本面板随轮询自动刷新；完成后到发布模块「文档编写」页人工审查并提交。</p>
        <div class="drawer-actions" style="justify-content:flex-end">
          <button type="button" class="btn danger" id="summaryAbort" title="中断收尾：残留「正在总结」回退、已完成文件保留、释放独立锁 summary；在途子代理需在对应会话人工停止">终止任务</button>
        </div>
      </section>`;
  }
  if (failed) {
    return `
      <section>
        ${head}
        <div class="notice warn">AI 总结中断：${f_esc(run.reason || '未知原因')}——文件状态不悬挂在「正在总结」，可到发布模块「文档编写」页再次点击「AI 总结」续跑（已总结完成的文件保留待审核状态）。</div>
        <p class="muted small">中断时间 ${f_fmtTime(run.finishedAt || run.updatedAt)} · 执行会话 ${f_esc(run.owner)} · 锁已释放（summary）。</p>
      </section>`;
  }
  return `
      <section>
        ${head}
        <div class="notice ok">AI 总结已完成：${n}/${total} 个文件已总结（未总结的文件可在审查中直接处理），全部进入「已总结待审核」，等待人工审查。</div>
        ${run.summary ? `<p class="small"><span class="muted small">要点：</span> ${f_esc(run.summary)}</p>` : ''}
        <p class="muted small">完成时间 ${f_fmtTime(run.finishedAt || run.updatedAt)} · 下一步：发布模块「文档编写」页「审查」→「提交」。</p>
      </section>`;
}

// AI 翻译面板：进行中（进度条 + 当前文件 + 独立锁标注）/ 失败（原因 + 可续跑指引）/
// 已完成 / 空态。入口在发布模块「文档编写」页（默认语言四文件全部审核后点击 AI 翻译复制
// 提示词启动），本面板只读展示。
const TRANSLATE_PHASE_LABEL = { running: '进行中', done: '已完成', failed: '失败' };

function f_renderTranslatePanel() {
  const { run, n, total, pct, running, failed } = f_applicationActions().app.docsTaskPresentation('translate');
  if (!run) {
    return `
      <section class="batch-create summary-create">
        <p class="muted small" style="margin:0 0 6px">AI 翻译：文档编写三阶段的第二段——默认语言四文件全部人工审核后，以已审核的默认语言文档为唯一翻译基准，逐文件产出剩余语言文档，完成后进入人工审查。使用独立锁（translate.lock），与 AI 总结、AI 分析、AI 开发互不占用，可同时进行。</p>
        <div class="notice">暂无进行中的 AI 翻译任务（空态）——到发布模块「文档编写」页默认语言审核完毕后点击「AI 翻译」启动。</div>
      </section>`;
  }
  const head = `
      <div class="batch-status-line">
        <span class="chip batch-st ${running ? 's-running' : failed ? 's-aborted' : 's-finished'}">${TRANSLATE_PHASE_LABEL[run.phase] || run.phase}</span>
        <span class="muted small">AI 翻译 · ${f_esc(run.verId)} · 执行 ${f_esc(run.runId)} · 创建 ${f_fmtTime(run.createdAt)}</span>
      </div>`;
  if (running) {
    return `
      <section>
        ${head}
        <div class="task-progress"><div class="task-progress-bar"><i style="width:${pct}%"></i></div><span class="muted small">${n}/${total}</span></div>
        <p class="small" style="margin:6px 0">当前：<code>${f_esc(run.currentFile || '—')}</code>${run.currentFile ? '（正在翻译）' : '（等待下一文件回执）'}</p>
        <p class="muted small">锁：translate（独立锁，与 AI 总结 / AI 分析 / AI 开发隔离，互不占用） · 执行会话 ${f_esc(run.owner)}</p>
        <p class="muted small">进度由执行子代理经 atb translate file 逐文件回执，本面板随轮询自动刷新；完成后到发布模块「文档编写」页人工审查。</p>
        <div class="drawer-actions" style="justify-content:flex-end">
          <button type="button" class="btn danger" id="translateAbort" title="中断收尾：残留「正在翻译」回退、已完成文件保留、释放独立锁 translate；在途子代理需在对应会话人工停止">终止任务</button>
        </div>
      </section>`;
  }
  if (failed) {
    return `
      <section>
        ${head}
        <div class="notice warn">AI 翻译中断：${f_esc(run.reason || '未知原因')}——文件状态不悬挂在「正在翻译」，可到发布模块「文档编写」页再次点击「AI 翻译」续跑（已翻译完成的文件保留待审核状态）。</div>
        <p class="muted small">中断时间 ${f_fmtTime(run.finishedAt || run.updatedAt)} · 执行会话 ${f_esc(run.owner)} · 锁已释放（translate）。</p>
      </section>`;
  }
  return `
      <section>
        ${head}
        <div class="notice ok">AI 翻译已完成：${n}/${total} 个文件已翻译（未翻译的文件可在审查中直接处理），全部进入「已翻译待审核」，等待人工审查。</div>
        ${run.summary ? `<p class="small"><span class="muted small">要点：</span> ${f_esc(run.summary)}</p>` : ''}
        <p class="muted small">完成时间 ${f_fmtTime(run.finishedAt || run.updatedAt)} · 下一步：发布模块「文档编写」页「审查」→「提交」。</p>
      </section>`;
}

/* ---------- REQ-20261030-001 定时任务（任务模块「定时任务」页签 + 全局「定时测试结果」区） ---------- */
// 数据源：/api/cron-tasks（当前项目任务 + 运行中指示）与 /api/cron/global（跨项目结果聚合），
// 经主轮询 f_refreshCronTasks 刷新（签名剪枝，无变化不重绘）；服务端受控执行，页面只做展示与操作。

let cronTasksSig = '';       // 任务列表载荷签名（无变化不重绘定时任务分区，BUG-20261205-002）
let cronGlobalSig = '';      // 全局聚合载荷签名（无变化不重绘结果区）
let cronFormOpen = false;    // 新建 / 编辑表单显示态（保存成功或取消后关闭）
let cronFormEditId = null;   // 编辑中的任务 id（null = 新建）
let cronFormError = '';      // 表单校验错误（服务端 400 可读原因，即时显示、不清空已填内容）
// REQ-20261214-003「脚本设置」提示区（SPEC-02）：新建保存被 409 拒（缺脚本 / package.json 不可读）
// 时由服务端响应装载，确认 / 取消 / 表单关闭即清空；cronSetupPending 防双击重复确认（禁用窗口内
// 不再发第二个请求）；cronScriptNotice 是创建成功后的一次性「请检查并提交 package.json」提醒
let cronSetupState = null;   // null 或 { pkgAvailable: boolean, missingScripts: [{key,command,purpose}] }
let cronSetupPending = false;
let cronFormPending = false; // 保存按钮防双击（REQ-20261218-006 SPEC-07 后直接创建也走保存按钮：
                             // 禁用窗口内不再发第二个请求，防重复创建；口径同 cronSetupPending）
let cronScriptNotice = '';
const f_cronRunRequests = new Map(); // 按项目及任务保留提交状态与拒绝提示
const cronExpanded = new Set(); // 已展开「查看输出」的历史运行 id（全局面板）
// REQ-20261204-002 运行结果区的页面状态：展开以运行 id 为键（最近一次与历史行同键空间），
// 轮询重绘后原样恢复（SPEC-12）。最近一次的数据随列表自带（含输出），展开即登记为已读到，
// 它以后进入历史不必再读；历史行明细按需读取（读取中 / 失败原因 / 已读到三态并存），
// 同一轮只发一次请求，只有失败后的「重试」才会再发（SPEC-02 / SPEC-11）
const cronResultExpanded = new Set();  // 已展开明细的运行 id（结果区最近一次 + 历史行）
const cronResultHistoryOpen = new Set(); // 历史运行列表已展开的任务 id（默认收起）
const cronResultCache = new Map();     // 已读到的完整明细（运行 id → 运行展示面）
const cronResultLoading = new Map();   // 读取中的运行 id（单飞：在途不重复发请求）
const cronResultError = new Map();     // 读取失败原因（运行 id → 服务端可读文案）

// 界面显示口径「MM-DD HH:mm」（本地时区，README SPEC-03 时间字段口径）
function f_cronPad(n) { return String(n).padStart(2, '0'); }
function f_cronTime(iso) {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return '—';
  return `${f_cronPad(d.getMonth() + 1)}-${f_cronPad(d.getDate())} ${f_cronPad(d.getHours())}:${f_cronPad(d.getMinutes())}`;
}
// 账本时间为 ISO UTC；延后说明与复制文本同时给出 UTC 时刻，便于与账本 / 日志对读
function f_cronUtcHm(iso) {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  return `${f_cronPad(d.getUTCHours())}:${f_cronPad(d.getUTCMinutes())}`;
}
function f_cronDuration(ms) {
  // BUG-20261204-007（EXPECT-03）：运行中未落终态的 durationMs 是 null，Number(null) 得 0 会冒充
  // 「0ms」这种偏小固定值——先判空显示「—」；已结束轮次真实的数值 0 仍按 0ms 展示
  if (ms == null) return '—';
  const n = Number(ms);
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 1000) return `${n}ms`;
  const s = Math.round(n / 1000);
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m${s % 60}s`;
}

// ---------- REQ-20261204-001 定时测试运行进度（阶段块） ----------
// 四个阶段固定顺序（账本 stages 字段），阶段名 / 状态结论 / 图标 / 配色按 README 数据口径；
// 本文件只产出中文文案，英文由外置翻译层按词典整词替换。

const f_CRON_STAGES = [
  { key: 'lint', name: '静态检查（lint）' },
  { key: 'test', name: '全量测试' },
  { key: 'rerun', name: '失败重跑' },
  { key: 'summary', name: '本轮结论' },
];
const f_CRON_STAGE_STATUS_TEXT = {
  running: '进行中',
  passed: '通过',
  failed: '失败',
  unknown: '无法判断',
  aborted: '已终止',
  'had-failures': '有失败',
  'not-run': '未执行',
  'not-needed': '无需重跑',
  'passed-after-rerun': '重跑后通过',
  'failures-remain': '仍有失败',
  pending: '等待中',
};
const f_CRON_STAGE_ICON = {
  running: '●',
  passed: '✓',
  'not-needed': '✓',
  'passed-after-rerun': '✓',
  failed: '✕',
  'had-failures': '✕',
  'failures-remain': '✕',
  unknown: '?',
  aborted: '■',
  'not-run': '○',
  pending: '○',
};
// 行配色：进行中高亮、通过绿、失败红、等待 / 未执行 / 无法判断灰、已终止灰块（沿用主题变量）
const f_CRON_STAGE_TONE = {
  running: 'inprogress',
  passed: 'ok',
  'not-needed': 'ok',
  'passed-after-rerun': 'ok',
  failed: 'warn',
  'had-failures': 'warn',
  'failures-remain': 'warn',
  pending: 'muted',
  'not-run': 'muted',
  unknown: 'muted',
  aborted: 'muted',
};
// 显示「开始时刻 · 耗时」的阶段结论；等待中 / 未执行 / 无需重跑 / 无法判断不显示时间
//（无法判断连「未记录」也不显示——README 数据口径）
const f_CRON_STAGE_TIME_STATUSES = new Set(['passed', 'failed', 'had-failures', 'passed-after-rerun', 'failures-remain', 'aborted']);

// 阶段时刻（页面所在时区，显示到秒——README 数据口径）
function f_cronClockText(iso) {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  return `${f_cronPad(d.getHours())}:${f_cronPad(d.getMinutes())}:${f_cronPad(d.getSeconds())}`;
}

// 阶段时长文字（中文长写法：不足 1 秒 / N 秒 / M 分 SS 秒 / H 小时 MM 分；未记录按数据口径）。
// 与既有总耗时 f_cronDuration 的紧凑写法并存——后者用于最近一次说明 / 复制文本 / 历史行，本单不改
function f_cronStageDurationText(ms) {
  if (ms == null) return '未记录'; // 耗时未记录（Number(null) 是 0，不能让它冒充不足 1 秒）
  const n = Number(ms);
  if (!Number.isFinite(n) || n < 0) return '未记录';
  if (n < 1000) return '不足 1 秒';
  const totalSec = Math.floor(n / 1000);
  if (totalSec < 60) return `${totalSec} 秒`;
  const totalMin = Math.floor(totalSec / 60);
  if (totalMin < 60) return `${totalMin} 分 ${f_cronPad(totalSec % 60)} 秒`;
  return `${Math.floor(totalMin / 60)} 小时 ${f_cronPad(totalMin % 60)} 分`;
}

// 阶段进度块（全局摘要卡、历史展开、任务模块任务列表下方三处共用同一份，保证内容一致）。
// 运行中在上方显示「开始 <时刻> · 已用 <累计>」一行；旧记录没有 stages 时不渲染（SPEC-08）。
// data-cron-stages 值为运行 id、data-cron-stages-start / data-cron-stage-dur 缓存上次写入的
// 中文时间文字，供 f_patchCronStageElapsed 就地更新（刷新只更新时间文字，不重建结果区——SPEC-02）
function f_cronStagesHtml(run, runId) {
  const stages = run && run.stages;
  if (!stages || typeof stages !== 'object') return '';
  const isRunning = run.status === 'running';
  const headText = `开始 ${f_cronClockText(run.startedAt)} · 已用 ${f_cronStageDurationText(run.elapsedMs)}`;
  const head = isRunning
    ? `<div class="cron-stages-start" data-cron-stages-start="${f_esc(headText)}">${f_esc(headText)}</div>`
    : '';
  const rows = f_CRON_STAGES.map(({ key, name }) => {
    const st = stages[key];
    if (!st || typeof st !== 'object') return '';
    const status = String(st.status || 'pending');
    const showTime = status === 'running' || f_CRON_STAGE_TIME_STATUSES.has(status);
    const clock = f_cronClockText(st.startedAt);
    const durText = status === 'running' ? `已用 ${f_cronStageDurationText(st.elapsedMs)}` : f_cronStageDurationText(st.durationMs);
    const progress = key === 'rerun' && status === 'running' && st.fileCount
      ? `<span class="cron-stage-progress">第 ${Number(st.round) || 1} 轮 · 第 ${Number(st.fileIndex) || 1} / ${Number(st.fileCount)} 个文件</span>`
      : '';
    const timeHtml = showTime
      ? `<span class="cron-stage-time">${clock ? `<span class="cron-stage-clock">${f_esc(clock)}</span><span class="cron-stage-sep"> · </span>` : ''}<span class="cron-stage-dur"${status === 'running' ? ` data-cron-stage-dur="${f_esc(durText)}"` : ''}>${f_esc(durText)}</span></span>`
      : '';
    return `
      <div class="cron-stage ${f_CRON_STAGE_TONE[status] || 'muted'}" data-stage="${key}">
        <span class="cron-stage-icon">${f_CRON_STAGE_ICON[status] || '○'}</span>
        <span class="cron-stage-name">${f_esc(name)}</span>
        <span class="cron-stage-status">${f_esc(f_CRON_STAGE_STATUS_TEXT[status] || status)}</span>
        ${progress}
        ${timeHtml}
      </div>`;
  }).join('');
  return `<div class="cron-stages" data-cron-stages="${f_esc(runId || (run && run.id) || '')}" aria-label="定时测试进度">${head}${rows}</div>`;
}

// 运行中的阶段进度：就地把已用时间文字更新为最新轮询值（已用毫秒随每次轮询变化；阶段与结论
// 未变时不重建结果区——已展开的历史运行保持展开、键盘焦点不丢失，SPEC-02）。data-* 里缓存的
// 上次中文文字与本次一致时跳过，不制造多余 DOM 改写
function f_patchCronStageElapsed() {
  for (const block of document.querySelectorAll('[data-cron-stages]')) {
    const run = f_cronFindRunViewById(block.getAttribute('data-cron-stages'));
    if (!run || run.status !== 'running' || !run.stages) continue;
    const head = block.querySelector('[data-cron-stages-start]');
    if (head) {
      const text = `开始 ${f_cronClockText(run.startedAt)} · 已用 ${f_cronStageDurationText(run.elapsedMs)}`;
      if (head.getAttribute('data-cron-stages-start') !== text) {
        head.setAttribute('data-cron-stages-start', text);
        head.textContent = text;
      }
    }
    for (const { key } of f_CRON_STAGES) {
      const st = run.stages[key];
      if (!st || st.status !== 'running') continue;
      const dur = block.querySelector('[data-cron-stage-dur]');
      if (!dur) continue;
      const text = `已用 ${f_cronStageDurationText(st.elapsedMs)}`;
      if (dur.getAttribute('data-cron-stage-dur') !== text) {
        dur.setAttribute('data-cron-stage-dur', text);
        dur.textContent = text;
      }
    }
  }
}

// 按 id 在两份轮询数据（任务页 / 全局聚合）里找运行展示面（阶段块就地更新用）
function f_cronFindRunViewById(runId) {
  if (!runId) return null;
  const running = state.cronTasks && state.cronTasks.running;
  if (running && running.runId === runId) return running;
  for (const t of (state.cronTasks && state.cronTasks.tasks) || []) {
    if (t.lastRun && t.lastRun.id === runId) return t.lastRun;
  }
  for (const p of (state.cronGlobal && state.cronGlobal.projects) || []) {
    if (p.latest && p.latest.id === runId) return p.latest;
    for (const h of p.history || []) {
      if (h && h.id === runId) return h;
    }
  }
  return null;
}

// 载荷签名剔除已用毫秒（elapsedMs 随每次轮询变化；计入签名会让运行期间每 2 秒整区重绘，
// 打断历史展开与键盘焦点）。签名无变化时数据照常更新，只由 f_patchCronStageElapsed 更新时间文字
function f_cronStableSig(d) {
  return JSON.stringify(d, (key, value) => (key === 'elapsedMs' ? undefined : value));
}
function f_cronResultLabel(run) {
  const map = { ok: '通过', failed: '失败', aborted: '已人工终止', running: '运行中' };
  return map[run?.status] || run?.status || '—';
}
function f_cronBadge(run) {
  const cls = { ok: 'ok', failed: 'fail', aborted: 'aborted', running: 'running' }[run?.status] || 'muted';
  return `<span class="cron-badge ${cls}">${f_esc(f_cronResultLabel(run))}</span>`;
}

function f_cronManualBadge(run) {
  return run?.trigger === 'manual' ? '<span class="cron-badge muted">手动触发</span>' : '';
}

// AI 分析 / AI 开发面板顶部的「定时测试运行中」提示（SPEC-07 界面提示；仅这两个页签显示）
// BUG-20261212-007 方案 C：横幅读页签自己接口（/api/refine/current、/api/batch/current）带回的
// cronRun——进入页签的取数与停留期间的轻量刷新都把它收敛进 state.batchCronRun。不再读
// state.cronTasks.running：停在 AI 页签时不请求定时任务接口（BUG-20261212-006 口径），
// 也不会把「定时任务」页签留下的过期「运行中」画出来（运行状态以页签自己的最新取数为准）。
function f_cronRunBannerHtml() {
  const running = state.batchCronRun;
  const mode = state.batch.mode;
  if (!running || (mode !== 'refine' && mode !== 'develop')) return '';
  return `
    <div class="notice warn cron-run-banner" role="status">
      <span>定时测试运行中：${f_esc(running.taskName || '定时任务')}（${f_esc(f_cronTime(running.startedAt))} 开始）——领取暂缓，跑完后自动继续。状态：等待定时测试结束（跑完后自动继续领取）。</span>
      <button type="button" class="btn danger" id="cronAbortTest">终止测试</button>
    </div>`;
}

// 定时运行横幅就地同步（BUG-20261204-005 SC-DISPATCH-17）：横幅只在 AI 分析 / AI 开发子面板
// 出现，定时测试运行状态（当前轮接口的 cronRun，BUG-20261212-007 方案 C）变化时仅替换横幅节点
// 并重绑终止按钮，不整板重建面板——整板重建会把子面板内未保存的输入草稿与焦点一并抹掉，违背
// 轮询「签名无变化不重建面板、不覆盖尚未保存输入」的口径。其余子面板无横幅消费，本函数为无操作。
function f_syncCronBanner() {
  const body = f_$('#batchDrawer')?.querySelector('.drawer-body');
  if (!body) return;
  const prev = body.querySelector('.cron-run-banner');
  const html = f_cronRunBannerHtml();
  if (!html) {
    prev?.remove();
    return;
  }
  if (prev && prev.outerHTML === html) return;
  if (prev) {
    prev.insertAdjacentHTML('afterend', html);
    prev.remove();
  } else {
    body.firstElementChild?.insertAdjacentHTML('afterend', html);
  }
  body.querySelector('#cronAbortTest')?.addEventListener('click', () => f_cronAbortConfirm());
}

// 定时任务页签面板：项目行 + 「查看全部例外」入口 + 新建入口 + 表单 + 任务列表（每行：名称 / cron / 启停 / 徽标 / 操作）
function f_renderCronPanel() {
  const data = state.cronTasks;
  // REQ-20261211-004 SPEC-05：定时任务页签同样提供「查看全部例外（K 条）」清单管理入口（K=0 不显示）
  const excBtn = data && data.slowExceptionCount
    ? `<button type="button" class="btn small" data-cron-slow-exc-list="${f_esc(state.project || '')}">查看全部例外（${Number(data.slowExceptionCount)} 条）</button>`
    : '';
  const head = `
    <div class="dep-toolbar cron-toolbar">
      <p class="cron-project-line muted small">项目 ${f_esc(state.project || '')}</p>
      ${excBtn}
      <button type="button" class="btn primary" id="cronCreate">新建定时任务</button>
    </div>`;
  const form = cronFormOpen ? f_cronFormHtml() : '';
  if (!data) {
    return `<section class="cron-panel">${head}${form}<p class="muted small">定时任务加载中…</p></section>`;
  }
  const tasks = data.tasks || [];
  if (data.error) {
    return `<section class="cron-panel">${head}${form}<div class="notice warn">定时任务读取失败：${f_esc(data.error)}（随自动刷新重试，也可重新进入页签后重试）</div></section>`;
  }
  const rows = tasks.map((t) => f_cronTaskGroupHtml(t)).join('');
  const list = tasks.length
    ? `<div class="cron-task-list">${rows}</div>`
    : '<div class="empty"><div class="empty-card"><h3>还没有定时任务</h3><p>定时任务按 cron 表达式（分 时 日 月 周）到点自动在服务端跑一遍 <code>npm test</code>（先 lint 再全部测试文件），同时统计分支覆盖率、行覆盖率与用例执行耗时，任一覆盖率下降或有用例超过 2 秒就告警。结果在顶栏「全局」面板的「定时测试结果」区查看。点「新建定时任务」创建第一条。</p></div></div>';
  const runningNote = data.running
    ? `<p class="muted small cron-running-note">运行中：${f_esc(data.running.taskName || '定时任务')}（${f_esc(f_cronTime(data.running.startedAt))} 开始）。</p>`
    : '';
  // REQ-20261214-003 SPEC-03：脚本写入成功后的一次性提醒（只列实际添加的键；渲染一次即清标志，
  // 无写入时不出现）。放在任务列表上方，提醒用户自行检查并提交 package.json（看板不代做 Git 提交）
  const scriptNotice = cronScriptNotice ? `<div class="notice ok cron-script-notice" role="status">${f_esc(cronScriptNotice)}</div>` : '';
  cronScriptNotice = '';
  // REQ-20261204-001 的运行阶段进度随 REQ-20261204-002 落地：阶段块移入对应任务「运行结果」区
  // 的最近一次卡片内（两单 README 的分工口径），面板级不再单独渲染
  return `<section class="cron-panel">
    ${head}
    ${form}
    ${runningNote}
    ${scriptNotice}
    ${list}
    <p class="muted small">任务类型固定为「先静态检查（npm run lint），再跑带覆盖率的全量测试（npm run test:coverage）」，不接受自定义命令。<br>全量测试先 lint 再跑全部测试文件；有失败用例时自动重跑，最多两次，重跑后通过的算通过，lint 失败不重跑；尚未开始开发的条目（待接受 / 已接受 / 已计划）的用例失败属预期红灯，不算问题。<br>全量测试同时统计分支覆盖率、行覆盖率与用例执行耗时：分支覆盖率与行覆盖率各自和本项目最近一次成功且采集到该指标的全量测试比较，比它低就告警；有用例执行超过上限也告警——未登记例外的用例上限为 2 秒，已登记例外（耗时告警块上可登记）的用例按登记的上限判定；没有可比基准或本次未采集到覆盖率时如实说明，不算问题。<br>什么情况会自动提 Bug：lint 失败，或有失败用例重跑后仍失败。同一用例不会重复提，会追加到之前未完成的 Bug 上。<br>运行结果怎么算：lint 失败或有保留失败，这次运行记为失败；之前运行的变异测试记录仍只读保留，可随时查看。</p>
  </section>`;
}

// 新建 / 编辑表单（label 关联控件；校验失败在字段下方即时显示原因，不清空已填内容）
function f_cronFormHtml() {
  const editing = cronFormEditId ? (state.cronTasks?.tasks || []).find((t) => t.id === cronFormEditId) : null;
  return `
    <form class="cron-form" data-cron-form onsubmit="return false">
      <div class="cron-form-fields">
        <label class="field-inline">任务名称
          <input id="cronFormName" type="text" autocomplete="off" value="${editing ? f_esc(editing.name || '') : ''}">
        </label>
        <label class="field-inline">cron 表达式
          <input id="cronFormCron" type="text" autocomplete="off" placeholder="如 30 2 * * *（分 时 日 月 周）" value="${editing ? f_esc(editing.cron || '') : ''}">
        </label>
      </div>
      <div class="cron-form-error" role="alert" ${cronFormError ? '' : 'hidden'}>${f_esc(cronFormError)}</div>
      ${f_cronScriptSetupHtml()}
      <div class="dep-toolbar">
        <button type="button" class="btn primary" id="cronFormSave">保存</button>
        <button type="button" class="btn" id="cronFormCancel">取消</button>
      </div>
      <p class="muted small">cron 表达式为五段式「分 时 日 月 周」，按看板服务所在机器的本地时区解释；如 <code>30 2 * * *</code> 表示每天 02:30。</p>
    </form>`;
}

// REQ-20261214-003「脚本设置」提示区（SPEC-02 / SPEC-07）：新建保存被 409 拒后按服务端缺失
// 清单逐行列出脚本名、用途与将写入的命令；package.json 缺失或损坏时不提供确认写入按钮（新建
// 整个文件或修复损坏文件超出自动设置范围），只提示用户先准备好文件。确认进行中按钮显示
// 提交中并禁用（aria-label 固定为按钮名，双击窗口内第二次点击落在禁用按钮上不派发事件，
// 且定位器按可访问名仍能找到按钮）
function f_cronScriptSetupHtml() {
  if (!cronSetupState) return '';
  if (cronSetupState.pkgAvailable === false) {
    return `<div class="notice warn cron-script-setup" role="alert">
      <p>无法读取项目 package.json（文件缺失或损坏），无法自动添加脚本。请先在项目根准备好 package.json 再试。</p>
      <div class="dep-toolbar"><button type="button" class="btn" id="cronScriptSetupCancel">暂不设置</button></div>
    </div>`;
  }
  const rows = (cronSetupState.missingScripts || [])
    .map((m) => `<li>${f_esc(`${m.key}（${m.purpose}）：将写入 ${m.command}`)}</li>`)
    .join('');
  return `<div class="notice cron-script-setup">
    <p class="cron-script-setup-title">项目缺少定时测试需要的 npm 脚本</p>
    <ul class="cron-script-setup-list">${rows}</ul>
    <p class="muted small cron-script-setup-note">确认后将修改项目根 package.json（只添加缺失脚本，不动其他配置）；该文件请自行检查并提交。</p>
    <div class="dep-toolbar">
      <button type="button" class="btn primary" id="cronScriptSetupConfirm" aria-label="添加脚本并创建任务" ${cronSetupPending ? 'disabled' : ''}>${cronSetupPending ? '提交中…' : '添加脚本并创建任务'}</button>
      <button type="button" class="btn" id="cronScriptSetupCancel" ${cronSetupPending ? 'disabled' : ''}>暂不设置</button>
    </div>
  </div>`;
}

// 延后中的任务行说明（哪次到点未启动、在途来源、下次尝试与累计次数；已停用时整行不渲染）
function f_cronDeferRowText(pr) {
  const count = Number(pr?.count) || 1;
  const times = count > 1 ? `，已延后 ${count} 次` : '';
  return `到点未启动${times} · 在途：${pr?.reason || '存在在途任务'} · 下次尝试 ${f_cronTime(pr?.nextAttemptAt)}（UTC ${f_cronUtcHm(pr?.nextAttemptAt)}）`;
}
// 全局结果区的延后说明（README 界面设计口径：哪次到点、原因、下次尝试）
function f_cronDeferLineText(d) {
  return `${f_cronTime(d?.at)} 到点时被在途任务挡住，这次没有启动：${d?.reason || '存在在途任务'}；下次尝试 ${f_cronTime(d?.nextAttemptAt)}（UTC ${f_cronUtcHm(d?.nextAttemptAt)}）`;
}

function f_cronLastRunText(run) {
  const parts = [`最近一次 ${f_cronTime(run?.triggerAt)}：${f_cronResultLabel(run)}`];
  if (run?.trigger === 'manual') parts.unshift('手动触发');
  if (run?.testRan) parts.push(`${run.displayPass} 通过 / ${run.displayFail} 失败`);
  if (run?.excludedCount) parts.push(`已排除 ${run.excludedCount} 条`);
  parts.push(`耗时 ${f_cronDuration(run?.durationMs)}`);
  return parts.join(' · ');
}

function f_cronTaskRowHtml(t) {
  const running = !!(state.cronTasks?.running && state.cronTasks.running.taskId === t.id);
  const request = f_cronRunRequests.get(JSON.stringify([state.project, t.id]));
  const errorNote = request?.error ? `<div class="notice warn" role="alert" data-cron-run-error="${f_esc(t.id)}">${f_esc(`无法立即运行：${request.error}。请稍后重试。`)}</div>` : '';
  const badge = running
    ? `<span class="cron-badge running">${state.cronTasks.running.trigger === 'manual' ? '运行中（手动触发）' : '运行中'}</span>`
    : t.pendingRetry
      ? '<span class="cron-badge defer">已延后</span>'
      : t.enabled === false
        ? '<span class="cron-badge muted">已停用</span>'
        : f_cronBadge(t.lastRun);
  const deferNote = !running && t.pendingRetry ? `<div class="cron-defer-note muted small">${f_esc(f_cronDeferRowText(t.pendingRetry))}</div>` : '';
  const lastRunNote = !running && !t.pendingRetry && t.lastRun
    ? `<div class="cron-lastrun muted small">${f_esc(f_cronLastRunText(t.lastRun))}</div>`
    : '';
  return `
    <div class="cron-task" data-task-id="${f_esc(t.id)}">
      <div class="cron-task-main">
        <span class="cron-task-name">${f_esc(t.name)}</span>
        <code class="cron-task-cron">${f_esc(t.cron)}</code>
        ${badge}
      </div>
      ${errorNote || deferNote || lastRunNote}
      <div class="cron-task-actions dep-toolbar">
        <button type="button" class="cron-switch" role="switch" aria-checked="${t.enabled !== false ? 'true' : 'false'}" aria-label="启停：${f_esc(t.name)}" data-cron-toggle="${f_esc(t.id)}"></button>
        ${running ? `<button type="button" class="btn danger" data-cron-abort="${f_esc(t.id)}">终止</button>`
          : `<button type="button" class="btn" data-cron-run="${f_esc(t.id)}" aria-label="立即运行：${f_esc(t.name)}" ${request?.pending ? 'disabled' : ''}>${request?.pending ? '提交中…' : '立即运行'}</button>`}
        <button type="button" class="btn" data-cron-edit="${f_esc(t.id)}">编辑</button>
        <button type="button" class="btn" data-cron-del="${f_esc(t.id)}">删除</button>
      </div>
    </div>`;
}

// ---------- REQ-20261204-002 运行结果区（任务卡片下方的兄弟节点，不放进卡片内部） ----------

// 私有：运行摘要首句（第一个中文分号「；」之前；超过 60 个字符截到 60 个并加「…」——SPEC-01/02）。
// 与服务端 f_cronSummaryHead 同一口径：最近一次卡在前端算（数据是完整的 lastRun），历史行由
// 服务端算好随列表下发（summaryHead）
function f_cronSummaryHeadText(summary) {
  const head = String(summary || '').split('；')[0];
  return head.length > 60 ? `${head.slice(0, 60)}…` : head;
}

// 私有：一组「任务卡片 + 运行结果区」分组。结果区是卡片的兄弟节点——既有用例按
// `[data-task-id]` 定位任务行并断言行内文字，放进卡片会多匹配到结果区的文字
function f_cronTaskGroupHtml(t) {
  return `<div class="cron-task-group">${f_cronTaskRowHtml(t)}${f_cronTaskResultHtml(t)}</div>`;
}

// 私有：运行结果区。没有运行记录时只给一句空态说明（无任何操作按钮）；运行中在最近一次位置
// 显示这轮运行（运行中徽标 + 触发时间 + 阶段进度，REQ-20261204-001），不显示用例计数和
// 「查看输出」；已结束则常显最近一次摘要（紧凑：计数与首句，逐条明细点「查看输出」才展开）
function f_cronTaskResultHtml(t) {
  const label = `运行结果：${t.name}`;
  const running = state.cronTasks?.running && state.cronTasks.running.taskId === t.id ? state.cronTasks.running : null;
  if (!running && !t.lastRun) {
    return `<section class="cron-task-result" data-cron-result="${f_esc(t.id)}" aria-label="${f_esc(label)}"><p class="muted small cron-result-empty">暂无运行记录</p></section>`;
  }
  const latest = running ? f_cronRunningCardHtml(running) : f_cronLatestCardHtml(t.lastRun);
  // 最近一次的明细就地展开（数据随列表自带：展开即登记为已读到，进入历史后不再读取）
  const latestDetail = !running && t.lastRun && cronResultExpanded.has(t.lastRun.id)
    ? f_cronRunDetailHtml(cronResultCache.get(t.lastRun.id) || t.lastRun, true)
    : '';
  const actions = [];
  if (!running && t.lastRun) {
    const open = cronResultExpanded.has(t.lastRun.id);
    actions.push(`<button type="button" class="btn" data-cron-result-toggle="${f_esc(t.lastRun.id)}" aria-expanded="${open ? 'true' : 'false'}">${open ? '收起输出' : '查看输出'}</button>`);
  }
  const history = t.history || [];
  if (history.length) {
    const open = cronResultHistoryOpen.has(t.id);
    // 可访问名固定不变（带轮数），展开与否用 aria-expanded 表示（README 界面设计口径）
    actions.push(`<button type="button" class="btn" data-cron-result-history="${f_esc(t.id)}" aria-expanded="${open ? 'true' : 'false'}">历史运行（${history.length} 轮）</button>`);
  } else {
    actions.push('<span class="muted small cron-history-empty">没有更早的运行记录</span>');
  }
  const historyHtml = cronResultHistoryOpen.has(t.id) && history.length
    ? `<div class="cron-history">${history.map((row) => f_cronTaskHistoryRowHtml(row, t.id)).join('')}</div>`
    : '';
  return `<section class="cron-task-result" data-cron-result="${f_esc(t.id)}" aria-label="${f_esc(label)}">
      ${latest}
      ${latestDetail}
      <div class="cron-result-actions">${actions.join('')}</div>
      ${historyHtml}
    </section>`;
}

// 私有：运行中的最近一次卡片（SPEC-09）：运行中徽标、手动触发徽标（手动运行时）和触发时间，
// 不显示用例计数与「查看输出」；运行阶段与各阶段耗时由 REQ-20261204-001 的阶段块在同一卡片内
// 显示（data-cron-stages 供 f_patchCronStageElapsed 就地更新已用时间）
function f_cronRunningCardHtml(running) {
  return `<div class="cron-summary-card cron-summary-running" data-cron-running="${f_esc(running.runId)}">
      <div class="cron-summary-head">
        ${f_cronBadge({ status: 'running' })}${f_cronManualBadge(running)}
        <span class="muted small">触发 ${f_esc(f_cronTime(running.startedAt))}</span>
      </div>
      ${f_cronStagesHtml(running, running.runId)}
    </div>`;
}

// 私有：最近一次摘要卡（常显、紧凑——SPEC-01）：结果徽标与手动触发徽标、「触发 … · 耗时 …」、
// 用例计数、排除计数、变异摘要行（旧记录才有）、覆盖率说明、耗时告警首行、保留失败计数、
// 关联 Bug 链接、lint 失败说明、运行摘要首句；没有对应数据的行不显示，逐条明细在「查看输出」里
function f_cronLatestCardHtml(r) {
  return `<div class="cron-summary-card" data-cron-latest="${f_esc(r.id)}">
      <div class="cron-summary-head">
        ${f_cronBadge(r)}${f_cronManualBadge(r)}
        <span class="muted small">触发 ${f_esc(f_cronTime(r.triggerAt))} · 耗时 ${f_esc(f_cronDuration(r.durationMs))}</span>
      </div>
      ${f_cronStagesHtml(r, r.id)}
      ${r.testRan && !r.countsUnknown ? `<div class="cron-counts">${r.displayPass} 通过 / ${r.displayFail} 失败</div>` : ''}
      ${r.excludedCount ? `<div class="muted small cron-excluded-note">已排除 ${r.excludedCount} 条未开发条目的预期红灯</div>` : ''}
      ${f_cronMutationSummaryHtml(r.mutation)}
      ${f_cronCoverageHtml(r)}
      ${f_cronSlowCasesHeadHtml(r)}
      ${(r.keptFailures || []).length ? `<div class="muted small cron-kept-count">保留失败用例 ${r.keptFailures.length} 条</div>` : ''}
      ${f_cronBugLinksHtml(r)}
      ${!r.lintOk ? `<div class="notice warn cron-lint-note">lint 失败：${f_esc(r.lintError || '')}，测试未运行</div>` : ''}
      ${r.summary ? `<div class="muted small cron-run-summary-text">${f_esc(f_cronSummaryHeadText(r.summary))}</div>` : ''}
    </div>`;
}

// 私有：结果区的历史行（SPEC-02）——触发时间与耗时、结果徽标、手动触发徽标、运行摘要首句
// （服务端已按首句口径算好 summaryHead）和该行自己的「查看输出」按钮；读取中 / 失败 / 已读到
// 三态只影响展开区，行本身照常显示
function f_cronTaskHistoryRowHtml(row, taskId) {
  const open = cronResultExpanded.has(row.id);
  const loading = cronResultLoading.has(row.id);
  const error = loading ? null : cronResultError.get(row.id);
  const cached = cronResultCache.get(row.id);
  let body = '';
  if (open) {
    if (loading) body = '<div class="muted small cron-run-loading">输出加载中…</div>';
    else if (error) body = `<div class="notice warn cron-run-load-error">运行明细读取失败：${f_esc(error)} <button type="button" class="btn" data-cron-result-retry="${f_esc(row.id)}">重试</button></div>`;
    else if (cached) body = f_cronRunDetailHtml(cached, true);
  }
  return `
    <div class="cron-run-row" data-run-id="${f_esc(row.id)}">
      <div class="cron-run-row-main">
        <span class="muted small cron-run-time">触发 ${f_esc(f_cronTime(row.triggerAt))} · 耗时 ${f_esc(f_cronDuration(row.durationMs))}</span>
        ${f_cronBadge(row)}${f_cronManualBadge(row)}
        <span class="cron-run-brief muted small">${f_esc(row.summaryHead)}</span>
        <span class="cron-run-row-actions dep-toolbar">
          <button type="button" class="btn" data-cron-row-toggle="${f_esc(row.id)}" aria-expanded="${open ? 'true' : 'false'}">${open ? '收起输出' : '查看输出'}</button>
        </span>
      </div>
      ${body}
    </div>`;
}

// 纯文本整理：结果摘要在前（项目 / 任务 / 触发时间 / 结果 / 耗时 / 计数 / 关联 Bug / 排除），
// 输出明细在后（失败用例 / lint 错误 / 输出摘要）；延后说明随最近一次一起复制（README SPEC-05）
function f_cronCopyRunText(root, run, deferLineText) {
  const lines = [];
  lines.push(`项目：${root}`);
  lines.push(`任务：${run.taskName || ''}`);
  lines.push(`触发时间：${f_cronTime(run.triggerAt)}${run.trigger === 'manual' ? '（手动触发）' : ''}`);
  lines.push(`结果：${f_cronResultLabel(run)}`);
  lines.push(`耗时：${f_cronDuration(run.durationMs)}`);
  if (run.testRan) lines.push(`用例计数：${run.displayPass} 通过 / ${run.displayFail} 失败`);
  if (run.excludedCount) lines.push(`已排除 ${run.excludedCount} 条未开发条目的预期红灯`);
  if (run.bugIds && run.bugIds.length) lines.push(`关联 Bug：${run.bugIds.join('、')}`);
  // REQ-20261207-001（SPEC-05）：自动退回受阻 / 失败的原因随复制文本带上（与查看输出明细同口径）
  if (run.bugReturnError) lines.push(`自动退回未完成：${run.bugReturnError}`);
  if (!run.lintOk) lines.push(`lint 失败：${run.lintError || ''}`);
  if (!run.testRan && run.status !== 'aborted') lines.push('测试未运行');
  if (run.rerunRounds) lines.push(`重跑：${run.rerunRounds} 轮`);
  if (run.mutation) lines.push(f_cronMutationSummaryText(run.mutation));
  if (deferLineText) lines.push(`延后说明：${deferLineText}`);
  lines.push('');
  const kept = run.keptFailures || [];
  if (kept.length) {
    lines.push('失败用例：');
    for (const n of kept) lines.push(`- ${n}`);
    lines.push('');
  }
  const mutationText = f_cronMutationCopyText(run.mutation);
  if (mutationText) {
    lines.push(mutationText);
    lines.push('');
  }
  lines.push('输出：');
  lines.push(run.output || '（无输出摘要）');
  return lines.join('\n');
}

// REQ-20261127-001 变异测试摘要一句话（复制文本用）：核验 / 断言失败 / 断言成功 / 未真正执行
function f_cronMutationSummaryText(m) {
  if (!m) return '';
  if (m.status === 'unverified') return `变异测试未完成：${m.reason || '原因未知'}`;
  const parts = [`变异测试：核验 ${m.total} 条 · 断言失败 ${m.verified} 条（没问题）`];
  const rest = [];
  if (m.green) rest.push(`断言成功 ${m.green} 条（有问题）`);
  if (m.unstable) rest.push(`不稳定 ${m.unstable} 条`);
  if (m.unverified) rest.push(`未真正执行 ${m.unverified} 条`);
  if (rest.length) parts.push(rest.join(' · '));
  return parts.join('，');
}

// REQ-20261127-001 复制文本的变异段：与「查看输出」展开的两段一致（断言成功 + 未真正执行）
function f_cronMutationCopyText(m) {
  if (!m) return '';
  const out = [];
  const greens = m.results.filter((r) => r.status === 'stable-green');
  if (greens.length) {
    out.push('变异测试断言成功的用例：');
    for (const r of greens) {
      out.push(`- 所属条目：${r.itemId || '未定位'} · 测试文件：${r.file} · 用例名：${r.cases.join('、') || '（未记录）'}${r.bugId ? ` · Bug：${r.bugId}` : ''}`);
    }
  }
  // BUG-20261202-036 EXPECT-04：逐用例结论（有 caseVerdicts 的新记录才有）
  const caseLines = f_cronMutationCaseLines(m);
  if (caseLines.length) out.push('变异测试逐用例结论：', ...caseLines);
  const unverifies = m.results.filter((r) => r.status === 'unverified');
  if (unverifies.length) {
    out.push('未真正执行的用例：');
    for (const r of unverifies) {
      out.push(`- 所属条目：${r.itemId || '未定位'} · 测试文件：${r.file}${r.message ? ` · 原因：${r.message}` : ''}${r.bugId ? ` · Bug：${r.bugId}` : ''}`);
    }
  }
  return out.join('\n');
}

// REQ-20261127-001 变异测试摘要行（最近一次摘要卡）：核验 / 断言失败 / 断言成功 / 未真正执行；
// 未核验时给出原因；跳过（昨日无合入）不显示变异行——跳过原因随运行摘要一并展示。
// 每个计数独立成行（与外置翻译层的动态词条一一对应；本文件不出现翻译层名称，REQ-20260911-005）
function f_cronMutationSummaryHtml(m) {
  if (!m) return '';
  if (m.status === 'unverified') {
    return `<div class="muted small cron-mutation-note">变异测试未完成：${f_esc(m.reason || '原因未知')}</div>`;
  }
  const lines = [`变异测试：核验 ${m.total} 条 · 断言失败 ${m.verified} 条（没问题）`];
  if (m.green) lines.push(`断言成功 ${m.green} 条（有问题）`);
  if (m.unstable) lines.push(`不稳定 ${m.unstable} 条`);
  if (m.unverified) lines.push(`未真正执行 ${m.unverified} 条`);
  return lines.map((l) => `<div class="muted small cron-mutation-note">${f_esc(l)}</div>`).join('');
}

// BUG-20261202-036 EXPECT-04 逐用例结论的结论用词：沿用摘要既有说法（断言成功 = 有问题）
const f_CRON_CASE_VERDICT_TEXT = {
  'stable-green': '断言成功（有问题）',
  failed: '断言失败（没问题）',
  unstable: '不稳定（先通过后失败）',
  unverified: '未真正执行（复跑轮次缺结果）',
};

// BUG-20261202-036 EXPECT-04：逐用例结论行——每条用例一行「所属条目 · 测试文件 · 用例名 · 识别键 ·
// 结论 · Bug」；结论按用例识别键对应到自己的 Bug（文件内 bugIds 与稳定跑绿用例同序）。
// 旧记录没有 caseVerdicts 时返回空数组，界面与复制文本都不显示这一段。
function f_cronMutationCaseLines(m) {
  const out = [];
  for (const r of (m && m.results) || []) {
    const verdicts = Array.isArray(r.caseVerdicts) ? r.caseVerdicts : [];
    let greenIndex = 0;
    for (const v of verdicts) {
      const isGreen = v.status === 'stable-green';
      const bugId = isGreen ? (r.bugIds || [])[greenIndex] : null;
      if (isGreen) greenIndex += 1;
      out.push(`- 所属条目：${r.itemId || '未定位'} · 测试文件：${r.file} · 用例名：${v.name} · 识别键：${v.key} · 结论：${f_CRON_CASE_VERDICT_TEXT[v.status] || v.status}${bugId ? ` · Bug：${bugId}` : ''}`);
    }
  }
  return out;
}

// REQ-20261127-001 历史展开里的变异明细：基线 + 「变异测试断言成功的用例」「未真正执行的用例」
// 两段，每条写明所属条目、测试文件、用例名和关联的 Bug
function f_cronMutationDetailHtml(m) {
  if (!m) return '';
  const sections = [];
  if (m.baseline) sections.push(`<div class="cron-mutation-line">基线：${f_esc(m.baseline)}</div>`);
  const greens = m.results.filter((r) => r.status === 'stable-green');
  if (greens.length) {
    sections.push('<div class="cron-mutation-line">变异测试断言成功的用例：</div>');
    for (const r of greens) {
      sections.push(`<div class="cron-mutation-line">${f_esc(`- 所属条目：${r.itemId || '未定位'} · 测试文件：${r.file} · 用例名：${r.cases.join('、') || '（未记录）'}${r.bugId ? ` · Bug：${r.bugId}` : ''}`)}</div>`);
    }
  }
  const unverifies = m.results.filter((r) => r.status === 'unverified');
  if (unverifies.length) {
    sections.push('<div class="cron-mutation-line">未真正执行的用例：</div>');
    for (const r of unverifies) {
      sections.push(`<div class="cron-mutation-line">${f_esc(`- 所属条目：${r.itemId || '未定位'} · 测试文件：${r.file}${r.message ? ` · 原因：${r.message}` : ''}${r.bugId ? ` · Bug：${r.bugId}` : ''}`)}</div>`);
    }
  }
  if (m.status === 'unverified' && m.reason) sections.push(`<div class="cron-mutation-line">变异测试未完成：${f_esc(m.reason)}</div>`);
  // BUG-20261202-036 EXPECT-04：逐用例结论段（有 caseVerdicts 的新记录才显示）
  const caseLines = f_cronMutationCaseLines(m);
  if (caseLines.length) {
    sections.push('<div class="cron-mutation-line">变异测试逐用例结论：</div>');
    for (const line of caseLines) {
      sections.push(`<div class="cron-mutation-line cron-mutation-case">${f_esc(line)}</div>`);
    }
  }
  return sections.length ? `<div class="muted small cron-mutation-detail">${sections.join('')}</div>` : '';
}

// REQ-20261203-003 覆盖率说明行 / 下降告警（最近一次摘要卡与历史展开共用；数据取自各运行
// 自身的账本字段）。有覆盖率时显示「分支覆盖率 ◇%」加比较结论；下降时整行变为告警样式，
// 不需要用户展开即可看到；未采集到覆盖率时不显示该行（说明随运行摘要展示）。
// REQ-20261213-006 SPEC-04：分支覆盖率行之后按同一句式渲染行覆盖率行——说明行
// .cron-coverage-line-note、告警行 .cron-coverage-line-alert（样式与分支两行各自一致）；
// 行覆盖率未采集到时不显示行覆盖行，两个指标各自按本次账本字段渲染、互不影响。
function f_cronCoverageHtml(run) {
  const c = run && run.coverage;
  if (!c) return '';
  const pct = (v) => Number(v).toFixed(2);
  let html = '';
  if (Number.isFinite(Number(c.branch))) {
    if (c.alert && c.baseline) {
      const drop = (Number(c.baseline.branch) - Number(c.branch)).toFixed(2);
      html += `<div class="cron-coverage-alert">分支覆盖率 ${pct(c.branch)}%，较基准 ${pct(c.baseline.branch)}% 下降 ${drop}%，告警</div>`;
    } else {
      const tail = c.baseline ? `基准 ${pct(c.baseline.branch)}%，未下降` : '暂无比较基准';
      html += `<div class="muted small cron-coverage-note">分支覆盖率 ${pct(c.branch)}%（${tail}）</div>`;
    }
  }
  if (Number.isFinite(Number(c.line))) {
    if (c.lineAlert && c.lineBaseline) {
      const drop = (Number(c.lineBaseline.line) - Number(c.line)).toFixed(2);
      html += `<div class="cron-coverage-line-alert">行覆盖率 ${pct(c.line)}%，较基准 ${pct(c.lineBaseline.line)}% 下降 ${drop}%，告警</div>`;
    } else {
      const tail = c.lineBaseline ? `基准 ${pct(c.lineBaseline.line)}%，未下降` : '暂无比较基准';
      html += `<div class="muted small cron-coverage-line-note">行覆盖率 ${pct(c.line)}%（${tail}）</div>`;
    }
  }
  return html;
}

// REQ-20261203-003 用例耗时告警块（REQ-20261211-004 升级）：首行「用例耗时告警：N 条用例超过
// 上限」（N 只计真正告警条数，合理例外不进告警不计入），逐条「用例名 · 耗时 ms」；该行带文件
// 信息时行尾加「登记为例外」按钮（回退口径无文件的行不显示，SPEC-08），已登记例外超上限的行尾
// 加文字标注「（已登记例外，上限 X 秒）」。块下为合理例外区（SPEC-04）：「另有 M 条已登记例外在
// 合理耗时内 [展开]」非告警行——收起态逐条列出「用例名 · 耗时 ms（上限 X 秒）」并常显登记入口
// 与「已登记可在清单中修改」提示（SC-05：提示无需展开即可见）；展开态换成明细列表
// （.cron-slow-exceptions-ok-detail，行不带告警样式类名）。M 为 0 时整区不显示；两类都为空时
// 整个块不显示。历史运行展开读同一渲染（数据只读自该轮账本快照，SPEC-06）。
function f_cronSlowCasesHtml(run) {
  const cases = Array.isArray(run && run.slowCases) ? run.slowCases : [];
  const okList = Array.isArray(run && run.slowExceptionsOk) ? run.slowExceptionsOk : [];
  if (!cases.length && !okList.length) return '';
  const alertBlock = cases.length
    ? `<div class="cron-slow-cases-alert"><div class="cron-slow-cases-head">${f_esc(f_cronSlowCasesHeadText(cases.length))}</div>${cases.map((c) => f_cronSlowCaseLineHtml(c)).join('')}</div>`
    : '';
  return `${alertBlock}${f_cronSlowExceptionsOkHtml(run, okList)}`;
}

// 私有：耗时告警首行文字（全局面板与任务页结果区共用一份说法；带数字整句独占文本节点，
// 外置翻译层按整节点匹配词条）。REQ-20261211-004 SPEC-03：N 只计真正告警的条数
function f_cronSlowCasesHeadText(count) {
  return `用例耗时告警：${count} 条用例超过上限`;
}

// 私有：登记上限毫秒的展示秒值（整数秒不带小数：4000 → '4'；3500 → '3.5'；一位小数四舍五入），
// 告警标注、合理例外明细与预填共用一份口径（与账本摘要 f_limitSecText 同式）
function f_cronLimitSecText(limitMs) {
  const s = Number(limitMs) / 1000;
  return String(Number.isInteger(s) ? s : Math.round(s * 10) / 10);
}

// 私有：耗时告警行（REQ-20261211-004）：「用例名 · 耗时 ms」文本节点独占（翻译层按整节点匹配），
// 行尾依次为例外标注（超限已登记时）与「登记为例外」按钮（带文件信息才显示，按钮悬停提示
// 「登记耗时例外」；payload 经 data 属性带回本轮文件 / 用例名 / 耗时供登记预填）
function f_cronSlowCaseLineHtml(c) {
  const tag = Number.isFinite(Number(c && c.exceptionLimitMs))
    ? `<span class="cron-slow-exc-tag">（已登记例外，上限 ${f_esc(f_cronLimitSecText(c.exceptionLimitMs))} 秒）</span>`
    : '';
  return `<div class="cron-slow-case"><span class="cron-slow-case-text">${f_esc(`${(c && c.name) || ''} · ${c && c.durationMs}ms`)}</span>${tag}${f_cronSlowExcRegisterBtnHtml(c)}</div>`;
}

// 私有：「登记为例外」按钮（REQ-20261211-004 SPEC-02 / SPEC-08）：行元素带文件信息才显示；
// 回退口径（无文件）的行不显示登记入口
function f_cronSlowExcRegisterBtnHtml(c) {
  if (!c || typeof c.file !== 'string' || !c.file) return '';
  const payload = JSON.stringify({ file: c.file, name: c.name || '', durationMs: c.durationMs });
  return `<button type="button" class="btn small cron-slow-exc-register" data-slow-exc-register="${f_esc(payload)}" title="登记耗时例外">登记为例外</button>`;
}

// 「另有 M 条已登记例外在合理耗时内」展开态：按运行 id 记忆，轮询重绘后原样恢复
const cronSlowOkExpanded = new Set();

// 私有：合理例外区（REQ-20261211-004 SPEC-04）：M 行非告警样式（灰字），展开 / 收起切换
// 收起态条目行（带登记入口与已登记提示）与明细列表两种呈现
function f_cronSlowExceptionsOkHtml(run, okList) {
  if (!okList || !okList.length) return '';
  const open = cronSlowOkExpanded.has(String(run && run.id));
  const mLine = `<div class="cron-slow-exceptions-ok-line"><span class="cron-slow-exceptions-ok-count">另有 ${okList.length} 条已登记例外在合理耗时内</span><button type="button" class="btn small cron-slow-exc-toggle" data-slow-exc-toggle="${f_esc(String(run && run.id))}">${open ? '收起' : '展开'}</button></div>`;
  const body = open
    ? `<div class="cron-slow-exceptions-ok-detail">${okList.map((c) => `<div class="cron-slow-exceptions-ok-item">${f_esc(`${(c && c.name) || ''} · ${c && c.durationMs}ms（上限 ${f_esc(f_cronLimitSecText(c && c.limitMs))} 秒）`)}</div>`).join('')}</div>`
    : okList.map((c) => `<div class="cron-slow-case cron-slow-exception-ok"><span class="cron-slow-case-text">${f_esc(`${(c && c.name) || ''} · ${c && c.durationMs}ms（上限 ${f_esc(f_cronLimitSecText(c && c.limitMs))} 秒）`)}</span><span class="cron-slow-exc-hint">该用例已登记例外，可在例外清单中修改</span>${f_cronSlowExcRegisterBtnHtml({ file: c && c.file, name: c && c.name, durationMs: c && c.durationMs })}</div>`).join('');
  return `<div class="cron-slow-exceptions-ok">${mLine}${body}</div>`;
}

// 私有：耗时告警首行块（REQ-20261204-002 最近一次摘要专用）：摘要保持紧凑，只显示首行，
// 逐条「用例名 · 耗时 ms」明细与合理例外区在「查看输出」展开的完整块里（SPEC-01）
function f_cronSlowCasesHeadHtml(run) {
  const cases = Array.isArray(run && run.slowCases) ? run.slowCases : [];
  if (!cases.length) return '';
  return `<div class="cron-slow-cases-alert"><div class="cron-slow-cases-head">${f_esc(f_cronSlowCasesHeadText(cases.length))}</div></div>`;
}

// 私有：任务页「关联 Bug」行（SPEC-04）——每个编号是可点击、可用键盘操作（tabindex=0，
// 聚焦后回车 / 空格等同点击）的条目链接，文字就是编号本身，编号间用「、」分隔；计数短语
// 独占一个文本节点（外置翻译层按整节点匹配词条），不与编号拼在同一节点里
function f_cronBugLinksHtml(run) {
  const ids = (run && Array.isArray(run.bugIds)) ? run.bugIds : [];
  if (!ids.length) return '';
  const links = ids.map((id) => `<span class="cid link cron-bug-link" data-goto-item="${f_esc(id)}" role="button" tabindex="0">${f_esc(id)}</span>`).join('、');
  return `<div class="muted small cron-bug-note"><span class="cron-bug-note-label">关联 Bug ${ids.length} 条：</span>${links}</div>`;
}

// 私有：「自动退回未完成」行（REQ-20261207-001 SPEC-05）——本轮尝试把追加了失败记录的既有
// 自动 Bug 退回已接受，但被既有防呆拦下（或退回动作本身失败）时展示原因（含 Bug 单号）；
// 退回成功或未尝试（目标本就是已接受 / 待接受）没有该字段，不显示。沿用运行明细既有的
// muted 小字行样式：普通说明文字，非告警横幅；原因是账本数据，随动态词条整句透传不翻译
function f_cronBugReturnNoteHtml(run) {
  const reason = String((run && run.bugReturnError) || '').trim();
  if (!reason) return '';
  return `<div class="muted small cron-bug-return-note">自动退回未完成：${f_esc(reason)}</div>`;
}

// 复制结果与输出：剪贴板成功后按钮短暂显示「已复制」；浏览器拒绝时弹手动复制框（文本全选）
// （写入经 ATBActions 剪贴板域，REQ-20261208-005；无 execCommand 降级，失败弹手动复制框）
async function f_cronCopyAction(text, btn) {
  let ok = false;
  try {
    await window.ATBActions.clipboard.writeText(text);
    ok = true;
  } catch { ok = false; }
  if (ok) {
    if (btn) {
      const original = btn.textContent;
      btn.textContent = '已复制';
      setTimeout(() => { btn.textContent = original; }, 1200);
    }
  } else {
    f_uiCopyBox('复制失败，请手动复制（已全选）', text, '待复制的测试结果与输出');
  }
}

/* ---------- REQ-20261211-004 用例耗时例外：登记 / 修改弹窗、清单管理与撤销 ---------- */
// 服务端契约：GET / POST / PUT / DELETE /api/cron-tasks/slow-case-exceptions（?project= 同域）。
// 校验失败（400）与重复登记（409）都抛带服务端可读原因的 Error；登记 / 修改 / 撤销成功的响应带
// traced（留痕提交）或 traceError（留痕未完成原因，如目标项目非 git 仓库——清单保存本身不回滚）。

// 打开中的清单弹窗刷新口：登记 / 修改 / 撤销成功后原地重拉清单（弹窗不关、列表即时刷新）
let cronSlowExcListRefresh = null;

// 私有：登记入口点击（告警行 / 合理例外行共用）。先查清单：该用例（文件 + 用例名）已登记时提示
// 已登记并引导走修改，不打开重复的登记弹窗（SPEC-08）；清单读取失败不阻断，由保存时的服务端
// 校验兜底。project 取所在项目分区（全局面板按项目分组可操作非当前项目的清单），缺省用当前项目。
async function f_slowCaseRegisterClick(project, target) {
  try {
    const r = await window.ATBActions.tasks.fetchSlowCaseExceptions({ state }, project);
    const dup = ((r && Array.isArray(r.exceptions)) ? r.exceptions : []).find((x) => x && x.file === target.file && x.name === target.name);
    if (dup) { f_toast('该用例已登记例外，可在例外清单中修改'); return; }
  } catch (e) {
    // 清单读取失败：继续打开登记弹窗（服务端保存时同样校验兜底），记录原因便于排查
    console.warn('读取用例耗时例外清单失败，继续打开登记弹窗：', e && e.message ? e.message : e);
  }
  f_openSlowCaseExceptionDialog({ mode: 'register', project, target });
}

// 私有：登记 / 修改弹窗（SPEC-02 / SPEC-05 / SPEC-07）。register 模式带入告警行的文件、用例名与
// 本轮耗时（只读展示，不允许换用例），上限预填「本轮耗时 + 3 秒」换算秒、保留一位小数（建议值
// 可改）；edit 模式（复用同一弹窗）预填清单现值。保存先做与 API 同口径的本地校验：上限换算毫秒
// 须为整数且严格大于 2000、理由非空——违规行内红字（「上限必须大于 2 秒」「理由不能为空」）、
// 弹窗不关闭、已填内容保留；服务端 400 / 409 的可读原因同样显示在弹窗内。保存成功关闭弹窗、
// toast 反馈（留痕未完成时说明原因不阻断）、刷新结果区与打开中的清单弹窗。
function f_openSlowCaseExceptionDialog({ mode, project, target, entry }) {
  const isEdit = mode === 'edit';
  const file = isEdit ? entry.file : target.file;
  const name = isEdit ? entry.name : target.name;
  const durationMs = isEdit ? null : Number(target && target.durationMs);
  const prefillSec = isEdit ? f_cronLimitSecText(entry.limitMs) : String(Math.round((durationMs + 3000) / 100) / 10);
  const close = () => {
    window.removeEventListener('keydown', onKey, true);
    overlay.remove();
  };
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
  const overlay = document.createElement('div');
  overlay.className = 'modal-wrap slow-exc-wrap';
  const box = document.createElement('div');
  box.className = 'modal slow-exc-modal';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  const title = document.createElement('h3');
  title.className = 'slow-exc-title';
  title.textContent = isEdit ? '修改耗时例外' : '登记耗时例外';
  box.appendChild(title);
  // 用例行：用例名与文件相对路径，只读文本（修改时同样只读）
  const caseRow = document.createElement('div');
  caseRow.className = 'slow-exc-field';
  caseRow.innerHTML = '<label class="slow-exc-label">用例</label><div class="slow-exc-ro"><div class="slow-exc-name"></div><div class="slow-exc-file muted small"></div></div>';
  caseRow.querySelector('.slow-exc-name').textContent = name;
  caseRow.querySelector('.slow-exc-file').textContent = file;
  box.appendChild(caseRow);
  // 上限行：数字输入（秒，允许一位小数）+ 预填说明 + 校验红字
  const limitRow = document.createElement('div');
  limitRow.className = 'slow-exc-field';
  limitRow.innerHTML = '<label class="slow-exc-label" for="slowExcLimit">上限</label><div class="slow-exc-ctl"><div class="slow-exc-limit-line"><input id="slowExcLimit" type="number" step="0.1" min="0"><span class="slow-exc-unit">秒</span></div><div class="muted small slow-exc-tip"></div><div class="slow-exc-err" role="alert" hidden></div></div>';
  const limitInput = limitRow.querySelector('input');
  limitInput.value = prefillSec;
  const limitTip = limitRow.querySelector('.slow-exc-tip');
  if (!isEdit && Number.isFinite(durationMs)) limitTip.textContent = `预填：本次耗时 ${(durationMs / 1000).toFixed(1)} 秒 + 3 秒，须大于 2 秒`;
  const limitErr = limitRow.querySelector('.slow-exc-err');
  box.appendChild(limitRow);
  // 理由行：多行文本框，必填
  const reasonRow = document.createElement('div');
  reasonRow.className = 'slow-exc-field';
  reasonRow.innerHTML = '<label class="slow-exc-label" for="slowExcReason">理由</label><div class="slow-exc-ctl"><textarea id="slowExcReason" rows="3" placeholder="例如：流程需要 49 次点击，单独运行 3.8 秒"></textarea><div class="slow-exc-err" role="alert" hidden></div></div>';
  const reasonInput = reasonRow.querySelector('textarea');
  if (isEdit) reasonInput.value = String(entry.reason || '');
  const reasonErr = reasonRow.querySelector('.slow-exc-err');
  box.appendChild(reasonRow);
  // 服务端原因行（不映射到具体字段时显示在这里）与按钮行
  const saveErr = document.createElement('div');
  saveErr.className = 'slow-exc-save-error';
  saveErr.setAttribute('role', 'alert');
  saveErr.hidden = true;
  box.appendChild(saveErr);
  const foot = document.createElement('div');
  foot.className = 'modal-foot';
  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn';
  cancelBtn.textContent = '取消';
  cancelBtn.addEventListener('click', () => close());
  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'btn primary';
  saveBtn.textContent = '保存';
  saveBtn.addEventListener('click', async () => {
    limitErr.hidden = true; reasonErr.hidden = true; saveErr.hidden = true;
    // 本地校验（与 API 同口径）：输入秒数最多三位小数（毫秒整数），换算后严格大于 2000；理由非空
    const secRaw = String(limitInput.value).trim();
    const decimals = secRaw.includes('.') ? secRaw.split('.')[1].length : 0;
    const secNum = Number(secRaw);
    const limitMs = Number.isFinite(secNum) && decimals <= 3 ? Math.round(secNum * 1000) : NaN;
    let bad = false;
    if (!Number.isFinite(limitMs) || limitMs <= 2000) {
      limitErr.textContent = '上限必须大于 2 秒';
      limitErr.hidden = false;
      bad = true;
    }
    const reason = reasonInput.value.trim();
    if (!reason) {
      reasonErr.textContent = '理由不能为空';
      reasonErr.hidden = false;
      bad = true;
    }
    if (bad) return;
    saveBtn.disabled = true; cancelBtn.disabled = true; // 保存中两按钮禁用
    try {
      const acts = window.ATBActions.tasks;
      const r = isEdit
        ? await acts.updateSlowCaseException({ state }, entry.id, { limitMs, reason }, project)
        : await acts.registerSlowCaseException({ state }, { file, name, limitMs, reason }, project);
      close();
      if (r && r.traceError) f_toast(`清单已保存，Git 留痕未完成：${r.traceError}`, false, null, { stayMs: 8000 });
      else f_toast(isEdit ? '已修改并留痕提交' : '已登记并留痕提交');
      if (cronSlowExcListRefresh) cronSlowExcListRefresh(); // 清单弹窗开着时原地刷新
      f_refreshCronTasks({ force: true }); // 结果区刷新（清单入口计数等）
    } catch (e) {
      saveBtn.disabled = false; cancelBtn.disabled = false;
      const msg = String(e && e.message ? e.message : e);
      if (msg.includes('上限')) { limitErr.textContent = msg; limitErr.hidden = false; }
      else if (msg.includes('理由')) { reasonErr.textContent = msg; reasonErr.hidden = false; }
      else { saveErr.textContent = msg; saveErr.hidden = false; }
    }
  });
  foot.append(cancelBtn, saveBtn);
  box.appendChild(foot);
  overlay.appendChild(box);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  document.body.appendChild(overlay);
  window.dispatchEvent?.(new CustomEvent('atb:overlay-open', { detail: overlay })); // 弹层打开即翻译（语言层据此就地翻译弹层文案）
  window.addEventListener('keydown', onKey, true);
  limitInput.focus();
}

// 私有：例外清单管理弹窗（SPEC-05）：标题「用例耗时例外（K 条）」，每条可见文件、用例名、上限、
// 理由与登记时间，行尾「修改」「撤销」；撤销走确认框（撤销后该用例下一轮起回到 2 秒判定）。
// 打开期间登记 / 修改 / 撤销成功后原地重拉（cronSlowExcListRefresh）。
function f_openSlowCaseExceptionListDialog(project) {
  const close = () => {
    if (cronSlowExcListRefresh === refresh) cronSlowExcListRefresh = null;
    window.removeEventListener('keydown', onKey, true);
    overlay.remove();
  };
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
  const overlay = document.createElement('div');
  overlay.className = 'modal-wrap slow-exc-wrap';
  const box = document.createElement('div');
  box.className = 'modal slow-exc-modal slow-exc-list-modal';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  const title = document.createElement('h3');
  title.className = 'slow-exc-title';
  title.textContent = '用例耗时例外';
  box.appendChild(title);
  const body = document.createElement('div');
  body.className = 'slow-exc-list-body';
  body.innerHTML = '<p class="muted small slow-exc-loading">清单加载中…</p>';
  box.appendChild(body);
  const foot = document.createElement('div');
  foot.className = 'modal-foot';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn';
  closeBtn.textContent = '关闭';
  closeBtn.addEventListener('click', () => close());
  foot.appendChild(closeBtn);
  box.appendChild(foot);
  overlay.appendChild(box);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  document.body.appendChild(overlay);
  window.dispatchEvent?.(new CustomEvent('atb:overlay-open', { detail: overlay }));
  window.addEventListener('keydown', onKey, true);
  // 撤销登记：确认框（沿用 f_uiConfirm）→ DELETE → toast + 清单原地刷新 + 结果区刷新
  const revoke = async (entry) => {
    const ok = await f_uiConfirm({
      title: '撤销耗时例外',
      message: '撤销后该用例将回到 2 秒判定上限，确认撤销？',
      confirmText: '确认撤销',
      cancelText: '取消',
      danger: true,
    });
    if (!ok) return;
    try {
      const r = await window.ATBActions.tasks.revokeSlowCaseException({ state }, entry.id, project);
      if (r && r.traceError) f_toast(`清单已保存，Git 留痕未完成：${r.traceError}`, false, null, { stayMs: 8000 });
      else f_toast('已撤销并留痕提交');
      if (cronSlowExcListRefresh) cronSlowExcListRefresh();
      f_refreshCronTasks({ force: true });
    } catch (e) { f_toast(e.message, true); }
  };
  const refresh = async () => {
    try {
      const r = await window.ATBActions.tasks.fetchSlowCaseExceptions({ state }, project);
      const exceptions = (r && Array.isArray(r.exceptions)) ? r.exceptions : [];
      title.textContent = `用例耗时例外（${exceptions.length} 条）`;
      if (!exceptions.length) {
        body.innerHTML = '<p class="muted small slow-exc-empty">还没有登记任何用例耗时例外</p>';
        return;
      }
      body.innerHTML = '';
      for (const entry of exceptions) {
        const row = document.createElement('div');
        row.className = 'slow-exc-row';
        row.innerHTML = `
          <div class="slow-exc-file muted small"></div>
          <div class="slow-exc-name"></div>
          <div class="slow-exc-meta muted small"></div>
          <div class="slow-exc-reason muted small"></div>
          <div class="slow-exc-actions dep-toolbar"><button type="button" class="btn" data-act="edit">修改</button><button type="button" class="btn danger" data-act="revoke">撤销</button></div>`;
        row.querySelector('.slow-exc-file').textContent = entry.file;
        row.querySelector('.slow-exc-name').textContent = entry.name;
        row.querySelector('.slow-exc-meta').textContent = `上限 ${f_cronLimitSecText(entry.limitMs)} 秒 · 登记时间 ${f_cronTime(entry.createdAt)}`;
        row.querySelector('.slow-exc-reason').textContent = `理由：${String(entry.reason || '')}`;
        row.querySelector('[data-act="edit"]').addEventListener('click', () => f_openSlowCaseExceptionDialog({ mode: 'edit', project, entry }));
        row.querySelector('[data-act="revoke"]').addEventListener('click', () => revoke(entry));
        body.appendChild(row);
      }
    } catch (e) {
      body.innerHTML = '';
      const errNote = document.createElement('div');
      errNote.className = 'notice warn';
      errNote.textContent = `清单读取失败：${String(e && e.message ? e.message : e)}`;
      body.appendChild(errNote);
    }
  };
  cronSlowExcListRefresh = refresh;
  return refresh();
}

// 私有：用例耗时例外交互绑定（全局面板结果区与任务页 cron 页签共用）：合理例外展开 / 收起、
// 告警行与合理例外行的「登记为例外」、项目区「查看全部例外（K 条）」入口
function f_bindSlowCaseExceptionActions(scope) {
  for (const i_el of scope.querySelectorAll('[data-slow-exc-toggle]')) {
    i_el.addEventListener('click', () => {
      const id = i_el.dataset.slowExcToggle;
      if (cronSlowOkExpanded.has(id)) cronSlowOkExpanded.delete(id);
      else cronSlowOkExpanded.add(id);
      if (state.global.open) f_renderCronRegion();
      else f_renderBatchDrawer();
    });
  }
  for (const i_el of scope.querySelectorAll('[data-slow-exc-register]')) {
    i_el.addEventListener('click', () => {
      let target = null;
      try { target = JSON.parse(i_el.dataset.slowExcRegister); } catch { target = null; }
      if (!target || !target.file || !target.name) return;
      const section = i_el.closest('[data-cron-project]');
      const project = (section && section.dataset.cronProject) || state.project || '';
      return f_slowCaseRegisterClick(project, target);
    });
  }
  for (const i_el of scope.querySelectorAll('[data-cron-slow-exc-list]')) {
    i_el.addEventListener('click', () => f_openSlowCaseExceptionListDialog(i_el.dataset.cronSlowExcList || state.project || ''));
  }
}

// 全局面板「定时测试结果」区：按项目分组（最近一次摘要卡 + 更早历史倒序 + 延后说明 + 复制）
function f_renderCronRegion() {
  const host = document.querySelector('#cronResultsRegion');
  if (!host) return;
  const data = state.cronGlobal;
  if (!data) {
    host.innerHTML = '<p class="muted small cron-region-loading">定时测试结果加载中…</p>';
    return;
  }
  const projects = data.projects || [];
  if (!projects.length) {
    host.innerHTML = '<p class="muted small cron-region-empty">没有项目配置定时任务（到各项目任务模块「定时任务」页签创建）。</p>';
    return;
  }
  host.innerHTML = projects.map((p) => f_cronProjectHtml(p)).join('');
  f_bindCronRegion(host);
}

function f_cronProjectHtml(p) {
  if (p.error) {
    return `
      <section class="cron-project" data-cron-project="${f_esc(p.root)}">
        <header class="cron-project-head"><span class="cron-proj-name" title="${f_esc(p.root)}">${f_esc(p.name || '')}</span></header>
        <div class="notice warn">读取失败：${f_esc(p.error || '未知原因')}（随轮询自动重试）</div>
      </section>`;
  }
  const r = p.latest;
  // 空态没有可复制的内容：不显示「复制结果与输出」按钮（README SPEC-05）
  const copyBtn = r ? '<button type="button" class="btn" data-cron-copy-latest>复制结果与输出</button>' : '';
  const deferLine = p.defer ? `<div class="notice warn cron-defer-line">${f_esc(f_cronDeferLineText(p.defer))}</div>` : '';
  const card = r ? `
    <div class="cron-summary-card" data-cron-latest="${f_esc(r.id)}">
      <div class="cron-summary-head">
        ${f_cronBadge(r)}${f_cronManualBadge(r)}
        <span class="cron-task-name">${f_esc(r.taskName || '')}</span>
        <span class="muted small">触发 ${f_esc(f_cronTime(r.triggerAt))} · 耗时 ${f_esc(f_cronDuration(r.durationMs))}</span>
      </div>
      ${f_cronStagesHtml(r, r.id)}
      ${r.testRan && !r.countsUnknown ? `<div class="cron-counts">${r.displayPass} 通过 / ${r.displayFail} 失败</div>` : ''}
      ${r.excludedCount ? `<div class="muted small cron-excluded-note">已排除 ${r.excludedCount} 条未开发条目的预期红灯</div>` : ''}
      ${f_cronMutationSummaryHtml(r.mutation)}
      ${f_cronCoverageHtml(r)}
      ${f_cronSlowCasesHtml(r)}
      ${r.bugIds && r.bugIds.length ? `<div class="muted small cron-bug-note">关联 Bug ${r.bugIds.length} 条：${f_esc(r.bugIds.join('、'))}</div>` : ''}
      ${!r.lintOk ? `<div class="notice warn cron-lint-note">lint 失败：${f_esc(r.lintError || '')}，测试未运行</div>` : ''}
      ${(r.keptFailures || []).length ? `<div class="muted small cron-kept-failures">保留失败：${r.keptFailures.map((n) => `<span class="cron-kept-failure">${f_esc(n)}</span>`).join('、')}</div>` : ''}
      ${r.summary ? `<div class="muted small cron-run-summary-text">${f_esc(r.summary)}</div>` : ''}
    </div>`
    : '<div class="cron-empty-run"><p class="muted small">暂无运行记录</p></div>';
  const history = (p.history || []).length
    ? `<div class="cron-history">${p.history.map((run) => f_cronHistoryRowHtml(run)).join('')}</div>`
    : (r ? '<p class="muted small cron-history-empty">没有更早的运行记录</p>' : '');
  // REQ-20261211-004 SPEC-05：「查看全部例外（K 条）」清单管理入口（每项目一个；K=0 不显示）
  const excToolbar = p.slowExceptionCount
    ? `<div class="cron-slow-exc-toolbar"><button type="button" class="btn small" data-cron-slow-exc-list="${f_esc(p.root)}">查看全部例外（${Number(p.slowExceptionCount)} 条）</button></div>`
    : '';
  return `
    <section class="cron-project" data-cron-project="${f_esc(p.root)}">
      <header class="cron-project-head">
        <span class="cron-proj-name" title="${f_esc(p.root)}">${f_esc(p.name || '')}</span>
        ${copyBtn}
      </header>
      ${deferLine}
      ${card}
      ${history}
      ${excToolbar}
    </section>`;
}

function f_cronHistoryRowHtml(run) {
  const open = cronExpanded.has(run.id);
  return `
    <div class="cron-run-row" data-run-id="${f_esc(run.id)}">
      <div class="cron-run-row-main">
        <span class="cron-run-time">${f_esc(f_cronTime(run.triggerAt))}</span>
        ${f_cronBadge(run)}${f_cronManualBadge(run)}
        <span class="muted small">耗时 ${f_esc(f_cronDuration(run.durationMs))}</span>
        <span class="cron-run-row-actions dep-toolbar">
          <button type="button" class="btn" data-cron-expand="${f_esc(run.id)}">查看输出</button>
          <button type="button" class="btn" data-cron-copy-run="${f_esc(run.id)}" aria-label="复制 ${f_esc(f_cronTime(run.triggerAt))} 这次运行的结果与输出">复制</button>
        </span>
      </div>
      ${open ? f_cronRunDetailHtml(run, false) : ''}
    </div>`;
}

// 私有：同一轮运行的明细块（REQ-20261204-002）——全局面板历史行与任务页结果区（最近一次 +
// 历史行）共用同一个函数，「两处说法一致」（SPEC-03）靠共用代码保证；内容：阶段块（旧记录没有
// 时不渲染）、完整运行摘要、「保留失败：」用例名清单、排除计数、覆盖率说明、耗时告警逐条明细、
// 历史变异记录明细（旧记录才有）和输出文本。withBugLinks 为真时加「关联 Bug」编号链接行
// （任务页直达条目详情，SPEC-04）；全局面板保持既有展示（无该行），传 false。
// 「自动退回未完成」受阻行（REQ-20261207-001 SPEC-05）两处明细都展示，紧跟「关联 Bug」行之后。
function f_cronRunDetailHtml(run, withBugLinks) {
  return `<div class="cron-run-detail">
        ${f_cronStagesHtml(run, run.id)}
        ${run.summary ? `<div class="muted small">${f_esc(run.summary)}</div>` : ''}
        ${(run.keptFailures || []).length ? `<div class="muted small cron-kept-failures">保留失败：${run.keptFailures.map((n) => `<span class="cron-kept-failure">${f_esc(n)}</span>`).join('、')}</div>` : ''}
        ${run.excludedCount ? `<div class="muted small">已排除 ${run.excludedCount} 条未开发条目的预期红灯</div>` : ''}
        ${withBugLinks ? f_cronBugLinksHtml(run) : ''}
        ${f_cronBugReturnNoteHtml(run)}
        ${f_cronCoverageHtml(run)}
        ${f_cronSlowCasesHtml(run)}
        ${f_cronMutationDetailHtml(run.mutation)}
        <pre class="cron-run-output">${f_esc(run.output || '')}</pre>
      </div>`;
}

// 主轮询刷新口（board.mjs poll → application.mjs → 本函数）：任务页 / 全局面板在途时拉取；
// 数据签名变化才重绘对应视图。BUG-20261212-007 起 AI 页签横幅不读这份数据（改由当前轮接口的
// cronRun 驱动），本函数只服务定时任务页签与全局面板。
async function f_refreshCronTasks() {
  const wantTasks = state.view === 'runs';
  const wantGlobal = !!state.global.open;
  if (!wantTasks && !wantGlobal) return;
  const acts = window.ATBActions.tasks;
  const jobs = [];
  if (wantTasks) jobs.push(acts.fetchCronTasks({ state }).then((d) => ({ kind: 'tasks', d })).catch((e) => ({ kind: 'tasks', error: e })));
  if (wantGlobal) jobs.push(acts.fetchCronGlobal({ state }).then((d) => ({ kind: 'global', d })).catch((e) => ({ kind: 'global', error: e })));
  const results = await Promise.all(jobs);
  let tasksChanged = false;
  for (const res of results) {
    if (res.kind === 'tasks') {
      const d = res.error ? { error: res.error.message } : res.d;
      // 载荷签名剔除已用毫秒（REQ-20261204-001）：运行中只有已用毫秒变化时不重绘面板，
      // 由 f_patchCronStageElapsed 就地更新时间文字（保持历史展开与键盘焦点，SPEC-02）
      const sig = f_cronStableSig(d);
      if (sig !== cronTasksSig) {
        cronTasksSig = sig;
        state.cronTasks = d;
        tasksChanged = true;
      } else {
        state.cronTasks = d; // 数据（含最新已用毫秒）照常更新，视图不重绘
      }
    } else {
      const d = res.error ? { error: res.error.message } : res.d;
      const sig = f_cronStableSig(d);
      if (sig !== cronGlobalSig) {
        cronGlobalSig = sig;
        state.cronGlobal = d;
        if (state.global.open) f_renderCronRegion();
      } else {
        state.cronGlobal = d;
      }
    }
  }
  if (tasksChanged && state.view === 'runs') {
    // BUG-20261204-005 SC-DISPATCH-17 + BUG-20261205-002：定时任务数据的到达与变化只重绘消费
    // 它的区域——cron 页签只重绘定时任务面板分区（首轮到达同样只落在该分区，不在 cron 页签
    // 时分区不存在就不重绘）。BUG-20261212-007 起 AI 页签横幅不再消费这份数据（改读当前轮
    // 接口的 cronRun，由 refreshBatchData / refreshRefineData 收敛后就地同步），整板重建面板
    // 会抹掉未保存输入（如派发页时限草稿）与焦点，违背轮询收敛「不重建面板」口径。
    if (state.batch.mode === 'cron') f_renderCronPanelRegion();
  }
  if (state.view === 'runs' || state.global.open) f_patchCronStageElapsed(); // 已用毫秒变化只更新时间文字（SPEC-02，REQ-20261204-001）
}

function f_bindCronPanel(drawer) {
  const create = drawer.querySelector('#cronCreate');
  if (create) create.addEventListener('click', () => { cronFormOpen = true; cronFormEditId = null; cronFormError = ''; f_renderBatchDrawer(); });
  const cancel = drawer.querySelector('#cronFormCancel');
  if (cancel) cancel.addEventListener('click', () => { cronFormOpen = false; cronFormEditId = null; cronFormError = ''; f_renderBatchDrawer(); });
  const save = drawer.querySelector('#cronFormSave');
  if (save) save.addEventListener('click', () => f_cronFormSave());
  // REQ-20261214-003：「脚本设置」提示区的确认（补写缺失脚本并创建）/ 取消（不写不建）
  const setupConfirm = drawer.querySelector('#cronScriptSetupConfirm');
  if (setupConfirm) setupConfirm.addEventListener('click', () => f_cronSetupConfirm());
  const setupCancel = drawer.querySelector('#cronScriptSetupCancel');
  if (setupCancel) setupCancel.addEventListener('click', () => f_cronSetupCancel());
  for (const i_el of drawer.querySelectorAll('[data-cron-toggle]')) {
    i_el.addEventListener('click', async () => {
      const t = (state.cronTasks?.tasks || []).find((x) => x.id === i_el.dataset.cronToggle);
      if (!t) return;
      try {
        await window.ATBActions.tasks.updateCronTask({ state }, t.id, { enabled: t.enabled === false });
        await f_refreshCronTasks({ force: true });
      } catch (e) { f_toast(e.message, true); }
    });
  }
  for (const i_el of drawer.querySelectorAll('[data-cron-edit]')) {
    i_el.addEventListener('click', () => {
      cronFormOpen = true;
      cronFormEditId = i_el.dataset.cronEdit;
      cronFormError = '';
      f_renderBatchDrawer();
    });
  }
  for (const i_el of drawer.querySelectorAll('[data-cron-del]')) {
    i_el.addEventListener('click', async () => {
      const t = (state.cronTasks?.tasks || []).find((x) => x.id === i_el.dataset.cronDel);
      if (!t) return;
      const ok = await f_uiConfirm({
        title: `确认删除定时任务「${t.name}」？`,
        message: '删除后不再触发；已产生的运行记录保留在账本里。',
        confirmText: '删除',
        cancelText: '取消',
        danger: true,
      });
      if (!ok) return;
      try {
        await window.ATBActions.tasks.deleteCronTask({ state }, t.id);
        await f_refreshCronTasks({ force: true });
      } catch (e) { f_toast(e.message, true); }
    });
  }
  for (const i_el of drawer.querySelectorAll('[data-cron-run]')) {
    i_el.addEventListener('click', () => f_submitCronRun(i_el.dataset.cronRun));
  }
  for (const i_el of drawer.querySelectorAll('[data-cron-abort]')) {
    i_el.addEventListener('click', () => f_cronAbortConfirm());
  }
  // REQ-20261204-002 运行结果区：最近一次 / 历史行的「查看输出」、历史列表开关、读取失败重试
  for (const i_el of drawer.querySelectorAll('[data-cron-result-toggle]')) {
    i_el.addEventListener('click', () => f_cronToggleRunDetail(i_el.dataset.cronResultToggle));
  }
  for (const i_el of drawer.querySelectorAll('[data-cron-row-toggle]')) {
    i_el.addEventListener('click', () => f_cronToggleHistoryDetail(i_el.dataset.cronRowToggle));
  }
  for (const i_el of drawer.querySelectorAll('[data-cron-result-history]')) {
    i_el.addEventListener('click', () => {
      const id = i_el.dataset.cronResultHistory;
      if (cronResultHistoryOpen.has(id)) cronResultHistoryOpen.delete(id);
      else cronResultHistoryOpen.add(id);
      f_renderBatchDrawer();
    });
  }
  for (const i_el of drawer.querySelectorAll('[data-cron-result-retry]')) {
    i_el.addEventListener('click', () => f_cronRetryRunDetail(i_el.dataset.cronResultRetry));
  }
  f_bindSlowCaseExceptionActions(drawer); // REQ-20261211-004：例外登记 / 清单入口 / 合理例外展开
  // SPEC-04：结果区里的 Bug 编号链接支持键盘操作——聚焦后回车 / 空格等同点击（点击沿用
  // f_bindBatchDrawer 里既有的 [data-goto-item] 绑定；其它位置的条目链接本单不动）
  for (const i_el of drawer.querySelectorAll('.cron-bug-link')) {
    i_el.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      f_applicationActions().app.openDrawer(i_el.dataset.gotoItem);
    });
  }
}

// 私有：定时任务面板分区就地重绘（BUG-20261205-002）。定时任务数据的到达与变化只替换
// .cron-panel 分区并重绑面板内交互，不整抽屉重建——整抽屉重建会把派发 / 测试 / 总结 / 翻译
// 页签内未保存的输入草稿与焦点一并抹掉（首轮到达也不例外的口径见 f_refreshCronTasks）；
// 分区不存在（当前页签不消费，如抽屉未渲染或已切走）就不重绘，数据留在 state 待下次渲染取用。
// 分区内 [data-goto-item]（Bug 编号链接）的点击绑定来自 f_bindBatchDrawer，替换节点后在此补绑。
// 分区里的新建 / 编辑表单同样不消费轮询数据（BUG-20261205-002 SC-10）：重绘只反映任务列表与
// 失败提示的变化，表单里正在填写的未保存输入（任务名称、cron 表达式）与焦点原样保留——
// 替换前先取 live 输入值与焦点位置，替换重绑后回填，避免「失败的一拍清掉正在填的表单」。
function f_renderCronPanelRegion() {
  const drawer = f_$('#batchDrawer');
  const panel = drawer?.querySelector('.drawer-body .cron-panel');
  if (!panel) return;
  const liveForm = panel.querySelector('.cron-form');
  const focusId = liveForm?.contains(document.activeElement) ? (document.activeElement.id || null) : null;
  const draft = liveForm
    ? { name: liveForm.querySelector('#cronFormName')?.value, cron: liveForm.querySelector('#cronFormCron')?.value }
    : null;
  panel.outerHTML = f_renderCronPanel();
  f_bindCronPanel(drawer);
  for (const i_el of drawer.querySelectorAll('.cron-panel [data-goto-item]')) {
    i_el.addEventListener('click', () => f_applicationActions().app.openDrawer(i_el.dataset.gotoItem));
  }
  if (!draft) return;
  const nameInput = drawer.querySelector('.cron-panel #cronFormName');
  const cronInput = drawer.querySelector('.cron-panel #cronFormCron');
  if (nameInput) nameInput.value = draft.name;
  if (cronInput) cronInput.value = draft.cron;
  // 焦点回填按 id 落到重绘后的新控件上（旧节点已被分区替换摘除，对游离节点 focus 无效）
  if (focusId) drawer.querySelector(`.cron-panel #${focusId}`)?.focus();
}

// ---------- REQ-20261204-002 结果区交互：明细按需读取与展开状态 ----------

// 私有：最近一次「查看输出 / 收起输出」——数据随列表自带（含输出），展开即登记为已读到，
// 不发请求；这样它以后进入历史也不用再读（SPEC-12）
function f_cronToggleRunDetail(runId) {
  const task = (state.cronTasks?.tasks || []).find((x) => x.lastRun && x.lastRun.id === runId);
  if (!task) return;
  if (cronResultExpanded.has(runId)) cronResultExpanded.delete(runId);
  else {
    cronResultExpanded.add(runId);
    cronResultCache.set(runId, task.lastRun);
  }
  f_renderBatchDrawer();
}

// 私有：历史行「查看输出 / 收起输出」——点开时才向服务端读取这一轮明细（SPEC-02）；
// 同一轮只读一次（读取中不重复发、已读到直接显示），只有失败后的「重试」再发（SPEC-11）
async function f_cronToggleHistoryDetail(runId) {
  const task = (state.cronTasks?.tasks || []).find((x) => (x.history || []).some((h) => h.id === runId));
  if (!task) return;
  if (cronResultExpanded.has(runId)) {
    cronResultExpanded.delete(runId);
    f_renderBatchDrawer();
    return;
  }
  cronResultExpanded.add(runId);
  if (!cronResultCache.has(runId) && !cronResultLoading.has(runId)) await f_cronLoadRunDetail(task.id, runId);
  else f_renderBatchDrawer();
}

// 私有：读取失败后的「重试」——清掉失败原因再读一次（SPEC-10）
async function f_cronRetryRunDetail(runId) {
  const tasks = state.cronTasks?.tasks || [];
  const task = tasks.find((x) => (x.history || []).some((h) => h.id === runId))
    || tasks.find((x) => x.lastRun && x.lastRun.id === runId);
  if (!task || cronResultLoading.has(runId)) return;
  cronResultError.delete(runId);
  await f_cronLoadRunDetail(task.id, runId);
}

// 私有：按需读取某一轮明细。读取中先重绘（行内显示「输出加载中…」）；响应到达后只写缓存 /
// 失败原因，仅当该行仍处于展开状态才重绘——已收起的行不会被迟到的响应重新展开（SPEC-11），
// 读取失败在原行显示原因与「重试」（SPEC-10）。只发 GET，不写任务配置与运行账本（SPEC-12）
async function f_cronLoadRunDetail(taskId, runId) {
  cronResultLoading.set(runId, true);
  cronResultError.delete(runId);
  f_renderBatchDrawer();
  try {
    const d = await window.ATBActions.tasks.fetchCronRunDetail({ state }, taskId, runId);
    cronResultCache.set(runId, d.run);
  } catch (e) {
    cronResultError.set(runId, e.message);
  } finally {
    cronResultLoading.delete(runId);
  }
  if (cronResultExpanded.has(runId)) f_renderBatchDrawer();
}

async function f_submitCronRun(id) {
  const project = state.project;
  const key = JSON.stringify([project, id]);
  if (f_cronRunRequests.get(key)?.pending) return;
  f_cronRunRequests.set(key, { pending: true });
  f_renderBatchDrawer();
  try {
    await window.ATBActions.tasks.triggerCronRun({ state }, id);
    if (state.project === project) await f_refreshCronTasks();
    f_cronRunRequests.delete(key);
  } catch (error) {
    f_cronRunRequests.set(key, { error: error.message });
  }
  if (state.project === project && state.view === 'runs') f_renderBatchDrawer();
}

// 保存（新建 / 编辑）：失败在表单即时显示服务端可读原因，不关闭表单、不清空已填内容。
// REQ-20261214-003 SPEC-02：新建走原始响应通道——被 409 拒（缺脚本 / package.json 不可读）时
// 装载「脚本设置」提示区状态并重绘定时任务分区（草稿保留），任务不创建，等用户确认（SPEC-03）
// 或取消（SPEC-04）；其他非 2xx 沿用既有错误行
async function f_cronFormSave() {
  if (cronFormPending) return;
  cronFormPending = true;
  // 就地改按钮（禁用 + 提交中…），不重绘面板——双击窗口内第二次点击落在禁用按钮上不派发事件
  //（口径同 f_cronSetupConfirm 的确认按钮；REQ-20261218-006 SPEC-07 后直接创建也经保存按钮，
  // 防重复创建），成功 / 失败收尾都恢复
  const saveBtn = document.querySelector('#cronFormSave');
  if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = '提交中…'; }
  const nameInput = document.querySelector('#cronFormName');
  const cronInput = document.querySelector('#cronFormCron');
  const name = nameInput ? nameInput.value.trim() : '';
  const cron = cronInput ? cronInput.value.trim() : '';
  try {
    if (cronFormEditId) await window.ATBActions.tasks.updateCronTask({ state }, cronFormEditId, { name, cron });
    else {
      const res = await window.ATBActions.tasks.createCronTaskRaw({ state }, { name, cron, enabled: true });
      if (!res.ok && res.status === 409 && Array.isArray(res.body?.missingScripts)) {
        cronFormPending = false;
        if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = '保存'; }
        cronSetupState = { pkgAvailable: res.body.pkgAvailable !== false, missingScripts: res.body.missingScripts };
        cronFormError = '';
        f_renderCronPanelRegion();
        return;
      }
      if (!res.ok) throw new Error(res.body?.error || `${res.status} ${res.statusText}`);
      cronSetupState = null;
    }
    cronFormOpen = false;
    cronFormEditId = null;
    cronFormError = '';
    cronFormPending = false;
    await f_refreshCronTasks({ force: true });
  } catch (e) {
    cronFormPending = false;
    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = '保存'; }
    cronFormError = e.message;
    const errEl = document.querySelector('#runsView .cron-form-error');
    if (errEl) { errEl.textContent = e.message; errEl.hidden = false; }
    else f_renderBatchDrawer();
  }
}

// REQ-20261214-003 SPEC-03 / SPEC-06：确认后调 setup-scripts 补写缺失脚本并自动创建任务。
// pending 先就地改按钮（禁用 + 提交中…），不重绘面板——双击窗口内第二次点击落在禁用按钮上
// 不派发事件、重绘也会让定位器找不到原按钮，二者都靠就地补丁避免重复写脚本 / 重复创建；
// 成功关表单刷新列表（addedScripts 非空时挂一次性提交提醒）；失败保留提示区、错误行显示
// 含错误码的可读原因，按钮恢复可重试
async function f_cronSetupConfirm() {
  if (cronSetupPending) return;
  cronSetupPending = true;
  const btn = document.querySelector('#cronScriptSetupConfirm');
  if (btn) { btn.disabled = true; btn.textContent = '提交中…'; }
  const nameInput = document.querySelector('#cronFormName');
  const cronInput = document.querySelector('#cronFormCron');
  const payload = {
    name: nameInput ? nameInput.value.trim() : '',
    cron: cronInput ? cronInput.value.trim() : '',
    enabled: true,
  };
  try {
    const d = await window.ATBActions.tasks.setupCronTaskScripts({ state }, payload);
    cronFormOpen = false;
    cronFormEditId = null;
    cronFormError = '';
    cronSetupState = null;
    cronSetupPending = false;
    if (Array.isArray(d.addedScripts) && d.addedScripts.length) {
      cronScriptNotice = `已在 package.json 中添加 ${d.addedScripts.join('、')} 脚本，请检查并提交该文件`;
    }
    await f_refreshCronTasks({ force: true });
  } catch (e) {
    cronSetupPending = false;
    cronFormError = `脚本设置失败：${e.message}`;
    if (f_$('#batchDrawer')?.querySelector('.drawer-body .cron-panel')) f_renderCronPanelRegion();
    else f_renderBatchDrawer();
  }
}

// REQ-20261214-003 SPEC-04：取消不写不建——就地摘除提示区（重绘会把正在填写的名称 / cron
// 草稿清掉，与保存失败路径同一「不重绘」口径），表单保持打开、已填内容原样保留
function f_cronSetupCancel() {
  cronSetupState = null;
  cronSetupPending = false;
  cronFormError = '';
  const region = document.querySelector('#runsView .cron-script-setup');
  if (region) region.remove();
  else f_renderBatchDrawer();
}

// 人工终止（SPEC-08）：终止前二次确认；确认后账本记「已人工终止」，等待中的任务即可开始。
// BUG-20261212-007：运行中任务按入口取数——AI 分析 / AI 开发页签横幅读页签自己接口收敛的
// state.batchCronRun，「定时任务」页签仍读 /api/cron-tasks 收敛的 state.cronTasks.running；
// 终止后按当前页签自己的数据链刷新（app.refreshBatch 按模式分派），横幅 / 面板随之更新，
// 停在 AI 页签时不新增定时任务接口请求。
async function f_cronAbortConfirm() {
  const mode = state.batch.mode;
  const fromBanner = mode === 'refine' || mode === 'develop';
  const running = fromBanner ? state.batchCronRun : state.cronTasks?.running;
  const ok = await f_uiConfirm({
    title: '确认终止本次定时测试？',
    message: `终止后本次运行记为「已人工终止」（${running ? running.taskName || '定时任务' : '定时任务'}），等待中的新任务即可开始。`,
    confirmText: '终止',
    cancelText: '取消',
    danger: true,
  });
  if (!ok) return;
  try {
    if (running) await window.ATBActions.tasks.abortCronRun({ state }, running.taskId || running.runId);
    if (fromBanner) await f_applicationActions().app.refreshBatch();
    else await f_refreshCronTasks();
  } catch (e) { f_toast(e.message, true); }
}

function f_bindCronRegion(host) {
  const project = (section) => section?.dataset.cronProject || '';
  const latest = host.querySelector('[data-cron-copy-latest]');
  if (latest) {
    latest.addEventListener('click', () => {
      const section = latest.closest('.cron-project');
      const p = (state.cronGlobal?.projects || []).find((x) => x.root === project(section));
      if (!p || !p.latest) return;
      return f_cronCopyAction(f_cronCopyRunText(p.root, p.latest, p.defer ? f_cronDeferLineText(p.defer) : ''), latest);
    });
  }
  for (const i_el of host.querySelectorAll('[data-cron-copy-run]')) {
    i_el.addEventListener('click', () => {
      const row = i_el.closest('[data-run-id]');
      const section = i_el.closest('.cron-project');
      const p = (state.cronGlobal?.projects || []).find((x) => x.root === project(section));
      const run = (p?.history || []).find((x) => x.id === row?.dataset.runId);
      if (!run) return;
      return f_cronCopyAction(f_cronCopyRunText(p.root, run, ''), i_el);
    });
  }
  for (const i_el of host.querySelectorAll('[data-cron-expand]')) {
    i_el.addEventListener('click', () => {
      const id = i_el.dataset.cronExpand;
      if (cronExpanded.has(id)) cronExpanded.delete(id);
      else cronExpanded.add(id);
      f_renderCronRegion();
    });
  }
  f_bindSlowCaseExceptionActions(host); // REQ-20261211-004：例外登记 / 清单入口 / 合理例外展开
}

async function f_laneQuickCreate() {
  const quick = f_$('#laneQuickEntry');
  if (!quick) return;
  return f_applicationActions().tasks.laneQuickCreate(quick.disabled);
}

/* ---------- 已完成条目提交状态（BUG-20260910-014 保留部分）：列表徽标 + 详情字段 ---------- */
/* REQ-20260911-010：批量 Commit 面板（页签/启动区/运行面板/记录/创建/暂停/终止）已随人工
   批量提交流程回退整体移除；本节仅保留提交状态展示（取数换源 /api/commit/item-status →
   REQ-20260911-009 索引）。BUG-20260912-003：展示格式调整——去掉「已提交」徽标与
   「N 个提交号」折叠层，提交号只显示前 5 位短号直显，双击短号复制完整 40 位 hash。
   BUG-20261129-010：列表卡片不再展示提交号（只保留「未提交」标记与重试按钮）；
   短提交号与双击复制只在详情抽屉「提交状态」行保留。 */

function f_commitShortHash(h) {
  return String(h).slice(0, 5);
}

// 提交号列表：5 位短号直显（完整 hash 悬停 title 可见）；双击短号复制完整值（data-copy-hash →
// bindCommitWidgets dblclick），复制失败可手动框选完整值
function f_commitHashListHtml(hashes) {
  return `<div class="commit-hash-list">${hashes.map((h) => `
    <code class="commit-hash" title="完整提交号：${f_esc(h)}（双击复制完整值）" data-copy-hash="${f_esc(h)}">${f_esc(f_commitShortHash(h))}</code>`).join('')}</div>`;
}

function f_commitBadgeHtml(it) {
  const im = f_applicationActions().app.itemPresentation(it);
  if (!im.commitVisible) return '';
  const cs = state.commitStatus || { map: {}, error: null };
  if (cs.error) {
    return `<button type="button" class="commit-badge cm-error" data-commit-retry title="提交状态查询失败：${f_esc(cs.error)}。点击重试；已加载的成功记录保留。">提交状态加载失败</button>`;
  }
  const rec = (cs.map || {})[it.id];
  const hashes = (rec && rec.commits) || [];
  if (!hashes.length) {
    return `<span class="commit-badge cm-uncommitted" title="尚无关联提交（自动提交完成后更新标记）">未提交</span>`;
  }
  // BUG-20261129-010：名下有关联提交时列表卡片不留任何提交标记（提交号只在详情里看）
  return '';
}

// 详情页提交状态补充：短提交号列表（双击逐个复制完整值）；错误态给重试按钮
function f_commitStatusDetailHtml(it) {
  const cs = state.commitStatus || { map: {}, error: null };
  if (cs.error) {
    return ' <button type="button" class="btn small" data-commit-retry title="重新读取提交状态">重试读取</button>';
  }
  const rec = (cs.map || {})[it.id];
  const hashes = (rec && rec.commits) || [];
  return hashes.length ? f_commitHashListHtml(hashes) : '';
}

// REQ-20261130-005：详情提交状态默认收起——原位置只留「提交状态」开关（鼠标/键盘可操作的
// 按钮），打开详情不发起提交状态读取，列表徽标仍走主轮询。点击开关展开后才由 action 读取，
// 展开区依次给「读取中」提示或徽标 + 短提交号（含失败提示与重试）；再次点击收起。
// 展开态存 state.drawer.commitOpen：轮询重建抽屉后保持现状（不自行展开已收起区域），
// 打开/切换条目时随 state.drawer 重置回收起，不显示上一条目的明细。
function f_commitStatusToggleHtml(it) {
  const open = !!state.drawer.commitOpen;
  const cs = state.commitStatus || {};
  const body = !open ? ''
    : cs.loading ? '<span class="commit-status-cell"><span class="muted">读取中…</span></span>'
      : `<span class="commit-status-cell">${f_commitBadgeHtml(it)}${f_commitStatusDetailHtml(it)}</span>`;
  return `<button type="button" class="commit-status-toggle" data-commit-toggle aria-expanded="${open ? 'true' : 'false'}" title="${open ? '收起本条目的提交状态' : '展开读取本条目的提交状态'}">提交状态</button>${body}`;
}

// 提交号双击复制 / 状态重试 / 详情收起开关：均不冒泡（不打断行点击打开详情）
function f_bindCommitWidgets(root) {
  for (const i_el of root.querySelectorAll('[data-commit-toggle]')) {
    i_el.addEventListener('click', (e) => {
      e.stopPropagation();
      return f_applicationActions().app.toggleCommitStatus(); // REQ-20261130-005：展开才读取，收起不请求
    });
  }
  for (const i_el of root.querySelectorAll('[data-copy-hash]')) {
    i_el.addEventListener('click', (e) => e.stopPropagation()); // BUG-20260912-003：双击前的单击不冒泡（不误开详情抽屉）
    i_el.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      return f_copyHash(i_el.dataset.copyHash, i_el); // 双击短号复制完整 40 位 hash
    });
  }
  for (const i_el of root.querySelectorAll('[data-commit-retry]')) {
    i_el.addEventListener('click', (e) => {
      e.stopPropagation();
      return f_applicationActions().app.retryCommitStatus();
    });
  }
}

// 完整提交号复制（口径对齐 copyId：经 ATBActions 剪贴板域写入，门面失败时 execCommand 降级；
// 失败提示手动框选完整值）。REQ-20261208-005：写入统一收口到 actions/clipboard.mjs。
// BUG-20260912-003：复制对象从「复制」按钮变为短提交号 code——成功反馈改为 copied 高亮 +
// toast（不再改写文本内容），复制内容仍为完整 40 位 hash。
async function f_copyHash(hash, i_el) {
  if (!i_el || i_el.dataset.copied) return;
  i_el.dataset.copied = '1'; // 异步复制和反馈期间防止重复触发
  const ok = await window.ATBActions.clipboard.copyText(hash);
  if (ok) {
    i_el.classList.add('copied');
    f_toast(`✓ 已复制完整提交号 ${f_commitShortHash(hash)}…`);
    setTimeout(() => {
      i_el.classList.remove('copied');
      delete i_el.dataset.copied;
    }, 1200);
  } else {
    delete i_el.dataset.copied;
    f_toast('复制失败，请手动框选完整提交号', true);
  }
}

function f_bindBatchDrawer() {
  const drawer = f_$('#batchDrawer');
  for (const b of drawer.querySelectorAll('[data-bmode]')) {
    b.addEventListener('click', () => {
      f_applicationActions().app.setBatchMode(b.dataset.bmode);
    });
  }
  for (const b of drawer.querySelectorAll('.task-pane-tab')) {
    b.addEventListener('click', () => f_activateTaskPane(b.dataset.taskScope, b.dataset.taskPane));
  }
  const nextBtn = drawer.querySelector('#batchNext');
  // REQ-20261210-013：启动前定时发布提醒（存在未发布定时发布计划即弹；fire-and-forget，
  // 查询与弹窗不阻塞创建——任务照常创建与执行）
  if (nextBtn) nextBtn.addEventListener('click', (...args) => {
    f_applicationActions().scheduledRelease.remindOnLaunch();
    return f_applicationActions().tasks.createBatchAndCopy(...args);
  });
  const recopy = drawer.querySelector('#batchRecopy');
  if (recopy) recopy.addEventListener('click', () => f_applicationActions().tasks.copyBatchPrompt('已复制提示词；请在当前项目的 Agent 会话粘贴发送'));
  const resumeCopy = drawer.querySelector('#batchResumeCopy');
  if (resumeCopy) resumeCopy.addEventListener('click', () => f_applicationActions().tasks.copyBatchPrompt('已复制续接提示词；新主会话粘贴发送后先核对再继续'));
  // BUG-20260910-005：头部「去新建 XX 会话」超链接（两面板共用绑定，data-new-session=zcode|codex）。
  // 单一触发路径（preventDefault 后统一按最新 state.project 构造深链）：鼠标点击与键盘
  // （聚焦后 Enter 触发 click）行为一致；点击不切页签、不重渲染、不动批次与队列；
  // zcode 沿用官方 workspace/open 深链（只打开工作区，会话需手动新建）、codex 走
  // threads/new?path=（不传 prompt，不注入、不发送）。
  // REQ-20260911-008：守卫通过后先自动复制当前面板最新提示词再跳深链（copyPromptAndOpenSession，
  // 复制完成后在函数内触发深链与 toast）；浏览器无法确认外部应用启动结果：只提示「已请求打开」，
  // 不宣称会话创建成功；未选项目 / 未检测到时点击仅说明原因，不导航也不复制。
  for (const i_el of drawer.querySelectorAll('[data-new-session]')) {
    i_el.addEventListener('click', (ev) => {
      ev?.preventDefault?.();
      f_applicationActions().app.newSession(i_el.dataset.newSession);
    });
  }
  // 探测失败后的「重新检测」（force 绕过 failed 防重，探测结束自动重渲染刷出结果）
  const wsRetry = drawer.querySelector('[data-ws-retry]');
  if (wsRetry) wsRetry.addEventListener('click', (ev) => { ev?.preventDefault?.(); f_applicationActions().refreshWorkspaceApps(true); });
  f_applicationActions().refreshWorkspaceApps(); // 宿主探测（fire-and-forget；成功/失败均重渲染刷出头部入口最终态）
  const pauseBtn = drawer.querySelector('#batchPause');
  if (pauseBtn) pauseBtn.addEventListener('click', (...args) => f_applicationActions().tasks.toggleBatchPause(...args));
  for (const i_el of drawer.querySelectorAll('[data-retry-run]')) {
    i_el.addEventListener('click', () => f_applicationActions().tasks.retryRunFromRecord(i_el.dataset.retryRun, i_el.dataset.retryKind));
  }
  const cRecopy = drawer.querySelector('#continueRecopy');
  if (cRecopy) cRecopy.addEventListener('click', async () => {
    return f_applicationActions().app.recopyContinuation();
  });
  const rfCreate = drawer.querySelector('#refineCreate');
  // REQ-20261210-013：启动前定时发布提醒（同 #batchNext——fire-and-forget，不阻塞创建）
  if (rfCreate) rfCreate.addEventListener('click', (...args) => {
    f_applicationActions().scheduledRelease.remindOnLaunch();
    return f_applicationActions().tasks.createRefineBatchAndCopy(...args);
  });
  const rfNext = drawer.querySelector('#refineNext');
  if (rfNext) rfNext.addEventListener('click', (...args) => {
    f_applicationActions().scheduledRelease.remindOnLaunch(); // REQ-20261210-013：同上，启动前提醒
    return f_applicationActions().tasks.createRefineBatchAndCopy(...args);
  }); // 复用同一创建流程
  const rfPause = drawer.querySelector('#refinePause');
  if (rfPause) rfPause.addEventListener('click', (...args) => f_applicationActions().tasks.toggleRefinePause(...args));
  const rfAbort = drawer.querySelector('#refineAbort');
  if (rfAbort) rfAbort.addEventListener('click', (...args) => f_applicationActions().tasks.abortRefineTask(...args));
  // REQ-20261206-001：在途运行的「强制收尾」——确认框归 View，收尾请求委托 action
  const devCloseout = drawer.querySelector('#batchForceCloseout');
  if (devCloseout) devCloseout.addEventListener('click', () => f_forceCloseoutFromPanel());
  const devAbort = drawer.querySelector('#batchAbort');
  if (devAbort) devAbort.addEventListener('click', (...args) => f_applicationActions().tasks.abortDevTask(...args));
  const sumAbort = drawer.querySelector('#summaryAbort');
  if (sumAbort) sumAbort.addEventListener('click', (...args) => f_applicationActions().tasks.abortSummaryTask(...args));
  const trAbort = drawer.querySelector('#translateAbort');
  if (trAbort) trAbort.addEventListener('click', (...args) => f_applicationActions().tasks.abortTranslateTask(...args));
  // REQ-20261201-012（README 界面展示 · 读取失败）：AI 分析分区读取失败后的「重试」——清除失败原因并重读
  const refineRetry = drawer.querySelector('#refineRetry');
  if (refineRetry) refineRetry.addEventListener('click', () => { state.refine.error = null; f_applicationActions().app.refreshRefine(); });
  const rfRecopy = drawer.querySelector('#refineRecopy');
  if (rfRecopy) rfRecopy.addEventListener('click', async () => {
    return f_applicationActions().app.recopyRefinePrompt();
  });
  f_bindCommitWidgets(drawer);
  // REQ-20261030-001：AI 分析 / AI 开发面板顶部的「终止测试」按钮（cron 运行提示横幅；两模式共用）
  const cronAbortTest = drawer.querySelector('#cronAbortTest');
  if (cronAbortTest) cronAbortTest.addEventListener('click', () => f_cronAbortConfirm());
  for (const i_el of drawer.querySelectorAll('[data-goto-item]')) {
    i_el.addEventListener('click', () => f_applicationActions().app.openDrawer(i_el.dataset.gotoItem));
  }
}

/* ---------- 条目详情：代码检视报告摘要（REQ-20261124-004，位置沿用原「批量执行设置」） ---------- */
// 基本信息里的摘要区容器：空壳（默认 hidden），内容由 f_renderReportSummary 探测报告后装载——
// BUG-20261202-005 EXPECT-15：没有任何检视报告（dev-changes.md / coverage-report.md 都没有）
// 时整块不显示，读取落定前后都不闪现；生成入口只在基本信息操作按钮行。
function f_reportSummaryHtml() {
  return '<section class="report-summary" id="reportSummary" aria-label="代码检视报告摘要" hidden></section>';
}

// 私有：摘要区头部（只有标题）。BUG-20261202-033：摘要区不再重复提供「代码检视」按钮，生成入口
// 只保留基本信息操作行的按钮；忙态仍按条目存放在 reportGenBusy，供抽屉重建后的基本信息按钮恢复。
function f_reportSummaryHeadHtml() {
  return '<div class="report-summary-head"><h4>代码检视报告摘要</h4></div>';
}

// 私有：装载摘要区。先探测两份报告文件是否存在：至少一份时显示并画与检视报告相同的两块
//（同一管线，逐行一致）；两份都没有时整块保持隐藏（EXPECT-15），只有覆盖率报告时照常显示、
// 关键代码变更块显示既有空态说明（EXPECT-16）。报告重新生成后也调它就地重读，抽屉重建时
// 随 f_bindReportSummary 再读一次。
async function f_renderReportSummary(it) {
  const host = f_$('#reportSummary');
  if (!host || state.drawer.id !== it.id) return;
  // 重建待恢复值在装载入口即取走（BUG-20261205-003）：探测发现没有报告而早退时也不残留，
  // 避免残留值泄漏给用户随后「代码检视」生成报告的就地重读——那是用户主动操作后的刷新，
  // 必须保持当前位置不动（design.md 明确口径），不是重建保位场景。
  const pendingRestore = f_renderDrawer.pendingScroll || 0;
  f_renderDrawer.pendingScroll = 0;
  // 在途待恢复值挂到条目上（BUG-20261205-003 SC-05）：装载被挂起期间再发生同条目重建时，
  // f_renderDrawer 据此保留原目标、不被短内容钳低的 scrollTop 覆盖；重建路径之外的就地重读
  //（「代码检视」生成完成，pendingRestore 为 0）顺带清掉在途值，用户主动刷新不被旧值拽动。
  // 落定 / 早退 / 被新渲染接替时按对象身份清除，被接替的旧调用不会误清新调用的值。
  const flight = pendingRestore ? { id: it.id, value: pendingRestore } : null;
  f_renderDrawer.flightScroll = flight;
  host.hidden = true;
  host.innerHTML = '';
  const q = `?project=${encodeURIComponent(state.project)}`;
  const probe = async (doc) => {
    try {
      const r = await fetch(`/api/item/${encodeURIComponent(it.id)}/doc/${doc}${q}`, { cache: 'no-store' });
      if (!r.ok) return false;
      const text = await r.text();
      return Boolean(text && text.trim());
    } catch { return false; }
  };
  const [hasChanges, hasCoverage] = await Promise.all([probe('dev-changes.md'), probe('coverage-report.md')]);
  // 私有：解除在途待恢复值——探测落定后的各处出口都不再有「装载完成回填」，在途值不清会让
  // 后续同条目重建误用旧目标；只清仍归属本调用的值（身份相同），被接替的旧调用不动新调用的值。
  const f_releaseFlight = () => { if (flight && f_renderDrawer.flightScroll === flight) f_renderDrawer.flightScroll = null; };
  if (!host.isConnected || state.drawer.id !== it.id) {
    f_releaseFlight();
    return;
  }
  if (!hasChanges && !hasCoverage) { f_releaseFlight(); return; } // 没有任何报告：整块不显示，不闪现标题与「尚未生成」
  host.hidden = false;
  host.innerHTML = `${f_reportSummaryHeadHtml()}<div data-summary-body></div>`;
  // 重建保位补齐（BUG-20261205-003）：抽屉重建时的同步滚动恢复被「摘要区尚未装载」的短内容
  // 钳住；装载落定后只在当前滚动位置确被钳低时补恢复一次（待恢复值已在函数入口取走），
  // 不把用户重建后已滚到的新位置拽回。
  const bodyNow = f_$('#drawer .drawer-body');
  const summaryRestore = pendingRestore && bodyNow && bodyNow.scrollTop < pendingRestore ? pendingRestore : 0;
  f_renderReportBlocks(host.querySelector('[data-summary-body]'), f_SUMMARY_MARKS, summaryRestore, () => {
    // 缺开发代码变更报告（EXPECT-16）：只把关键代码变更块换成本文档说明，摘要区与覆盖率块保留
    const changesBody = host.querySelector(`[${f_SUMMARY_MARKS.changesHost}]`);
    if (changesBody) changesBody.innerHTML = '<p class="muted" data-dev-changes-empty="1">尚未生成开发代码变更，点击基本信息「代码检视」按钮生成。</p>';
    else host.hidden = true;
  });
  f_releaseFlight(); // 待恢复值已交给渲染管线回填，解除在途登记
}

function f_bindReportSummary(it) {
  f_renderReportSummary(it);
}

// REQ-20261124-004「代码检视」生成入口。BUG-20261202-005 取消「代码检视」页签：生成后停留在基本
// 信息、摘要区就地重读；BUG-20261202-033 取消摘要区的第二个入口，只剩基本信息按钮。
function f_bindReportGeneration(drawer, it, selector = '[data-report-gen]') {
  drawer?.querySelectorAll(selector).forEach((btn) => {
    btn.addEventListener('click', () => f_generateItemReport(it));
  });
}

// 忙态进 reportGenBusy 模块状态：生成期间主轮询（留痕提交 → 提交状态签名变化）会整体重建
// 抽屉，忙态只写在按钮节点上会被重建冲掉，用户误以为提前完成；重建后的按钮按 reportGenBusy
// 渲染恢复「检视中…」禁用态，收尾经实时查询更新活按钮（闭包内旧节点可能已脱离文档）。
async function f_generateItemReport(it) {
  if (reportGenBusy.has(it.id)) return; // 生成中防重复点击（忙态随抽屉重建保留）
  reportGenBusy.add(it.id);
  const f_setBusy = (on) => {
    if (state.drawer.id !== it.id) return;
    for (const live of f_$('#drawer')?.querySelectorAll('[data-report-gen]') ?? []) {
      live.disabled = on;
      live.textContent = on ? '检视中…' : '代码检视';
    }
  };
  f_setBusy(true);
  try {
    const result = await window.ATBActions.items.generateItemReport({ state }, it.id);
    // REQ-20261218-006：栈不支持覆盖率时报告区域明确提示（不写报告文件、不显示覆盖率数字），
    // 原因随接口回包带出；生成成功或失败时清除该提示态
    if (result?.coverage?.unsupported) {
      globalThis.ATBCaseRef?.setCoverageUnsupported?.(it.id, result.coverage.error || '');
      f_toast(result.coverage.error || '本栈不支持覆盖率', true);
    } else {
      globalThis.ATBCaseRef?.setCoverageUnsupported?.(it.id, null);
    }
    if (result?.coverage?.status === 'failed') f_toast(`覆盖率生成失败：${result.coverage.error || '未知原因'}`, true);
    // 仅当仍停留本条目详情才更新（生成耗时长，中途可能已切换条目）。
    // BUG-20261202-005 EXPECT-12：「代码检视」页签已取消，无论从哪个按钮发起都留在基本
    // 信息，摘要区就地重读最新报告
    if (state.drawer.id === it.id) f_renderReportSummary(it);
  } catch (e) {
    f_toast(`生成失败：${e.message}`, true);
  } finally {
    reportGenBusy.delete(it.id);
    f_setBusy(false);
  }
}

/* ---------- 事件绑定与启动 ---------- */

f_$('#cxPendingBadge').addEventListener('click', () => f_applicationActions().app.setView('settings'));
f_$('#btnNew').addEventListener('click', () => f_openModal());
f_$('#modalClose').addEventListener('click', f_closeModal);
// REQ-20261126-002 反馈渠道：入口 / 关闭 / 取消 / 提交 / 类型联动（面板与「＋ 新建」同形态交互）
f_$('#btnFeedback').addEventListener('click', f_openFeedbackPanel);
f_$('#fbClose').addEventListener('click', () => f_closeFeedbackPanel());
f_$('#fbCancel').addEventListener('click', () => f_closeFeedbackPanel());
f_$('#fbForm').addEventListener('submit', f_submitFeedback);
// 「复制反馈信息」按钮为动态节点（仅目标未识别态存在），点击绑定在创建处（f_syncFeedbackCopyButton）
f_$('#fbType').addEventListener('change', f_syncFeedbackFields);
f_$('#modalCancel').addEventListener('click', f_closeModal);
f_$('#newForm').addEventListener('submit', f_submitNew);
f_$('#fSubmitAccept').addEventListener('click', () => f_submitNew({ preventDefault() {} }, { accept: true }));
f_$('#fType').addEventListener('change', () => f_syncNewFormFields());
f_$('#fShotPick').addEventListener('click', () => {
  if (!f_applicationActions().app.shotControls().busy) f_$('#fShotFile').click();
});
f_$('#fShotFile').addEventListener('change', async () => {
  const input = f_$('#fShotFile');
  const files = [...(input.files || [])];
  input.value = ''; // 复位以允许再次选择同一文件
  for (const f of files) await f_addShotFile(f);
});
// REQ-20261210-008 反馈截图区：上传入口 / 文件多选 / 粘贴与新建表单同规则（同校验同上限，
// 粘贴自动命名 paste-<时间戳>.<后缀>）；草稿独立（fbShot* 元素 + 反馈截图 actions）
f_$('#fbShotPick').addEventListener('click', () => {
  if (!f_applicationActions().app.feedbackShotControls().busy) f_$('#fbShotFile').click();
});
f_$('#fbShotFile').addEventListener('change', async () => {
  const input = f_$('#fbShotFile');
  const files = [...(input.files || [])];
  input.value = ''; // 复位以允许再次选择同一文件
  for (const f of files) await f_fbAddShotFile(f);
});
document.addEventListener('paste', (e) => {
  // 反馈面板打开时粘贴图片入反馈截图草稿（同新建面板规则；纯文本粘贴不受影响）
  if (!f_$('#feedbackPanelWrap').classList.contains('hidden')) {
    const fbImages = f_applicationActions().app.clipboardImages(e.clipboardData?.items);
    if (!fbImages.length) return;
    e.preventDefault();
    for (const it of fbImages) {
      const file = it.getAsFile ? it.getAsFile() : null;
      if (file) void f_fbAddShotFile(file, window.ATBActions.items.shotPasteName(file));
    }
    return;
  }
  if (f_$('#modalWrap').classList.contains('hidden') || !f_applicationActions().app.shotControls(f_$('#fType').value).pasteAllowed) return;
  const items = f_applicationActions().app.clipboardImages(e.clipboardData?.items);
  if (!items.length) return; // 纯文本粘贴走默认行为（标题 / 描述输入不受影响）
  e.preventDefault();
  for (const it of items) {
    const file = it.getAsFile ? it.getAsFile() : null;
    if (file) void f_addShotFile(file, window.ATBActions.items.shotPasteName(file)); // 自动命名 paste-<时间戳>.<后缀>
  }
});
// REQ-20260910-017：截图预览关闭——顶部关闭按钮；遮罩空白处点击关闭（点击图片本身 /
// 按钮不关闭，背景新建表单被遮罩覆盖不可操作）；双击 / 键盘入口的绑定在 renderShots 内随
// 缩略图列表重建，Esc / Tab 走 onShotPreviewKey 窗口捕获（打开时注册、关闭时移除）
f_$('#shotPreviewClose')?.addEventListener('click', () => f_shotPreviewClose());
f_$('#shotPreview')?.addEventListener('click', (e) => {
  if (e.target && e.target.closest && e.target.closest('button, img')) return; // 图片与按钮本身不关闭
  f_shotPreviewClose(); // 点在遮罩空白处：仅关闭预览
});
// BUG-20261206-001：批量动作入口收进 #batchMenu 二级菜单后，菜单项点击的收起节奏——
// 流转项（接受所选 / 移入计划 / 驳回待接受 / 移出计划）执行期间菜单保持展开（忙碌禁用可见），
// 全部条目处理完（pending 清零）再收起；选择类（全选 / 全不选）点选即收起（对齐排序菜单：
// 收起后焦点交还触发按钮）。动作链路本身不变。
async function f_runBatchFlowFromMenu(run) {
  try {
    await run();
  } finally {
    f_closeBatchMenu(false);
  }
}
f_$('#acceptSelected').addEventListener('click', () => f_runBatchFlowFromMenu(() => f_applicationActions().acceptItems([...state.acceptance.selected])));
f_$('#planAdd').addEventListener('click', () => f_runBatchFlowFromMenu(() => f_applicationActions().moveToPlan([...state.plan.selected]))); // REQ-20260908-018：批量移入计划
f_$('#planReject').addEventListener('click', () => f_runBatchFlowFromMenu(() => f_applicationActions().rejectToSubmitted([...state.plan.selected]))); // REQ-20260908-027：批量驳回待接受
f_$('#planRemove').addEventListener('click', () => f_runBatchFlowFromMenu(() => f_applicationActions().removeFromPlan([...state.impl.selected]))); // REQ-20260908-010：批量移出计划
f_$('#selectOperable').addEventListener('click', () => {
  f_applicationActions().app.selectOperable();
  f_closeBatchMenu(true); // 选择类点完即收，焦点回触发按钮
});
f_$('#selectNone').addEventListener('click', () => {
  f_applicationActions().app.deselectOperable(); // REQ-20260908-027：全不选（仅当前档）
  f_closeBatchMenu(true);
});
f_$('#laneQuickEntry')?.addEventListener('click', f_laneQuickCreate);
f_$('#mask').addEventListener('click', (...args) => f_applicationActions().app.closeDrawer(...args));
f_$('#confirmPanelClose')?.addEventListener('click', () => f_applicationActions().app.closeConfirmPanel());
f_$('#confirmPanelErrorClose')?.addEventListener('click', () => f_applicationActions().app.closeConfirmPanel());
f_$('#confirmPanelErrorRetry')?.addEventListener('click', () => f_applicationActions().app.loadConfirmDetail());
f_bindConfirmMsgClearOnInput(); // BUG-20261031-002：面板内输入即清空上次动作反馈（静态壳容器一次性绑定）
document.addEventListener('contextmenu', f_onDocCtxMenu); // BUG-20261204-009 恢复：文档右键讨论引用菜单唯一注册点
document.addEventListener('keydown', f_onGlobalKeydown); // REQ-20260910-007：全局单键快捷键唯一注册点（具名处理器定义于绑定区之前）
// 帮助面板入口接线（顶栏按钮 / 关闭按钮 / 遮罩点击，均走 open/closeShortcutHelp 同一守卫）
f_$('#btnShortcuts')?.addEventListener('click', f_openShortcutHelp);
f_$('#shortcutHelpClose')?.addEventListener('click', f_closeShortcutHelp);
f_$('#shortcutHelpWrap')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) f_closeShortcutHelp(); });
f_$('#btnInit').addEventListener('click', () => f_applicationActions().app.initializeBoard());
f_$('#projectSel').addEventListener('change', (...args) => f_applicationActions().app.changeProject(args[0].target.value));
f_$('#btnProjManage').addEventListener('click', f_openProjPanel);
f_$('#btnGlobal')?.addEventListener('click', f_openGlobalPanel);
f_bindGlobalPanelOnce();
f_$('#btnOpenProjManage')?.addEventListener('click', f_openProjPanel);
// BUG-20261211-003：提示卡按钮接线随卡片动态挂载（f_bindProjectRemovedCard，见 syncEmptyCards）
f_$('#projClose').addEventListener('click', (...args) => f_applicationActions().app.closeProjectPanel(...args));
f_$('#projCancel').addEventListener('click', (...args) => f_applicationActions().app.closeProjectPanel(...args));
f_$('#projForm').addEventListener('submit', f_submitProjForm);
f_$('#projRemoveOk').addEventListener('click', (...args) => f_applicationActions().app.confirmRemoveProject(...args));
f_$('#projRemoveCancel').addEventListener('click', (...args) => f_applicationActions().app.hideRemoveConfirm(...args)); // 取消不改变列表
f_$('#projScanBtn').addEventListener('click', () => f_applicationActions().app.scanProjPanel());
f_$('#projRemoveMissingBtn').addEventListener('click', (...args) => f_applicationActions().app.showBatchRemoveConfirm(...args));
f_$('#projBatchOk').addEventListener('click', (...args) => f_applicationActions().app.confirmBatchRemove(...args));
f_$('#projBatchCancel').addEventListener('click', () => { // 取消不产生任何变更
  f_applicationActions().app.hideBatchRemoveConfirm();
  f_projNotice('已取消，项目列表未变更。');
});
f_$('#projList').addEventListener('click', f_projListClick);
f_$('#editClose')?.addEventListener('click', () => { f_applicationActions().app.requestClosePanel('edit'); }); // 保存中禁止关闭
f_$('#editCancel')?.addEventListener('click', () => { f_applicationActions().app.requestClosePanel('edit'); }); // 取消不保存、不发写请求
f_$('#editForm')?.addEventListener('submit', (e) => { e.preventDefault(); f_applicationActions().items.submitEditPanel(); });
f_$('#eTitle')?.addEventListener('keydown', (e) => { // 标题 Enter 发起保存（preventDefault 防与表单 submit 双触发）
  if (e.key === 'Enter') { e.preventDefault(); f_applicationActions().items.submitEditPanel(); }
});
// 描述文本域不接管 Enter（保持换行）；点击面板外不关闭（无遮罩，仅 ✕ / 取消 / Esc 关闭）
f_$('#editRetry')?.addEventListener('click', () => f_applicationActions().items.loadEditContent()); // 读取失败重试：重新拉当前已保存内容
f_$('#editErrorClose')?.addEventListener('click', () => f_applicationActions().app.closeEditPanel());
f_$('#holdPanelClose')?.addEventListener('click', () => { f_applicationActions().app.requestClosePanel('hold'); });
f_$('#holdPanelCancel')?.addEventListener('click', () => { f_applicationActions().app.requestClosePanel('hold'); });
f_$('#holdPanelErrorClose')?.addEventListener('click', () => f_applicationActions().app.closeHoldPanel());
f_$('#holdPanelRetry')?.addEventListener('click', () => f_applicationActions().holds.loadHoldQuestions());
f_$('#holdForm')?.addEventListener('submit', (e) => { e.preventDefault(); return f_applicationActions().holds.saveHoldAnswers(); });
// 操作切换 / 路径修改重置初始化确认步（目标位置可能已变，须重新解析确认）
f_$('#projMode').addEventListener('change', () => {
  f_applicationActions().app.projectPreviewInput(f_$('#projMode').value);
});
f_$('#projPath').addEventListener('input', () => {
  f_applicationActions().app.projectPreviewInput(undefined, true);
});
for (const b of document.querySelectorAll('.view-tab')) {
  b.addEventListener('click', () => f_applicationActions().app.setView(b.dataset.view));
}
f_$('#filterBar')?.addEventListener('click', (e) => {
  const chip = e.target.closest?.('.filter-chip');
  if (!chip) return;
  f_applicationActions().app.changeRequirementFilter(chip.dataset.filter);
});
/* ---------- REQ-20261124-001：筛选栏底部的排序入口（图标按钮 + 浮层菜单，取代原 #reqSort 下拉）。
   排序键与记忆存储键不变：选择仍经 changeRequirementSort → setReqSort → poll 走原服务端排序链路。
   菜单为 body 层 fixed 浮层（展开时贴图标上方），不受筛选栏 overflow 裁切，也不随看板刷新重建 ---------- */
f_$('#reqSortToggle')?.addEventListener('click', () => {
  const menu = f_$('#reqSortMenu');
  if (!menu) return;
  if (menu.hidden) f_openReqSortMenu();
  else f_closeReqSortMenu(true);
});

const reqSortMenuEl = f_$('#reqSortMenu');
if (reqSortMenuEl) {
  // 点选（或键盘上下键换选）即应用排序：收起菜单并把焦点交还图标
  reqSortMenuEl.addEventListener('change', () => {
    const checked = reqSortMenuEl.querySelector('input[data-sort]:checked');
    if (!checked) return;
    f_closeReqSortMenu(true);
    f_applicationActions().app.changeRequirementSort(checked.dataset.sort);
    // 排序键已同步写入 state：图标的读屏名称与悬浮提示立即跟上，不等看板重新拉取
    f_syncReqSortEntry();
  });
  // 菜单内按 Esc：只收起菜单（拦截冒泡，不进全局 Esc 链，不关抽屉 / 面板）
  reqSortMenuEl.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      f_closeReqSortMenu(true);
    }
  });
  // 键盘把焦点移出菜单时收起。鼠标按在文字标签上时浏览器先把焦点移到页面空白处
  //（relatedTarget 为空）——这种情况不能当成「点了菜单外面」提前收起，否则点击尚未生效菜单先关；
  // 点击菜单外面由下方 pointerdown 判定，这里只管焦点确实移到了另一控件
  reqSortMenuEl.addEventListener('focusout', (e) => {
    if (e.relatedTarget && !reqSortMenuEl.contains(e.relatedTarget)
      && e.relatedTarget !== f_$('#reqSortToggle')) f_closeReqSortMenu(false);
  });
}

// 点击菜单与排序图标以外的位置：只收起菜单，不改变排序、不重新拉取看板
document.addEventListener('pointerdown', (e) => {
  const menu = f_$('#reqSortMenu');
  if (!menu || menu.hidden) return;
  if (menu.contains(e.target) || e.target?.closest?.('#reqSortToggle')) return;
  f_closeReqSortMenu(false);
});
// 窗口尺寸变化时菜单重贴图标上方（fixed 浮层坐标按视口计算，须随视口刷新）
window.addEventListener('resize', () => {
  const menu = f_$('#reqSortMenu');
  if (menu && !menu.hidden) f_positionReqSortMenu();
});

// 展开排序菜单：贴图标上方、标记展开态，焦点进入当前选中项（键盘上下键可直接换排序）
function f_openReqSortMenu() {
  const toggle = f_$('#reqSortToggle'), menu = f_$('#reqSortMenu');
  if (!toggle || !menu || !menu.hidden) return;
  menu.hidden = false;
  toggle.setAttribute('aria-expanded', 'true');
  f_positionReqSortMenu();
  menu.querySelector('input[data-sort]:checked')?.focus({ preventScroll: true });
}

// 收起排序菜单；refocus 为 true 时焦点回到排序图标（Esc / 点选后），点击外面不抢焦点
function f_closeReqSortMenu(refocus) {
  const toggle = f_$('#reqSortToggle'), menu = f_$('#reqSortMenu');
  if (!menu || menu.hidden) return;
  menu.hidden = true;
  toggle?.setAttribute('aria-expanded', 'false');
  if (refocus) toggle?.focus();
}

function f_reqSortMenuOpen() {
  const menu = f_$('#reqSortMenu');
  return !!menu && !menu.hidden;
}

// 菜单定位：左缘对齐排序图标，底边贴图标上方 8px（向上展开，完整落在视口内）
function f_positionReqSortMenu() {
  const toggle = f_$('#reqSortToggle'), menu = f_$('#reqSortMenu');
  if (!toggle || !menu || menu.hidden) return;
  const rect = toggle.getBoundingClientRect();
  menu.style.left = `${Math.max(8, rect.left)}px`;
  menu.style.top = 'auto';
  menu.style.bottom = `${Math.max(8, window.innerHeight - rect.top + 8)}px`;
}

/* ---------- BUG-20261206-001：筛选栏「批量操作」二级菜单（#batchMenuToggle / #batchMenu）。
   交互口径与排序菜单（REQ-20261124-001）一致：点击触发开合、Esc 收起且焦点回触发按钮、
   焦点移出收起、点击外部收起、窗口尺寸变化重贴触发按钮上方。菜单项（全选 / 全不选 / 流转项）
   保留原按钮 id，动作绑定见上方批量动作段；展开时焦点进第一个可用菜单项 ---------- */
f_$('#batchMenuToggle')?.addEventListener('click', () => {
  const menu = f_$('#batchMenu');
  if (!menu) return;
  if (menu.hidden) f_openBatchMenu();
  else f_closeBatchMenu(true);
});

const batchMenuEl = f_$('#batchMenu');
if (batchMenuEl) {
  // 菜单内按 Esc：只收起菜单（拦截冒泡，不进全局 Esc 链，不关抽屉 / 面板）
  batchMenuEl.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      f_closeBatchMenu(true);
      return;
    }
    // Tab / Shift+Tab 从菜单首 / 末个可用项再往外走即离开菜单：先收起再让浏览器照常移焦点
    //（菜单是页面靠后的浮层，往外 Tab 焦点可能离开文档、relatedTarget 为空，focusout 兜不住）
    if (e.key === 'Tab') {
      const items = [...batchMenuEl.querySelectorAll('.batch-item:not(.hidden):not(:disabled)')];
      const atEdge = e.shiftKey ? document.activeElement === items[0] : document.activeElement === items[items.length - 1];
      if (atEdge) f_closeBatchMenu(false);
    }
  });
  // 键盘把焦点移出菜单时收起（与排序菜单同口径：relatedTarget 为空的鼠标按下不算「点外面」，
  // 点击菜单外面由下方 pointerdown 判定）
  batchMenuEl.addEventListener('focusout', (e) => {
    if (e.relatedTarget && !batchMenuEl.contains(e.relatedTarget)
      && e.relatedTarget !== f_$('#batchMenuToggle')) f_closeBatchMenu(false);
  });
}

// 点击菜单与触发按钮以外的位置：只收起菜单，不触发其他动作
document.addEventListener('pointerdown', (e) => {
  const menu = f_$('#batchMenu');
  if (!menu || menu.hidden) return;
  if (menu.contains(e.target) || e.target?.closest?.('#batchMenuToggle')) return;
  f_closeBatchMenu(false);
});
// 窗口尺寸变化时菜单重贴触发按钮上方（fixed 浮层坐标按视口计算，须随视口刷新）
window.addEventListener('resize', () => {
  const menu = f_$('#batchMenu');
  if (menu && !menu.hidden) f_positionBatchMenu();
});

// 展开批量菜单：贴触发按钮上方、标记展开态，焦点进第一个可用菜单项
function f_openBatchMenu() {
  const toggle = f_$('#batchMenuToggle'), menu = f_$('#batchMenu');
  if (!toggle || !menu || !menu.hidden || toggle.classList.contains('hidden')) return;
  menu.hidden = false;
  toggle.setAttribute('aria-expanded', 'true');
  f_positionBatchMenu();
  menu.querySelector('.batch-item:not(.hidden):not(:disabled)')?.focus({ preventScroll: true });
}

// 收起批量菜单；refocus 为 true 时焦点回触发按钮（Esc / 选择类点选后），点击外面与流转完成不抢焦点
function f_closeBatchMenu(refocus) {
  const toggle = f_$('#batchMenuToggle'), menu = f_$('#batchMenu');
  if (!menu || menu.hidden) return;
  menu.hidden = true;
  toggle?.setAttribute('aria-expanded', 'false');
  if (refocus) toggle?.focus();
}

function f_batchMenuOpen() {
  const menu = f_$('#batchMenu');
  return !!menu && !menu.hidden;
}

// 菜单定位：左缘对齐触发按钮，底边贴按钮上方 8px（与排序菜单同口径，向上展开落在视口内）
function f_positionBatchMenu() {
  const toggle = f_$('#batchMenuToggle'), menu = f_$('#batchMenu');
  if (!toggle || !menu || menu.hidden) return;
  const rect = toggle.getBoundingClientRect();
  menu.style.left = `${Math.max(8, rect.left)}px`;
  menu.style.top = 'auto';
  menu.style.bottom = `${Math.max(8, window.innerHeight - rect.top + 8)}px`;
}

/* ---------- 左下角搜索工具条事件（REQ-20261124-001） ---------- */
f_$('#searchToggle')?.addEventListener('click', () => {
  // 点击图标开合：展开时焦点进输入框，收起时焦点留在图标上
  f_setSearchDockExpanded(!searchDockExpanded);
  if (searchDockExpanded) f_$('#searchInput')?.focus();
  else f_$('#searchToggle')?.focus();
});
// 输入框为空时点击工具条以外收起；有内容时不收起，让当前关键词始终可见
document.addEventListener('pointerdown', (e) => {
  if (!searchDockExpanded) return;
  const dock = f_$('#searchDock');
  if (!dock || dock.contains(e.target)) return;
  if (f_readSearchQuery()) return;
  f_setSearchDockExpanded(false);
});

/* ---------- 设置模块（REQ-20260907-004；BUG-20260909-002 精简：模型/强度配置与运行环境检查移除） ---------- */

function f_taskSettingsHtml(ts) {
  const { autoPlan } = f_applicationActions().app.taskSettingsModel(ts);
  // REQ-20261216-003：并发度配置块——两路 1～10 数字输入，读取取任务设置 concurrency 分区
  //（服务端恒回归一形态；旧缓存无该分区时回退默认 3）。
  const conc = (ts && ts.concurrency) || {};
  const refineLimit = Number.isInteger(conc.refine) ? conc.refine : 3;
  const developLimit = Number.isInteger(conc.develop) ? conc.develop : 3;
  return `
    <section class="cx-config task-settings">
      <div class="ts-block">
        <label class="field-inline">
          <input type="checkbox" id="tsAutoPlan" aria-label="完善完成后自动转入计划"${autoPlan ? ' checked' : ''}> 完善完成后自动转入计划
        </label>
        <p class="muted small" style="margin:2px 0 0">开启后完善完成即自动移入计划；默认关闭＝人工移入计划。</p>
      </div>
      <div class="ts-block" aria-label="并发度">
        <h3 style="margin:0 0 4px">并发度</h3>
        <label class="field-inline">AI 分析并发度 <input type="number" id="tsRefineConcurrency" aria-label="AI 分析并发度" min="1" max="10" step="1" value="${refineLimit}"></label>
        <p class="muted small" style="margin:2px 0 0">同时在途的分析子代理上限（1～10，默认 3）。</p>
        <label class="field-inline">AI 开发并发度 <input type="number" id="tsDevelopConcurrency" aria-label="AI 开发并发度" min="1" max="10" step="1" value="${developLimit}"></label>
        <p class="muted small" style="margin:2px 0 0">同时在途的开发子代理上限（1～10，默认 3）。</p>
      </div>
      <div class="dep-toolbar">
        <button type="button" class="btn primary" id="tsSave">保存</button>
        <span class="muted small" id="tsStatus" role="status">已加载设置</span>
      </div>
    </section>`;
}

function f_taskSettingsAreaHtml() {
  const model = f_applicationActions().app.taskSettingsModel();
  if (model.loading) {
    return `
    <section class="cx-config task-settings" aria-busy="true">
      <p class="muted small">正在加载任务设置…</p>
    </section>`;
  }
  if (model.error) {
    return `
    <section class="cx-config task-settings">
      <div class="notice err">任务设置加载失败：${f_esc(model.error)} <button type="button" class="btn small" id="tsRetry">重试</button></div>
    </section>`;
  }
  const ts = state.tasks.settings;
  // REQ-20261221-004 SPEC-05：「清单对比补充文件」分区随本单移出任务流程（手动条目改在
  // 独立的「项目目录」面板维护）。
  // REQ-20261224-003 SPEC-03：「受保护路径」分区在「项目目录」面板（f_projectDirsPanelHtml），
  // 任务流程面板其余分区（任务设置、测试运行器、V1 / V2 模式）不动。
  return f_taskSettingsHtml(ts) + f_testRunnerSettingsHtml() + f_litenviModeSettingsHtml();
}

// 「项目目录」面板：面板级标题区（REQ-20261224-003 引入）+ 分类目录七行表（REQ-20261221-004
// SPEC-01～04、09，f_pdSectionHtml）+「受保护路径」只读分区迁入（REQ-20261220-004 引入、
// REQ-20261224-003 SPEC-03 迁入，展示与数据面不变；调整保护范围仍走仓库内编辑清单文件 +
// git 流程）。打开设置页恰读取一次（003 SPEC-02）：任务设置仍在加载的阶段一只渲染分区壳
//（占位语、不发起读取），阶段二就绪渲染才随分区装配发起读取。
function f_projectDirsPanelHtml() {
  const tasksLoading = !!state.tasks.loading;
  return `
    <h2 style="margin:0;font-size:15px">项目目录</h2>
    <p class="muted small" style="margin:0">项目目录与路径类配置统一在此管理：看板靠这张表决定去哪里找源码、测试、界面和文档，以及哪些文件归哪一类；清单对比与代码检视也按它归类。</p>
    ${f_pdSectionHtml()}
    ${f_protectedPathsSettingsHtml({ deferFetch: tasksLoading })}`;
}

// REQ-20261220-004 项目设置「受保护路径」只读展示（SPEC 界面设计第 3 项）：清单文件位置
// （arch/protected-paths.json）与当前生效的路径模式；清单缺失时提示未配置（所有上报照常
// 自动合回）。清单是仓库内随 git 管理的纯数据文件，页面只读展示、不做增删——可编辑形态
// 由 REQ-20261221-011 分析确定。数据经 /api/protected-paths 现读（渲染后异步回填区块）。
// REQ-20261224-003 SPEC-02：分区整体迁入「项目目录」面板（f_projectDirsPanelHtml）——
// 分区结构、aria-label、回填块与文案均不变，只换所在面板；deferFetch 为真时只渲染分区壳
//（设置加载骨架阶段），不发起读取，保证打开设置页恰好读取一次。
function f_protectedPathsSettingsHtml({ deferFetch = false } = {}) {
  if (!deferFetch) void f_loadProtectedPathsView();
  return `
    <section class="cx-config protected-paths-settings" aria-label="受保护路径">
      <h3 style="margin:0 0 4px">受保护路径</h3>
      <p class="muted small" style="margin:2px 0 8px">清单里的文件被 AI 改动后不自动合回 dev，转人工确认差异；清单文件随仓库 git 管理。</p>
      <div class="ts-block" id="protectedPathsBlock"><p class="muted small">正在读取受保护路径清单…</p></div>
    </section>`;
}

async function f_loadProtectedPathsView() {
  const readBlock = () => document.getElementById('protectedPathsBlock');
  try {
    const r = await window.ATBActions.settings.fetchProtectedPaths({ state });
    const block = readBlock();
    if (!block) return; // 分区已随页面重绘移除：迟到回包丢弃
    if (!r.exists) {
      block.innerHTML = '<p class="muted small">未配置（仓库根没有 arch/protected-paths.json）：所有上报照常自动合回，不新增任何环节。</p>';
      return;
    }
    if (!r.ok) {
      block.innerHTML = `<p class="edit-error-text">清单无法解析：${f_esc(r.parseError || 'JSON 损坏')}——收口时按「宁可误拦、不可漏放」把改动整体转人工确认；请修复 ${f_esc(r.listPath)} 后再看板重试。</p>`;
      return;
    }
    const patterns = Array.isArray(r.patterns) ? r.patterns : [];
    block.innerHTML = patterns.length
      ? `<p class="muted small" style="margin:0 0 4px">清单文件：<code>${f_esc(r.listPath)}</code> · 当前生效 ${patterns.length} 条模式：</p><ul class="confirm-plain-list">${patterns.map((p) => `<li class="mono">${f_esc(p)}</li>`).join('')}</ul>`
      : `<p class="muted small">清单文件：<code>${f_esc(r.listPath)}</code> · paths 为空数组：当前不保护任何路径。</p>`;
  } catch (e) {
    const block = readBlock();
    if (block) block.innerHTML = `<p class="muted small">读取失败：${f_esc(e?.message || e)}</p>`;
  }
}

// REQ-20261214-004 「V1 / V2 模式」分区块（任务流程面板，「测试运行器」之后）：三个模式单选
// （跟随项目依赖 / V1 / V2）+「当前生效：」标注（模式与来源）+「V1 / V2 模式说明」折叠 +
// 保存按钮与状态文字。读取取任务设置 litenvi 分区（enabled=人工指定值；mode / source 由服务端
// 按清单推导现算）；单选选中态按人工指定值回显，从未人工指定（null）时选中「跟随项目依赖」。
function f_litenviModeSettingsHtml() {
  const lit = (state.tasks.settings && state.tasks.settings.litenvi) || {};
  const current = lit.enabled === true ? 'v2' : lit.enabled === false ? 'v1' : 'follow';
  const effectiveLabel = lit.mode
    ? `当前生效：${lit.mode === 'v2' ? 'V2' : 'V1'}（${lit.source === 'manual' ? '人工指定' : '按项目依赖推导'}）`
    : '当前生效：—';
  const opt = (value, label, desc) => `
      <label class="field-inline"><input type="radio" name="litenviMode" value="${value}"${current === value ? ' checked' : ''}> ${label}</label>
      <p class="muted small" style="margin:0 0 4px 24px">${desc}</p>`;
  return `
    <section class="cx-config litenvi-mode-settings" aria-label="V1/V2 模式">
      <h3 style="margin:0 0 4px">V1 / V2 模式</h3>
      <p class="muted small" style="margin:2px 0 8px">AI 分析与 AI 开发按所选模式工作。</p>
      <div class="ts-block">
        ${opt('follow', '跟随项目依赖（默认）', '项目清单声明 litenvi 依赖时自动用 V2，未声明时自动用 V1。')}
        ${opt('v1', 'V1（仅文档完善）', 'AI 分析只补条目文档；开发先补用例跑红再实现；不要求 litenvi 依赖。')}
        ${opt('v2', 'V2（litenvi 测试驱动）', 'AI 分析产出可执行红灯用例，开发按已确认用例实现；要求项目已引入 litenvi 家族依赖。')}
        <p class="muted small" id="lvEffective" style="margin:6px 0 0">${f_esc(effectiveLabel)}</p>
      </div>
      <details class="settings-fold"><summary>V1 / V2 模式说明</summary>
        <p class="muted small" style="margin:6px 0 0">V1（仅文档完善）的原理：AI 分析只补条目文档，不写可执行用例；AI 开发先补用例跑红再实现。不要求项目引入任何 litenvi 依赖。</p>
        <p class="muted small" style="margin:4px 0 0">V2（litenvi 测试驱动）的原理：AI 分析直接产出可执行红灯用例，AI 开发按已确认用例实现，验证以 lint 静态扫描加本单关联用例为准；要求项目已引入对应技术栈的 litenvi 家族依赖与 lint 规则库（Node 为 litenvi-node 与 atb-eslint-plugin，经 npm 安装；Swift 为 litenvi-swift 与 atb-swift-lint，经 SwiftPM 引入）。未识别到 Node / Swift 技术栈的项目不在看板内自行安装依赖，按技能文件指引处理并明确报告。</p>
        <p class="muted small" style="margin:4px 0 0">切换影响：保存所选模式后，若生效模式与项目清单不一致，ATB 会自动创建一条需求条目，跟进补齐或移除对应的依赖；一致时不创建。代办的自动创建若没有成功，不影响已保存的模式，可在分区内重试。</p>
      </details>
      <div class="dep-toolbar">
        <button type="button" class="btn primary" id="lvSave">保存</button>
        <span class="muted small" id="lvStatus" role="status">已加载设置</span>
      </div>
      <div id="lvCreate" class="muted small" style="margin:4px 0 0" role="status" hidden></div>
    </section>`;
}

// REQ-20261203-001 「测试运行器」分区块（与批量任务分区并列）：项目声明的测试运行配置；
// REQ-20261216-009 起另有可选的 TypeScript 测试命令（留空跟随项目清单 tsx 推断）。
// REQ-20261218-001：分区按识别到的技术栈显示配置项——识别到 Swift 显示 Swift target；识别到
// TypeScript 显示 TypeScript 测试命令；scheme / destination（无读取方）与 Python 命令（已下线）
// 在任何项目下都不渲染。识别结果取设置读取接口返回的 stacks（现算不落盘）；一个栈都没有时
// 提示「未识别到技术栈，其他配置项不适用」。REQ-20261221-004 SPEC-05：「测试目录」输入框
// 移除（找测试改读「项目目录」的测试代码条目），原位置留一行迁移指引。
function f_testRunnerSettingsHtml() {
  const t = (state.tasks.settings && state.tasks.settings.testing) || {};
  const stacks = Array.isArray(state.tasks.stacks) ? state.tasks.stacks : [];
  const targets = Array.isArray(t.swiftTargets) ? t.swiftTargets.join(', ') : '';
  const val = (key, fallback = '') => (typeof t[key] === 'string' && t[key] ? f_esc(t[key]) : fallback);
  const showSwift = stacks.includes('swift');
  const showTs = stacks.includes('typescript');
  const stackLabelOf = { node: 'Node', typescript: 'TypeScript', swift: 'Swift' };
  const declaredSuffix = state.tasks.languageDeclared ? '（来自 package.json 显式声明）' : '';
  const stackHint = stacks.length
    ? `已识别技术栈：${stacks.map((s) => stackLabelOf[s] || s).join('、')}${declaredSuffix}`
    : '未识别到技术栈，其他配置项不适用';
  return `
    <section class="cx-config task-settings test-runner-settings" aria-label="测试运行器">
      <h3 style="margin:0 0 4px">测试运行器</h3>
      <p class="muted small" style="margin:2px 0 8px">自动推断不出测试位置时，按此处声明执行。</p>
      <p class="muted small" id="trtStackHint" style="margin:2px 0 8px">${f_esc(stackHint)}</p>
      <p class="muted small" style="margin:2px 0 8px">测试目录已移到项目目录的测试代码。</p>
      ${showSwift ? `
      <label class="field">Swift target（可选，逗号分隔）
        <input id="trtSwiftTargets" value="${f_esc(targets)}" placeholder="AppTests" autocomplete="off" spellcheck="false">
      </label>` : ''}
      ${showTs ? `
      <label class="field">TypeScript 测试命令（可选）
        <input id="trtTsTestCommand" value="${val('tsTestCommand')}" placeholder="node --import tsx --test" autocomplete="off" spellcheck="false">
        <span class="muted small">留空按项目清单推断（声明 tsx 时为 node --import tsx --test）；缺 tsx 时用例按无法运行处理并提示排查</span>
      </label>` : ''}
      <div class="dep-toolbar">
        <button type="button" class="btn primary" id="trtSave">保存</button>
        <span class="muted small" id="trtStatus" role="status">已加载设置</span>
      </div>
    </section>`;
}

/* ---------- 设置「项目目录」分区（REQ-20261221-004 SPEC-01 ～ SPEC-05 / SPEC-09） ----------
   分类目录的唯一维护入口：面板按七行固定顺序展示分类表（目录条目显示「目录/*」、文件条目
   显示具体路径），文件类三行分默认行（服务端现算、不可改）与手动行（可增删）两行。添加、
   删除都只是未保存的更改，点「保存」才落盘（POST /api/project-dirs/save 整份草稿提交，服务
   端校验跨分类重复与路径），点「取消」回到上次保存的样子；页签「移出」与面板 × 走同一
   remove 接口，变更经 atb:project-dirs-changed 事件通知本分区重读（SPEC-08 三处读取一致）。
   有 eslint.config.mjs 时四项目录类只读且取值来自该文件（SPEC-04）。数据随面板加载异步取：
   加载中显示占位、失败显示原因与「重试」，不阻塞面板其他分区。 */

// 七个分类（与服务端七行固定顺序、project-dirs-store 分类表同源）。
const PD_CATEGORIES = [['tests', '测试代码'], ['build', '构建代码'], ['ui', '界面代码'], ['skills', 'SKILLS 文件'], ['config', '配置文件'], ['docs', '产品使用文档'], ['api', '对外接口文件']];
// 目录类四行：添加弹窗默认选中「按目录」，条目渲染为「路径/*」形态。
const PD_DIR_CATEGORIES = new Set(['tests', 'build', 'ui', 'skills']);
// 有 eslint.config.mjs 时只读的四项目录类（取值来自该文件）。
const PD_ESLINT_READONLY = new Set(['tests', 'build', 'ui', 'skills']);

// 分区状态（挂在全局 state 上，切项目随 project 标记重载；draft 为手动条目草稿，保存前不落盘）。
function f_pdState() {
  if (!state.pd) {
    state.pd = {
      project: null, seq: 0, loadPending: false, phase: 'loading', error: null,
      data: null,          // GET /api/project-dirs 响应（eslint 识别 + 七分类行）
      draft: null,         // 手动条目草稿 { <分类键>: [{ path, type }] }
      dirty: false,        // 草稿是否有未保存的更改（保存 / 取消后复位）
      status: '已加载设置',
      feedback: '',        // 添加 / 删除后就近反馈（如「已添加 2 项」「已删除 docs/guide/*」）
      saveError: '',       // 保存被拒的服务端原因（跨分类重复等，就近显示在保存栏）
      dialog: null,        // 添加弹窗打开状态 { category, mode: 'dir'|'file' }
    };
  }
  return state.pd;
}

// 页签移出广播的 catalog 变更：置空项目标记，下次进入面板时强制重读（不再显示已移出条目）。
window.addEventListener?.('atb:project-dirs-changed', () => {
  const s = f_pdState();
  s.project = null;
  s.phase = 'loading';
});

// 从服务端响应取手动条目草稿（七键齐全的深拷贝，与展示数据解耦）。
function f_pdManualOf(data) {
  const manual = {};
  for (const [key] of PD_CATEGORIES) {
    manual[key] = JSON.parse(JSON.stringify((data && data.categories && data.categories[key] && data.categories[key].manual) || []));
  }
  return manual;
}

// 分类中文名。
function f_pdCategoryTitle(key) {
  return (PD_CATEGORIES.find(([v]) => v === key) || [])[1] || String(key || '');
}

// 手动条目渲染：目录条目显示「路径/*」，文件条目显示具体路径；手动条目带 ×。
function f_pdEntryHtml(entry) {
  const text = entry.type === 'dir' ? `${entry.path}/*` : entry.path;
  return `<span class="pd-entry" data-pd-entry="${f_esc(entry.path)}"><span class="pd-entry-path">${f_esc(text)}</span>`
    + `<button type="button" class="pd-remove" data-pd-remove="${f_esc(entry.path)}" data-pd-remove-type="${f_esc(entry.type || '')}" title="删除该条目（未保存的更改，点「保存」后生效）">×</button></span>`;
}

// 单个分类行渲染：只读行显示 eslint 值；可改目录行渲染手动条目 + 「+ 添加」；文件类三行
// 分默认行（默认规则条目，无 ×）与手动行两行显示；对外接口文件默认行按 package.json 显示
// 入口条目，未识别出入口时渲染服务端下发的说明句（REQ-20261225-005）；空行不显示「未配置」
// 占位。
function f_pdRowHtml(s, key, title) {
  const cat = (s.data && s.data.categories && s.data.categories[key]) || {};
  const readonly = cat.readonly === true;
  const addBtn = `<button type="button" class="btn small quiet pd-add" data-pd-add="${key}">+ 添加</button>`;
  if (readonly) {
    const dir = String((s.data.eslint && s.data.eslint.values && s.data.eslint.values[key]) || '');
    const shown = dir ? `${dir}/*` : '';
    return `<div class="pd-row" data-pd-row="${key}">
      <span class="pd-cat">${f_esc(title)}</span>
      <span class="pd-paths">${shown ? `<span class="pd-readonly" data-pd-readonly="${f_esc(dir)}">${f_esc(shown)}</span>` : ''}<span class="muted small pd-ro-note">（只读，取值来自 eslint.config.mjs）</span></span>
    </div>`;
  }
  const manual = (s.draft && s.draft[key]) || [];
  // REQ-20261225-005 SPEC-07（仅对外接口行）：与默认清单同路径的手动文件条目只在默认行显示
  // 一次——显示形态去重，草稿与 catalog 存储不动、保存仍提交完整草稿；这条隐藏的手动条目
  // 想移除走清单对比页签该文件行的「移出」（同一 remove 接口）。其余分类默认清单为空或非
  // 文件条目，过滤是空操作。
  const defaultPaths = new Set(cat.defaults || []);
  const manualShown = key === 'api'
    ? manual.filter((e) => !(e && e.type === 'file' && defaultPaths.has(e.path)))
    : manual;
  const manualHtml = manualShown.map((e) => f_pdEntryHtml(e)).join('');
  if (!PD_DIR_CATEGORIES.has(key)) {
    // 文件类三行：默认行（默认规则识别，不能在这里改）+ 手动行（带 × 与「+ 添加」）。
    const defaults = (cat.defaults || []).map((p) => `<span class="pd-default" data-pd-default="${f_esc(p)}">${f_esc(p)}</span>`).join('');
    // 说明句渲染服务端下发的 defaultsNote 文本（对外接口行未识别出入口时才有；f_esc 转义，
    // 英文界面由词典按原文词条翻译）。
    const note = cat.defaultsNote
      ? `<span class="muted small pd-default-note">${f_esc(cat.defaultsNote)}</span>`
      : '';
    return `<div class="pd-row pd-row-files" data-pd-row="${key}">
      <span class="pd-cat">${f_esc(title)}</span>
      <span class="pd-subrows">
        <span class="pd-sub">${defaults}${note}</span>
        <span class="pd-sub">${manualHtml}${addBtn}</span>
      </span>
    </div>`;
  }
  return `<div class="pd-row" data-pd-row="${key}">
    <span class="pd-cat">${f_esc(title)}</span>
    <span class="pd-paths">${manualHtml}${addBtn}</span>
  </div>`;
}

// 添加弹窗渲染（打开时随分区局部重绘）：标题点名目标分类；模式单选按分类默认选中
//（目录类按目录、文件类按文件）；目录输入回车等同点「添加」，Esc 关闭弹窗。
function f_pdDialogHtml(s) {
  const d = s.dialog;
  if (!d) return '';
  const title = f_pdCategoryTitle(d.category);
  const isDir = d.mode === 'dir';
  return `<div class="pd-dialog-wrap" data-pd-dialog>
    <div class="pd-dialog" role="dialog" aria-label="往「${f_esc(title)}」添加">
      <h4 style="margin:0 0 8px">往「${f_esc(title)}」添加</h4>
      <div class="rd-declare-cats" role="radiogroup" aria-label="添加方式">
        <label class="field-inline"><input type="radio" name="pdAddMode" value="dir"${isDir ? ' checked' : ''}> 按目录（加一条「目录/*」，整个目录连子目录都算）</label>
        <label class="field-inline"><input type="radio" name="pdAddMode" value="file"${isDir ? '' : ' checked'}> 按文件（填一个或多个具体文件，一行一个）</label>
      </div>
      <label class="field">${isDir ? '目录路径（仓库根相对目录）' : '文件路径（仓库根相对路径，一行一个）'}
        <textarea id="pdAddInput" rows="${isDir ? 1 : 3}" placeholder="${isDir ? '如 docs/guide' : '如 docs/guide/setup.md'}" autocomplete="off" spellcheck="false"></textarea>
      </label>
      <p class="rel-form-err" data-pd-add-error role="alert"${d.error ? '' : ' hidden'}>${f_esc(d.error || '')}</p>
      <div class="dep-toolbar">
        <button type="button" class="btn small" data-pd-add-cancel>取消</button>
        <button type="button" class="btn small primary" data-pd-add-confirm>添加</button>
      </div>
    </div>
  </div>`;
}

// 分类目录表分区 HTML（加载中占位 / 失败重试 / 就绪三分态；就绪态含 eslint 提示、七行表与
// 保存栏）。标题与说明由面板级 f_projectDirsPanelHtml 提供，分区不再重复。分区不用 cx-config：
// 「项目目录」面板内「受保护路径」分区（REQ-20261224-003 迁入）保留 cx-config 并被既有用例
// 锁定为面板内唯一配置卡，本分区用专有类 project-dirs-settings 承载同一卡片样式（style.css
// 与 .cx-config 同组规则）。也不用 task-settings：settings.test.mjs 以 .task-settings 全局
// 唯一定位任务流程分区（SC-SETTING-03 错误区断言），本分区同屏并存时会破坏其 strict mode
// 恰一语义；ts-block 间距样式经 style.css 的 .project-dirs-settings .ts-block 同组规则承载。
function f_pdSectionHtml() {
  const s = f_pdState();
  if (s.phase === 'loading') {
    return `<section class="project-dirs-settings" aria-label="项目目录"><p class="muted small" role="status">正在加载项目目录…</p></section>`;
  }
  if (s.phase === 'error') {
    return `<section class="project-dirs-settings" aria-label="项目目录"><div class="notice err">项目目录加载失败：${f_esc(s.error)} <button type="button" class="btn small" id="pdRetry">重试</button></div></section>`;
  }
  const eslintPresent = s.data.eslint.present === true;
  const hint = eslintPresent
    ? '已读取 eslint.config.mjs：其中已声明的目录项（测试代码、构建代码、界面代码、SKILLS 文件）以该文件为准，这里只读；要改这些项，请编辑该文件；其余各行可以在下面修改或补充。'
    : '未检测到 eslint.config.mjs：七行都可以在下面修改或补充。';
  const rows = PD_CATEGORIES.map(([key, title]) => f_pdRowHtml(s, key, title)).join('');
  return `<section class="project-dirs-settings" aria-label="项目目录">
      <p class="pd-eslint-hint muted small" data-pd-eslint-hint role="note">${f_esc(hint)}</p>
      <div class="ts-block pd-table">${rows}</div>
      <div class="dep-toolbar pd-savebar">
        <button type="button" class="btn primary" id="pdSave"${s.dirty ? '' : ' disabled'}>保存</button>
        <button type="button" class="btn" id="pdCancel"${s.dirty ? '' : ' disabled'}>取消</button>
        <span class="muted small" id="pdStatus" role="status">${f_esc(s.status)}</span>
        ${s.feedback ? `<span class="pd-feedback muted small" data-pd-feedback>${f_esc(s.feedback)}</span>` : ''}
        ${s.saveError ? `<p class="rel-form-err" data-pd-save-error role="alert">${f_esc(s.saveError)}</p>` : ''}
      </div>
      ${f_pdDialogHtml(s)}
    </section>`;
}

// 局部重绘分区（不整面板重绘，避免打断其他分区的输入焦点）；分区不在 DOM（切换到其他
// 设置面板）时跳过——数据仍在 state，切回面板随重建渲染。
function f_paintPdSection() {
  const section = document.querySelector('#settings-dirs section.project-dirs-settings');
  if (!section) return;
  section.outerHTML = f_pdSectionHtml();
  f_bindPdSection();
}

// 加载分类目录（seq 防并发；迟到响应丢弃）。project 标记变更（切项目 / 页签移出广播）即重载。
function f_pdLoad() {
  const s = f_pdState();
  if (s.loadPending) return;
  const project = state.project;
  const seq = ++s.seq;
  s.loadPending = true;
  s.phase = 'loading';
  s.error = null;
  f_paintPdSection();
  (async () => {
    try {
      const r = await window.ATBActions.settings.fetchProjectDirs({ state });
      if (seq !== s.seq) return;
      s.data = r;
      s.draft = f_pdManualOf(r);
      s.dirty = false;
      s.status = '已加载设置';
      s.feedback = '';
      s.saveError = '';
      s.dialog = null;
      s.project = project;
      s.phase = 'idle';
    } catch (e) {
      if (seq !== s.seq) return;
      s.phase = 'error';
      s.error = e.message;
    } finally {
      if (seq === s.seq) {
        s.loadPending = false;
        f_paintPdSection();
      }
    }
  })();
}

function f_pdEnsureLoaded() {
  const s = f_pdState();
  if (s.loadPending) return;
  if (s.project === state.project && s.phase === 'idle') return;
  f_pdLoad();
}

// 路径前端校验（与服务端存储模块同一口径与文案）：空值、绝对路径（/ 或盘符开头）与含 ..
// 段拒绝；文案点名具体路径与该改成什么样，被拒时弹窗已填内容保留。
function f_pdValidatePath(raw) {
  const s0 = String(raw ?? '').trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');
  if (!s0) throw new Error('路径不能为空：请填写仓库根相对路径');
  if (s0.startsWith('/') || /^[A-Za-z]:/.test(s0) || s0.split('/').includes('..')) {
    throw new Error(`只能填仓库根相对路径（不要用绝对路径或带 .. 的路径）：${s0}`);
  }
  return s0;
}

// 弹窗「添加」：按当前模式解析输入（按目录一条、按文件一行一个），逐条校验后进草稿
//（去重；未保存不落盘）；被拒时错误就近显示、已填内容保留。成功关闭弹窗并重绘分区。
function f_pdDialogConfirm() {
  const s = f_pdState();
  const section = document.querySelector('#settings-dirs section.project-dirs-settings');
  if (!s.dialog || !section) return;
  const modeInput = section.querySelector('[name="pdAddMode"]:checked');
  const mode = modeInput ? modeInput.value : s.dialog.mode;
  const raw = section.querySelector('#pdAddInput')?.value || '';
  const lines = String(raw).split('\n').map((x) => x.trim()).filter(Boolean);
  const added = [];
  try {
    if (!lines.length) throw new Error('请先填写至少一个路径（仓库根相对路径）');
    for (const line of lines) {
      const p = f_pdValidatePath(line);
      const entry = { path: p, type: mode === 'dir' ? 'dir' : 'file' };
      const list = s.draft[s.dialog.category] || (s.draft[s.dialog.category] = []);
      if (list.some((e) => e.path === entry.path && e.type === entry.type)) continue;
      list.push(entry);
      added.push(entry);
    }
  } catch (e) {
    // 被拒：只更新错误与模式（不重绘弹窗），已填内容保留，改完再点即重试。
    s.dialog.mode = mode;
    s.dialog.error = e.message;
    const errEl = section.querySelector('[data-pd-add-error]');
    if (errEl) { errEl.textContent = e.message; errEl.hidden = false; }
    return;
  }
  s.dialog = null;
  if (added.length) {
    s.dirty = true;
    s.status = '有未保存的更改';
    s.saveError = '';
    s.feedback = `已添加 ${added.length} 项`;
  }
  f_paintPdSection();
}

// 弹窗关闭（取消按钮 / Esc）。
function f_pdDialogClose() {
  const s = f_pdState();
  s.dialog = null;
  f_paintPdSection();
}

// 草稿删除单条手动条目（未保存的更改；点「保存」后才真实删除）。
function f_pdRemoveEntry(key, path) {
  const s = f_pdState();
  const list = s.draft[key] || (s.draft[key] = []);
  s.draft[key] = list.filter((e) => e.path !== path);
  s.dirty = true;
  s.status = '有未保存的更改';
  s.saveError = '';
  s.feedback = `已删除 ${path}`;
  f_paintPdSection();
}

// 保存整份草稿（服务端校验跨分类重复与路径后原子写并回读）；成功状态「已保存」、按钮回到
// 不可点；失败就近展示服务端原因（错误点名所在分类），草稿保留可改后重试。
async function f_pdSave() {
  const s = f_pdState();
  if (!s.dirty || !s.draft) return;
  const section = document.querySelector('#settings-dirs section.project-dirs-settings');
  const saveBtn = section?.querySelector('#pdSave');
  if (saveBtn) saveBtn.disabled = true;
  try {
    const r = await window.ATBActions.settings.saveProjectDirs({ state }, { manual: s.draft });
    s.data = r;
    s.draft = f_pdManualOf(r);
    s.dirty = false;
    s.status = '已保存';
    s.feedback = '';
    s.saveError = '';
  } catch (e) {
    s.saveError = e.message;
  }
  f_paintPdSection();
}

// 取消：放弃全部未保存的更改，回到上次保存的样子。
function f_pdCancel() {
  const s = f_pdState();
  if (!s.dirty) return;
  s.draft = f_pdManualOf(s.data);
  s.dirty = false;
  s.status = '已加载设置';
  s.feedback = '';
  s.saveError = '';
  f_paintPdSection();
}

// 弹窗内切模式：只切默认形态描述（重绘弹窗会清输入，故只记模式不重绘；确认时按当前选中
// 模式解析）。这里仅同步状态供确认读取，DOM 单选本身已承载选择。
function f_bindPdSection() {
  const section = document.querySelector('#settings-dirs section.project-dirs-settings');
  if (!section) return;
  const s = f_pdState();
  section.querySelector('#pdRetry')?.addEventListener('click', () => f_pdLoad());
  section.querySelector('#pdSave')?.addEventListener('click', () => void f_pdSave());
  section.querySelector('#pdCancel')?.addEventListener('click', () => f_pdCancel());
  for (const btn of section.querySelectorAll('[data-pd-add]')) {
    btn.addEventListener('click', () => {
      const key = btn.dataset.pdAdd;
      s.dialog = { category: key, mode: PD_DIR_CATEGORIES.has(key) ? 'dir' : 'file', error: '' };
      f_paintPdSection();
    });
  }
  for (const btn of section.querySelectorAll('[data-pd-remove]')) {
    btn.addEventListener('click', () => {
      const row = btn.closest('[data-pd-row]');
      if (!row) return;
      f_pdRemoveEntry(row.dataset.pdRow, btn.dataset.pdRemove);
    });
  }
  const confirm = section.querySelector('[data-pd-add-confirm]');
  if (confirm) {
    confirm.addEventListener('click', () => f_pdDialogConfirm());
    const input = section.querySelector('#pdAddInput');
    input?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && section.querySelector('[name="pdAddMode"]:checked')?.value === 'dir') {
        e.preventDefault();
        f_pdDialogConfirm();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        f_pdDialogClose();
      }
    });
    input?.focus();
  }
  section.querySelector('[data-pd-add-cancel]')?.addEventListener('click', () => f_pdDialogClose());
}

function f_gitWorkflowAreaHtml() {
  const { g, d, onDev, switchDisabled, notRepo: missingRepo } = f_applicationActions().app.gitWorkflowModel();
  if (g.loading) {
    return `
    <section class="cx-config git-workflow" aria-busy="true">
      <p class="muted small">正在获取 Git 状态…</p>
    </section>`;
  }
  if (g.error) {
    return `
    <section class="cx-config git-workflow">
      <div class="notice err">Git 状态加载失败：${f_esc(g.error)} <button type="button" class="btn small" id="gwRetry">重试</button></div>
    </section>`;
  }
  const statusLine = missingRepo
    ? '当前分支：—（不是 git 仓库）'
    : `当前分支：<span>${f_esc(d.branch || '未知')}</span> · dev 分支：<span>${d.devExists ? '已存在' : '未创建'}</span>`;
  const btn = onDev
    ? `<button type="button" class="btn" id="gwInit" disabled>已在 dev 分支</button>`
    : `<button type="button" class="btn primary" id="gwInit"${switchDisabled ? ' disabled' : ''}>切换至 dev 分支</button>`;
  const notRepo = missingRepo
    ? `<p class="muted small" style="margin:0 0 2px">项目不是 git 仓库：请先在终端完成 git 初始化（新项目可经 atb init 自动初始化）。</p>`
    : '';
  return `
    <section class="cx-config git-workflow">
      ${notRepo}
      <div class="ts-block"><p style="margin:2px 0 0">${statusLine}</p></div>
      <div class="dep-toolbar">
        ${btn}
        <span class="muted small" id="gwStatus" role="status"></span>
      </div>
      ${f_gitWorktreeNoteHtml()}
    </section>`;
}

// REQ-20261210-010 「Git 工作流」面板的独立工作区（worktree）静态说明：只在两个稳态（正常仓库 /
// 非 git 仓库）随面板渲染，加载中 / 读取失败两个过渡态不渲染（SC-4）。纯静态文本，无加载、无保存、
// 无失败态；唯一交互是 details 默认收起 / 点摘要展开（SC-3），面板切换只翻 hidden 不重建，
// 展开状态天然保持。事实词（<项目目录>-worktrees/<条目编号>/ 等）是 README 规格固化的测试锚点，
// 措辞调整不得丢失；尖括号写入 HTML 须经 f_esc 转义。
function f_gitWorktreeNoteHtml() {
  return `
    <details class="settings-fold"><summary>独立工作区（worktree）说明</summary>
      <p class="muted small" style="margin:6px 0 0">每张开发中的条目有独立工作区：认领时以 dev 最新提交为起点，在 ${f_esc('<项目目录>-worktrees/<条目编号>/')} 检出，工作分支为 ${f_esc('atb/<条目编号>')}；开发改动只落工作区，看板主目录保持干净。</p>
      <p class="muted small" style="margin:4px 0 0">上报完成时改动整理成提交并快进合回 dev，合回后删除工作区。</p>
      <p class="muted small" style="margin:4px 0 0">无法正常收口或交回分析时，现场提交到书签分支 ${f_esc('atb/parked/<条目编号>')}，工作区保留，复工后继续使用。</p>
      <p class="muted small" style="margin:4px 0 0">工作区登记在 runtime/workspaces/，仅本机留存，不推送远端；删除条目时会一并清理关联工作区。</p>
    </details>`;
}

// REQ-20261210-006：「官网配置」分区随页面下线移除（入口 / 面板 / 读取保存接线一并下线，
// 历史配置数据与后端接口不动）；REQ-20261210-013 起设置页为五类分区（任务流程 / 定时发布 /
// 上架目标 / Git 工作流 / 数据布局）；REQ-20261216-004 起「依赖库调试」分区插在
// 「定时发布」之后（六类分区）；REQ-20261224-003 起「项目目录」分区插在「任务流程」之后
// （七类分区，「受保护路径」分区自任务流程面板迁入）；REQ-20261219-004 起「模块开关」分区
// 插在「数据布局」之后（八类分区）。

function f_dispatchSettingsAreaHtml() {
  if (!state.codex.settingsError) return '';
  return `
    <section class="cx-config dispatch-settings">
      <h4>派发设置</h4>
      <div class="notice err">派发设置加载失败：${f_esc(state.codex.settingsError)} <button type="button" class="btn small" id="csRetry">重试</button></div>
    </section>`;
}

function f_paintSettingsView(view) {
  // 保留输入框自身的内容；其他分区重绘时不建立或同步输入草稿。
  // REQ-20261031-001：左栏分类 + 单屏面板——点按切换当前面板，不做长页锚点滚动；
  // 重绘（保存、重试、单选变更）保持用户所在面板不弹回；代码规范不再提供界面配置
  // （规则以项目 eslint.config.mjs 接线为准）。REQ-20261210-006：左栏收敛为四类分区。
  // REQ-20261210-013：「定时发布」分区插在「任务流程」之后（第五类分区）。
  // REQ-20261216-004：「依赖库调试」分区插在「定时发布」之后（第六类分区）。
  // REQ-20261224-003：「项目目录」分区插在「任务流程」之后（第七类分区）。
  // REQ-20261219-004：「模块开关」分区插在「数据布局」之后（第八类分区）。
  const currentPanel = view.querySelector('.settings-panel:not([hidden])')?.id;
  view.innerHTML = `
    <div class="drawer-body settings-body">
      <div class="settings-layout">
        <nav class="settings-nav" aria-label="设置分区">
          <button type="button" class="settings-nav-item" data-panel="settings-flow">任务流程</button>
          <button type="button" class="settings-nav-item" data-panel="settings-dirs">项目目录</button>
          <button type="button" class="settings-nav-item" data-panel="settings-schedule">定时发布</button>
          <button type="button" class="settings-nav-item" data-panel="settings-deps">依赖库调试</button>
          <button type="button" class="settings-nav-item" data-panel="settings-target">上架目标</button>
          <button type="button" class="settings-nav-item" data-panel="settings-git">Git 工作流</button>
          <button type="button" class="settings-nav-item" data-panel="settings-layout">数据布局</button>
          <button type="button" class="settings-nav-item" data-panel="settings-modules">特性开关</button>
        </nav>
        <div class="settings-panels">
          <section class="settings-panel" id="settings-flow" hidden>${f_dispatchSettingsAreaHtml()}${f_taskSettingsAreaHtml()}</section>
          <section class="settings-panel" id="settings-dirs" hidden>${f_projectDirsPanelHtml()}</section>
          <section class="settings-panel" id="settings-schedule" hidden>${f_scheduledReleaseSettingsHtml()}</section>
          <section class="settings-panel" id="settings-deps" hidden>${f_depDebugSettingsHtml()}</section>
          <section class="settings-panel" id="settings-target" hidden>${f_releaseTargetSettingsHtml()}</section>
          <section class="settings-panel" id="settings-git" hidden>${f_gitWorkflowAreaHtml()}</section>
          <section class="settings-panel" id="settings-layout" hidden>${f_layoutMigrationAreaHtml()}</section>
          <section class="settings-panel" id="settings-modules" hidden>${f_moduleFlagsSettingsHtml()}</section>
        </div>
      </div>
    </div>`;
  const activeId = currentPanel && view.querySelector(`[data-panel="${currentPanel}"]`) ? currentPanel : 'settings-flow';
  view.querySelectorAll('.settings-nav-item').forEach((btn) => {
    if (btn.dataset.panel === activeId) btn.setAttribute('aria-current', 'true');
    else btn.removeAttribute('aria-current');
  });
  view.querySelectorAll('.settings-panel').forEach((panel) => { panel.hidden = panel.id !== activeId; });
  f_bindSettingsNav(view);
  f_bindSettingsView(view);
  // REQ-20261221-004 SPEC-01：「项目目录」分区数据随设置视图异步取（加载中显示占位，
  // 失败显示错误 + 重试，不阻塞面板其他分区）；绑定与触发在整帧绑定之后。
  f_bindPdSection();
  f_pdEnsureLoaded();
  f_bindReleaseTargetSettings(view);
  f_bindDepDebugSettings();
  f_bindModuleFlagSettings(view); // REQ-20261219-004 交付、BUG-20261225-004 改名：「特性开关」面板切换与失败回弹绑定
  // REQ-20261216-004：每次全新设置渲染（阶段一，state.tasks.loading 置位期间）都把「依赖库
  // 调试」分区模型复位——上一设置会话 / 上一项目的清单、草稿与反馈不残留（切项目重开设置
  // 同样复位）；在途取数经 seq 递增失效。首帧即预取清单（打开面板时行内容即刻可用，不在
  // 面板内空等一次往返；打开面板与「刷新」仍会按当前父目录实时重新识别）；读取失败不自动
  // 重试（由面板「刷新」承接）。
  if (state.tasks.loading === true) {
    depDebugSettings.parentDirDraft = null;
    depDebugSettings.loading = false;
    depDebugSettings.list = null;
    depDebugSettings.listError = null;
    depDebugSettings.status = '';
    depDebugSettings.statusError = false;
  depDebugSettings.seq += 1;
  depDebugSettings.saving = false;
  void f_loadDepDebugList();
  }
  // 重绘后仍停留在「依赖库调试」面板时按当前父目录重新识别清单（innerHTML 重建会清空清单区
  // 内容），父目录草稿由分区模型保留不丢
  if (activeId === 'settings-deps') f_activateDepDebugPanel();
}

// 私有：左栏分类切换——只翻 hidden 与激活态，不重绘面板（未保存草稿天然保留）。
// 「依赖库调试」面板切入时按当前父目录实时识别清单（首次切入同时回显父目录草稿）。
function f_bindSettingsNav(view) {
  for (const btn of view.querySelectorAll('.settings-nav-item')) btn.addEventListener('click', () => {
    for (const item of view.querySelectorAll('.settings-nav-item')) {
      if (item === btn) item.setAttribute('aria-current', 'true');
      else item.removeAttribute('aria-current');
    }
    for (const panel of view.querySelectorAll('.settings-panel')) panel.hidden = panel.id !== btn.dataset.panel;
    if (btn.dataset.panel === 'settings-deps') f_activateDepDebugPanel();
  });
}

const releaseTargetSettings = {};

// REQ-20261210-013 设置页「定时发布」面板（settings-schedule）：启用开关（默认开启）+ 发布周期
// 下拉（每 1～4 周，默认每 1 周）+ 固定触发时刻说明（不可编辑）+ 底部「保存」与就近状态文字。
// 读写走既有 /api/tasks/settings 通道（scheduledRelease 分区局部保存）；周期非法值页面控件无法
// 表达（服务契约直发场景由服务端整体拒绝），保存失败时就近展示服务端原因、已填值保留可重试。
// 加载 / 失败态沿「任务流程」面板既有形态：加载骨架 / 错误提示 + 重试按钮。
function f_scheduledReleaseSettingsHtml() {
  const tasks = state.tasks || {};
  if (tasks.loading && tasks.settings == null) {
    return `
    <section class="cx-config scheduled-release-settings" aria-busy="true">
      <p class="muted small">正在加载定时发布设置…</p>
    </section>`;
  }
  if (tasks.settings == null) {
    return `
    <section class="cx-config scheduled-release-settings">
      <div class="notice err">定时发布设置读取失败：${f_esc(tasks.error || '未知原因')} <button type="button" class="btn small" id="ssRetry">重试</button></div>
    </section>`;
  }
  const sr = (tasks.settings && tasks.settings.scheduledRelease) || { enabled: true, intervalWeeks: 1 };
  const option = (n) => `<option value="${n}"${Number(sr.intervalWeeks) === n ? ' selected' : ''}>每 ${n} 周</option>`;
  return `
    <section class="cx-config scheduled-release-settings" aria-label="定时发布">
      <h3 style="margin:0 0 4px">定时发布</h3>
      <p class="muted small" style="margin:2px 0 8px">到点自动创建发布计划；存在未发布的定时发布计划时，AI 分析或 AI 开发执行前看板会提醒先完成发布。</p>
      <div class="ts-block">
        <label class="field-inline">
          <input type="checkbox" id="ssEnabled" aria-label="启用定时发布"${sr.enabled === true ? ' checked' : ''}> 启用定时发布
        </label>
        <p class="muted small" style="margin:2px 0 0">开启后到点（每周六 09:00）自动创建发布计划；关闭后不再自动创建，已有计划照常走发布流程。</p>
        <label class="field" style="margin-top:8px">发布周期
          <select id="ssWeeks" aria-label="发布周期">${f_SCHEDULE_RELEASE_WEEK_OPTIONS.map(option).join('')}</select>
        </label>
        <p class="muted small" style="margin:4px 0 0">触发时刻：每周六 09:00（看板所在机器当地时间）自动创建发布计划</p>
      </div>
      <div class="dep-toolbar">
        <button type="button" class="btn primary" id="ssSave">保存</button>
        <span class="muted small" id="ssStatus" role="status">已加载设置</span>
      </div>
    </section>`;
}

// 发布周期可选周数（与 task-settings 的 1～4 周口径同源；页面控件只提供合法值，最长 4 周）。
const f_SCHEDULE_RELEASE_WEEK_OPTIONS = [1, 2, 3, 4];

// REQ-20261216-004 「依赖库调试」分区模型：父目录草稿、清单数据、加载/失败态由本模型持有；
// 打开面板与点「刷新」时按当前父目录实时识别（识别结果服务端现算不落盘）。
// BUG-20261217-022：逐库勾选框只改「打算调试哪些库」（row.debug 是页面上的打算，初始取自清单），
// 不执行任何命令；清单下方的「保存」把全部打算一次提交到 POST /api/dep-debug/apply，服务端用
// 一条 npm 命令带上所有要打开的库，回读通过才落盘。
const depDebugSettings = {
  parentDirDraft: null,        // 父目录输入草稿（null=尚未从任务设置回显；打开面板时初始化）
  loading: false,              // 清单加载中（面板显示「正在加载依赖清单…」过渡态）
  list: null,                  // GET /api/dep-debug/list 归一结果 { stacks, xcodeOnly, deps }
  listError: null,             // 清单读取失败原因（就近红字，已展示内容保留可刷新重试）
  status: '',                  // #depStatus 就近状态文字（保存反馈 / 未保存提示）
  statusError: false,          // 状态文字是否为失败反馈（红字显示）
  seq: 0,                      // 清单加载请求代号（迟到结果按代号丢弃）
  saving: false,               // 保存进行中（勾选框与保存按钮禁用防重复提交）
};

function f_depDebugRowsHtml(d) {
  if (d.loading) return '<p class="muted small">正在加载依赖清单…</p>';
  if (d.listError) return `<div class="notice err">依赖清单读取失败：${f_esc(d.listError)} <button type="button" class="btn small" id="depRetry">重试</button></div>`;
  const list = d.list;
  if (!list) return '';
  if (list.xcodeOnly) return '<p class="muted small">xcode 项目暂不支持依赖库本地调试：项目仅检出 .xcodeproj / .xcworkspace 工程，没有可调试的三方库清单。</p>';
  if (!list.stacks.length) return '<p class="muted small">未识别到 js/ts/swift 技术栈：项目根没有 package.json 或 Package.swift，没有可调试的三方库。</p>';
  if (!list.deps.length) return '<p class="muted small">清单里没有三方库依赖。</p>';
  return list.deps.map((row) => `
    <div class="dep-debug-row">
      <span class="dep-debug-name">${f_esc(row.name)}</span>
      <span class="muted small">${row.stack === 'node' ? 'Node' : 'SwiftPM'}</span>
      <span class="muted small dep-debug-dir"${row.devDir ? ` title="${f_esc(row.devDir)}"` : ''}>${row.devDir ? f_esc(row.devDir) : '未识别到开发目录'}</span>
      <input type="checkbox" aria-label="调试模式：${f_esc(row.name)}"${row.debug ? ' checked' : ''}${row.devDir && !d.saving ? '' : ' disabled'}>
    </div>`).join('');
}

// 私有：就地把清单区与状态文字画回面板（不整面板重绘——父目录输入草稿天然保留）。
function f_paintDepDebugAreas() {
  const d = depDebugSettings;
  const list = f_$('#depList');
  if (list) list.innerHTML = f_depDebugRowsHtml(d);
  const status = f_$('#depStatus');
  if (status) {
    status.textContent = d.status;
    status.classList.toggle('dep-status-err', d.statusError);
  }
}

// 私有：按当前父目录实时识别依赖清单（打开面板与点「刷新」触发；迟到结果按请求代号丢弃）。
// 已有清单数据时刷新不清空已展示内容（保留到新数据到达一并替换）；首次加载显示过渡态。
async function f_loadDepDebugList() {
  const d = depDebugSettings;
  const seq = ++d.seq;
  d.listError = null;
  if (d.list == null) d.loading = true;
  f_paintDepDebugAreas();
  try {
    // 薄壳 action 返回原始响应收敛（{ status, ok, body, ... }）：清单数据在 body 里
    const body = (await window.ATBActions.settings.fetchDepDebugList({ state }))?.body ?? {};
    if (seq !== d.seq) return;
    d.list = {
      stacks: Array.isArray(body.stacks) ? body.stacks : [],
      xcodeOnly: body.xcodeOnly === true,
      deps: Array.isArray(body.deps) ? body.deps : [],
    };
    d.loading = false;
  } catch (e) {
    if (seq !== d.seq) return;
    d.loading = false;
    d.listError = e.message;
  }
  f_initDepParentDirDraft(); // 任务设置若在面板打开之后才到，清单加载完在这里补回显
  f_paintDepDebugAreas();
}

// 私有：改某个库的调试打算（行内勾选框 change 触发）——只更新页面上的打算与「未保存」提示，
// 不发任何请求、不执行命令；真正的应用在「保存」。保存进行中勾选框禁用，不会走到这里。
function f_setDepDebugDraft(name, on) {
  const d = depDebugSettings;
  const row = d.list && d.list.deps.find((x) => x.name === name);
  if (!row) return;
  row.debug = on === true;
  if (!d.statusError) d.status = '有未保存的更改';
  f_paintDepDebugAreas();
}

// 私有：「依赖库调试」面板激活（首次切入或重绘后仍在该面板）——父目录草稿首次从任务设置
// 回显，清单按当前父目录实时识别（保存成功后的自动刷新也走同一入口）。
function f_activateDepDebugPanel() {
  f_initDepParentDirDraft();
  void f_loadDepDebugList();
}

// 私有：父目录草稿首次从任务设置回显。任务设置是异步加载的：面板打开那一刻可能还没到——这时
// 草稿保持 null（表示「还没有初值」），清单加载完成后再试一次；草稿为 null 且用户没输入过时，
// 「保存」不会提交父目录，避免把已配置的父目录覆盖成空串。
function f_initDepParentDirDraft() {
  const d = depDebugSettings;
  const saved = state.tasks && state.tasks.settings && state.tasks.settings.depDebug;
  if (d.parentDirDraft != null || !saved || typeof saved.parentDir !== 'string') return;
  d.parentDirDraft = saved.parentDir;
  const input = f_$('#depParentDir');
  if (input) input.value = d.parentDirDraft;
}

// REQ-20261216-004 设置页「依赖库调试」面板（settings-deps）：机制说明 + 三方库父目录配置行
//（输入）+ 依赖清单区（刷新按钮 + 逐库行：库名、栈标记、开发目录识别结果与调试勾选框）+ 清单
// 下方的保存按钮与就近状态文字。BUG-20261217-022：保存按钮在清单下方——一个按钮同时保存父目录
//（/api/tasks/settings 的 depDebug 局部提交）并把清单上勾选的库一次应用（/api/dep-debug/apply）。
// BUG-20261217-027：机制说明补一句开关的显示口径——Node 栈按 node_modules 实际链接状态检测
//（显示的是磁盘实际状态，不回显保存的开关），SwiftPM 库语义不同仍按保存的意图显示。
function f_depDebugSettingsHtml() {
  const d = depDebugSettings;
  return `
    <section class="cx-config dep-debug-settings" aria-label="依赖库调试">
      <h3 style="margin:0 0 4px">依赖库调试</h3>
      <p class="muted small" style="margin:2px 0 8px">js/ts 项目用 npm install --no-save 本地联调依赖；SwiftPM 项目用 swift package edit 临时联调；xcode 项目暂不支持依赖库本地调试。开关勾选状态按 node_modules 里的实际链接状态检测（Node 栈），显示的是磁盘实际状态；SwiftPM 库不产生链接，开关仍按任务设置里保存的意图显示。</p>
      <div class="ts-block">
        <label class="field" style="margin-top:4px">三方库父目录
          <input type="text" id="depParentDir" aria-label="三方库父目录" placeholder="三方库所在父目录（绝对路径或项目根相对路径，如 ../）" value="${f_esc(d.parentDirDraft ?? '')}">
        </label>
        <p class="muted small" style="margin:4px 0 0">识别依赖库开发目录的父目录；保存后按它实时识别下方清单。</p>
      </div>
      <div class="ts-block" style="margin-top:12px">
        <div class="dep-toolbar">
          <strong class="small">依赖清单</strong>
          <button type="button" class="btn small" id="depRefresh">刷新</button>
        </div>
        <div id="depList" class="dep-debug-list"></div>
      </div>
      <div class="dep-toolbar">
        <button type="button" class="btn primary" id="depSave">保存</button>
        <span class="muted small dep-status${d.statusError ? ' dep-status-err' : ''}" id="depStatus" role="status">${f_esc(d.status)}</span>
      </div>
    </section>`;
}

// 私有：「依赖库调试」面板事件绑定（容器级委托——清单行随识别结果重画，事件不丢）。
function f_bindDepDebugSettings() {
  const view = f_$('#settingsView');
  if (!view) return;
  const save = view.querySelector('#depSave');
  view.querySelector('#depParentDir')?.addEventListener('input', (e) => {
    depDebugSettings.parentDirDraft = e.target.value;
    if (!depDebugSettings.statusError) depDebugSettings.status = '有未保存的更改';
    f_paintDepDebugAreas();
  });
  view.querySelector('#depRefresh')?.addEventListener('click', () => void f_loadDepDebugList());
  view.querySelector('#depList')?.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'depRetry') void f_loadDepDebugList();
  });
  view.querySelector('#depList')?.addEventListener('change', (e) => {
    const cb = e.target;
    const label = cb && typeof cb.getAttribute === 'function' ? cb.getAttribute('aria-label') : null;
    if (cb && cb.type === 'checkbox' && typeof label === 'string' && label.startsWith('调试模式：')) {
      f_setDepDebugDraft(label.slice('调试模式：'.length), cb.checked === true);
    }
  });
  // 「保存」：先保存父目录，再把清单上勾选的库一次应用（一条 npm 命令带上全部要打开的库）。
  // 两步任一失败就近红字显示原因；失败后重新识别清单，勾选框回到已保存的状态。
  save?.addEventListener('click', async () => {
    const d = depDebugSettings;
    save.disabled = true;
    save.textContent = '保存中…';
    d.saving = true;
    f_paintDepDebugAreas();
    try {
      // depDebug 分区局部提交（子键缺省保値）；服务端整体拒绝时就近红字显示原因，已填值保留可改后
      // 重试。草稿为 null 表示任务设置没到、用户也没输入过——此时不提交父目录，避免覆盖成空串。
      if (d.parentDirDraft != null) {
        await window.ATBActions.settings.saveTaskSettingsFlow({ state }, { depDebug: { parentDir: d.parentDirDraft } });
      }
      // 父目录可能改过：按新父目录重新识别一次开发目录，再把用户在清单上勾选的打算按库名带回新清单
      //（新清单里没有的库不参与）。
      const draft = {};
      for (const row of (d.list && d.list.deps) || []) draft[row.name] = row.debug === true;
      await f_loadDepDebugList();
      const deps = {};
      for (const row of (d.list && d.list.deps) || []) {
        if (!row.devDir) continue; // 未识别开发目录的库勾选框禁用，不参与
        if (Object.hasOwn(draft, row.name)) row.debug = draft[row.name];
        deps[row.name] = row.debug === true;
      }
      const r = await window.ATBActions.settings.applyDepDebug({ state }, { deps });
      if (!r || r.ok !== true) throw new Error((r && r.body && r.body.error) || `应用调试模式请求失败（${r && r.status}）`);
      const on = r && r.body && Array.isArray(r.body.on) ? r.body.on : [];
      d.status = on.length ? `已保存：${on.join('、')} 调试模式已开启` : '已保存';
      d.statusError = false;
    } catch (e) {
      d.status = `保存失败：${e.message}`;
      d.statusError = true;
    } finally {
      d.saving = false;
      save.disabled = false;
      save.textContent = '保存';
      void f_loadDepDebugList(); // 按新父目录与保存结果重新识别清单（成功反映结果，失败撤回未保存的勾选）
    }
  });
}
// REQ-20261210-009：上架目标增加 NPM。已配置 npm 发布（package.json 的 name + publishConfig.registry）
// 时锁定为 NPM——顶部弱化信息条说明原因、其余两项禁用、保存仍可用；未配置项目选 NPM 出现代创建
// 需求条目提示（在途「创建中…」/ 成功单号 / 失败原因三态反馈），不自动创建。
function f_releaseTargetSettingsHtml() {
  const { rt, loading, disabled, credentialsMissing, locked } = f_applicationActions().settings.releaseTargetPresentation();
  const opt = (val, label, desc) => `
      <label class="rt-opt"><input type="radio" name="releaseTarget" value="${val}"${rt.value === val ? ' checked' : ''}${disabled || (locked && val !== 'npm') ? ' disabled' : ''}>
        <span class="rt-opt-body"><strong>${label}</strong><span class="muted small">${desc}</span></span></label>`;
  const npmPrompt = !locked && rt.value === 'npm' && !rt.npmPromptDismissed && !rt.createdId ? `
    <div class="notice info rt-npm-create">
      <p>当前项目 package.json 未配置 npm 发布，可以让看板代你创建一条需求条目来补齐配置。</p>
      <div class="dep-toolbar">
        <button type="button" class="btn primary" id="rtCreateReq"${rt.creating ? ' disabled' : ''}>${rt.creating ? '创建中…' : '创建需求条目'}</button>
        <button type="button" class="btn" id="rtNpmLater"${rt.creating ? ' disabled' : ''}>暂不</button>
      </div>
    </div>` : '';
  const npmCreateResult = rt.createdId ? `
    <div class="notice ok">已创建需求条目 ${f_esc(rt.createdId)}，接受后进入看板流程。</div>` : '';
  const npmCreateError = rt.createError ? `
    <div class="notice warn">创建失败：${f_esc(rt.createError)}</div>` : '';
  return `<section class="cx-config release-target">
    ${loading ? '<p role="status">正在读取上架目标…</p>' : ''}
    ${locked ? '<p class="muted small">已检测到 package.json 配置了 npm 发布：上架目标锁定为 NPM（移除该配置后可改选）。</p>' : ''}
    ${credentialsMissing ? '<p class="muted small">⚠ 未检测到 ASC 凭据（~/.appstoreconnect/config.json）：目标为 App Store 时，内测与上架前需先完成配置（凭据内容不会进入看板数据或日志）。</p>' : ''}
    <div class="rt-opts">
      ${opt('app-store', 'App Store', '记录 App Store 上架目标；第⑬步按本地版本包口径完成')}
      ${opt('npm', 'NPM', '发布到 npm 仓库（按 package.json 的 npm 发布配置）')}
      ${opt('none', '不涉及', '默认目标；第⑬步跳过发布')}
    </div>
    ${npmPrompt}${npmCreateResult}${npmCreateError}
    <details class="settings-fold"><summary>各目标的具体影响</summary>
      <p class="muted small" style="margin:6px 0 0">App Store：发布对所有上架目标统一执行十三步动作清单，选 App Store 不改变清单结构；差异在第⑬步「发布到上架目标（App Store）」——按本地版本包口径完成，App Store 上传随对应 Apple 项目另行验证；ASC 凭据缺失时需先完成配置。</p>
      <p class="muted small" style="margin:4px 0 0">NPM：上架目标记录为 npm；发布统一执行十三步动作清单，第⑬步按 package.json 的 npm 发布配置上传 npm 仓库，未配置仓库时按本地版本包完成、不上传。</p>
      <p class="muted small" style="margin:4px 0 0">不涉及：发布统一执行十三步动作清单，第⑬步跳过发布，其余步骤照常执行。</p>
    </details>
    <div class="dep-toolbar">
      <button type="button" class="btn primary" id="rtSave"${disabled ? ' disabled' : ''}>${rt.busy ? '保存中…' : '保存'}</button>
      ${rt.error ? '<button type="button" class="btn" id="rtRetry">重新读取</button>' : ''}
      <span class="muted small" role="status">${f_esc(rt.error || rt.message)}</span>
    </div>
  </section>`;
}
function f_bindReleaseTargetSettings(view) {
  const rt = releaseTargetSettings;
  view.querySelectorAll('input[name="releaseTarget"]').forEach((i_el) => {
    i_el.addEventListener('change', () => {
      f_applicationActions().settings.updateReleaseTarget(i_el.value);
      f_paintSettingsView(view);
    });
  });
  view.querySelector('#rtRetry')?.addEventListener('click', () => f_applicationActions().app.retryConfiguration('release', () => f_paintSettingsView(view)));
  view.querySelector('#rtSave')?.addEventListener('click', () => f_applicationActions().settings.saveReleaseTargetSettings(
    view.querySelector('input[name="releaseTarget"]:checked')?.value));
  // REQ-20261210-009：代创建需求条目（创建 / 暂不）——反馈三态由分区模型驱动重绘。
  view.querySelector('#rtCreateReq')?.addEventListener('click', () => f_applicationActions().settings.createNpmRequirement());
  view.querySelector('#rtNpmLater')?.addEventListener('click', () => f_applicationActions().settings.dismissNpmPrompt());
}

function f_layoutMigrationAreaHtml() {
  const { l, d, migrateDisabled, legacy, label } = f_applicationActions().app.layoutPresentation();
  if (l.loading) {
    return `
    <section class="cx-config layout-migration" aria-busy="true">
      <p class="muted small">正在检测数据布局…</p>
    </section>`;
  }
  if (l.error) {
    return `
    <section class="cx-config layout-migration">
      <div class="notice err">布局检测失败：${f_esc(l.error)} <button type="button" class="btn small" id="lmRetry">重试</button></div>
    </section>`;
  }
  const btn = legacy
    ? `<button type="button" class="btn primary" id="lmMigrate"${migrateDisabled ? ' disabled' : ''}>一键迁移到新布局</button>`
    : `<button type="button" class="btn" id="lmMigrate" disabled>${label}</button>`;
  return `
    <section class="cx-config layout-migration">
      <div class="ts-block"><p style="margin:2px 0 0">${f_esc(d.hint)}</p></div>
      <div class="dep-toolbar">
        ${btn}
        <span class="muted small" id="lmStatus" role="status"></span>
      </div>
    </section>`;
}

async function f_renderSettingsView() {
  if (!f_$('#settingsView')) return;
  return f_applicationActions().settings.renderSettingsView();
}

function f_bindSettingsView(view) {
  const paint = () => f_paintSettingsView(view);
  view.querySelector('#csRetry')?.addEventListener('click', () => f_applicationActions().app.retrySettingsSection('dispatch', paint));
  view.querySelector('#tsRetry')?.addEventListener('click', () => f_renderSettingsView());
  const tsStatus = view.querySelector('#tsStatus'), tsSave = view.querySelector('#tsSave');
  view.querySelector('#tsAutoPlan')?.addEventListener('change', () => { if (tsStatus) tsStatus.textContent = '有未保存的更改'; });
  // REQ-20261216-003：两路并发度输入共用分区的「保存」与就近状态文字，编辑即提示未保存
  for (const id of ['#tsRefineConcurrency', '#tsDevelopConcurrency']) {
    view.querySelector(id)?.addEventListener('input', () => { if (tsStatus) tsStatus.textContent = '有未保存的更改'; });
  }
  tsSave?.addEventListener('click', () => f_applicationActions().app.saveTaskSettings(view.querySelector('#tsAutoPlan')?.checked,
    {
      refine: view.querySelector('#tsRefineConcurrency')?.value,
      develop: view.querySelector('#tsDevelopConcurrency')?.value,
    },
    (text) => { if (tsStatus) tsStatus.textContent = text; }, (busy) => { tsSave.disabled = busy; tsSave.textContent = busy ? '保存中…' : '保存'; }));
  // REQ-20261203-001 「测试运行器」分区：编辑未保存提示 + 保存（testing 分区局部提交，失败保留输入可重试）
  // REQ-20261218-001：只提交当前显示的字段——scheme / destination 等隐藏字段不提交，其已保存
  // 的值由服务端合并保存原样保留；Python 命令字段随运行器下线移除。
  const trtStatus = view.querySelector('#trtStatus'), trtSave = view.querySelector('#trtSave');
  for (const id of ['#trtSwiftTargets', '#trtTsTestCommand']) {
    view.querySelector(id)?.addEventListener('input', () => { if (trtStatus) trtStatus.textContent = '有未保存的更改'; });
  }
  trtSave?.addEventListener('click', async () => {
    const testing = {
      // 测试目录不再由本分区提交（REQ-20261221-004 SPEC-05：字段保持可写兼容既有 API 调用方，
      // 但找测试只读「项目目录」的测试代码条目）；保存层对省略的 testDirs 保値。
      // Swift target / TypeScript 测试命令仅在识别到对应技术栈时显示并提交（缺省保値语义不受影响）
      ...(view.querySelector('#trtSwiftTargets') ? {
        swiftTargets: (view.querySelector('#trtSwiftTargets')?.value || '').split(',').map((s) => s.trim()).filter(Boolean),
      } : {}),
      // REQ-20261216-009：TypeScript 测试命令（可选），留空保存即清除声明、跟随清单推断
      ...(view.querySelector('#trtTsTestCommand') ? {
        tsTestCommand: (view.querySelector('#trtTsTestCommand')?.value || '').trim(),
      } : {}),
    };
    trtSave.disabled = true;
    trtSave.textContent = '保存中…';
    try {
      // BUG-20261217-018：保存走设置域桥接 action（window.ATBActions.settings），
      // 与同页完善流转 / 定时发布 / litenvi 开关的保存入口一致——交互 actions getter
      // 返回的对象没有 saveTaskSettingsFlow，写错对象会让保存恒报错。
      await window.ATBActions.settings.saveTaskSettingsFlow({ state }, { testing });
      if (trtStatus) trtStatus.textContent = '已保存测试运行器设置';
    } catch (e) {
      if (trtStatus) trtStatus.textContent = `保存失败：${e.message}`;
    } finally {
      trtSave.disabled = false;
      trtSave.textContent = '保存';
    }
  });
  // REQ-20261210-013 「定时发布」分区：编辑未保存提示 + 保存（scheduledRelease 分区局部提交，
  // 服务端整体拒绝非法值时就近展示原因、已填值保留可修正重试）
  const ssStatus = view.querySelector('#ssStatus'), ssSave = view.querySelector('#ssSave');
  view.querySelector('#ssRetry')?.addEventListener('click', () => f_renderSettingsView());
  for (const id of ['#ssEnabled', '#ssWeeks']) {
    view.querySelector(id)?.addEventListener('change', () => { if (ssStatus) ssStatus.textContent = '有未保存的更改'; });
  }
  ssSave?.addEventListener('click', async () => {
    const scheduledRelease = {
      enabled: view.querySelector('#ssEnabled')?.checked === true,
      intervalWeeks: Number(view.querySelector('#ssWeeks')?.value || 1),
    };
    ssSave.disabled = true;
    ssSave.textContent = '保存中…';
    try {
      // 保存走设置域桥接 action（读改收敛归 action：POST /api/tasks/settings 的
      // scheduledRelease 分区局部保存，服务端返回后收敛本地设置供重开面板回显）
      await window.ATBActions.settings.saveTaskSettingsFlow({ state }, { scheduledRelease });
      if (ssStatus) ssStatus.textContent = '已保存';
    } catch (e) {
      if (ssStatus) ssStatus.textContent = `保存失败：${e.message}`;
    } finally {
      ssSave.disabled = false;
      ssSave.textContent = '保存';
    }
  });
  // REQ-20261214-004 「V1 / V2 模式」分区：编辑未保存提示 + 保存（litenvi 分区局部提交）+
  // 代办自动创建——保存响应带出 litenviResult（needsRequirement=add/remove）时按服务端草稿经
  // 既有公开创建通道（POST /api/new，与「新建需求」表单同接口）自动创建需求条目；成功就地显示
  // 「已创建需求条目 <单号>」，失败显示「创建失败：<原因>」与「重试创建」按钮（按上次判定再次
  // 发起）。创建失败不回滚已保存的模式（模式在保存请求里已落盘）；生效模式与清单一致时
  // needsRequirement 为 null、零创建。
  const lvStatus = view.querySelector('#lvStatus'), lvSave = view.querySelector('#lvSave');
  const lvCreate = view.querySelector('#lvCreate');
  let lvLastDraft = null; // 上次保存判定出的代办草稿（重试创建按它再次发起）
  for (const radio of view.querySelectorAll('input[name="litenviMode"]')) {
    radio.addEventListener('change', () => { if (lvStatus) lvStatus.textContent = '有未保存的更改'; });
  }
  // 私有：按草稿创建代办需求条目并就地把结果写进 lvCreate（成功单号 / 失败原因与重试入口）。
  const f_createLitenviRequirement = async () => {
    if (!lvCreate || !lvLastDraft) return;
    lvCreate.hidden = false;
    lvCreate.textContent = '创建中…';
    try {
      const r = await window.ATBActions.items.submitNewItem({ state }, {
        type: 'req',
        title: lvLastDraft.title,
        description: lvLastDraft.description,
      });
      lvCreate.textContent = `已创建需求条目 ${r.item.id}`;
    } catch (e) {
      lvCreate.textContent = `创建失败：${e.message} `;
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.id = 'lvRetry';
      retry.className = 'btn small';
      retry.textContent = '重试创建';
      lvCreate.appendChild(retry);
    }
  };
  lvCreate?.addEventListener('click', (e) => {
    if (!e.target.closest('#lvRetry')) return;
    void f_createLitenviRequirement();
  });
  lvSave?.addEventListener('click', async () => {
    const mode = view.querySelector('input[name="litenviMode"]:checked')?.value || 'follow';
    const enabled = mode === 'v2' ? true : mode === 'v1' ? false : null;
    lvSave.disabled = true;
    lvSave.textContent = '保存中…';
    try {
      // 保存走设置域桥接 action（POST /api/tasks/settings 的 litenvi 分区局部保存，服务端返回
      // 后收敛本地设置）；保存成功即反馈「已保存」，代办创建反馈单独就地展示。
      const r = await window.ATBActions.settings.saveTaskSettingsFlow({ state }, { litenvi: { enabled } });
      if (lvStatus) lvStatus.textContent = '已保存';
      const result = r && r.litenviResult;
      lvLastDraft = result && result.needsRequirement && result.requirementDraft ? result.requirementDraft : null;
      if (lvCreate && !lvLastDraft) {
        lvCreate.hidden = true;
        lvCreate.textContent = '';
      } else {
        await f_createLitenviRequirement();
      }
    } catch (e) {
      if (lvStatus) lvStatus.textContent = `保存失败：${e.message}`;
    } finally {
      lvSave.disabled = false;
      lvSave.textContent = '保存';
    }
  });
  for (const [id, kind] of [['#lmRetry', 'layout'], ['#gwRetry', 'git']]) view.querySelector(id)?.addEventListener('click', () => f_applicationActions().app.retrySettingsSection(kind, paint));
  const lmMigrate = view.querySelector('#lmMigrate');
  lmMigrate?.addEventListener('click', () => f_applicationActions().app.migrateDataLayout(paint, (text) => { const i_el = view.querySelector('#lmStatus'); if (i_el) i_el.textContent = text; }, (busy) => { lmMigrate.disabled = busy; }));
  const gwInit = view.querySelector('#gwInit');
  gwInit?.addEventListener('click', () => f_applicationActions().app.switchDevelopmentBranch(paint, (text) => { const i_el = view.querySelector('#gwStatus'); if (i_el) i_el.textContent = text; }, (busy) => { gwInit.disabled = busy; }));
}

/* ---------- 启动 ---------- */

async function f_boot() {
  return f_applicationActions().app.boot(new URLSearchParams(location.search));
}

window.addEventListener('atb:open-req', (e) => {
  const id = e.detail && e.detail.id;
  if (id) f_applicationActions().app.openDrawer(id);
});

window.addEventListener('atb:build-state', () => window.ATBActions.board.saveViewSnapshot({ state }));

window.addEventListener('atb:open-item', (e) => {
  const id = e.detail && e.detail.id;
  if (id) {
    f_applicationActions().app.setView('status');
    f_applicationActions().app.openDrawer(id);
  }
});

window.addEventListener('atb:goto-view', (e) => f_applicationActions().app.navigateViewEvent(e.detail));

/* ---------- 启动时序（REQ-20261007-001 起看板域无条件委托桥） ---------- */

if (window.ATBActions) f_boot();
else window.addEventListener('atb:actions-ready', f_boot, { once: true });

// REQ-20261125-005：工作区视图助手暴露给 action 层（items.mjs 的 loadDoc 按数据源取文档、
// refreshDrawer 检测合回删除自动切回）。atb:actions-ready 之后 window.ATBActions.app 可挂。
window.addEventListener('atb:actions-ready', () => {
  if (!window.ATBActions?.app) return;
  window.ATBActions.app.wtDrawerSourceOf = (itemId) => (f_wtDrawerState.id === itemId && f_wtDrawerState.source === 'worktree' ? 'worktree' : null);
  window.ATBActions.app.syncWorktreeOnDetail = (it) => f_syncWorktreeOnDetail(it);
}, { once: true });


function f_renderHoldQuestions(d) {
    const rows = d.questions.map((q) => `
      <fieldset class="hold-q">
        <legend class="${q.answer ? 'answered' : 'open'}">${q.answer ? '✓' : '○'} ${f_esc(q.id)} · ${f_esc(q.text)}</legend>
        <textarea rows="2" data-hq="${f_esc(q.id)}" data-hold-grow placeholder="人工答复（必填才计入已答）">${f_esc(q.answer || '')}</textarea>
        <input type="text" data-hq-note="${f_esc(q.id)}" placeholder="补充说明（可选）" value="${f_esc(q.note || '')}">
      </fieldset>`).join('');
    f_$('#holdQuestions').innerHTML = rows;
    // REQ-20261207-003（SC-09）：渲染即复位加载 / 保存按钮禁用态——关闭面板只复位 holdSide.busy，
    // 上一轮加载请求点掉的按钮 disabled 留在静态节点上，重开面板不得继承旧忙态
    f_$('#holdLoadAnswersBtn').disabled = false;
    f_$('#holdPanelSave').disabled = false;
    f_$('#holdCopyQuestionsBtn').onclick = () => {
      const fields = [...f_$('#holdQuestions').querySelectorAll('.hold-q')];
      const questions = d.questions.map((question, index) => {
        const field = fields[index];
        return f_questionCopySection(question, field.querySelector('[data-hq]').value, field.querySelector('[data-hq-note]').value);
      });
      // REQ-20261207-003：决策面板复制在原固定格式末尾追加「直接写入问题文件」指令（问题文件绝对
      // 路径与书写格式，SPEC-01 / SPEC-02）——Agent 把答复写进 hold-answers.md、人工在面板点
      // 「加载答案」读取；原格式内容与取值口径不变。
      const tail = d.answerFile ? [
        '请把每个问题的答复直接写入问题文件（Agent 直接写入，无需人工抄回面板；整份覆盖，只写当前这批问题）：',
        `问题文件（绝对路径）：${d.answerFile}`,
        // BUG-20261222-009：行内写明两栏字数上限（答复 ≤2000 / 补充说明 ≤200，与 hold-store 保存
        // 校验同口径）并引导较长内容写在「答复」行——Agent 把决策细节写进只有 200 字的补充说明栏
        // 是本 Bug 的直接成因；保持单行、保持本行为提示词全文最后一行（REQ-20261207-003 SC-02 契约不变）。
        '书写格式：每题一节，以「## 问题ID」为标题，其下「答复：」一行（≤2000 字），必要时加「补充说明：」一行（≤200 字）；较长的决策内容写在「答复」行，不要写进补充说明。',
      ].join('\n') : null;
      return f_copyPanelQuestions(f_$('#holdPanelTitle').textContent, d.reason, questions, tail);
    };
    // REQ-20261207-003 加载答案：读 hold-answers.md 回填各题输入框（动作实现在 holds 交互 action，View 只触发）
    f_$('#holdLoadAnswersBtn').onclick = () => f_applicationActions().holds.loadHoldAnswers(d);

    f_$('#holdFormMeta').textContent = `声明：${f_fmtTime(d.declaredAt)}（${d.declaredBy || '?'}）${d.reason ? ` · ${d.reason}` : ''} · 未答 ${d.unanswered}/${d.total}`;
    f_renderHoldProgress(d.unanswered, d.total);
    for (const ta of f_$('#holdQuestions').querySelectorAll('textarea[data-hold-grow]')) {
      f_holdAutoGrow(ta);
      ta.addEventListener('input', () => f_holdAutoGrow(ta));
    }

    // 聚焦首个未答复框（部分作答后直达缺项；全已答时退回第一个）
    const firstOpen = [...f_$('#holdQuestions').querySelectorAll('textarea[data-hq]')].find((ta) => !ta.value.trim());
    (firstOpen || f_$('#holdQuestions textarea'))?.focus();
}
function f_collectHoldAnswers() {
  const inputs = [...f_$('#holdQuestions').querySelectorAll('textarea[data-hq]')].map(ta => ({
    q: ta.dataset.hq, text: ta.value,
    note: f_$(`#holdQuestions [data-hq-note="${ta.dataset.hq}"]`)?.value || ''
  }));
  return window.ATBActions.holds.normalizeHoldAnswers(inputs);
}
function f_setHoldSaveBusy(on) { const btn = f_$('#holdPanelSave'); btn.disabled = on; btn.textContent = on ? '保存中…' : '保存决策'; }



// REQ-20261107-001：测试用例页签上方已有页签名与条目标题，test-cases.md 文档自带的第一个
// 一级标题与之重复——渲染前剥除（仅当其位于正文最前；文档其余标题不受影响，无一级标题不动）。
function f_stripCasesDocTitle(content) {
  return String(content ?? '').replace(/^(?:[ \t]*\n)*#[ \t]+\S[^\n]*\n?/, '');
}

// 剥除前缀的行数（BUG-20261204-009）：f_stripCasesDocTitle 只删头部（^ 锚定单次替换），
// 剥掉部分 = 原文头部长度差，行数按其中换行计；未剥除（原文即剥后文本）为 0。
function f_strippedLeadLineCount(rawContent, strippedContent) {
  if (rawContent === strippedContent) return 0;
  const removed = rawContent.slice(0, rawContent.length - strippedContent.length);
  return (removed.match(/\n/g) || []).length;
}

function f_renderItemDoc(content, name) {
    const rawContent = content;
    if (name === 'cases') content = f_stripCasesDocTitle(content);
    let html = f_renderMd(content);
    const view = f_$('#docView');
    if (view) view.innerHTML = f_renderMd(content);
    window.ATBDocView.linkupDocDemo({ state, toast: f_toast }, view, state.drawer.id); // BUG-20260908-021：接管相对 .html 演示链接（防站点根 404）
    window.ATBDocView.linkupDocImages({ state }, view, state.drawer.id); // REQ-20260909-009：接管相对截图引用（防站点根 404 + 点击放大）
    globalThis.ATBMdRich?.enhance(view);
    if (view) {
      if (name === 'licenses.md') f_decorateLicensesDoc(view); // REQ-20260909-015：开源许可警示在写缓存前处理，缓存回填自带标识
      f_annotateDocLines(view, content, f_strippedLeadLineCount(rawContent, content));
      // REQ-20261124-005：需求说明 / 设计文档的「待确认」高亮同样在写缓存前处理——缓存回填与
      // 页签复用直接携带高亮，读取失败 / 迟到响应不渲染过期内容（装载竞争由 docSeq 既有口径兜住）
      if (name === 'README.md' || name === 'design.md') f_decorateDocPending(view, content);
      html = view.innerHTML;
    }
    if (name === 'cases') {
      // REQ-20261107-001：测试用例页签渲染后增强 code-ref 引用块（服务端按当前项目根解析方法源码；
      // 不写文档缓存——每次激活重新渲染重新读取，代码移位后仍定位当前方法）
      globalThis.ATBCaseRef?.enhance(view, {
        project: state.project, itemId: state.drawer.id,
        source: window.ATBActions.app.wtDrawerSourceOf?.(state.drawer.id),
      });
      return;
    }
    f_applicationActions().app.cacheDrawerDocument(name, html); // REQ-20260909-006：缓存渲染结果，页签再次激活不重复请求

}
function f_prepareEditRead() { f_$('#editSave').disabled = true; }
function f_fillEditForm(title, desc) { f_$('#eTitle').value = title; f_$('#eDesc').value = desc; f_$('#editSave').disabled = false; }
function f_editReadError(message) { f_$('#editErrorText').textContent = `读取描述失败：${message}`; f_$('#editRetry').focus(); }
function f_showDocPlaceholder() { f_$('#docView').innerHTML = '<p class="muted">选择上方文档查看</p>'; }

// REQ-20261125-005：工作区文档读取的两种错误态（SPEC-09 异常）——missing（工作区中未找到）
// 与 failed（读取失败），都带「重试」按钮；不拿看板目录的内容顶替。
function f_showDocState(kind, detail = '') {
  const view = f_$('#docView');
  if (!view) return;
  const text = kind === 'missing' ? '工作区中未找到' : '读取失败';
  // 重试按钮不带文字（aria-label 提供可访问名）：状态元素的文本内容须与提示文案精确一致
  // 重试按钮不含任何文本（图标走 CSS ::before，aria-label 提供可访问名）：状态元素的文本
  // 内容须与提示文案精确一致（界面测试按全文断言）
  view.innerHTML = `<div class="doc-state" data-doc-state="${kind}"><span>${text}</span>${detail ? `<span class="muted small">${f_esc(detail)}</span>` : ''}<button type="button" class="icon-btn wt-retry" data-retry aria-label="重试" title="重新读取工作区里的这份文档"></button></div>`;
  // 错误态元素由本函数动态创建（装配期绑定落空），重试在创建时自绑
  view.querySelector('[data-retry]')?.addEventListener('click', () => {
    window.ATBActions.items.reloadDrawerDoc?.();
  });
}

// REQ-20261107-003：界面演示内嵌三态视图（装载编排归 action，View 只渲染）。
// iframe 沙箱无 allow-same-origin / allow-top-navigation——演示脚本运行在不透明源，拿不到
// 看板页引用与跨框 DOM、无法导航看板页面；服务端 CSP frame-ancestors 'self' 双保险。
function f_showUiDemoLoading() {
  const view = f_$('#docView');
  if (!view) return;
  view.classList.remove('ui-demo-host');
  view.innerHTML = '<p class="muted" data-ui-demo-loading="1">正在加载界面演示…</p>';
}
function f_showUiDemoFrame(url) {
  const view = f_$('#docView');
  if (!view) return;
  view.classList.add('ui-demo-host');
  view.innerHTML = `<div class="ui-demo-embed" data-ui-demo-embed="1"><iframe class="ui-demo-frame" title="界面演示" src="${f_esc(url)}" sandbox="allow-scripts allow-forms allow-modals"></iframe></div>`;
}
// REQ-20261107-001：测试覆盖率页签自装载——报告（coverage-report.md）按 Markdown 预览渲染
//（复用文档页签渲染管线，含 md-rich 增强）或显示空态指引，头部「生成覆盖率报告」工具栏由
// case-ref 增强层挂载；不走文档缓存，重新生成后重读重渲染。restoreScroll 为抽屉重建前
// 滚动位置（renderDrawer 传入）：报告异步渲染，装载完成后恢复，重建不把视图拽回顶部。
// REQ-20261031-001：页签升级为「检视报告」两块——顶部为报告生成时间（dev-changes.md 的
// mtime，随关键代码变更块装载回填；未生成不显示），第一块关键代码变更（dev-changes.md，
// 基本信息「代码检视」按钮生成；按文档端点读取，未生成给空态指引），第二块测试用例覆盖率
//（先统计、后未覆盖行清单，沿用覆盖率报告展示；用户口径：两块换位，关键代码变更在上）。
// 两块平铺不折叠（用户口径去掉折叠显示），块头为一级标题行（h1 + 行内操作按钮）。
// REQ-20261124-004：两处展示同一份检视报告——「代码检视」页签与基本信息摘要区共用下面这条
// 「读报告 → 画两块」的管线，只差容器标记：页签用 data-report-*（既有定位不变），摘要区用
// data-summary-*，互不复用，页签既有用例的全局定位不会命中两个元素。
const f_REPORT_MARKS = { meta: 'data-report-meta', block: 'data-report-block', unreadable: 'data-report-unreadable', changesHost: 'data-report-changes-host', runsHost: 'data-report-runs-host', tips: 'data-report-tips', copy: 'data-copy-uncovered', viewUncovered: 'data-view-uncovered' };
const f_SUMMARY_MARKS = { meta: 'data-summary-meta', block: 'data-summary-block', unreadable: 'data-summary-unreadable', changesHost: 'data-summary-changes', runsHost: 'data-summary-runs', tips: 'data-summary-tips', copy: 'data-summary-copy', viewUncovered: 'data-summary-view-uncovered' };

// 私有：覆盖率报告的展示层渲染（页签与摘要区逐行一致——同一函数）。只做展示层转换，md 工件不改。
// REQ-20261211-008 用例执行情况状态行（私有，纯函数）：解析覆盖率报告原文的「用例统计」节，
// 产出一条执行结论，供覆盖率块正文最上方显示。state：'ok' = 通过 ≥ 1 且失败 / 取消为 0 且无
// 登记用例缺席注记（跳过只附注、不阻断 OK）；'issues' = 存在失败 / 取消 / 缺席，按出现顺序
// 拼段并以「通过 N」收尾；'unknown' = 用例总数为 0（没有可判定的登记用例）或统计节解析不到，
// 此时调用方不显示状态行、不用 OK 冒充。统计节格式由 case-coverage.mjs 的 f_reportText 落盘
// 确定（取消 / 跳过行仅非零时出现；缺席注记为「登记用例未在运行输出中匹配到结果行」开头的
// 普通段落，名单在句末「。」前，超 5 例以「等 N 例」收尾）；旧格式 / 手写报告解析不到按
// unknown 处理，不阻塞覆盖率块其余内容渲染。
function f_caseRunStatusOf(reportText) {
  const whole = String(reportText || '');
  const head = /^## 用例统计\s*$/m.exec(whole);
  if (!head) return { state: 'unknown' };
  const rest = whole.slice(head.index + head[0].length);
  const next = /^\s*## /m.exec(rest);
  const section = next ? rest.slice(0, next.index) : rest;
  const f_num = (label) => {
    const m = new RegExp(`^- ${label}：(\\d+)\\s*$`, 'm').exec(section);
    return m ? Number(m[1]) : null;
  };
  const total = f_num('用例总数');
  const pass = f_num('通过');
  const fail = f_num('失败');
  if (total == null || total <= 0 || pass == null || fail == null) return { state: 'unknown' };
  const cancelled = f_num('取消') ?? 0;
  const skipped = f_num('跳过') ?? 0;
  // 缺席数从注记名单解析：以「等 N 例」收尾直接取数，否则按顿号分段计数；解析不出（格式
  // 不合既定格式）不硬猜，按 unknown 处理，宁可少显示结论也不用错数字。
  const absentLine = /^登记用例未在运行输出中匹配到结果行.*：(.+?)。\s*$/m.exec(section);
  let absent = 0;
  if (absentLine) {
    const bySuffix = /等 (\d+) 例$/.exec(absentLine[1]);
    const names = absentLine[1].replace(/等 \d+ 例$/, '').trim();
    const count = bySuffix ? Number(bySuffix[1]) : (names ? names.split('、').length : 0);
    if (!count) return { state: 'unknown' };
    absent = count;
  }
  if (pass >= 1 && !fail && !cancelled && !absent) {
    return { state: 'ok', text: `用例执行情况：OK（通过 ${pass}${skipped ? ` · 跳过 ${skipped}` : ''}）` };
  }
  const segs = [];
  if (fail) segs.push(`失败 ${fail}`);
  if (cancelled) segs.push(`取消 ${cancelled}`);
  if (absent) segs.push(`缺席 ${absent} 例`);
  segs.push(`通过 ${pass}`);
  return { state: 'issues', text: `用例执行情况：${segs.join(' · ')}` };
}

function f_renderCoverageMarkdown(root, marks, restoreScroll, target, text) {
  target.innerHTML = f_renderMd(text);
  // REQ-20261211-008 用例执行情况状态行（用户口径）：覆盖率块正文最上方、统计行之前给一条
  // 一句话结论——全通过（可有跳过）显示 OK，有失败 / 取消 / 缺席按段如实显示；统计数据取
  // 不到时不插行、不用 OK 冒充。独立结论段（report-exec-line 标记，非列表折叠的 report-line，
  // 二级标题同样被移除后它就是正文首段），md 工件不动。
  const runStatus = f_caseRunStatusOf(text);
  if (runStatus.state !== 'unknown') {
    const line = document.createElement('p');
    line.className = 'report-exec-line';
    line.textContent = runStatus.text;
    target.prepend(line);
  }
  // 二级标题「用例统计」「覆盖率」不在页签展示（用户口径）：块标题已表意、统计项自带
  // 标签。仅展示层去掉——md 工件保留这两个标题以自成文档（文字与 case-coverage.mjs 的
  // f_reportText 小节名一致）；「标准错误输出」标题保留。
  for (const h of target.querySelectorAll('h2')) {
    if (/^(用例统计|覆盖率)$/.test(h.textContent.trim())) h.remove();
  }
  // 列表改为普通行（用户口径）：报告里的无序列表不按列表渲染——各项去掉「：」后以「 · 」
  // 连成一行（用例统计一行、本单新增行覆盖一行）。仅展示层转换，md 工件保留列表。
  for (const ul of target.querySelectorAll('ul')) {
    const line = document.createElement('p');
    line.className = 'report-line';
    line.textContent = [...ul.querySelectorAll(':scope > li')]
      .map((li) => li.textContent.trim().replace(/：\s*/, ' '))
      .join(' · ');
    ul.replaceWith(line);
  }
  globalThis.ATBMdRich?.enhance(target);
  // 摘要区在基本信息里：报告自带的小节标题不能再用 h1～h6——抽屉标题定位（#drawer h2）会被
  // 报告里的「标准错误输出」等标题撞上。文字不变，只换成普通块并沿用页签同款样式。
  if (marks !== f_REPORT_MARKS) f_demoteHeadings(target);
  f_mountUncoveredViewer(root, text, marks);
  const scroller = root.closest('.drawer-body');
  if (scroller && restoreScroll) scroller.scrollTop = restoreScroll;
}

// 私有：把容器内的标题元素换成带同款类名的 div（md-h1～md-h6），文字与内部结构不变。
function f_demoteHeadings(container) {
  for (const h of container.querySelectorAll('h1,h2,h3,h4,h5,h6')) {
    const block = document.createElement('div');
    block.className = `md-head md-h${h.tagName[1]}`;
    block.innerHTML = h.innerHTML;
    h.replaceWith(block);
  }
}

// 私有：往 root 里画检视报告两块（生成时间、关键代码变更、测试用例覆盖率）并装载。
// 页签与摘要区都调它；marks 决定属性标记，onEmpty 是「尚未生成检视报告」时的空态回调。
function f_renderReportBlocks(root, marks, restoreScroll, onEmpty) {
  root.innerHTML = `
    <p class="report-meta muted" ${marks.meta}></p>
    <section class="report-block" ${marks.block}="changes">
      <div class="block-head"><h1>关键代码变更</h1></div>
      <div class="block-body" ${marks.changesHost}><p class="muted" data-dev-changes-loading="1">正在加载关键代码变更…</p></div>
    </section>
    <section class="report-block" ${marks.block}="runs">
      <div class="block-head"><h1>测试用例覆盖率</h1><div class="block-actions"><button type="button" class="btn small" ${marks.copy} title="复制全部未覆盖文件及行号">复制</button></div></div>
      <div class="block-body" ${marks.runsHost}></div>
    </section>`;
  const runsHost = root.querySelector(`[${marks.runsHost}]`);
  globalThis.ATBCaseRef?.enhanceCoverage(runsHost, {
    project: state.project,
    item: state.drawer.id,
    restoreScroll,
    renderMarkdown: (target, text) => f_renderCoverageMarkdown(root, marks, restoreScroll, target, text),
  });
  // 「复制」按钮（用户口径）：解析覆盖率表的「文件 | 未覆盖行」两列行，拼「路径: 行号」清单。
  // BUG-20261126-009：复制内容供粘贴给 Agent，清单前带上点击当时所看条目的编号、标题和一句
  // 「未覆盖行」说明；条目信息在点击时读 state.drawer（抽屉切换条目会重建），三部分拼成一份
  // 文本只写一次，主路径、execCommand 回退与失败重试写入的内容一致。
  root.querySelector(`[${marks.copy}]`)?.addEventListener('click', async () => {
    const rows = [...root.querySelectorAll(`[${marks.block}="runs"] pre`)]
      .flatMap((pre) => pre.textContent.split('\n'))
      .filter((l) => l.includes('|'))
      .map((l) => l.split('|').map((c) => c.trim()))
      // REQ-20261218-006：只认两列的未覆盖清单行——覆盖率表原文（五列）随报告保留后，
      // 其行不属本单口径的未覆盖清单，不进复制
      .filter((cells) => cells.length === 2 && /^#\s+\S/.test(cells[0]) && cells[0] !== '# file' && /\d/.test(cells[cells.length - 1]) && !/^-+$/.test(cells[cells.length - 1]));
    if (!rows.length) {
      f_toast('无未覆盖行可复制', true);
      return;
    }
    const list = rows.map((cells) => `${cells[0].replace(/^#\s+/, '')}: ${cells[cells.length - 1]}`).join('\n');
    const item = state.drawer.item;
    const head = item?.title ? `${state.drawer.id} ${item.title}` : state.drawer.id;
    const ok = await f_copyPlain(`${head}\n以下是本条目新增代码中测试未覆盖的行（文件: 行号）：\n${list}`);
    f_toast(ok ? `已复制 ${rows.length} 个文件的未覆盖行，可粘贴给 Agent 进一步处理` : '复制失败', !ok);
  });
  f_loadDevChangesPane(root.querySelector(`[${marks.changesHost}]`), root, marks, restoreScroll, onEmpty);
}

// 滚动位置（renderDrawer 传入）：报告异步渲染，装载完成后恢复，重建不把视图拽回顶部。
// REQ-20261031-001：页签升级为「检视报告」两块——顶部为报告生成时间（dev-changes.md 的
// mtime，随关键代码变更块装载回填；未生成不显示），第一块关键代码变更（dev-changes.md，
// 基本信息「代码检视」按钮生成；按文档端点读取，未生成给空态指引），第二块测试用例覆盖率
//（先统计、后未覆盖行清单，沿用覆盖率报告展示；用户口径：两块换位，关键代码变更在上）。
// 两块平铺不折叠（用户口径去掉折叠显示），块头为一级标题行（h1 + 行内操作按钮）。
function f_renderCoveragePane(restoreScroll = 0) {
  const view = f_$('#docView');
  if (!view) return;
  f_renderReportBlocks(view, f_REPORT_MARKS, restoreScroll, null);
}

// ---------- REQ-20261124-006 未覆盖源码查看 ----------
// 检视报告「测试用例覆盖率」块新增「查看代码」入口：点开后在只读弹层里左列报告列出的
// 未覆盖文件与行号区间，右列展示当前工作区源码（真实行号、未覆盖行高亮、前后上下文）。
// 源码经既有只读接口 /api/fs/file 读取——服务端 f_resolveSafeFsPath 已做相对路径校验与
// realpath 符号链接防穿越，本侧不重复实现读取逻辑；查看为纯只读，不改报告、源码与条目
// 状态。当前工作区源码可能与报告生成时不同，弹层注明源码来源。

// 私有：解析覆盖率报告「# 文件 | 未覆盖行」清单行——过滤口径与「复制」按钮一致
//（表头 # file 行、# + 纯占位分隔行、无数字或纯横线的行号列不计）；行号区间按真实报告
// 生成格式（空格连接）与测试/手写格式（逗号连接）都能解析。只认恰好两列的行——覆盖率表
// 原文（REQ-20261218-006 SPEC-01 起随报告保留，含起止标记）是「文件 | 行% | 分支% | 函数% |
// 未覆盖行」五列形态，不属未覆盖清单，不进解析（避免范围外文件混进查看代码 / 复制清单）。
function f_parseUncoveredRows(reportText) {
  const rows = [];
  for (const line of String(reportText || '').split('\n')) {
    if (!line.includes('|')) continue;
    const cells = line.split('|').map((c) => c.trim());
    if (cells.length !== 2 || !/^#\s+\S/.test(cells[0]) || cells[0] === '# file') continue;
    const ranges = cells[cells.length - 1];
    if (!/\d/.test(ranges) || /^-+$/.test(ranges)) continue;
    rows.push({ file: cells[0].replace(/^#\s+/, ''), ranges });
  }
  return rows;
}

// 私有：行号清单解析——「2, 4-5」「2 4-5」→ [{start,end}]；无法解析的片段跳过，
// 倒写区间（5-4）归一为升序。
function f_parseUncoveredRanges(rangesText) {
  const out = [];
  for (const part of String(rangesText || '').split(/[\s,，]+/)) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(part);
    if (!m) continue;
    const start = Number(m[1]);
    const end = m[2] != null ? Number(m[2]) : start;
    out.push({ start: Math.min(start, end), end: Math.max(start, end) });
  }
  return out;
}

// 私有：在覆盖率块头按钮组挂「查看代码」入口——报告解析出未覆盖行才挂（无未覆盖行沿用
// 现有空态，不提供无效入口）；重复装载同一头部时跳过。入口挂进 .block-actions 按钮组
//（BUG-20261127-003）：块头 space-between 只有「标题 + 按钮组」两个子项，追加按钮直接
// 放块头会把既有按钮顶到水平中部，成组才能整体贴右缘。
function f_mountUncoveredViewer(view, reportText, marks = f_REPORT_MARKS) {
  const rows = f_parseUncoveredRows(reportText);
  const hasEntries = rows.some((row) => f_parseUncoveredRanges(row.ranges).length);
  if (!hasEntries) return;
  const head = view.querySelector(`[${marks.block}="runs"] .block-head`);
  if (!head || head.querySelector(`[${marks.viewUncovered}]`)) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn small';
  btn.setAttribute(marks.viewUncovered, '1');
  btn.title = '查看未覆盖行的当前工作区源码';
  btn.textContent = '查看代码';
  btn.addEventListener('click', () => f_openUncoveredSourceDialog(rows));
  const actions = head.querySelector('.block-actions') ?? head;
  actions.appendChild(btn);
}

// 私有：未覆盖源码只读弹层——左列文件与区间按钮（文件按钮选首个区间），右列源码视图。
// 竞态口径：每次选择取递增序号，迟到响应（选择已切换）与关闭后的响应一律丢弃，不回填
// 弹层。上下文固定取目标前后各 5 行（短文件显示到边界），只有报告列出的未覆盖行带
// data-uncovered-line 标记与高亮，上下文行不标。源码以纯文本节点渲染，不做 HTML 注入。
function f_openUncoveredSourceDialog(rows) {
  const entries = [];
  const groups = rows.map((row, gi) => {
    const ranges = f_parseUncoveredRanges(row.ranges);
    const first = entries.length;
    for (const r of ranges) entries.push({ file: row.file, start: r.start, end: r.end, row: gi });
    return { file: row.file, ranges, first };
  });
  if (!entries.length) return;
  const overlay = document.createElement('div');
  overlay.className = 'modal-wrap uncovered-src-wrap';
  overlay.innerHTML = '<div class="modal uncovered-src" role="dialog" aria-modal="true" aria-label="查看未覆盖源码">'
    + '<div class="uncovered-src-head"><span class="uncovered-src-title">查看未覆盖源码</span>'
    + '<button type="button" class="icon-btn close" title="关闭" aria-label="关闭">✕</button></div>'
    + '<div class="uncovered-src-meta"><span>当前工作区源码，可能与报告生成时不同</span>'
    + '</div>'
    + '<div class="uncovered-src-split"><div class="uncovered-src-list" data-us-list></div>'
    + '<div class="uncovered-src-code" data-us-code></div></div></div>';
  let closed = false;
  let seq = 0;
  const codeHost = overlay.querySelector('[data-us-code]');
  const listHost = overlay.querySelector('[data-us-list]');
  const fileButtons = [];
  const rangeButtons = [];
  for (let gi = 0; gi < groups.length; gi += 1) {
    const group = groups[gi];
    const fileBtn = document.createElement('button');
    fileBtn.type = 'button';
    fileBtn.className = 'uncovered-src-file';
    fileBtn.textContent = group.file;
    fileBtn.addEventListener('click', () => f_select(group.first));
    listHost.appendChild(fileBtn);
    fileButtons.push(fileBtn);
    const rangeWrap = document.createElement('div');
    rangeWrap.className = 'uncovered-src-ranges';
    group.ranges.forEach((r, ri) => {
      const idx = group.first + ri;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'uncovered-src-range';
      b.textContent = r.start === r.end ? String(r.start) : `${r.start}-${r.end}`;
      b.addEventListener('click', () => f_select(idx));
      rangeWrap.appendChild(b);
      rangeButtons[idx] = b;
    });
    listHost.appendChild(rangeWrap);
  }
  const f_markActive = (idx) => {
    const row = entries[idx]?.row;
    fileButtons.forEach((b, gi) => b.classList.toggle('active', gi === row));
    rangeButtons.forEach((b, i) => b.classList.toggle('active', i === idx));
  };
  const f_closeDialog = () => { closed = true; overlay.remove(); };
  overlay.querySelector('.close').addEventListener('click', f_closeDialog);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) f_closeDialog(); });
  // 私有：展示读取中反馈（关闭 / 切换后本元素随整体替换，不需要单独取消请求）。
  const f_loading = () => {
    const p = document.createElement('p');
    p.className = 'muted uncovered-src-loading';
    p.textContent = '读取中…';
    return p;
  };
  // 私有：读取失败反馈——说明原因并提供重试（重试同位置重新读取，服务端仍走真实读取）。
  const f_error = (message, idx) => {
    const box = document.createElement('div');
    box.className = 'uncovered-src-state';
    const msg = document.createElement('p');
    msg.className = 'uncovered-src-error';
    msg.textContent = `无法读取源码：${message}`;
    box.appendChild(msg);
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'btn small';
    retry.textContent = '重试';
    retry.addEventListener('click', () => f_select(idx));
    box.appendChild(retry);
    codeHost.replaceChildren(box);
  };
  // 私有：源码视图——行号越界（报告生成后文件变短）说明无法定位，不拿现有行冒充；
  // 正常时渲染 from..to 行，未覆盖行带 data-uncovered-line 标记。
  const f_code = (content, entry) => {
    const lines = content.split('\n');
    if (lines.length > 1 && lines.at(-1) === '') lines.pop(); // 末尾换行不计一行
    const box = document.createElement('div');
    box.className = 'uncovered-src-state';
    if (entry.start > lines.length || entry.end > lines.length) {
      const shown = entry.start === entry.end ? String(entry.start) : `${entry.start}-${entry.end}`;
      const msg = document.createElement('p');
      msg.className = 'uncovered-src-error';
      msg.textContent = `行号 ${shown} 超出当前文件范围（共 ${lines.length} 行），无法定位`;
      box.appendChild(msg);
      codeHost.replaceChildren(box);
      return;
    }
    const code = document.createElement('pre');
    code.className = 'uncovered-src-code-view'; // pre 子树是源码内容本体：翻译层按既有跳过口径整块豁免，源码也不作 HTML 渲染
    const from = Math.max(1, entry.start - 5);
    const to = Math.min(lines.length, entry.end + 5);
    for (let n = from; n <= to; n += 1) {
      const hit = n >= entry.start && n <= entry.end;
      const line = document.createElement('span');
      line.className = hit ? 'uncovered-src-line is-hit' : 'uncovered-src-line';
      if (hit) line.setAttribute('data-uncovered-line', String(n));
      const ln = document.createElement('span');
      ln.className = 'uncovered-src-ln';
      ln.textContent = String(n);
      const tx = document.createElement('span');
      tx.className = 'uncovered-src-text';
      tx.textContent = lines[n - 1];
      line.append(ln, tx);
      code.appendChild(line);
    }
    codeHost.replaceChildren(code);
  };
  // 私有：选择一处未覆盖位置——序号失效或弹层已关闭的响应不回填（迟到响应丢弃）。
  async function f_select(idx) {
    if (closed) return;
    const mine = seq + 1;
    seq = mine;
    const entry = entries[idx];
    if (!entry) return;
    f_markActive(idx);
    codeHost.replaceChildren(f_loading());
    let r = null;
    let body = {};
    try {
      const q = new URLSearchParams({ path: entry.file, project: state.project || '' });
      r = await fetch(`/api/fs/file?${q}`, { cache: 'no-store' });
      try { body = await r.json(); } catch { body = {}; } // 显式预期失败：响应非 JSON 时保持空对象走状态码分支
    } catch (e) {
      if (!closed && mine === seq) f_error(e?.message ? String(e.message) : String(e), idx);
      return;
    }
    if (closed || mine !== seq) return;
    if (!r.ok) {
      f_error(body?.error ? String(body.error) : `${r.status} ${r.statusText}`, idx);
      return;
    }
    f_code(typeof body?.content === 'string' ? body.content : '', entry);
  }
  document.body.appendChild(overlay);
  f_select(0);
}

// REQ-20261031-001：开发代码变更块装载——读 dev-changes.md，解析末尾 dev-changes-json 围栏，
// 渲染聚合摘要行（分类 · 数量 + 「详情」弹提示框展示变更内容）；未生成给空态指引。
// restoreScroll：两块异步渲染存在时序差；本块位于上方，其高度会影响下方覆盖率块的滚动
// 位置，故本块渲染落定后再做一次抽屉保位。
async function f_loadDevChangesPane(host, root, marks, restoreScroll = 0, onEmpty = null) {
  if (!host) return;
  const q = new URLSearchParams({ project: state.project || '' });
  let content = null;
  let mtime = null;
  try {
    const r = await fetch(`/api/item/${encodeURIComponent(state.drawer.id)}/doc/dev-changes.md?${q}`, { cache: 'no-store' });
    if (r.ok) {
      const body = await r.json().catch(() => ({}));
      content = typeof body.content === 'string' ? body.content : null;
      mtime = typeof body.mtime === 'string' ? body.mtime : null;
    }
  } catch (error) {
    content = null; // 显式预期失败：读取异常按未生成处理，页面回退到空态指引
  }
  if (!host.isConnected) return;
  // 顶部生成时间行（用户口径）：报告工件每次生成重写，mtime 即最近一次检视生成时刻
  const metaHost = root.querySelector(`[${marks.meta}]`);
  if (metaHost) metaHost.textContent = mtime ? `检视报告生成时间：${f_fmtTime(mtime)}` : '';
  const fence = content == null ? null : /```dev-changes-json[ \t]*\n([\s\S]*?)```/.exec(content);
  let payload = null;
  if (fence) { try { payload = JSON.parse(fence[1]); } catch (error) { payload = null; } }
  if (!payload) {
    // 未生成：页签给空态指引；摘要区（传 onEmpty）改画「尚未生成代码检视报告」+ 生成入口
    if (onEmpty) {
      onEmpty();
      return;
    }
    host.innerHTML = '<p class="muted" data-dev-changes-empty="1">尚未生成开发代码变更，点击基本信息「代码检视」按钮生成。</p>';
  } else {
    const f_cat = (label, count, lines, groups = null, notice = '') => ({ label, count, lines: lines.filter(Boolean), groups, notice });
    // 私有：按位置的差异块 → dv 行（REQ-20261125-002）——块序即文件序，块内旧行紧邻新行
    //（先减后加），上下文行为灰注；截断余量在末尾给省略提示。旧围栏无 hunks 字段沿用原
    // 清单顺序（先全部新增、后全部删除），等用户重新生成报告。
    const f_hunkRows = (hunks, lines) => [
      ...hunks.flatMap((h) => h.rows.map((r) => ({ kind: r.k === 'ctx' ? 'note' : r.k, text: r.t }))),
      ...(lines.addedOmitted ? [{ kind: 'note', text: `…（新增另有 ${lines.addedOmitted} 行省略）` }] : []),
      ...(lines.removedOmitted ? [{ kind: 'note', text: `…（移除另有 ${lines.removedOmitted} 行省略）` }] : []),
    ];
    // 私有：测试用例变更左右两栏条目（同配置弹层）——左栏按文件净状态三组（A/M/D）列测试
    // 文件（次文本为彩色用例计数 +N −M，零计数行标注「标题无变化·实现有变更」——代码有变更
    // 的测试文件一律入统计，用户口径），右栏为选中文件的全量代码变更点（行级 diff：+ 绿 /
    // − 红 / 截断省略，用户口径），旧围栏无 lines 字段回退用例标题行；无行变更时给
    // 「实现有变更」空态注；旧围栏无 status 按修改归组。
    // byBaseline（BUG-20261124-001）：报告带可用开发开始基线时，用例计数换成「新增 / 修改 /
    // 删除 / 未改」四项，右栏按区域分框（REQ-20261125-002）：区域一「用例明细」只放用例级
    // 状态标签行（修改 = 标题未变而实现有改）与用例外代码有变更的提示；区域二「代码变更
    //（相对 AI 开发开始）」只放按文件内位置的逐行代码差异；无法按用例区分的文件（解析失败）
    // 如实标注。
    const f_testsSplit = (list, byBaseline) => ({
      titles: { A: '新增', M: '修改', D: '删除' },
      collapsed: ['A'], // 新增用例无需特意检视，默认折叠；修改/删除（可能放宽断言/删用例）保持展开
      items: list.map((t) => {
        // 双计数（用户口径）：用例条数（橙，本分类语义）+ 代码行数（绿/红，与右栏 diff 对齐）；
        // 旧围栏无 lines 字段时仅用例计数
        const lineCounts = t.lines
          ? ` · 行 <span class="case-tips-cadd">+${t.lines.added.length + t.lines.addedOmitted}</span> <span class="case-tips-cdel">−${t.lines.removed.length + t.lines.removedOmitted}</span>`
          : '';
        const modified = byBaseline ? (t.modified || []) : [];
        const unchanged = byBaseline ? (t.unchanged || []) : [];
        const caseChanged = t.added.length || t.removed.length || modified.length;
        const caseCounts = byBaseline
          ? `用例 新增 ${t.added.length} · 修改 ${modified.length} · 删除 ${t.removed.length} · 未改 ${unchanged.length}`
          : `用例 +${t.added.length} −${t.removed.length}`;
        const counts = `（<span class="case-tips-count mid">${caseCounts}</span>${lineCounts}）`;
        const diffRows = t.lines
          ? (t.lines.hunks ? f_hunkRows(t.lines.hunks, t.lines) : [
            ...t.lines.added.map((l) => ({ kind: 'add', text: l })),
            ...t.lines.removed.map((l) => ({ kind: 'del', text: l })),
            ...(t.lines.addedOmitted ? [{ kind: 'note', text: `…（新增另有 ${t.lines.addedOmitted} 行省略）` }] : []),
            ...(t.lines.removedOmitted ? [{ kind: 'note', text: `…（移除另有 ${t.lines.removedOmitted} 行省略）` }] : []),
          ])
          : [];
        // 区域一「用例明细」：四种用例状态统一为带标签的灰注行（不画成代码增删行），只要
        // 用例之外的代码有变更就在此框提示（用例同改时给短提示，用例未动时沿用完整提示）
        const caseRows = !byBaseline ? null : [
          ...(t.unknown
            ? [{ kind: 'note', text: '无法按用例区分：文件解析失败，未计入用例计数' }]
            : [
              ...modified.map((n) => ({ kind: 'note', text: `修改：${n}（标题未变）` })),
              ...t.added.map((n) => ({ kind: 'note', text: `新增：${n}` })),
              ...t.removed.map((n) => ({ kind: 'note', text: `删除：${n}` })),
              ...unchanged.map((n) => ({ kind: 'note', text: `未改：${n}` })),
              ...(t.harness ? [{ kind: 'note', text: caseChanged ? '用例外代码有变更' : '用例正文未变，用例外代码（导入 / 辅助函数 / 装配）有变更' }] : []),
            ]),
        ];
        // 区域二「代码变更（相对 AI 开发开始）」：只放逐行代码差异，按位置成块显示
        const codeRows = t.lines && (t.lines.added.length || t.lines.removed.length || t.lines.addedOmitted || t.lines.removedOmitted)
          ? [{
            title: '代码变更（相对 AI 开发开始）',
            countsHtml: `行 <span class="case-tips-cadd">+${t.lines.added.length + t.lines.addedOmitted}</span> <span class="case-tips-cdel">−${t.lines.removed.length + t.lines.removedOmitted}</span>`,
            rows: diffRows,
          }]
          : [];
        const regions = !byBaseline ? null : [
          ...(caseRows.length ? [{ title: '用例明细', rows: caseRows }] : []),
          ...codeRows,
        ];
        const rows = regions ? regions.flatMap((rg) => rg.rows) : (t.lines ? diffRows : [
          ...t.added.map((n) => ({ kind: 'add', text: n })),
          ...t.removed.map((n) => ({ kind: 'del', text: n })),
        ]);
        const note = !byBaseline
          ? (t.added.length || t.removed.length ? '' : ' 标题无变化·实现有变更')
          : (t.unknown ? ' 无法按用例区分' : (caseChanged ? '' : ' 用例正文未变，用例外代码有变更'));
        return {
          label: t.path,
          status: t.status || 'M',
          subHtml: `${counts}${note ? `<span class="muted">${note}</span>` : ''}`,
          rows,
          regions,
          emptyNote: byBaseline ? '（无用例增删改）' : ((t.status || 'M') === 'M' ? '（用例标题无变化，实现有变更）' : '（无用例标题变更，实现有变更）'),
          copyTitle: `【测试用例变更】${t.path}（${caseCounts}${t.lines ? ` · 行 +${t.lines.added.length + t.lines.addedOmitted} −${t.lines.removed.length + t.lines.removedOmitted}` : ''}）`,
          // 复制（REQ-20261125-002）：按界面顺序各区域先给区域标题行，再给该区域正文；
          // 代码差异的文字顺序与界面一致（旧行紧邻新行）；旧口径条目沿用单一行清单
          copyLines: (regions
            ? regions.flatMap((rg) => [`【${rg.title}】`, ...rg.rows.map(f_copyLineOf)])
            : rows.map(f_copyLineOf)),
        };
      }),
    });
    // 私有：测试用例变更详情弹层顶部说明（BUG-20261124-001）。BUG-20261202-033：四行摘要统一
    // 模板后，行上不再追加用例总数与 AI 开发后变更等口径段，弹层顶部也不再显示基线缺失的口径
    // 说明；只在基线可用但有文件无法按用例区分时提示未计数。REQ-20261208-004：新报告载荷不再
    // 有 testBaseline 与 unknownFiles，本说明只剩渲染历史旧报告时可能命中。每段独立成节点。
    const f_testsNotices = (payload) => {
      const base = payload.testBaseline;
      if (!base || base.state !== 'ok') return [];
      return payload.testCases && payload.testCases.unknownFiles
        ? [`另有 ${payload.testCases.unknownFiles} 个文件无法按用例区分（文件解析失败），未计入用例计数`]
        : [];
    };
    // 私有：公开接口变更左右两栏（同配置弹层，用户口径）——左栏按文件净状态三组列文件
    //（次文本为彩色接口计数 新增 N 绿 · 修改 M 橙 · 删除 K 红），右栏为选中文件的接口明细
    // dv 行：新增 + 绿 / 删除 − 红 / 修改 ± 灰注；⚠ 徽标按动作 × 入口定义（external）判定——
    // 新增不在入口集合 → 非外部接口定义；修改/删除在入口集合 → 外部接口变更（影响调用方）；
    // 入口外删除不入右栏。旧围栏无 external 字段视为在入口集合（新增不误报）。
    const f_apiSplit = (list) => ({
      titles: { A: '新增', M: '修改', D: '删除' },
      items: list.map((x) => {
        const added = x.added || [], changed = x.changed || [], removed = x.external === false ? [] : x.removed;
        const rows = [
          ...added.map((n) => ({ kind: 'add', text: n, flag: x.external === false ? '非外部接口定义' : '' })),
          ...changed.map((n) => ({ kind: 'note', text: n, flag: x.external !== false ? '外部接口变更' : '' })),
          ...removed.map((n) => ({ kind: 'del', text: n, flag: '外部接口变更' })),
        ];
        return {
          label: x.path,
          status: x.status || 'M',
          subHtml: `（<span class="case-tips-cadd">新增 ${added.length}</span> · <span class="case-tips-count mid">修改 ${changed.length}</span> · <span class="case-tips-cdel">删除 ${removed.length}</span>）`,
          rows,
          emptyNote: '（无接口变更明细）',
          copyTitle: `【公开接口变更】${x.path}（新增 ${added.length} · 修改 ${changed.length} · 删除 ${removed.length}）`,
          copyLines: rows.map((r) => `${r.kind === 'add' ? '+' : r.kind === 'del' ? '−' : '±'} ${r.text}${r.flag ? ` ⚠ ${r.flag}` : ''}`),
        };
      }),
    });
    const f_apiCount = (list, key) => list.reduce((s, x) => s + (x[key] || []).length, 0);
    const f_apiDelCount = (list) => list.reduce((s, x) => s + (x.external === false ? 0 : x.removed.length), 0);
    // 汇总警示：入口外新增 + 入口内修改/删除两段分列，均非零才成句
    const f_apiNotice = (list) => {
      const addedOut = list.reduce((s, x) => s + (x.external === false ? x.added.length : 0), 0);
      const touchedIn = list.reduce((s, x) => s + (x.external === false ? 0 : (x.changed || []).length + x.removed.length), 0);
      const parts = [];
      if (addedOut) parts.push(`${addedOut} 个新增接口不在外部接口定义中`);
      if (touchedIn) parts.push(`${touchedIn} 处修改/删除为外部接口变更（影响调用方）`);
      return parts.length ? `其中 ${parts.join('，')}，建议评审关注接口归属与调用方影响` : '';
    };
    // 私有：左右两栏弹层条目构造——配置变更（文件 × 行级增删；package.json 依赖明细并入为
    // 特殊项，用户口径：依赖变更合并到配置变更）：split 结构 { titles（A/M/D 组名）, items
    //（label 主文本 / subHtml 次文本 HTML / status / rows 右栏 dv 行 / emptyNote 空态注 /
    // copyTitle + copyLines 单项复制纯文本） }。
    // 旧报告 / 手写报告缺 deps 字段时按「无依赖变更」处理，不让摘要区与页签整块渲染失败
    const f_depsItem = (deps = {}) => ((deps.added || []).length || (deps.changed || []).length || (deps.removed || []).length ? {
      label: 'package.json',
      status: 'M',
      subHtml: `（<span class="case-tips-cadd">新增 ${(deps.added || []).length}</span> · <span class="case-tips-count mid">变更 ${(deps.changed || []).length}</span> · <span class="case-tips-cdel">移除 ${(deps.removed || []).length}</span>）`,
      rows: [
        ...(deps.added || []).map((d) => ({ kind: 'add', text: `${d.name}@${d.version}（${d.section}）` })),
        ...(deps.changed || []).flatMap((d) => [
          { kind: 'del', text: `${d.name}@${d.from}（${d.section}）` },
          { kind: 'add', text: `${d.name}@${d.to}（${d.section}）` },
        ]),
        ...deps.removed.map((d) => ({ kind: 'del', text: `${d.name}@${d.version}（${d.section}）` })),
      ],
      emptyNote: '（无依赖增删）',
      copyTitle: `【配置变更】package.json 依赖（新增 ${deps.added.length} · 变更 ${deps.changed.length} · 移除 ${deps.removed.length}）`,
      copyLines: [
        ...deps.added.map((d) => `+ ${d.name}@${d.version}（${d.section}）`),
        ...deps.changed.flatMap((d) => [`− ${d.name}@${d.from}（${d.section}）`, `+ ${d.name}@${d.to}（${d.section}）`]),
        ...deps.removed.map((d) => `− ${d.name}@${d.version}（${d.section}）`),
      ],
    } : null);
    const f_configSplit = (list, deps) => ({
      titles: { A: '新增', M: '修改', D: '删除' },
      items: [
        ...list.map((c) => {
          const plus = c.added.length + c.addedOmitted, minus = c.removed.length + c.removedOmitted;
          // 行级差异按文件内位置显示（REQ-20261125-002，同测试详情代码框一种排法）；
          // 旧围栏无 hunks 字段沿用原清单顺序（先全部新增、后全部删除）
          const rows = c.hunks ? f_hunkRows(c.hunks, c) : [
            ...c.added.map((l) => ({ kind: 'add', text: l })),
            ...c.removed.map((l) => ({ kind: 'del', text: l })),
            ...(c.addedOmitted ? [{ kind: 'note', text: `…（新增另有 ${c.addedOmitted} 行省略）` }] : []),
            ...(c.removedOmitted ? [{ kind: 'note', text: `…（移除另有 ${c.removedOmitted} 行省略）` }] : []),
          ];
          return {
            label: c.path,
            status: c.status || 'M',
            subHtml: `（<span class="case-tips-cadd">+${plus}</span> <span class="case-tips-cdel">−${minus}</span>）`,
            rows,
            copyTitle: `【配置变更】${c.path} （+${plus} −${minus}）`,
            copyLines: rows.map(f_copyLineOf),
          };
        }),
        f_depsItem(deps),
      ].filter(Boolean),
    });
    // 摘要行统计口径统一（用户口径）：按文件净状态 新增/修改/删除 计数（与左栏分组、公开
    // 接口行的格式一致）——配置含 package.json 依赖项（恒为修改）
    const f_statusCount = (list, key) => (list || []).filter((x) => (x.status || 'M') === key).length;
    const f_statusSummary = (list) => `新增 ${f_statusCount(list, 'A')} · 修改 ${f_statusCount(list, 'M')} · 删除 ${f_statusCount(list, 'D')}`;
    const configItems = [...payload.config, ...(f_depsItem(payload.deps) ? [{ status: 'M' }] : [])];
    // testsByBaseline：开发开始基线可用时逐文件详情按基线区分用例；notices 供详情弹层顶部说明
    const testsByBaseline = payload.testBaseline?.state === 'ok';
    // REQ-20261201-002 逐笔检视：新报告带 timeline（每笔提交 × 四类文件触达，旧 → 新）——弹层
    // 左栏按提交时间线组织（BUG-20261201-005）：从旧到新列出每一笔提交，展开后按「目录 → 文件」
    // 两级显示；右栏为该文件在该笔提交相对其父版本的差异。四行摘要的计数也取自这里（每笔提交
    // 里的每个文件各算一次），与弹层文件行的状态标记同源。旧报告（无 timeline）沿用聚合弹层。
    const timeline = Array.isArray(payload.timeline) ? payload.timeline : null;
    const f_touches = (cat) => timeline.flatMap((c) => (c[cat] || []).map((f) => ({ ...f, commitShort: c.short, commitSubject: c.subject })));
    const f_configTimelineItems = () => f_touches('config').map((c) => {
      if (c.deps) {
        const base = f_depsItem(c.deps);
        // 依赖「变更 N」是次级计数而不是状态标记：逐笔左栏里状态标记（新增 / 修改 / 删除）独占
        // case-tips-count 的 ok / mid / warn 三色，次级计数改用同色的 case-tips-cchg
        return base ? { ...base, commitShort: c.commitShort, commitSubject: c.commitSubject, subHtml: base.subHtml.replaceAll('case-tips-count mid', 'case-tips-cchg') } : null;
      }
      const plus = c.lines.added.length + c.lines.addedOmitted;
      const minus = c.lines.removed.length + c.lines.removedOmitted;
      const rowsOut = c.lines.hunks ? f_hunkRows(c.lines.hunks, c.lines) : [
        ...c.lines.added.map((l) => ({ kind: 'add', text: l })),
        ...c.lines.removed.map((l) => ({ kind: 'del', text: l })),
        ...(c.lines.addedOmitted ? [{ kind: 'note', text: `…（新增另有 ${c.lines.addedOmitted} 行省略）` }] : []),
        ...(c.lines.removedOmitted ? [{ kind: 'note', text: `…（移除另有 ${c.lines.removedOmitted} 行省略）` }] : []),
      ];
      return {
        label: c.path,
        status: c.status,
        // REQ-20261221-011 SPEC-03：逐笔条目透传 protected 布尔，弹层文件行据此渲染「受保护」徽标
        protected: c.protected === true,
        commitShort: c.commitShort,
        commitSubject: c.commitSubject,
        subHtml: `（<span class="case-tips-cadd">+${plus}</span> <span class="case-tips-cdel">−${minus}</span>）`,
        rows: rowsOut,
        copyTitle: `【配置变更】${c.path} · ${c.commitShort} （+${plus} −${minus}）`,
        copyLines: rowsOut.map(f_copyLineOf),
      };
    }).filter(Boolean);
    const f_testsTimelineItems = () => f_touches('tests').map((t) => {
      const lineCounts = t.lines
        ? ` · <span class="case-tips-lchg">行 <span class="case-tips-cadd">+${t.lines.added.length + t.lines.addedOmitted}</span> <span class="case-tips-cdel">−${t.lines.removed.length + t.lines.removedOmitted}</span></span>`
        : '';
      const modified = t.modified || [];
      const caseCounts = `用例 +${t.added.length} −${t.removed.length}${modified.length ? ` · 修改 ${modified.length}` : ''}`;
      const counts = `（<span class="case-tips-cchg">${caseCounts}</span>${lineCounts}）`;
      const rowsOut = t.lines
        ? (t.lines.hunks ? f_hunkRows(t.lines.hunks, t.lines) : [
          ...t.lines.added.map((l) => ({ kind: 'add', text: l })),
          ...t.lines.removed.map((l) => ({ kind: 'del', text: l })),
          ...(t.lines.addedOmitted ? [{ kind: 'note', text: `…（新增另有 ${t.lines.addedOmitted} 行省略）` }] : []),
          ...(t.lines.removedOmitted ? [{ kind: 'note', text: `…（移除另有 ${t.lines.removedOmitted} 行省略）` }] : []),
        ])
        : [];
      const note = t.unknown ? ' 无法按用例区分' : (t.added.length || t.removed.length || modified.length ? '' : ' 标题无变化·实现有变更');
      // 右栏两个分框（BUG-20261201-005，人工确认）：逐笔数据带用例信息的 JS 测试文件，右栏沿用
      // REQ-20261125-002 的「用例明细 / 代码变更」两框，只是都按所选这一笔提交相对上一笔计算；
      // 不带用例信息的文件（非 JS 测试文件）沿用单一行级差异清单
      const perCase = Array.isArray(t.modified);
      const unchanged = t.unchanged || [];
      const caseRows = perCase ? [
        ...(t.unknown
          ? [{ kind: 'note', text: '无法按用例区分：文件解析失败，未计入用例计数' }]
          : [
            ...modified.map((n) => ({ kind: 'note', text: `修改：${n}（标题未变）` })),
            ...t.added.map((n) => ({ kind: 'note', text: `新增：${n}` })),
            ...t.removed.map((n) => ({ kind: 'note', text: `删除：${n}` })),
            ...unchanged.map((n) => ({ kind: 'note', text: `未改：${n}` })),
            ...(t.harness ? [{ kind: 'note', text: (t.added.length || t.removed.length || modified.length) ? '用例外代码有变更' : '用例正文未变，用例外代码（导入 / 辅助函数 / 装配）有变更' }] : []),
          ]),
      ] : null;
      const regions = perCase ? [
        ...(caseRows.length ? [{ title: '用例明细', rows: caseRows }] : []),
        ...(rowsOut.length ? [{
          title: '代码变更（相对上一笔）',
          countsHtml: `行 <span class="case-tips-cadd">+${t.lines.added.length + t.lines.addedOmitted}</span> <span class="case-tips-cdel">−${t.lines.removed.length + t.lines.removedOmitted}</span>`,
          rows: rowsOut,
        }] : []),
      ] : null;
      return {
        label: t.path,
        status: t.status,
        commitShort: t.commitShort,
        commitSubject: t.commitSubject,
        subHtml: `${counts}${note ? `<span class="muted">${note}</span>` : ''}`,
        rows: rowsOut,
        regions,
        emptyNote: '（无行级变更）',
        copyTitle: `【测试用例变更】${t.path} · ${t.commitShort}（${caseCounts}${t.lines ? ` · 行 +${t.lines.added.length + t.lines.addedOmitted} −${t.lines.removed.length + t.lines.removedOmitted}` : ''}）`,
        // 复制：有分框时按界面顺序各带框标题（REQ-20261125-002 口径）
        copyLines: regions
          ? regions.flatMap((rg) => [`【${rg.title}】`, ...rg.rows.map(f_copyLineOf)])
          : rowsOut.map(f_copyLineOf),
      };
    });
    const f_apiTimelineItems = () => f_touches('api').map((x) => {
      const added = x.added || [], changed = x.changed || [], removed = x.external === false ? [] : x.removed;
      const rowsOut = [
        ...added.map((n) => ({ kind: 'add', text: n, flag: x.external === false ? '非外部接口定义' : '' })),
        ...changed.map((n) => ({ kind: 'note', text: n, flag: x.external !== false ? '外部接口变更' : '' })),
        ...removed.map((n) => ({ kind: 'del', text: n, flag: '外部接口变更' })),
      ];
      return {
        label: x.path,
        status: x.status,
        commitShort: x.commitShort,
        commitSubject: x.commitSubject,
        subHtml: `（<span class="case-tips-cadd">新增 ${added.length}</span> · <span class="case-tips-count mid">修改 ${changed.length}</span> · <span class="case-tips-cdel">删除 ${removed.length}</span>）`,
        rows: rowsOut,
        emptyNote: '（无接口变更明细）',
        copyTitle: `【公开接口变更】${x.path}（新增 ${added.length} · 修改 ${changed.length} · 删除 ${removed.length}）`,
        copyLines: rowsOut.map((r) => `${r.kind === 'add' ? '+' : r.kind === 'del' ? '−' : '±'} ${r.text}${r.flag ? ` ⚠ ${r.flag}` : ''}`),
      };
    });
    const f_docsTimelineItems = () => f_touches('docs').map((d) => {
      const plus = d.lines.added.length + d.lines.addedOmitted;
      const minus = d.lines.removed.length + d.lines.removedOmitted;
      const rowsOut = d.lines.hunks ? f_hunkRows(d.lines.hunks, d.lines) : [
        ...d.lines.added.map((l) => ({ kind: 'add', text: l })),
        ...d.lines.removed.map((l) => ({ kind: 'del', text: l })),
        ...(d.lines.addedOmitted ? [{ kind: 'note', text: `…（新增另有 ${d.lines.addedOmitted} 行省略）` }] : []),
        ...(d.lines.removedOmitted ? [{ kind: 'note', text: `…（移除另有 ${d.lines.removedOmitted} 行省略）` }] : []),
      ];
      return {
        label: d.path,
        status: d.status,
        commitShort: d.commitShort,
        commitSubject: d.commitSubject,
        subHtml: `（<span class="case-tips-cadd">+${plus}</span> <span class="case-tips-cdel">−${minus}</span>）`,
        rows: rowsOut,
        emptyNote: '（无行级变更）',
        copyTitle: `【需求说明文档变更】${d.path} · ${d.commitShort} （+${plus} −${minus}）`,
        copyLines: rowsOut.map(f_copyLineOf),
      };
    });
    // 产品文档变更逐笔条目（REQ-20261215-005 第五分类，与需求说明文档变更同构）：文件行显示
    // 完整路径与状态标记，右栏为该笔相对父版本的行级差异；复制标题带【产品文档变更】前缀
    const f_productDocsTimelineItems = () => f_touches('productDocs').map((d) => {
      const plus = d.lines.added.length + d.lines.addedOmitted;
      const minus = d.lines.removed.length + d.lines.removedOmitted;
      const rowsOut = d.lines.hunks ? f_hunkRows(d.lines.hunks, d.lines) : [
        ...d.lines.added.map((l) => ({ kind: 'add', text: l })),
        ...d.lines.removed.map((l) => ({ kind: 'del', text: l })),
        ...(d.lines.addedOmitted ? [{ kind: 'note', text: `…（新增另有 ${d.lines.addedOmitted} 行省略）` }] : []),
        ...(d.lines.removedOmitted ? [{ kind: 'note', text: `…（移除另有 ${d.lines.removedOmitted} 行省略）` }] : []),
      ];
      return {
        label: d.path,
        status: d.status,
        commitShort: d.commitShort,
        commitSubject: d.commitSubject,
        subHtml: `（<span class="case-tips-cadd">+${plus}</span> <span class="case-tips-cdel">−${minus}</span>）`,
        rows: rowsOut,
        emptyNote: '（无行级变更）',
        copyTitle: `【产品文档变更】${d.path} · ${d.commitShort} （+${plus} −${minus}）`,
        copyLines: rowsOut.map(f_copyLineOf),
      };
    });
    // SKILLS 文件变更逐笔条目（REQ-20261221-004 SPEC-07 新检查项，与产品文档变更同构）：
    // 命中「项目目录」SKILLS 文件条目的变更文件，右栏为该笔相对父版本的行级差异
    const f_skillsTimelineItems = () => f_touches('skills').map((d) => {
      const plus = d.lines.added.length + d.lines.addedOmitted;
      const minus = d.lines.removed.length + d.lines.removedOmitted;
      const rowsOut = d.lines.hunks ? f_hunkRows(d.lines.hunks, d.lines) : [
        ...d.lines.added.map((l) => ({ kind: 'add', text: l })),
        ...d.lines.removed.map((l) => ({ kind: 'del', text: l })),
        ...(d.lines.addedOmitted ? [{ kind: 'note', text: `…（新增另有 ${d.lines.addedOmitted} 行省略）` }] : []),
        ...(d.lines.removedOmitted ? [{ kind: 'note', text: `…（移除另有 ${d.lines.removedOmitted} 行省略）` }] : []),
      ];
      return {
        label: d.path,
        status: d.status,
        commitShort: d.commitShort,
        commitSubject: d.commitSubject,
        subHtml: `（<span class="case-tips-cadd">+${plus}</span> <span class="case-tips-cdel">−${minus}</span>）`,
        rows: rowsOut,
        emptyNote: '（无行级变更）',
        copyTitle: `【SKILLS 文件变更】${d.path} · ${d.commitShort} （+${plus} −${minus}）`,
        copyLines: rowsOut.map(f_copyLineOf),
      };
    });
    // 私有：某分类的逐笔数据——commits 按从旧到新列出本单每一笔提交（该笔在此分类下没有文件也
    // 列出，展开后显示「无变更」），items 为全部文件条目的平铺清单（文件按钮的 data-split-file
    // 即其在 items 中的序号，右栏按序号取条目）。
    const f_timelineSplit = (kind) => {
      const items = kind === 'config' ? f_configTimelineItems() : kind === 'tests' ? f_testsTimelineItems() : kind === 'api' ? f_apiTimelineItems() : kind === 'skills' ? f_skillsTimelineItems() : kind === 'productDocs' ? f_productDocsTimelineItems() : f_docsTimelineItems();
      // BUG-20261202-005 EXPECT-05：只列当前分类下有文件的提交——没有文件的提交不再出现在
      // 弹层时间线里（不再有展开后写「无变更」的提交行），计算公式（后端分类）不变
      const allCommits = timeline.map((c) => ({ short: c.short, subject: c.subject, idx: [] }));
      const byCommit = new Map(allCommits.map((c) => [c.short, c]));
      items.forEach((it, i) => byCommit.get(it.commitShort)?.idx.push(i));
      const commits = allCommits.filter((c) => c.idx.length);
      return { items, commits };
    };
    // 私有：旧报告（无 timeline）的聚合弹层；新报告四类都走逐笔（BUG-20261201-005：测试行不再
    // 因开发基线可用而沿用聚合弹层——聚合为空时报告有、页面没有）
    const f_splitOf = (kind, legacy) => (!timeline ? legacy : f_timelineSplit(kind));
    // 新报告摘要行计数取逐笔数据（每笔提交里的每个文件各算一次），与弹层文件行状态标记同源；
    // 旧报告沿用聚合计数（公开接口行按接口数）
    const perCommit = timeline ? Object.fromEntries(['config', 'tests', 'api', 'docs', 'skills', 'productDocs'].map((k) => [k, f_timelineSplit(k).items])) : null;
    // REQ-20261211-008 逐项免检结论（用户口径）：分类没有需要检视的内容时行内计数段显示「OK」，
    // 有内容时维持计数——只替换计数文字，详情按钮与弹层数据不动（SPEC-06）。判定分数据形态：
    // 新报告（timeline）按逐笔触达记录，旧报告按聚合 payload。配置 / 公开接口看该分类是否完全
    // 无记录（配置含 package.json 依赖增删，接口旧报告按新增 / 修改 / 删除计数口径）；测试满足
    // 任一免检条件——触达测试文件的提交只有 1 笔（一次合入记录）、触达文件全部新增、分类无
    // 记录；旧报告无逐笔数据，仅按聚合文件状态判「全部新增」。
    const f_configOk = () => (timeline ? perCommit.config.length === 0 : configItems.length === 0);
    const f_apiOk = () => (timeline ? perCommit.api.length === 0
      : !f_apiCount(payload.api, 'added') && !f_apiCount(payload.api, 'changed') && !f_apiDelCount(payload.api));
    const f_testsOk = () => {
      if (timeline) {
        if (!perCommit.tests.length) return true;
        if (new Set(perCommit.tests.map((x) => x.commitShort)).size === 1) return true;
        return perCommit.tests.every((x) => (x.status || 'M') === 'A');
      }
      const list = payload.tests || [];
      return !list.length || list.every((x) => (x.status || 'M') === 'A');
    };
    // REQ-20261208-004：测试行不再做开发基线对照——文件计数沿用逐笔/聚合同源口径（每笔提交
    // 里的每个文件各算一次），前缀「文件」标明口径；登记用例总数可靠（落盘 testCases.total 非
    // null，与覆盖率块「用例总数」同一次读取）时追加「已登记用例共 T 条」，取不到时省略、不用
    // 0 冒充；不再出现「缺少开发基线，无法统计」（BUG-20261203-009 的文件口径措辞保留）。
    // REQ-20261211-008：满足免检条件时文件计数段换成「OK」，已登记用例总数段（有数据时）照常保留。
    const f_testsSummary = (p) => {
      const total = p.testCases && p.testCases.total;
      if (f_testsOk()) return total != null ? `OK · 已登记用例共 ${total} 条` : 'OK';
      const fileCounts = `文件${timeline ? f_statusSummary(perCommit.tests) : f_statusSummary(p.tests)}`;
      return total != null ? `${fileCounts} · 已登记用例共 ${total} 条` : fileCounts;
    };
    // REQ-20261221-011 SPEC-03：配置变更行计数最前带「受保护 N」段——N 为逐笔触达中受保护的
    // 文件次数（每笔提交里的每个受保护文件各算一次，与弹层文件行徽标同源）；N=0 不出现该段，
    // 计数与现在完全一致。旧报告（无 timeline）按聚合配置清单计数。
    const f_protectedCount = () => (timeline
      ? perCommit.config.reduce((s, x) => s + (x.protected === true ? 1 : 0), 0)
      : (payload.config || []).reduce((s, x) => s + (x.protected === true ? 1 : 0), 0));
    const f_configCount = () => {
      if (f_configOk()) return 'OK';
      const n = f_protectedCount();
      const base = timeline ? f_statusSummary(perCommit.config) : f_statusSummary(configItems);
      return n ? `受保护 ${n} · ${base}` : base;
    };
    const rows = [
      { ...f_cat('配置变更', f_configCount(), []), split: f_splitOf('config', f_configSplit(payload.config, payload.deps)) },
      { ...f_cat('测试用例变更', f_testsSummary(payload), []), split: f_splitOf('tests', f_testsSplit(payload.tests, testsByBaseline)), notices: f_testsNotices(payload) },
      { ...f_cat('公开接口变更', f_apiOk() ? 'OK' : (timeline ? f_statusSummary(perCommit.api) : `新增 ${f_apiCount(payload.api, 'added')} · 修改 ${f_apiCount(payload.api, 'changed')} · 删除 ${f_apiDelCount(payload.api)}`), [], null, f_apiNotice(payload.api)), split: f_splitOf('api', f_apiSplit(payload.api)) },
      // 需求说明文档变更（REQ-20261201-002 第四分类）：条目 README 等规格文档的逐笔变更；
      // 旧报告无 docs 数据不补空行
      ...(!timeline ? [] : [{ ...f_cat('需求说明文档变更', perCommit.docs.length ? f_statusSummary(perCommit.docs) : '无变更', []), split: f_timelineSplit('docs') }]),
      // SKILLS 文件变更（REQ-20261221-004 SPEC-07）：命中「项目目录」SKILLS 文件条目的变更
      // 文件逐笔清单；空分类计数段显示「无变更」（文档类口径）；旧报告（无 skills 数据）不显示
      ...(!timeline ? [] : [{ ...f_cat('SKILLS 文件变更', perCommit.skills.length ? f_statusSummary(perCommit.skills) : '无变更', []), split: f_timelineSplit('skills') }]),
      // 产品文档变更（REQ-20261215-005 第五分类）：仓库根第一层 .md 与 skills/ 下 .md 的逐笔
      // 变更；空分类计数段显示「无变更」（文档类口径，同需求说明文档变更行，不用 OK 冒充）；
      // 旧报告（无 timeline 逐笔数据）不显示本行
      ...(!timeline ? [] : [{ ...f_cat('产品文档变更', perCommit.productDocs.length ? f_statusSummary(perCommit.productDocs) : '无变更', []), split: f_timelineSplit('productDocs') }]),
    ];
    // 无法读取的提交（REQ-20261201-002 SPEC-06）：摘要行下方如实标明编号与主题，其余提交仍可检视
    const unreadableHtml = (payload.unreadable || []).map((u) => `<p class="muted" ${marks.unreadable}>无法读取 ${f_esc(u.short)} ${f_esc(u.subject)}：这一笔的变更内容缺失，其余提交仍可检视。</p>`).join('');
    // 新报告四行都保留「详情」（空分类点开显示「无变更」，BUG-20261201-005）；旧报告仅有条目时给按钮。
    // 标记经 marks 映射（REQ-20261124-004：摘要区复用同一渲染，data-report-* 可映射为 data-summary-*）。
    const hasEntries = (r) => r.lines.length || (r.groups && r.groups.some((g) => g.lines.length)) || (r.split && r.split.items.length);
    // REQ-20261216-019（SPEC-01/04/05）：变更行数汇总段——「关键代码变更」块内分类清单上方的
    // 独立段落节点（不进 .report-list、不带「详情」按钮，既有分类行计数与弹层不受影响）；
    // 载荷带 lineStats（新报告）才渲染，旧报告不显示、不用 0 冒充（SPEC-04）；三个数全为 0
    // 时显示「无变更」，不画三个 0 段（SPEC-05）。样式沿用块内 muted 行口径，无交互控件。
    const vLineStats = payload.lineStats;
    const lineStatsHtml = vLineStats
      ? `<p class="muted" data-line-stats>变更行数：${vLineStats.added || vLineStats.modified || vLineStats.deleted ? `新增 ${vLineStats.added} 行 · 修改 ${vLineStats.modified} 行 · 删除 ${vLineStats.deleted} 行` : '无变更'}</p>`
      : '';
    host.innerHTML = `${lineStatsHtml}<div class="report-list">${rows.map((r, i) => `<div class="report-row"><span>${f_esc(r.label)} <span class="muted">· ${f_esc(r.count)}</span>${r.extraHtml || ''}</span>${(timeline || hasEntries(r)) ? `<button type="button" class="btn small" ${marks.tips}="${i}">详情</button>` : ''}</div>`).join('')}</div>${unreadableHtml}`;
    for (const [i, row] of rows.entries()) {
      host.querySelector(`[${marks.tips}="${i}"]`)?.addEventListener('click', () => f_openDevChangesTips(row));
    }
  }
  const scroller = host.closest('.drawer-body');
  if (scroller && restoreScroll) scroller.scrollTop = restoreScroll;
}

// REQ-20261031-001：开发代码变更「详情」弹提示框——复用 case-tips 弹窗样式，展示该分类的
// 聚合变更内容。配置变更走左右两栏（左：按新增/修改/删除分组的文件统计清单，可点选；右：
// 选中文件的行级增删详情，点左侧文件即刷新，默认选首文件，右栏头部带单文件「复制」）；
// 其余分类：⚠ 标注以 warn 色徽标显著高亮（行文本转义后仅注入固定徽标标签），分组各带独立
// 「复制」（复制该组全文），平铺分类保留单个「复制内容」；f_copyPlain 剪贴板优先 +
// execCommand 降级，结果 toast 反馈；关闭按钮沿用 icon-btn ✕ 图标口径，遮罩点击均可关闭。
// 私有：右栏头部的提交标注——「 · 短编号 提交主题」（REQ-20261201-002 逐笔条目）
function f_commitNoteOf(it) {
  return `<span class="muted"> · ${f_esc(it.commitShort)} ${f_esc(it.commitSubject || '')}</span>`;
}

function f_openDevChangesTips(row) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-wrap confirm-wrap case-tips-overlay';
  const f_decorate = (escaped) => escaped.replace(/(⚠ (?:非外部接口定义|外部接口变更))/g, '<span class="case-tips-flag">$1</span>');
  // 顶部说明（BUG-20261124-001）：notices 为分段说明时每段独立成节点（便于逐段翻译），
  // 否则沿用单句 notice
  const noticeHtml = row.notices?.length
    ? `<div class="case-tips-warn">⚠ ${row.notices.map((s) => `<span>${f_esc(s)}</span>`).join(' ')}</div>`
    : (row.notice ? `<div class="case-tips-warn">⚠ ${f_esc(row.notice)}</div>` : '');
  // git diff 配色（用户口径）：行级 +/− 用 --dv-add-*/--dv-del-* 既有 diff 色板；组计数与文件
  // +N −M 计数按 新增绿(ok) / 修改橙(inprogress) / 删除红(warn) 标识（标题前缀定色）
  const f_groupTone = (title) => (/^新增/.test(title) ? 'ok' : (/^(修改|变更)/.test(title) ? 'mid' : (/^(删除|移除)/.test(title) ? 'warn' : '')));
  let bodyHtml;
  // 私有：dv 行渲染（add 绿 / del 红 / note 灰注；flag 附 ⚠ 徽标）——左右两栏右栏共用
  const f_dvRows = (rows) => rows.map((r) => {
    const flag = r.flag ? ` <span class="case-tips-flag">⚠ ${f_esc(r.flag)}</span>` : '';
    if (r.kind === 'add') return `<div class="dv-line add"><span class="dv-sign">+</span><span class="dv-text">${f_esc(r.text)}</span></div>${flag}`;
    if (r.kind === 'del') return `<div class="dv-line del"><span class="dv-sign">−</span><span class="dv-text">${f_esc(r.text)}</span></div>${flag}`;
    return `<div class="dv-line note">${f_esc(r.text)}${flag}</div>`;
  }).join('');
  if (row.split) {
    // 左栏（旧报告，无逐笔数据）：按状态三组的统计清单（可点选按钮；组名随分类：配置
    // 新增/修改/删除、依赖 新增/变更/移除）；collapsed 声明的组渲染为默认折叠的 details（用户
    // 口径：新增用例无需特意检视，修改/删除保持展开）。新报告按提交时间线组织（见下）。
    const { titles, items, collapsed = [] } = row.split;
    const leftParts = [];
    if (row.split.commits) {
      // 逐笔检视（BUG-20261201-005）：左栏按提交时间线组织——从旧到新每笔提交一个容器
      // [data-split-commit]（data-open 记录展开态），点提交行或箭头展开 / 收起；展开后按「目录 → 文件」
      // 两级显示（目录为默认展开的 details，可收起），文件行最右侧是状态标记（新增 ok / 修改 mid /
      // 删除 warn，与摘要行计数同源）。默认只展开第一笔有文件的提交；整类无文件时显示「无变更」
      const f_statusTone = { A: 'ok', M: 'mid', D: 'warn' };
      const f_statusText = { A: '新增', M: '修改', D: '删除' };
      // 私有：目录分组——按文件所在目录归并（根目录文件归「根目录」），目录内保持路径序
      const f_dirOf = (file) => {
        const slash = file.lastIndexOf('/');
        return slash < 0 ? '根目录' : file.slice(0, slash);
      };
      const f_fileButton = (i) => {
        const it = items[i];
        const status = it.status || 'M';
        // 文件行显示完整路径（REQ-20261213-005：逐笔清单的路径在行文字里可见，子目录文件不再
        // 只显示文件名；根目录文件与原文件名形态一致）——同一文件可在多笔提交下各出现一次，
        // 按所属提交容器区分；data-split-index 为它在条目平铺清单里的序号，右栏据此取条目。
        // REQ-20261221-011 SPEC-03：受保护文件在状态标记旁带「受保护」徽标（载荷 protected 布尔）。
        const protectedBadge = it.protected ? '<span class="case-tips-count warn">受保护</span>' : '';
        const name = it.label;
        return `<button type="button" class="case-tips-file" data-split-file="${f_esc(it.label)}" data-split-index="${i}" data-split-status="${status}" title="${f_esc(it.label)}"><span class="case-tips-file-head"><span class="case-tips-file-name">${f_esc(name)}</span>${protectedBadge}<span class="case-tips-count ${f_statusTone[status]}">${f_statusText[status]}</span></span><span class="case-tips-file-sub muted">${it.subHtml || ''}</span></button>`;
      };
      const f_dirGroups = (idx) => {
        const dirs = new Map();
        for (const i of idx) {
          const dir = f_dirOf(items[i].label);
          if (!dirs.has(dir)) dirs.set(dir, []);
          dirs.get(dir).push(i);
        }
        return [...dirs].map(([dir, list]) => `<details class="case-tips-dir" open><summary class="muted" title="${f_esc(dir)}">${f_esc(dir)}</summary>${list.map(f_fileButton).join('')}</details>`).join('');
      };
      if (items.length) {
        // BUG-20261202-032 EXPECT-03/04：超过一笔提交时在左栏首个提交容器上方标明排序方向
        //（固定文案「按提交时间从旧到新排列」，muted 弱化样式，不可点击）；单笔与空分类不渲染
        if (row.split.commits.length > 1) leftParts.unshift('<div class="muted case-tips-sort-note">按提交时间从旧到新排列</div>');
        for (const c of row.split.commits) {
          // BUG-20261202-005 EXPECT-05：进入逐笔容器的提交都带文件（无文件的提交不再列出）
          leftParts.push(`<div class="case-tips-commit" data-split-commit="${f_esc(c.short)}" data-open="false"><button type="button" class="case-tips-commit-toggle" data-split-commit-toggle aria-expanded="false" title="${f_esc(`${c.short} ${c.subject}`)}"><span class="case-tips-caret" aria-hidden="true">▸</span><span class="case-tips-dot" aria-hidden="true"></span><span class="case-tips-commit-text"><span class="mono">${f_esc(c.short)}</span> ${f_esc(c.subject)}</span></button><div class="case-tips-commit-body" hidden>${f_dirGroups(c.idx)}</div></div>`);
        }
      } else {
        // BUG-20261202-005 EXPECT-09：分类下没有任何提交时显示「本分类无变更」
        leftParts.push('<div class="muted case-tips-empty">本分类无变更</div>');
      }
    } else for (const key of ['A', 'M', 'D']) {
      const title = titles[key];
      const groupIdx = items.map((it, i) => [it, i]).filter(([it]) => (it.status || 'M') === key);
      const header = `${title}<span class="case-tips-count ${f_groupTone(title)}">（${groupIdx.length}）</span>`;
      const buttons = groupIdx.length
        ? groupIdx.map(([it, i]) => `<button type="button" class="case-tips-file" data-split-file="${i}" data-split-status="${key}">${f_esc(it.label)}<span class="muted"> ${it.subHtml || ''}</span></button>`).join('')
        : '<div class="muted case-tips-empty">（无）</div>';
      if (groupIdx.length && collapsed.includes(key)) {
        leftParts.push(`<details class="case-tips-group"><summary class="case-tips-sec">${header}</summary><div class="case-tips-group-body">${buttons}</div></details>`);
      } else {
        leftParts.push(`<div class="case-tips-sec">${header}</div>`);
        leftParts.push(buttons);
      }
    }
    bodyHtml = `${noticeHtml}<div class="case-tips-split"><div class="case-tips-split-left">${leftParts.join('')}</div><div class="case-tips-split-right" data-split-detail></div></div>`;
  } else {
    bodyHtml = `${noticeHtml}${row.groups
      ? row.groups.map((g) => `<div class="case-tips-sec"><span>${f_esc(g.title)}<span class="case-tips-count ${f_groupTone(g.title)}">（${g.lines.length}）</span></span><button type="button" class="btn small" data-tips-copy="${f_esc(g.title)}">复制</button></div><pre class="case-tips-pre">${f_decorate(f_esc(g.lines.join('\n'))) || '（无）'}</pre>`).join('')
      : `<pre class="case-tips-pre">${f_esc(row.lines.join('\n'))}</pre>`}`;
  }
  // BUG-20261203-002：两栏逐文件详情的「复制」从右栏移到标题行——关闭按钮左侧的纯图标按钮
  // （外观 / 悬停 / 键盘焦点沿用 .icon-btn，图标同工作区路径旁的复制入口）；分类下没有文件时不显示
  const f_copyIcon = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="5" y="5" width="9" height="9" rx="1"/><path d="M2 11V2h9"/></svg>';
  const splitCopyBtn = row.split && row.split.items.length
    ? `<button type="button" class="icon-btn" data-split-copy title="复制" aria-label="复制">${f_copyIcon}</button>`
    : '';
  const headHtml = (row.groups || row.split)
    ? `<span>${f_esc(row.label)} · 变更明细</span><span class="case-tips-actions">${splitCopyBtn}<button type="button" class="icon-btn close" title="关闭" aria-label="关闭">✕</button></span>`
    : `<span>${f_esc(row.label)} · 变更明细</span><span class="case-tips-actions"><button type="button" class="btn small" data-tips-copy>复制内容</button><button type="button" class="icon-btn close" title="关闭" aria-label="关闭">✕</button></span>`;
  overlay.innerHTML = `<div class="modal case-tips${row.split ? ' case-tips-wide' : ''}" role="dialog" aria-modal="true">
    <div class="confirm-title case-tips-head">${headHtml}</div>
    <div class="modal-body case-tips-body">${bodyHtml}</div>
  </div>`;
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
  overlay.querySelector('.close').addEventListener('click', () => overlay.remove());
  if (row.split) {
    // 右栏详情渲染：选中项的 dv 行（add 绿 / del 红 / note 灰注，配置行级增删与依赖版本/区块
    // 同构）。BUG-20261203-002：单项「复制」移到弹层标题行，这里只记录当前选中项
    const detailHost = overlay.querySelector('[data-split-detail]');
    let currentItem = null;
    const f_renderDetail = (i) => {
      const it = row.split.items[i];
      currentItem = it || null;
      if (!it) { detailHost.innerHTML = '<p class="muted">左侧暂无变更项</p>'; return; }
      // 区域分框（REQ-20261125-002）：regions 声明时右栏按区域渲染（每框 role=region +
      // 区域标题，末框占满剩余高度）；无区域数据的条目（配置 / 接口 / 旧报告）沿用单一清单。
      // BUG-20261203-001 EXPECT-01：测试文件逐笔详情右栏直接从代码差异开始——移除顶部文件
      // 摘要（文件名 / 计数 / 提交标注，左栏已有）与「用例明细」名单区；配置等其余区域条目沿用
      // 既有渲染。BUG-20261203-002：复制入口移到标题行后，测试详情不再输出头部行
      // BUG-20261203-008 EXPECT-01：测试文件详情的代码差异区域不再显示「代码变更（相对上一笔）」
      // 与增删行数说明行——右栏直接从差异内容开始，区域读屏名称保留
      const isCaseDetail = it.regions && it.regions.some((rg) => rg.title === '用例明细');
      const renderRegions = isCaseDetail ? it.regions.filter((rg) => rg.title !== '用例明细') : it.regions;
      const body = renderRegions && renderRegions.length
        ? renderRegions.map((rg) => `<section class="case-tips-region" role="region" aria-label="${f_esc(rg.title)}">${isCaseDetail ? '' : `<div class="case-tips-sec"><span class="case-tips-file-title">${f_esc(rg.title)}</span>${rg.countsHtml ? `<span class="muted"> ${rg.countsHtml}</span>` : ''}</div>`}<div class="case-tips-pre case-tips-dv">${f_dvRows(rg.rows) || `<div class="dv-line note">${f_esc('（无）')}</div>`}</div></section>`).join('')
        : `<div class="case-tips-pre case-tips-dv">${f_dvRows(it.rows) || `<div class="dv-line note">${f_esc(it.emptyNote || '（无行级变更）')}</div>`}</div>`;
      // 逐笔条目的右栏头部带这笔提交的短编号与主题（REQ-20261201-002）；测试详情不输出头部
      const commitNote = it.commitShort && !isCaseDetail ? f_commitNoteOf(it) : '';
      const headHtml = isCaseDetail
        ? ''
        : `<div class="case-tips-sec"><span class="case-tips-file-title">${f_esc(it.label)}<span class="muted"> ${it.subHtml || ''}</span>${commitNote}</span></div>`;
      detailHost.innerHTML = `${headHtml}${body}`;
    };
    // BUG-20261203-002：标题行复制按钮只创建一次，点它复制当前所选文件
    overlay.querySelector('.case-tips-head [data-split-copy]')?.addEventListener('click', async () => {
      const it = currentItem;
      if (!it) return;
      // 复制（REQ-20261125-002）：区域条目按界面顺序各带区域标题，文字顺序与界面一致
      const text = it.regions && it.regions.length
        ? [it.copyTitle, ...it.regions.flatMap((rg) => [`【${rg.title}】`, ...rg.rows.map(f_copyLineOf)])].join('\n')
        : [it.copyTitle, ...it.copyLines].join('\n');
      const ok = await f_copyPlain(text);
      f_toast(ok ? '已复制，可粘贴给 Agent 进一步处理' : '复制失败', !ok);
    });
    const files = [...overlay.querySelectorAll('[data-split-file]')];
    const commitBoxes = [...overlay.querySelectorAll('[data-split-commit]')];
    // 私有：展开 / 收起一笔提交（逐笔左栏）：同步 data-open、aria-expanded、箭头与正文显隐
    const f_setOpen = (box, open) => {
      box.dataset.open = String(open);
      const toggle = box.querySelector('[data-split-commit-toggle]');
      if (toggle) {
        toggle.setAttribute('aria-expanded', String(open));
        const caret = toggle.querySelector('.case-tips-caret');
        if (caret) caret.textContent = open ? '▾' : '▸';
      }
      const body = box.querySelector('.case-tips-commit-body');
      if (body) body.hidden = !open;
    };
    let first;
    if (row.split.commits) {
      // 逐笔左栏（BUG-20261201-005）：默认只展开第一笔有文件的提交并选中它的第一个文件，
      // 其余提交默认收起；点提交行切换展开 / 收起，点文件时高亮所属提交
      const opened = commitBoxes.find((box) => box.querySelector('[data-split-file]')) || null;
      for (const box of commitBoxes) f_setOpen(box, box === opened);
      for (const box of commitBoxes) {
        box.querySelector('[data-split-commit-toggle]')?.addEventListener('click', () => f_setOpen(box, box.dataset.open !== 'true'));
      }
      first = opened?.querySelector('[data-split-file]') || null;
      if (opened) opened.classList.add('active');
      if (first) first.classList.add('active');
    } else {
      // 旧报告左栏：默认选中首个展开可见的按钮（折叠组如新增不作为默认检视项）；全部处于折叠组时自动展开
      let candidates = files.filter((b) => !b.closest('details:not([open])'));
      if (files.length && !candidates.length) {
        overlay.querySelectorAll('details.case-tips-group').forEach((d) => d.setAttribute('open', ''));
        candidates = files;
      }
      first = candidates[0] || files[0];
      if (first) first.classList.add('active');
    }
    // 私有：文件按钮对应的条目序号（逐笔左栏用 data-split-index；旧报告左栏沿用 data-split-file 序号）
    const f_indexOf = (b) => Number(row.split.commits ? b.dataset.splitIndex : b.dataset.splitFile);
    f_renderDetail(first ? f_indexOf(first) : -1);
    for (const b of files) {
      b.addEventListener('click', () => {
        files.forEach((x) => x.classList.toggle('active', x === b));
        commitBoxes.forEach((x) => x.classList.toggle('active', x === b.closest('[data-split-commit]')));
        f_renderDetail(f_indexOf(b));
      });
    }
  }
  overlay.querySelectorAll('[data-tips-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const lines = [`【${row.label}】`];
      if (row.groups) {
        const g = row.groups.find((x) => x.title === btn.dataset.tipsCopy);
        lines.push(`${g.title}（${g.lines.length}）`, ...(g.lines.length ? g.lines : ['（无）']));
      } else {
        if (row.notice) lines.push(`⚠ ${row.notice}`);
        lines.push(...(row.lines.length ? row.lines : ['（无）']));
      }
      const ok = await f_copyPlain(lines.join('\n'));
      f_toast(ok ? '已复制，可粘贴给 Agent 进一步处理' : '复制失败', !ok);
    });
  });
  document.body.appendChild(overlay);
  window.dispatchEvent?.(new CustomEvent('atb:overlay-open', { detail: overlay })); // 弹层打开即派发打开事件（语言翻译层据此就地翻译弹层文案，含「本分类无变更」空态）
}

function f_showUiDemoFailed(message) {
  const view = f_$('#docView');
  if (!view) return;
  view.classList.remove('ui-demo-host');
  view.innerHTML = `<div class="ui-demo-failed" data-ui-demo-failed="1"><p class="ui-demo-failed-title">界面演示加载失败</p><p class="muted">${f_esc(message)}</p><button type="button" class="btn" data-ui-demo-retry>重试</button></div>`;
  view.querySelector('[data-ui-demo-retry]').addEventListener('click', () => f_applicationActions().items.loadUiDemoFrame());
}

function f_restoreSearchInput(q) { const input = f_$('#searchInput'); if (input) input.value = q; }
function f_restoreGlobalSearchInput(q) { const input = f_$('#globalSearchInput'); if (input) input.value = q; }

function f_requestSessionOpen(url) { location.href = url; }
function f_setQuickEntryBusy(on) { const btn = f_$('#laneQuickEntry'); if (btn) btn.disabled = on; }

function f_showProjTarget(text) { const target = f_$('#projTarget'); target.classList.remove('hidden'); target.textContent = text; }
function f_focusProjPath() { f_$('#projPath').focus(); }
function f_showConfirmReadError(text) { f_$('#confirmPanelErrorText').textContent = text; }

function f_showDrawerLoading() { const drawer = f_$('#drawer'); drawer.classList.add('has-item'); drawer.classList.remove('hidden'); drawer.innerHTML = '<div class="drawer-empty muted">加载中…</div>'; f_$('#mask').classList.toggle('hidden', !f_drawerOverlayMode()); }
function f_hideDrawer() { f_wtDrawerState.id = null; const drawer = f_$('#drawer'); if (!drawer) return; drawer.classList.remove('has-item'); f_renderDrawerEmpty(); f_$('#mask')?.classList.add('hidden'); }
function f_showEditPanel() { f_$('#editItemTitle').textContent = `编辑 ${editSide.id}`; f_$('#editScope').textContent = `仅待接受条目可改；保存后标题与条目文档首行同步，描述整体替换 README「${editSide.heading}」节。`; f_editMsg(''); f_setEditBusy(false); f_$('#editModalWrap').classList.remove('hidden'); }
function f_hideEditPanel() { f_$('#editModalWrap').classList.add('hidden'); }
function f_showHoldPanel() { f_$('#holdPanelTitle').textContent = `人工决策 · ${holdSide.id}`; f_holdPanelMsg(''); f_setHoldSaveBusy(false); f_$('#holdPanel').classList.remove('hidden'); }
function f_hideHoldPanel() { f_$('#holdPanel').classList.add('hidden'); const opener = holdSide.opener; if (opener && opener.isConnected) opener.focus?.(); }
function f_showConfirmPanel() { f_$('#confirmPanel').classList.remove('hidden'); f_confirmPanelMsg(''); }
function f_hideConfirmPanel() { f_$('#confirmPanel').classList.add('hidden'); const opener = confirmSide.opener; if (opener && opener.isConnected) opener.focus?.(); }

function f_paintView(v) {
  for (const b of document.querySelectorAll('.view-tab')) b.classList.toggle('active', b.dataset.view === v);
  const b = state.board;
  const showStatus = v === 'status';
  f_$('#reqView').classList.toggle('hidden', !showStatus);
  f_$('#board').classList.toggle('hidden', !showStatus || !b?.initialized);
  f_$('#emptyState').classList.toggle('hidden', !showStatus || !!b?.initialized);
  f_syncEmptyCards(); // REQ-20260910-005：无项目空态引导卡（noProject 载荷）
  f_$('#filterBar')?.classList.toggle('hidden', !showStatus || !b?.initialized); // BUG-20260907-016 恢复第四行筛选条显隐
  f_$('#runsView').classList.toggle('hidden', v !== 'runs');
  f_$('#commandsView').classList.toggle('hidden', v !== 'commands');



  f_$('#buildView').classList.toggle('hidden', v !== 'build');

  f_$('#settingsView').classList.toggle('hidden', v !== 'settings');


  f_updatePageHead();
  // REQ-20261124-001：切模块时左下角搜索工具条随模块显隐；恢复的关键词让工具条直接展开
  //（刷新恢复与跨模块共用同一口径：进入模块时有关键词即展开）
  if (f_readSearchQuery()) searchDockExpanded = true;
  f_syncSearchDock();
  f_syncReqSortEntry();
  f_updateSearchPlaceholder();
  f_renderSearchHits(); // 关键词保留，按新视图重新解释（REQ-20260906-015）

}

function f_showProjBatchConfirm(list) { f_$('#projBatchText').textContent = `将移出 ${list.length} 个不存在的目录（仅从列表移出，不删除目录与文档，不停止任务；目录恢复后可重新导入）：\n${list.join('\n')}`; f_$('#projBatchConfirm').classList.remove('hidden'); f_$('#projBatchOk').focus(); }
function f_hideProjBatchConfirm() { f_$('#projBatchConfirm')?.classList.add('hidden'); }
function f_showProjRemoveConfirm(p) { f_$('#projConfirmText').textContent = `移出 ${f_shortProject(p)}？\n${p}\n仅从列表移出，目录及需求、Bug 文档保留；之后可重新导入。`; f_$('#projConfirm').classList.remove('hidden'); }
function f_hideProjRemoveConfirm() { f_$('#projConfirm').classList.add('hidden'); }

function f_paintRunLog(d) { const pre = document.querySelector('#cxLogPre'); if (!pre) return; pre.textContent = d.logData || ''; pre.scrollTop = pre.scrollHeight; const more = pre.parentElement.querySelector('.dep-foot')?.querySelector('#cxMoreLog'); if (more) more.style.display = d.logEof ? 'none' : ''; }
function f_paintProbeBusy(busy) { const probe = f_$('#cxModelProbe'); if (probe) { probe.disabled = busy; probe.textContent = busy ? '验证中…（真实最小执行）' : '验证模型可达'; } }

function f_showGlobalPanel() { f_$('#globalPanel').classList.remove('hidden'); f_$('#btnGlobal')?.setAttribute('aria-expanded', 'true'); f_$('#globalPanelClose')?.focus(); f_refreshCronTasks(); } // REQ-20261030-001：面板打开即拉取定时测试结果（结果区随打开立即可见）
function f_hideGlobalPanel(focus) { f_$('#globalPanel').classList.add('hidden'); f_$('#btnGlobal')?.setAttribute('aria-expanded', 'false'); if (focus) f_$('#btnGlobal')?.focus(); }

function f_showDispatchBadge(r) { const badge = f_$('#cxPendingBadge'); if (badge) { badge.classList.toggle('hidden', !r.count); badge.textContent = `待处理 ${r.count}`; } }

function f_showProjPanel() {
  const target = f_$('#projTarget');
  target.classList.add('hidden');
  target.textContent = '';
  f_projNotice('初始化 = 在新目录创建看板数据；导入 = 加入已有看板数据的项目；移出仅移出列表，目录与文档保留。');
  f_$('#projModalWrap').classList.remove('hidden');
  f_$('#btnProjManage')?.setAttribute('aria-expanded', 'true'); // REQ-20260910-014：入口开合联动

}

function f_rememberNavigation() { try { history.pushState(null, '', location.pathname + location.search); } catch (error) { console.debug('导航历史记录失败（沙箱环境），忽略', error); } }

function f_clearProjectPreviewView(clearNotice) { f_$('#projTarget').classList.add('hidden'); if (clearNotice) f_projNotice(''); f_syncProjSubmitLabel(); }

function f_hideProjectManagementPanel() { f_$('#projModalWrap').classList.add('hidden'); f_$('#btnProjManage')?.setAttribute('aria-expanded', 'false'); }
function f_restoreProjectManagementFocus(focus) {
  if (!focus) return;
  const opener = projPanel.opener;
  projPanel.opener = null;
  if (opener && opener.isConnected) opener.focus?.();
  else f_$('#btnProjManage')?.focus?.();
}
