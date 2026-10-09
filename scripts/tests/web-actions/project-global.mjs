import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  PROJECT_ROOT,
  runCases,
} from './utils.mjs';

// 第二项目播种：标准目录形态（data/requirements + runtime/config），供导入/预览/移出用例使用。
function seedSecondProject(filesystem) {
  const second = '/mock/second';
  filesystem.mkdirSync(`${second}/agent-team-board/data/requirements`, { recursive: true });
  filesystem.mkdirSync(`${second}/agent-team-board/runtime/status`, { recursive: true });
  filesystem.writeFileSync(
    `${second}/agent-team-board/runtime/config.json`,
    JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }),
  );
}

// 文件浏览播种：项目根下一个文本文件与一张 PNG（伪字节，仅验证 MIME 白名单与响应头）。
function seedFsFixtures(filesystem) {
  filesystem.mkdirSync(`${PROJECT_ROOT}/notes`, { recursive: true });
  filesystem.writeFileSync(`${PROJECT_ROOT}/notes/readme.txt`, 'hello atb');
  filesystem.writeFileSync(
    `${PROJECT_ROOT}/notes/shot.png`,
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]),
  );
}

/**
 * 场景：健康检查与项目扫描（API 口径：GET /api/health、POST /api/project/scan，注册表级只读）。
 * 输入：环境装配后各请求一次。
 * 预期：
 *   - health 返回 ok true、端口 8888、进程 pid 4242（注入进程）、startedAt 与注册表项目列表
 *   - scan 返回唯一注册项目且 state 为 exists，汇总 total 1、missing 0、error 0，defaultProject 为项目根
 *   - 全程只读，无留痕提交
 * 单号：REQ-20261007-001
 */
