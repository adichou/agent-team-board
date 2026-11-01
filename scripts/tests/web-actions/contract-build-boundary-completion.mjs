// REQ-20261007-001：四个模块的业务边界回归。
// 环境：完整生产 action；HTTP、时钟、存储与界面能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/build-boundary-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture, reply, plain, deferred } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
await runCases([
    /**
     * 场景：构建编辑关闭、切换和刷新保护由 action 管理。
     * 输入：有效版本与就绪文档流程，带未保存编辑内容和忙态。
     * 预期：未保存先记录挂起动作，忙态不关闭，放弃后可关闭并保持轻量移除。
     * 单号：REQ-20261007-001
     */
    async function buildDialogOwnershipAndUnsavedGuard() {
        const state = { data: { versions: [{ id: 'V' }] }, selVerId: 'V', pf: { verId: 'V', phase: 'ready', plan: { langs: ['cn'] }, edit: { open: true, file: 'README.md', content: 'new', disk: 'old', busy: false } } };
        const events = [];
        const f = await actionFixture({ domain: 'build', state, components: { render() { }, removeEditDialog: () => events.push('remove') } });
        try {
            f.action.requestEditClose();
            assert.equal(state.pf.edit.pending.kind, 'close');
            state.pf.edit.busy = true;
            f.action.requestEditClose();
            assert.ok(state.pf.edit);
            state.pf.edit.busy = false;
            f.action.closeEditDialog();
            assert.equal(state.pf.edit, null);
            assert.deepEqual(events, ['remove']);
        }
        finally {
            await f.dispose();
        }
    },
    /**
     * 场景：版本删除、文档审查和确认就绪由 action 提供。
     * 输入：已发布版本、合并中版本及缺少流程文件的自定义文档计划。
     * 预期：删除资格不放宽；标准、自定义默认语言与其他语言文件回退一致且不改输入。
     * 单号：REQ-20261007-001
     */
    async function buildVersionAndReviewModels() {
        const f = await actionFixture({ domain: 'build', state: { mergeBusy: false } });
        try {
            assert.equal(f.action.versionControls({ release: { published: true } }).deleteDisabled, true);
            assert.equal(f.action.versionControls({ status: 'merging' }).deleteDisabled, true);
            const plan = { langs: ['cn', 'en'], customDocs: ['MIGRATION'] };
            const copy = JSON.stringify(plan);
            const m = f.action.reviewModel(plan, 'MIGRATION');
            assert.deepEqual(plain(m.pair).map(x => x.state), ['unsummarized', 'untranslated']);
            assert.equal(JSON.stringify(plan), copy);
        }
        finally {
            await f.dispose();
        }
    },
    /**
     * 场景：文档翻译与提交资格不在 View 重算。
     * 输入：已审核默认语言、剩余翻译目标、服务端提交资格及运行中翻译。
     * 预期：翻译可执行，提交保留服务端资格；运行中翻译禁用并回显进度。
     * 单号：REQ-20261007-001
     */
    async function documentButtonsUseActionRules() {
        const f = await actionFixture({ domain: 'build' });
        try {
            const pf = { plan: { langs: ['cn', 'en'], docsFlow: { files: [{ file: 'README.md', lang: 'cn', state: 'reviewed' }, { file: 'README_en.md', lang: 'en', state: 'translated' }], canTranslate: true, canCommit: false } } };
            assert.equal(f.action.translationControls(pf).can, true);
            assert.equal(f.action.commitControls(pf).ok, false);
            pf.plan.translate = { phase: 'running', counts: { translated: 1, total: 4 } };
            assert.equal(f.action.translationControls(pf).running, true);
            assert.equal(f.action.translationControls(pf).label, '翻译中 1/4');
        }
        finally {
            await f.dispose();
        }
    },
    /**
     * 场景：构建发布和内测按钮保留阶段与空闲规则。
     * 输入：已合并版本、成功或运行中的发布记录、处理中内测。
     * 预期：成功显示已发布，运行中显示发布中；内测处理中不可修复能力。
     * 单号：REQ-20261007-001
     */
    async function publishAndBetaRulesUseDomainModels() {
        const f = await actionFixture({ domain: 'build', state: { releaseFlow: null } });
        try {
            assert.equal(f.action.publishControls({ status: 'merged' }, { runs: [{ status: 'succeeded' }] }).label, '已发布');
            assert.equal(f.action.publishControls({ status: 'merged' }, { runs: [{ status: 'running' }] }).label, '发布中…');
            assert.equal(f.action.betaPresentation({ status: 'processing' }).fixDisabled, true);
        }
        finally {
            await f.dispose();
        }
    },
    /**
     * 场景：构建会话打开先复制，并发只执行一次。
     * 输入：回填版本提示词、延迟复制适配，重复触发打开。
     * 预期：复制一次后导航一次，空提示词仍按原规则打开会话。
     * 单号：REQ-20261007-001
     */
    async function buildSessionCopySingleFlight() {
        let release;
        const gate = new Promise(r => { release = r; }), events = [];
        const f = await actionFixture({ domain: 'build', state: { project: '/p', answer: { verId: 'V' }, data: { versions: [{ id: 'V', name: '标题', description: '描述', items: [] }] } }, components: { copyText: async () => { events.push('copy'); await gate; return true; }, requestSessionOpen: url => events.push(url) } });
        try {
            const pending = f.action.copyPromptAndOpenSession('codex', 'codex://test');
            await f.action.copyPromptAndOpenSession('codex', 'duplicate');
            assert.deepEqual(events, ['copy']);
            release();
            await pending;
            assert.deepEqual(events, ['copy', 'codex://test']);
        }
        finally {
            release();
            await f.dispose();
        }
    },
    /**
     * 场景：挑选合并的源码祖先与发布文档分别去重计数。
     * 输入：两条所选条目共享源码祖先，另有发布文档祖先，hash 大小写不同。
     * 预期：源码和文档各计一条，受影响条目计两条，输入分析不被修改。
     * 单号：REQ-20261007-001
     */
    async function mergeScopeKeepsClassificationAndDeduplication() {
        const plan = { currentBranch: 'dev', mergeAnalysis: { perItem: [{ itemId: 'A', intermediates: [{ hash: 'ABC', docOnly: false }, { hash: 'DEF', docOnly: true }] }, { itemId: 'B', intermediates: [{ hash: 'abc', docOnly: false }] }] } };
        const f = await actionFixture({ domain: 'build' });
        try {
            const original = JSON.stringify(plan), m = f.action.mergeScopeModel(plan);
            assert.equal(m.depN, 1);
            assert.equal(m.docN, 1);
            assert.equal(m.affectedN, 2);
            assert.equal(m.depRows[0].hash, 'abc');
            assert.equal(JSON.stringify(plan), original);
        }
        finally {
            await f.dispose();
        }
    },
    /**
     * 场景：程序化打开发布页的返回值等待实际读取完成。
     * 输入：指定有效版本，发布状态接口延迟返回。
     * 预期：读取完成前返回的 Promise 不提前结束，完成后发布模型就绪且只读一次。
     * 单号：REQ-20261007-001
     */
    async function releaseEntryWaitsForActualRead() {
        const gate = deferred(), state = { project: '/p', selVerId: 'V', step: 'plan', tab: 'versions', pf: { verId: 'V', phase: 'ready', plan: {} }, data: { isRepo: true, versions: [{ id: 'V' }] } };
        const f = await actionFixture({ domain: 'build', state, components: { render() { } }, routes: { 'GET /api/build-publish/state': { phase:'response', wait:gate.promise } } });
        try {
            let settled = false;
            const pending = f.action.openReleaseTab('V');
            Promise.resolve(pending).then(() => { settled = true; });
            await f.until(() => f.requests.length === 1);
            await Promise.resolve();
            assert.equal(settled, false, '不能只等到读操作启动就提前结束');
            gate.resolve();
            await pending;
            assert.equal(state.rel.phase, 'ready');
            assert.equal(f.requests.length, 1);
        }
        finally {
            gate.resolve();
            await f.dispose();
        }
    },
]);
