// 官网仓库皮下测试：完整 Controller 经内存 HTTP 调用真实后端，不替换业务实现。
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createInstrumenter } from 'istanbul-lib-instrument';
import coverageLibrary from 'istanbul-lib-coverage';
import { bootAtbEnvironment, PROJECT_ROOT, runCases } from './web-actions/utils.mjs';

if (!vm.SourceTextModule) {
  const result = spawnSync(process.execPath, ['--experimental-vm-modules', fileURLToPath(import.meta.url)], { stdio: 'inherit', env: process.env });
  process.exit(result.status ?? 1);
}

const moduleFile = fileURLToPath(new URL('../web/actions/homepageRepo.mjs', import.meta.url));
const settingsFile = fileURLToPath(new URL('../web/actions/settings.mjs', import.meta.url));
const appFile = fileURLToPath(new URL('../web/app.js', import.meta.url));
const input = { rootDirectory: ' /site ', projectId: 'official-site' };
export const measuredCoverage = coverageLibrary.createCoverageMap({});

// 只装配完整的 DOM 显示/绑定函数；业务 Controller 与后端始终由生产模块完整加载。
const ts = createRequire(import.meta.url)('typescript');
const appSource = readFileSync(appFile, 'utf8');
const parsed = ts.createSourceFile(appFile, appSource, ts.ScriptTarget.Latest, true);
const viewNames = ['homepageSettingsHtml', 'bindHomepageSettings', 'renderHomepageSettingsStatus', 'paintSettingsView'];
const viewFunctions = parsed.statements.filter(node => ts.isFunctionDeclaration(node) && viewNames.includes(node.name.text));
let viewSource = '', position = 0;
for (const node of viewFunctions) {
  viewSource += appSource.slice(position, node.getStart(parsed)).replace(/[^\r\n]/g, ' ');
  viewSource += node.getText(parsed);
  position = node.end;
}
const viewInstrumenter = createInstrumenter({ coverageVariable: 'ATB_HOMEPAGE_COV' });
const instrumentedView = viewInstrumenter.instrumentSync(viewSource, appFile);

async function fixture() {
  const env = await bootAtbEnvironment({
    sideEntries: [{ key: 'homepageRepo', file: moduleFile }, { key: 'settings', file: settingsFile }],
    seed(fs) {
      fs.mkdirSync('/site/.git/refs/heads', { recursive: true });
      fs.writeFileSync('/site/.git/refs/heads/main', 'a'.repeat(40));
      fs.mkdirSync('/other', { recursive: true });
    },
  });
  const state = { project: PROJECT_ROOT };
  const homepageRepo = {};
  const controller = env.exports.homepageRepo.createHomepageRepoController(state, homepageRepo);
  const settings = env.exports.settings.createSettingsInteractionActions({ state, homepageSettings: homepageRepo, releaseTargetSettings: {} });
  const dispose = env.dispose;
  env.dispose = async () => {
    const coverage = env.global('ATB_HOMEPAGE_COV');
    if (coverage) measuredCoverage.merge(coverage);
    await dispose();
  };
  return { env, state, homepageRepo, controller, settings };
}

// DOM 替身只记录属性、监听器和节点替换；初始值解析自真实模板，不包含业务判断。
function formView() {
  const view = {
    section: null,
    querySelector(selector) {
      if (selector === '.homepage') return this.section;
      return this.section?.controls.get(selector) ?? null;
    },
    set innerHTML(html) {
      const controls = new Map();
      for (const id of ['homepageRoot', 'homepageProductId', 'homepageSave', 'homepageRetry', 'homepageReturn', 'homepageStatus', 'homepageLoading']) {
        if (!html.includes(`id="${id}"`)) continue;
        const listeners = new Map();
        controls.set(`#${id}`, {
          value: html.match(new RegExp(`id="${id}" value="([^"]*)"`))?.[1] ?? '',
          listeners, disabled: false, hidden: false, textContent: '',
          addEventListener(name, callback) { listeners.set(name, callback); },
        });
      }
      this.section = {
        controls,
        dataset: {
          project: html.match(/data-project="([^"]*)"/)?.[1],
          valuesVersion: html.match(/data-values-version="([^"]*)"/)?.[1],
        },
        replaceWith(node) { view.section = node; },
      };
    },
  };
  return view;
}

