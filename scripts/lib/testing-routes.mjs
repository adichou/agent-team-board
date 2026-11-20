// REQ-20261007-001 开发测试规范 API 路由（独立模块）。
// server.mjs 的 createServer 回调在跨站防护之后、handleApi 之前分派（handleApi 单体函数不改动，
// 以满足本需求「新增及修改函数分支覆盖率 100%」门槛——见条目 design.md 接线说明）。
// 路由（均要求 ?project= 为已注册项目）：
//   POST /api/tasks/quality                —— quality / developmentTesting 局部保存；
//           MEIT 开启前先做库选择校验；保存成功后同步规范文档并返回同步状态
//   POST /api/development-testing/validate —— 库选择核验（只读，不下载安装）
//   GET  /api/testing/evidence             —— 条目测试用例 / 覆盖率证据与门禁展示模型
//   GET  /api/testing/report               —— 条目归档覆盖率 HTML 只读（绑定项目与条目，无任意路径）
// 未匹配路径返回 false 放行给 handleApi。
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import { i_AtbError, i_dataDirFrom } from './core.mjs';
import { i_saveTaskSettings, i_loadTaskSettings } from './task-settings.mjs';
import { i_validateDevelopmentTestingSelection } from './development-testing.mjs';
import { i_eslintSettingsView, i_syncEslintSkills } from './eslint-policy.mjs';
import { i_syncTestingPolicy } from './testing-policy.mjs';
import { i_loadItemTestEvidence, i_testCasesPresentation, i_loadItemCoverageEvidence, i_coveragePresentation, i_itemEvidenceDir } from './testing-evidence.mjs';

const f_REGISTRY_PATH = () => process.env.ATB_REGISTRY || path.join(os.homedir(), '.agent-team-board', 'projects.json');

function f_sendJson(res, code, obj) {
  const text = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(text);
}

function f_readJsonBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString() || '{}'));
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

// 已注册项目解析：?project= 必须与注册表条目一致（不隐式登记）；返回 {root, dataDir} 或抛 AtbError。
function f_resolveRegisteredProject(u) {
  const raw = u.searchParams.get('project');
  if (!raw) throw new i_AtbError('缺少 project 参数');
  let registry;
  try {
    registry = JSON.parse(fs.readFileSync(f_REGISTRY_PATH(), 'utf8'));
  } catch {
    throw new i_AtbError('项目注册表不可读');
  }
  const projects = Array.isArray(registry.projects) ? registry.projects : [];
  if (!projects.includes(raw)) throw new i_AtbError(`项目未注册：${raw}`);
  const root = fs.realpathSync(raw);
  const dataDir = i_dataDirFrom(root);
  if (!dataDir) throw new i_AtbError(`未找到 agent-team-board，请先初始化项目：${root}`);
  return { root, dataDir };
}

// MEIT 开启前的库选择核验（调用方保证 meit.enabled === true）：合法时返回核验结果
//（本地来源解析出的版本/真实路径由服务端回填，不采信客户端自报版本）；
// 不合法抛 AtbError（整体拒绝，不落半截）。
function f_validateMeitEnable(root, next) {
  const result = i_validateDevelopmentTestingSelection(root, { stack: next.meit.stack, library: next.meit.library });
  if (result.ok !== true) throw new i_AtbError(`MEIT 开启校验未通过：${result.reason}`);
  return result;
}

