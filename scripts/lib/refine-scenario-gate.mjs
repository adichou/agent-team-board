// REQ-20261212-003 SPEC-04 完成核验：「场景登记」登记项的引用与处置校验。纯文本解析，不读文件、
// 不跑 Git——调用方负责取来用例文档原文、README 清单编号（需求条目为规格清单、Bug 条目为预期
// 行为清单）与用例文档各规格／预期条目的 SC 用例说明块编号清单。口径（design.md「方案」节固化的
// 最少字段，与 REQ-20261106-003 登记模式同构）：
//   · 场景登记：用例文档里标题以「场景登记」开头的章节小节登记关键场景；登记项是节内以
//     SCEN-数字 开头的列表条目、编号本条目内唯一。
//   · 闭合标记：每项以「（对应：SPEC-xx SC-xx）」对应到规格与用例（需求条目），或以
//     「（对应：EXPECT-xx SC-xx）」对应到预期行为与用例（Bug 条目，BUG-20261215-002）——编号
//     必填、SC 用例编号选填；或以「（处置：UC-xx）」交接到「未覆盖范围」登记项（UC 编号必填）；
//     两种标记都没有算引用缺失。
//   · 引用目标存在性：对应引用的 SPEC／EXPECT 编号须在 README 对应清单（规格清单／预期行为
//     清单），SC 编号须是对应规格／预期条目内的 `##### SC-数字` 用例说明块；处置引用的 UC 编号
//     须在用例文档「未覆盖范围」节有登记。
//   · 编号重复：SCEN 编号本条目内唯一，重复出现无法唯一对应处置，逐组点名。
//   · 核验只在有 SCEN 登记项时介入：无登记项（节缺失或空节）返回空问题清单，不新增任何输入要求。

import { i_keywordSections, i_registeredItems } from './refine-pending-gate.mjs';

// 对应 / 处置标记里的编号引用（SPEC-9 / EXPECT-9、SC-01、UC-12 形态，尾部连字符/点归一交给读取方）。
const SPEC_REF_RE = /SPEC-\d[\w.-]*/g;
const EXPECT_REF_RE = /EXPECT-\d[\w.-]*/g;
const CASE_REF_RE = /SC-\d[\w.-]*/g;
const UNCOVERED_REF_RE = /UC-\d[\w.-]*/g;

// 「对应」标记按条目类型分两种口径（BUG-20261215-002）：编号形态、README 清单与文案名词不同，
// 核验结构完全同构，共用同一实现；未知类型回落需求口径（既有行为不变）。
const f_CORRESPOND_CALIBERS = {
  requirement: {
    refRe: SPEC_REF_RE,
    refNoun: '规格',
    refForm: 'SPEC-xx',
    refPrefix: 'SPEC',
    listName: 'README 规格清单',
    entryNoun: '规格条目',
    correspondTo: '规格',
  },
  bug: {
    refRe: EXPECT_REF_RE,
    refNoun: '预期',
    refForm: 'EXPECT-xx',
    refPrefix: 'EXPECT',
    listName: 'README 预期行为清单',
    entryNoun: '预期条目',
    correspondTo: '预期行为',
  },
};
function f_correspondCaliber(itemType) {
  return f_CORRESPOND_CALIBERS[itemType === 'bug' ? 'bug' : 'requirement'];
}

// 私有：取标记内容——「（对应：…）」「（处置：…）」全角括号里的文字；缺标记返回 null。
function f_markContent(text, mark) {
  const m = new RegExp(`（${mark}：([^）]*)）`).exec(text);
  return m ? m[1] : null;
}

// 私有：「对应」标记的问题行——编号必填且须在 README 对应清单（需求条目为规格清单、Bug 条目
// 为预期行为清单，BUG-20261215-002）；SC 编号选填，填了须是对应规格／预期条目内的 SC 用例说明
// 块编号（多个引用时取其并集）。
function f_correspondingProblems(file, item, content, caliber, refIds, caseScIds) {
  const problems = [];
  const refs = [...content.matchAll(caliber.refRe)].map((m) => m[0].replace(/[.-]+$/, ''));
  const caseRefs = [...content.matchAll(CASE_REF_RE)].map((m) => m[0].replace(/[.-]+$/, ''));
  if (!refs.length) {
    return [`${file}：${item.id} 的「对应」缺${caliber.refNoun}编号（须写「（对应：${caliber.refForm} SC-xx）」，${caliber.refPrefix} 编号必填）`];
  }
  const missingRefs = refs.filter((ref) => !refIds.includes(ref));
  if (missingRefs.length) {
    problems.push(`${file}：${item.id} 的「对应」引用的 ${missingRefs.join('、')} 不在 ${caliber.listName}（先在 ${caliber.listName} 落该${caliber.refNoun}再回执）`);
  }
  const knownCaseIds = refs.flatMap((ref) => caseScIds.get(ref) || []);
  const missingCases = caseRefs.filter((ref) => !knownCaseIds.includes(ref));
  if (missingCases.length) {
    problems.push(`${file}：${item.id} 的「对应」引用的用例编号 ${missingCases.join('、')} 不是对应${caliber.entryNoun}内的用例说明块（在该${caliber.entryNoun}内补「##### <编号> 用例名」说明块，或改为条目内已有的 SC 编号）`);
  }
  return problems;
}

