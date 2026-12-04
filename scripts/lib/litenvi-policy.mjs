// 项目级 litenvi 提示词策略：项目清单未引入 litenvi 时逐字保留原提示词，已引入时按技术栈选择依赖。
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

// 内部：项目是否已引入 litenvi 依赖——Node 以 package.json 的 dependencies/devDependencies
// 声明 litenvi-node / litenvi-swift 为准；Swift 以 Package.swift 声明 litenvi-swift 为准。
// 清单缺失或损坏一律视为未引入（不抛错，沿策略层的宽松读口径）。
export function i_litenviEnabledFromManifest(projectRoot) {
  try {
    const packageFile = path.join(projectRoot, 'package.json');
    if (fs.existsSync(packageFile)) {
      const manifest = JSON.parse(fs.readFileSync(packageFile, 'utf8'));
      const deps = { ...manifest.dependencies, ...manifest.devDependencies };
      if (Object.hasOwn(deps, 'litenvi-node') || Object.hasOwn(deps, 'litenvi-swift')) return true;
    }
    const swiftFile = path.join(projectRoot, 'Package.swift');
    if (fs.existsSync(swiftFile) && fs.readFileSync(swiftFile, 'utf8').includes('litenvi-swift')) return true;
  } catch {
    return false; // 清单读取/解析失败：按未引入处理，不在提示词装配层放大故障
  }
  return false;
}

// REQ-20260908-024 AI 测试（QA）阶段的 litenvi 专属要求：只补用例的执行者怎样装配环境、哪些事不能做。
// 通用部分（两步做法、头脑风暴清单、如实报告）写在调度提示词与领取回执的 QA 指引里（test-store）。
const f_QA_PHASE_LINES = [
  'AI 测试（QA）只补用例、不改业务实现：按领取回执里的 QA 指引分两步做——对照条目 README 每项规格补齐缺失的用例；对已有用例做头脑风暴，补上漏掉的路径分支。',
  '新增用例一律经 litenvi 门面装配环境：显式 t_mock / t_inject 并在用例内清理，生产接线保持默认透传原生；不得 Mock 自研业务函数、不得预置业务步骤的最终结果，不得替换被测业务逻辑。',
  '外部环境异常分支（文件系统 / 网络 / 子进程 / 时钟 / Git / 宿主能力）通过可控注入触达，不靠真实网络、真实睡眠猜时序；用例回调必须具名，每条新用例在条目 test-cases.md 用 code-ref-js 引用块登记并同步用例统计与编号。',
  '不得修改或删除已有用例、不得放宽断言、不得改 lint 规则和配置、不得自行补造 litenvi 缺失的通用能力（发现能力缺口在回执里如实报告）；发现已有用例写错、规格不可验证 / 前后矛盾 / 待人工确认，只在回执里如实报告（atb test done --issue）。',
  'atb test done 会真实核验新登记用例：引用解析、lint 0 错误 0 警告、按登记真实执行；绿灯红灯都算执行过，红灯是找到的问题、不是核验失败——如实记录，不要为了让用例变绿去改实现或改用例。',
];