function installView(f, view) {
  const navigation = [];
  f.env.expose({
    view, state: f.state,
    applicationActions: () => ({
      settings: { ...f.settings, returnToRelease: () => navigation.push('return') },
      app: { retryConfiguration: async (kind, paint) => { navigation.push(kind); await f.controller.load(); paint(); } },
    }),
    esc: value => String(value),
    dispatchSettingsAreaHtml: () => '', releaseTargetSettingsHtml: () => '',
    taskSettingsAreaHtml: () => '', gitWorkflowAreaHtml: () => '', layoutMigrationAreaHtml: () => '',
    bindSettingsView: () => {}, bindReleaseTargetSettings: () => {},
  });
  f.env.evaluate(instrumentedView);
  return navigation;
}

await runCases([
  async function initialValuesAndSaveRoundtrip() {
    const { env, state, homepageRepo, controller } = await fixture();
    try {
      assert.equal(controller.getInitialValues().rootDirectory, '');
      assert.equal(controller.getInitialValues().projectId, 'project');
      assert.equal(controller.getStatus().disabled, true);
      await controller.save(input);
      assert.equal(env.http.requests.length, 0, '配置尚未加载时，Controller 本身也应拒绝保存');
      assert.equal(controller.getStatus().loading, true);
      assert.equal(controller.getStatus().name, '官网仓库');
      assert.match(controller.getStatus().architectureDescription, /Vite \+ Vue/);
      await controller.load();
      assert.equal(controller.getStatus().disabled, false);
      assert.equal(controller.getStatus().loading, false);
      assert.equal(controller.getStatus().saveLabel, '保存');
      assert.equal(controller.getStatus().returnAvailable, false);
      homepageRepo.source = { project: PROJECT_ROOT, versionId: 'V1' };
      assert.equal(controller.getStatus().returnAvailable, true);
      await controller.save(input);
      assert.equal(controller.getInitialValues().rootDirectory, '/site');
      assert.equal(controller.getInitialValues().projectId, 'official-site');
      assert.match(controller.getStatus().message, /已保存/);
      const writes = env.http.requests.filter(r => r.method === 'POST' && r.path === '/api/build-publish/config');
      assert.equal(writes.length, 1);
      assert.deepEqual(JSON.parse(JSON.stringify(writes[0].body)), { homepageRepoRoot: ' /site ', productId: 'official-site' });
      await controller.load();
      assert.equal(controller.getInitialValues().projectId, 'official-site', '重新读取应来自后端持久化结果');
      state.project = '/renamed';
      assert.equal(controller.getInitialValues().projectId, 'official-site', '已加载的明确值不会随项目名变化');
    } finally { await env.dispose(); }
  },
  async function duplicateSaveAndFailureRetry() {
    const { env, homepageRepo, controller } = await fixture();
    let release;
    const wait = new Promise(resolve => { release = resolve; });
    try {
      await controller.load();
      const remove = env.http.injectFault({ method: 'POST', path: '/api/build-publish/config', phase: 'request', wait, status: 500, body: { error: '写入失败' } });
      const pending = controller.save(input);
      assert.equal(controller.getStatus().disabled, true);
      assert.equal(controller.getStatus().saveLabel, '保存中…');
      assert.equal(controller.getStatus().message, '');
      await controller.save({ rootDirectory: '/other', projectId: 'ignored' });
      assert.equal(env.http.requests.filter(r => r.method === 'POST').length, 1);
      assert.equal(homepageRepo.value, '', '提交期间不把输入写进资源或草稿');
      release();
      await pending;
      assert.match(controller.getStatus().message, /保存失败：写入失败/);
      assert.equal(controller.getStatus().disabled, false);
      remove();
      await controller.save(input);
      assert.equal(controller.getStatus().error, null);
      assert.match(controller.getStatus().message, /已保存/);
      assert.equal(controller.getInitialValues().projectId, 'official-site');
    } finally { release(); await env.dispose(); }
  },
  async function readFailureAndStaleResponse() {
    const { env, state, controller } = await fixture();
    let release;
    const wait = new Promise(resolve => { release = resolve; });
    try {
      const removeFailure = env.http.injectFault({ method: 'GET', path: '/api/build-publish/config', status: 500, body: { error: '读取失败' } });
      await controller.load();
      assert.match(controller.getStatus().message, /官网配置读取失败/);
      assert.equal(controller.getStatus().loading, false);
      removeFailure();
      const removeDelay = env.http.injectFault({ method: 'GET', path: '/api/build-publish/config', phase: 'response', wait });
      const pending = controller.load();
      state.project = '/other';
      removeDelay();
      await controller.load();
      release();
      await pending;
      assert.equal(controller.getInitialValues().projectId, 'other', '旧项目响应不能覆盖新项目');
      assert.equal(controller.getStatus().error, null);
    } finally { release(); await env.dispose(); }
  },
  async function staleSaveCannotReplaceNewProject() {
    const { env, state, controller } = await fixture();
    let release;
    const wait = new Promise(resolve => { release = resolve; });
    try {
      await controller.load();
      const remove = env.http.injectFault({ method: 'POST', path: '/api/build-publish/config', phase: 'response', wait });
      const pending = controller.save(input);
      state.project = '/other';
      await controller.load();
      release();
      await pending;
      assert.equal(controller.getInitialValues().projectId, 'other');
      assert.equal(controller.getStatus().disabled, false);
      assert.equal(controller.getStatus().message, '');
      remove();
    } finally { release(); await env.dispose(); }
  },
  async function defaultsAndExplicitValues() {
    const { env } = await fixture();
    try {
      const state = {};
      const controller = env.exports.homepageRepo.createHomepageRepoController(state);
      assert.equal(controller.getInitialValues().projectId, '');
      state.project = 'C:\\projects\\my-project';
      assert.equal(controller.getInitialValues().projectId, 'my-project');
      const resource = { value: '', productId: '' };
      const explicit = env.exports.homepageRepo.createHomepageRepoController(state, resource);
      assert.equal(explicit.getInitialValues().projectId, '', '明确空值不被前端默认规则覆盖');
      assert.equal(explicit.getInitialValues().rootDirectory, '');
    } finally { await env.dispose(); }
  },
  async function staleErrorsAndNewSaveOwnership() {
    const { env, state, homepageRepo, controller } = await fixture();
    let releaseRead, releaseOld, releaseNew;
    try {
      const readWait = new Promise(resolve => { releaseRead = resolve; });
      const removeRead = env.http.injectFault({ method: 'GET', path: '/api/build-publish/config', phase: 'response', wait: readWait, status: 500, body: { error: '过期错误' } });
      const oldRead = controller.load();
      homepageRepo.seq++;
      releaseRead(); await oldRead;
      assert.equal(controller.getStatus().error, null, '同项目的新代号同样隔离旧读取错误');
      removeRead();
      await controller.load();
      const oldWait = new Promise(resolve => { releaseOld = resolve; });
      const removeOld = env.http.injectFault({ method: 'POST', path: '/api/build-publish/config', phase: 'response', wait: oldWait, status: 500, body: { error: '过期保存错误' } });
      const oldSave = controller.save(input);
      removeOld();
      state.project = '/other';
      await controller.load();
      const newWait = new Promise(resolve => { releaseNew = resolve; });
      const removeNew = env.http.injectFault({ method: 'POST', path: '/api/build-publish/config', phase: 'response', wait: newWait });
      const newSave = controller.save({ rootDirectory: '/site', projectId: 'new-id' });
      releaseOld(); await oldSave;
      assert.equal(controller.getStatus().error, null, '旧保存失败不能污染新项目');
      assert.equal(controller.getStatus().saveLabel, '保存中…', '旧请求不能释放新保存忙态');
      releaseNew(); await newSave;
      removeNew();
      assert.equal(controller.getInitialValues().projectId, 'new-id');
      assert.equal(controller.getStatus().disabled, false);
      const removeTimeout = env.http.injectFault({ method: 'POST', path: '/api/build-publish/config', error: new Error('请求超时') });
      await controller.save(input);
      assert.match(controller.getStatus().message, /请求超时/);
      assert.equal(controller.getStatus().disabled, false);
      removeTimeout();
    } finally { releaseRead?.(); releaseOld?.(); releaseNew?.(); await env.dispose(); }
  },
  async function viewOnlySubmitsOnSaveAndKeepsFailedInput() {
    const f = await fixture(), view = formView();
    const navigation = installView(f, view);
    try {
      f.env.evaluate('paintSettingsView(view)');
      const loadingHtml = f.env.evaluate('homepageSettingsHtml()');
      assert.match(loadingHtml, /正在读取官网配置/);
      assert.match(loadingHtml, /id="homepageSave" disabled/);
      const removeReadFailure = f.env.http.injectFault({ method: 'GET', path: '/api/build-publish/config', status: 500, body: { error: '初次读取失败' } });
      await f.controller.load();
      f.env.evaluate('paintSettingsView(view)');
      assert.equal(view.querySelector('#homepageLoading').hidden, true, '保留节点时仍需更新加载提示');
      assert.equal(view.querySelector('#homepageRetry').hidden, false);
      assert.match(view.querySelector('#homepageStatus').textContent, /初次读取失败/);
      removeReadFailure();
      await f.controller.load();
      f.homepageRepo.source = { project: PROJECT_ROOT, versionId: 'V1' };
      f.env.evaluate('paintSettingsView(view)');
      const root = view.querySelector('#homepageRoot'), project = view.querySelector('#homepageProductId');
      assert.equal(root.listeners.has('input'), false);
      assert.equal(project.listeners.has('input'), false);
      root.value = input.rootDirectory; project.value = input.projectId;
      assert.equal(f.homepageRepo.value, '', '输入没有同步进 Controller');
      const previous = view.section;
      f.env.evaluate('paintSettingsView(view)');
      assert.equal(view.section, previous, '其他设置重绘保留原始表单节点');
      assert.equal(root.value, input.rootDirectory);
      const remove = f.env.http.injectFault({ method: 'POST', path: '/api/build-publish/config', status: 500, body: { error: '写入失败' } });
      await view.querySelector('#homepageSave').listeners.get('click')();
      assert.equal(root.value, input.rootDirectory, '失败保留原始输入');
      assert.match(view.querySelector('#homepageStatus').textContent, /写入失败/);
      assert.equal(view.querySelector('#homepageRetry').hidden, false);
      assert.match(f.env.evaluate('homepageSettingsHtml()'), /id="homepageRetry">重新读取/);
      remove();
      await view.querySelector('#homepageSave').listeners.get('click')();
      assert.equal(root.value, '/site', '成功采用服务端规范值');
      assert.equal(view.querySelector('#homepageRetry').hidden, true);
      assert.match(view.querySelector('#homepageStatus').textContent, /已保存/);
      await view.querySelector('#homepageReturn').listeners.get('click')();
      await view.querySelector('#homepageRetry').listeners.get('click')();
      assert.deepEqual(navigation, ['return', 'homepage']);
      f.env.evaluate('bindHomepageSettings({ querySelector: () => null })');
      f.state.project = '/other';
      f.env.evaluate('renderHomepageSettingsStatus(view)');
      assert.equal(view.querySelector('#homepageRoot').value, '/site', '旧项目节点不接受新项目状态');
      await f.controller.load();
      f.env.evaluate('paintSettingsView(view)');
      assert.notEqual(view.section, previous, '新项目重建输入框');
      assert.equal(view.querySelector('#homepageProductId').value, 'other');
    } finally { await f.env.dispose(); }
  },
]);
