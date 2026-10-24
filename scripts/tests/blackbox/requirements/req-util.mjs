// 需求页面公共方法：条目定位、状态读取与页面操作。
import { expect } from '@playwright/test';
import { openBoard, BOARD_ROOT } from '../utils.mjs';

/** requirements 用例统一入口：process 后端（REQ-20261024-001，根治 vm SIGSEGV）。 */
export async function openReqBoard(t, provided = {}) {
  return openBoard(t, { backend: 'process', ...provided });
}

/** 界面选择器常量表：按语义命名，用例 locator(SEL.xxx) 直接可读；动态选择器见下方工厂函数。 */
export const SEL = {
  // 全局反馈
  toast: '#toast',
  toastAction: '#toast .toast-act',
  // 搜索与排序
  searchInput: '#searchInput',
  searchFeedback: '#searchFeedback',
  searchRetry: '#searchFeedback .hits-retry',
  searchClear: '#searchClear',
  sortSelect: '#reqSort',
  // 列表与档位
  board: '#board',
  reqList: '#reqList',
  reqRows: '#reqList .req-row',
  listCheckedInputs: '#reqList input:checked',
  cardTitle: '#reqList .card-title',
  cardTitleImage: '#reqList .card-title img',
  reqCount: '#reqCount',
  laneChips: '#filterBar .filter-chip',
  laneCounts: '#filterBar .filter-count',
  laneChipOf: key => `#filterBar [data-filter="${key}"]`,
  pollState: '#pollState',
  // 空态与初始化
  initCard: '#initCard',
  initButton: '#btnInit',
  noProjectCard: '#noProjectCard',
  // 批量选择条
  selectionBar: '#selGroup',
  selectionCount: '#selCount',
  selectAllButton: '#selectOperable',
  selectNoneButton: '#selectNone',
  acceptSelectedButton: '#acceptSelected',
  planAddButton: '#planAdd',
  planRemoveButton: '#planRemove',
  planRejectButton: '#planReject',
  batchResult: '#acceptResult',
  // 快捷入口与视图
  laneQuickEntry: '#laneQuickEntry',
  reqView: '#reqView',
  runsView: '#runsView',
  batchDrawer: '#batchDrawer',
  // 详情抽屉
  drawer: '#drawer',
  drawerTitle: '#drawer h2',
  drawerHeadTitle: '#drawer .drawer-head h2',
  drawerItemId: '#drawer .cid',
  drawerInfoPane: '#drawer [data-pane="info"]',
  drawerCloseButton: '#drawerClose',
  drawerBugList: '#drawer .bug-list',
  drawerRenameButton: '#drawer [data-rename-id]',
  drawerDeleteButton: '#drawer [data-delete-id]',
  drawerPrevNav: '#drawer [data-nav="prev"]',
  drawerNextNav: '#drawer [data-nav="next"]',
  drawerNavPos: '.drawer-nav-pos',
  narrowMask: '#mask',
  // 文档区
  docView: '#docView',
  docImage: '#docView img',
  docLink: '#docView a',
  docParagraph: '#docView p',
  // 编辑面板
  editModal: '#editModalWrap',
  editForm: '#editForm',
  editSaveButton: '#editSave',
  editCancelButton: '#editCancel',
  editCloseButton: '#editClose',
  editMessage: '#editMsg',
  editError: '#editErrorText',
  editRetryButton: '#editRetry',
  editLoading: '#editLoading',
  editTitleInput: '#eTitle',
  editDescInput: '#eDesc',
  renameButton: '[data-rename-id]',
  deleteButton: '[data-delete-id]',
  // 新建面板
  newButton: '#btnNew',
  newModal: '#modalWrap',
  newCancelButton: '#modalCancel',
  newForm: '#newForm',
  newTitleInput: '#fTitle',
  newDescInput: '#fDesc',
  newDescLabel: '#fDescLabel',
  newTypeSelect: '#fType',
  newSubmitButton: '#fSubmit',
  newSubmitAcceptButton: '#fSubmitAccept',
  newProjectBanner: '#newProjBanner',
  shotFileInput: '#fShotFile',
  shotCount: '#fShotCount',
  shotError: '#fShotError',
  shotPreview: '#shotPreview',
  shotPreviewName: '#shotPreviewName',
  shotPreviewImage: '#shotPreviewBody img',
  // 依赖与条目模型
  depSettingsToggle: '#depSettings > summary',
  depOptions: '#depList input',
  depFilter: '#depFilter',
  depSaveButton: '#depSave',
  depError: '#depError',
  itemModelToggle: '#cxItemModel > summary',
  itemModelMode: '#cxItemModelMode',
  itemModelId: '#cxItemModelId',
  itemModelEffort: '#cxItemEffortId',
  itemModelSaveButton: '#cxItemModelSave',
  itemModelForm: '#cxItemModelForm',
  itemModelError: '#cxItemModelError',
  // 待决（hold）
  holdArea: '#holdArea',
  holdAreaRetry: '#holdArea [data-hold-retry]',
  holdForm: '#holdForm',
  holdPanelSave: '#holdPanelSave',
  holdPanelCancel: '#holdPanelCancel',
  holdPanelMessage: '#holdPanelMsg',
  holdPanelError: '#holdPanelErrorText',
  holdPanelRetry: '#holdPanelRetry',
  holdCardOf: id => `[data-hold-id="${id}"]`,
  holdAnswerButton: '[data-hold-answer]',
  holdTimelineToggle: '[data-hold-toggle]',
  holdResumeButton: '[data-hold-resume]',
  holdFoldButton: '[data-hold-fold]',
  // 提交徽标与完善
  commitHashBadge: '[data-copy-hash]',
  commitRetryBadge: '[data-commit-retry]',
  refineBadge: '.refine-badge',
  refineBadgeLink: '[data-goto-refine]',
  // 项目管理
  projectManageButton: '#btnProjManage',
  projectManageOpenButton: '#btnOpenProjManage',
  projectModal: '#projModalWrap',
  projectModalClose: '#projClose',
  projectRemoveConfirm: '#projRemoveOk',
  projectSelect: '#projectSel',
  projectRemoveOf: root => `[data-pj-remove="${root}"]`,
  // 快捷键帮助与灯箱
  shortcutHelp: '#shortcutHelpWrap',
  lightbox: '#oncallLightbox',
};

