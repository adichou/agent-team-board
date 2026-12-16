// REQ-20261007-001 项目开发与测试规范文档 —— 生成 / 同步 / 读取（docs/testing-policy.md + AGENTS.md 托管区块）。
// 设计口径（design.md「项目规范生成、同步与 AI 读取」/ README DOC-01～05）：
//   - 规范必须落到被管理项目版本管理文档；AGENTS.md 只维护托管区块，人工内容逐字保留
//   - 非系统同名文件、被人工编辑/损坏的托管区块判冲突，原文不动、不报成功
//   - 原子替换单文件；第二目标失败时恢复第一目标（新建删除 / 替换还原）
//   - 内容确定性输出（无时间戳），重复保存幂等；关闭选项明确为关闭，不残留强制规则
//   - 依赖描述用可迁移标识（库名@版本），本机路径仅作为本地解析信息
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import crypto from 'node:crypto';

const f_POLICY_DOC_REL = 'docs/testing-policy.md';
const f_AGENTS_REL = 'AGENTS.md';
const f_BLOCK_START = '<!-- agent-team-board:testing-policy:start -->';
const f_BLOCK_END = '<!-- agent-team-board:testing-policy:end -->';
const DOC_MARKER_RE = /<!-- agent-team-board:testing-policy[ ].*-->/;
const VERSION_RE = /version=([0-9a-f]+)/;
const HASH_LINE_RE = /^<!-- body-sha256=([0-9a-f]+) -->$/;

const f_onOff = (b) => (b ? '开启' : '关闭');

// 规范版本：由两组配置派生（sha256 前 12 位；配置变化即版本漂移）。
// eslint 设置分区随 REQ-20261031-001 代码规范去配置化下线，不再参与版本派生。
function f_policyVersion(settings) {
  const q = settings?.quality || { enforceChangedBranch100: false };
  const d = settings?.developmentTesting || null;
  return crypto.createHash('sha256').update(JSON.stringify({ quality: q, developmentTesting: d })).digest('hex').slice(0, 12);
}

