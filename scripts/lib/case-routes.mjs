// REQ-20261107-001 测试用例引用块路由（独立模块，server.mjs 在 handleTestingApiRoutes 之后、
// handleApi 之前一行分派；未匹配路径返回 false 放行）。case-source / case-run 只读项目内
// 文件、运行只读测试命令，不写任何条目状态；case-coverage 写条目目录内覆盖率报告文件并
// 经系统内部通道留痕提交（仅该文件，不写条目状态）：
//   GET  /api/testing/case-source?project=&path=&method=&lang= —— 方法源码解析载荷
//   POST /api/testing/case-run（JSON body {path, method}）     —— JS 单用例真实运行结果
//   POST /api/testing/case-coverage（JSON body {item}）        —— 内置覆盖率报告生成并留痕提交
//     （运行范围由服务端按条目 test-cases.md 的 code-ref-js 引用解析）
// 项目解析口径与 testing-routes 一致：BUG-20261211-003 起统一经 lib/project-resolve 唯一判定
//（原独立副本的「只认 projects 清单」严口径退场，已移出项目与宽口径同文案拒绝）。
import fs from 'litenvi-node/lite-fs.mjs';
import { i_dataDirFrom, i_resolveItemDir } from './core.mjs';
// BUG-20261211-003：?project= 解析收敛到 lib/project-resolve 唯一判定（已移出项目统一拒绝）
import { i_resolveProjectDeepLink } from './project-resolve.mjs';
import { i_resolveCaseRef } from './case-source.mjs';
import { i_runCase } from './case-run.mjs';
import { i_loadTaskSettings } from './task-settings.mjs';
import { i_runCoverage } from './case-coverage.mjs';
import { i_runDevChanges } from './case-dev-changes.mjs';
import { i_worktreeView } from './worktree.mjs';
// REQ-20261218-004 SPEC-02：前端围栏白名单的栈语言清单来源（静态路由）
import { i_stackLanguages } from './stack-support/lang-router.mjs';

// 私有：任务设置 testing 分区的 Swift 目标推导声明（testDirs / swiftTargets，BUG-20261215-018
// 用例运行入口与合回验证同一读取口径）；设置不可读回空数组（目标推导沿缺省约定退化）。
function f_projectSwiftTesting(root) {
  try {
    const dataDir = i_dataDirFrom(root);
    if (!dataDir) return { testDirs: [], swiftTargets: [] };
    const testing = i_loadTaskSettings(dataDir).testing;
    return {
      testDirs: Array.isArray(testing.testDirs) ? testing.testDirs : [],
      swiftTargets: Array.isArray(testing.swiftTargets) ? testing.swiftTargets : [],
    };
  } catch {
    return { testDirs: [], swiftTargets: [] };
  }
}

// 私有：项目声明的 TypeScript 测试命令（任务设置 testing.tsTestCommand，REQ-20261216-009；
// 单条运行入口与合回验证 / 确认复验同一读取口径；设置不可读回空串——跟随清单推断）。
function f_projectTsTestCommand(root) {
  try {
    const dataDir = i_dataDirFrom(root);
    if (!dataDir) return '';
    const cmd = i_loadTaskSettings(dataDir).testing.tsTestCommand;
    return typeof cmd === 'string' ? cmd.trim() : '';
  } catch {
    return '';
  }
}

function f_sendJson(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

function f_readJsonBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('error', () => resolve({}));
    req.on('end', () => {
      try {
        resolve(JSON.parse(String(chunks.join('')) || '{}'));
      } catch {
        resolve({});
      }
    });
  });
}

// 已注册项目解析（BUG-20261211-003 收敛）：?project= 统一经 lib/project-resolve 唯一判定
//（绝对路径 / 目录存在 / 模式闸门 / 已移出统一拒绝 / 未注册拒绝），返回 realpath 后的项目根；
// 失败抛错由本模块 catch-all 统一回 400（projectRemoved 标记随错误透传给前端）。
function f_resolveProject(u) {
  return i_resolveProjectDeepLink(u.searchParams.get('project'));
}

// 私有：用例预览与执行共用数据源。工作区只按已注册项目和条目记录解析。
function f_resolveCaseRoot(u) {
  const root = f_resolveProject(u);
  if (u.searchParams.get('source') !== 'worktree') return root;
  const dataDir = i_dataDirFrom(root);
  if (!dataDir) throw new Error('项目尚未初始化看板数据目录');
  const itemId = u.searchParams.get('item');
  i_resolveItemDir(dataDir, itemId);
  const worktree = i_worktreeView(dataDir, itemId);
  if (!worktree?.valid) throw new Error('工作区目录无效');
  return fs.realpathSync(worktree.path);
}

