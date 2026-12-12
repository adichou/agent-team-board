// 需求页面纯选择器与页面操作：零环境依赖，不 import 旧链 utils；旧链绑定项
//（openReqBoard/itemDirectory/readState/readItems）留在 req-util.mjs。
// REQ-20261124-001：搜索入口移到窗口左下角的悬浮工具条（默认收起，点击图标展开），排序入口从
// 副标题行的下拉改为筛选栏底部的图标按钮 + 选项菜单；行为不变，操作步骤多一步「先展开」。
import { expect } from '@playwright/test';

export const i_SEL = {
  // 全局反馈
  toast: '#toast',
  toastAction: '#toast .toast-act',
  // 搜索与排序
  searchInput: '#searchInput',
  searchFeedback: '#searchFeedback', // REQ-20261207-002 起反馈条移除：仅用于「元素不存在」断言
  searchPanel: '#searchPanel', // REQ-20261207-002：右侧搜索结果面板（反馈条与就地过滤的替代呈现）
  searchPanelBody: '#searchPanelBody',
  searchPanelClose: '#searchPanelClose',
  searchRetry: '#searchPanel .hits-retry',
  searchClear: '#searchClear',
  searchDock: '#searchDock',
  searchToggle: '#searchToggle',
  sortToggle: '#reqSortToggle',
  sortMenu: '#reqSortMenu',
  sortOptionOf: value => `#reqSortMenu input[data-sort="${value}"]`,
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
  // 批量操作二级菜单（BUG-20261206-001：原平铺 #selGroup 收敛为「批量操作」触发按钮 + 浮层菜单，
  // 菜单项保留原按钮 id——selectAllButton 等既有选择器指到菜单内菜单项，点前先 i_openBatchMenu）
  batchMenuToggle: '#batchMenuToggle',
  batchMenu: '#batchMenu',
  batchSelCount: '#batchSelCount',
  batchCountBadge: '#batchCountBadge',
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
  drawerTitle: '#drawer .drawer-title-row h2', // REQ-20261207-002：收窄到头部标题行容器——条目含描述/验收标准时正文还有其他 h2，#drawer h2 会命中多个元素使严格断言冲突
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
export const i_drawerTab = name => `#drawer [data-tab="${name}"]`;

/** 详情抽屉跳转入口选择器（如下属 Bug、完善徽标）。 */
export const i_drawerGoto = id => `#drawer [data-goto="${id}"]`;

/** 详情抽屉状态操作按钮选择器（如 accepted/planned/submitted/done/in-progress）。 */
export const i_drawerAct = status => `#drawer [data-act="${status}"]`;

/** 待决问题输入框选择器。 */
export const i_holdQuestion = qid => `[data-hq="${qid}"]`;

/** 待决问题补充说明输入框选择器。 */
export const i_holdQuestionNote = qid => `[data-hq-note="${qid}"]`;

/** 搜索结果面板的文档命中行选择器（README.md 命中；REQ-20261207-002 起命中从反馈条移入面板）。 */
export const i_searchDocHit = id => `#searchPanel [data-hit-id="${id}"][data-hit-doc="README.md"]`;

/** 列表行按单号定位（跨页面场景，row() 绑定 fixture.page 时使用）。 */
export const i_rowOf = id => `#reqList [data-id="${id}"]`;

/** 列表行「接受」按钮按单号定位。 */
export const i_rowAcceptOf = id => `#reqList [data-accept-id="${id}"]`;

export async function i_lane(fixture, key) {
  const button = fixture.page.locator(i_SEL.laneChipOf(key));
  await button.click();
  await expect(button, "检查当前操作结果：button").toHaveClass(/active/);
}

export function i_row(fixture, id) {
  return fixture.page.locator(`#reqList .req-row[data-id="${id}"]`);
}

/** 展开左下角的搜索工具条（REQ-20261124-001）：输入框默认收起，先点搜索图标再等输入框可见；已展开则不重复点击。 */
export async function i_openSearch(fixture) {
  const toggle = fixture.page.locator(i_SEL.searchToggle);
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
  await expect(fixture.page.locator(i_SEL.searchInput), '检查当前操作结果：搜索输入框应可见').toBeVisible();
}

/** 展开批量操作二级菜单（BUG-20261206-001）：菜单收起时先点筛选栏的「批量操作」图标展开；
 * 已展开则不重复点击。点击菜单项（全选 / 全不选 / 流转项）前必须先调用本入口。
 * 触发按钮缺失（本单行为未实现）时用短超时快速失败，不让红灯拖满默认超时。
 * BUG-20261211-006：上一轮批量流转的收尾（看板刷新返回后会收起菜单）可能恰好卡在读状态与断言之间——
 * 读到「已展开」没点，紧接着菜单被收起。断言失败且触发按钮已是「未展开」时再点一次重新断言，最多 3 次；
 * 菜单收起是一轮流转的最后一步，之后再点开不会被迟到的收起关掉，重试是安全的。 */
export async function i_openBatchMenu(fixture) {
  const toggle = fixture.page.locator(i_SEL.batchMenuToggle);
  const menu = fixture.page.locator(i_SEL.batchMenu);
  for (let attempt = 1; ; attempt++) {
    const expanded = await toggle.getAttribute('aria-expanded', { timeout: 1_000 });
    if (expanded !== 'true') await toggle.click({ timeout: 5_000 });
    try {
      await expect(menu, '检查当前操作结果：批量操作菜单应可见').toBeVisible({ timeout: 5_000 });
      return;
    } catch (error) {
      const reopened = await toggle.getAttribute('aria-expanded', { timeout: 1_000 }) === 'true';
      if (attempt >= 3 || reopened) throw error;
    }
  }
}

/** 点击批量操作菜单里的一项（BUG-20261211-006）。菜单当前是展开的才能调用；timeout 是单次点击
 * 等待可点的上限（毫秒）。点击没发出去且菜单已被收起时（上一轮流转在等待期间收尾），重新展开菜单
 * 再点一次；仍失败如实报错。只在菜单隐藏时重试：按钮因为没有勾选而禁用时菜单是开着的，照常报错。
 * Playwright 点击禁用按钮时不会发出点击，只是一直等待；菜单收起后点击以超时结束、点击事件从未派发，
 * 所以「点击失败」等价于「没点上」，重试不会多发请求。 */
export async function i_clickBatchItem(fixture, selector, { timeout = 10_000 } = {}) {
  const item = fixture.page.locator(selector);
  try {
    await item.click({ timeout });
    return;
  } catch (error) {
    if (await fixture.page.locator(i_SEL.batchMenu).isVisible()) throw error;
  }
  await i_openBatchMenu(fixture);
  await item.click({ timeout });
}

/** 在搜索框里输入关键词（REQ-20261124-001）：工具条收起时先展开，再输入；回车与断言留在用例里。 */
export async function i_search(fixture, text) {
  const toggle = fixture.page.locator(i_SEL.searchToggle);
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
  await fixture.page.locator(i_SEL.searchInput).fill(text);
}

/** 暂停页面时钟（REQ-20261208-006 统一入口）：安装 page.clock 并停在固定时刻，随例恢复。
 * 搜索框输入后有 250 毫秒的自动搜索；时钟暂停后它不会到期，「输入后按回车」恒只发一次请求，
 * 不再依赖回车能在 250 毫秒内按下（负载高时会被自动搜索抢先，请求数变成 2）。
 * 暂停时刻默认取安装时刻之后的一小时；需要特定冻结读数的用例可传 pauseAt（如确认进度卡
 * 「已运行 5 秒」按 seeded startedAt 推算）——暂停时刻不晚于安装时刻会报 Cannot fast-forward
 * to the past（安装与暂停同刻的竞态，REQ-20261208-006 陷阱 1），本入口直接拒绝。 */
export async function i_pausePageClock(t, fixture, { installAt = '2026-10-08T04:00:00Z', pauseAt } = {}) {
  const installedAt = new Date(installAt);
  const pausedAt = pauseAt === undefined ? new Date(installedAt.getTime() + 3_600_000) : new Date(pauseAt);
  if (pausedAt.getTime() <= installedAt.getTime()) {
    throw new Error(`i_pausePageClock 的暂停时刻（${pausedAt.toISOString()}）必须晚于安装时刻（${installedAt.toISOString()}）`);
  }
  await fixture.page.clock.install({ time: installedAt });
  await fixture.page.clock.pauseAt(pausedAt);
  t.after(() => fixture.page.clock.resume());
}

/** 安装保持流动的页面时钟（REQ-20261208-006 统一入口）：page.clock 装上但不暂停——时间照常
 * 流动、请求照常发出，后续 fastForward 可确定性地触发「到点才该发生」的定时器（如确认任务
 * 观察器的重查计时），不再依赖真实睡眠。安装即接管计时，时间从未停住，无需恢复。 */
export async function i_installPageClock(t, fixture) {
  await fixture.page.clock.install();
}

/** 读取搜索结果面板文本（REQ-20261207-002）：面板缺失（未实现 / 已关闭）时等待至超时并返回空串，
 * 由用例自己的 assert 判定，不抛 playwright 错误——分析阶段红灯需要 ERR_ASSERTION（refine done 口径）。 */
export function i_panelText(fixture) {
  return fixture.page.locator(i_SEL.searchPanel).innerText({ timeout: 5_000 }).catch(() => '');
}

/** 等待搜索结果面板出现指定命中行（REQ-20261207-002）：行未出现时等待至超时静默返回，
 * 是否命中交给用例的 assert 判定（红灯友好，不抛 playwright 错误）。 */
export async function i_waitPanelRow(fixture, selector, timeout = 5_000) {
  await fixture.page.locator(selector).first().waitFor({ state: 'visible', timeout }).catch(() => null);
  return fixture.page.locator(selector).count();
}

/** 选择一种排序（REQ-20261124-001）：菜单收起时先点筛选栏底部的排序图标展开，再点击该排序对应的文字选项。 */
export async function i_pickSort(fixture, value) {
  const toggle = fixture.page.locator(i_SEL.sortToggle);
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
  await fixture.page.locator(i_SEL.sortOptionOf(value)).locator('..').click();
}

/** 读取排序菜单里当前选中的排序键（如 updated-desc）；没有选中项时返回 null。 */
export function i_checkedSort(fixture) {
  return fixture.page.locator('#reqSortMenu input[data-sort]:checked').getAttribute('data-sort');
}

/** 元素中心点是否命中它自己或它的子元素：用来确认控件没被别的元素遮挡、也没被容器裁切。入参是页面定位器。 */
export function i_hitsItself(target) {
  return target.evaluate(el => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return !!hit && (hit === el || el.contains(hit));
  });
}


export async function i_openItem(fixture, id) {
  await i_row(fixture, id).click();
  await expect(fixture.page.locator(i_SEL.drawerTitle), "检查当前操作结果：fixture.page.locator(t_SEL.drawerTitle)").toBeVisible();
  await expect(fixture.page.locator(i_SEL.drawerItemId).first(), "检查当前操作结果：fixture.page.locator(t_SEL.drawerItemId).first()").toHaveText(id);
}