// 生成规范文档正文（纯函数、确定性输出）。
function f_buildTestingPolicyDoc(settings, meta = {}) {
  const version = f_policyVersion(settings);
  const dt = settings?.developmentTesting || {};
  const sub = !!(dt.subcutaneousTdd && dt.subcutaneousTdd.enabled === true);
  const meit = dt.meit || {};
  const meitOn = meit.enabled === true;
  const lib = meit.library || { name: 'litenvi-node', source: 'local', location: '', revision: '' };
  const quality = !!(settings?.quality && settings.quality.enforceChangedBranch100 === true);
  const commands = Array.isArray(meta.testCommands) && meta.testCommands.length ? meta.testCommands : ['npm test'];
  const lines = [];
  lines.push(`<!-- agent-team-board:testing-policy schema=1 version=${version} -->`);
  lines.push('# 开发与测试规范（agent-team-board 托管）');
  lines.push('');
  lines.push(`- 规范版本：${version}（由当前项目设置派生；AI 分析 / 开发任务启动前须核对本版本一致）`);
  lines.push(`- 单例 / 全量测试命令：${commands.join('；')}`);
  lines.push('');
  lines.push('## 三个独立开关（默认关闭，互不联动）');
  lines.push('');
  lines.push(`- 皮下测试驱动开发（Subcutaneous TDD）：${f_onOff(sub)}`);
  if (sub) {
    lines.push('  - 新增代码采用 View–Action 分层：View 只做界面组装 / DOM / 事件 / 输入采集与显示适配；业务规则、业务状态、校验、默认值、资格与请求编排收归 Action');
    lines.push('  - 业务用例直接调用生产 Action 公开方法（先红后绿再重构）；展示与接线用例调用 View 方法与组件替身；不要求拆分存量 View 文件');
    lines.push('  - 需求 / Bug 分析须在 README 列 Action 方法计划（编号、位置、变更类型、输入输出副作用、用例关联）');
  }
  lines.push(`- 模拟环境（MEIT）：${f_onOff(meitOn)}（首期仅 Node.js 应用）`);
  if (meitOn) {
    lines.push(`  - Mock 库：${lib.name}（来源 ${lib.source === 'github' ? 'GitHub 仓库' : '本地路径'}，版本 ${lib.revision || '未解析'}）`);
    lines.push(`  - 依赖标识：${lib.name}@${lib.revision || 'unresolved'}（可迁移标识；本机绝对路径仅作本地解析信息）`);
    lines.push('  - 所有新增测试用例（纯函数 / Action / 服务端 / CLI / View 接线）在所选库的模拟环境中运行；环境副作用与故障（延迟、断连、错误、取消、超时、竞态）均受控注入，零真实网络请求');
    lines.push('  - 每例环境独立，结束释放服务、任务、计时器和监听器；违规尝试被捕获仍判失败');
    lines.push('  - 存量用例不自动迁移，未迁移范围单独列明；迁移须走单独授权的新基线');
  }
  lines.push(`- 项目分支覆盖率 100% 门槛：${f_onOff(quality)}`);
  if (quality) {
    lines.push('  - 新增及修改函数的全部分支须覆盖（新增文件核验全部函数）；无分支函数标注 N/A 并核验执行');
    lines.push('  - 门禁按 covered === total 实际计数判定，不按四舍五入显示值；报告缺失 / 过期 / 未知时拒绝完成');
  }
  lines.push('');
  lines.push('## 测试运行器：TypeScript 用例（.ts，REQ-20261216-009）');
  lines.push('');
  lines.push('- 发现范围：项目约定测试目录 scripts/tests/ 与任务设置「测试运行器 → 测试目录」声明目录下的 .ts 测试文件；具名 test()/it() 用例可用 code-ref-js 引用块登记、在看板定位展示与运行。测试目录只决定发现范围，不改变运行器选择');
  lines.push('- 运行器默认推断：项目清单（package.json 的 dependencies 或 devDependencies）声明 tsx 时，.ts 用例按 `node --import tsx --test` 执行（单条运行带 --test-name-pattern 精确匹配，执行目录为项目根）');
  lines.push('- 显式配置：任务设置「测试运行器」分区的「TypeScript 测试命令」字段（testing.tsTestCommand，如 `node --import tsx --test`）优先于清单推断；留空保存即清除声明、跟随推断');
  lines.push('- 缺 tsx 的排查：显式声明与清单推断都不可用时，.ts 用例按「无法运行」处理——单条运行明确报错、关联复验与确认复验据实记录失败原因（都点名 tsx 与受影响文件，不执行命令，看板不代项目安装依赖）。排查步骤：核对 package.json 是否声明 tsx（dependencies / devDependencies）；未声明时在项目内自行安装（如 npm install tsx --save-dev），或在任务设置显式声明可用的 TypeScript 测试命令');
  lines.push('- 全量与按文件的区别：全量 npm test 按项目 scripts.test 脚本原样执行（依赖项目自带工具链）；看板按文件执行只针对登记用例（单条运行精确选中一条用例，关联复验 / 确认复验按文件分组），命令形态见上');
  lines.push('- 实际支持范围（如实记录）：单条运行支持 .ts 具名用例；关联复验（合回前验证 / 合回后复验 / 失败重跑）与确认复验支持 .ts；覆盖率报告暂不支持 .ts 用例的运行与统计');
  lines.push('- 技术栈接入指南（如何接入一门新语言）对 TypeScript 的执行链路衔接本节与 REQ-20261216-009');
  lines.push('');
  lines.push('## 始终有效的既有规则（不随开关解除）');
  lines.push('');
  lines.push('- 测试冻结与全量测试通过门禁持续执行；本项目更严格的人工规则继续有效');
  lines.push('- 本文档由 agent-team-board 在保存设置时同步；人工编辑托管区块会判冲突，不会静默覆盖');
  return lines.join('\n') + '\n';
}

