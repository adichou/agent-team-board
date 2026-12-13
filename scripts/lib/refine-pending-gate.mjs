// REQ-20261211-006 SPEC-01/02/03 完成核验：悬空待确认项清零、未覆盖范围必须有用户结论、
// 「做」的未覆盖项必须转成规格。纯文本解析，不读文件、不跑 Git——调用方负责取来条目文档原文
// （README.md、design.md、用例文档）与 README 规格清单编号。口径：
//   · 待人工确认（SPEC-01）：三份条目文档里标题文字以「待人工确认」开头的章节小节用于登记待
//     用户决策的事项；登记项是节内以 PEND-数字 开头的列表条目、编号本条目内唯一，行内必须带
//     结论字段「（结论：…）」。结论只有四种写法——「待答复」（悬空待作答）、「已答复——<要点>；
//     落实：<做法>」、「另立单——<新条目编号>」、「不处理——<原因>」；「待答复」、整个缺结论
//     字段、或合规结论缺要素（已答复缺答复或落实、另立单缺编号、不处理缺原因）都算悬空。
//   · 未覆盖范围（SPEC-02）：用例文档里标题以「未覆盖范围」开头的章节小节登记范围取舍；登记项
//     是以 UC-数字 开头的列表条目、编号本条目内唯一；节内有登记项时每项必须带用户结论——
//     「（结论：待结论）」或缺「结论：」字段视为无结论；「不做」的项保留在未覆盖范围并附原因。
//   · 做转规格（SPEC-03）：未覆盖项结论为「做」时必须写明转入的规格编号（如「做——转 SPEC-05」）
//     且该编号存在于 README 规格清单（与用例的逐项映射由既有规格映射核验兜底）。
//   · 核验只在有登记项时介入：无登记项（节缺失或空节）返回空问题清单，不新增任何输入要求。
//   · 解析只认列表条目行本身（登记项一行写完），围栏内的内容不算节正文；标题节到下一个不深于
//     本级标题为止。

import { i_ID_RE } from './core-base.mjs';

// 未覆盖项「做」结论里引用的规格编号（SPEC-09、SPEC-01-1 形态，尾部连字符/点归一交给读取方）。
const SPEC_REF_RE = /SPEC-\d[\w.-]*/g;

// 私有：收集标题文字以 keyword 开头的章节小节的正文行——任意层级标题开节，节到下一个不深于
// 本级标题（或文末）为止；围栏开闭行与围栏内内容不算节正文。返回 [{ level, lines }]。
function f_keywordSections(text, keyword) {
  const sections = [];
  let current = null;
  let inFence = false;
  for (const line of String(text ?? '').split('\n')) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const heading = /^(#+)\s+(.*)$/.exec(line);
    if (heading) {
      if (current && heading[1].length <= current.level) current = null;
      if (!current && heading[2].trim().startsWith(keyword)) {
        current = { level: heading[1].length, lines: [] };
        sections.push(current);
      }
      continue;
    }
    if (current) current.lines.push(line);
  }
  return sections;
}

// 私有：节正文行里的登记项——列表条目且条目文字（剥粗体记号后）以 idPrefix（PEND-数字 /
// UC-数字）开头；返回 [{ id, text }]，text 为剥粗体后的整段条目文字。
function f_registeredItems(lines, idPrefix) {
  const items = [];
  const idRe = new RegExp(`^${idPrefix}-\\d+`);
  for (const line of lines) {
    const item = /^\s*[-*+]\s+(.+)$/.exec(line);
    if (!item) continue;
    const plain = item[1].replace(/\*\*/g, '').trim();
    if (!idRe.test(plain)) continue;
    items.push({ id: idRe.exec(plain)[0], text: plain });
  }
  return items;
}

// 私有：取结论字段——「（结论：…）」全角括号里的内容；缺字段返回 null，内容剥首尾空白。
function f_conclusionOf(text) {
  const m = /（结论：([^）]*)）/.exec(text);
  return m ? m[1].trim() : null;
}

