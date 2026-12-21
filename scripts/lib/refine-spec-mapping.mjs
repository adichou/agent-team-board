// REQ-20261201-001 SPEC-02/SPEC-03 规格映射核验：README 的规格清单与用例文档的规格条目逐项对照。
// 纯文本解析，不读文件、不跑 Git——调用方负责取来「提交版本」的两份文档原文（SPEC-03：核对以
// 成功提交的版本为准）。口径：
//   · README 侧：`## 规格` 节里带编号的列表项（编号形如 SPEC-01，可带子编号 SPEC-01-1）；
//     没有编号规格的文档（无规格节、节内无编号项）没有映射要求，直接通过——存量无编号 README
//     在规格形成时补齐编号后才纳入核对（SPEC-06）。
//   · 用例文档侧：`### <编号> <规格标题>` 条目，标题后的正文（到下一个标题为止，不含代码围栏）
//     是规格文字的落点；该条目范围内（含 #### 子用例小节）至少要有一个用例引用（code-ref-js /
//     code-ref-swift，REQ-20261215-002）。
//   · 一致性：每项 README 规格在用例文档要有同编号条目、完整规格文字被原文包含、至少一个用例
//     引用；缺项、多项、重复编号、文字不一致、没有用例引用都算问题，逐条反馈。
// REQ-20260916-008 增加第四项判定「没有专用用例」：条目下有引用块、但条目范围内没有任何
// `##### SC-数字` 用例说明块时，说明这条规格只是复用了别处的用例，也列为问题；条目内写一行
// 「豁免专用用例：理由」（全角冒号、理由非空）才算显式豁免，放行并在结果里报告豁免编号。
// 父项/子项共用同一条用例不算问题——判定逐条目独立进行，只看各条目自己的范围内有没有说明块。

// REQ-20261218-004 SPEC-02：围栏语言清单取自栈目录（registry），不再各写一份
// REQ-20261218-004 SPEC-02：围栏语言清单取自栈目录静态路由，不再各写一份
import { i_stackLanguagePattern } from './stack-support/lang-router.mjs';

// 规格编号：字母开头、连字符后接数字，允许子编号段（SPEC-01、SPEC-01-1、SPEC-01a）。
const SPEC_ID_RE = /^([A-Za-z][A-Za-z0-9]*-\d[\w.-]*)\s*(.*)$/;
// 用例文档里 code-ref 引用围栏的开栏行（REQ-20261215-002 起含 Swift；REQ-20261218-004 SPEC-02
// 起语言清单取自栈目录：code-ref-<语言> 同样计为用例引用，按各自语言校验）。
const CODE_REF_FENCE_RE = new RegExp('^\\s*```code-ref-(' + i_stackLanguagePattern() + ')\\s*$');
// 任意围栏开栏/闭栏行。
const FENCE_RE = /^\s*```/;
// 用例说明块：`##### SC-数字` 开头的五级标题（SC- 后紧跟数字，后面可带用例名）——REQ-20260916-008。
const SC_CASE_HEADING_RE = /^SC-\d/;
// 用例说明块标题里的编号（SC-数字，标题其余文字是用例名）——REQ-20261212-003 场景核验按编号核对。
const SC_CASE_ID_RE = /^(SC-\d+)/;
// 显式豁免行：以「豁免专用用例：」开头（全角冒号），冒号后写非空理由——REQ-20260916-008。
const EXEMPT_LINE_RE = /^豁免专用用例：(.+)$/;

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

// 私有：解析引用围栏里的登记内容——一行 JSON `{"path":…,"method":…}`；解析失败或缺 path/method
// 返回 null（供问题信息报「登记内容不可解析」，不可解析不能变成放行理由——REQ-20260916-008）。
function f_parseRefEntry(lines) {
  try {
    const parsed = JSON.parse(lines.join('\n'));
    if (parsed && typeof parsed === 'object' && typeof parsed.path === 'string' && parsed.path
      && typeof parsed.method === 'string' && parsed.method) {
      return { path: parsed.path, method: parsed.method };
    }
  } catch {
    return null; // 围栏内容不是合法 JSON
  }
  return null;
}

