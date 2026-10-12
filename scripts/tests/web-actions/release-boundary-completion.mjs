// REQ-20261007-001：四个模块的业务边界回归。
// 环境：完整生产 action；HTTP、时钟、存储与界面能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/release-boundary-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture, reply, plain } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
await runCases([
    /**
     * 场景：发布计划就绪按目标与阶段计算。
     * 输入：草稿运行及 Apple、Electron 预检阶段；Apple 缺项情况。
     * 预期：保持原阶段判断语义，空阶段的 every 结果也保持兼容。
     * 单号：REQ-20261007-001
     */
    async function releaseReadinessPreservesTargetStages() {
        const f = await actionFixture({ domain: 'release', state: {} });
        try {
            const a = f.action.runControls({ status: 'draft', target: 'apple', stages: [{ key: 'materials', status: 'done' }] });
            assert.equal(a.startReady, true);
            assert.equal(f.action.planPresentation({ target: 'apple', stages: [] }).appleReady, true);
            assert.equal(f.action.planPresentation({ target: 'apple', stages: [{ key: 'locate', status: 'failed' }] }).appleReady, false);
            assert.equal(f.action.planPresentation({ target: 'electron', stages: [{ key: 'local-precheck', status: 'done' }] }).electronReady, true);
        }
        finally {
            await f.dispose();
        }
    },
    /**
     * 场景：发布表单归一与取消状态管理。
     * 输入：Electron 表单带空白和缺省输出目录；确认、新建面板依次取消。
     * 预期：归一标题和路径，空白输出目录回落 dist；取消按层级只关闭一层且忙态不误关。
     * 单号：REQ-20261007-001
     */
    async function releaseDraftNormalizationAndCancellation() {
        const state = { newPanel: { type: 'electron', busy: false }, planModal: { run: { id: 'R' } }, product: { planModal: { id: 'P' } }, data: { env: { electron: { appName: 'App' } } } };
        const f = await actionFixture({ domain: 'release', state, components: { render() { } } });
        try {
            const m = f.action.normalizeNewValues('electron', { version: ' 1 ', outDir: ' ', platforms: ['mac'] });
            assert.equal(m.version, '1');
            assert.equal(m.outDir, 'dist');
            assert.equal(m.appName, 'App');
            assert.equal(f.action.normalizeNewValues('electron', {macArch:' arm64 '}).macArch, ' arm64 ', '下拉框值保持原有不去空白口径');
            assert.equal(f.action.dismissOverlay(), true);
            assert.equal(state.product.planModal, null);
            assert.ok(state.planModal);
            f.action.dismissOverlay();
            assert.equal(state.planModal, null);
            state.newPanel.busy = true;
            assert.equal(f.action.closeNewPanel(), false);
        }
        finally {
            await f.dispose();
        }
    },
]);
