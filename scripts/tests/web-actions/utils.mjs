// ATB 项目专属测试助手（只能用于 agent-team-board 项目）：装配看板环境，并基于跨项目
// environment 的通用观测面（requests / unexpected / logs / readTextFile / listDir）组装
// 业务断言数据；agent-team-board 目录布局约定集中在此。
// View–Action 架构：用例从 action 层进入——前端 action 源码与 API 通道经 sideEntries 进 VM
// （fetch 替身直达同 VM 服务端），用例经 environment.exports.<域> 调用真实源码导出；
// HTTP、文件系统、时钟和进程均经库的 mock；组件引用（createComponents）模拟 View。
// 依赖方向：utils → environment，不反向依赖。
// 单独运行用例同样封锁原生网络；请求只进入库的内存 mock。
import 'litenvi-node/network-guard.cjs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { buildMockEnvironment, buildProcessEnvironment, createElement } from 'litenvi-node/environment.mjs';

// Mock 世界常量：ATB 用例的虚拟项目根（环境注入、初始数据铺设、业务路径推导与请求参数同源使用）。
export const PROJECT_ROOT = '/mock/project';

const boardRootOf = () => `${PROJECT_ROOT}/agent-team-board`;

// ---------- ATB 装配：生产入口、进程环境与看板初始数据 ----------
const atbServerFile = fileURLToPath(new URL('../../server.mjs', import.meta.url));

function initialAtbBoardData(filesystem) {
  // 只铺设初始数据；之后状态、编号和条目文档均由真实生产业务写入。
  const boardRoot = boardRootOf();
  for (const relative of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks']) {
    filesystem.mkdirSync(`${boardRoot}/${relative}`, { recursive: true });
  }
  filesystem.writeFileSync('/mock/registry.json', JSON.stringify({ version: 1, projects: [PROJECT_ROOT] }));
  filesystem.writeFileSync(`${boardRoot}/runtime/config.json`, JSON.stringify({
    version: 1, date: '20261008', counters: { requirement: 0, bug: 0 },
  }));
  filesystem.writeFileSync(`${PROJECT_ROOT}/.gitignore`, 'agent-team-board/runtime/\n');
}

// 写入失败注入谓词：命中看板状态文件的写入按 EIO 失败（状态容错用例经 options.failWrite 启用）。
export const failOnStatusWrite = (target) => typeof target === 'string' && target.includes('/runtime/status/');

function atbEnvironmentOptions(options) {
  // seed：用例级补充播种（fixture 文件、第二项目等），在标准看板初始数据之后执行。
  // uninitializedBoard：跳过标准看板铺设（/api/init 等初始化链路用例用）——世界从
  // 「空项目目录、未注册、未初始化」开始，仅保证项目根存在（resolveProjectPath 需要）。
  const { seed, uninitializedBoard = false, ...rest } = options;
  return {
    projectRoot: PROJECT_ROOT,
    srcRoot: atbServerFile,
    // 生产入口以包依赖引用 lite 门面（litenvi-node/lite-*.mjs）——VM/子进程世界放行该包前缀
    packageAllowlist: ['litenvi-node/'],
    env: { ATB_HOST: '127.0.0.1', ATB_PORT: '8888', ATB_REGISTRY: '/mock/registry.json' },
    initialData: (filesystem) => {
      if (uninitializedBoard) {
        filesystem.mkdirSync(PROJECT_ROOT, { recursive: true });
      } else {
        initialAtbBoardData(filesystem);
      }
      if (seed) seed(filesystem);
    },
    ...rest,
  };
}

export function bootAtbEnvironment(options = {}) {
  return buildMockEnvironment(atbEnvironmentOptions(options));
}

export function bootAtbProcessEnvironment(options = {}) {
  return buildProcessEnvironment(atbEnvironmentOptions(options));
}