// 私有：行是否为有效豁免行——去掉行首尾空白后以「豁免专用用例：」开头（全角冒号），冒号后
// 是含非空白字符的理由。半角冒号、缺冒号、空理由都算形态不符（按未豁免处理）。
function f_validExemptLine(line) {
  const m = EXEMPT_LINE_RE.exec(String(line ?? '').trim());
  return Boolean(m && m[1].trim());
}

// 私有：用例文档的规格条目——`### <编号> ...` 三级标题开条目，保序返回
// [{ id, text, refs, refEntries, scBlocks, scBlockIds, exempt }]：text = 标题编号后的文字 + 条目正文（到下一个
// 标题为止；围栏内是代码不算文字）；refs = 条目范围内（含 #### 子用例小节，到下一个 ≤ 三级标题
// 为止）code-ref-js 引用围栏的个数；refEntries = 各引用围栏解析出的登记内容（不可解析为 null）；
// scBlocks = 条目范围内 `##### SC-数字` 用例说明块的个数；scBlockIds = 各说明块的编号清单
//（保序，REQ-20261212-003 场景核验按编号核对引用）；exempt = 条目内是否写了有效豁免行
//（最多认一行，多条取第一条）。标题不带编号的不算规格条目。
function f_caseSpecEntries(text) {
  const entries = [];
  let current = null;   // refs 归属的条目：直到下一个 ≤ 三级标题才切换
  let textOpen = false; // 当前条目是否还在收正文（遇到任何层级标题即止）
  let inFence = false;
  let fenceOpen = false;   // 当前围栏是否 code-ref-js 开栏
  let fenceLines = [];     // code-ref-js 围栏的内容行
  for (const line of String(text ?? '').split('\n')) {
    if (FENCE_RE.test(line)) {
      if (!inFence) {
        inFence = true;
        fenceOpen = CODE_REF_FENCE_RE.test(line) && Boolean(current);
        fenceLines = [];
      } else {
        inFence = false;
        if (fenceOpen && current) {
          current.refs += 1;
          current.refEntries.push(f_parseRefEntry(fenceLines));
          fenceOpen = false;
        }
      }
      continue;
    }
    if (inFence) {
      if (fenceOpen) fenceLines.push(line);
      continue;
    }
    const heading = /^(#+)\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      if (level <= 3) {
        const spec = level === 3 ? f_parseSpecId(heading[2]) : null;
        current = spec ? { id: spec.id, text: spec.text, refs: 0, refEntries: [], scBlocks: 0, scBlockIds: [], exempt: false } : null;
        textOpen = Boolean(spec); // 新规格条目从标题后开始收正文
        if (spec) entries.push(current);
      } else if (current) {
        textOpen = false; // #### 子用例小节：正文不再收，引用仍归当前规格条目
        if (level === 5 && SC_CASE_HEADING_RE.test(heading[2])) {
          current.scBlocks += 1;
          const idMatch = SC_CASE_ID_RE.exec(heading[2].trim());
          if (idMatch) current.scBlockIds.push(idMatch[1]);
        }
      }
      continue;
    }
    if (current) {
      if (textOpen) current.text += `\n${line}`;
      if (!current.exempt && f_validExemptLine(line)) current.exempt = true;
    }
  }
  return entries;
}

// 私有：「没有专用用例」问题行（REQ-20260916-008）——写明规格编号、被复用的用例（引用块里登记
// 的测试文件与方法，多条逐个列出；登记内容不可解析时如实说明）与豁免/补块的标准形态。
// BUG-20261221-009：条目范围内没有任何引用块时（无红灯声明收尾形态）如实说明「没有用例引用」，
// 不再误报「登记内容不可解析」。
function f_noDedicatedCaseProblem(id, entry) {
  const parsed = entry.refEntries.filter(Boolean);
  const reuse = parsed.length
    ? `只复用了 ${parsed.map((ref) => `\`${ref.path}\` 的 \`${ref.method}\``).join('、')}`
    : entry.refEntries.length
      ? '复用了条目下引用块指向的用例，登记内容不可解析'
      : '条目范围内没有用例引用';
  return `规格 ${id} 没有专用用例（条目范围内没有 ##### SC-xx 用例说明块，${reuse}）：`
    + '请在该规格条目内补「##### SC-数字 用例名」说明块，或写一行「豁免专用用例：理由」（全角冒号、理由非空）豁免';
}

