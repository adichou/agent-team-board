// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/input-rule-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture, plain, reply } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
await runCases([
  /**
   * 场景：分析答复归一选择与补充文本。
   * 输入：空答复、仅选择、选择与文本相同、带补充和仅文本五种输入。
   * 预期：丢弃空答复，文本去空白，相同内容不重复，补充以约定格式合并。
   * 单号：REQ-20261007-001
   */
  async function analysisAnswerMergeAndEmptyFiltering() {
    const f = await actionFixture({ domain: 'app' });
    try {
      assert.deepEqual(plain(f.exports.confirms.normalizeAnalysisAnswers([
        { q: 'empty', picked: '', text: ' ' }, { q: 'choice', picked: '方案 A', text: '' },
        { q: 'same', picked: '方案 A', text: ' 方案 A ' }, { q: 'extra', picked: '方案 A', text: ' 补充 ' },
        { q: 'text', text: ' 独立答复 ' }
      ])), [{ q: 'choice', text: '方案 A' }, { q: 'same', text: '方案 A' }, { q: 'extra', text: '方案 A（补充：补充）' }, { q: 'text', text: '独立答复' }]);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：挂起答复丢弃空白行并归一说明。
   * 输入：只有说明的空答复行，以及答复与说明均带空白的行。
   * 预期：空答复行不保存；有效答复与说明分别去空白。
   * 单号：REQ-20261007-001
   */
  async function holdAnswerTrimDoesNotSaveBlankRows() {
    const f = await actionFixture({ domain: 'app' });
    try {
      assert.deepEqual(plain(f.exports.holds.normalizeHoldAnswers([{ q: 'A', text: ' ', note: 'note' }, { q: 'B', text: ' 答复 ', note: ' 说明 ' }])), [{ q: 'B', text: '答复', note: '说明' }]);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：新建 action 归一标题和描述。
   * 输入：目标已确认，需求标题和描述前后带空白。
   * 预期：提交的标题与描述去除首尾空白。
   * 单号：REQ-20261007-001
   */
  async function newItemInputNormalizationLivesInAction() {
    const state = { project: '/p', projectsState: 'ok', laneQuick: { pending: false } };
    const f = await actionFixture({ domain: 'items', factory: 'createNewFormActions', state, routes: {}, components: { poll: async () => {} } });
    try {
      await f.action.submit({ type: 'req', title: ' 标题 ', description: ' 描述\n ', targetConfirmed: true });
      assert.equal(f.requests[0].body.title, '标题');
      assert.equal(f.requests[0].body.description, '描述');
    } finally { await f.dispose(); }
  },
  /**
   * 场景：应用 action 在创建前确认目标项目资格。
   * 输入：项目注册表加载中，再切为已加载并提交带空白标题。
   * 预期：加载中零请求；就绪后请求绑定当前项目且标题归一。
   * 单号：REQ-20261007-001
   */
  async function appCreationOwnsTargetEligibility() {
    const state = { project: '/p', projectsState: 'loading' };
    let f;
    f = await actionFixture({ domain: 'app', state, routes: {}, components: {
      newFormActions: () => f.exports.items.createNewFormActions({ state, toast() {}, setBusy() {}, closeModal() {}, setView() {}, poll: async () => {} })
    } });
    try {
      await f.action.submitNew({ type: 'req', title: ' 标题 ', description: ' 描述 ' });
      assert.equal(f.requests.length, 0, '未确认项目不允许创建');
      state.projectsState = 'ok';
      await f.action.submitNew({ type: 'req', title: ' 标题 ', description: ' 描述 ' });
      assert.equal(f.requests[0].query.project, '/p');
      assert.equal(f.requests[0].body.title, '标题');
    } finally { await f.dispose(); }
  },
  /**
   * 场景：公共搜索词归一兼容空值。
   * 输入：带空白关键词、纯空白和 undefined。
   * 预期：分别返回去空白关键词和空字符串。
   * 单号：REQ-20261007-001
   */
  async function searchQueryNormalizationIsShared() {
    const f = await actionFixture({ domain: 'app' });
    try {
      assert.equal(f.exports.board.normalizeSearchQuery(' 关键字 '), '关键字');
      assert.equal(f.exports.board.normalizeSearchQuery(' '), '');
      assert.equal(f.exports.board.normalizeSearchQuery(undefined), '');
    } finally { await f.dispose(); }
  },
  /**
   * 场景：完善徽标的三态与存量回退。
   * 输入：已接受条目的三种完善状态、缺字段和未知状态，以及计划条目。
   * 预期：三态标签正确；缺失或未知回落未完善，计划条目不显示徽标。
   * 单号：REQ-20261007-001
   */
  async function refinementBadgeStatesAndLegacyFallback() {
    const f = await actionFixture({ domain: 'app' });
    try {
      for (const [refineState, label] of [['unrefined', '未完善'], ['refining', '完善中'], ['refined', '已完善'], [undefined, '未完善'], ['unknown', '未完善']]) {
        assert.equal(f.exports.items.refineBadgeInfo({ status: 'accepted', refineState }).label, label);
      }
      assert.equal(f.exports.items.refineBadgeInfo({ status: 'planned', refineState: 'refining' }), null);
    } finally { await f.dispose(); }
  },
]);
