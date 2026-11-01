import assert from 'node:assert/strict';
import { bootBoardActionEnvironment, runCases } from './utils.mjs';

/**
 * 场景：看板浏览状态快照协议（action 口径，REQ-20260910-001）——buildViewSnapshot 组装、
 * writeViewSnapshot / readViewSnapshot 往返、项目隔离与容错回落。action 源码在 VM 内真实
 * 执行，sessionStorage 走环境替身（观测面只读；写通道仅被测业务自身）。
 *
 * 输入：环境装配 + 带全套浏览态的状态容器替身（writeViewSnapshot 为唯一写通道）。
 * 预期：
 *   - schema 字段齐全：版本号、模块、需求筛选档、搜索词（空串归一）、抽屉（开/关两态）、
 *     任务双面板页签、全局面板三态、各模块桥节（未挂载为 null）、文件层栈（空为 null）
 *   - 键按项目根绝对路径隔离（atb.viewstate: 前缀）；两项目写入互不串扰
 *   - 写后读回一致；sessionStorage 观测面与读回结果一致
 *   - 版本不符按无快照处理；无项目输入不读不组装
 *   - 损坏 JSON 容错属视图桩能力（业务写通道只产合法 JSON），行为覆盖见视图用例 R11
 * 单号：REQ-20261007-001（快照协议收归 board action）
 */

// 全套浏览态状态容器：覆盖 schema 的全部 View 侧字段（模块桥除外——VM 未挂载，走 null 节）。
function fullState(project) {
  return {
    project,
    view: 'status',
    reqFilter: 'done',
    search: { q: '关键词' },
    drawer: { id: 'REQ-20990101-001', tab: 'design.md' },
    batch: { mode: 'refine', pane: 'prompt' },
    refine: { pane: 'queue' },
    global: { statusFilter: 'all', kindFilter: 'req', q: '面板词' },
    banner: { layers: ['', 'docs'], activeFile: 'docs/intro.md', mdSource: true },
  };
}

async function snapshotSchemaAndRoundTrip() {
  const environment = await bootBoardActionEnvironment();
  try {
    const {
      buildViewSnapshot, writeViewSnapshot, readViewSnapshot,
      viewSnapshotStorageKey, VIEW_SNAPSHOT_VERSION,
    } = environment.exports.board;

    // schema 组装：字段一一对应状态容器；模块桥未挂载为 null 节。
    const snap = buildViewSnapshot({ state: fullState('/project/a') });
    assert.equal(snap.v, VIEW_SNAPSHOT_VERSION, '版本号应随载荷写入');
    assert.equal(snap.view, 'status', '模块浏览态应入快照');
    assert.equal(snap.reqFilter, 'done', '需求筛选档应入快照');
    assert.equal(snap.searchQ, '关键词', '模块搜索词应入快照');
    // 跨 realm 断言口径：载荷产自 VM realm，形态比较统一走 JSON（原型无关）。
    assert.equal(JSON.stringify(snap.drawer), JSON.stringify({ id: 'REQ-20990101-001', tab: 'design.md' }), '抽屉条目与页签应入快照');
    assert.equal(snap.batchMode, 'refine', '批量模式应入快照');
    assert.equal(snap.batchPane, 'prompt', '批量开发二级页签应入快照');
    assert.equal(snap.refinePane, 'queue', '批量完善二级页签应入快照');
    assert.deepEqual(
      { status: snap.globalStatus, kind: snap.globalKind, q: snap.globalQ },
      { status: 'all', kind: 'req', q: '面板词' },
      '全局面板筛选档与搜索词应入快照',
    );
    assert.equal(snap.oncall, null, '未挂模块桥时讨论节为 null');
    assert.equal(snap.marketing, null, '未挂模块桥时营销节为 null');
    assert.equal(snap.release, null, '未挂模块桥时发布节为 null');
    assert.equal(snap.build, null, '未挂模块桥时构建节为 null');
    assert.equal(JSON.stringify(snap.files), JSON.stringify({ layers: ['', 'docs'], activeFile: 'docs/intro.md', mdSource: true }), '文件层栈与当前文件应入快照');

    // 空态归一：抽屉关闭为 null、空搜索词归一空串、空层栈为 null。
    const empty = buildViewSnapshot({
      state: {
        project: '/project/a', view: 'status', reqFilter: 'submitted',
        search: { q: '' }, drawer: {}, batch: {}, refine: {}, global: { q: '' }, banner: { layers: [] },
      },
    });
    assert.equal(empty.drawer, null, '抽屉未打开应为 null 节');
    assert.equal(empty.searchQ, '', '空搜索词应归一为空串');
    assert.equal(empty.globalQ, '', '空面板搜索词应归一为空串');
    assert.equal(empty.files, null, '无文件层栈应为 null 节');

    // 键规则与项目隔离：前缀固定，两项目写入互不串扰。
    assert.equal(viewSnapshotStorageKey('/project/a'), 'atb.viewstate:/project/a', '快照键应含项目根绝对路径前缀');
    writeViewSnapshot('/project/a', snap);
    writeViewSnapshot('/project/b', { v: VIEW_SNAPSHOT_VERSION, view: 'runs' });
    assert.equal(readViewSnapshot('/project/a').view, 'status', 'A 项目快照不受 B 项目写入影响');
    assert.equal(readViewSnapshot('/project/b').view, 'runs', 'B 项目快照独立恢复');

    // 写读往返：载荷产自 VM realm，与主 realm 断言的形态比较统一走 JSON（原型无关）。
    assert.equal(
      JSON.stringify(readViewSnapshot('/project/a')),
      JSON.stringify(snap),
      '写后读回应与载荷一致',
    );
    assert.equal(
      JSON.stringify(JSON.parse(environment.sessionStorage.getItem(viewSnapshotStorageKey('/project/a')))),
      JSON.stringify(snap),
      '观测面读回应与载荷一致（写入走 sessionStorage 通道）',
    );
    console.log('✓ 快照 schema 与往返（action）：字段齐全、空态归一、项目隔离、写读一致');
  } finally {
    await environment.dispose();
  }
}

// 容错回落用例：读取侧的失效防御——版本不符（未来 schema / 手改存储）与无项目输入
// 均按「无快照」静默处理，不抛错不阻塞恢复链路；损坏 JSON 分支须直接篡改存储，
// 业务写通道无法产出，属视图桩能力（视图用例 R11 覆盖），此处不重复。
async function snapshotVersionFallback() {
  const environment = await bootBoardActionEnvironment();
  try {
    const { writeViewSnapshot, readViewSnapshot, buildViewSnapshot, VIEW_SNAPSHOT_VERSION } = environment.exports.board;

    // 版本不符按无快照处理（写通道产出的载荷版本号与读取校验不一致时静默回落）。
    writeViewSnapshot('/project/a', { v: VIEW_SNAPSHOT_VERSION + 1, view: 'runs' });
    assert.equal(readViewSnapshot('/project/a'), null, '版本不符应视为无快照');

    // 无项目输入不读不组装。
    assert.equal(readViewSnapshot(null), null, '无项目不读快照');
    assert.equal(readViewSnapshot(''), null, '空项目不读快照');
    assert.equal(buildViewSnapshot({ state: {} }), null, '无项目不组装快照载荷');
    console.log('✓ 快照容错回落（action）：版本不符与无项目输入按无快照处理');
  } finally {
    await environment.dispose();
  }
}

await runCases([snapshotSchemaAndRoundTrip, snapshotVersionFallback]);