// 前端 action 模块清单（随环境附加入口加载，经 environment.exports.<key> 取用）。
const actionModule = (name) => fileURLToPath(new URL(`../../web/actions/${name}.mjs`, import.meta.url));
const ACTION_MODULES = [
  'board', 'items', 'git', 'project', 'settings', 'tasks', 'holds', 'confirms', 'release', 'marketing', 'dispatch',
].map((key) => ({ key, file: actionModule(key) }));

// 装配带 action 附加入口的看板环境：服务端主入口不变，全部 action 模块同 VM 加载。
export function bootBoardActionEnvironment(options = {}) {
  return bootAtbEnvironment({ ...options, sideEntries: ACTION_MODULES });
}

// ATB API 公共参数：看板所有请求都携带项目根（action 链路之外的基础观测通道）。
export function request(environment, method, pathname, body) {
  const url = new URL(pathname, 'http://mock-environment.local');
  url.searchParams.set('project', PROJECT_ROOT);
  return environment.http.request(method, `${url.pathname}${url.search}`, body);
}

export function readRequirements(environment) {
  const statusDir = `${boardRootOf()}/runtime/status`;
  return environment.fs.listDir(statusDir).sort()
    .map((name) => JSON.parse(environment.fs.readTextFile(`${statusDir}/${name}`)))
    .filter((item) => item.type === 'requirement');
}

export function readDescription(environment, id) {
  return environment.fs.readTextFile(`${boardRootOf()}/data/requirements/${id}/README.md`);
}

export function readDocuments(environment, id) {
  return environment.fs.listDir(`${boardRootOf()}/data/requirements/${id}`).sort();
}

export function creationRequests(environment) {
  return environment.http.requests.filter((req) => req.method === 'POST' && req.path === '/api/new');
}

// 界面组件引用替身（action 口径最小形态）：数据 action 只依赖状态容器；需要元素/回调的
// 用例按需补充（见 createBoardComponents）。
export function createComponents(overrides = {}) {
  return Object.assign({ state: { project: PROJECT_ROOT } }, overrides);
}

// 看板拉取用组件引用替身：状态容器 + 替身元素 + 渲染回调计数。action 对组件的全部作用
// （状态写入、元素标记、回调驱动）在此可见、可断言；overrides 可按用例覆盖顶层键。
export function createBoardComponents(overrides = {}) {
  const state = { project: PROJECT_ROOT, reqSort: 'updated-desc', board: null, boardJson: '', drawer: {} };
  const calls = { renderBoard: 0, onNewItem: 0, refreshDrawer: 0 };
  const components = {
    state,
    pollState: createElement('span'),
    onConnection(online) {
      this.pollState.textContent = online ? '●' : '○';
      this.pollState.title = online ? '实时连接：每 2 秒自动刷新' : '服务离线：数据停止刷新';
      this.pollState.classList.toggle('off', !online);
    },
    renderBoard: () => { calls.renderBoard += 1; },
    onNewItem: () => { calls.onNewItem += 1; },
    refreshDrawer: () => { calls.refreshDrawer += 1; },
    calls,
  };
  return Object.assign(components, overrides);
}

// 用例集统一运行器：顺序执行、单例失败不中断其余用例、最后汇总；有失败以非零退出（shell 契约）。
// 末尾输出 CASES_SUMMARY 机器可读行，供聚合入口（action.test.mjs）汇总跨文件用例统计，
// failedNames 携带失败用例名清单（聚合入口据此在结尾统一展示全部失败用例）。
export async function runCases(cases) {
  let failed = 0;
  const failedNames = [];
  for (const run of cases) {
    try {
      await run();
    } catch (error) {
      failed += 1;
      failedNames.push(run.name);
      console.error(`✗ ${run.name}：${error.message}`);
      if (process.env.ATB_CASE_STACK) console.error(error.stack); // 定位深堆栈时启用
    }
  }
  console.log(`CASES_SUMMARY ${JSON.stringify({ total: cases.length, failed, failedNames })}`);
  if (failed) {
    console.error(`共 ${cases.length} 个用例，失败 ${failed}`);
    process.exit(1);
  }
  console.log(`共 ${cases.length} 个用例，全部通过`);
}