export async function i_handleTestingApiRoutes(req, res, u, pathname) {
  if (pathname === '/api/eslint/settings' && ['GET', 'POST'].includes(req.method)) {
    const { root, dataDir } = f_resolveRegisteredProject(u);
    const current = i_loadTaskSettings(dataDir);
    const view = i_eslintSettingsView(root, current);
    if (req.method === 'GET') { f_sendJson(res, 200, view); return true; }
    if (!view.applicable) throw new i_AtbError('仅适用于 JavaScript 项目，Swift 保持现状');
    const body = await f_readJsonBody(req);
    if (!Object.hasOwn(body, 'testRules')) throw new i_AtbError('缺少 ESLint 测试规则选择');
    const settings = i_saveTaskSettings(dataDir, { eslint: { testRules: body.testRules } });
    const policyDoc = i_syncTestingPolicy(root, settings);
    const skills = policyDoc.status === 'synced' ? i_syncEslintSkills(root, settings) : { status: policyDoc.status };
    f_sendJson(res, 200, { ...i_eslintSettingsView(root, settings), policyDoc, skills });
    return true;
  }
  if (req.method === 'POST' && pathname === '/api/tasks/quality') {
    const { root, dataDir } = f_resolveRegisteredProject(u);
    const body = await f_readJsonBody(req);
    const patch = {};
    if (body.quality !== undefined) patch.quality = body.quality;
    if (body.developmentTesting !== undefined) patch.developmentTesting = body.developmentTesting;
    // MEIT 开启前的能力/版本核验（合法草稿先行校验，失败不落半截）
    let meitValidation = null;
    if (patch.developmentTesting && patch.developmentTesting.meit && patch.developmentTesting.meit.enabled === true) {
      const current = i_loadTaskSettings(dataDir).developmentTesting;
      const merged = {
        ...current,
        ...patch.developmentTesting,
        meit: {
          ...current.meit,
          ...patch.developmentTesting.meit,
          library: { ...current.meit.library, ...patch.developmentTesting.meit.library },
        },
      };
      meitValidation = f_validateMeitEnable(root, merged);
    }
    if (meitValidation) {
      // 服务端回填核验结果（解析版本与真实路径）；客户端草稿的 revision 不采信
      patch.developmentTesting.meit.library = { ...patch.developmentTesting.meit.library, ...meitValidation.library };
    }
    const settings = i_saveTaskSettings(dataDir, patch);
    // 保存成功后同步项目规范文档；同步冲突/失败不回滚配置，但必须如实返回状态
    const policyDoc = i_syncTestingPolicy(root, settings, { testCommands: Array.isArray(body.testCommands) ? body.testCommands : undefined });
    f_sendJson(res, 200, { ok: true, settings, policyDoc });
    return true;
  }
  if (req.method === 'POST' && pathname === '/api/development-testing/validate') {
    const { root } = f_resolveRegisteredProject(u);
    const body = await f_readJsonBody(req);
    const result = i_validateDevelopmentTestingSelection(root, body.selection);
    f_sendJson(res, 200, result);
    return true;
  }
  if (req.method === 'GET' && pathname === '/api/testing/evidence') {
    const { dataDir } = f_resolveRegisteredProject(u);
    const item = u.searchParams.get('item');
    const run = u.searchParams.get('run');
    if (!item || !i_itemEvidenceDir(dataDir, item)) {
      f_sendJson(res, 400, { error: `条目编号非法：${item}` });
      return true;
    }
    const evidence = i_loadItemTestEvidence(dataDir, item);
    const cases = i_testCasesPresentation(evidence);
    const settings = i_loadTaskSettings(dataDir);
    const coverage = i_loadItemCoverageEvidence(dataDir, item, run);
    const coverageView = i_coveragePresentation(coverage, settings);
    f_sendJson(res, 200, { evidence, cases, coverage, coverageView });
    return true;
  }
  if (req.method === 'GET' && pathname === '/api/testing/report') {
    const { dataDir } = f_resolveRegisteredProject(u);
    const item = u.searchParams.get('item');
    const dir = i_itemEvidenceDir(dataDir, item);
    if (!dir) {
      f_sendJson(res, 400, { error: `条目编号非法：${item}` });
      return true;
    }
    let html;
    try {
      html = fs.readFileSync(path.join(dir, 'coverage', 'html', 'index.html'));
    } catch {
      f_sendJson(res, 404, { error: '尚未归档覆盖率 HTML 报告' });
      return true;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
    return true;
  }
  return false;
}
