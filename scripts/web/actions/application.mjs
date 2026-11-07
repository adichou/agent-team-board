// 应用 action 的统一装配入口：业务域互相调用，View 只提供输入与显示能力。
export function createApplicationActions(ports) {
  const {
    state, projPanel, editSide, holdSide, confirmSide,
    homepageSettings, releaseTargetSettings, VIEWS, HIDDEN_VIEWS, HIDDEN_VIEW_LABEL,
    TASK_PANES, syncAcceptance, syncPlan, syncImpl, toast,
    renderHolds, renderBatchDrawer, renderProjScanBar, renderProjPanelList, projNotice,
    shortProject, renderProjectSel, updateSearchPlaceholder, syncProjectUrl, initFileBoard,
    renderSettingsView, renderBoard, closeDocCtxMenu, renderDrawerEmpty, setEditBusy,
    restoreEditFocus, renderConfirmForm, setConfirmPanelView, showProjTarget, focusProjPath,
    showConfirmReadError, showItemPolicy, showPolicyError, showModelError, showDrawerLoading,
    hideDrawer, showEditPanel, hideEditPanel, showHoldPanel, hideHoldPanel,
    showConfirmPanel, hideConfirmPanel, paintView, showProjBatchConfirm, hideProjBatchConfirm,
    showProjRemoveConfirm, hideProjRemoveConfirm, projSetBusy, uiConfirm, showDispatchBadge,
    paintRunLog, paintProbeBusy, bindSearchOnce, syncSearchClearBtn, renderGlobalView,
    showGlobalPanel, hideGlobalPanel, copyDispatchText, copyPlain, uiCopyBox,
    showProjPanel, rememberNavigation, clearProjectPreviewView, hideProjectManagementPanel, restoreProjectManagementFocus,
    renderBanner, scrollLastLayer, showFile, collectHoldAnswers, holdPanelMsg,
    setHoldSaveBusy, setHoldPanelView, renderHoldQuestions, renderHoldProgress, requestSessionOpen,
    setQuickEntryBusy, closeModal, setNewFormBusy, prepareEditRead, setEditView,
    fillEditForm, editReadError, renderDrawer, activateDrawerTab, showDocPlaceholder,
    renderItemDoc, showUiDemoLoading, showUiDemoFrame, showUiDemoFailed, focusEditTitle, editMsg, openEditPanel, readEditInput,
    beginConfirmContinue, collectAnalysisAnswers, confirmPanelMsg, endConfirmContinue, renderConfirmResumeCard,
    readConfirmNote, setConfirmButtonsDisabled, restoreSearchInput, restoreGlobalSearchInput, clearSearchInput,
    markConnection, readSearchQuery, refreshReqDiscussions, renderSearchHits, setSearchLoading,
    renderNewProjBanner, renderConfirmArea, paintSettingsView, hideBoard,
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
      postTransition: (...args) => postTransition(...args),
      renderBatchDrawer,
      appendRunLog: (...args) => appActions().readRunLog(...args),
      renderProjScanBar,
      renderProjPanelList,
      projNotice,
      closeProjPanel: (...args) => appActions().closeProjectPanel(...args),
      switchProject: (...args) => switchProject(...args),
      shortProject,
      refreshHealth: (...args) => refreshHealth(...args),
      poll: (...args) => boardInteractionActions().poll(...args),
      renderProjectSel,
      updateSearchPlaceholder,
      syncProjectUrl,
      initFileBoard,
      renderSettingsView,
      scopeIdsFor: (...args) => scopeIdsFor(...args),
      renderBoard,
      refreshDrawer: (...args) => itemInteractionActions().refreshDrawer(...args),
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
      showItemPolicy,
      showPolicyError,
      showModelError,
      showDrawerLoading,
      hideDrawer,
      showEditPanel,
      hideEditPanel,
      showHoldPanel,
      hideHoldPanel,
      showConfirmPanel,
      hideConfirmPanel,
      VIEWS,
      HIDDEN_VIEWS,
      HIDDEN_VIEW_LABEL,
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
      renderGlobalView,
      showGlobalPanel,
      hideGlobalPanel,
      copyDispatchText,
      copyPromptAndOpenSession: (...args) => taskInteractionActions().copyPromptAndOpenSession(...args),
      copyPlain,
      uiCopyBox,
      showProjPanel,
      rememberNavigation,
      loadDoc: (...args) => itemInteractionActions().loadDoc(...args),
      loadHomepageSettings: (...args) => settingsInteractionActions().loadHomepageSettings(...args),
      loadReleaseTargetSettings: (...args) => settingsInteractionActions().loadReleaseTargetSettings(...args),
      refreshCommitStatus: (...args) => refreshCommitStatus(...args),
      clearProjectPreviewView,
      newFormActions: (...args) => newFormActions(...args),
      hideProjectManagementPanel,
      restoreProjectManagementFocus
    });
  }
  function fileInteractionActions() {
    return window.ATBActions.files.createFilesActions({
      state,
      renderBanner,
      scrollLastLayer,
      showFile,
      saveSnapshot: (...args) => saveFileSnapshot(...args)
    });
  }
  function settingsInteractionActions() {
    return window.ATBActions.settings.createSettingsInteractionActions({
      state,
      refreshGitState: (...args) => appActions().refreshGitState(...args),
      refreshLayoutState: (...args) => appActions().refreshLayoutState(...args),
      ensureTaskSettings: (...args) => appActions().ensureTaskSettings(...args),
      switchProject: (...args) => switchProject(...args),
      setView: (...args) => appActions().setView(...args),
      homepageSettings, releaseTargetSettings,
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
      renderGlobalView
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
      revealDiscussion: (id) => window.ATBOncall?.reveal(id)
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
      showUiDemoLoading,
      showUiDemoFrame,
      showUiDemoFailed,
      focusEditTitle,
      acceptItems: (...args) => acceptItems(...args),
      closeDrawer: (...args) => appActions().closeDrawer(...args),
      closeEditPanel: (...args) => appActions().closeEditPanel(...args),
      confirmDoneGuard: (...args) => holdInteractionActions().confirmDoneGuard(...args),
      editMsg,
      editSide,
      openEditPanel,
      poll: (...args) => boardInteractionActions().poll(...args),
      postTransition: (...args) => postTransition(...args),
      readEditInput,
      refreshAfterTransition: (...args) => appActions().refreshAfterTransition(...args),
      refreshDrawer: (...args) => itemInteractionActions().refreshDrawer(...args),
      removeFromPlan: (...args) => removeFromPlan(...args),
      restoreEditFocus,
      setEditBusy,
      state,
      toast,
      uiConfirm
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
      state,
      toast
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
      HIDDEN_VIEWS,
      detectNewItem: (...args) => detectNewItem(...args),
      refreshDrawer: (...args) => itemInteractionActions().refreshDrawer(...args),
      markConnection,
      readSearchQuery,
      refreshBatch: (...args) => appActions().refreshBatch(...args),
      refreshCodexPending: (...args) => appActions().refreshCodexPending(...args),
      refreshCommitStatus: (...args) => refreshCommitStatus(...args),
      refreshGlobal: (...args) => taskInteractionActions().refreshGlobal(...args),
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
      newBannerState: (...args) => window.ATBActions.files.newBannerState(...args),
      renderNewProjBanner,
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
    return { state, renderBatchDrawer };
  }
  function confirmComponents() {
    return { state, renderConfirmArea };
  }
  function holdComponents() {
    return { state, renderHolds };
  }
  function commitComponents() {
    return { state, renderBoard, renderDrawer };
  }
  function batchComponents() {
    return {
      state,
      candidates: {
        acceptance: () => submittedItems(),
        plan: () => planCandidates(),
        impl: () => implCandidates(),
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
  async function switchProject(p) {
    // 切换业务委托 action：按项目隔离重置全部业务态 → 注册表重拉 → 跨模块重置 → 首轮刷新
    // 与快照覆盖（详见 actions/project.mjs switchProject 契约；空目标/同名由 action 幂等早退）。
    await window.ATBActions.project.switchProject(projectComponents(), p);
  }
  function searchVisibleItems(items) {
    return window.ATBActions.items.searchVisibleItems({ state }, items);
  }
  function detectNewItem(b) {
    return window.ATBActions.board.registerItemBaseline({ state }, b);
  }
  function applyReqFilter(items) {
    return window.ATBActions.board.filterBoardItems({ state }, items);
  }
  function scopeIdsFor(id) {
    return window.ATBActions.items.scopeIdsFor({ state }, id);
  }
  function drawerNeighbors() {
    return window.ATBActions.items.drawerNeighbors({ state });
  }
  function submittedItems() {
    return window.ATBActions.items.submittedItems({ state });
  }
  function currentLaneSelection() {
    return window.ATBActions.items.currentLaneSelection({ state });
  }
  async function acceptItems(ids, { single = false } = {}) {
    // 批量委托 action：防重入 / 资格过滤 / 项目身份守卫 / 失败保留勾选 / single 撤销全在 action
    return window.ATBActions.items.acceptItems(batchComponents(), ids, { single });
  }
  async function postTransition(id, to, opts = {}) {
    return window.ATBActions.items.postTransition({ state }, id, to, opts);
  }
  async function refreshHolds() {
    return window.ATBActions.holds.refreshHoldList(holdComponents());
  }
  function implCandidates() {
    return window.ATBActions.items.implCandidates({ state }); // 资格口径归 items action（薄壳）
  }
  function plannedQueue() {
    return window.ATBActions.items.plannedQueue({ state });
  }
  async function removeFromPlan(ids, { single = false } = {}) {
    // 批量委托 action：资格过滤（开发中单出局并附注）/ single 撤销 / 失败保留勾选全在 action
    return window.ATBActions.items.removeFromPlanItems(batchComponents(), ids, { single });
  }
  function planCandidates() {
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
  function buildDocRef({ id, name, path, start, end, text }) {
    return window.ATBActions.items.buildDocRef({ id, name, path, start, end, text });
  }
  function shotValidate(name, size) {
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
  async function refreshWorkspaceApps(force = false) {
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
    get files() { return fileInteractionActions(); },
    get settings() { return settingsInteractionActions(); },
    get holds() { return holdInteractionActions(); },
    get tasks() { return taskInteractionActions(); },
    get newForm() { return newFormActions(); },
    get items() { return itemInteractionActions(); },
    get confirms() { return confirmInteractionActions(); },
    get board() { return boardInteractionActions(); },
    refreshHealth,
    switchProject,
    searchVisibleItems,
    detectNewItem,
    applyReqFilter,
    scopeIdsFor,
    drawerNeighbors,
    submittedItems,
    currentLaneSelection,
    acceptItems,
    postTransition,
    refreshHolds,
    implCandidates,
    plannedQueue,
    removeFromPlan,
    planCandidates,
    moveToPlan,
    rejectToSubmitted,
    buildDocRef,
    shotValidate,
    shotServeSupportsAttachments,
    discussionServeSupportsAttachments,
    closeBatchDrawer,
    refreshWorkspaceApps,
    refreshCommitStatus,
    saveFileSnapshot
  };
}

// REQ-20261007-001（AM-08）：测试证据域装配适配器——延迟实例化 testing 域，供装配层
//（View / 应用装配）组合到详情与页签接线；迟到结果按「项目 | 条目」键隔离（testing 域合同）。
// 独立导出而非改 createApplicationActions：工厂内全部委托函数属既有覆盖口径，不宜整体重测。
export function createTestingDomain({ state }) {
  let instance = null;
  return {
    get actions() {
      if (!instance) instance = window.ATBActions.testing.createTestingActions({ state });
      return instance;
    },
  };
}

// R8 迁移聚合导出（REQ-20261031-001）：action 桥以默认导入取本模块公共接口对象。
export default { createApplicationActions, createTestingDomain };
