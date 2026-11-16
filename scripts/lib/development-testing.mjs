// REQ-20261007-001 MEIT（模拟环境）库与技术栈校验 —— 服务端合同模块。
// 设计口径（design.md「皮下 TDD 与 MEIT 的配置设计」/ README MEIT-01～05）：
//   - 首期仅支持 Node.js 应用：项目根须有 package.json；stack 仅 'node-js'
//   - Mock 库默认推荐 litenvi-node；本地来源核验路径 / package.json 名称与版本 / 必需入口文件；
//     GitHub 来源核验 URL 形态与可复现版本，实际仓库由人工确认（不在保存时下载安装）
//   - 首期仅 litenvi-node 提供适配器核验；自定义库无适配器时明确拒绝，不伪造能力核验
//   - 只读文件系统，不执行库代码、不联网、不写入
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';

// 适配器声明（首期内置 litenvi-node；后续库/技术栈经适配器扩展）
const MOCK_LIBRARY_ADAPTERS = {
  'litenvi-node': {
    requiredEntries: [
      'lite-fs.mjs',
      'lite-http.mjs',
      'lite-server.mjs',
      'lite-child_process.mjs',
      'lite-process.mjs',
      'lite-cmd-node.mjs',
      'lite-cmd-git.mjs',
      'lite-timer.mjs',
      'lite-browser.mjs',
      'lite-browser-timer.mjs',
    ],
    capabilities: ['memory-filesystem', 'process', 'git', 'clock', 'browser', 'http-mock'],
  },
};

const GITHUB_REPO_RE = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\.git)?$/;

const f_fail = (reason, extra = {}) => ({ ok: false, reason, ...extra });

// 校验 Mock 环境选择：输入当前项目根与库选择草稿，输出可否启用及不可用原因。
// selection：{ stack?, library: { name, source, location, revision }, confirmed? }
export function i_validateDevelopmentTestingSelection(projectRoot, selection) {
  if (!selection || typeof selection !== 'object') return f_fail('库选择必须是对象');
  const stack = selection.stack ?? 'node-js';
  if (stack !== 'node-js') return f_fail(`首期仅支持 Node.js 应用（stack=${stack}），其他技术栈暂不支持`);
  if (!projectRoot || typeof projectRoot !== 'string') return f_fail('项目根不能为空');
  if (!fs.existsSync(path.join(projectRoot, 'package.json'))) {
    return f_fail('未在项目根检测到 package.json，无法确认为 Node.js 应用（混合技术栈暂不支持整项目启用）');
  }
  const lib = selection.library;
  if (!lib || typeof lib !== 'object') return f_fail('Mock 库选择必须是对象');
  const name = typeof lib.name === 'string' ? lib.name.trim() : '';
  const adapter = MOCK_LIBRARY_ADAPTERS[name];
  if (!adapter) return f_fail(`Mock 库 ${name || '(空)'} 暂无适配器核验能力（首期仅 ${Object.keys(MOCK_LIBRARY_ADAPTERS).join(' / ')}）`);
  const location = typeof lib.location === 'string' ? lib.location.trim() : '';
  const revision = typeof lib.revision === 'string' ? lib.revision.trim() : '';
  if (lib.source === 'local') {
    if (!location) return f_fail('本地库路径不能为空');
    if (!path.isAbsolute(location)) return f_fail('本地库路径必须是绝对路径');
    let real;
    try {
      real = fs.realpathSync(location);
    } catch {
      return f_fail(`本地库路径不存在：${location}`);
    }
    let pkg;
    try {
      pkg = JSON.parse(fs.readFileSync(path.join(real, 'package.json'), 'utf8'));
    } catch {
      return f_fail(`不是可用的库项目（缺少有效 package.json）：${location}`);
    }
    if (pkg.name !== name) return f_fail(`路径 package.json 名称（${pkg.name}）与所选库（${name}）不一致`);
    if (typeof pkg.version !== 'string' || !pkg.version.trim()) return f_fail('无法解析库版本（package.json 缺少有效 version）');
    const missing = adapter.requiredEntries.filter((entry) => !fs.existsSync(path.join(real, entry)));
    if (missing.length) return f_fail(`库缺少适配器必需入口文件：${missing.join('、')}`);
    return {
      ok: true,
      stack: 'node-js',
      library: { name, source: 'local', location: real, revision: pkg.version.trim() },
      capabilities: [...adapter.capabilities],
      capabilitiesVerified: true,
    };
  }
  if (lib.source === 'github') {
    if (!GITHUB_REPO_RE.test(location)) return f_fail(`GitHub 仓库地址无效：${location || '(空)'}（须为 https://github.com/<owner>/<repo>）`);
    if (!revision) return f_fail('GitHub 来源必须提供可复现版本信息（commit / tag）');
    if (selection.confirmed !== true) {
      return f_fail('GitHub 仓库与版本需人工确认实际存在（保存时不下载安装）', { requiresConfirmation: true });
    }
    return {
      ok: true,
      stack: 'node-js',
      library: { name, source: 'github', location: location.replace(/\.git$/, ''), revision },
      capabilities: [...adapter.capabilities],
      capabilitiesVerified: false,
    };
  }
  return f_fail(`库来源非法：${lib.source}（只能是 local / github）`);
}
