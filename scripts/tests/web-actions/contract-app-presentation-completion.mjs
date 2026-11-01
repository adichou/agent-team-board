// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/app-presentation-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture, plain } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
await runCases([
  /**
   * 场景：确认任务的阶段、耗时与超时展示。
   * 输入：已结束任务、运行到测试阶段的任务，以及非法和未来开始时间。
   * 预期：结束任务无运行模型；运行任务显示 5 秒和默认 3600 秒上限，阶段标记正确，非法时间为横线、未来时间为 0。
   * 单号：REQ-20261007-001
   */
  async function confirmationProgressKeepsStageAndTimeoutRules() {
    const f = await actionFixture({ domain: 'app' });
    try {
      assert.equal(f.action.confirmTaskModel({ status: 'finished' }), null);
      const task = { status: 'running', action: 'continue', stage: 'test', startedAt: '2026-10-08T03:59:55Z' };
      const m = f.action.confirmTaskModel(task);
      assert.equal(m.elapsed, '5');
      assert.equal(m.limitSec, '3600');
      assert.equal(m.stageText, '测试运行中');
      assert.deepEqual(plain(m.stages).map(({ mark, cls }) => [mark, cls]), [['✓', 'done'], ['✓', 'done'], ['●', 'cur'], ['○', 'todo']]);
      assert.equal(f.action.confirmTaskElapsedText({ startedAt: 'bad' }), '—');
      assert.equal(f.action.confirmTaskElapsedText({ startedAt: '2027-01-01' }), '0');
    } finally { await f.dispose(); }
  },
  /**
   * 场景：确认原因保留完整输出并去除重复正文。
   * 输入：挂起原因与含 emoji 的完整输出，以及原因和输出完全相同。
   * 预期：正文完整拼接，按字符计数；相同内容不重复追加。
   * 单号：REQ-20261007-001
   */
  async function confirmationReasonRetainsCompleteOutput() {
    const f = await actionFixture({ domain: 'app' });
    try {
      const m = f.action.confirmReasonModel({ reason: '挂起', error: { full: '输出🔎' } });
      assert.equal(m.body, '挂起\n输出🔎');
      assert.equal(m.n, 6, '按字符计数，保留完整输出');
      assert.equal(f.action.confirmReasonModel({ reason: '同一内容', error: { full: '同一内容' } }).body, '同一内容');
    } finally { await f.dispose(); }
  },
  /**
   * 场景：续跑提示卡只属于当前打开的分析确认项。
   * 输入：当前面板 A，其他项 B、开发确认、等待和已确认状态；已有复制失败提示词。
   * 预期：跨项和开发确认无卡；等待不可见，已确认可见；复制失败状态与提示词原文保留。
   * 单号：REQ-20261007-001
   */
  async function resumeCardOnlyBelongsToOpenAnalysisItem() {
    const side = { open: true, id: 'A' };
    const state = { project: '/p', confirms: { resume: new Map() } };
    const f = await actionFixture({ domain: 'app', state, components: { confirmSide: side } });
    try {
      assert.equal(f.action.confirmResumeModel({ itemId: 'B', state: 'confirmed' }), null);
      assert.equal(f.action.confirmResumeModel({ itemId: 'A', kind: 'develop', state: 'confirmed' }), null);
      assert.equal(f.action.confirmResumeModel({ itemId: 'A', state: 'waiting' }).visible, false);
      assert.equal(f.action.confirmResumeModel({ itemId: 'A', state: 'confirmed' }).visible, true);
      state.confirms.resume.set('A', { status: 'copy-failed', prompt: '保留提示词' });
      const m = f.action.confirmResumeModel({ itemId: 'A', state: 'confirmed' });
      assert.equal(m.copyResult, true);
      assert.equal(m.copied, false);
      assert.equal(m.st.prompt, '保留提示词');
    } finally { await f.dispose(); }
  },
  /**
   * 场景：剪贴板只选取图片文件项。
   * 输入：空项、文本项、PNG 文件、PDF 文件及空列表。
   * 预期：仅返回 PNG 文件项；空列表为空，不把文本或非图片当成截图。
   * 单号：REQ-20261007-001
   */
  async function imageClipboardFilteringRetainsTextPaste() {
    const f = await actionFixture({ domain: 'app' });
    try {
      const image = { kind: 'file', type: 'image/png' };
      assert.deepEqual(plain(f.action.clipboardImages([null, { kind: 'string', type: 'text/plain' }, image, { kind: 'file', type: 'application/pdf' }])), [image]);
      assert.deepEqual(plain(f.action.clipboardImages([])), []);
    } finally { await f.dispose(); }
  },
]);
