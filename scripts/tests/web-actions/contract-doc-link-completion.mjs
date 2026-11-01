// REQ-20261007-001：四个模块的业务边界回归。
// 环境：完整生产 action；HTTP、时钟、存储与界面能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/doc-link-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture, reply, plain } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
await runCases([
    /**
     * 场景：演示预检识别旧服务并保持异常直接导航回退。
     * 输入：旧服务返回未知接口 JSON、普通成功和网络异常。
     * 预期：旧服务禁止导航并给原指引；其他情况允许导航。
     * 单号：REQ-20261007-001
     */
    async function demoClassificationAndFailureFallback() {
        const f = await actionFixture({ domain: 'items',seed(fs,root){const id='REQ-20261008-001',dir=root+'/agent-team-board/data/requirements/'+id;fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(dir+'/ui.html','<!doctype html><p>演示</p>');fs.writeFileSync(root+'/agent-team-board/runtime/status/'+id+'.json',JSON.stringify({id,type:'requirement',title:'演示条目',status:'submitted',history:[]}));}, routes: { 'GET /api/item/REQ-20261008-001/demo/ui.html': reply({ error: '未知接口：demo' }, 404) } });
        try {
            const m = await f.exports.items.demoNavigation('/api/item/REQ-20261008-001/demo/ui.html');
            assert.equal(m.navigate, false);
            assert.match(m.error, /atb serve/);
            delete f.routes['GET /api/item/REQ-20261008-001/demo/ui.html'];
            assert.equal((await f.exports.items.demoNavigation('/api/item/REQ-20261008-001/demo/ui.html')).navigate, true);
            assert.equal(f.requests.at(-1).serverResponse.status,200,'普通演示确实由服务器读取 HTML 成功');
            f.routes['GET /api/item/REQ-20261008-001/demo/ui.html'] = {disconnect:true};
            assert.equal((await f.exports.items.demoNavigation('/api/item/REQ-20261008-001/demo/ui.html')).navigate, true);
        }
        finally {
            await f.dispose();
        }
    },
    /**
     * 场景：文档链接资格保持单文件与附件边界。
     * 输入：相对演示、外链、子目录、附件路径及根路径。
     * 预期：只接管单文件演示与单层附件，原外链和越界形式不接管。
     * 单号：REQ-20261007-001
     */
    async function relativeLinkRulesRetainOriginalBoundary() {
        const f = await actionFixture({ domain: 'items' });
        try {
            assert.equal(f.exports.items.docDemoName('./ui-demo.html'), 'ui-demo.html');
            for (const s of ['https://x/a.html', 'sub/a.html', '../a.html', '#a'])
                assert.equal(f.exports.items.docDemoName(s), null);
            assert.equal(f.exports.items.docImageName('./attachments/a.png'), 'a.png');
            assert.equal(f.exports.items.docImageName('/attachments/a.png'), null);
        }
        finally {
            await f.dispose();
        }
    },
]);