export async function i_handleCaseApiRoutes(req, res, u, pathname) {
  if (pathname !== '/api/testing/case-source' && pathname !== '/api/testing/case-run' && pathname !== '/api/testing/case-coverage' && pathname !== '/api/testing/case-report' && pathname !== '/api/testing/case-languages') return false;
  try {
    // REQ-20261218-004 SPEC-02：栈目录语言清单（前端围栏白名单不再各写一份；java 豁免在前端本地）
    if (req.method === 'GET' && pathname === '/api/testing/case-languages') {
      f_sendJson(res, 200, { languages: i_stackLanguages() });
      return true;
    }
    if (req.method === 'GET' && pathname === '/api/testing/case-source') {
      const root = f_resolveCaseRoot(u);
      const rel = u.searchParams.get('path');
      const method = u.searchParams.get('method');
      const lang = u.searchParams.get('lang');
      if (!rel || !method || !lang) {
        f_sendJson(res, 400, { error: '缺少 path/method/lang 参数' });
        return true;
      }
      const result = i_resolveCaseRef({ root, path: rel, method, lang });
      if (!result.ok) {
        f_sendJson(res, 400, { error: result.error });
        return true;
      }
      f_sendJson(res, 200, result);
      return true;
    }
    if (req.method === 'POST' && pathname === '/api/testing/case-run') {
      const root = f_resolveCaseRoot(u);
      const body = await f_readJsonBody(req);
      if (!body || typeof body.path !== 'string' || !body.path || typeof body.method !== 'string' || !body.method) {
        f_sendJson(res, 400, { error: '缺少 path/method 参数' });
        return true;
      }
      const result = await i_runCase({
        root,
        path: body.path,
        method: body.method,
        // REQ-20261203-001：显式「运行整个文件」操作按文件类型选运行器；REQ-20261218-001 起
        // Python 命令配置随 Python 运行器下线移除（.py 由运行入口按「没有对应运行器」拒绝）；
        // Swift 目标推导声明取任务设置 testing 分区（BUG-20261215-018）；REQ-20261216-009：
        // TypeScript 运行器声明取任务设置 testing 分区（单跑与合回验证 / 确认复验同源）
        wholeFile: body.wholeFile === true,
        tsTestCommand: f_projectTsTestCommand(root),
        ...f_projectSwiftTesting(root),
      });
      if (!result.ok) {
        f_sendJson(res, 400, { error: result.error, phase: result.phase });
        return true;
      }
      f_sendJson(res, 200, { ...result, executionDir: root });
      return true;
    }
    if (req.method === 'POST' && pathname === '/api/testing/case-coverage') {
      const root = f_resolveProject(u);
      const body = await f_readJsonBody(req);
      if (!body || typeof body.item !== 'string' || !body.item) {
        f_sendJson(res, 400, { error: '缺少 item 参数' });
        return true;
      }
      const dataDir = i_dataDirFrom(root);
      if (!dataDir) throw new Error('项目尚未初始化看板数据目录');
      const { dir: itemDir } = i_resolveItemDir(dataDir, body.item); // 非法编号 / 不存在在此抛错（400）
      // REQ-20261218-006：回包统一带 coverage 字段（与 /api/testing/case-report 同形）；栈不支持
      // 覆盖率时 coverage.unsupported=true 且 error 说明原因（HTTP 仍 200，不是请求错误）
      const result = await i_runCoverage({ root, itemDir, itemId: body.item });
      f_sendJson(res, 200, { coverage: result });
      return true;
    }
    // REQ-20261031-001 测试报告一键生成：先出开发代码变更（快，纯 git 分析），再跑覆盖率
    //（慢，整体测试运行）；覆盖率失败不吞掉变更报告结果（两块独立返回）。
    if (req.method === 'POST' && pathname === '/api/testing/case-report') {
      const root = f_resolveProject(u);
      const body = await f_readJsonBody(req);
      if (!body || typeof body.item !== 'string' || !body.item) {
        f_sendJson(res, 400, { error: '缺少 item 参数' });
        return true;
      }
      const dataDir = i_dataDirFrom(root);
      if (!dataDir) throw new Error('项目尚未初始化看板数据目录');
      const { dir: itemDir } = i_resolveItemDir(dataDir, body.item);
      const changes = await i_runDevChanges({ root, itemDir, itemId: body.item, dataDir });
      let coverage = null;
      try {
        coverage = await i_runCoverage({ root, itemDir, itemId: body.item });
      } catch (e) {
        coverage = { status: 'failed', error: f_errorText(e) };
      }
      f_sendJson(res, 200, { changes, coverage });
      return true;
    }
    return false;
  } catch (e) {
    // BUG-20261211-003：已移出项目拒绝回包附加 projectRemoved 标记（前端提示卡识别依据）
    const payload = { error: f_errorText(e) };
    if (e && e.projectRemoved === true) payload.projectRemoved = true;
    f_sendJson(res, 400, payload);
    return true;
  }
}

function f_errorText(e) {
  return e instanceof Error ? e.message : String(e);
}