// 生成 AGENTS.md 托管区块（含 body 哈希防人工篡改行）。
function f_buildAgentsManagedBlock(settings, meta = {}) {
  const version = f_policyVersion(settings);
  const dt = settings?.developmentTesting || {};
  const sub = !!(dt.subcutaneousTdd && dt.subcutaneousTdd.enabled === true);
  const meit = dt.meit || {};
  const meitOn = meit.enabled === true;
  const lib = meit.library || { name: 'litenvi-node', revision: '' };
  const quality = !!(settings?.quality && settings.quality.enforceChangedBranch100 === true);
  const body = [
    `## 开发与测试规范（agent-team-board 托管，详细规范见 ${f_POLICY_DOC_REL}）`,
    `- 皮下测试驱动开发（Subcutaneous TDD）：${f_onOff(sub)}`,
    `- 模拟环境（MEIT）：${f_onOff(meitOn)}${meitOn ? `（${lib.name}@${lib.revision || 'unresolved'}）` : ''}`,
    `- 项目分支覆盖率 100% 门槛：${f_onOff(quality)}`,
    `- AI 分析 / AI 开发（单项与批量）启动前读取 ${f_POLICY_DOC_REL} 并核对规范版本 version=${version}；不一致时拒绝以过期规范启动`,
  ];
  const hash = crypto.createHash('sha256').update(body.join('\n')).digest('hex');
  return [f_BLOCK_START, `<!-- version=${version} -->`, ...body, `<!-- body-sha256=${hash} -->`, f_BLOCK_END].join('\n');
}

// 原子写文本（临时文件 + rename，同目录）。
function f_writeTextAtomic(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, content);
  fs.renameSync(tmp, file);
}

function f_extractBlock(text) {
  const i_start = text.indexOf(f_BLOCK_START);
  if (i_start === -1) return null;
  const end = text.indexOf(f_BLOCK_END, i_start);
  if (end === -1) return null;
  return text.slice(i_start, end + f_BLOCK_END.length);
}

// 托管区块完好性：body 哈希行与实际内容一致（哈希口径不含版本行与哈希行自身；被人工编辑即判不完整）。
function f_blockIntact(block) {
  const inner = block.slice(f_BLOCK_START.length, block.length - f_BLOCK_END.length).replace(/^\n/, '').replace(/\n$/, '');
  const lines = inner.split('\n');
  const hashLine = lines.find((l) => HASH_LINE_RE.test(l));
  if (!hashLine) return false;
  const recorded = HASH_LINE_RE.exec(hashLine)[1];
  const body = lines.filter((l) => l !== hashLine && !/^<!-- version=[0-9a-f]+ -->$/.test(l)).join('\n');
  return crypto.createHash('sha256').update(body).digest('hex') === recorded;
}