// 内部：主调度、领取结果与单项执行者共用的阶段要求；JS 规则指引独立于 litenvi 引入状态。
// phase：refine = AI 分析，develop = AI 开发，test = AI 测试（REQ-20260908-024，只补用例）。
export function i_litenviInstructions(projectRoot, phase) {
  if (!projectRoot || !i_litenviEnabledFromManifest(projectRoot)) return i_jsRuleInstructions(projectRoot);
  const stacks = f_detectStacks(projectRoot);
  const skill = phase === 'refine' ? 'litenvi-refine' : 'litenvi-dev';
  const skillPath = fileURLToPath(new URL(`../../skills/${skill}/SKILL.md`, import.meta.url));
  // AI 测试只补用例、不引入依赖：直接给 QA 阶段的专属要求，不走下方「引入依赖」的分析 / 开发口径
  if (phase === 'test') return [
    'litenvi 项目测试策略（项目清单已引入 litenvi 依赖）：',
    `测试写法与 litenvi 装配口径沿用 ${skill} skill：${skillPath}（其中关于修改业务实现、引入依赖的条款不适用于 AI 测试）；主调度须把该技能路径与本项目策略传给每个执行者，宿主未索引技能时直接读取上述文件。`,
    ...f_QA_PHASE_LINES,
    ...i_jsRuleInstructions(projectRoot),
  ];
  const lines = [
    'litenvi 项目测试策略（项目清单已引入 litenvi 依赖）：',
    `执行前必须阅读并应用 ${skill} skill：${skillPath}`,
    '主调度须把该技能路径与本项目策略传给每个执行者；宿主未索引技能时直接读取上述文件，不能因未出现在技能列表中而跳过。',
  ];
  if (!stacks.length) return [...lines, '未识别到支持的 Node.js 或 Swift 技术栈，暂不支持自动引入依赖；明确报告原因并请求确认，不编造库、安装结果或测试结果。'];
  if (stacks.includes('node')) lines.push(
    'Node.js：引入 litenvi-node 项目依赖；沿用项目包管理器，更新 package.json 与对应锁文件。',
    '优先复用项目已有的 litenvi-node 依赖；没有时核验可用的本地项目来源或 https://github.com/adichou/litenvi-node.git，锁定实际可复现版本，不复制库源码。',
    '业务通过 lite 门面访问环境，默认透传原生；测试显式 t_mock/t_inject 并清理，不能 Mock 自研业务函数或预置业务步骤的最终结果。',
  );
  if (stacks.includes('swift')) lines.push(
    'Swift：通过 SwiftPM（Package.swift 或 Xcode 的包依赖配置）引入 litenvi-swift，更新依赖声明与 Package.resolved；按实际使用的产品链接到对应 target。',
    '优先复用项目已有的 litenvi-swift 依赖；没有时核验可用的本地项目来源或 https://github.com/adichou/litenvi-swift.git，锁定实际可复现版本，不复制库源码。',
    '按需使用 FileSystem、CommandProvider、TaskLauncher 和 ViewInspectorMgr；编写 Swift 测试前先阅读 ut-swift skill，通过 View 入口驱动真实业务、注入环境并等待异步任务完成。',
  );
  lines.push('依赖来源必须在目标项目可解析，不写死其他开发机的绝对路径；安装失败须如实报告，不能以文字说明代替依赖接入或测试执行。');
  if (phase === 'refine') lines.push(
    'AI 分析先识别条目类型：需求正文按 背景 → 痛点 → 规格 三段组织，Bug 正文按 问题现象 → 复现步骤 → 预期行为 三段组织；所需事实依据用户输入完善，信息不足时通过引导补问，批量任务使用 atb refine hold <RUN-ID> 持久记录问题并等待用户回答，不能编造用户意图。',
    '需求规格从已确认的背景与痛点推导并发散；Bug 预期行为明确修复后的正确结果与不可改变的行为，复现步骤写清环境、前置数据和真实入口操作，验收条件归入预期行为，不套用需求三段式。两类行为均先正常流程，后异常流程，区分确认范围与待确认建议，写明前置条件、输入、操作、结果、状态和副作用。',
    '规格或预期行为涉及界面调整时必须给出界面设计，覆盖布局、控件交互与正常/异常状态，并提供 ui-demo.html 可交互演示与界面展示链接；随后从规格或预期行为推导用例影响并生成或修订可执行测试用例。',
    '测试用例文档先写用例统计，再按规格维度分组（需求）或按预期行为分组（Bug）列出每个用例；需求用例按规格维度分组，Bug 用例按预期行为分组，不按测试文件或错误现象代替分组。每组内先正常后异常，注明对应规格或预期行为、输入、预期及实际文件/方法，影响说明归入统计部分。',
    '分析阶段只登记本单新行为的红灯用例，每例使用 code-ref-js 引用块（path、method）且测试回调必须具名；护栏用例不登记、不写进条目用例。refine done 会真实检查引用、lint（0 错误 0 警告）及每例红灯。确实无红灯用例须 --no-red-tests --reason 具体原因，回执保留声明且不自动转计划，待人工核对。skills、commands、hooks 的内容属于可测行为，不能因纯文档而免测。',
    '条目再次进入分析阶段时，领取时已有的引用块（原文与领取时记录逐字一致）不再要求红灯，也不执行、不对它们跑 lint；本轮新登记的引用块照旧要求 lint 通过与有效断言红灯。',
    'AI 分析交付：引入上述依赖并编写可执行的 Blackbox 测试用例，覆盖本需求或 Bug 的验收行为及适用的异常、取消、超时和竞态分支。',
    '通过页面、CLI 或公开接口驱动完整生产逻辑，只控制环境边界；禁止用源码字符串检查、占位断言或业务函数替身代替行为测试。',
    '允许修改测试文件、测试环境装配、依赖清单和锁文件；同时补全条目 test-cases.md，记录用例与规格的映射、实际运行命令及预期红灯，不实现本单业务功能。',
    '如果需求或 Bug 的规格影响既有用例，必须先在条目 test-cases.md（项目既有文档名为 testcase.md 时沿用该文件）中逐项列明受影响的用例编号、名称、文件及方法，说明规格变化、输入与预期结果的影响和修订原因；随后直接修改受影响的可执行用例，同步文档引用与实际运行结果，不得只写影响说明或把用例修改留到 AI 开发阶段。',
    '本段替代原分析流程中仅补 README、仅编辑 markdown 或将测试用例留到开发阶段的限制；主调度须将这些要求传给每个子代理。',
  );
  else lines.push(
    'AI 开发完成目标：lint 静态扫描和本需求或 Bug 所涉及的测试用例执行通过。',
    '开启 litenvi 配置后，只运行 lint 静态扫描和本需求或 Bug 所涉及的测试用例，无需运行全量用例。',
    '先阅读并执行 AI 分析确认的 Blackbox 用例，以已选 litenvi 环境修改业务实现并跑绿；如发现用例缺失、不完整或规格与用例不一致，先返回 AI 分析阶段，在用例文档中说明影响并完成用例修订后，再继续开发；开发阶段不得自行删改已确认的用例。',
    '开发阶段每新增一个用例，必须同步在该条目 test-cases.md（项目既有文档名为 testcase.md 时沿用该文件）的对应用例说明处补登记 code-ref-js 引用块（path、method），回调必须具名，并同步更新文档开头的用例统计；给新增的用例补登记不是改用例，新增的用例写出时即绿灯是正常的，不要求红灯。',
    '上报（atb report 与批量 run receipt）时会检查用例登记，并核对规格映射：发现未登记的开发新增用例会拦下并列出清单，补登记后重新上报即可；只改实现、没有新增用例时不需要改用例文档。',
    '规格映射指 README 规格清单与用例文档逐项对应：每项带编号的规格（含子编号）在用例文档里要有同编号条目、同样的完整规格文字、至少一个 code-ref-js 用例引用，且该规格条目内要有「##### SC-数字」用例说明块——只有引用块没有说明块会按「没有专用用例」拦下；确无必要配专用用例的，在该规格条目内写一行「豁免专用用例：理由」（全角冒号、理由非空）即可放行并在结果里注明。对不上时上报被拦下并逐条列出规格编号与原因，以 README 为准补齐用例文档后重新上报；README 没有带编号规格时不做核对并如实注明。atb report --dry-run 会列出同样的问题。开发阶段新增或修改 README 规格的，同样要在用例文档里有同编号的条目和用例对应。',
    '绝对不允许通过删减或修改用例、放宽预期或断言、跳过用例或缩小测试范围让用例通过；必须修正业务实现满足已确认的用例。',
    '绝对不允许通过修改、删除、禁用或降级 lint 规则，以及调整 lint 配置、忽略项、扫描范围或执行脚本让 lint 通过；必须修正被扫描的代码，不能规避静态诊断。',
    '按项目技术栈执行实际 lint 命令与本单关联用例命令，记录命令、范围、退出码与结果；不得跳过、删除断言或缩小应覆盖的范围以换取通过。',
    '本策略以 lint 和本单关联用例通过作为 AI 开发目标，替代旧提示词中的全量测试完成目标；保留认领、上报、回执和人工验收纪律，不测量则不报告覆盖率数值。',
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
