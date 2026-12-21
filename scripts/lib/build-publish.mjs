// REQ-20261215-004 一键发布执行器（十三步动作清单，SPEC-19 ～ SPEC-23）。
// 旧「挑选提交合并 + 自动检查 → 二次确认 → 七步动作」机制随本单删除：版本计划按版本号组织，
// 版本范围自动为当前已合入条目（release-stability.i_mergedScope 冻结进运行）；点「发布」直接
// 依次执行十三步，任一步失败即停、后面的步骤保持未执行，重试从失败步继续（已成功 / 已跳过
// 的步骤不重做）。十三步：①检查版本号已写入 dev ②检查依赖库版本已发布到包仓库 ③检查项目
// 版本号与远端无冲突 ④检查 dev 是干净的 ⑤dev 全量测试（失败用例只自动重跑一次）⑥dev 本地
// 打包（成功即删产物）⑦合并 dev 到 main（合并前再核对 dev 干净）⑧main 全量测试（失败用例
// 只自动重跑一次）⑨main 本地打包（产物保留）⑩给 main 打 v<版本号> 标签 ⑪推送 dev、main
// 与标签 ⑫版本计划置为已发布（范围固化 items.json + 待测试条目自动完成）⑬发布到上架目标
//（npm / 不涉及）。发布时不再写回版本号（SPEC-23：版本号由发布检查需求提前写入 dev）。
// REQ-20261218-007：与栈相关的环节统一改从栈目录取能力——启动动作清单前经语言路由查表取
// release-info 组做开始前拦阻（SPEC-04 栈未配置发布 / SPEC-05 上架目标无对应上传通道），
// 第②③步的依赖与名称版本读取改经栈对象 package-info，第⑥⑨步打包命令取自栈对象
// release-info.pack()，第⑬步上传通道按 release-info.target() 选择；⑤⑧全量测试的栈目录
// 接线随 REQ-20261218-005（Swift V2 通路已走 lintest-info，Node 通路保持 npm 门面）。
// git 一律经 lite-child_process 门面（测试可换内存实现）；npm 走异步 execFile 门面（命令账本
// 可观测）。REQ-20261201-010：命令被超时 / 信号打断（没有退出码）时错误带 unknown=true。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import zlib from 'node:zlib';
// BUG-20261220-006：上传后的仓库校验值核对——本地打包产物的 sha1 摘要用 Node 内置 node:crypto 计算。
import crypto from 'node:crypto';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
const { execFile } = liteChildProcess;
import { promisify } from 'node:util';
import { i_AtbError, i_completeItemOnRelease, i_listItems } from './core.mjs';
import { i_MAIN_BRANCH, i_resolveMainBranch } from './git-flow.mjs';
// REQ-20261218-007：栈能力统一经 lang-router 静态路由查表消费（i_getLanguages + i_getLanguage
// + i_stackOf，路由是纯函数查表、无加载动作），发布链路不再按「package.json + npm」写死。
import { i_getLanguage, i_getLanguages, i_stackOf } from './stack-support/lang-router.mjs';
import { i_createRun, i_directoryInfo, i_listRuns, i_readConfig, i_readRun, i_releaseTargetOf, i_runDir, i_updateRun } from './build-publish-store.mjs';
import { i_isReleased, i_readVersion, i_recordReleaseConfirm, i_rollbackReleaseConfirm } from './build-store.mjs';
import { i_changedDeps, i_specKind } from './build-dep-versions.mjs';
import { i_installIsolatedDeps, i_removeWorktree, i_runMainTest } from './build-main-test.mjs';
import { i_ensureMainTestBug } from './cron-tasks.mjs';
import { i_assertDevClean, i_mergedScope } from './release-stability.mjs';
import { i_parseTapFailures } from './tap-parse.mjs';
// BUG-20261218-016：dev 全量测试步的依赖安装会冲掉本地调试链接，安装前读清单、结束后经统一
// 应用通道恢复（与 BUG-20261218-005 在 worktree.mjs 的修复同一机制口径，各文件私有 helper 各自维护）。
import { i_applyDepDebug, i_depDebugView } from './dep-debug.mjs';
// REQ-20261214-002：定时器走 lite-timer 门面（未 mock 时原样转发原生定时器）。
import { setTimeout, clearTimeout } from 'litenvi-node/lite-timer.mjs';
const exec = promisify(execFile);
const active = new Map();
const f_gitUnknown = (r) => r.status === null || !!r.signal || ['ETIMEDOUT', 'ESOCKETTIMEDOUT'].includes(String(r.error?.code || '')); // 超时 / 被信号打断：没有可信退出码
// BUG-20261210-004：失败原因摘要以「报错行」为准（npm error 行 / git error: fatal: 块优先），
// 取不到报错行退回末尾内容，超长按 300 字在末尾截断。
const f_commandReason = (stderr, reErr, tailLines) => { const lines = String(stderr || '').split('\n').map((l) => l.trim()).filter(Boolean); const hits = lines.filter((l) => reErr.test(l)); const text = (hits.length ? hits : lines.slice(-tailLines)).join('；') || '未提供错误信息'; return text.length > 300 ? `${text.slice(0, 297)}…` : text; };
const f_npmReason = (stderr) => f_commandReason(stderr, /npm error/, 2); // npm 报错行优先，取不到退回末两行
const f_gitReason = (stderr) => f_commandReason(stderr, /^(?:error|fatal|hint):|^! /, 4); // git 拒绝块优先，取不到退回末四行
const f_git = (root, ...args) => { const r = liteChildProcess.spawnSync('git', args, { cwd: root, encoding: 'utf8', timeout: 180000, maxBuffer: 8 * 1024 * 1024 }); if (r.status !== 0) throw Object.assign(new i_AtbError(`git ${args[0]} 失败：${f_gitReason(String(r.stderr || r.error || ''))}`), { unknown: f_gitUnknown(r) }); if (f_gitUnknown(r)) throw Object.assign(new i_AtbError(`git ${args[0]} 结果不明：命令超时或被中断`), { unknown: true }); return String(r.stdout || '').trim(); };
// BUG-20260929-003：主分支名统一按 resolveMainBranch() 解析取用（main→master 回退与 git-flow 同源）。
const f_mainBranchOf = (root) => i_resolveMainBranch(root) || i_MAIN_BRANCH;
const f_mainRef = (root) => `refs/heads/${f_mainBranchOf(root)}`;
// 私有：读 main 引用上的 package.json（只读 git show，不读 dev 工作区）；无清单返回 null，
// 清单损坏抛错（按检查不通过，安全侧不静默放行）。
function f_mainManifestOf(root) {
  const r = liteChildProcess.spawnSync('git', ['show', `${f_mainRef(root)}:package.json`], { cwd: root, encoding: 'utf8', timeout: 60000 });
  if (r.status !== 0) return null;
  try { return JSON.parse(String(r.stdout || '')); } catch (e) { throw new i_AtbError(`main 分支 package.json 解析失败：${String(e.message || e).slice(0, 200)}`); }
}
// REQ-20261213-004：确认一个依赖版本在 npm 仓库存在——在项目根执行 `npm view <包名>@<版本声明>
// version`，超时按「无法确认」处理；非零回包不抛出，由调用方分派（命令账本可观测）。
const f_NPM_VIEW_TIMEOUT_MS = 30000;
async function f_npmView(root, name, spec) {
  try { const r = await exec('npm', ['view', `${name}@${spec}`, 'version'], { cwd: root, encoding: 'utf8', timeout: f_NPM_VIEW_TIMEOUT_MS, maxBuffer: 1024 * 1024 }); return { status: 0, stdout: String(r.stdout || ''), stderr: '' }; }
  catch (e) { return { status: 1, stdout: String(e.stdout || ''), stderr: String(e.stderr || e.message || '').trim() }; }
}
// REQ-20261127-003 npm 发布项目识别：项目根 package.json 配置 publishConfig.registry 才启用
// npm 上传；缺清单 / 未配置 / 读取失败一律按未配置处理。
const f_npmConfigOf = (root) => { try { const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')); const registry = String(pkg?.publishConfig?.registry || '').trim(); return pkg.name && registry ? { name: String(pkg.name), version: String(pkg.version || ''), registry } : null; } catch (e) { console.warn(`npm 发布配置读取失败（按未配置处理）：${e.message}`); return null; } };
// 内部：面向 state 接口的项目 npm 发布配置（前端据此显示上传能力）。
export function i_npmPublishConfigOf(root) { const npm = f_npmConfigOf(root); return npm ? { configured: true, ...npm } : { configured: false }; }
// BUG-20261219-004 内部：项目「有效上架目标」统一解析——npm 发布配置有效（package.json 配置
// name + publishConfig.registry，REQ-20261127-003 口径）时有效目标恒为 npm，否则回落存量
// releaseTargets 映射与缺省 none。这是设置页前端 displayTargetOf 锁定显示的服务端同口径：
// 设置页查询接口与发布第⑬步共用本判定，未保存映射的 npm 项目不再分叉（查询不再返回 none /
// 存量值，发布不再按「未配置上架目标」跳过）。只读判定，不写任何持久化映射——releaseTargets
// 的写入仍只来自设置页显式保存；全局配置读取失败按缺省 none 处理（与既有 f_resolveTargetOf
// 容错口径一致）。
export function i_effectiveReleaseTargetOf(root) {
  if (root && i_npmPublishConfigOf(root).configured === true) return 'npm';
  try { return i_releaseTargetOf(i_readConfig(), path.basename(root || '')); } catch { return 'none'; }
}
// 私有：项目根 package.json / package-lock.json 读取。无清单返回 null；清单损坏抛错。
const f_manifestFile = (root) => path.join(root, 'package.json');
const f_lockFile = (root) => path.join(root, 'package-lock.json');
function f_readManifest(root) {
  const file = f_manifestFile(root);
  if (!fs.existsSync(file)) return null;
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { throw new i_AtbError(`无法读取项目 package.json：${e.message}`); }
}
const f_hasLockFile = (root) => !!fs.statSync(f_lockFile(root), { throwIfNoEntry: false })?.isFile();
// 私有：npm 产物文件名「<包名>-<版本>.tgz」；scoped 包名去掉 @ 并把 / 换成 -。
const f_tarballName = (name, version) => `${String(name).replace(/^@/, '').replace(/\//g, '-')}-${version}.tgz`;
// 私有：当前 dev 清单可得的打包信息（打包名 / 上传仓库 / 锁文件有无）；无清单返回 null。
function f_npmInfoOf(root, version) {
  const manifest = f_readManifest(root);
  if (!manifest || !manifest.name || typeof manifest.name !== 'string') return null;
  const registry = String(manifest?.publishConfig?.registry || '').trim();
  return { name: manifest.name, version, filename: f_tarballName(manifest.name, version), registry: registry || null, hasLock: f_hasLockFile(root) };
}
// REQ-20261218-007 SPEC-04：发布栈解析——命中栈（i_getLanguages）按主栈优先序（swift → ts →
// js，与 lang-router 的 i_getLanguage 同序）回退取第一个带 release-info 组的栈对象；主栈没有
// release-info 时回退下一个命中栈（混合项目 SwiftPM + npm 照旧按 npm 通道发布，既有行为不变）。
// 全部命中栈都没有时返回 null（如纯 SwiftPM 项目），由 i_start 的开始前拦阻处理。返回的栈对象
// 同时携带 package-info 组（②③步的依赖与名称版本读取与打包 / 上传同源）。
function f_releaseStackOf(root) {
  const languages = i_getLanguages(root);
  const main = i_getLanguage(root);
  const ordered = [main, ...languages.filter((language) => language !== main)].filter(Boolean);
  for (const language of ordered) {
    const stack = i_stackOf(language);
    if (stack && stack['release-info']) return stack;
  }
  return null;
}
// 已实现上传通道集合（REQ-20261218-007 SPEC-05）：target() 返回集合外目标时在流程开始前拦下
//（内置 js / ts 的 target() 恒为 npm，集合外目标只可能来自未来新增栈的 release-info）。
const f_UPLOAD_TARGETS = ['npm'];
// REQ-20261127-003 结果不明识别：npm 超时 / 连接中断类错误代表响应未达、上传结果未知。
const f_NPM_UNKNOWN_RE = /ETIMEDOUT|ECONNRESET|ECONNREFUSED|ECONNABORTED|EAI_AGAIN|EPIPE|socket hang up|network/i;
// BUG-20261220-006 私有：npm 暂存发布生成的占位版本（实测形态 0.0.0-stage，仓库描述为
// "Temporary package placeholder for staged publishing"）。占位识别只认这一已知形态，不按命名
// 模式猜测其他版本，避免误报（design 风险与边界口径）。
const f_NPM_PLACEHOLDER_VERSION = '0.0.0-stage';
// BUG-20261220-006 私有：上传后仓库核对的节奏——核对查询按短超时分类（与 whoami / 依赖版本
// 查询同一口径，不因网络悬挂拖住收尾）；轮询间隔 10 秒，单次休眠不超过距上限的剩余时间（等待
// 上限到点即收尾，不多睡一轮）；等待上限读发布配置 npmVerifyTimeoutMs（缺省 600000——npm 暂存
// 发布实测约两分钟后生效，与 npm 命令超时同量级）。
const f_NPM_VERIFY_TIMEOUT_MS = 30000;
const f_NPM_VERIFY_INTERVAL_MS = 10000;
const f_verifyTimeoutMs = () => { let ms; try { ms = Number(i_readConfig().npmVerifyTimeoutMs); } catch { ms = 0; } return Number.isFinite(ms) && ms > 0 ? ms : 600000; };
// 私有：去除 ANSI 转义序列（npm 套伪终端后 stdout 变终端输出会带颜色）。
const f_ANSI_RE = /\u001b\[[0-9;?]*[A-Za-z]/g;
// REQ-20261210-005 两步验证识别：npm 对「需要一次性验证码」的 401 拒绝（规范文案两要素同时出现）。
const f_EOTP_CODE_RE = /^npm error code EOTP\b/m;
const f_EOTP_SUMMARY_RE = /^npm error This operation requires a one-time password from your authenticator\./m;
const f_isEotp = (stderr) => { const s = String(stderr || '').replace(f_ANSI_RE, ''); return f_EOTP_CODE_RE.test(s) && f_EOTP_SUMMARY_RE.test(s); };
// 私有：EOTP 错误摘要——取 npm error 行去前缀、去错误码行，保留完整原句。
const f_eotpReason = (stderr) => { const lines = String(stderr || '').replace(f_ANSI_RE, '').split('\n').map((l) => l.trim()).filter((l) => /^npm error/i.test(l)).map((l) => l.replace(/^npm error/i, '').trim()).filter(Boolean).filter((l) => !/^code\s/i.test(l)); return (lines.join('；') || 'npm 需要两步验证').slice(0, 600); };
// 私有：EOTP 拒绝收尾——publish 步失败并带 otpRequired 标记（持久化，重开页面面板仍在），
// 运行保持失败终态；版本已置为已发布（released 步先行完成），既有重试资格不变。
function f_markEotp(dataDir, id, stderr) {
  const message = `npm 发布需要两步验证：${f_eotpReason(stderr)}`;
  f_stepFailed(dataDir, id, 'publish', message);
  f_stepPatch(dataDir, id, 'publish', { otpRequired: true });
  return Object.assign(new i_AtbError(message), { kind: 'eotp' });
}
// 私有：凭证失效收尾（BUG-20261215-009 EXPECT-02）——publish 步失败并带 authRequired 标记
//（与 otpRequired 同构：持久化、失败终态、版本保持已发布、重试资格不变），运行错误
// kind: 'npm-auth'、完整原始 stderr 留痕（BUG-20261210-004 口径不变）；本单未携带看板内
// 登录面板（旧发布页签能力，待后续条目按新页签补回），提示引导终端登录后点「重试」。
function f_markNpmAuth(dataDir, id, registry, stderr) {
  const message = `npm 发布失败：未登录或登录凭证已失效（仓库：${registry}），请在终端登录后重试`;
  f_stepFailed(dataDir, id, 'publish', message);
  f_stepPatch(dataDir, id, 'publish', { authRequired: true });
  return Object.assign(new i_AtbError(message), { kind: 'npm-auth', stderr });
}
// 私有：npm 登录态查询（BUG-20261215-009 EXPECT-01）——在 npm 发布将要使用的仓库上执行
// `npm whoami --registry <仓库>`（与 f_npmExec 同一命令门面，命令账本可观测）。退出 0 →
// 已登录（stdout 即账号名）；错误码为 E401（含凭证失效）或 ENEEDAUTH（完全未登录）→ 未登录；
// 其余（网络类等）→ 未能确认，登录态未知。只查询：不上传、不改写 ~/.npmrc。
const f_NPM_AUTH_CODE_RE = /^npm error code (?:E401|ENEEDAUTH)\b/m;
// whoami 与依赖版本查询同一短超时（30 秒）：分类查询不因网络悬挂拖住发布收尾
async function f_npmWhoamiState(root, registry) {
  const r = await f_npmExec(root, ['whoami', '--registry', registry], { timeoutMs: 30000 });
  if (r.status === 0) { const account = String(r.stdout || '').trim(); return account ? { state: 'logged-in', account } : { state: 'unknown' }; }
  return f_NPM_AUTH_CODE_RE.test(String(r.stderr || '')) ? { state: 'logged-out' } : { state: 'unknown' };
}
// 私有：全量测试失败用例名列表（BUG-20261203-010：失败原因必须列出失败用例名）。最多列 5 个。
const f_failureNames = (failures) => {
  const names = (Array.isArray(failures) ? failures : []).map((f) => String(f && f.name || '').trim()).filter(Boolean);
  if (!names.length) return '';
  const shown = names.slice(0, 5).join('、');
  const text = names.length > 5 ? `${shown} 等 ${names.length} 个` : shown;
  return text.length > 300 ? `${text.slice(0, 297)}…` : text;
};
// 私有：执行 npm 命令（异步 execFile 门面，命令账本可观测）；非零回包不抛出，由调用方分派。
async function f_npmExec(root, args, { timeoutMs = 600000 } = {}) {
  try { const r = await exec('npm', args, { cwd: root, encoding: 'utf8', timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024 }); return { status: 0, stdout: String(r.stdout || ''), stderr: '' }; }
  catch (e) { return { status: 1, stdout: String(e.stdout || ''), stderr: String(e.stderr || e.message || '').trim() }; }
}
// 私有：按 release-info.pack() 模板执行本地打包（REQ-20261218-007 SPEC-02）：与 f_npmExec
// 同一 execFile 门面、同一超时与输出上限，命令不经 shell（实参数组）；非零回包不抛出，由
// 调用方分派。
async function f_packExec(cwd, template, extraArgs) {
  try { const r = await exec(template.command, [...template.args, ...extraArgs], { cwd, encoding: 'utf8', timeout: 600000, maxBuffer: 8 * 1024 * 1024 }); return { status: 0, stdout: String(r.stdout || ''), stderr: '' }; }
  catch (e) { return { status: 1, stdout: String(e.stdout || ''), stderr: String(e.stderr || e.message || '').trim() }; }
}
// 私有：npm 命令（带独立时限与输出上限，全量测试 / 打包用）；非零回包不抛出。
async function f_npm(cwd, args, timeout) {
  try { const r = await exec('npm', args, { cwd, encoding: 'utf8', timeout, maxBuffer: 64 * 1024 * 1024 }); return { timedOut: false, status: 0, stdout: String(r.stdout || ''), stderr: String(r.stderr || '') }; }
  catch (e) { return { timedOut: !!(e?.killed || e?.signal || e?.code === 'ETIMEDOUT'), status: typeof e?.code === 'number' ? e.code : 1, stdout: String(e?.stdout || ''), stderr: String(e?.stderr || e?.message || '') }; }
}
// 私有：TAP 汇总行取值（# pass / # tests），没有汇总行返回 null。
function f_tapCount(text, key) {
  const m = String(text || '').match(new RegExp(`^# ${key} (\\d+)\\s*$`, 'm'));
  return m ? Number(m[1]) : null;
}
// 私有：正则元字符转义（失败用例名 → test-name-pattern 的 ^名字$ 逐字匹配）。
const f_escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// REQ-20261201-009：main 全量测试耗时展示（秒 → m+s）。
const f_mainTestElapsed = (result) => {
  const secs = Math.max(1, Math.ceil((result.durationMs || 0) / 1000));
  return secs < 60 ? `${secs}s` : `${Math.floor(secs / 60)}m${secs % 60}s`;
};
/* ---------- 十三步动作清单（SPEC-19 ～ SPEC-23） ---------- */
// 步骤键与界面 data-rel-step 一一对应；status 取 pending / running / done / failed / skipped，
// detail 是成功或跳过时的说明，error 是失败原因。清单记在运行记录里：重试时已成功 / 已跳过
// 的步骤不重做，从失败的那一步继续（SPEC-22）。
const f_STEP_KEYS = ['version-check', 'deps-check', 'remote-version', 'dev-clean', 'dev-test', 'dev-pack', 'merge', 'main-test', 'main-pack', 'tag', 'push', 'released', 'publish'];
const f_STEP_LABELS = (mainBranch) => ({
  'version-check': '检查版本号已写入 dev',
  'deps-check': '检查依赖库版本已发布到包仓库',
  'remote-version': '检查项目版本号与远端无冲突',
  'dev-clean': '检查 dev 是干净的',
  'dev-test': 'dev 分支全量测试（失败用例自动重跑一次）',
  'dev-pack': 'dev 本地打包（成功后删除产物）',
  'merge': `合并 dev 到 main（合并前再核对 dev 干净）`,
  'main-test': 'main 分支全量测试（失败用例自动重跑一次）',
  'main-pack': 'main 本地打包（保留产物）',
  'tag': '给 main 打版本标签',
  'push': '推送 dev、main 与版本标签',
  'released': '版本计划置为已发布',
  'publish': '发布到上架目标（npm / App Store）',
});
// BUG-20261219-006 文件私有：第⑬步名称按项目「有效上架目标」取设置页选项名——npm 发布配置
// 有效显示 NPM，未配置 npm 时按存量保存映射显示 App Store / NPM，都没有显示 不涉及。目标判定
// 复用 BUG-20261219-004 的 i_effectiveReleaseTargetOf（与设置页显示同一口径，值域封闭为
// npm / app-store / none，未知值原样显示兜底）；f_STEP_LABELS 保持纯清单，解析在 i_start 接线。
const f_PUBLISH_TARGET_LABELS = { npm: 'NPM', 'app-store': 'App Store', none: '不涉及' };
const f_publishLabelOf = (root) => {
  const target = i_effectiveReleaseTargetOf(root);
  return `发布到上架目标（${f_PUBLISH_TARGET_LABELS[target] || target}）`;
};
// 私有：确认后打包——在给定目录按栈目录 release-info.pack() 的命令模板打包到发布运行目录，
// 并核对返回的包名 / 版本 / 文件名与产物文件。非零退出或核对失败均抛错。
async function f_packToRunDir(dataDir, cwd, run) {
  const npm = run.npm, dest = i_runDir(dataDir, run.id); fs.mkdirSync(dest, { recursive: true });
  // REQ-20261218-007 SPEC-02：打包命令模板取自栈目录 release-info.pack()（JS / TS 为 npm
  // pack）；产物核对所需的 --json 与 --pack-destination 由调用方追加（模板只给基础命令）。
  // 开始前拦阻已确保存在带 release-info 的命中栈，这里取不到时按 npm 兜底，不改变既有形态。
  const pack = f_releaseStackOf(cwd)?.['release-info'].pack() || { command: 'npm', args: ['pack'] };
  const r = await f_packExec(cwd, pack, ['--json', '--pack-destination', dest]);
  if (r.status !== 0) throw Object.assign(new i_AtbError(`${pack.command} ${pack.args.join(' ')} 失败：${f_npmReason(r.stderr)}`), { kind: 'pack' });
  // BUG-20261219-012：prepack / prepare 等钩子与 pack 共用 stdout，钩子日志混在 --json 数组
  // 前面会让整段 JSON.parse 失败、打包成功被误判成校验失败。npm pack 的 JSON 数组是 stdout
  // 的最后一段内容：先从末尾最后一个 `[` 起提取片段解析，失败再回退整段 parse（兼容历史
  // 干净输出）。解析不到 JSON 数组时报「输出不是 JSON」并附 stdout 片段（按 f_commandReason
  // 的 300 字截断口径），与「包名/版本不符」的校验失败区分开。
  const stdout = String(r.stdout || '');
  const f_tryParse = (text) => { try { const v = JSON.parse(text); return Array.isArray(v) ? v : null; } catch { return null; } };
  const info = f_tryParse(stdout.slice(stdout.lastIndexOf('['))) || f_tryParse(stdout);
  const first = Array.isArray(info) ? info[0] : null;
  if (!first) throw Object.assign(new i_AtbError(`npm pack 输出不是 JSON：无法从 stdout 解析产物信息（stdout 末尾片段：${f_commandReason(stdout, /./, 4) || '（空输出）'}）`), { kind: 'verify' });
  const expect = `${npm.name}@${npm.version}（${npm.filename}）`;
  if (!first?.filename || first.name !== npm.name || first.version !== npm.version || first.filename !== npm.filename) throw Object.assign(new i_AtbError(`npm pack 产物校验失败：期望 ${expect}，实际 ${first?.name || '?'}@${first?.version || '?'}（${first?.filename || '无文件名'}）`), { kind: 'verify' });
  if (!fs.statSync(path.join(dest, first.filename), { throwIfNoEntry: false })?.isFile()) throw Object.assign(new i_AtbError(`npm pack 产物缺失：运行目录里找不到 ${first.filename}`), { kind: 'verify' });
  return { ...npm, tarball: path.join(dest, first.filename) };
}
// 私有：更新运行记录里某一步的状态（清单不存在或没有该步时不做任何事）。
function f_stepPatch(dataDir, id, key, patch) {
  return i_updateRun(dataDir, id, r => { const s = Array.isArray(r.steps) ? r.steps.find(x => x.key === key) : null; if (s) Object.assign(s, patch); });
}
const f_stepRunning = (dataDir, id, key) => f_stepPatch(dataDir, id, key, { status: 'running', detail: null, error: null, at: null });
const f_stepDone = (dataDir, id, key, detail = '') => f_stepPatch(dataDir, id, key, { status: 'done', detail, error: null, at: new Date().toISOString() });
const f_stepSkipped = (dataDir, id, key, detail = '') => f_stepPatch(dataDir, id, key, { status: 'skipped', detail, error: null, at: null });
const f_stepFailed = (dataDir, id, key, error) => f_stepPatch(dataDir, id, key, { status: 'failed', detail: null, error: String(error || '').slice(0, 600), at: new Date().toISOString() });
// 私有：步骤失败时把运行置为失败（extra 并入 error，如 npmPending / kind / otpRequired）。
function f_failRun(dataDir, id, error, extra) {
  return i_updateRun(dataDir, id, r => { r.status = 'failed'; r.error = { message: String(error?.message || error || '').slice(0, 600), ...(extra || {}) }; });
}
// 私有：流程开始前的拦阻收尾（REQ-20261218-007 SPEC-04 / SPEC-05，分析轮人工作答 q1）：
// 运行直接置失败、十三步保持未执行（pending）、确认锁回退——第⑫步不落账、版本计划不置为
// 已发布、条目不自动完成，避免「版本已发布、条目已完成，而发布永远不会成功」的假完成。
function f_failBeforeSteps(dataDir, id, message) {
  const failed = f_failRun(dataDir, id, new i_AtbError(message));
  f_rollbackConfirm(dataDir, failed);
  return { run: failed };
}
// 私有：对账主体（不加锁检查——由调用方持锁；publish 步重试前的预查与查询接口共用）。向同一
// 仓库查询同一精确版本：查到即视为已发布（补确认落账）；确认不存在才允许重新提交；查询失败
// 保留「待核对」——不再次提交，可再次查询。BUG-20261218-019：确认缺失时同步给出补传标记
//（uploadReady 持久化在 publish 步上），发布页据此显示「补传 npm 包」入口。
async function f_npmReconcile(dataDir, root, id) {
  const run = i_readRun(dataDir, id), npm = run.npm;
  const publishStep = (Array.isArray(run.steps) ? run.steps : []).find((s) => s.key === 'publish');
  const view = await f_npmExec(root, ['view', `${npm.name}@${npm.version}`, 'version', '--registry', npm.registry]);
  if (view.status === 0) {
    // BUG-20261220-006 EXPECT-03：本运行此前核对发现仓库校验值与打包产物不一致——版本虽在仓库，
    // 内容与本地产物不符，查询不得把它翻案成发布成功；如实重申不一致并请人工核实（不重复上传）。
    if (publishStep?.shasumMismatch) {
      const message = `npm 发布结果待核对：仓库已有 ${npm.name}@${npm.version}，但此前核对发现仓库校验值与打包产物不一致：请人工核实包内容后再处理（不判定成功、不重复上传）`;
      f_stepFailed(dataDir, id, 'publish', message);
      return i_updateRun(dataDir, id, r => { r.status = 'failed'; r.npmPending = false; r.error = { message }; });
    }
    try { if (run.bldId) i_recordReleaseConfirm(dataDir, run.bldId, { runId: run.id }); }
    catch (e) { f_stepFailed(dataDir, id, 'publish', `版本已在仓库，但发布确认落账失败（${e.message}）：请稍后再次查询`); return i_updateRun(dataDir, id, r => { r.status = 'failed'; r.npmPending = true; r.error = { message: `版本已在仓库，但发布确认落账失败（${e.message}）：请稍后再次查询` }; }); }
    f_stepDone(dataDir, id, 'publish', '仓库已有该版本');
    return i_updateRun(dataDir, id, r => { r.status = 'succeeded'; r.npmPending = false; r.error = null; });
  }
  if (/E404|NOT_FOUND/i.test(view.stderr)) {
    // BUG-20261220-006 EXPECT-02：本运行已把包上传（上传命令曾退出 0，uploadedAt 留痕）而仓库
    // 暂无该版本，是 npm 暂存发布的延迟生效形态——不得误报「尚未发布」开补传入口诱导重复上传；
    // 保持结果待核对，可稍后再次查询。上传从未发生的运行（补传前预查、历史运行）维持原口径。
    if (publishStep?.uploadedAt) {
      const message = `npm 发布结果待核对：仓库暂未见到 ${npm.name}@${npm.version}（包已上传，可能仍在仓库生效中）：请稍后再次查询，确认前不会重复提交`;
      f_stepFailed(dataDir, id, 'publish', message);
      return i_updateRun(dataDir, id, r => { r.status = 'failed'; r.npmPending = true; r.error = { message }; });
    }
    const message = `npm 发布失败：仓库确认该版本尚未发布（${f_npmReason(view.stderr)}）：项目已配置 npm 目标时可用原运行产物补传`;
    f_stepFailed(dataDir, id, 'publish', message);
    f_stepPatch(dataDir, id, 'publish', { uploadReady: true });
    return i_updateRun(dataDir, id, r => { r.status = 'failed'; r.npmPending = false; r.error = { message }; });
  }
  const pending = `npm 发布结果待核对：仓库查询失败（${f_npmReason(view.stderr)}）；请稍后再次查询，确认前不会重复提交`;
  f_stepFailed(dataDir, id, 'publish', pending);
  return i_updateRun(dataDir, id, r => { r.status = 'failed'; r.npmPending = true; r.error = { message: pending }; });
}
// 内部：结果待核对出口（发布页签「查询版本」与结果面板共用）——只查询、不提交。
// BUG-20261218-019：Git 发布已成功而 npm 被跳过的历史运行（publish 步 skipped）也允许查询——
// 运行整体 succeeded 只代表 Git 侧收尾，npm 上传从未发生；publish 步已 done 的真实发布成功
// 运行仍然拒绝（该版本已发布，无需查询）。
export async function i_npmReconcile(dataDir, root, id) {
  f_assertIdle(dataDir, id);
  const run = i_readRun(dataDir, id);
  if (!run.npm?.registry) throw new i_AtbError('该发布未配置 npm 仓库，无需查询');
  const publishStep = (Array.isArray(run.steps) ? run.steps : []).find((s) => s.key === 'publish');
  if (run.status === 'succeeded' && publishStep?.status !== 'skipped') throw new i_AtbError('该版本已发布，无需查询');
  return f_npmReconcile(dataDir, root, id);
}
/* ---------- BUG-20261220-006 上传后的仓库核对（三出口共用） ---------- */
// 私有：解析包元数据（npm view <包名> --json 回包）里的版本清单与 dist-tags.latest——真实仓库的
// versions 是按版本号为键的对象，测试契约的数组形态同样兼容；解析失败返回 null，调用方按
// 「元数据查不到不阻塞成功判定、不提示」处理（私有仓库 packument 权限差异，design 风险口径）。
function f_packumentOf(stdout) {
  try {
    const data = JSON.parse(String(stdout || ''));
    const raw = data?.versions;
    const versions = Array.isArray(raw) ? raw.map(String) : (raw && typeof raw === 'object' ? Object.keys(raw) : null);
    const latest = data?.['dist-tags']?.latest;
    return { versions, latest: latest == null ? null : String(latest) };
  } catch (e) { return null; }
}
// 私有：读本地打包产物（发布所用 tarball）的 sha1 十六进制校验值；读不到返回 null（无法核对时
// 不臆造，跳过校验值比对）。
function f_localShasumOf(tarball) {
  try { return crypto.createHash('sha1').update(fs.readFileSync(tarball)).digest('hex'); }
  catch (e) { return null; }
}
// 私有：从 npm view <包名>@<版本> dist --json 回包提取仓库校验值（dist.shasum，sha1 十六进制）；
// 回包非 JSON 或缺字段返回 null。
function f_distShasumOf(stdout) {
  try { const shasum = JSON.parse(String(stdout || ''))?.shasum; return typeof shasum === 'string' && shasum ? shasum : null; }
  catch (e) { return null; }
}
// 私有：等待生效说明（README 界面口径的固定句式，第 N 次查询）。
const f_waitingDetail = (n) => `已上传，等待仓库生效：正在向仓库核对版本是否可见（第 ${n} 次查询）`;
// 私有：核对通过的收尾——publish 步置完成（包名@版本 + 包页面链接，f_stepNpmPublished 既有口径），
// 仓库元数据带出的占位版本 / dist-tags.latest 提示以 npmNotices 随运行记录落盘（页面在成功提示
// 下方渲染；元数据拿不到就不提示，不臆造），运行置成功。
function f_finishNpmPublished(dataDir, id, npm, { placeholderVersion = null, latestMismatch = null } = {}) {
  f_stepNpmPublished(dataDir, id, npm);
  const notices = [];
  if (placeholderVersion) notices.push({ kind: 'placeholder', version: placeholderVersion, text: `仓库存在 npm 生成的占位版本 ${placeholderVersion}（npm 暂存发布产物，通常无需处理；atb 不会自动删除）` });
  if (latestMismatch) notices.push({ kind: 'latest-mismatch', version: latestMismatch, text: `仓库 dist-tags.latest 当前指向 ${latestMismatch}，不是本次发布的 ${npm.name}@${npm.version}（可能存在并发发布，请人工核对）` });
  if (notices.length) i_updateRun(dataDir, id, r => { r.npmNotices = notices; });
  return i_updateRun(dataDir, id, r => { r.status = 'succeeded'; r.error = null; });
}
// 私有：等待核对期间的取消收口（沿用既有取消口径：publish 步失败说明 + 运行置已取消 + 确认锁
// 回退，与网页验证取消同款）。
function f_cancelWhileVerifying(dataDir, id) {
  f_stepFailed(dataDir, id, 'publish', '发布已取消');
  const canceled = i_updateRun(dataDir, id, r => { if (r.status === 'running') r.status = 'canceled'; });
  f_rollbackConfirm(dataDir, canceled);
  return canceled;
}
// 私有：上传后的仓库核对主体（BUG-20261220-006；直接发布 / 验证码重试 / 网页验证三个出口在
// npm 上传命令退出 0 后统一调用）——npm 进程退出 0 只代表上传请求被 npm 接受，npm 暂存发布
// 形态下仓库刚生成占位版本、真实版本约两分钟后才可见（README 实测时间线），因此成功判定前
// 先向同一仓库核对：
//   ① 版本可见：npm view <包名>@<版本> version --registry <仓库>（与既有对账同一查询形态；
//      E404 = 尚未生效，其余查询失败同样按「尚未确认」继续轮询，不误判成败）；
//   ② 可见后核对包元数据（npm view <包名> --json）：dist-tags.latest 不指向本版本时如实提示、
//      不按失败拦截（并发发布，design 风险口径）；versions 含已知占位版本 0.0.0-stage 时随
//      结果提示（EXPECT-04；atb 不自动 unpublish）；
//   ③ 校验值：npm view <包名>@<版本> dist --json 与运行目录产物 sha1 比对，不一致如实失败
//      （EXPECT-03；shasumMismatch 留痕，查询出口不再把它翻案成成功；不重复上传）。
// 版本尚未可见：publish 步保持进行中并写「已上传，等待仓库生效」说明，按固定间隔自动轮询，
// 不置补传标记（uploadReady）、不重复上传；等待期间用户取消（cancelRequested，既有取消口径）
// 收口为已取消。到等待上限仍未可见：运行失败并保持「查询版本」入口（npmPending），确认前
// 不会重复提交。返回收尾后的运行记录（succeeded / failed / canceled），调用方原样返回、
// 不再改写终态。
async function f_settleNpmUpload(dataDir, root, id, npm) {
  f_stepPatch(dataDir, id, 'publish', { uploadedAt: new Date().toISOString() });
  const timeoutMs = f_verifyTimeoutMs();
  const deadline = Date.now() + timeoutMs;
  for (let n = 1; ; n++) {
    const cur = i_readRun(dataDir, id);
    if (cur.status === 'running' && cur.cancelRequested) return f_cancelWhileVerifying(dataDir, id);
    if (cur.status !== 'running') return cur; // 终态已被外部落账（防御：不覆盖他人结论）
    const view = await f_npmExec(root, ['view', `${npm.name}@${npm.version}`, 'version', '--registry', npm.registry], { timeoutMs: f_NPM_VERIFY_TIMEOUT_MS });
    if (view.status !== 0) {
      if (Date.now() >= deadline) break;
      f_stepPatch(dataDir, id, 'publish', { detail: f_waitingDetail(n) });
      const remain = deadline - Date.now();
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, Math.min(f_NPM_VERIFY_INTERVAL_MS, remain))));
      continue;
    }
    const meta = f_packumentOf((await f_npmExec(root, ['view', npm.name, '--json', '--registry', npm.registry], { timeoutMs: f_NPM_VERIFY_TIMEOUT_MS })).stdout);
    const placeholderVersion = meta?.versions?.includes(f_NPM_PLACEHOLDER_VERSION) ? f_NPM_PLACEHOLDER_VERSION : null;
    const latestMismatch = meta?.latest && meta.latest !== npm.version ? meta.latest : null;
    const distView = await f_npmExec(root, ['view', `${npm.name}@${npm.version}`, 'dist', '--json', '--registry', npm.registry], { timeoutMs: f_NPM_VERIFY_TIMEOUT_MS });
    const remoteShasum = f_distShasumOf(distView.stdout);
    const localShasum = f_localShasumOf(npm.tarball);
    if (remoteShasum && localShasum && remoteShasum !== localShasum) {
      const message = `npm 发布校验失败：仓库校验值与打包产物不一致（仓库 ${remoteShasum}，本地 ${localShasum}）。为避免仓库内容与本地产物不符，不判定成功；请人工核对仓库上的包内容后再处理`;
      f_stepPatch(dataDir, id, 'publish', { shasumMismatch: true });
      f_stepFailed(dataDir, id, 'publish', message);
      const failed = f_failRun(dataDir, id, new i_AtbError(message));
      f_rollbackConfirm(dataDir, failed);
      return failed;
    }
    return f_finishNpmPublished(dataDir, id, npm, { placeholderVersion, latestMismatch });
  }
  const message = `npm 发布结果待核对：已上传但版本尚未在仓库生效（等待 ${Math.round(timeoutMs / 1000)} 秒后仓库仍未见到 ${npm.name}@${npm.version}）。仓库处理完成后可点「查询版本」核对，确认前不会重复提交`;
  f_stepFailed(dataDir, id, 'publish', message);
  const failed = i_updateRun(dataDir, id, r => { r.status = 'failed'; r.npmPending = true; r.error = { message }; });
  f_rollbackConfirm(dataDir, failed);
  return failed;
}
// 私有：读取 npm 产物（tgz）内 package/package.json 的包名与版本（BUG-20261218-019 EXPECT-03
// 「按包名和版本校验」）。npm pack 产物是 gzip 压缩的 ustar 流，首条数据项固定为 package/package.json；
// 经 lite-fs 读字节、zlib 解压后按 512 字节 tar 头逐项走（size 为八进制、数据按 512 对齐），命中
// 即解析返回；读不出 / 解析失败返回 null，由调用方按身份不明拦下，不盲传。
function f_readTarballManifest(tarball) {
  let tar;
  try { tar = zlib.gunzipSync(fs.readFileSync(tarball)); } catch (e) { return null; }
  for (let off = 0; off + 512 <= tar.length; ) {
    const head = tar.subarray(off, off + 512);
    if (head.every((b) => b === 0)) return null;
    const name = head.subarray(0, 100).toString('utf8').replace(/\0[\s\S]*$/, '');
    const typeflag = String.fromCharCode(head[156]);
    const size = parseInt(head.subarray(124, 136).toString('utf8').replace(/\0/g, '').trim(), 8) || 0;
    off += 512;
    if (name === 'package/package.json' && ['0', '\0'].includes(typeflag)) {
      try { return JSON.parse(tar.subarray(off, off + size).toString('utf8')); } catch (e) { return null; }
    }
    off += Math.ceil(size / 512) * 512;
  }
  return null;
}
// 内部：补传出口（BUG-20261218-019 EXPECT-03 / EXPECT-04）——Git 发布已成功而 npm 被跳过
//（publish 步 skipped），或查询已确认版本缺失（publish 步 failed 带 uploadReady 标记）的历史
// 运行，用原运行已验证的产物按原包名 / 版本 / 仓库补一次上传：不重跑 Git 发布步骤、不新建运行，
// 成功后写回原运行（publish 步完成、运行置成功）。产物缺失或身份与原运行不符时拦下并说明原因；
// 结果待核对（npmPending）必须先查询，上传进行中不能重复提交（f_assertIdle + active 占用）。
export async function i_npmReupload(dataDir, root, id) {
  f_assertIdle(dataDir, id);
  const run = i_readRun(dataDir, id), npm = run.npm;
  if (!npm?.registry) throw new i_AtbError('该发布未配置 npm 仓库，无法补传');
  if (run.npmPending) throw new i_AtbError('npm 发布结果待核对：请先查询仓库确认版本状态，确认前不会再次提交');
  const publishStep = (Array.isArray(run.steps) ? run.steps : []).find((s) => s.key === 'publish');
  if (!publishStep || !['skipped', 'failed'].includes(publishStep.status)) throw new i_AtbError('该运行没有可补传的 npm 步骤（已完成或仍在进行中）');
  if (!npm.tarball || !fs.statSync(npm.tarball, { throwIfNoEntry: false })?.isFile()) throw new i_AtbError('发布产物缺失：原运行的打包产物不在运行目录，无法补传');
  const manifest = f_readTarballManifest(npm.tarball);
  if (!manifest || manifest.name !== npm.name || manifest.version !== npm.version) {
    const actual = manifest?.name ? `${manifest.name}@${manifest.version || '?'}` : '无法读取产物内的 package.json';
    throw new i_AtbError(`产物身份与原运行不符（实际 ${actual}，应为 ${npm.name}@${npm.version}）：为避免传错包，未执行补传`);
  }
  const key = `${dataDir}:${id}`; active.set(key, true);
  try {
    // 复位到进行中后复用第⑬步的 npm 上传执行（EOTP / 凭证失效 / 结果不明的分类与落账同口径）。
    i_updateRun(dataDir, id, r => { r.status = 'running'; r.error = null; r.npmPending = false; });
    f_stepPatch(dataDir, id, 'publish', { status: 'running', detail: null, error: null, at: null, uploadReady: false });
    await f_publishNpmStep(dataDir, root, id);
    // BUG-20261220-006：上传后的仓库核对可能已把运行收尾（等待生效超时失败 / 校验值不一致失败 /
    // 等待期间取消）——以核对收尾结果为准，不再改写终态。
    const settled = i_readRun(dataDir, id);
    if (settled.status !== 'running') return settled;
    return i_updateRun(dataDir, id, r => { r.status = 'succeeded'; r.error = null; });
  } catch (e) {
    const selfMarked = ['eotp', 'npm-auth'].includes(String(e?.kind || ''));
    if (!selfMarked) f_stepFailed(dataDir, id, 'publish', e.message);
    const failed = f_failRun(dataDir, id, e, { ...(e?.kind ? { kind: e.kind } : {}), ...(e?.stderr ? { stderr: e.stderr } : {}) });
    f_rollbackConfirm(dataDir, failed);
    return failed;
  } finally { active.delete(key); }
}
// 私有：npm 上传执行（第⑬步的 npm 目标形态）——提交 main 打包产物恰好一次；重试（此前已
// 失败）先向同一仓库查询同一精确版本，查到即直接收口不再上传；响应丢失等结果不明交仓库对账。
async function f_publishNpmStep(dataDir, root, id, { precheck = false } = {}) {
  const run = i_readRun(dataDir, id), npm = run.npm;
  if (precheck) {
    const checked = await f_npmReconcile(dataDir, root, id);
    if (checked.status === 'succeeded' || checked.npmPending) return;
  }
  if (!npm.tarball || !fs.statSync(npm.tarball, { throwIfNoEntry: false })?.isFile()) throw new i_AtbError('发布产物缺失：main 打包产物不在运行目录，请重试发布（重新打包后再上传）');
  const pub = await f_npmExec(root, ['publish', npm.tarball, '--registry', npm.registry]);
  if (pub.status !== 0 && !f_NPM_UNKNOWN_RE.test(pub.stderr)) {
    if (f_isEotp(pub.stderr)) throw f_markEotp(dataDir, id, pub.stderr);
    // BUG-20261215-009（EXPECT-02）：凭证失效与「仓库明确拒绝」区分开——错误码直接是 E401 /
    // ENEEDAUTH 即定性；报 404 时单看输出与「包不存在」不可区分（npm 对带失效凭证的发布故意回
    // 404），补一次登录态查询、答复「未登录」才定性为凭证失效，不臆断。定性后 publish 步带
    // authRequired 标记，失败提示引导终端登录后重试。
    const s404 = String(pub.stderr || '').replace(f_ANSI_RE, '');
    if (f_NPM_AUTH_CODE_RE.test(s404)) throw f_markNpmAuth(dataDir, id, npm.registry, pub.stderr);
    if (/^npm error code E404\b/m.test(s404)) {
      const auth = await f_npmWhoamiState(root, npm.registry);
      if (auth.state === 'logged-out') throw f_markNpmAuth(dataDir, id, npm.registry, pub.stderr);
    }
    throw new i_AtbError(`npm 发布失败：${f_npmReason(pub.stderr)}`);
  }
  if (pub.status === 0) {
    try { if (run.bldId) i_recordReleaseConfirm(dataDir, run.bldId, { runId: run.id }); }
    catch (e) {
      console.warn(`npm 上传成功但发布确认落账失败，转入仓库对账：${e.message}`);
      const fin = await f_npmReconcile(dataDir, root, id); // 落账失败兜底：查仓库定论
      if (fin.status !== 'succeeded') throw new i_AtbError(String(fin.error?.message || 'npm 发布收尾未确认'));
      f_stepNpmPublished(dataDir, id, npm);
      return;
    }
    // BUG-20261220-006：退出 0 不等于发布成功——先向仓库核对版本可见（npm 暂存发布延迟生效），
    // 核对通过才置完成与成功；版本未可见时在本调用内自动轮询等待（三出口共用 f_settleNpmUpload）。
    return f_settleNpmUpload(dataDir, root, id, npm);
  }
  console.warn('npm 发布响应不明（超时 / 中断），转入仓库对账');
  const fin = await f_npmReconcile(dataDir, root, id);
  if (fin.status !== 'succeeded') throw new i_AtbError(String(fin.error?.message || 'npm 发布结果待核对'));
}
// REQ-20261210-005 网页验证：经 macOS script 命令给 npm 套伪终端等待用户完成安全密钥验证。
// 验证网址只保存在内存（f_webAuths），任何磁盘文件（run.json、日志）都不含网址与验证码。
const f_webAuths = new Map(); // 运行编号 → { child, timer, url, opened, openFailed, timedOut }
// 内部：运行在途网页验证的状态（等待期间附带 otp 字段——网址未解析出时为空对象；
// BUG-20261221-004：系统打开命令失败时附带 openFailed 标记，页面据此提示手动打开；
// BUG-20261220-005 EXPECT-03：附带发起时间 startedAt（ISO 字符串），页面据此显示已等待
// 时长，刷新 / 重进发布页后按同一发起时间连续计算、不归零。失败详情、网址与发起时间
// 同口径只进内存、不落盘）。
export function i_otpStateOf(id) { const st = f_webAuths.get(String(id)); if (!st) return null; return { ...(st.url ? { url: st.url } : {}), ...(st.openFailed ? { openFailed: true } : {}), ...(st.startedAt ? { startedAt: st.startedAt } : {}) }; }
// 私有：系统默认浏览器的打开命令（BUG-20261221-004 EXPECT-01 平台口径）——macOS 走 open，Linux 走 xdg-open。
const f_openCommandOf = () => (process.platform === 'darwin' ? 'open' : 'xdg-open');
// 私有：用系统默认浏览器打开授权网址（BUG-20261221-004）——npm 的网页授权把打开浏览器的动作
// 留在「按回车」之后，看板启动的上传进程没有人按回车，浏览器永远不会弹出，必须由看板在链接
// 解析出后主动打开。打开命令与 script 同口径经 lite 子进程门面发起（生产经 lite 导入控制环境，
// 测试才能在命令边界打桩观察）；只在链接首次解析出时发起一次（EXPECT-02，轮询运行详情不触发）；
// 命令不存在或非 0 退出只记 openFailed 标记（EXPECT-04），不抛错、不落账失败，npm 等待继续、
// 页面链接仍是退路。
const f_openAuthUrl = (st, url) => {
  if (st.opened) return;
  st.opened = true;
  const opener = liteChildProcess.spawn(f_openCommandOf(), [url], { stdio: 'ignore' });
  opener.once('error', () => { st.openFailed = true; });
  opener.once('close', (code) => { if (code !== 0) st.openFailed = true; });
};
// 私有：从 npm 输出解析「Authenticate your account at:」之后的验证网址（容忍 ANSI 转义）。
const f_authUrlOf = (text) => { const m = String(text || '').replace(f_ANSI_RE, '').match(/Authenticate your account at:\s*\n?\s*(https?:\/\/\S+)/i); return m ? m[1] : null; };
// 私有：落盘用输出清洗——去 ANSI 并丢弃验证网址相关行（网址不进运行记录与日志）。
const f_sanitizedOutput = (text) => String(text || '').replace(f_ANSI_RE, '').split('\n').filter((l) => !/Authenticate your account at:|https?:\/\//i.test(l)).join('\n');
// 私有：script 自身启动失败判定（BUG-20261215-010）——终端包装命令没把 npm 启动起来就退出：
// stderr 以 script 的报错行开头，且输出里没有任何 npm 标识。与「npm 已启动但没有网址」（账号
// 确实不支持网页验证）分流，避免把包装命令故障误报成账号不支持。判定是启发式：输出含 npm 字样
// 即视为 npm 已启动、退回现行文案（SC-6），不做更强的推断。
const f_scriptStartupFailed = (out, err) => {
  if (/\bnpm\b/i.test(f_sanitizedOutput(`${out}\n${err}`))) return false;
  return /^script:/im.test(String(err || '').replace(f_ANSI_RE, ''));
};
// 私有：网页验证等待上限（毫秒）——发布配置 npmWebAuthTimeoutMs，缺省 600000。
const f_webAuthTimeoutMs = () => { let ms; try { ms = Number(i_readConfig().npmWebAuthTimeoutMs); } catch { ms = 0; } return Number.isFinite(ms) && ms > 0 ? ms : 600000; };
// 私有：两步验证重试的公共校验——只在 publish 步被 EOTP 拒绝后可用；产物沿用同一 tarball
//（不重新打包）、前序步骤不重做。
function f_otpTargetRun(dataDir, id) {
  f_assertIdle(dataDir, id);
  const run = i_readRun(dataDir, id);
  if (!run.npm?.registry) throw new i_AtbError('该发布未配置 npm 仓库，无需两步验证');
  if (run.status === 'succeeded') throw new i_AtbError('该版本已发布，无需再验证');
  if (!(Array.isArray(run.steps) ? run.steps : []).some((s) => s.key === 'publish' && s.otpRequired)) throw new i_AtbError('本次发布不需要两步验证');
  if (!run.npm.tarball || !fs.statSync(run.npm.tarball, { throwIfNoEntry: false })?.isFile()) throw new i_AtbError('发布产物缺失：请重新发布后再完成验证');
  return run;
}
// 私有：验证执行前的运行复位——运行回到进行中、publish 步进行中，结束后进入终态。
function f_otpRestart(dataDir, id) {
  i_updateRun(dataDir, id, r => { r.status = 'running'; r.error = null; r.npmPending = false; });
  f_stepRunning(dataDir, id, 'publish');
  return i_readRun(dataDir, id);
}
// 内部：验证器验证码重试——以 `--otp=<验证码>` 只重跑 publish 步的 npm 上传；验证码只进
// npm 命令行参数，不写运行记录；本地仅校验非空，格式由 npm 校验并如实反馈。
export async function i_verifyNpmOtp(dataDir, root, id, otp) {
  const code = String(otp || '').trim();
  if (!code) throw new i_AtbError('请输入验证码');
  const run = f_otpTargetRun(dataDir, id);
  const key = `${dataDir}:${id}`; active.set(key, true);
  try {
    f_otpRestart(dataDir, id);
    const npm = i_readRun(dataDir, id).npm;
    const pub = await f_npmExec(root, ['publish', npm.tarball, '--registry', npm.registry, `--otp=${code}`]);
    if (pub.status === 0) {
      try { if (run.bldId) i_recordReleaseConfirm(dataDir, run.bldId, { runId: run.id }); }
      catch (e) { console.warn(`npm 上传成功但发布确认落账失败，转入仓库对账：${e.message}`); }
      // BUG-20261220-006：验证码重试出口与直接发布同口径——退出 0 后先向仓库核对版本可见再成功。
      return f_settleNpmUpload(dataDir, root, id, npm);
    }
    if (f_isEotp(pub.stderr)) throw f_markEotp(dataDir, id, pub.stderr);
    if (!f_NPM_UNKNOWN_RE.test(pub.stderr)) {
      const message = `npm 发布失败：${f_npmReason(pub.stderr)}`;
      f_stepFailed(dataDir, id, 'publish', message);
      return i_updateRun(dataDir, id, r => { r.status = 'failed'; r.npmPending = false; r.error = { message }; });
    }
    console.warn('npm 发布响应不明（超时 / 中断），转入仓库对账');
    return f_npmReconcile(dataDir, root, id);
  } finally { active.delete(key); }
}
// 内部：网页验证入口——以终端方式重新执行 npm 发布并等待用户在浏览器完成安全密钥验证。
// 退出 0 即成功；被取消（信号）置为已取消、超时置为失败、非 0 退出如实反馈 npm 输出。
export async function i_startNpmWebAuth(dataDir, root, id) {
  const run = f_otpTargetRun(dataDir, id);
  const key = `${dataDir}:${id}`; active.set(key, true);
  try {
    f_otpRestart(dataDir, id);
    const npm = i_readRun(dataDir, id).npm;
    // BUG-20261215-010：script 的标准输入必须不接管（stdio[0]='ignore'）——Node 默认 stdio 走管道，
    // libuv 在 macOS 上以 Unix 套接字对实现，macOS 27 的 script 对套接字 stdin 启动即报
    // 「tcgetattr/ioctl」退出，npm 根本没被启动。网页验证期间 npm 不从看板接收任何输入
    // （--browser=false 时 npm 只打印网址、没有回车读取），stdin 接 /dev/null 不影响功能；
    // stdout/stderr 仍由看板读取。
    const child = liteChildProcess.spawn('script', ['-q', '/dev/null', 'npm', 'publish', npm.tarball, '--registry', npm.registry, '--browser=false'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const st = { child, timer: null, url: null, opened: false, openFailed: false, timedOut: false, startedAt: new Date().toISOString() };
    f_webAuths.set(id, st);
    const finished = new Promise((resolve) => {
      let out = '', err = '';
      // BUG-20261221-004：链接首次解析出即经系统命令打开浏览器（EXPECT-01），此后重复输出不重开
      child.stdout?.on('data', (chunk) => { out += chunk; const url = f_authUrlOf(out); if (url) { st.url = url; f_openAuthUrl(st, url); } });
      child.stderr?.on('data', (chunk) => { err += chunk; });
      child.once('error', (e) => { err += `\n${String(e?.message || e)}`; });
      child.once('close', (code, signal) => resolve({ code, signal, out, err }));
    });
    st.timer = setTimeout(() => { st.timedOut = true; try { child.kill('SIGTERM'); } catch (e) { console.warn(`网页验证超时终止进程失败：${e.message}`); } }, f_webAuthTimeoutMs());
    const { code, signal, out, err } = await finished;
    clearTimeout(st.timer);
    f_webAuths.delete(id);
    const cur = i_readRun(dataDir, id);
    if (cur.status !== 'running') return cur; // 取消 / 服务恢复已给出定论：不改写终态
    if (st.timedOut) {
      const message = '验证等待超时：可重试网页验证或改用验证码方式';
      f_stepFailed(dataDir, id, 'publish', message);
      return i_updateRun(dataDir, id, r => { r.status = 'failed'; r.npmPending = false; r.error = { message, kind: 'otp-timeout' }; });
    }
    if (signal) {
      f_stepFailed(dataDir, id, 'publish', '网页验证已取消');
      const canceled = i_updateRun(dataDir, id, r => { r.status = 'canceled'; });
      f_rollbackConfirm(dataDir, canceled);
      return canceled;
    }
    if (code === 0) {
      try { if (run.bldId) i_recordReleaseConfirm(dataDir, run.bldId, { runId: run.id }); }
      catch (e) { console.warn(`npm 上传成功但发布确认落账失败，转入仓库对账：${e.message}`); }
      // BUG-20261220-006：网页验证出口同口径——npm 退出 0 后先向仓库核对版本可见再成功
      //（README 实测：npm 暂存发布在占位版本生成时退出 0，真实版本约两分钟后才可见）。
      return f_settleNpmUpload(dataDir, root, id, npm);
    }
    const output = f_sanitizedOutput(`${out}\n${err}`).trim();
    // BUG-20261215-010：没有给出验证网址时先分流「script 自身启动失败」（包装命令没启动 npm 就
    // 退出——此时 npm 根本没被运行，与账号能力无关），给出明确提示与终端替代做法，验证码入口
    // 保持可用；其余（npm 已启动但没有网址，如仅支持验证器验证码的经典 OTP 账号）保持附改用
    // 验证码的提示（SC-6）。
    if (!st.url && f_scriptStartupFailed(out, err)) {
      const wrapper = f_commandReason(String(err || '').replace(f_ANSI_RE, ''), /^script:/, 2);
      const message = `无法启动终端包装命令 script：${wrapper}。请在终端执行 npm publish 完成验证，或在下方输入验证器验证码`;
      f_stepFailed(dataDir, id, 'publish', message);
      return i_updateRun(dataDir, id, r => { r.status = 'failed'; r.npmPending = false; r.error = { message, kind: 'web-auth' }; });
    }
    const reason = output ? f_npmReason(output) : 'npm 未提供错误信息';
    // BUG-20261220-005 EXPECT-04：链接已交出（用户未能在有效期内打开完成验证）与「账号不支持
    // 网页验证」分流为两条文案——前者说明真实原因（验证链接未在有效期内完成验证）并给出重试 /
    // 改用验证码指引，npm 的 E404 等原文降为尾部详情；后者维持既有回退文案（SC-6 护栏不动）。
    // 看板自身等待上限（st.timedOut）与用户取消的既有文案不在此分支，维持现状。
    const message = st.url
      ? `网页验证未完成：验证链接未在有效期内完成验证。可重试网页验证或改用验证码方式（npm 详情：${reason}）`
      : `网页验证未完成：${reason}。该账号可能仅支持验证器验证码，请改用验证码方式`;
    f_stepFailed(dataDir, id, 'publish', message);
    return i_updateRun(dataDir, id, r => { r.status = 'failed'; r.npmPending = false; r.error = { message, kind: 'web-auth' }; });
  } finally { active.delete(key); }
}
/* ---------- 十三步的每一步实现 ---------- */
// 第①步：版本号已写入 dev（SPEC-19）：package.json、锁文件（存在时）与存在的插件清单的
// 版本字段都已是本版本号。写回由发布检查需求提前完成，这里只核对。
function f_versionCheckStep(root, run) {
  const version = run.version;
  const problems = [];
  // REQ-20261218-007 SPEC-02：package.json 的存在性与版本读取改经栈目录 package-info
  //（hasManifest / getVersion，发布栈口径同②）；锁文件与插件清单的版本核对不在 package-info
  // 契约内，保持现状直接读取。
  const stack = f_releaseStackOf(root);
  const packageInfo = stack ? stack['package-info'] : null;
  const hasManifest = !!packageInfo && packageInfo.hasManifest(root);
  const manifestVersion = hasManifest ? packageInfo.getVersion(root) : null;
  if (!hasManifest) problems.push('package.json 缺失（无法核对版本号）');
  else if (manifestVersion !== version) problems.push(`package.json 的 version 是 ${manifestVersion}，应为 ${version}`);
  if (hasManifest && f_hasLockFile(root)) {
    let lock = null;
    try { lock = JSON.parse(fs.readFileSync(f_lockFile(root), 'utf8')); }
    catch (e) { problems.push(`package-lock.json 不是合法 JSON（${String(e.message || e).slice(0, 80)}）`); }
    if (lock) {
      if (lock.version !== version) problems.push(`package-lock.json 的 version 是 ${String(lock.version)}，应为 ${version}`);
      const pv = lock.packages?.['']?.version;
      if (typeof pv === 'string' && pv !== version) problems.push(`package-lock.json 的 packages[""].version 是 ${pv}，应为 ${version}`);
    }
  }
  for (const f of ['.claude-plugin/plugin.json', '.zcode-plugin/plugin.json']) {
    const file = path.join(root, f);
    if (!fs.existsSync(file)) continue;
    let m = null;
    try { m = JSON.parse(fs.readFileSync(file, 'utf8')); }
    catch (e) { problems.push(`${f} 不是合法 JSON（${String(e.message || e).slice(0, 80)}）`); continue; }
    if (m.version !== version) problems.push(`${f} 的 version 是 ${m.version}，应为 ${version}`);
  }
  if (problems.length) throw new i_AtbError(`版本号尚未写入 dev：${problems.join('；')}`);
  return `版本号 ${version} 已写入 dev（package.json${f_hasLockFile(root) ? ' + package-lock.json' : ''} 与存在的插件清单均已核对）`;
}
// 第②步：依赖库版本已发布到包仓库（SPEC-19）：只看 dev 相对 main 新增或变更的依赖
//（本地路径依赖不计），逐个 npm view 确认该版本存在。
async function f_depsCheckStep(root) {
  // REQ-20261218-007 SPEC-02：dev 依赖清单改经栈目录 package-info 读取（发布栈 = 带
  // release-info 组的命中栈，混合项目回退到 npm 通道栈，与打包 / 上传同一来源）。清单缺失
  // 按「无清单」处理；损坏清单在第①步已按核对失败停下，本步不会拿到损坏清单，失败判定
  // 与现状一致。
  const stack = f_releaseStackOf(root);
  const packageInfo = stack ? stack['package-info'] : null;
  if (!packageInfo || !packageInfo.hasManifest(root)) return '无 package.json（非 Node 项目），未检测依赖';
  const devDeps = packageInfo.getDependencies(root);
  let mainManifest = null;
  try { mainManifest = f_mainManifestOf(root); } catch { mainManifest = null; } // main 无清单：按空基线（检查范围只多不少）
  // package-info 的扁平依赖清单（[{ name, spec, group }]，组内按声明顺序）还原成分组对象
  // 形态供 i_changedDeps 对比，差集与分组遍历顺序和现状一致。
  const devManifest = {};
  for (const dep of devDeps) {
    if (!devManifest[dep.group]) devManifest[dep.group] = {};
    devManifest[dep.group][dep.name] = dep.spec;
  }
  const changed = i_changedDeps(devManifest, mainManifest || {});
  const unchecked = changed.filter((d) => i_specKind(d.spec) === 'unchecked');
  const queryable = changed.filter((d) => i_specKind(d.spec) === 'queryable'); // file:/link: 本地声明不查不列
  if (!queryable.length) return unchecked.length ? `依赖相对 main 无新增或变更；另有 ${unchecked.length} 个依赖声明形态不支持查询，未校验` : '依赖相对 main 无新增或变更，未查询仓库';
  const results = await Promise.all(queryable.map(async (d) => ({ ...d, ...(await f_npmView(root, d.name, d.spec)) })));
  const missing = results.filter((r) => r.status !== 0 && /E404|NOT_FOUND/i.test(r.stderr));
  if (missing.length) throw new i_AtbError(`${missing.length} 个变更依赖在 npm 仓库找不到：${missing.map((d) => `${d.group}/${d.name}（${d.spec}）`).join('、')}。请先把依赖发布到包仓库，并把 dev 上的声明改为已发布的版本后重试`);
  const unverifiable = results.filter((r) => r.status !== 0).map((r) => ({ ...r, reason: f_npmReason(r.stderr) }));
  if (unverifiable.length) throw new i_AtbError(`无法确认 ${unverifiable.length} 个变更依赖是否存在（${[...new Set(unverifiable.map((r) => r.reason))].join('；') || '查询未得到答复'}）；请稍后重试`);
  return `${results.length} 个变更依赖均已在 npm 仓库确认${unchecked.length ? `；另有 ${unchecked.length} 个依赖声明形态不支持查询，未校验` : ''}`;
}
// 第③步：项目版本号与远端无冲突（SPEC-19）：npm 仓库没有该包的这个版本号；配置了 origin
// 的项目远端也没有 v<版本号> 标签。
async function f_remoteVersionStep(root, run) {
  const notes = [];
  // REQ-20261218-007 SPEC-02：包名改经栈目录 package-info.getName 读取（发布栈口径同②），
  // 读不到（清单缺失或没有包名）按无包名处理，与现状一致。
  const name = f_releaseStackOf(root)?.['package-info']?.getName(root) || '';
  if (name) {
    const view = await f_npmView(root, name, run.version);
    if (view.status === 0) throw new i_AtbError(`npm 仓库已存在 ${name}@${run.version}：版本号与远端冲突，请换版本号后重试`);
    if (/E404|NOT_FOUND/i.test(view.stderr)) notes.push('npm 仓库无该版本号');
    else throw new i_AtbError(`无法确认 npm 仓库版本号是否冲突（${f_npmReason(view.stderr)}）；请稍后重试`);
  }
  let hasOrigin = false;
  try { hasOrigin = f_git(root, 'remote').split('\n').map((s) => s.trim()).includes('origin'); } catch { hasOrigin = false; }
  if (hasOrigin) {
    const out = f_git(root, 'ls-remote', 'origin', `refs/tags/v${run.version}`, `v${run.version}`);
    if (out.split('\n').some((l) => l.trim())) throw new i_AtbError(`远端已存在标签 v${run.version}：版本号与远端冲突，请换版本号后重试`);
    notes.push('远端无该版本标签');
  }
  return notes.length ? `版本号与远端无冲突（${notes.join('；')}）` : '版本号与远端无冲突';
}
// 第④步：dev 是干净的（SPEC-19）：没有已接受 / 已计划 / 开发中条目，没有在途 AI 分析 /
// AI 开发任务（判定核心在 release-stability，合并前复核第⑦步共用同一口径）。
function f_devCleanStep(dataDir, root) {
  return i_assertDevClean(dataDir, root);
}
// 私有（BUG-20261218-016）：依赖安装前取「要恢复的本地调试库清单」——Node 栈 debug 为 true
// （node_modules 磁盘链接形态为准，BUG-20261217-027）的库名。必须在安装之前取：npm ci 先删整个
// node_modules、npm install 按清单重整，安装后磁盘已不可还原，事后读取只能得到「全部关闭」。
// 只取 Node 栈：本步只在有 package.json 且配了 test 脚本时执行，npm 命令只影响 node_modules；
// 清单为空时调用方不做任何恢复动作，行为与现状完全一致。
function f_debugDepNamesBeforeInstall(root, dataDir) {
  return i_depDebugView(root, dataDir).deps
    .filter((dep) => dep.stack === 'node' && dep.debug === true)
    .map((dep) => dep.name);
}
// 私有（BUG-20261218-016）：按安装前清单经统一应用通道恢复调试链接——单条 npm install --no-save
// 同时带全部开发目录并内置回读校验（逐库多条会互相冲掉，BUG-20261217-022）。恢复以安装前清单为
// 准，与任务设置里保存过的开关无关。清单为空零动作；恢复失败抛 i_AtbError（通道文案自带点名库
// 与手动恢复指引），由调用方按所在路径组装留痕。
function f_restoreDebugDeps(root, dataDir, names) {
  if (!names.length) return;
  i_applyDepDebug(root, dataDir, Object.fromEntries(names.map((name) => [name, true])));
}
// 第⑤步：dev 分支全量测试（SPEC-21 / SPEC-22）：失败时只把失败用例自动重跑一次（不重跑
// 整个全量），重跑通过视为该步通过并记下重跑情况；重跑仍失败这一步才失败。
// BUG-20261218-016：本步的依赖安装（npm ci / npm install）会把本地调试链接换回 npm 版本，且
// 发布前没有环节能发现（依赖一致性检查对链接包豁免、安装后实装版本又与锁文件一致）——静默冲掉。
// 口径（人工确认的取舍，2026-12-19）：先用正式依赖把测试跑完（发布的全量测试反映 npm 正式版本，
// 这正是发布语义），本步全部 npm 命令（安装、测试、失败用例重跑）结束后自动恢复调试链接并回读
// 验证；安装或测试失败（含超时）时在按失败收尾之前同样恢复，不让本地开发环境停在损坏状态；测试
// 本身通过而恢复失败时该步不当作通过，发布停在这一步。
async function f_devTestStep(dataDir, root, run) {
  const manifest = f_readManifest(root);
  if (!manifest || typeof manifest.scripts?.test !== 'string' || !manifest.scripts.test.trim()) {
    f_stepSkipped(dataDir, run.id, 'dev-test', '项目未配置 test 脚本，跳过 dev 全量测试');
    return;
  }
  let timeoutMs; try { timeoutMs = i_readConfig().mainTestTimeoutMs; } catch { timeoutMs = undefined; } // 配置读不到：按默认时限执行
  const timeout = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 1800000;
  const debugDeps = f_debugDepNamesBeforeInstall(root, dataDir);
  // 私有（BUG-20261218-016）：失败路径的恢复收尾——在抛出失败之前先尝试恢复；恢复结果不改变
  // 本步失败结论，恢复也失败时把点名原因追加到失败信息里留痕。
  const f_restoreBeforeFail = (message) => {
    let note = '';
    try { f_restoreDebugDeps(root, dataDir, debugDeps); }
    catch (e) { note = `；另外，本地调试依赖恢复失败：${e.message}`; }
    return new i_AtbError(`${message}${note}`);
  };
  const install = await f_npm(root, [f_hasLockFile(root) ? 'ci' : 'install', '--no-audit', '--no-fund'], 600000);
  if (install.timedOut) throw f_restoreBeforeFail('dev 安装依赖超时，未执行全量测试');
  if (install.status !== 0) throw f_restoreBeforeFail(`dev 安装依赖失败：${f_npmReason(install.stderr)}`);
  const startedMs = Date.now();
  const test = await f_npm(root, ['test'], timeout);
  if (test.timedOut) throw f_restoreBeforeFail('dev 全量测试超时未完成');
  const output = `${test.stdout}\n${test.stderr}`;
  if (test.status === 0) {
    // BUG-20261218-016：先恢复调试链接再落该步结果——恢复失败时该步不当作通过、发布停在这一步
    //（不调 f_stepDone，交运行循环按失败落账；错误点名库并带统一通道的手动恢复指引）。
    try { f_restoreDebugDeps(root, dataDir, debugDeps); }
    catch (e) { throw new i_AtbError(`dev 全量测试已通过，但本地调试依赖恢复失败：${e.message}`); }
    const pass = f_tapCount(output, 'pass');
    f_stepDone(dataDir, run.id, 'dev-test', `通过 · ${pass ?? '—'} 个用例 · 耗时 ${Math.max(1, Math.ceil((Date.now() - startedMs) / 1000))}s`);
    return;
  }
  const failures = i_parseTapFailures(output);
  if (!failures.length) throw f_restoreBeforeFail(`dev 全量测试失败：${f_npmReason(output)}`);
  const pattern = failures.map((f) => `^${f_escapeRegex(f.name)}$`).join('|');
  const rerun = await f_npm(root, ['test', '--', `--test-name-pattern=${pattern}`], timeout);
  const rerunTrace = { failures: failures.map((f) => f.name), pattern, passedOnRerun: !rerun.timedOut && rerun.status === 0, at: new Date().toISOString() };
  f_stepPatch(dataDir, run.id, 'dev-test', { rerun: rerunTrace });
  if (rerunTrace.passedOnRerun) {
    // BUG-20261218-016：重跑通过同样是「测试本身通过」，恢复失败时该步不当作通过（口径同上）。
    try { f_restoreDebugDeps(root, dataDir, debugDeps); }
    catch (e) { throw new i_AtbError(`dev 全量测试已通过（失败用例重跑一次后通过），但本地调试依赖恢复失败：${e.message}`); }
    f_stepDone(dataDir, run.id, 'dev-test', `${failures.length} 个失败用例重跑一次后通过（只重跑失败用例，未重跑全量）`);
    return;
  }
  throw f_restoreBeforeFail(`dev 全量测试失败 ${failures.length} 个用例（失败用例重跑一次仍未通过）：${f_failureNames(failures)}`);
}
// 第⑥步：dev 本地打包（SPEC-21）：验证 dev 上的打包流程；成功后产物随即删除，不保留。
async function f_devPackStep(dataDir, root, run) {
  if (!run.npm) { f_stepSkipped(dataDir, run.id, 'dev-pack', '项目没有 package.json，不打包'); return; }
  const packed = await f_packToRunDir(dataDir, root, run);
  try { fs.rmSync(packed.tarball, { force: true }); } catch (e) { console.warn(`dev 打包产物删除失败（不阻塞发布）：${e.message}`); }
  f_stepDone(dataDir, run.id, 'dev-pack', `${packed.filename}（打包验证通过，产物已删除）`);
}
// BUG-20261221-002：执行第⑦步的 git merge 并提取失败原因。git merge 产生冲突时退出码 1，
// `CONFLICT (content): Merge conflict in <文件>` 写在标准输出、标准错误为空——f_git 只看标准
// 错误会得出「未提供错误信息」。这里标准错误取不到报错时补读标准输出的 CONFLICT 行：报
// 「合并有冲突」并列出冲突文件（前 10 个 + 总数），与运行记录 600 字截断口径一致；非冲突
// 失败照常走 f_gitReason 显示 git 报错原文，超时 / 被打断同样标记结果不明。
const f_runMerge = (worktree, args) => {
  const r = liteChildProcess.spawnSync('git', ['merge', ...args], { cwd: worktree, encoding: 'utf8', timeout: 180000, maxBuffer: 8 * 1024 * 1024 });
  if (f_gitUnknown(r)) throw Object.assign(new i_AtbError('git merge 结果不明：命令超时或被中断'), { unknown: true });
  if (r.status !== 0) {
    const stderr = String(r.stderr || r.error || '');
    if (!stderr.trim()) {
      const files = [...new Set(String(r.stdout || '').split('\n').map((l) => (l.trim().match(/^CONFLICT \([^)]*\): Merge conflict in (.+)$/) || [])[1]).filter(Boolean))];
      if (files.length) {
        const shown = files.slice(0, 10).join('、');
        const total = files.length > 10 ? `，等 ${files.length} 个文件` : '';
        throw new i_AtbError(`git merge 失败：合并有冲突（${shown}${total}），请先在 dev / main 上解决冲突后重试`);
      }
    }
    throw Object.assign(new i_AtbError(`git merge 失败：${f_gitReason(stderr)}`), { unknown: f_gitUnknown(r) });
  }
};
// 第⑦步：合并 dev 到 main（SPEC-21）：合并之前先再核对一次「dev 是干净的」——第④步之后
// 有条目被接受 / 认领或有新 AI 任务启动，这一步失败、不合并，并说明是哪个条目或任务。
// 合并在 main 的临时工作树里执行（快进或合并提交），不触碰当前检出（停在 dev）。
async function f_mergeStep(dataDir, root, run) {
  const cleanDetail = i_assertDevClean(dataDir, root); // 不通过抛错并点名条目 / 任务
  const mainBranch = f_mainBranchOf(root);
  const current = (() => { const r = liteChildProcess.spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: root, encoding: 'utf8', timeout: 60000 }); return r.status === 0 ? String(r.stdout || '').trim() : ''; })();
  if (current !== 'dev') throw new i_AtbError(`当前分支是 ${current || 'detached HEAD'}，不在 dev：发布以 dev 为源分支，请切回 dev 后重试（不自动切分支）`);
  const mainSha = f_git(root, 'rev-parse', f_mainRef(root));
  const devSha = f_git(root, 'rev-parse', 'refs/heads/dev');
  if (mainSha === devSha) {
    f_stepDone(dataDir, run.id, 'merge', `main 已是 dev 最新提交（${mainSha.slice(0, 8)}），无需合并；合并前复核：${cleanDetail}`);
    return;
  }
  const canFastForward = liteChildProcess.spawnSync('git', ['merge-base', '--is-ancestor', f_mainRef(root), 'refs/heads/dev'], { cwd: root, encoding: 'utf8', timeout: 60000 }).status === 0;
  const worktree = path.join(path.dirname(root), '.atb-main-test', path.basename(root), `merge-${run.id}`);
  if (fs.existsSync(worktree)) i_removeWorktree(root, worktree);
  f_git(root, 'worktree', 'add', worktree, mainBranch); // main 未被主工作树占用（当前在 dev）
  let how;
  try {
    if (canFastForward) { f_runMerge(worktree, ['--ff-only', 'dev']); how = '快进'; }
    else { f_runMerge(worktree, ['--no-edit', '--no-ff', 'dev']); how = '合并提交'; }
  } finally {
    const notes = i_removeWorktree(root, worktree);
    if (notes.length) console.warn(`合并工作树清理有问题（不改变合并结果）：${notes.join('；')}`);
  }
  const newMain = f_git(root, 'rev-parse', f_mainRef(root));
  f_stepDone(dataDir, run.id, 'merge', `dev 已合并到 main（${how} · main 头 ${newMain.slice(0, 8)}；合并前复核：${cleanDetail}）`);
}
// 第⑧步：main 分支全量测试（SPEC-21）：在 main 的隔离工作树里装依赖并跑全量测试
//（build-main-test 同一实现）；失败用例只自动重跑一次的口径在其内部。
async function f_mainTestStep(dataDir, root, run) {
  let timeoutMs; try { timeoutMs = i_readConfig().mainTestTimeoutMs; } catch { timeoutMs = undefined; }
  let result;
  try {
    result = await i_runMainTest({ root, runId: run.id, version: run.version, timeoutMs, onProgress: (p) => { i_updateRun(dataDir, run.id, r => { r.mainTest = { status: 'running', phase: 'testing', ...p }; }); } });
  } catch (e) {
    throw Object.assign(new i_AtbError(`main 全量测试未能执行：${e.message}`), { kind: 'main-test' });
  }
  if (result.status === 'passed' || result.status === 'skipped') {
    const detail = result.status === 'skipped' ? result.reason : `通过 · ${result.tests ?? '—'} 个用例 · 耗时 ${f_mainTestElapsed(result)}`;
    if (result.status === 'skipped') f_stepSkipped(dataDir, run.id, 'main-test', detail); else f_stepDone(dataDir, run.id, 'main-test', detail);
    i_updateRun(dataDir, run.id, r => { r.mainTest = { phase: 'done', ...result }; });
    return;
  }
  const voided = result.status === 'voided', timeout = result.status === 'timeout';
  const bug = voided ? { bugIds: [], error: null } : i_ensureMainTestBug({ dataDir, projectRoot: root, version: run.version, runId: run.id, failures: result.failures || [], timeout });
  i_updateRun(dataDir, run.id, r => { r.mainTest = { phase: 'done', ...result, bugIds: bug.bugIds, bugError: bug.error, bugReturnError: bug.returnError || null }; });
  const names = f_failureNames(result.failures);
  const message = voided ? 'main 在测试期间有新提交，本次发布作废，请重新点击「发布」' : timeout ? 'main 全量测试超时未完成' : names ? `main 全量测试失败 ${result.failures.length} 个用例：${names}` : `main 全量测试失败：${f_npmReason(result.outputTail)}`;
  throw Object.assign(new i_AtbError(message), { kind: voided ? 'main-test-void' : 'main-test' });
}
// 第⑨步：main 本地打包（SPEC-21）：确认 main 上的打包流程没有问题；这次的产物保留，作为
// 后面发布到上架目标的那个包。
async function f_mainPackStep(dataDir, root, run) {
  if (!run.npm) { f_stepSkipped(dataDir, run.id, 'main-pack', '项目没有 package.json，不打包'); return; }
  const mainSha = f_git(root, 'rev-parse', f_mainRef(root));
  const worktree = path.join(path.dirname(root), '.atb-main-test', path.basename(root), `pack-${run.id}`);
  if (fs.existsSync(worktree)) i_removeWorktree(root, worktree);
  f_git(root, 'worktree', 'add', worktree, mainSha, '--detach');
  let packed;
  // BUG-20261219-014：打包前先在隔离工作树里安装依赖（与第⑧步 main 全量测试同一实现口径），
  // 否则 prepack 等生命周期脚本依赖的命令不在 PATH 上，npm pack 以 127 失败；失败照常清理工作树。
  try { await i_installIsolatedDeps(worktree, '打包'); packed = await f_packToRunDir(dataDir, worktree, run); }
  finally {
    const notes = i_removeWorktree(root, worktree);
    if (notes.length) console.warn(`main 打包隔离目录清理有问题（不改变打包结果）：${notes.join('；')}`);
  }
  i_updateRun(dataDir, run.id, r => { r.npm = { ...(r.npm || {}), tarball: packed.tarball, mainSha }; });
  f_stepDone(dataDir, run.id, 'main-pack', `${packed.filename}（main 打包产物保留，用于发布）`);
}
// 第⑩步：给 main 打版本标签（SPEC-21）：名字是 v<版本号>，之后需要时可以基于这个标签重新打包。
async function f_tagStep(dataDir, root, run) {
  const mainSha = f_git(root, 'rev-parse', f_mainRef(root));
  const tag = `v${run.version}`;
  if (liteChildProcess.spawnSync('git', ['rev-parse', '--verify', '--quiet', tag], { cwd: root, encoding: 'utf8', timeout: 60000 }).status === 0) {
    throw new i_AtbError(`标签 ${tag} 已存在：请先删除旧标签（git tag -d ${tag}）或换版本号后重试`);
  }
  f_git(root, 'tag', tag, mainSha);
  f_stepDone(dataDir, run.id, 'tag', `${tag} → main ${mainSha.slice(0, 8)}`);
}
// REQ-20261201-010：把本地分支普通推送到 origin（不加任何强制参数；远端有本地没有的提交时由
// Git 拒绝）。推送命令结果不明（超时 / 被打断）时先 ls-remote 查远端指向：远端已是本地提交按
// 成功处理；远端不是本地提交时重推一次；远端查不到则按「结果待核对」失败。
async function f_pushBranch(root, branch) {
  const local = await f_git(root, 'rev-parse', '--verify', `refs/heads/${branch}`);
  const push = () => f_git(root, 'push', 'origin', `refs/heads/${branch}:refs/heads/${branch}`);
  const remoteSha = async () => {
    const out = await f_git(root, 'ls-remote', 'origin', `refs/heads/${branch}`);
    const hit = out.split('\n').map(l => l.trim()).find(l => l.endsWith(`\trefs/heads/${branch}`) || l.endsWith(`refs/heads/${branch}`));
    return hit ? hit.split(/\s+/)[0] : '';
  };
  const label = `推送 ${branch} 到 origin`;
  let first;
  try { await push(); return { sha: local, detail: local.slice(0, 8) }; }
  catch (e) { first = e; }
  if (!first.unknown) throw new i_AtbError(`${label}失败：${first.message}`);
  let seen;
  try { seen = await remoteSha(); }
  catch (e) { throw new i_AtbError(`${label}结果待核对：推送命令超时或被中断，且无法查询远端（${e.message}）。请到远端确认后再重试`); }
  if (seen === local) return { sha: local, detail: `${local.slice(0, 8)}（远端已确认）` };
  try { await push(); }
  catch (e) {
    if (!e.unknown) throw new i_AtbError(`${label}失败：${e.message}`);
    throw new i_AtbError(`${label}结果待核对：重推后仍超时或被中断。请到远端确认后再重试`);
  }
  return { sha: local, detail: local.slice(0, 8) };
}
// REQ-20261214-013：由 origin 远端地址推导仓库网页基址（拼 /tree/<名称> 即为分支或标签页面）。
// https / http 形态直接取；git@主机:路径 与 ssh:// 形态换算为 https://主机/路径（去掉尾部
// .git 与斜杠）；其余形态（如本地路径远端）base 为 null——调用方按降级处理，不生成链接；
// raw 始终带回 get-url 的原始地址（降级说明文字用）。读取失败不阻断发布流程。
function f_originWebBaseOf(root) {
  let raw = '';
  try { raw = String(f_git(root, 'remote', 'get-url', 'origin') || '').trim(); } catch { return { base: null, raw: '' }; }
  const stripped = raw.replace(/\.git$/i, '').replace(/\/+$/, '');
  if (/^https?:\/\/\S+/i.test(stripped)) return { base: stripped, raw };
  const scp = stripped.match(/^git@([^:/]+):(.+)$/);
  if (scp) return { base: `https://${scp[1]}/${scp[2]}`, raw };
  const ssh = stripped.match(/^ssh:\/\/(?:[^/@]+@)?([^/:]+)(?::\d+)?\/(.+)$/);
  if (ssh) return { base: `https://${ssh[1]}/${ssh[2]}`, raw };
  return { base: null, raw };
}
// REQ-20261214-013：由发布仓库地址推导包页面地址。npm 官方仓库（registry.npmjs.org /
// registry.npmjs.com）映射 npmjs.com 包页（作用域包直接拼接不做转码）；其他仓库按仓库地址
// 去尾斜杠拼包名。
function f_npmPackageUrlOf(registry, name) {
  const reg = String(registry || '').trim().replace(/\/+$/, '');
  if (!reg || !name) return null;
  if (/^https?:\/\/registry\.npmjs\.(?:org|com)(?:\/|$)/i.test(reg)) return `https://www.npmjs.com/package/${name}`;
  return `${reg}/${name}`;
}
// REQ-20261214-013：npm 上传成功（步骤说明为 包名@版本号）的 publish 步收尾——说明文字不变，
// 另以 links 恰一条（包名@版本 → 包页面地址）随运行记录落盘。
function f_stepNpmPublished(dataDir, id, npm) {
  const label = `${npm.name}@${npm.version}`;
  const url = f_npmPackageUrlOf(npm.registry, npm.name);
  f_stepDone(dataDir, id, 'publish', label);
  if (url) f_stepPatch(dataDir, id, 'publish', { links: [{ label, url }] });
}
// 第⑪步：推送 dev、main 与版本标签（SPEC-21）：三者一起推到远端，之后可以在任何机器上基于
// 标签重新打包。
async function f_pushStep(dataDir, root, run) {
  let hasOrigin = false;
  try { hasOrigin = f_git(root, 'remote').split('\n').map((s) => s.trim()).includes('origin'); }
  catch (e) { throw new i_AtbError(`推送失败：项目没有可用的 origin 远端（${e.message}）`); }
  if (!hasOrigin) throw new i_AtbError('推送失败：项目没有名为 origin 的远端，请先添加 origin');
  const dev = await f_pushBranch(root, 'dev');
  const mainBranch = f_mainBranchOf(root);
  const main = await f_pushBranch(root, mainBranch);
  await f_git(root, 'push', 'origin', `v${run.version}`);
  // REQ-20261214-013：推送成功后按 origin 地址推导 dev / 主分支 / 版本标签的网页地址，以
  // links 随运行记录落盘（原说明文字不变，链接是新增信息不是替换）；无法映射网页时降级——
  // 说明文字附上 origin 原始地址、不带 links，发布不受影响。
  const detail = `dev（${dev.detail}）、${mainBranch}（${main.detail}）与 v${run.version} 已推送到 origin`;
  const origin = f_originWebBaseOf(root);
  if (!origin.base) {
    f_stepDone(dataDir, run.id, 'push', origin.raw ? `${detail}（origin：${origin.raw}）` : detail);
    return;
  }
  f_stepDone(dataDir, run.id, 'push', detail);
  f_stepPatch(dataDir, run.id, 'push', { links: [
    { label: 'dev', url: `${origin.base}/tree/dev` },
    { label: mainBranch, url: `${origin.base}/tree/${mainBranch}` },
    { label: `v${run.version}`, url: `${origin.base}/tree/v${run.version}` },
  ] });
}
// 私有：提交是否已包含于发布标签（git merge-base --is-ancestor 退出码 0 即可达）。命令失败、
// 标签缺失或 hash 非法一律按不可达——安全侧不把没随本版本发出的条目算进来（与 git-flow
// 已合入判定的失败口径一致）。
function f_commitOnReleaseTag(root, hash, tag) {
  const h = String(hash || '').trim().toLowerCase();
  if (!/^[0-9a-f]{4,40}$/.test(h)) return false;
  const r = liteChildProcess.spawnSync('git', ['merge-base', '--is-ancestor', h, String(tag)], { cwd: root, encoding: 'utf8', timeout: 180000, maxBuffer: 8 * 1024 * 1024 });
  return r.status === 0;
}
// BUG-20261218-020 私有：发布落账那一刻的「有效范围」解析，items.json 固化与条目自动完成
// 消费同一份结果（落账不再沿用创建时的两份旧清单：运行冻结快照 frozen.items 与版本计划
// 创建时清单 version.items 都取自计划 / 运行创建时点，之后才合入的条目会被漏掉）：
//   有效范围 = 计划清单内已合入形态的条目 ∪ 计划外但提交在发布标签上的已合入条目。
// - 计划集合：版本计划创建时清单 version.items 里，发布成功那一刻看板处于「已合入形态」
//   （状态 merged，或 REQ-20261215-003 上线前的存量旧形态：开发中且已上报——与 i_mergedScope
//   的形态判定一致）的都补记。这一集合不做提交核对：无关联提交的条目、提交已包含于上一
//   版本标签的条目都算（人工 q1 确认口径，不留独立补账）。条目行优先取落账重算的
//   i_mergedScope 行（标题与关联提交最新），取不到（如无关联提交的条目进不了 i_mergedScope）
//   回退计划行自带 commits。
// - 计划外集合：按 i_mergedScope 在落账那一刻重算当前已合入范围，去掉计划清单内条目后，
//   再过滤「关联提交全部在发布标签 v<版本号> 上（merge-base --is-ancestor 可达）」——打标签
//   之后才合入 dev、实际没随本版本发出的在途条目不混入；无关联提交或核对不通过的按没随
//   版本发出处理（安全侧不静默放行）。
function f_effectiveReleaseScope(dataDir, root, run) {
  const version = i_readVersion(dataDir, run.bldId);
  const planItems = Array.isArray(version.items) ? version.items : [];
  const planIds = new Set(planItems.map((it) => String(it?.itemId || '')).filter(Boolean));
  const scope = i_mergedScope(dataDir, root);
  const scopeById = new Map(scope.map((row) => [String(row?.itemId || ''), row]));
  const board = new Map(i_listItems(dataDir).map((it) => [it.id, it]));
  const tag = `v${run.version}`;
  const mergedForm = (st) => !!st && (st.status === 'merged' || (st.status === 'in-progress' && st.agentCompletedAt));
  const out = [];
  for (const it of planItems) {
    const id = String(it?.itemId || ''); if (!id) continue;
    const st = board.get(id);
    if (!mergedForm(st)) continue;
    out.push(scopeById.get(id) || { itemId: id, title: st.title || it.title || '', commits: (Array.isArray(it.commits) ? it.commits : []).filter(Boolean) });
  }
  for (const row of scope) {
    const id = String(row?.itemId || '');
    if (!id || planIds.has(id)) continue;
    const commits = (Array.isArray(row.commits) ? row.commits : []).map(String).filter(Boolean);
    if (!commits.length || !commits.every((h) => f_commitOnReleaseTag(root, h, tag))) continue;
    out.push(row);
  }
  return out;
}
// 私有：范围固化（SPEC-03 / SPEC-24）：发布成功时把落账重算的有效范围写到版本计划目录
// items.json，此后已发布版本的条目清单一直读这个文件（BUG-20261218-020：固化内容是发布
// 成功那一刻的有效范围，不再沿用运行创建时冻结的 frozen.items；冻结快照只随运行记录留痕）。
function f_writeItemsJson(dataDir, run, scope) {
  const dir = path.join(dataDir, 'runtime', 'builds', 'versions', String(run.bldId || ''));
  fs.mkdirSync(dir, { recursive: true });
  const items = Array.isArray(scope) ? scope : [];
  fs.writeFileSync(path.join(dir, 'items.json'), `${JSON.stringify({ version: run.version, fixedAt: new Date().toISOString(), items }, null, 2)}\n`);
}
// 第⑫步：版本计划置为已发布（SPEC-21）：确认落账即正式发布（发布时间取这一步时点）；按
// 落账重算的有效范围固化 items.json；发布成功那一刻自动完成有效范围内仍处已合入的条目
//（失败不回退已发布）。
function f_releasedStep(dataDir, root, run) {
  try { i_recordReleaseConfirm(dataDir, run.bldId, { runId: run.id }); }
  catch (e) { throw Object.assign(new i_AtbError(`发布确认落账失败：${e.message}`), { kind: 'released' }); }
  let scope = [];
  try { scope = f_effectiveReleaseScope(dataDir, root, run); }
  catch (e) { throw Object.assign(new i_AtbError(`发布范围解析失败：${e.message}`), { kind: 'released' }); }
  try { f_writeItemsJson(dataDir, run, scope); }
  catch (e) { throw Object.assign(new i_AtbError(`发布范围固化 items.json 失败：${e.message}`), { kind: 'released' }); }
  f_stepDone(dataDir, run.id, 'released', `版本计划 ${run.bldId} 已置为已发布（v${run.version}）；范围已固化 items.json`);
  // REQ-20261210-003（SC-3）：条目随发布自动完成（系统专用通路，尽力而为）；与 items.json
  // 消费同一份有效范围，不各算各的（BUG-20261218-020）。
  f_autoCompleteVersionItems(dataDir, i_readRun(dataDir, run.id), scope);
}
// 私有：单条目的「随发布自动完成」逐条分支（发布时与补做共用同一份口径，避免复制分叉）：
// 已合入（merged）条目经 i_completeItemOnRelease 置为已完成（返回无 reason 的行）；已完成
// 条目幂等跳过；非已合入条目（含存量旧形态）与看板缺失条目跳过、不流转不阻塞；完成被拒
//（残留防呆、待人工决策等）按保守口径跳过并把报错原文（≤300 字）记入跳过原因。
// 返回 { itemId, reason? }——reason 缺省即完成。
function f_completeItemRow(dataDir, run, id, st) {
  if (!st) return { itemId: id, reason: '条目不在看板中（存量版本计划兼容），跳过' };
  if (st.status === 'done') return { itemId: id, reason: '已是已完成，幂等跳过' };
  // REQ-20261215-003（SPEC-07）起自动完成只认「已合入（merged）」条目；其余状态与看板缺失
  // 条目一律跳过、不流转不阻塞，结果里写明「当前状态 X（非已合入），不流转」。
  if (st.status !== 'merged') return { itemId: id, reason: `当前状态 ${st.status || '未知'}（非已合入），不流转` };
  try {
    i_completeItemOnRelease(dataDir, id, { by: 'release', note: `发布成功自动完成（版本 ${run.bldId} v${run.version}）` });
    return { itemId: id };
  } catch (e) {
    console.warn(`发布自动完成跳过 ${id}：${e.message}`);
    return { itemId: id, reason: String(e.message || e).slice(0, 300) };
  }
}
// REQ-20261210-003（SC-3）：发布成功那一刻的条目自动完成（系统专用通路，尽力而为）。
// 遍历调用方传入的有效范围（f_effectiveReleaseScope 解析结果；BUG-20261218-020 起不再遍历
// 版本计划创建时清单），逐条分支走与补做共用的 f_completeItemRow；结果汇总进运行记录 autoDone。
function f_autoCompleteVersionItems(dataDir, run, scope) {
  const results = { at: new Date().toISOString(), completed: [], skipped: [] };
  try {
    const board = new Map(i_listItems(dataDir).map((it) => [it.id, it]));
    for (const it of Array.isArray(scope) ? scope : []) {
      const id = String(it?.itemId || ''); if (!id) continue;
      const row = f_completeItemRow(dataDir, run, id, board.get(id));
      if (row.reason) results.skipped.push(row);
      else results.completed.push(row.itemId);
    }
  } catch (e) {
    results.error = String(e.message || e).slice(0, 300);
    console.warn(`发布自动完成处理有效范围失败（发布成功事实不变）：${e.message}`);
  }
  try { i_updateRun(dataDir, run.id, r => { r.autoDone = results; }); }
  catch (e) { console.warn(`发布自动完成结果写回失败（不影响条目状态）：${e.message}`); }
  return results;
}
// BUG-20261221-005：已发布版本「发布自动完成被跳过条目」的补做完成（发布页「补做完成」按钮
// 的后端通路）。只消费发布成功时固化的 items.json（不按当前落账重算范围——固化范围外后来才
// 合入的条目不会被误完成），逐条与发布自动完成共用 f_completeItemRow 口径：已合入且无残留才
// 置为已完成，其余保守跳过并留原因。全程只写条目状态文件与运行记录，不执行任何 git / npm
// 动作（补做不是发布重放）；补做结果写运行记录新字段 autoDoneRedo，原发布时的 autoDone
// 跳过记录保持不变（原始跳过是发布当时的事实留痕，补做是之后的新事实，两笔都留）。
export function i_completeSkippedItems(dataDir, root, id) {
  const run = i_readRun(dataDir, id);
  if (run.status !== 'succeeded') {
    throw new i_AtbError(`只有发布成功的运行才能补做完成（当前状态 ${run.status || '未知'}）`);
  }
  const itemsFile = path.join(dataDir, 'runtime', 'builds', 'versions', String(run.bldId || ''), 'items.json');
  let fixed;
  try { fixed = JSON.parse(fs.readFileSync(itemsFile, 'utf8')); }
  catch { throw new i_AtbError('发布范围固化清单缺失，无法补做完成'); }
  if (!Array.isArray(fixed?.items) || !fixed.items.length) {
    throw new i_AtbError('发布范围固化清单缺失，无法补做完成');
  }
  const board = new Map(i_listItems(dataDir).map((it) => [it.id, it]));
  const results = { at: new Date().toISOString(), completed: [], skipped: [] };
  for (const it of fixed.items) {
    const itemId = String(it?.itemId || ''); if (!itemId) continue;
    const row = f_completeItemRow(dataDir, run, itemId, board.get(itemId));
    if (row.reason) results.skipped.push(row);
    else results.completed.push(row.itemId);
  }
  return i_updateRun(dataDir, id, (r) => { r.autoDoneRedo = results; });
}
// REQ-20260929-004 上架目标解析：可注入 releaseTarget（测试用）；生产按「有效上架目标」读取
//（BUG-20261219-004：npm 发布配置有效时为 npm，否则回落存量映射与缺省 none——与设置页查询
// 同口径，见 i_effectiveReleaseTargetOf）。
const f_resolveTargetOf = (root, releaseTarget) => {
  if (releaseTarget != null) return releaseTarget === 'app-store' ? 'app-store' : releaseTarget === 'npm' ? 'npm' : 'none';
  return i_effectiveReleaseTargetOf(root);
};
// 第⑬步：发布到上架目标（SPEC-21）：上传通道由栈目录 release-info.target() 选择（REQ-20261218-007，
// JS / TS 为 npm）；目标判定按「有效上架目标」（BUG-20261219-004：npm 发布配置有效即进入上传，
// 未保存 releaseTargets 映射不再跳过——与设置页查询同口径；App Store「按本地版本包完成」分支
// 不动，分析轮人工作答 q2），未配置 npm 的项目按存量映射与缺省行为跳过（EXPECT-03 口径不变），
// 未配置 npm 仓库按跳过展示；App Store 适配随对应项目另行验证，本仓库口径按本地版本包完成。
async function f_publishStep(dataDir, root, run, { retryNpm = false } = {}) {
  // SPEC-05 防御分支：流程开始前拦阻已确保 target() 在已实现通道集合内，这里兜住目标不在
  // 集合内的形态——发布不算完成，不显示为发布成功（内置 js / ts 的 target() 恒为 npm，不可达）。
  const stackTarget = f_releaseStackOf(root)?.['release-info']?.target() || null;
  if (stackTarget && !f_UPLOAD_TARGETS.includes(stackTarget)) throw new i_AtbError('该上架目标暂不支持上传');
  const target = f_resolveTargetOf(root, null);
  if (target !== 'npm') {
    f_stepSkipped(dataDir, run.id, 'publish', target === 'app-store' ? '上架目标为 App Store：随对应 Apple 项目验证，本仓库按本地版本包口径完成' : '未配置上架目标（npm / App Store），跳过发布');
    return;
  }
  if (!run.npm?.registry) { f_stepSkipped(dataDir, run.id, 'publish', '未配置 npm 仓库（package.json 缺 publishConfig.registry），按本地版本包完成，不上传'); return; }
  await f_publishNpmStep(dataDir, root, run.id, { precheck: retryNpm });
}
/* ---------- 运行创建与启动 ---------- */
// 私有：冻结输入收敛为本地只读 refs：mainBranch / mainSha / devSha / version。
async function f_inputs(root, run) {
  const mainBranch = f_mainBranchOf(root);
  return { mainBranch, mainSha: await f_git(root, 'rev-parse', `refs/heads/${mainBranch}`), devSha: await f_git(root, 'rev-parse', 'refs/heads/dev'), version: run.version };
}
// 从版本计划创建发布运行（新口径，SPEC-19 / SPEC-20）：计划中（draft）即可发起，不再要求
// 预检与二次确认；范围冻结为当前已合入条目（未发布版本的范围自动确定，SPEC-03）。
export async function i_create(dataDir, root, bld, version) {
  if (i_isReleased(bld, dataDir)) throw new i_AtbError('该版本计划已发布，不可重复发布（如需调整请新建版本）');
  const release = String(version || bld?.version || '').trim();
  if (!release) throw new i_AtbError('版本计划没有版本号，无法创建发布');
  const items = i_mergedScope(dataDir, root);
  const seed = { productId: path.basename(root), bldId: bld.id, bldName: bld.name || '', version: release };
  const current = await f_inputs(root, seed);
  return i_createRun(dataDir, { ...seed, frozen: { ...current, items } });
}
function f_assertIdle(dataDir, id) {
  if (active.has(`${dataDir}:${id}`) || i_listRuns(dataDir).some(r => r.id !== id && ['running', 'prechecking'].includes(r.status))) throw new i_AtbError('项目已有活动发布，请等待结束');
}
// BUG-20260928-015 确认锁回退：发布运行以失败 / 取消终态收尾时调用（取消 ≠ 发布成功）。
const f_rollbackConfirm = (dataDir, run) => { if (run?.bldId) { try { i_rollbackReleaseConfirm(dataDir, run.bldId, { runId: run.id }); } catch (e) { console.error(`确认锁回退失败（不阻断发布收尾）：${e.message}`); } } };
// 一键发布（SPEC-20）：点「发布」直接开始执行动作清单，不再有预检令牌与二次确认。十三步
// 串行执行，前一步成功才做下一步；任一步失败即停，运行以失败收尾、后面的步骤保持未执行
//（SPEC-22）；重试时已成功 / 已跳过的步骤直接越过，从失败的那一步继续。
export async function i_start(dataDir, root, id) {
  f_assertIdle(dataDir, id); const run0 = i_readRun(dataDir, id);
  if (!['draft', 'failed', 'canceled'].includes(run0.status)) throw new i_AtbError('当前状态不可发布');
  // REQ-20261127-003：结果待核对的运行必须先查询仓库定论——确认前不再次提交。
  if (run0.npmPending) throw new i_AtbError('npm 发布结果待核对：请先查询仓库确认版本状态，确认前不会再次提交');
  const retryNpm = (Array.isArray(run0.steps) ? run0.steps : []).find((s) => s.key === 'publish')?.status === 'failed';
  // await 后重新抢占，防两个同时通过的启动重复执行。
  f_assertIdle(dataDir, id); const key = `${dataDir}:${id}`; active.set(key, true);
  try {
    const mainBranch = f_mainBranchOf(root);
    // npm 打包信息按当前 dev 清单装配（无清单为 null：打包与上架步按跳过展示）；
    // 重试时保留上一次已打好的 main 产物路径（文件仍在才算）。
    const npmInfo = f_npmInfoOf(root, run0.version);
    i_updateRun(dataDir, id, r => {
      r.status = 'running'; r.cancelRequested = false; r.error = null; r.mainTest = null;
      if (npmInfo) r.npm = { ...(r.npm?.tarball ? { tarball: r.npm.tarball } : {}), ...npmInfo };
      else delete r.npm;
      const labels = f_STEP_LABELS(mainBranch);
      // BUG-20261219-006：第⑬步名称按「有效上架目标」接线（其余十二步保持纯清单原文案）；
      // 文案在运行开始时定格写进运行记录，历史运行不改写、运行中配置变更不回填。
      labels.publish = f_publishLabelOf(root);
      r.steps = f_STEP_KEYS.map((k) => {
        const prev = Array.isArray(r.steps) ? r.steps.find(s => s.key === k) : null;
        return prev && ['done', 'skipped'].includes(prev.status) ? prev : { key: k, label: labels[k], status: 'pending', detail: null, error: null, at: null };
      });
    });
    // REQ-20261218-007 SPEC-04 / SPEC-05：开始前拦阻——动作清单已重置、第①步未执行：全部
    // 命中栈都没有 release-info → 「当前技术栈未配置发布，无法发布」；release-info.target()
    // 不在已实现上传通道集合 → 「该上架目标暂不支持上传」。两条路径一步都不执行，运行直接
    // 失败并回退确认锁（第⑫步不落账、版本计划不置为已发布、条目不自动完成）。
    const releaseStack = f_releaseStackOf(root);
    if (!releaseStack) return f_failBeforeSteps(dataDir, id, '当前技术栈未配置发布，无法发布');
    if (!f_UPLOAD_TARGETS.includes(releaseStack['release-info'].target())) return f_failBeforeSteps(dataDir, id, '该上架目标暂不支持上传');
    let run = i_readRun(dataDir, id);
    for (const stepKey of f_STEP_KEYS) {
      const step = run.steps.find((s) => s.key === stepKey);
      // 重试：已成功 / 已跳过的步骤直接越过；越过「版本计划置为已发布」时补做条目自动完成。
      if (['done', 'skipped'].includes(step.status)) {
        if (stepKey === 'released' && run.bldId) {
          // BUG-20261218-020：重试补做的自动完成与正常落账同口径——此刻重算有效范围再消费，
          // 不沿用创建时清单；解析失败按空范围处理（发布成功事实不变，留警告）。
          let scope = [];
          try { scope = f_effectiveReleaseScope(dataDir, root, run); }
          catch (e) { console.warn(`重试越过已发布步：有效范围解析失败（发布成功事实不变）：${e.message}`); }
          f_autoCompleteVersionItems(dataDir, run, scope);
        }
        continue;
      }
      f_stepRunning(dataDir, id, stepKey);
      try {
        if (stepKey === 'version-check') f_stepDone(dataDir, id, stepKey, f_versionCheckStep(root, run));
        else if (stepKey === 'deps-check') f_stepDone(dataDir, id, stepKey, await f_depsCheckStep(root));
        else if (stepKey === 'remote-version') f_stepDone(dataDir, id, stepKey, await f_remoteVersionStep(root, run));
        else if (stepKey === 'dev-clean') f_stepDone(dataDir, id, stepKey, f_devCleanStep(dataDir, root));
        else if (stepKey === 'dev-test') await f_devTestStep(dataDir, root, run);
        else if (stepKey === 'dev-pack') await f_devPackStep(dataDir, root, run);
        else if (stepKey === 'merge') await f_mergeStep(dataDir, root, run);
        else if (stepKey === 'main-test') await f_mainTestStep(dataDir, root, run);
        else if (stepKey === 'main-pack') await f_mainPackStep(dataDir, root, run);
        else if (stepKey === 'tag') await f_tagStep(dataDir, root, run);
        else if (stepKey === 'push') await f_pushStep(dataDir, root, run);
        else if (stepKey === 'released') f_releasedStep(dataDir, root, run);
        else if (stepKey === 'publish') await f_publishStep(dataDir, root, run, { retryNpm });
        run = i_readRun(dataDir, id);
      } catch (e) {
        // publish 步的 EOTP / 凭证失效 / 对账路径已自行落账步骤状态（otpRequired / authRequired
        // 标记等），这里只收运行终态；凭证失效的完整原始 stderr 随运行错误留痕（BUG-20261210-004 口径）。
        const selfMarked = ['eotp', 'npm-auth'].includes(String(e?.kind || ''));
        if (!selfMarked) f_stepFailed(dataDir, id, stepKey, e.message);
        const failed = f_failRun(dataDir, id, e, { ...(e?.kind ? { kind: e.kind } : {}), ...(e?.stderr ? { stderr: e.stderr } : {}) });
        f_rollbackConfirm(dataDir, failed);
        return { run: failed };
      }
    }
    // 全部动作完成：终态 succeeded（发布成功；已发布不可逆，后续不再开放版本写入）。
    // BUG-20261220-006：npm 上传后的仓库核对可能在步内把运行收尾为失败 / 已取消（等待生效超时、
    // 校验值不一致、等待期间取消）——已是终态就不再改写为成功。
    const current = i_readRun(dataDir, id);
    if (current.status !== 'running') return { run: current };
    const fin = i_updateRun(dataDir, id, r => { r.status = 'succeeded'; });
    return { run: fin };
  } finally { active.delete(key); }
}
export function i_cancel(dataDir, id) {
  // 网页验证等待中的取消：终止 npm 进程（进程收到 SIGTERM 结束）、运行直接置为已取消；
  // 已发布的版本不回退（released 步已完成时确认回退为无操作），可从面板重新发起。
  const web = f_webAuths.get(id);
  if (web) {
    try { web.child.kill('SIGTERM'); } catch (e) { console.warn(`终止网页验证进程失败（继续取消流程）：${e.message}`); }
    const run = i_updateRun(dataDir, id, r => { if (r.status === 'running') r.status = 'canceled'; });
    f_stepFailed(dataDir, id, 'publish', '网页验证已取消');
    f_rollbackConfirm(dataDir, run);
    return i_readRun(dataDir, id);
  }
  const run = i_updateRun(dataDir, id, r => { if (['running'].includes(r.status)) r.cancelRequested = true; else if (r.status !== 'succeeded') r.status = 'canceled'; });
  if (run.status === 'canceled') f_rollbackConfirm(dataDir, run);
  return run;
}
// 服务中断恢复：动作清单里「进行中」的那一步记为失败（不残留假结果）；已置为已发布而 npm
// 结果不明的运行保留已发布（确认锁不回退）；dev / main 全量测试中断时清理隔离目录。
export function i_recover(dataDir, root) {
  for (const r of i_listRuns(dataDir)) {
    if (!['running'].includes(r.status) || active.has(`${dataDir}:${r.id}`)) continue;
    i_updateRun(dataDir, r.id, x => {
      x.status = 'failed';
      for (const s of x.steps || []) if (s.status === 'running') { s.status = 'failed'; s.error = '服务中断，这一步没有完成'; s.at = new Date().toISOString(); }
      if (x.mainTest?.phase === 'testing') {
        x.mainTest = { ...x.mainTest, status: 'interrupted', phase: 'done' };
        x.error = { message: '服务重启，全量测试中断，请重新发布', kind: 'main-test-interrupted' };
        if (x.mainTest.worktree) {
          try { i_removeWorktree(root, x.mainTest.worktree); } catch (e) { console.warn(`服务重启后清理全量测试隔离目录失败（不阻断恢复）：${e.message}`); }
        }
      } else if (r.npm?.registry && (x.steps || []).some((s) => s.key === 'publish' && s.status === 'failed')) {
        x.npmPending = true;
        x.error = { message: 'npm 发布结果待核对：服务中断导致上传结果不明，请查询仓库确认版本状态' };
      } else {
        x.error = { message: '服务中断，请重新点「发布」重试（已成功的步骤不重做）' };
      }
    });
    f_rollbackConfirm(dataDir, r);
  }
}
export async function i_openDirectory(dataDir, id, target, { platform = process.platform, open = p => exec('/usr/bin/open', ['-a', 'Finder', p]) } = {}) {
  // 目录查看仅对存量旧运行有意义（新发布不产生目录数据），保留既有读取。
  const info = i_directoryInfo(i_readRun(dataDir, id), target);
  if (!info.available) throw new i_AtbError(info.reason);
  if (platform !== 'darwin') throw new i_AtbError('Finder 仅在 macOS 本机可用');
  await open(info.path); return { message: '已请求 Finder 打开' };
}
