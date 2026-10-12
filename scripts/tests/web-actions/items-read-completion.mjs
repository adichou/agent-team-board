// REQ-20261008-0020261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/items-read-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture, reply, deferred } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
async function fixture(options = {}) {
    const editSide = { open: true, id: 'REQ-20261008-001', project: '/p', heading: '描述', origTitle: '原题', seq: 1 };
    const seen = [];
    const f = await actionFixture({ domain: 'items', state: { project: '/p', drawer: { id: 'REQ-20261008-001', item: null, tab: 'info', doc: null, docCache: {} } }, components: { editSide,
            prepareEditRead: () => { }, setEditView: () => { }, fillEditForm: (title, desc) => seen.push({ title, desc }), editReadError: (error) => seen.push({ error }),
            renderDrawer: () => { }, activateDrawerTab: () => { }, showDocPlaceholder: () => { }, renderItemDoc: (content, name) => seen.push({ content, name }), ...options.components }, seed(fs, root) { const id = 'REQ-20261008-001', dir = root + '/agent-team-board/data/requirements/' + id; fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(root + '/agent-team-board/runtime/status/' + id + '.json', JSON.stringify({ id, type: 'requirement', title: '原题', status: 'submitted', history: [] })); if (!options.deleted)
            fs.writeFileSync(dir + '/README.md', options.missing ? '# 原题\n其他正文' : '# 原题\n## 描述\n正文'); }, routes: options.routes || {} });
    return Object.assign(f, { editSide, seen });
}
/**
 * 场景：缺少描述节时不生成可编辑空草稿。
 * 输入：条目 README 只有标题与其他正文。
 * 预期：展示缺少描述节错误，不填充编辑描述。
 * 单号：REQ-20261008-0020261007-001
 */
async function missingDescriptionCannotBecomeEditableEmptyDraft(){const f=await fixture({missing:true});try{
  await f.action.loadEditContent();assert.match(f.seen[0].error,/缺少「描述」节/);assert.equal(f.seen.some(x=>'desc'in x),false);
}finally{await f.dispose();}}
/**
 * 场景：迟到编辑读取不得回填新一轮面板。
 * 输入：README 响应延迟，期间增加面板代号并设置新描述。
 * 预期：不填旧表单，新描述保留，请求仍绑定原项目。
 * 单号：REQ-20261008-0020261007-001
 */
async function lateEditReadCannotFillReopenedPanel(){const gate=deferred(),f=await fixture({routes:{'GET /api/item/REQ-20261008-001/doc/README.md': { phase:'response', wait:gate.promise }}});try{
  const pending=f.action.loadEditContent();f.editSide.seq++;f.editSide.origDesc='新面板';gate.resolve();await pending;
  assert.equal(f.seen.length,0);assert.equal(f.editSide.origDesc,'新面板');assert.equal(f.requests[0].query.project,'/p');
}finally{gate.resolve();await f.dispose();}}
/**
 * 场景：迟到详情读取不得替换另一个条目。
 * 输入：REQ-20261008-001 详情读取延迟，期间打开 REQ-20261008-002。
 * 预期：新抽屉的条目仍为 REQ-20261008-002。
 * 单号：REQ-20261008-0020261007-001
 */
async function staleDrawerCannotReplaceAnotherItem(){const gate=deferred(),f=await fixture({routes:{'GET /api/item/REQ-20261008-001': { phase:'response', wait:gate.promise }}});try{
  const pending=f.action.refreshDrawer();f.state.drawer={id:'REQ-20261008-002',item:{id:'REQ-20261008-002'}};
  gate.resolve();await pending;assert.equal(f.state.drawer.item.id,'REQ-20261008-002');
}finally{gate.resolve();await f.dispose();}}
/**
 * 场景：详情刷新发现活动文档删除时回落基本信息。
 * 输入：抽屉活动页为 README，最新详情无该文档。
 * 预期：激活 info 页签并清空当前文档。
 * 单号：REQ-20261008-0020261007-001
 */
async function deletedActiveDocumentFallsBackToInfo(){let tab;const f=await fixture({components:{activateDrawerTab:t=>{tab=t;}},deleted:true});try{
  f.state.drawer.doc='README.md';f.state.drawer.tab='README.md';await f.action.refreshDrawer();assert.equal(tab,'info');assert.equal(f.state.drawer.doc,null);
}finally{await f.dispose();}}
await runCases([missingDescriptionCannotBecomeEditableEmptyDraft,lateEditReadCannotFillReopenedPanel,staleDrawerCannotReplaceAnotherItem,deletedActiveDocumentFallsBackToInfo]);
