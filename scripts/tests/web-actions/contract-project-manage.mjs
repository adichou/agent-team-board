import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  PROJECT_ROOT,
  runCases,
} from './utils.mjs';

const SECOND = '/mock/second';
const VANISHED = '/mock/vanished';

// 第二项目播种：标准目录形态（data/requirements + runtime/config），供导入/切换/移出用例使用。
function seedSecondProject(filesystem) {
  filesystem.mkdirSync(`${SECOND}/agent-team-board/data/requirements`, { recursive: true });
  filesystem.mkdirSync(`${SECOND}/agent-team-board/runtime/status`, { recursive: true });
  filesystem.writeFileSync(
    `${SECOND}/agent-team-board/runtime/config.json`,
    JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }),
  );
}

// 双项目注册表播种：主项目 + 已初始化的第二项目同册（切换/移出用例的注册表前提）。
function seedTwoProjects(filesystem) {
  seedSecondProject(filesystem);
  filesystem.writeFileSync(
    '/mock/registry.json',
    JSON.stringify({ version: 1, projects: [PROJECT_ROOT, SECOND] }),
  );
}

// 失效目录播种：注册表登记一个磁盘上不存在的项目根（扫描判 missing、批量移出的候选）。
function seedVanishedProject(filesystem) {
  filesystem.writeFileSync(
    '/mock/registry.json',
    JSON.stringify({ version: 1, projects: [PROJECT_ROOT, VANISHED] }),
  );
}

// 仅失效目录的注册表（当前项目自身也判 missing，默认项目根已入坟墓清单）：批量移出后
// 无可回播项目（defaultProjectRoot 不回播已移出根），走「无剩余项目」清空分支。
function seedOnlyVanishedProjects(filesystem) {
  filesystem.writeFileSync(
    '/mock/registry.json',
    JSON.stringify({ version: 1, projects: ['/mock/vanished-a', '/mock/vanished-b'], removed: [PROJECT_ROOT] }),
  );
}

// 项目域业务 action 的组件替身：主状态容器（预置脏值，验证切换隔离重置）+ 全量回调计数。
function createProjectComponents(overrides = {}) {
  const state = {
    project: PROJECT_ROOT,
    projects: [PROJECT_ROOT],
    projectsState: 'ok',
    view: 'status',
    board: { items: [{ id: 'old' }] },
    boardJson: 'stale',
    listSig: 'stale',
    knownIds: new Set(['REQ-1']),
    banner: 'stale-banner',
    // 快照读取面（buildViewSnapshot 依赖）：切换收口直调 board action saveViewSnapshot
    drawer: {},
    batch: {},
    global: { q: '' },
    acceptance: { selected: new Set(['a']), pending: true, message: 'm', failures: ['f'] },
    impl: { selected: new Set(['b']), pending: true, message: 'm', failures: ['f'] },
    plan: { selected: new Set(['c']), pending: true, message: 'm', failures: ['f'] },
    reject: { pending: true, message: 'm', failures: ['f'] },
    refine: { data: { stale: 1 }, sig: 's' },
    summary: { data: { stale: 1 }, sig: 's' },
    translate: { data: { stale: 1 }, sig: 's' },
    commitStatus: { map: { a: ['h'] }, sig: 's', loading: false, error: 'e' },
    batchData: { stale: 1 },
    batchSig: 'stale',
    search: { q: '', res: { hits: [1] }, resQ: 'old', error: 'e' },
  };
  const calls = {
    renderNewProjBanner: [], hideBoard: 0, rememberProject: [], syncProjectUrl: 0,
    closeDrawer: 0, closeBatchDrawer: 0, renderSearchHits: 0, runSearch: 0,
    resetModulesForProject: [], poll: 0,
    renderProjectSel: 0, renderBoard: 0, setView: [], forgetProjectChoice: 0, onScanStart: 0,
  };
  const components = {
    state,
    newBannerState: () => ({ layers: [], fresh: true }), // 工厂初值（含快照读取面 layers）
    renderNewProjBanner: (opts) => { calls.renderNewProjBanner.push(opts); },
    hideBoard: () => { calls.hideBoard += 1; },
    rememberProject: (p) => { calls.rememberProject.push(p); },
    syncProjectUrl: () => { calls.syncProjectUrl += 1; },
    closeDrawer: () => { calls.closeDrawer += 1; },
    closeBatchDrawer: () => { calls.closeBatchDrawer += 1; },
    renderSearchHits: () => { calls.renderSearchHits += 1; },
    runSearch: () => { calls.runSearch += 1; },
    resetModulesForProject: (p) => { calls.resetModulesForProject.push(p); },
    poll: async () => { calls.poll += 1; },
    renderProjectSel: () => { calls.renderProjectSel += 1; },
    renderBoard: () => { calls.renderBoard += 1; },
    setView: (v) => { calls.setView.push(v); },
    forgetProjectChoice: () => { calls.forgetProjectChoice += 1; },
    onScanStart: () => { calls.onScanStart += 1; },
    calls,
  };
  return Object.assign(components, overrides);
}