/** 详情抽屉文档页签选择器。 */
export const drawerTab = name => `#drawer [data-tab="${name}"]`;

/** 详情抽屉跳转入口选择器（如下属 Bug、完善徽标）。 */
export const drawerGoto = id => `#drawer [data-goto="${id}"]`;

/** 详情抽屉状态操作按钮选择器（如 accepted/planned/submitted/done/in-progress）。 */
export const drawerAct = status => `#drawer [data-act="${status}"]`;

/** 依赖候选列表中指定条目的复选框选择器。 */
export const depOption = id => `#depList input[value="${id}"]`;

/** 待决问题输入框选择器。 */
export const holdQuestion = qid => `[data-hq="${qid}"]`;

/** 待决问题补充说明输入框选择器。 */
export const holdQuestionNote = qid => `[data-hq-note="${qid}"]`;

/** 搜索反馈区的文档命中条目选择器（README.md 命中）。 */
export const searchDocHit = id => `#searchFeedback [data-hit-id="${id}"][data-hit-doc="README.md"]`;

/** 列表行按单号定位（跨页面场景，row() 绑定 fixture.page 时使用）。 */
export const rowOf = id => `#reqList [data-id="${id}"]`;

/** 列表行「接受」按钮按单号定位。 */
export const rowAcceptOf = id => `#reqList [data-accept-id="${id}"]`;

export function itemDirectory(it) {
  const folder = it.type === 'bug' ? 'bugs' : 'requirements';
  return `${BOARD_ROOT}/data/${folder}/${it.id}`;
}

export async function lane(fixture, key) {
  const button = fixture.page.locator(SEL.laneChipOf(key));
  await button.click();
  await expect(button).toHaveClass(/active/);
}

export function row(fixture, id) {
  return fixture.page.locator(`#reqList .req-row[data-id="${id}"]`);
}

export function readState(fixture, id) {
  return JSON.parse(fixture.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/status/${id}.json`));
}

export function readItems(fixture) {
  return fixture.environment.fs.listDir(`${BOARD_ROOT}/runtime/status`).map(name =>
    JSON.parse(fixture.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/status/${name}`)));
}

export async function openItem(fixture, id) {
  await row(fixture, id).click();
  await expect(fixture.page.locator(SEL.drawerTitle)).toBeVisible();
  await expect(fixture.page.locator(SEL.drawerItemId).first()).toHaveText(id);
}
