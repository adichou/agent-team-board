// 应用 action 的统一装配入口：业务域互相调用，View 只提供输入与显示能力。
function f_createApplicationActions(ports) {
  const {
    state, projPanel, editSide, holdSide, confirmSide,
    releaseTargetSettings, VIEWS,
    TASK_PANES, syncAcceptance, syncPlan, syncImpl, toast,
    renderHolds, renderBatchDrawer, refreshCronTasks, syncCronBanner, renderProjScanBar, renderProjPanelList, projNotice,
    shortProject, renderProjectSel, updateSearchPlaceholder, syncProjectUrl, initFileBoard,
    renderSettingsView, renderBoard, closeDocCtxMenu, renderDrawerEmpty, setEditBusy,
    restoreEditFocus, renderConfirmForm, setConfirmPanelView, showProjTarget, focusProjPath,
    showConfirmReadError, showDrawerLoading,
    hideDrawer, showEditPanel, hideEditPanel, showHoldPanel, hideHoldPanel,
    showConfirmPanel, hideConfirmPanel, paintView, showProjBatchConfirm, hideProjBatchConfirm,
    showProjRemoveConfirm, hideProjRemoveConfirm, projSetBusy, uiConfirm, showDispatchBadge,
    uiDeleteBlocked, paintDeleteBusy, // REQ-20261126-005：删除被工作区核对阻止的对话框 + 忙态重绘
    uiDeleteForceConfirm, // REQ-20261216-013：强制删除的危险二次确认框
    paintRunLog, paintProbeBusy, bindSearchOnce, syncSearchClearBtn, renderGlobalView,
    showGlobalPanel, hideGlobalPanel, copyDispatchText, copyPlain, uiCopyBox,
    showProjPanel, rememberNavigation, clearProjectPreviewView, hideProjectManagementPanel, restoreProjectManagementFocus,
    collectHoldAnswers, holdPanelMsg,
    setHoldSaveBusy, setHoldPanelView, renderHoldQuestions, renderHoldProgress, requestSessionOpen,
    setQuickEntryBusy, closeModal, setNewFormBusy, prepareEditRead, setEditView,
    fillEditForm, editReadError, renderDrawer, activateDrawerTab, showDocPlaceholder,
    renderItemDoc, showUiDemoLoading, showUiDemoFrame, showUiDemoFailed, focusEditTitle, editMsg, openEditPanel, readEditInput,
    showDocState, // REQ-20261125-005：工作区文档错误态（缺文档 / 读取失败）
    beginConfirmContinue, collectAnalysisAnswers, confirmPanelMsg, endConfirmContinue, renderConfirmResumeCard,
    readConfirmNote, setConfirmButtonsDisabled, setConfirmCancelBusy, restoreSearchInput, restoreGlobalSearchInput, clearSearchInput,
    markConnection, readSearchQuery, refreshReqDiscussions, renderSearchHits, setSearchLoading,
    renderNewProjBanner, renderConfirmArea, paintSettingsView, hideBoard,
    renderBetaBadge, // REQ-20261206-002：beta 徽标随健康结论增删（View 渲染，action 透传 health）
    renderBetaTitle, // REQ-20261210-007：标签页标题 beta 字样随健康结论开合（View 渲染，action 透传 health）
    renderProjectTitle, // REQ-20261216-010：标签页标题项目名段随当前项目补绘（View 渲染，action 透传当前项目）
    renderFeedbackEntry, // REQ-20261126-002：反馈入口随健康载荷显隐（View 渲染，action 透传 health）
    showScheduledReleaseReminder, // REQ-20261210-013：定时发布提醒提示框（View 自绘弹层）
  } = ports;
  let newFormActionsInstance, itemInteractionActionsInstance, confirmInteractionActionsInstance, boardInteractionActionsInstance;
  function appActions() {
    return window.ATBActions.app.createAppActions({
      state,
      projPanel,
      editSide,
      holdSide,
      confirmSide,
      projectComponents: (...args) => projectComponents(...args),
      taskComponents: (...args) => taskComponents(...args),
      holdComponents: (...args) => holdComponents(...args),
      confirmComponents: (...args) => confirmComponents(...args),
      syncAcceptance,
      syncPlan,
      syncImpl,
      toast,
      renderHolds,
      confirmDoneGuard: (...args) => holdInteractionActions().confirmDoneGuard(...args),
      postTransition: (...args) => i_postTransition(...args),
      renderBatchDrawer,
      appendRunLog: (...args) => appActions().readRunLog(...args),
      renderProjScanBar,
      renderProjPanelList,
      projNotice,
      closeProjPanel: (...args) => appActions().closeProjectPanel(...args),
      switchProject: (...args) => i_switchProject(...args),
      shortProject,
      refreshHealth: (...args) => refreshHealth(...args),
      poll: (...args) => boardInteractionActions().poll(...args),
      renderProjectSel,
      updateSearchPlaceholder,
      syncProjectUrl,
      initFileBoard,
      renderSettingsView,
      scopeIdsFor: (...args) => i_scopeIdsFor(...args),
      renderBoard,
      refreshDrawer: (...args) => itemInteractionActions().refreshDrawer(...args),
      renderDrawer: (...args) => renderDrawerKeepDoc(...args), // REQ-20261130-005：详情提交状态展开/收起开关即时重绘（与提交状态刷新同口径，重建后重载当前文档）
      closeDocCtxMenu,
      renderDrawerEmpty,
      loadEditContent: (...args) => itemInteractionActions().loadEditContent(...args),
      descHeadingOf: (...args) => window.ATBActions.items.descHeadingOf(...args),
      setEditBusy,
      restoreEditFocus,
      loadHoldQuestions: (...args) => holdInteractionActions().loadHoldQuestions(...args),
      renderConfirmForm,
      setConfirmPanelView,
      showProjTarget,
      focusProjPath,
      showConfirmReadError,
      showDrawerLoading,
      hideDrawer,
      showEditPanel,
      hideEditPanel,
      showHoldPanel,
      hideHoldPanel,
      showConfirmPanel,
      hideConfirmPanel,
      VIEWS,
      paintView,
      TASK_PANES,
      showProjBatchConfirm,
      hideProjBatchConfirm,
      showProjRemoveConfirm,
      hideProjRemoveConfirm,
      projSetBusy,
      uiConfirm,
      showDispatchBadge,
      paintRunLog,
      paintProbeBusy,
      bindSearchOnce,
      boardInteractionActions: (...args) => boardInteractionActions(...args),
      applyViewSnapshot: (...args) => boardInteractionActions().applyViewSnapshot(...args),
      loadDispatchSettings: (...args) => settingsInteractionActions().loadDispatchSettings(...args),
      runSearch: (...args) => boardInteractionActions().runSearch(...args),
      clearSearch: (...args) => boardInteractionActions().clearSearch(...args),
      syncSearchClearBtn,
      refreshGlobal: (...args) => taskInteractionActions().refreshGlobal(...args),
      refreshCronTasks: (...args) => refreshCronTasks(...args), // BUG-20261212-006：定时任务页签自己取数的入口
      renderGlobalView,
      showGlobalPanel,
      hideGlobalPanel,
      copyDispatchText,
      copyPromptAndOpenSession: (...args) => taskInteractionActions().copyPromptAndOpenSession(...args),
      copyPlain,
      uiCopyBox,
      showProjPanel,
      rememberNavigation,
      retryWorkspaceCleanup: (...args) => itemInteractionActions().retryWorkspaceCleanup(...args),
      loadDoc: (...args) => itemInteractionActions().loadDoc(...args),
      loadReleaseTargetSettings: (...args) => settingsInteractionActions().loadReleaseTargetSettings(...args),
      refreshCommitStatus: (...args) => refreshCommitStatus(...args),
      clearProjectPreviewView,
      newFormActions: (...args) => newFormActions(...args),
      hideProjectManagementPanel,
      restoreProjectManagementFocus
    });
  }
  function settingsInteractionActions() {
    return window.ATBActions.settings.createSettingsInteractionActions({
      state,
      refreshGitState: (...args) => appActions().refreshGitState(...args),
      refreshLayoutState: (...args) => appActions().refreshLayoutState(...args),
      ensureTaskSettings: (...args) => appActions().ensureTaskSettings(...args),
      switchProject: (...args) => i_switchProject(...args),
      setView: (...args) => appActions().setView(...args),
      releaseTargetSettings,
      paintSettingsView: paintSettingsView,
      openBuildRelease: (id) => appActions().openBuildRelease(id)
    });
  }
  function holdInteractionActions() {
    return window.ATBActions.holds.createHoldInteractionActions({
      state,
      holdSide,
      collectHoldAnswers,
      holdPanelMsg,
      setHoldSaveBusy,
      setHoldPanelView,
      renderHoldQuestions,
      renderHoldProgress,
      refreshHolds: (...args) => refreshHolds(...args),
      poll: (...args) => boardInteractionActions().poll(...args),
      refreshAfterTransition: (...args) => appActions().refreshAfterTransition(...args),
      toast,
      uiConfirm
    });
  }
  function taskInteractionActions() {
    return window.ATBActions.tasks.createTaskInteractionActions({
      state,
      toast,
      requestSessionOpen,
      setQuickEntryBusy,
      syncAcceptance,
      copyDispatchText,
      uiConfirm,
      refreshBatch: (...args) => appActions().refreshBatch(...args),
      refreshRefine: (...args) => appActions().refreshRefine(...args),
      refreshSummary: (...args) => appActions().refreshSummary(...args),
      refreshTranslate: (...args) => appActions().refreshTranslate(...args),
      gotoRuns: (...args) => appActions().gotoRuns(...args),
      renderGlobalView
    });
  }
  // REQ-20261210-013 定时发布提醒：提示框展示与跳转发布模块归 View（ports 注入两个回调），
  // 何时弹 / 是否已弹过的判定归定时发布域 action。
  function scheduledReleaseInteractionActions() {
    return window.ATBActions.scheduledRelease.createScheduledReleaseInteractionActions({
      state,
      showReminderDialog: (...args) => showScheduledReleaseReminder(...args),
      gotoBuildRelease: (id) => appActions().openSearchBuildHit(id),
    });
  }
  function newFormActions() {
    if (!newFormActionsInstance) newFormActionsInstance = window.ATBActions.items.createNewFormActions({
      state,
      toast,
      closeModal,
      setView: (...args) => appActions().setView(...args),
      poll: (...args) => boardInteractionActions().poll(...args),
      setBusy: (busy) => { appActions().setShotBusy(busy); setNewFormBusy(busy); },
      revealDiscussion: (id) => window.pkg_ATBOncall?.reveal(id)
    });
    return newFormActionsInstance;
  }
  function itemInteractionActions() {
    if (!itemInteractionActionsInstance) itemInteractionActionsInstance = window.ATBActions.items.createItemInteractionActions({
      prepareEditRead,
      setEditView,
      fillEditForm,
      editReadError,
      renderDrawer,
      activateDrawerTab,
      showDocPlaceholder,
      renderItemDoc,
      showDocState,
      showUiDemoLoading,
      showUiDemoFrame,
      showUiDemoFailed,
      focusEditTitle,
      acceptItems: (...args) => i_acceptItems(...args),
      closeDrawer: (...args) => appActions().closeDrawer(...args),
      closeEditPanel: (...args) => appActions().closeEditPanel(...args),
      confirmDoneGuard: (...args) => holdInteractionActions().confirmDoneGuard(...args),
      editMsg,
      editSide,
      openEditPanel,
      poll: (...args) => boardInteractionActions().poll(...args),
      postTransition: (...args) => i_postTransition(...args),
      readEditInput,
      refreshAfterTransition: (...args) => appActions().refreshAfterTransition(...args),
      refreshDrawer: (...args) => itemInteractionActions().refreshDrawer(...args),
      removeFromPlan: (...args) => removeFromPlan(...args),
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
    });
    return itemInteractionActionsInstance;
  }
  function confirmInteractionActions() {
    if (!confirmInteractionActionsInstance) confirmInteractionActionsInstance = window.ATBActions.confirms.createConfirmInteractionActions({
      beginConfirmContinue,
      collectAnalysisAnswers,
      confirmAttrOf: (...args) => appActions().confirmAttrOf(...args),
      confirmComponents: (...args) => confirmComponents(...args),
      confirmPanelMsg,
      confirmReqErr: (...args) => window.ATBActions.confirms.confirmRequestError(...args),
      confirmSide,
      endConfirmContinue,
      renderConfirmResumeCard,
      copyDispatchText,
      loadConfirmDetail: (...args) => appActions().loadConfirmDetail(...args),
      poll: (...args) => boardInteractionActions().poll(...args),
      readConfirmNote,
      refreshConfirms: (...args) => appActions().refreshConfirms(...args),
      setConfirmButtonsDisabled,
      // BUG-20261128-006 解除挂起：确认对话框与「解除挂起」按钮在途态（按钮文字 / 停用）由 View 提供
      setConfirmCancelBusy,
      state,
      toast,
      uiConfirm
    });
    return confirmInteractionActionsInstance;
  }
  function boardInteractionActions() {
    if (!boardInteractionActionsInstance) boardInteractionActionsInstance = window.ATBActions.board.createBoardInteractionActions({
      VIEWS, TASK_PANES,
      restoreSearchInput,
      restoreGlobalSearchInput,
      restoreModule: (...args) => appActions().restoreModule(...args),
      openDrawer: (...args) => appActions().openDrawer(...args),
      activateDrawerTab,
      clearSearchInput,
      detectNewItem: (...args) => detectNewItem(...args),
      refreshDrawer: (...args) => itemInteractionActions().refreshDrawer(...args),
      markConnection,
      readSearchQuery,
      refreshBatch: (...args) => appActions().refreshBatch(...args),
      refreshCodexPending: (...args) => appActions().refreshCodexPending(...args),
      refreshCommitStatus: (...args) => refreshCommitStatus(...args),
      refreshGlobal: (...args) => taskInteractionActions().refreshGlobal(...args),
      refreshCronTasks: (...args) => refreshCronTasks(...args),
      // REQ-20261210-013：轮询提醒经实例通道转发——scheduledRelease getter 挂在本工厂返回的实例上
      //（window.ATBActions.application 是工厂对象，直接取 .scheduledRelease 恒 undefined），
      // 与 SC-5 启动按钮路径同源，board 轮询侧经此回调调用 pollReminder。
      pollScheduledReleaseReminder: (...args) => scheduledReleaseInteractionActions().pollReminder(...args),
      refreshHolds: (...args) => refreshHolds(...args),
      refreshReqDiscussions,
      refreshSummary: (...args) => appActions().refreshSummary(...args),
      refreshTranslate: (...args) => appActions().refreshTranslate(...args),
      renderBatchDrawer,
      renderBoard,
      renderSearchHits,
      setSearchLoading,
      state,
      syncSearchClearBtn
    });
    return boardInteractionActionsInstance;
  }
  function projectComponents() {
    return {
      state,
      projPanel,
      renderNewProjBanner,
      renderBetaBadge,
      renderBetaTitle, // REQ-20261210-007：注册表重拉 / 项目切换同步标签页标题 beta 字样
      renderProjectTitle, // REQ-20261216-010：boot 项目落定 / 移出进空态后按当前项目补绘标题项目名段
      renderFeedbackEntry, // REQ-20261126-002：注册表重拉 / 项目切换同步反馈入口显隐与目标条
      renderProjectSel,
      renderBoard,
      setView: (...args) => appActions().setView(...args),
      hideBoard: hideBoard,
      rememberProject: (p) => window.ATBActions.project.rememberProjectChoice(p),
      forgetProjectChoice: () => window.ATBActions.project.rememberProjectChoice(null),
      syncProjectUrl,
      closeDrawer: (...args) => appActions().closeDrawer(...args),
      closeBatchDrawer: (...args) => closeBatchDrawer(...args),
      renderSearchHits,
      runSearch: (...args) => boardInteractionActions().runSearch(...args),
      resetModulesForProject: (p) => appActions().resetModulesForProject(p),
      poll: (...args) => boardInteractionActions().poll(...args),
      // REQ-20260910-010：重新检测更新状态，不执行移出，旧确认区随之失效；silent=true 为
      // 移出后的静默复扫（成功时不清结果提示，不出「检测中」提示）
      onScanStart: (options) => appActions().projectScanStarted(options),
    };
  }
  function taskComponents() {
    // BUG-20261212-007：syncCronBanner 供当前轮数据收敛后就地同步 AI 页签横幅（不整板重建面板）
    return { state, renderBatchDrawer, syncCronBanner };
  }
  function confirmComponents() {
    return { state, renderConfirmArea };
  }
  function holdComponents() {
    return { state, renderHolds };
  }
  // 提交状态相关重建统一走这里：抽屉整体重建后需要重新加载当前文档；REQ-20261130-005 起
  // 详情「提交状态」展开/收起开关的即时重绘也经它，避免重建后文档区丢内容。
  function renderDrawerKeepDoc() {
    renderDrawer();
    const { doc, tab } = state.drawer;
    if (doc && doc === tab) return itemInteractionActions().loadDoc(doc, false);
  }
  function commitComponents() {
    return { state, renderBoard, renderDrawer: renderDrawerKeepDoc };
  }
  function batchComponents() {
    return {
      state,
      candidates: {
        acceptance: () => i_submittedItems(),
        plan: () => i_planCandidates(),
        impl: () => i_implCandidates(),
      },
      sync: {
        acceptance: () => syncAcceptance(),
        plan: (notify = false) => syncPlan(notify),
      },
      toast: (msg, isErr, action) => toast(msg, isErr, action),
      undoActionTo: (id, undoTo) => itemInteractionActions().undoActionTo(id, undoTo),
      poll: () => boardInteractionActions().poll(),
    };
  }
  async function refreshHealth() {
    // 注册表重拉委托 action（refreshProjectRegistry）：loading 占位 → ok/empty/error 状态机
    // 与选择器/目标条回调均由 action 驱动；返回 health 载荷供 boot 提取 defaultProject。
    return window.ATBActions.project.refreshProjectRegistry(projectComponents());
  }
  async function i_switchProject(p) {
    // 切换业务委托 action：按项目隔离重置全部业务态 → 注册表重拉 → 跨模块重置 → 首轮刷新
    // 与快照覆盖（详见 actions/project.mjs switchProject 契约；空目标/同名由 action 幂等早退）。
    await window.ATBActions.project.switchProject(projectComponents(), p);
  }
  function i_searchVisibleItems(items) {
    return window.ATBActions.items.searchVisibleItems({ state }, items);
  }
  function detectNewItem(b) {
    return window.ATBActions.board.registerItemBaseline({ state }, b);
  }
  function applyReqFilter(items) {
    return window.ATBActions.board.filterBoardItems({ state }, items);
  }
  function i_scopeIdsFor(id) {
    return window.ATBActions.items.scopeIdsFor({ state }, id);
  }
  function i_drawerNeighbors() {
    return window.ATBActions.items.drawerNeighbors({ state });
  }
  function i_submittedItems() {
    return window.ATBActions.items.submittedItems({ state });
  }
  function i_currentLaneSelection() {
    return window.ATBActions.items.currentLaneSelection({ state });
  }
  async function i_acceptItems(ids, { single = false } = {}) {
    // 批量委托 action：防重入 / 资格过滤 / 项目身份守卫 / 失败保留勾选 / single 撤销全在 action
    return window.ATBActions.items.acceptItems(batchComponents(), ids, { single });
  }
  async function i_postTransition(id, to, opts = {}) {
    return window.ATBActions.items.postTransition({ state }, id, to, opts);
  }
  async function refreshHolds() {
    return window.ATBActions.holds.refreshHoldList(holdComponents());
  }
  function i_implCandidates() {
    return window.ATBActions.items.implCandidates({ state }); // 资格口径归 items action（薄壳）
  }
  function i_plannedQueue() {
    return window.ATBActions.items.plannedQueue({ state });
  }
  async function removeFromPlan(ids, { single = false } = {}) {
    // 批量委托 action：资格过滤（开发中单出局并附注）/ single 撤销 / 失败保留勾选全在 action
    return window.ATBActions.items.removeFromPlanItems(batchComponents(), ids, { single });
  }
  function i_planCandidates() {
    return window.ATBActions.items.planCandidates({ state }); // 资格口径归 items action（薄壳）
  }
  async function moveToPlan(ids) {
    // 批量委托 action：资格过滤 / 完成计数 / 失败保留勾选 / 完成刷新全在 action
    return window.ATBActions.items.moveToPlanItems(batchComponents(), ids);
  }
  async function rejectToSubmitted(ids) {
    // 批量委托 action：资格过滤（完善中单被服务端拦截计失败）/ 失败保留勾选全在 action
    return window.ATBActions.items.rejectToSubmittedItems(batchComponents(), ids);
  }
  function i_buildDocRef({ id, name, path, start, end, text, workspace }) {
    return window.ATBActions.items.buildDocRef({ id, name, path, start, end, text, workspace });
  }
  function i_shotValidate(name, size) {
    return window.ATBActions.items.shotValidate(name, size, appActions().shotDraft().shots.length);
  }
  async function shotServeSupportsAttachments() {
    return window.ATBActions.items.itemAttachmentSupport({ state }); // 预检判定归条目域（薄壳）
  }
  async function discussionServeSupportsAttachments() {
    return window.ATBActions.items.discussionAttachmentSupport({ state }); // 预检判定归条目域（薄壳）
  }
  function closeBatchDrawer() {
    // 页面化后不再有抽屉遮罩；保留状态重置供项目切换复用
    appActions().closeBatch();
  }
  async function i_refreshWorkspaceApps(force = false) {
    return window.ATBActions.project.refreshWorkspaceApps(taskComponents(), { force });
  }
  async function refreshCommitStatus() {
    return window.ATBActions.git.refreshCommitStatusData(commitComponents());
  }
  function saveFileSnapshot() { window.ATBActions.board.saveViewSnapshot({ state }); }
  // 先补齐共享面板默认值，避免其他域捕获尚未初始化的请求代号。
  appActions();
  return {
    get app() { return appActions(); },
    get settings() { return settingsInteractionActions(); },
    get holds() { return holdInteractionActions(); },
    get tasks() { return taskInteractionActions(); },
    get scheduledRelease() { return scheduledReleaseInteractionActions(); },
    get newForm() { return newFormActions(); },
    get items() { return itemInteractionActions(); },
    get confirms() { return confirmInteractionActions(); },
    get board() { return boardInteractionActions(); },
    refreshHealth,
    switchProject: i_switchProject,
    searchVisibleItems: i_searchVisibleItems,
    detectNewItem,
    applyReqFilter,
    scopeIdsFor: i_scopeIdsFor,
    drawerNeighbors: i_drawerNeighbors,
    submittedItems: i_submittedItems,
    currentLaneSelection: i_currentLaneSelection,
    acceptItems: i_acceptItems,
    postTransition: i_postTransition,
    refreshHolds,
    implCandidates: i_implCandidates,
    plannedQueue: i_plannedQueue,
    removeFromPlan,
    planCandidates: i_planCandidates,
    moveToPlan,
    rejectToSubmitted,
    buildDocRef: i_buildDocRef,
    shotValidate: i_shotValidate,
    shotServeSupportsAttachments,
    discussionServeSupportsAttachments,
    closeBatchDrawer,
    refreshWorkspaceApps: i_refreshWorkspaceApps,
    refreshCommitStatus,
    saveFileSnapshot
  };
}

// REQ-20261007-001（AM-08）：测试证据域装配适配器——延迟实例化 testing 域，供装配层
//（View / 应用装配）组合到详情与页签接线；迟到结果按「项目 | 条目」键隔离（testing 域合同）。
// 独立导出而非改 createApplicationActions：工厂内全部委托函数属既有覆盖口径，不宜整体重测。
function f_createTestingDomain({ state }) {
  let instance = null;
  return {
    get actions() {
      if (!instance) instance = window.ATBActions.testing.createTestingActions({ state });
      return instance;
    },
  };
}

// 内部：聚合本域 action，供同包桥接层通过具名导入使用。
export const i_applicationActions = { createApplicationActions: f_createApplicationActions, createTestingDomain: f_createTestingDomain };