/**
 * 场景：切换项目全链路（业务口径：switchProject）——隔离重置、注册表重拉与回调编排。
 * 输入：双项目注册表环境；组件状态预置脏值（勾选集/搜索结果/批次账本/基线），search.q 非空；
 *   先切到第二项目，再对当前项目重复切换。
 * 预期：
 *   - 首次切换返回 switched：project 更新，勾选集/批次/提交状态/搜索结果全部清零，
 *     board/boardJson/listSig/knownIds 重置，banner 取自 newBannerState 工厂
 *   - 回调按序驱动：目标条 flash、旧板隐藏、记忆与 URL 同步、抽屉关闭、搜索重绘并重发、
 *     跨模块重置、poll 与快照落盘各一次
 *   - 注册表重拉后 projects 为双项目、projectsState ok；健康检查请求携带新项目参数
 *   - 重复切换同名返回 skipped：poll 计数不变；空目标同样 skipped 且零请求
 * 单号：REQ-20261007-001
 */
async function switchProjectIsolationAndCallbacks() {
  const environment = await bootBoardActionEnvironment({ seed: seedTwoProjects });
  const { switchProject } = environment.exports.project;
  const components = createProjectComponents();
  components.state.search.q = '排序';
  try {
    assert.deepEqual(components.state.projects, [PROJECT_ROOT], '初始基线：注册表只有主项目');

    const result = await switchProject(components, SECOND);
    assert.equal(result.switched, true, '切换应返回 switched 标记');
    assert.equal(components.state.project, SECOND, '当前项目应更新为第二项目');
    assert.equal(components.state.acceptance.selected.size, 0, '批量接受勾选应按项目清空');
    assert.equal(components.state.acceptance.pending, false, '批量接受进行中标记应复位');
    assert.equal(components.state.impl.selected.size, 0, '移出计划勾选应按项目清空');
    assert.equal(components.state.plan.selected.size, 0, '移入计划勾选应按项目清空');
    assert.equal(components.state.reject.pending, false, '批量驳回态应复位');
    assert.equal(components.state.refine.data, null, 'AI 分析面板数据应清空');
    assert.equal(components.state.summary.data, null, 'AI 总结面板数据应清空');
    assert.equal(components.state.translate.data, null, 'AI 翻译面板数据应清空');
    assert.equal(Object.keys(components.state.commitStatus.map).length, 0, '提交状态索引应清空');
    assert.equal(components.state.board, null, '旧看板数据应置空');
    assert.equal(components.state.boardJson, '', '看板签名应失效以强制整板重渲染');
    assert.equal(components.state.listSig, '', '列表签名应失效');
    assert.equal(components.state.knownIds, null, '新单基线应随项目重置');
    assert.equal(components.state.banner.fresh, true, '文件横幅应取自工厂初值（含快照读取面）');
    assert.equal(components.state.batchData, null, '批次账本应清空');
    assert.equal(components.state.batchSig, '', '批次签名应失效');
    assert.equal(components.state.search.res, null, '旧项目搜索结果应失效');
    assert.equal(components.state.search.resQ, '', '搜索结果对应词应一并失效');
    assert.equal(components.state.search.error, null, '搜索错误态应清空');

    assert.equal(components.calls.renderNewProjBanner[0]?.flash, true, '目标条应随切换即时高亮');
    assert.equal(components.calls.hideBoard, 1, '旧板画面应隐藏一次');
    assert.deepEqual(components.calls.rememberProject, [SECOND], '记忆选择应写入新项目');
    assert.equal(components.calls.syncProjectUrl, 1, 'URL 应同步一次');
    assert.equal(components.calls.closeDrawer, 1, '详情抽屉应随项目关闭');
    assert.equal(components.calls.closeBatchDrawer, 1, '任务面板应随项目关闭');
    assert.equal(components.calls.renderSearchHits, 1, '搜索结果条应重绘');
    assert.equal(components.calls.runSearch, 1, '非空搜索词应按新项目重发');
    assert.deepEqual(components.calls.resetModulesForProject, [SECOND], '跨模块钩子应收到新项目');
    assert.equal(components.calls.poll, 1, '主轮询应恰好驱动一次');
    // 切换收口直接调 board action saveViewSnapshot：重置后的默认态覆盖新项目快照
    const snapRaw = environment.sessionStorage.getItem(`atb.viewstate:${SECOND}`);
    assert.ok(snapRaw, '切换收口应落盘新项目快照');
    assert.equal(JSON.parse(snapRaw).view, 'status', '覆盖写入的应为默认需求模块浏览态');
    assert.ok(components.calls.renderProjectSel >= 2, '选择器应经历 loading 占位与终态重绘');
    assert.equal(components.state.projectsState, 'ok', '注册表重拉后应回到就绪态');
    assert.deepEqual(components.state.projects, [PROJECT_ROOT, SECOND], '注册表应重拉为双项目');

    const healthForNew = environment.http.requests.some((req) =>
      req.method === 'GET' && req.path === '/api/health'
      && String(req.query || '').includes(encodeURIComponent(SECOND)));
    assert.ok(healthForNew, '健康检查应携带切换后的新项目参数');

    const again = await switchProject(components, SECOND);
    assert.equal(again.skipped, true, '同名切换应早退');
    assert.equal(components.calls.poll, 1, '同名切换不得再次驱动轮询');

    const empty = await switchProject(components, '');
    assert.equal(empty.skipped, true, '空目标应早退');
    console.log('✓ 切换项目：隔离重置、注册表重拉与回调编排全链路正确，同名/空目标幂等早退');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：初始化两步走（业务口径：previewInit + initProject）——预检不落盘，执行后落盘并收敛状态。
 * 输入：未初始化世界（仅项目根目录）；先对项目根与不存在目录各预检一次，再对项目根执行初始化、
 *   复检、并对同目录重复初始化；当前项目即项目根（切换同名早退，走主动 poll 分支）。
 * 预期：
 *   - 项目根预检返回未初始化与写入目标；不存在目录预检返回失败与原因；均不落盘
 *   - 初始化返回 ok：data/runtime 骨架与计数器落盘、根 .gitignore 忽略 runtime、注册表收录项目根，
 *     注册表状态收敛就绪、knownIds 重置、同名早退路径主动 poll；POST /api/init 流水恰好一条
 *   - 初始化后复检返回已初始化与既有数据目录；重复初始化返回失败（已有数据不覆盖）
 * 单号：REQ-20261007-001
 */
async function previewAndInitProjectFlow() {
  const environment = await bootBoardActionEnvironment({ uninitializedBoard: true });
  const { previewInit, initProject } = environment.exports.project;
  const components = createProjectComponents();
  const boardRoot = `${PROJECT_ROOT}/agent-team-board`;
  try {
    const preview = await previewInit(components, PROJECT_ROOT);
    assert.equal(preview.ok, true, '项目根预检应成功');
    assert.equal(preview.initialized, false, '未初始化世界应判定未初始化');
    assert.equal(preview.root, PROJECT_ROOT, '预检应回显解析后的项目根');
    assert.equal(preview.wouldWrite, boardRoot, '写入目标应为板根');
    assert.equal(environment.fs.exists(boardRoot), false, '预检不得落盘');

    const previewMissing = await previewInit(components, '/mock/nowhere');
    assert.equal(previewMissing.ok, false, '不存在目录预检应失败');
    assert.match(String(previewMissing.error), /项目目录不存在/, '错误信息应说明目录不存在');

    const before = environment.http.requests.filter((req) => req.path === '/api/init').length;
    assert.equal(before, 0, '初始基线：尚无初始化请求');

    const init = await initProject(components, PROJECT_ROOT);
    assert.equal(init.ok, true, '初始化应成功');
    assert.equal(init.root, PROJECT_ROOT, '初始化应回显项目根');
    assert.equal(init.dataDir, boardRoot, '初始化应回显数据目录');
    assert.equal(environment.fs.exists(`${boardRoot}/data/requirements`), true, '需求目录骨架应落盘');
    assert.equal(environment.fs.exists(`${boardRoot}/data/bugs`), true, '缺陷目录骨架应落盘');
    assert.equal(environment.fs.exists(`${boardRoot}/runtime/status`), true, '状态目录骨架应落盘');
    const config = JSON.parse(environment.fs.readTextFile(`${boardRoot}/runtime/config.json`));
    assert.deepEqual(config.counters, { requirement: 0, bug: 0 }, '编号计数器应归零');
    const gitignore = environment.fs.readTextFile(`${PROJECT_ROOT}/.gitignore`);
    assert.ok(gitignore.includes('agent-team-board/runtime/'), '根 .gitignore 应忽略 runtime');
    assert.ok(components.state.projects.includes(PROJECT_ROOT), '注册表状态应收录项目根');
    assert.equal(components.state.projectsState, 'ok', '注册表状态应收敛为就绪');
    assert.equal(components.state.knownIds, null, '基线应随初始化重置（首轮重新播种）');
    assert.equal(components.calls.poll, 1, '同名早退路径应主动 poll 刷新');

    const initRequests = environment.http.requests.filter(
      (req) => req.method === 'POST' && req.path === '/api/init');
    assert.equal(initRequests.length, 1, '初始化请求流水应恰好一条');

    const registry = JSON.parse(environment.fs.readTextFile('/mock/registry.json'));
    assert.deepEqual(registry.projects, [PROJECT_ROOT], '注册表文件应收录项目根');

    const reread = await previewInit(components, PROJECT_ROOT);
    assert.equal(reread.initialized, true, '初始化后复检应判定已初始化');
    assert.equal(reread.dataDir, boardRoot, '复检应回显既有数据目录');

    const again = await initProject(components, PROJECT_ROOT);
    assert.equal(again.ok, false, '重复初始化应失败');
    assert.match(String(again.error), /已初始化/, '错误信息应说明已初始化');
    console.log('✓ 初始化两步走：预检不落盘、执行后落盘收敛状态，重复初始化被拒');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：导入项目（业务口径：importProject）——未初始化拒绝、导入后落位、重复导入幂等。
 * 输入：已初始化第二项目 /mock/second 与空目录 /mock/plain；先导入 plain，再两次导入 second。
 * 预期：
 *   - 未初始化目录导入失败，错误信息指引改用初始化
 *   - 首次导入返回 existed false：注册表收录、当前项目切换、poll 驱动
 *   - 重复导入返回 existed true：当前项目同名切换早退仍主动 poll，不产生重复注册
 * 单号：REQ-20261007-001
 */
async function importProjectFlow() {
  const environment = await bootBoardActionEnvironment({
    seed: (filesystem) => {
      seedSecondProject(filesystem);
      filesystem.mkdirSync('/mock/plain', { recursive: true });
    },
  });
  const { importProject } = environment.exports.project;
  const components = createProjectComponents();
  try {
    const uninit = await importProject(components, '/mock/plain');
    assert.equal(uninit.ok, false, '未初始化目录导入应失败');
    assert.match(String(uninit.error), /没有看板数据/, '错误信息应指引改用初始化');

    const first = await importProject(components, SECOND);
    assert.equal(first.ok, true, '已初始化目录导入应成功');
    assert.equal(first.existed, false, '首次导入应标记为新增');
    assert.equal(first.root, SECOND, '导入应回显项目根');
    assert.ok(components.state.projects.includes(SECOND), '注册表状态应收录第二项目');
    assert.equal(components.state.project, SECOND, '导入后应落位第二项目');
    assert.equal(components.calls.poll, 1, '首次导入应驱动一次轮询');

    const second = await importProject(components, SECOND);
    assert.equal(second.ok, true, '重复导入应成功（重新导入语义）');
    assert.equal(second.existed, true, '重复导入应标记为已在列表');
    assert.equal(components.calls.poll, 2, '同名早退路径应主动 poll 刷新');
    const registry = JSON.parse(environment.fs.readTextFile('/mock/registry.json'));
    assert.equal(registry.projects.filter((p) => p === SECOND).length, 1, '注册表不得重复登记');
    console.log('✓ 导入项目：未初始化拒绝、导入落位与重复导入幂等');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：移出项目（业务口径：removeProjectFromList）——非当前移出、当前移出自动切换、
 *   最后一项移出进入无项目空态、未注册路径拒绝。
 * 输入：双项目环境分别以主项目/第二项目为当前项执行移出；单项目环境移出唯一项目；
 *   对未注册路径发起移出。
 * 预期：
 *   - 非当前移出：注册表收缩，当前项目不变，不触发切换回调
 *   - 当前项目被移出：自动切换到剩余首项（switchedTo），state.project 更新
 *   - 移出最后一项：cleared true，进入无项目空态（project null、合成 noProject 板、
 *     回到需求模块、清除记忆选择、驱动 poll）
 *   - 未注册路径移出失败并给出原因
 * 单号：REQ-20261007-001
 */
async function removeProjectFlow() {
  const detached = await bootBoardActionEnvironment({ seed: seedTwoProjects });
  const { removeProjectFromList } = detached.exports.project;
  try {
    const components = createProjectComponents();
    const removed = await removeProjectFromList(components, SECOND);
    assert.equal(removed.ok, true, '移出应成功');
    assert.equal(removed.switchedTo, null, '非当前项目移出不应触发切换');
    assert.equal(removed.cleared, false, '非当前项目移出不应触发清空');
    assert.deepEqual(components.state.projects, [PROJECT_ROOT], '注册表状态应收缩为单项目');
    assert.equal(components.state.project, PROJECT_ROOT, '当前项目应保持不变');
    assert.equal(components.calls.closeDrawer, 0, '非当前移出不应关闭抽屉');

    const registry = JSON.parse(detached.fs.readTextFile('/mock/registry.json'));
    assert.deepEqual(registry.projects, [PROJECT_ROOT], '注册表文件应收缩为单项目');
    console.log('✓ 移出项目（非当前）：注册表收缩，当前项目与界面保持不动');
  } finally {
    await detached.dispose();
  }

  const switched = await bootBoardActionEnvironment({ seed: seedTwoProjects });
  try {
    const { removeProjectFromList } = switched.exports.project;
    const components = createProjectComponents();
    components.state.project = SECOND;
    const removed = await removeProjectFromList(components, SECOND);
    assert.equal(removed.switchedTo, PROJECT_ROOT, '当前项目被移出应自动切到剩余首项');
    assert.equal(components.state.project, PROJECT_ROOT, '当前项目应更新为剩余首项');
    assert.equal(components.calls.rememberProject[0], PROJECT_ROOT, '切换路径应记忆新项目');
    console.log('✓ 移出项目（当前项）：自动切换到剩余首项');
  } finally {
    await switched.dispose();
  }

  const cleared = await bootBoardActionEnvironment();
  try {
    const { removeProjectFromList } = cleared.exports.project;
    const components = createProjectComponents();
    const removed = await removeProjectFromList(components, PROJECT_ROOT);
    assert.equal(removed.cleared, true, '移出最后一项应触发清空');
    assert.equal(components.state.project, null, '当前项目应清空');
    assert.equal(components.state.projectsState, 'empty', '注册表状态应进入无项目空态');
    assert.equal(components.state.board.noProject, true, '应合成 noProject 看板载荷');
    assert.equal(components.state.board.items.length, 0, '合成板应带空条目列表');
    assert.deepEqual(components.calls.setView, ['status'], '应回到需求模块展示引导卡');
    assert.equal(components.calls.renderBoard, 1, '空态板应重绘一次');
    assert.equal(components.calls.forgetProjectChoice, 1, '记忆选择应清除');
    assert.equal(components.calls.poll, 1, '空态应驱动一次轮询取 noProject 载荷');
    console.log('✓ 移出项目（最后一项）：进入无项目空态并引导重建');
  } finally {
    await cleared.dispose();
  }

  const guarded = await bootBoardActionEnvironment({ seed: seedTwoProjects });
  try {
    const { removeProjectFromList } = guarded.exports.project;
    const components = createProjectComponents();
    components.state.projects = [PROJECT_ROOT, SECOND];
    const missing = await removeProjectFromList(components, '/mock/ghost');
    assert.equal(missing.ok, false, '未注册路径移出应失败');
    assert.ok(missing.error, '未注册路径移出应给出原因');
    assert.deepEqual(components.state.projects, [PROJECT_ROOT, SECOND], '失败不得改动注册表状态');
    console.log('✓ 移出项目（未注册）：拒绝且注册表不动');
  } finally {
    await guarded.dispose();
  }
}

/**
 * 场景：目录扫描与批量移出失效目录（业务口径：scanProjectDirectories + removeMissingDirectories）。
 * 输入：注册表登记一个磁盘缺失目录；执行扫描后按候选批量移出；另备注册表仅含失效目录的
 *   环境（当前项目即失效项）验证清空分支；再以相对路径验证守卫。
 * 预期：
 *   - 扫描返回逐项状态与汇总，面板扫描态写入 done 且 rows 按 path 索引，扫描起点回调触发
 *   - 批量移出后 removed 含失效目录，注册表收缩；当前项目不在移出列表时不切换
 *   - 当前项目自身失效被移出且无剩余：cleared true，进入无项目空态
 *   - 相对路径候选被拒绝并说明需绝对路径
 * 单号：REQ-20261007-001
 */
async function scanAndRemoveMissingFlow() {
  const environment = await bootBoardActionEnvironment({ seed: seedVanishedProject });
  const { scanProjectDirectories, removeMissingDirectories } = environment.exports.project;
  const components = createProjectComponents();
  components.projPanel = { scan: null };
  try {
    const scan = await scanProjectDirectories(components);
    assert.equal(scan.ok, true, '扫描应成功');
    const byPath = new Map(scan.rows.map((row) => [row.path, row]));
    assert.equal(byPath.get(PROJECT_ROOT).state, 'exists', '主项目应判定存在');
    assert.equal(byPath.get(VANISHED).state, 'missing', '缺失目录应判定不存在');
    assert.equal(scan.summary.missing, 1, '汇总应计一个缺失');
    assert.equal(components.calls.onScanStart, 1, '扫描起点回调应触发一次');
    assert.equal(components.projPanel.scan.phase, 'done', '面板扫描态应收敛 done');
    assert.equal(components.projPanel.scan.rows.get(VANISHED).state, 'missing', '面板行状态应按路径索引');

    const batch = await removeMissingDirectories(components, [VANISHED]);
    assert.equal(batch.ok, true, '批量移出应成功');
    assert.deepEqual(batch.removed, [VANISHED], '失效目录应被移出');
    assert.deepEqual(batch.skipped, [], '不应有跳过项');
    assert.deepEqual(components.state.projects, [PROJECT_ROOT], '注册表状态应收缩为单项目');
    assert.equal(batch.switchedTo, null, '当前项目未被移出不应切换');
    assert.equal(batch.cleared, false, '当前项目未被移出不应清空');
    console.log('✓ 目录扫描与批量移出：缺失判定、面板扫描态与注册表收缩正确');
  } finally {
    await environment.dispose();
  }

  const cleared = await bootBoardActionEnvironment({ seed: seedOnlyVanishedProjects });
  try {
    const { removeMissingDirectories } = cleared.exports.project;
    const components = createProjectComponents();
    components.state.project = '/mock/vanished-a';
    components.state.projects = ['/mock/vanished-a', '/mock/vanished-b'];
    const batch = await removeMissingDirectories(components, ['/mock/vanished-a', '/mock/vanished-b']);
    assert.equal(batch.ok, true, '全失效候选移出应成功');
    assert.equal(batch.removed.length, 2, '两个失效目录都应被移出');
    assert.equal(batch.cleared, true, '当前项目被移出且无剩余应触发清空');
    assert.equal(components.state.project, null, '当前项目应清空');
    assert.deepEqual(components.calls.setView, ['status'], '应回到需求模块空态');
    console.log('✓ 批量移出（当前项失效且无剩余）：进入无项目空态');
  } finally {
    await cleared.dispose();
  }

  const guarded = await bootBoardActionEnvironment({ seed: seedVanishedProject });
  try {
    const { removeMissingDirectories } = guarded.exports.project;
    const components = createProjectComponents();
    const bad = await removeMissingDirectories(components, ['relative']);
    assert.equal(bad.ok, false, '相对路径候选应被拒绝');
    assert.match(String(bad.error), /绝对路径/, '错误信息应说明需要绝对路径');
    console.log('✓ 批量移出守卫：相对路径候选拒绝');
  } finally {
    await guarded.dispose();
  }
}

/**
 * 场景：注册表重拉状态机（业务口径：refreshProjectRegistry，承接 BUG-20260921-011 T8 的 action 迁移）。
 * 输入：就绪世界（双项目）正常重拉；未初始化世界（空注册表）重拉；通道故障（project 为
 *   toString 抛错对象，穿透 fetchApi 通道）重拉。
 * 预期：
 *   - 成功非空：返回 health 载荷（projects/defaultProject 可供 boot 提取），projectsState ok
 *   - 成功空表：返回载荷且 projects 空，projectsState empty（确认没项目是空态，不是失败）
 *   - 通道故障：返回 null，projectsState error（不伪装空态），注册表旧值不被清写
 *   - 三态全程 loading 占位与终态各重绘一次选择器，目标条加载中/终态各同步一次
 * 单号：REQ-20261007-001
 */
async function refreshProjectRegistryStateTransitions() {
  const ok = await bootBoardActionEnvironment({ seed: seedTwoProjects });
  try {
    const { refreshProjectRegistry } = ok.exports.project;
    const components = createProjectComponents();
    const health = await refreshProjectRegistry(components);
    assert.equal(components.state.projectsState, 'ok', '成功非空应为就绪态');
    assert.deepEqual(health.projects, [PROJECT_ROOT, SECOND], 'health 载荷应含注册表项目（boot 提取 defaultProject 用）');
    assert.equal(health.defaultProject, PROJECT_ROOT, 'health 载荷应带默认项目');
    assert.ok(components.calls.renderProjectSel >= 2, '加载中占位与终态应各重绘一次选择器');
    assert.ok(components.calls.renderNewProjBanner.length >= 2, '目标条应加载中与终态各同步一次（收敛入口可能追加）');
    console.log('✓ 注册表重拉（成功非空）：载荷回传，状态收敛 ok');
  } finally {
    await ok.dispose();
  }

  const empty = await bootBoardActionEnvironment({ seed: seedTwoProjects });
  try {
    // 空态经动作链到达：依次移出两个项目（主项目入坟墓清单后 defaultProjectRoot 不回播，
    // 全空注册表服务端启动期不支撑，S3 口径的真空态只能由移出抵达）
    const { refreshProjectRegistry, removeProjectFromList } = empty.exports.project;
    const components = createProjectComponents();
    await removeProjectFromList(components, PROJECT_ROOT);
    await refreshProjectRegistry(components);
    assert.equal(components.state.projectsState, 'ok', '移出主项目后仍有剩余项目，应为就绪态');
    const cleared = await removeProjectFromList(components, SECOND);
    assert.equal(cleared.cleared, true, '最后一项移出应触发清空');
    const health = await refreshProjectRegistry(components);
    assert.equal(components.state.projectsState, 'empty', '确认没有项目是空态，不是失败');
    assert.deepEqual(health.projects, [], '空注册表载荷应返回空项目列表');
    console.log('✓ 注册表重拉（成功空表）：empty 与失败可区分');
  } finally {
    await empty.dispose();
  }

  const broken = await bootBoardActionEnvironment({ seed: seedTwoProjects });
  try {
    const { refreshProjectRegistry } = broken.exports.project;
    const components = createProjectComponents();
    components.state.projects = [PROJECT_ROOT, SECOND]; // 对齐注册表旧值：失败后应原样保全
    components.state.project = { toString() { throw new Error('通道故障'); } };
    const health = await refreshProjectRegistry(components);
    assert.equal(health, null, '通道故障应返回 null 载荷');
    assert.equal(components.state.projectsState, 'error', '请求失败是失败态，不伪装空态');
    assert.deepEqual(components.state.projects, [PROJECT_ROOT, SECOND], '失败不得清写注册表旧值');
    assert.ok(components.calls.renderProjectSel >= 2, '失败态也应经历占位与终态重绘（选择器即重试入口）');
    console.log('✓ 注册表重拉（通道故障）：error 态与注册表保全正确');
  } finally {
    await broken.dispose();
  }
}

/**
 * 场景：注册表统一收敛入口（业务口径：applyProjectList，承接 BUG-20260921-011 T9 的 action 迁移）。
 * 输入：分别以非空列表、null、空数组调用。
 * 预期：
 *   - 非空列表 → projectsState ok 且 projects 原样收录
 *   - null / 空数组 → projects 收敛为空数组、projectsState empty（不是 error）
 *   - 每次收敛都驱动一次新建面板目标条同步（面板关闭时由 View 回调 no-op）
 * 单号：REQ-20261007-001
 */
async function applyProjectListConvergence() {
  const environment = await bootBoardActionEnvironment();
  const { applyProjectList } = environment.exports.project;
  const components = createProjectComponents();
  try {
    applyProjectList(components, ['/w/x']);
    assert.equal(components.state.projectsState, 'ok', '非空列表应收敛为就绪态');
    assert.deepEqual(components.state.projects, ['/w/x'], '项目列表应原样收录');

    applyProjectList(components, null);
    assert.equal(components.state.projects.length, 0, 'null 应收敛为空数组');
    assert.equal(components.state.projectsState, 'empty', '空注册表是空态，不是失败');

    applyProjectList(components, []);
    assert.equal(components.state.projectsState, 'empty', '空数组同样收敛为空态');
    assert.equal(components.calls.renderNewProjBanner.length, 3, '每次收敛都应同步一次目标条');
    console.log('✓ 注册表收敛入口：非空 ok、空 empty，目标条随收敛同步');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：扫描静默口径（业务口径：scanProjectDirectories 的 silent 透传）。
 * 输入：同一环境先常规扫描再静默扫描（移出后的复扫形态）。
 * 预期：
 *   - 常规扫描 onScanStart 收到 { silent: false }（View 出「检测中」提示）
 *   - 静默扫描 onScanStart 收到 { silent: true }（成功时不清结果提示）
 * 单号：REQ-20261007-001
 */
async function scanSilentPropagation() {
  const environment = await bootBoardActionEnvironment({ seed: seedVanishedProject });
  const { scanProjectDirectories } = environment.exports.project;
  const components = createProjectComponents();
  components.projPanel = { scan: null };
  const scanStarts = [];
  components.onScanStart = (opts) => scanStarts.push(opts); // 记参桩：默认计数桩不记录 silent 实参
  try {
    await scanProjectDirectories(components);
    assert.equal(scanStarts.length, 1, '常规扫描应触发一次扫描起点回调');
    assert.equal(scanStarts[0]?.silent, false, '常规扫描应带 silent false（View 出「检测中」提示）');
    await scanProjectDirectories(components, { silent: true });
    assert.equal(
      scanStarts[1]?.silent, true,
      '静默复扫应透传 silent true（成功时不清结果提示）',
    );
    assert.equal(components.projPanel.scan.phase, 'done', '两次扫描后扫描态仍收敛 done');
    console.log('✓ 扫描静默口径：silent 透传正确');
  } finally {
    await environment.dispose();
  }
}

await runCases([
  switchProjectIsolationAndCallbacks,
  previewAndInitProjectFlow,
  importProjectFlow,
  removeProjectFlow,
  scanAndRemoveMissingFlow,
  refreshProjectRegistryStateTransitions,
  applyProjectListConvergence,
  scanSilentPropagation,
]);