// 私有：一条待确认登记项的问题行（合规返回 null）。结论只有四种写法，缺字段、悬空态与
// 合规结论缺要素都点名缺什么，便于执行者按三种出路逐项回写。
function f_pendingProblem(file, item) {
  const conclusion = f_conclusionOf(item.text);
  if (conclusion === null || !conclusion) {
    return `${file}：${item.id} 缺「（结论：…）」字段${conclusion === null ? '' : '（结论为空）'}`;
  }
  if (conclusion === '待答复') {
    return `${file}：${item.id} 结论为「待答复」（悬空待用户作答）`;
  }
  const answered = /^已答复——(.+?)；落实：(.+)$/.exec(conclusion);
  if (conclusion.startsWith('已答复——')) {
    if (!answered || !answered[1].trim() || !answered[2].trim()) {
      return `${file}：${item.id} 的「已答复」结论缺要素（须写「已答复——<答复要点>；落实：<如何落实>」）`;
    }
    return null;
  }
  if (conclusion.startsWith('另立单——')) {
    const newId = /^另立单——(.*)$/.exec(conclusion)[1].trim();
    if (!i_ID_RE.test(newId)) {
      return `${file}：${item.id} 的「另立单」结论缺新条目编号（须写「另立单——REQ-YYYYMMDD-NNN」）`;
    }
    return null;
  }
  if (conclusion.startsWith('不处理——')) {
    const reason = /^不处理——(.*)$/.exec(conclusion)[1].trim();
    if (!reason) return `${file}：${item.id} 的「不处理」结论缺原因`;
    return null;
  }
  return `${file}：${item.id} 的结论形态不符（结论只有四种写法：待答复／已答复——<要点>；落实：<做法>／另立单——<新条目编号>／不处理——<原因>）`;
}

// 私有：一条未覆盖登记项的问题行（合规返回 null）——无结论按 SPEC-02 拦，「做」结论按
// SPEC-03 查转入的规格编号与其在 README 规格清单里的存在性；其余结论（如「不做——原因」）
// 视为已有用户结论，不再拦截。
function f_uncoveredProblem(file, item, readmeSpecIds) {
  const conclusion = f_conclusionOf(item.text);
  if (conclusion === null || !conclusion || conclusion === '待结论') {
    return `${file}：${item.id} 无用户结论（写「待结论」或缺「（结论：…）」字段都视为无结论）`;
  }
  if (conclusion.startsWith('做')) {
    const refs = [...conclusion.matchAll(SPEC_REF_RE)].map((m) => m[0].replace(/[.-]+$/, ''));
    if (!refs.length) {
      return `${file}：${item.id} 的「做」结论缺转入的规格编号（须写「做——转 SPEC-xx」）`;
    }
    const missing = refs.filter((ref) => !readmeSpecIds.includes(ref));
    if (missing.length) {
      return `${file}：${item.id} 的「做」结论引用的 ${missing.join('、')} 不在 README 规格清单（先在 README 规格节落该规格再回执）`;
    }
  }
  return null;
}

// 私有：同组登记项的重复编号问题——编号本条目内唯一，重复出现无法可靠对应登记项，逐组点名。
function f_duplicateProblems(groups) {
  const problems = [];
  for (const [id, files] of groups) {
    if (files.length > 1) problems.push(`${id} 编号重复（登记于：${[...new Set(files)].join('、')}）`);
  }
  return problems;
}

// 私有：扫描待确认 / 未覆盖一组登记项——汇总每条的问题行与重复编号；kind 用于问题前缀区分。
function f_scanItems(docTexts, idPrefix, keyword, checkItem) {
  const problems = [];
  const seenIds = new Map();
  for (const doc of docTexts) {
    for (const section of f_keywordSections(doc.text, keyword)) {
      for (const item of f_registeredItems(section.lines, idPrefix)) {
        seenIds.set(item.id, [...(seenIds.get(item.id) || []), doc.file]);
        const problem = checkItem(doc.file, item);
        if (problem) problems.push(problem);
      }
    }
  }
  problems.push(...f_duplicateProblems(seenIds));
  return problems;
}

// 内部：包内协作——refine done 记完成前的悬空项核验（REQ-20261211-006 SPEC-01/02/03）。
// pendingDocs：[{ file, text }] 三份条目文档（README.md、design.md、用例文档），扫描「待人工
// 确认」节；casesDoc：{ file, text } | null 用例文档，扫描「未覆盖范围」节；readmeSpecIds：
// README 规格清单编号（供「做」结论核对）。返回逐条人话问题清单（含编号与所在文件），空清单
// 表示没有登记项或全部结论合规、照常放行。
export function i_verifyPendingGate({ pendingDocs = [], casesDoc = null, readmeSpecIds = [] } = {}) {
  const docs = pendingDocs.filter((doc) => doc && typeof doc.text === 'string');
  const problems = f_scanItems(docs, 'PEND', '待人工确认', (file, item) => f_pendingProblem(file, item));
  if (casesDoc && typeof casesDoc.text === 'string') {
    problems.push(...f_scanItems([casesDoc], 'UC', '未覆盖范围', (file, item) => f_uncoveredProblem(file, item, readmeSpecIds)));
  }
  return problems;
}

// 内部：包内协作——节扫描与登记项解析的同一口径供场景核验复用（refine-scenario-gate.mjs，
// REQ-20261212-003）。只导出既有私有实现，不改变本模块的核验行为与登记口径。
export function i_keywordSections(text, keyword) {
  return f_keywordSections(text, keyword);
}

export function i_registeredItems(lines, idPrefix) {
  return f_registeredItems(lines, idPrefix);
}
