// REQ-20261007-001：四个模块的业务边界回归。
// 环境：完整生产 action；HTTP、时钟、存储与界面能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/commands-boundary-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture, reply, plain } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
await runCases([
    /**
     * 场景：命令切换、参数更新与历史选择由 action 管理。
     * 输入：两条命令、原参数及历史结果，依次切换与编辑。
     * 预期：换命令清参数，同命令保留输入；参数原文保留、附加参数归一，历史输出可选择。
     * 单号：REQ-20261007-001
     */
    async function commandSelectionAndInputOwnership() {
        const state = { groups: [{ label: '组', commands: [{ name: 'a' }, { name: 'b' }] }], sel: 'a', vals: { old: 'x' }, extra: 'old', history: [{ stdout: 'one' }], initialized: false };
        const f = await actionFixture({ domain: 'commands', state, components: { render() { }, renderList() { }, renderRecent() { }, renderDetail() { }, renderOutput() { } } });
        try {
            f.action.selectCommand('b');
            assert.deepEqual(plain(state.vals), {});
            f.action.updateArgument('b', '参数', ' 原文 ');
            f.action.selectCommand('b');
            assert.equal(state.vals['b|参数'], ' 原文 ');
            f.action.updateExtra(' --json ');
            assert.equal(state.extra, '--json');
            f.action.selectHistory(0);
            assert.equal(state.result.stdout, 'one');
            assert.equal(f.requests.length, 0);
        }
        finally {
            await f.dispose();
        }
    },
    /**
     * 场景：命令搜索与执行资格保持统一口径。
     * 输入：同组两条命令、带空白搜索词、必填参数与未初始化项目。
     * 预期：列表只返回匹配项；未初始化、缺必填或忙态不可执行。
     * 单号：REQ-20261007-001
     */
    async function commandListAndEligibilityModel() {
        const state = { groups: [{ label: '组', commands: [{ name: 'a', desc: '匹配' }, { name: 'b' }] }], query: ' 匹配 ', vals: {}, running: false, initialized: false };
        const f = await actionFixture({ domain: 'commands', state });
        try {
            assert.deepEqual(plain(f.action.catalogModel()).map(g => g.commands.map(c => c.name)), [['a']]);
            const spec = { name: 'a', args: [{ label: '单号', required: true }] };
            assert.equal(f.action.commandControls(spec).disabled, true);
            state.initialized = true;
            f.action.updateArgument('a', '单号', 'REQ-1');
            assert.equal(f.action.commandControls(spec).disabled, false);
            state.running = true;
            assert.equal(f.action.commandControls(spec).disabled, true);
        }
        finally {
            await f.dispose();
        }
    },
    /**
     * 场景：业务初始值由命令 action 创建。
     * 输入：空业务环境。
     * 预期：默认最近执行页，参数和历史为空，不自动运行或请求。
     * 单号：REQ-20261007-001
     */
    async function initialStateDefaultsBelongToAction() { const f = await actionFixture({ domain: 'commands' }); try {
        const state = f.exports.commands.createCommandsState();
        assert.equal(state.tab, 'recent');
        assert.equal(state.running, false);
        assert.deepEqual(plain(state.vals), {});
        assert.deepEqual(plain(state.history), []);
        assert.equal(f.requests.length, 0);
    }
    finally {
        await f.dispose();
    } },
]);
