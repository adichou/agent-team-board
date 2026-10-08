// ATB 项目专属测试助手（只能用于 agent-team-board 项目）：装配看板环境，并基于跨项目
// environment 的通用观测面（requests / unexpected / logs / readTextFile / listDir）组装
// 业务断言数据；agent-team-board 目录布局约定集中在此。依赖方向：utils → environment，
// environment 不反向依赖。
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { buildMockEnvironment } from 'litenvi-node/environment.mjs';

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

export function bootAtbEnvironment(options = {}) {
  // seed：用例级补充播种（fixture 文件、第二项目等），在标准看板初始数据之后执行。
  // uninitializedBoard：跳过标准看板铺设（/api/init 等初始化链路用例用）——世界从
  // 「空项目目录、未注册、未初始化」开始，仅保证项目根存在（resolveProjectPath 需要）。
  const { seed, uninitializedBoard = false, ...rest } = options;
  return buildMockEnvironment({
    projectRoot: PROJECT_ROOT,
    srcRoot: atbServerFile,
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
  });
}

// ATB API 公共参数：看板所有请求都携带项目根。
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

// 用例集统一运行器：顺序执行、单例失败不中断其余用例、最后汇总；有失败以非零退出（shell 契约）。
// 末尾输出 CASES_SUMMARY 机器可读行，供聚合入口（action.test.mjs）汇总跨文件用例统计。
export async function runCases(cases) {
  let failed = 0;
  for (const run of cases) {
    try {
      await run();
    } catch (error) {
      failed += 1;
      console.error(`✗ ${run.name}：${error.message}`);
    }
  }
  console.log(`CASES_SUMMARY ${JSON.stringify({ total: cases.length, failed })}`);
  if (failed) {
    console.error(`共 ${cases.length} 个用例，失败 ${failed}`);
    process.exit(1);
  }
  console.log(`共 ${cases.length} 个用例，全部通过`);
}
