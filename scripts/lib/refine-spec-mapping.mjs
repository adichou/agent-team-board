// REQ-20261201-001 SPEC-02/SPEC-03 规格映射核验：README 的规格清单与用例文档的规格条目逐项对照。
// 纯文本解析，不读文件、不跑 Git——调用方负责取来「提交版本」的两份文档原文（SPEC-03：核对以
// 成功提交的版本为准）。口径：
//   · README 侧：`## 规格` 节里带编号的列表项（编号形如 SPEC-01，可带子编号 SPEC-01-1）；
//     没有编号规格的文档（无规格节、节内无编号项）没有映射要求，直接通过——存量无编号 README
//     在规格形成时补齐编号后才纳入核对（SPEC-06）。
//   · 用例文档侧：`### <编号> <规格标题>` 条目，标题后的正文（到下一个标题为止，不含代码围栏）
//     是规格文字的落点；该条目范围内（含 #### 子用例小节）至少要有一个 code-ref-js 用例引用。
//   · 一致性：每项 README 规格在用例文档要有同编号条目、完整规格文字被原文包含、至少一个用例
//     引用；缺项、多项、重复编号、文字不一致、没有用例引用都算问题，逐条反馈。

// 规格编号：字母开头、连字符后接数字，允许子编号段（SPEC-01、SPEC-01-1、SPEC-01a）。
const SPEC_ID_RE = /^([A-Za-z][A-Za-z0-9]*-\d[\w.-]*)\s*(.*)$/;
// 用例文档里 code-ref-js 引用围栏的开栏行。
const CODE_REF_FENCE_RE = /^\s*```code-ref-js\s*$/;
// 任意围栏开栏/闭栏行。
const FENCE_RE = /^\s*```/;

// 私有：规格文字比较的归一——去掉强调与行内代码记号和全部空白（中文规格逐字对照，英文两侧
// 同规则归一后仍可相等），只比内容本身。
function f_normalizeSpecText(text) {
  return String(text ?? '').replace(/[*`]/g, '').replace(/\s+/g, '');
}

// 私有：从行文本解析规格编号与规格文字；无编号返回 null。先剥粗体记号再取编号。
function f_parseSpecId(text) {
  const plain = String(text ?? '').replace(/\*\*/g, '');
  const m = SPEC_ID_RE.exec(plain.trim());
  if (!m) return null;
  return { id: m[1].replace(/[.-]+$/, ''), text: m[2] };
}

// 私有：README 规格清单——`## 规格` 节（节名以「规格」开头）里带编号的列表项，保序返回
// [{ id, text }]。节缺失或没有编号项时返回空表（无映射要求）。编号后的其余文字是该规格的
// 完整规格文字（标题句 + 说明在同一行）。
function f_readmeSpecItems(text) {
  const items = [];
  let inSpecSection = false;
  for (const line of String(text ?? '').split('\n')) {
    const heading = /^##\s+(.*)$/.exec(line);
    if (heading) inSpecSection = heading[1].trim().startsWith('规格');
    if (!inSpecSection) continue;
    const item = /^\s*(?:[-*+]|\d+[.、)])\s+(.+)$/.exec(line);
    if (!item) continue;
    const spec = f_parseSpecId(item[1]);
    if (spec) items.push(spec);
  }
  return items;
}

// 私有：用例文档的规格条目——`### <编号> ...` 三级标题开条目，保序返回
// [{ id, text, refs }]：text = 标题编号后的文字 + 条目正文（到下一个标题为止；围栏内是代码
// 不算文字）；refs = 条目范围内（含 #### 子用例小节，到下一个 ≤ 三级标题为止）code-ref-js
// 引用围栏的个数。标题不带编号的不算规格条目。
function f_caseSpecEntries(text) {
  const entries = [];
  let current = null;   // refs 归属的条目：直到下一个 ≤ 三级标题才切换
  let textOpen = false; // 当前条目是否还在收正文（遇到任何层级标题即止）
  let inFence = false;
  for (const line of String(text ?? '').split('\n')) {
    if (FENCE_RE.test(line)) {
      if (!inFence) {
        inFence = true;
        if (CODE_REF_FENCE_RE.test(line) && current) current.refs += 1;
      } else {
        inFence = false;
      }
      continue;
    }
    if (inFence) continue;
    const heading = /^(#+)\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      if (level <= 3) {
        const spec = level === 3 ? f_parseSpecId(heading[2]) : null;
        current = spec ? { id: spec.id, text: spec.text, refs: 0 } : null;
        textOpen = Boolean(spec); // 新规格条目从标题后开始收正文
        if (spec) entries.push(current);
      } else if (current) {
        textOpen = false; // #### 子用例小节：正文不再收，引用仍归当前规格条目
      }
      continue;
    }
    if (current && textOpen) current.text += `\n${line}`;
  }
  return entries;
}

// 内部：包内协作——refine done 上报的规格映射核验（REQ-20261201-001 SPEC-03）。readme 与
// cases 分别是提交版本里 README.md 与用例文档的原文。返回 { ok, problems, itemCount }：
// ok = 是否全部一致；problems 是逐条人话原因（含不一致的规格编号），由调用方并入退回信息；
// itemCount = README 带编号规格的项数（0 表示无编号规格、没有映射要求），供调用方写
// 「N 项规格均有对应用例」这类反馈（REQ-20261201-003 开发上报复用）。
export function i_verifySpecMapping({ readme, cases } = {}) {
  const items = f_readmeSpecItems(readme);
  if (!items.length) return { ok: true, problems: [], itemCount: 0 }; // README 没有编号规格清单：没有映射要求
  const problems = [];
  const f_duplicateIds = (rows) => {
    const seen = new Map();
    for (const row of rows) seen.set(row.id, (seen.get(row.id) || 0) + 1);
    return [...seen.entries()].filter(([, n]) => n > 1).map(([id]) => id);
  };
  const dupReadme = f_duplicateIds(items);
  if (dupReadme.length) problems.push(`README 规格清单编号重复：${dupReadme.join('、')}`);
  const entries = f_caseSpecEntries(cases);
  const dupCases = f_duplicateIds(entries);
  if (dupCases.length) problems.push(`用例文档规格编号重复：${dupCases.join('、')}`);
  const byId = new Map(entries.map((entry) => [entry.id, entry])); // 重复编号已单独报告，映射取第一个
  for (const item of items) {
    const entry = byId.get(item.id);
    if (!entry) {
      problems.push(`规格 ${item.id} 在用例文档没有对应条目（缺映射）`);
      continue;
    }
    if (!f_normalizeSpecText(entry.text).includes(f_normalizeSpecText(item.text))) {
      problems.push(`规格 ${item.id} 的完整规格文字与用例文档不一致`);
    }
    if (!entry.refs) problems.push(`规格 ${item.id} 没有用例引用（code-ref-js）`);
  }
  const extra = entries.filter((entry) => !items.some((item) => item.id === entry.id))
    .filter((entry, index, all) => all.findIndex((first) => first.id === entry.id) === index);
  for (const entry of extra) problems.push(`用例文档的规格编号 ${entry.id} 不在 README 规格清单中`);
  return { ok: problems.length === 0, problems, itemCount: items.length };
}
