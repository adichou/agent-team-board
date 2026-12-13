// 项目级 litenvi 提示词策略：模式与技术栈判定只有一处，提示词只给判定结果、技术栈与技能文件路径
//（REQ-20261211-010 SPEC-04/16——策略文字移入技能的 v1/v2 与 tech/ 文件，提示词与技能不重复）。
// 是否引入以项目清单实际声明推导（REQ-20261031-001 起不再提供看板界面开关）：
// Node 看 package.json、Swift 看 Package.swift；依赖解析、安装与测试由后续 AI 任务在目标项目中执行。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { i_jsRuleInstructions } from './eslint-policy.mjs';

// 私有：从项目根的清单识别支持的技术栈，混合项目保留两个栈。
function f_detectStacks(projectRoot) {
  const stacks = [];
  if (fs.existsSync(path.join(projectRoot, 'package.json'))) stacks.push('node');
  if (fs.existsSync(path.join(projectRoot, 'Package.swift'))
    || fs.readdirSync(projectRoot).some(name => /\.(xcodeproj|xcworkspace)$/.test(name))) stacks.push('swift');
  return stacks;
}

// 私有：SwiftPM 的 Package 初始化以 name 开头，依赖可用名称、仓库地址或本地路径声明。
function f_swiftManifestUsesLitenvi(source) {
  const manifest = source.replace(/("(?:[^"\\]|\\.)*")|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g, (match, literal) => literal ?? ' ');
  return /\bPackage\s*\(\s*name\s*:\s*"litenvi-swift"/.test(manifest)
    || /\.package\s*\(\s*(?:name|url|path|id)\s*:\s*"(?:[^"]*[/:])?litenvi-swift(?:\.git)?\/?"/.test(manifest);
}

// 内部：项目声明 litenvi 依赖，或清单名称表明项目就是对应的 litenvi 库时，启用 v2。
// 清单缺失或损坏一律视为未引入（不抛错，沿策略层的宽松读口径）。
export function i_litenviEnabledFromManifest(projectRoot) {
  try {
    const packageFile = path.join(projectRoot, 'package.json');
    if (fs.existsSync(packageFile)) {
      const manifest = JSON.parse(fs.readFileSync(packageFile, 'utf8'));
      if (manifest.name === 'litenvi-node') return true;
      const deps = { ...manifest.dependencies, ...manifest.devDependencies };
      if (Object.hasOwn(deps, 'litenvi-node') || Object.hasOwn(deps, 'litenvi-swift')) return true;
    }
    const swiftFile = path.join(projectRoot, 'Package.swift');
    if (fs.existsSync(swiftFile) && f_swiftManifestUsesLitenvi(fs.readFileSync(swiftFile, 'utf8'))) return true;
  } catch {
    return false; // 清单读取/解析失败：按未引入处理，不在提示词装配层放大故障
  }
  return false;
}

// 私有：技能文件在插件内的真实路径（skills/<skill>/<rel>，rel 缺省为入口 SKILL.md）。
function f_skillFile(skill, rel = 'SKILL.md') {
  return fileURLToPath(new URL(`../../skills/${skill}/${rel}`, import.meta.url));
}

