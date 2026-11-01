#!/usr/bin/env node
// REQ-20261007-001 action 用例（web-actions）：应用装配接入测试证据域（AM-08）。
// 输入：createTestingDomain 装配适配器（延迟实例化 testing 域）。
// 预期：域可用且实例稳定（复用闭包）；按当前抽屉条目读取证据；迟到隔离合同由域内保证。
// 单号：REQ-20261007-001
import assert from 'node:assert/strict';
import { actionFixture } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';

async function testingDomainAdapterWiresEvidence() {
  const f = await actionFixture({
    domain: 'application',
    factory: 'createApplicationActions',
    state: { project: '/p', drawer: { id: 'REQ-20261013-001' }, tasks: {}, codex: {}, git: {}, layout: {} },
    components: {},
    seed(fs, projectRoot) {
      const dir = `${projectRoot}/agent-team-board/data/requirements/REQ-20261013-001/tests`;
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(`${dir}/manifest.json`, JSON.stringify({ schema: 1, methods: [], cases: {}, files: {} }));
    },
  });
  try {
    const app = f.action;
    const domain = f.exports.application.createTestingDomain({ state: f.state });
    assert.ok(domain.actions, 'testing 域经装配适配器可用');
    assert.equal(domain.actions, domain.actions, '实例稳定（延迟实例化后复用）');
    const r = await domain.actions.refreshItemEvidence();
    assert.equal(r.evidence.status, 'partial', '按当前抽屉条目读取（部分证据如实标记）');
    assert.ok(app, '应用装配入口不受影响');
  } finally { await f.dispose(); }
}

runCases([testingDomainAdapterWiresEvidence]).catch((e) => { console.error(e); process.exit(1); });