// 私有：「处置」标记的问题行——UC 编号必填且须在用例文档「未覆盖范围」节有登记。
function f_disposalProblems(file, item, content, uncoveredIds) {
  const uncoveredRefs = [...content.matchAll(UNCOVERED_REF_RE)].map((m) => m[0].replace(/[.-]+$/, ''));
  if (!uncoveredRefs.length) {
    return [`${file}：${item.id} 的「处置」缺未覆盖编号（须写「（处置：UC-xx）」，UC 编号必填）`];
  }
  const missing = uncoveredRefs.filter((ref) => !uncoveredIds.includes(ref));
  if (missing.length) {
    return [`${file}：${item.id} 的「处置」引用的 ${missing.join('、')} 不在「未覆盖范围」节（先在未覆盖范围落该编号再回执）`];
  }
  return [];
}

// 私有：一条场景登记项的问题行清单（合规返回空表）——两种闭合标记都没有点名补哪种写法
// （写法形态按条目类型出：BUG-20261215-002）；写了的标记逐个核对引用目标存在性（对应与处置
// 同时写时两处都查）。
function f_scenarioProblems(file, item, caliber, refIds, caseScIds, uncoveredIds) {
  const corresponding = f_markContent(item.text, '对应');
  const disposal = f_markContent(item.text, '处置');
  if (corresponding === null && disposal === null) {
    return [`${file}：${item.id} 缺闭合标记（每项以「（对应：${caliber.refForm} SC-xx）」对应到${caliber.correspondTo}与用例，或以「（处置：UC-xx）」交接到未覆盖范围登记项）`];
  }
  const problems = [];
  if (corresponding !== null) problems.push(...f_correspondingProblems(file, item, corresponding, caliber, refIds, caseScIds));
  if (disposal !== null) problems.push(...f_disposalProblems(file, item, disposal, uncoveredIds));
  return problems;
}

// 内部：包内协作——refine done 记完成前的场景登记核验（REQ-20261212-003 SPEC-04，与
// REQ-20261211-006 悬空项核验并列叠加）。casesDoc：{ file, text } | null 用例文档，扫描「场景
// 登记」节；readmeSpecIds：需求条目的 README 规格清单编号；readmeExpectIds：Bug 条目的 README
// 预期行为清单编号（i_readmeExpectIds 提取，BUG-20261215-002）；itemType：条目类型（requirement
// / bug，决定「对应」标记认 SPEC 还是 EXPECT 编号与报错文案口径）；caseScIds：用例文档各规格
// ／预期条目内的 SC 用例说明块编号清单（Map）。返回逐条人话问题清单（含场景编号、所在文件与
// 修正方式），空清单表示没有登记项或全部闭合合规、照常放行。
export function i_verifyScenarioGate({
  casesDoc = null, readmeSpecIds = [], readmeExpectIds = [], caseScIds = new Map(), itemType = 'requirement',
} = {}) {
  if (!casesDoc || typeof casesDoc.text !== 'string') return [];
  const registryItems = i_keywordSections(casesDoc.text, '场景登记')
    .flatMap((section) => i_registeredItems(section.lines, 'SCEN'));
  if (!registryItems.length) return []; // 无登记项不介入
  const uncoveredIds = i_keywordSections(casesDoc.text, '未覆盖范围')
    .flatMap((section) => i_registeredItems(section.lines, 'UC'))
    .map((item) => item.id);
  const caliber = f_correspondCaliber(itemType);
  const refIds = itemType === 'bug' ? readmeExpectIds : readmeSpecIds;
  const problems = [];
  const seenIds = new Map();
  for (const item of registryItems) {
    seenIds.set(item.id, [...(seenIds.get(item.id) || []), casesDoc.file]);
    problems.push(...f_scenarioProblems(casesDoc.file, item, caliber, refIds, caseScIds, uncoveredIds));
  }
  for (const [id, files] of seenIds) {
    if (files.length > 1) problems.push(`${id} 编号重复（登记于：${[...new Set(files)].join('、')}）`);
  }
  return problems;
}

// 内部：包内协作——README「预期行为」清单的 EXPECT 编号（保序去重，BUG-20261215-002）。Bug
// 条目没有规格节，「对应」引用的核对落点是预期行为清单：节名以「预期行为」或「期望行为」开头
// 的节内，带 EXPECT-数字 编号的条目两种形态均认——列表条目（剥粗体后以 EXPECT-数字 开头，同
// f_registeredItems 口径）与标题条目（`### EXPECT-数字`，同 f_caseSpecEntries 口径）。两名并存
// 是现状（core.md 结构示例用「预期行为」、Bug 登记模板用「期望行为」），同时认两种，不借机统一
// 命名。节缺失或无编号项返回空表。
export function i_readmeExpectIds(readme) {
  const ids = [];
  for (const keyword of ['预期行为', '期望行为']) {
    for (const section of i_keywordSections(readme, keyword)) {
      ids.push(...i_registeredItems(section.lines, 'EXPECT').map((item) => item.id));
      for (const line of section.lines) {
        const heading = /^\s*###\s+(.*)$/.exec(line);
        if (!heading) continue;
        const expectId = /^(EXPECT-\d[\w.-]*)/.exec(heading[1].replace(/\*\*/g, '').trim());
        if (expectId) ids.push(expectId[1].replace(/[.-]+$/, ''));
      }
    }
  }
  return [...new Set(ids)];
}
