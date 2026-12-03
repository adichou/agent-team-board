// REQ-20261107-001 测试用例引用块路由（独立模块，server.mjs 在 handleTestingApiRoutes 之后、
// handleApi 之前一行分派；未匹配路径返回 false 放行）。case-source / case-run 只读项目内
// 文件、运行只读测试命令，不写任何条目状态；case-coverage 写条目目录内覆盖率报告文件并
// 经系统内部通道留痕提交（仅该文件，不写条目状态）：
//   GET  /api/testing/case-source?project=&path=&method=&lang= —— 方法源码解析载荷
//   POST /api/testing/case-run（JSON body {path, method}）     —— JS 单用例真实运行结果
//   POST /api/testing/case-coverage（JSON body {item}）        —— 内置覆盖率报告生成并留痕提交
//     （运行范围由服务端按条目 test-cases.md 的 code-ref-js 引用解析）
// 项目解析口径与 testing-routes 一致（注册表校验 + realpath 归一）但独立实现，不改动
// REQ-20261007-001 既有函数（其套件内源码 SHA 自证不受影响）。
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import { i_dataDirFrom, i_resolveItemDir } from './core.mjs';
import { i_resolveCaseRef } from './case-source.mjs';
import { i_runCase } from './case-run.mjs';
import { i_loadTaskSettings } from './task-settings.mjs';
import { i_runCoverage } from './case-coverage.mjs';
import { i_runDevChanges } from './case-dev-changes.mjs';
import { i_worktreeView } from './worktree.mjs';

const f_REGISTRY_PATH = () => process.env.ATB_REGISTRY || path.join(os.homedir(), '.agent-team-board', 'projects.json');

// 私有：项目声明的 Python 运行命令（任务设置 testing.pythonCommand；设置不可读回缺省 python3）。
function f_projectPythonCommand(root) {
  try {
    const dataDir = i_dataDirFrom(root);
    if (!dataDir) return 'python3';
    const cmd = i_loadTaskSettings(dataDir).testing.pythonCommand;
    return typeof cmd === 'string' && cmd.trim() ? cmd.trim() : 'python3';
  } catch {
    return 'python3';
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

// 已注册项目解析：?project= 必须与注册表条目一致；返回 realpath 后的项目根，失败抛错。
function f_resolveProject(u) {
  const raw = u.searchParams.get('project');
  if (!raw) throw new Error('缺少 project 参数');
  let registry;
  try {
    registry = JSON.parse(fs.readFileSync(f_REGISTRY_PATH(), 'utf8'));
  } catch {
    throw new Error('项目注册表不可读');
  }
  const projects = Array.isArray(registry.projects) ? registry.projects : [];
  if (!projects.includes(raw)) throw new Error(`项目未注册：${raw}`);
  return fs.realpathSync(raw);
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
  if (pathname !== '/api/testing/case-source' && pathname !== '/api/testing/case-run' && pathname !== '/api/testing/case-coverage' && pathname !== '/api/testing/case-report') return false;
  try {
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
        // REQ-20261203-001：显式「运行整个文件」操作按文件类型选运行器；Python 命令取项目声明
        wholeFile: body.wholeFile === true,
        pythonCommand: f_projectPythonCommand(root),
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
      const result = await i_runCoverage({ root, itemDir, itemId: body.item });
      f_sendJson(res, 200, result);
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
      const changes = await i_runDevChanges({ root, itemDir, itemId: body.item });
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
    f_sendJson(res, 400, { error: f_errorText(e) });
    return true;
  }
}

function f_errorText(e) {
  return e instanceof Error ? e.message : String(e);
}