// 内部：包内协作——主调度、领取结果与单项执行者共用的阶段要求：判定结果 + 技术栈 + 应读技能
// 文件路径，另附上报/登记的机器核验合同与 JS 规则指引（后者独立于 litenvi 引入状态）。
// phase：refine = AI 分析，develop = AI 开发（其余阶段按开发侧处理）。
export function i_litenviInstructions(projectRoot, phase) {
  const refine = phase === 'refine';
  const skill = refine ? 'atb-refine' : 'atb-dev';
  const entryPath = f_skillFile(skill);
  if (!projectRoot || !i_litenviEnabledFromManifest(projectRoot)) {
    // 未引入（v1）：给入口与 v1 路径，不要求任何 litenvi 依赖，不给 v2 / tech 路径。
    const v1Path = f_skillFile(skill, 'v1.md');
    return [
      `litenvi 引入判定：项目清单未声明 litenvi 依赖（v1 模式）。`,
      `执行前阅读 ${skill} 技能：入口 ${entryPath}；未引入 litenvi 的做法见 ${v1Path}（分析方法 / 开发方法在其 core.md，技术栈文件不适用于本模式）。本模式不引入任何 litenvi 依赖，也不读取 v2 文件。`,
      ...i_jsRuleInstructions(projectRoot),
    ];
  }
  // 已引入（v2）：给入口、v2 与对应技术栈文件路径。
  const stacks = f_detectStacks(projectRoot);
  const v2Path = f_skillFile(skill, 'v2.md');
  const techPaths = [];
  if (stacks.includes('node')) techPaths.push(f_skillFile(skill, 'tech/node.md'));
  if (stacks.includes('swift')) techPaths.push(f_skillFile(skill, 'tech/swift.md'));
  const lines = [
    `litenvi 引入判定：项目清单符合启用条件（v2 模式${stacks.length ? `；技术栈：${stacks.map(s => (s === 'node' ? 'Node.js' : 'Swift')).join(' + ')}` : ''}）。`,
    `执行前必须阅读并应用 ${skill} 技能：入口 ${entryPath}，已引入 litenvi 的做法见 ${v2Path}${techPaths.length ? `；技术栈文件 ${techPaths.join(' 与 ')}` : ''}。主调度须把这些路径传给每个执行者；宿主未索引技能时直接读取上述文件，不能因未出现在技能列表中而跳过。`,
  ];
  if (!stacks.length) lines.push('未识别到支持的 Node.js 或 Swift 技术栈：按技能文件完成分析与开发，不在本项目自行安装依赖；明确报告原因并请求确认，不编造库、安装结果或测试结果。');
  if (refine) lines.push(
    '分析上报核验合同（细则见技能文件）：分析只登记本单新行为的红灯用例，每例用 code-ref-js 引用块（path、method）登记且回调具名，护栏用例不登记；skills、commands、hooks 的内容属于可测行为，不能因纯文档而免测；领取时已有的引用块（与领取记录逐字一致）不再要求红灯，本轮新登记的照旧要求 lint 通过与有效断言红灯；确实无红灯用例用 --no-red-tests --reason 声明原因。',
  );
  else lines.push(
    '开发上报核验合同（细则见技能文件）：目标为 lint 静态扫描与本单关联用例通过；开发阶段每新增一个用例，必须同步登记到条目 test-cases.md（code-ref-js 引用块、回调具名）并更新用例统计；上报（atb report 与 run receipt）会检查登记并核对规格映射，未登记或对不上会被拦下并列出清单，补齐后重新上报；开发阶段新增或修改 README 规格的，同样要有同编号用例对应。不允许删改用例或调整 lint 规则换取通过，用例问题交回分析。',
  );
  return [...lines, ...i_jsRuleInstructions(projectRoot)];
}

// 内部：附加项目阶段规则；只有项目清单已引入 litenvi 时改写测试流程，已冻结快照保持原样。
export function i_applyLitenviPrompt(prompt, projectRoot, phase, instructions = null) {
  const lines = instructions ?? i_litenviInstructions(projectRoot, phase);
  if (!lines.length) return prompt;
  if (prompt.includes('JS 项目规范（任务创建时快照）：')) return prompt;
  if (!i_litenviEnabledFromManifest(projectRoot)) return `${prompt}\n\n${lines.join('\n')}`;
  let next = prompt;
  if (phase === 'refine') {
    next = next.replaceAll('需求只补 README：', '需求补 README 与测试用例：')
      .replaceAll('描述 + 验收标准；', '背景、痛点、规格（正常流程在前、异常流程在后，含可验证验收条件）；')
      .replaceAll('design/test-cases 留待开发阶段；', '补充测试设计与可执行用例；')
      .replaceAll('只编辑条目目录下的 markdown', '可编辑条目文档、测试文件、测试环境装配和依赖清单/锁文件')
      .replaceAll('只编辑条目目录下 markdown', '可编辑条目文档、测试文件、测试环境装配和依赖清单/锁文件')
      .replaceAll('直接编辑条目目录下的 markdown 补全', '补全文档并编写测试');
  } else if (phase !== 'test') next = next.replaceAll('npm test 全量通过', 'lint 静态扫描和本单关联测试通过')
    .replaceAll('test-cases.md 补用例跑红 → 实现 → 跑绿 → 重构', '按 AI 分析确认的用例跑红 → 修改业务实现 → 跑绿 → 重构')
    .replaceAll('先补用例跑红 → 实现 → 跑绿 → 重构', '先运行 AI 分析确认的用例验证红灯 → 修改业务实现 → 跑绿 → 重构');
  return `${next}\n\n${lines.join('\n')}`;
}