// 同步规范到被管理项目：返回 { status, doc: {status, path, reason?/error?}, agents: {…} }。
// status：synced（两目标一致落盘）/ conflict（人工内容冲突，不写任何目标）/ failed（写入失败，已回滚或记录）。
// eslint 规则段随 REQ-20261031-001 代码规范去配置化下线：规范文档不再枚举 ESLint 规则，
// 规则以项目 eslint.config.mjs 接线为准。
export function i_syncTestingPolicy(projectRoot, settings, meta = {}) {
  const docDesired = f_buildTestingPolicyDoc(settings, meta);
  const blockDesired = f_buildAgentsManagedBlock(settings, meta);
  const docPath = path.join(projectRoot, f_POLICY_DOC_REL);
  const agentsPath = path.join(projectRoot, f_AGENTS_REL);
  let docOriginal = null;
  let agentsOriginal = null;
  try { docOriginal = fs.readFileSync(docPath, 'utf8'); } catch { docOriginal = null; } // 规范文档不存在：按 null 走下方 create 计划
  try { agentsOriginal = fs.readFileSync(agentsPath, 'utf8'); } catch { agentsOriginal = null; } // AGENTS.md 不存在：按 null 走下方 create 计划

  // 目标一：docs/testing-policy.md —— 非系统同名文件判冲突
  let docPlan;
  if (docOriginal === null) docPlan = 'create';
  else if (DOC_MARKER_RE.test(docOriginal)) docPlan = docOriginal === docDesired ? 'keep' : 'replace';
  else docPlan = 'conflict';

  // 目标二：AGENTS.md —— 无标记追加；有标记校验完好性后替换
  let agentsPlan;
  if (agentsOriginal === null) agentsPlan = 'create';
  else if (!agentsOriginal.includes(f_BLOCK_START)) agentsPlan = 'append';
  else {
    const existing = f_extractBlock(agentsOriginal);
    if (existing === null) agentsPlan = 'conflict';
    else if (!f_blockIntact(existing)) agentsPlan = 'conflict';
    else agentsPlan = existing === blockDesired ? 'keep' : 'replace';
  }
  if (docPlan === 'conflict' || agentsPlan === 'conflict') {
    return {
      status: 'conflict',
      doc: { status: 'conflict', path: f_POLICY_DOC_REL, reason: docPlan === 'conflict' ? 'docs/testing-policy.md 已存在且非系统生成（保留原文，请人工处理）' : null },
      agents: { status: 'conflict', path: f_AGENTS_REL, reason: agentsPlan === 'conflict' ? 'AGENTS.md 托管区块缺失结束标记或被人工编辑（保留原文，请人工处理）' : null },
    };
  }

  // 目标一写入（失败即整体失败，目标二未动）
  const docStatus = { create: 'created', replace: 'replaced', keep: 'unchanged' }[docPlan];
  const agentsStatus = { create: 'created', append: 'appended', replace: 'replaced', keep: 'unchanged' }[agentsPlan];
  let docWritten = false;
  try {
    if (docPlan !== 'keep') {
      f_writeTextAtomic(docPath, docDesired);
      docWritten = true;
    }
  } catch (e) {
    return {
      status: 'failed',
      doc: { status: 'failed', path: f_POLICY_DOC_REL, error: e.message },
      agents: { status: 'skipped', path: f_AGENTS_REL },
    };
  }
  // 目标二写入（失败回滚目标一：新建删除 / 替换还原）
  try {
    if (agentsPlan === 'create') f_writeTextAtomic(agentsPath, `${blockDesired}\n`);
    else if (agentsPlan === 'append') {
      let base = agentsOriginal;
      if (!base.endsWith('\n')) base += '\n';
      f_writeTextAtomic(agentsPath, `${base}\n${blockDesired}\n`);
    } else if (agentsPlan === 'replace') {
      const existing = f_extractBlock(agentsOriginal);
      f_writeTextAtomic(agentsPath, agentsOriginal.replace(existing, blockDesired));
    }
  } catch (e) {
    const rollback = { status: docWritten ? 'rolled-back' : 'unchanged', path: f_POLICY_DOC_REL };
    try {
      if (docWritten) {
        if (docPlan === 'create') fs.rmSync(docPath, { force: true });
        else f_writeTextAtomic(docPath, docOriginal);
      }
    } catch (re) {
      rollback.status = 'rollback-failed';
      rollback.error = re.message;
    }
    return {
      status: 'failed',
      doc: rollback,
      agents: { status: 'failed', path: f_AGENTS_REL, error: e.message },
    };
  }
  return { status: 'synced', doc: { status: docStatus, path: f_POLICY_DOC_REL }, agents: { status: agentsStatus, path: f_AGENTS_REL } };
}

// 读取当前项目的规范状态（AI 入口核对版本用）。upToDateWith(settings)：文档/区块版本与配置派生版本一致。

