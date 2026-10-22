import assert from 'node:assert/strict';
import { buildProcessEnvironment } from 'litenvi-node/environment.mjs';
import { bootAtbProcessEnvironment, request, runCases } from './web-actions/utils.mjs';
import { seedHomepageData, INITIAL_CONFIG, UPDATED_ROOT, CONFIG_FILE } from './blackbox/baord-data.mjs';

/**
 * 场景：独立业务进程通过完整生产 HTTP 路由读写官网配置。
 * 输入：内存官网仓库，GET 配置、POST 保存新目录，再 GET 两次。
 * 预期：
 *   - 原生模块 Mock 进程使用 FakeTimers，父进程时钟与全局状态保持独立
 *   - 真实后端持久化归一结果，两次读取一致，写请求只有一次
 * 单号：REQ-20261022-001
 */
async function processBackendPersistsHomepageConfig() {
  assert.equal(typeof buildProcessEnvironment, 'function', '统一入口应导出进程装配方法');
  const date = Date, timeout = setTimeout;
  const environment = await bootAtbProcessEnvironment({ seed: seedHomepageData });
  try {
    assert.equal(environment.runtime, 'process', '应明确使用独立进程后端');
    const baseline = await request(environment, 'GET', '/api/build-publish/config');
    assert.equal(baseline.status, 200, '初次配置查询应成功');
    assert.equal(baseline.json.config.homepageRepoRoot, INITIAL_CONFIG.homepageRepoRoot, '初始配置应来自内存播种');
    const saved = await request(environment, 'POST', '/api/build-publish/config', { homepageRepoRoot: ` ${UPDATED_ROOT} ` });
    assert.equal(saved.status, 200, '真实保存路由应成功');
    const first = await request(environment, 'GET', '/api/build-publish/config');
    const second = await request(environment, 'GET', '/api/build-publish/config');
    assert.deepEqual(first.json, second.json, '连续读取应保持一致');
    assert.equal(JSON.parse(environment.fs.readTextFile(CONFIG_FILE)).homepageRepoRoot, UPDATED_ROOT, '只读快照应反映子进程真实写入');
    assert.equal(environment.http.requests.filter(entry => entry.method === 'POST').length, 1, '查询不得夹带额外写入');
    assert.equal(Date, date, '业务假时钟不得替换父进程 Date');
    assert.equal(setTimeout, timeout, '业务假时钟不得替换父进程 timer');
  } finally { await environment.dispose(); }
}

await runCases([processBackendPersistsHomepageConfig]);