// 内部：包内协作——README 规格清单的编号清单（保序；无编号规格时为空表）。除映射核验外，
// REQ-20261211-006 SPEC-03 的「做」结论也用它核对引用的规格编号是否落在规格清单里。
export function i_readmeSpecIds(readme) {
  return f_readmeSpecItems(readme).map((item) => item.id);
}

// 内部：包内协作——用例文档各规格条目内的 SC 用例说明块编号清单（按规格编号归组为 Map，
// 条目内与跨条目都保序去重）。REQ-20261212-003 场景核验「对应」引用的 SC 编号核对用——
// 沿用既有条目解析记录编号清单，不另造第二套解析。
export function i_caseSpecScIds(cases) {
  const byId = new Map();
  for (const entry of f_caseSpecEntries(cases)) {
    byId.set(entry.id, [...new Set([...(byId.get(entry.id) || []), ...entry.scBlockIds])]);
  }
  return byId;
}

// 内部：包内协作——refine done 上报的规格映射核验（REQ-20261201-001 SPEC-03）。readme 与
// cases 分别是提交版本里 README.md 与用例文档的原文。返回 { ok, problems, itemCount, exempted }：
// ok = 是否全部一致；problems 是逐条人话原因（含不一致的规格编号），由调用方并入退回信息；
// itemCount = README 带编号规格的项数（0 表示无编号规格、没有映射要求），供调用方写
// 「N 项规格均有对应用例」这类反馈（REQ-20261201-003 开发上报复用）；exempted = 写了有效豁免行
// 而放行的规格编号清单（REQ-20260916-008），供调用方在反馈里注明「豁免通过」。
// noRedDeclared（BUG-20261221-009）：本次收尾携带理由合规的无红灯声明时置 true——豁免「每项规格
// 至少一个用例引用」的检查，其余要求保持（同编号条目、完整规格文字一致、专用用例块或有效豁免行、
// 编号重复、多余条目）；分析侧由 refine done 的声明直接传入，开发上报侧按分析阶段落账的声明
//（i_latestAnalysisTestResult 的 declared 形态）套用同一豁免。缺省 false 行为不变。
export function i_verifySpecMapping({ readme, cases, noRedDeclared = false } = {}) {
  const items = f_readmeSpecItems(readme);
  if (!items.length) return { ok: true, problems: [], itemCount: 0, exempted: [] }; // README 没有编号规格清单：没有映射要求
  const problems = [];
  const exempted = [];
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
    // BUG-20261221-009：无红灯声明收尾形态豁免「每项规格至少一个用例引用」；引用块出现（如开发
    // 新增已登记用例）时走常规核对，专用用例块或有效豁免行要求两种形态都保持。
    if (!entry.refs && !noRedDeclared) {
      problems.push(`规格 ${item.id} 没有用例引用（code-ref-js / code-ref-swift）`);
    } else if (!entry.scBlocks) {
      // REQ-20260916-008：有引用而没有自己的用例说明块 = 没有专用用例；有效豁免行放行并记录编号。
      if (entry.exempt) exempted.push(item.id);
      else problems.push(f_noDedicatedCaseProblem(item.id, entry));
    }
  }
  const extra = entries.filter((entry) => !items.some((item) => item.id === entry.id))
    .filter((entry, index, all) => all.findIndex((first) => first.id === entry.id) === index);
  for (const entry of extra) problems.push(`用例文档的规格编号 ${entry.id} 不在 README 规格清单中`);
  return { ok: problems.length === 0, problems, itemCount: items.length, exempted };
}