async function healthAndScanBaseline() {
  const environment = await bootBoardActionEnvironment();
  const { browseProjectDir, fetchHealth, fetchWorkspaceApps, migrateBoard, previewProject, readProjectFile, readProjectRaw, registerProject, removeMissingProjects, removeProject, scanProjects } = environment.exports.project;
  const components = createComponents();
  try {
    const health = await environment.exports.project.fetchHealth(components);
    assert.equal(health.status, 200, '健康检查应返回 200');
    assert.equal(health.body.ok, true, '健康检查应带 ok 标记');
    assert.equal(health.body.port, 8888, '端口应来自注入的 ATB_PORT');
    assert.equal(health.body.pid, 4242, 'pid 应来自注入进程');
    assert.equal(typeof health.body.startedAt, 'string', 'startedAt 应为字符串');
    assert.deepEqual(health.body.projects, [PROJECT_ROOT], '注册表应只有播种的项目根');
    assert.equal(health.body.defaultProject, PROJECT_ROOT, '默认项目应为首项');

    const apps = await environment.exports.project.fetchWorkspaceApps(components);
    assert.equal(apps.status, 200, '工作区应用探测应成功');
    assert.equal(apps.body.zcode, false, 'Mock 世界无 zcode 宿主');
    assert.equal(apps.body.codex, false, 'Mock 世界无 codex 宿主');

    const scan = await environment.exports.project.scanProjects(components);
    assert.equal(scan.status, 200, '项目扫描应返回 200');
    assert.equal(scan.body.summary.total, 1, '扫描应恰一个注册项目');
    assert.equal(scan.body.summary.missing, 0, '不应有缺失目录');
    assert.equal(scan.body.summary.error, 0, '不应有检测失败');
    assert.equal(scan.body.projects[0].path, PROJECT_ROOT, '扫描行应对应项目根');
    assert.equal(scan.body.projects[0].state, 'exists', '播种项目应判定为存在');
    assert.equal(scan.body.defaultProject, PROJECT_ROOT, '扫描默认项目应为项目根');
    assert.equal(environment.git.log().length, 0, '只读接口不应产生留痕提交');
    console.log('✓ 健康检查与项目扫描：注册表空态基线正确，纯只读');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：文件浏览三端点（API 口径：GET /api/fs、/api/fs/file、/api/fs/raw；相对路径与防穿越守卫）。
 * 输入：fixture 播种 notes/readme.txt 与 notes/shot.png；分别做列表、文本回读、图片头与守卫请求。
 * 预期：
 *   - 根列表含 agent-team-board 与 notes 目录，隐藏文件（.gitignore）不出现
 *   - 文本回读内容一致（ext/size 元数据正确）；图片回读 200 且 Content-Type 为 image/png
 *   - 目录当文件、缺失 path、相对路径穿越、非图片扩展名均被拒 400；全程只读
 * 单号：REQ-20261007-001
 */
async function fsEndpointsReadSeededFiles() {
  const environment = await bootBoardActionEnvironment({ seed: seedFsFixtures });
  const { browseProjectDir, fetchHealth, fetchWorkspaceApps, migrateBoard, previewProject, readProjectFile, readProjectRaw, registerProject, removeMissingProjects, removeProject, scanProjects } = environment.exports.project;
  const components = createComponents();
  try {
    const root = await environment.exports.project.browseProjectDir(components, undefined);
    assert.equal(root.status, 200, '根目录列表应成功');
    assert.deepEqual(root.body.entries.map((e) => e.name), ['agent-team-board', 'notes'], '根列表应只含可见目录（隐藏文件过滤）');
    assert.equal(root.body.parent, null, '根目录无上级');

    const notes = await environment.exports.project.browseProjectDir(components, 'notes');
    assert.equal(notes.status, 200, '子目录列表应成功');
    assert.deepEqual(notes.body.entries.map((e) => e.name), ['readme.txt', 'shot.png'], '子目录应含播种文件（目录优先排序外按名称）');
    assert.equal(notes.body.parent, '', '子目录上级应为项目根空串');

    const file = await environment.exports.project.readProjectFile(components, 'notes/readme.txt');
    assert.equal(file.status, 200, '文本读取应成功');
    assert.equal(file.body.content, 'hello atb', '文本内容应与播种一致');
    assert.equal(file.body.name, 'readme.txt', '文件名元数据应正确');
    assert.equal(file.body.ext, 'txt', '扩展名元数据应正确');

    const dirAsFile = await environment.exports.project.readProjectFile(components, 'notes');
    assert.equal(dirAsFile.status, 400, '目录不能当文件读取');
    assert.match(String(dirAsFile.body.error), /不是文件/, '错误信息应说明目标是目录');

    const missingPath = await environment.exports.project.readProjectFile(components, undefined);
    assert.equal(missingPath.status, 400, '缺失 path 应被拒绝');
    assert.match(String(missingPath.body.error), /缺少 path/, '错误信息应说明缺少 path');

    const traversal = await environment.exports.project.readProjectFile(components, '../registry.json');
    assert.equal(traversal.status, 400, '相对路径穿越应被拒绝');
    assert.match(String(traversal.body.error), /非法或受限路径/, '错误信息应说明路径受限');

    const raw = await environment.exports.project.readProjectRaw(components, 'notes/shot.png');
    assert.equal(raw.status, 200, '图片回读应返回 200');
    assert.equal(raw.headers['Content-Type'], 'image/png', 'PNG 应返回图片 MIME');
    assert.ok(raw.text.length > 0, '图片应有响应体字节');

    const notImage = await environment.exports.project.readProjectRaw(components, 'notes/readme.txt');
    assert.equal(notImage.status, 400, '非图片扩展名应被拒绝');
    assert.match(String(notImage.body.error), /仅支持图片预览/, '错误信息应说明仅支持图片');

    assert.equal(environment.git.log().length, 0, '文件浏览不应产生留痕提交');
    console.log('✓ 文件浏览三端点：列表/回读/图片头正确，防穿越与非图片守卫生效');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：项目注册表闭环（API 口径：register / project/preview / remove / remove-missing / migrate）。
 * 输入：fixture 播种已初始化第二项目 /mock/second 与空目录 /mock/plain；依次导入、预览、移出、
 *   重复移出、移出不存在目录、非法 paths、未初始化目录导入校验、新布局迁移探测。
 * 预期：
 *   - 导入返回 200 且注册表含两个项目；preview 对第二项目 initialized true 且回显数据目录
 *   - 移出后注册表恢复单项目；重复移出 400；未初始化目录 requireInitialized 导入 400
 *   - remove-missing 对未注册路径跳过并说明原因，非法 paths 拒绝 400
 *   - migrate 对已是新布局的项目 changed false；全程无留痕提交
 * 单号：REQ-20261007-001
 */
async function projectRegistryRoundtrip() {
  const environment = await bootBoardActionEnvironment({ seed: (filesystem) => {
    seedSecondProject(filesystem);
    filesystem.mkdirSync('/mock/plain', { recursive: true });
  } });
  const { browseProjectDir, fetchHealth, fetchWorkspaceApps, migrateBoard, previewProject, readProjectFile, readProjectRaw, registerProject, removeMissingProjects, removeProject, scanProjects } = environment.exports.project;
  const components = createComponents();
  try {
    const uninit = await environment.exports.project.registerProject(components, {
      path: '/mock/plain', requireInitialized: true,
    });
    assert.equal(uninit.status, 400, '未初始化目录导入应被拒绝');
    assert.match(String(uninit.body.error), /没有看板数据/, '错误信息应指引改用初始化');

    const registered = await environment.exports.project.registerProject(components, {
      path: '/mock/second', requireInitialized: true,
    });
    assert.equal(registered.status, 200, '已初始化目录导入应返回 200');
    assert.equal(registered.body.ok, true, '导入应带 ok 标记');
    assert.equal(registered.body.projects.length, 2, '导入后注册表应含两个项目');
    assert.ok(registered.body.projects.includes('/mock/second'), '注册表应含第二项目');

    const preview = await environment.exports.project.previewProject(components, { path: '/mock/second' });
    assert.equal(preview.status, 200, '第二项目预览应成功');
    assert.equal(preview.body.initialized, true, '第二项目应判定已初始化');
    assert.equal(preview.body.dataDir, '/mock/second/agent-team-board', '数据目录应回显板根');
    assert.equal(preview.body.wouldWrite, '/mock/second/agent-team-board', '写入目标应为板根');

    const previewMissing = await environment.exports.project.previewProject(components, { path: '/mock/nowhere' });
    assert.equal(previewMissing.status, 400, '不存在目录预览应被拒绝');
    assert.match(String(previewMissing.body.error), /项目目录不存在/, '错误信息应说明目录不存在');

    const removed = await environment.exports.project.removeProject(components, { path: '/mock/second' });
    assert.equal(removed.status, 200, '移出应返回 200');
    assert.deepEqual(removed.body.projects, [PROJECT_ROOT], '移出后注册表应恢复单项目');

    const removedAgain = await environment.exports.project.removeProject(components, { path: '/mock/second' });
    assert.equal(removedAgain.status, 400, '重复移出应被拒绝');

    const emptyPaths = await environment.exports.project.removeMissingProjects(components, { paths: [] });
    assert.equal(emptyPaths.status, 400, '空 paths 应被拒绝');
    assert.match(String(emptyPaths.body.error), /非空数组/, '错误信息应说明需要非空数组');

    const relativePaths = await environment.exports.project.removeMissingProjects(components, { paths: ['relative'] });
    assert.equal(relativePaths.status, 400, '相对路径应被拒绝');
    assert.match(String(relativePaths.body.error), /绝对路径/, '错误信息应说明需要绝对路径');

    const ghost = await environment.exports.project.removeMissingProjects(components, { paths: ['/mock/ghost'] });
    assert.equal(ghost.status, 200, '未注册路径的移出请求应返回 200');
    assert.deepEqual(ghost.body.removed, [], '未注册路径不应被移出');
    assert.equal(ghost.body.skipped.length, 1, '未注册路径应进入跳过清单');
    assert.match(String(ghost.body.skipped[0].reason), /不在当前项目列表/, '跳过原因应说明不在列表');

    const migrate = await environment.exports.project.migrateBoard(components, { path: PROJECT_ROOT });
    assert.equal(migrate.status, 200, '迁移探测应返回 200');
    assert.equal(migrate.body.ok, true, '迁移应带 ok 标记');
    assert.equal(migrate.body.changed, false, '新布局项目应无需迁移');

    assert.equal(environment.git.log().length, 0, '注册表操作不应产生留痕提交');
    console.log('✓ 项目注册表闭环：导入/预览/移出/移出缺失/迁移守卫全部正确');
  } finally {
    await environment.dispose();
  }
}

await runCases([healthAndScanBaseline, fsEndpointsReadSeededFiles, projectRegistryRoundtrip]);
