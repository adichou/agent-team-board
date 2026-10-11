import assert from 'node:assert/strict';
import { bootBoardActionEnvironment, runCases } from './utils.mjs';

// 条目文档纯规则 action 口径行为用例（自 doc-ctx-discuss 系列与相关 BUG 用例移植）：
// 源行块解析 / 配对校验 / 选区行换算 / 引用路径 / 引用文案已收归 items action
//（REQ-20260909-014 / REQ-20260914-004 / BUG-20260914-019），此处直调真实导出。

// 公共夹具：标题/段落/列表（缩进栅栏+松散跨空行+懒续行）/表格/引用跨空行分块/围栏长度/
// 异族列表相邻/hr（与 marked 顶层节点 1:1 对齐的各形态；行号注释为 1 基源行号）。
const md = [
  '# 标题',          // 1
  '',                // 2
  '第一段第一行',     // 3
  '第一段第二行',     // 4
  '',                // 5
  '- 项目一',        // 6
  '- 项目二',        // 7
  '  ```js',         // 8（缩进栅栏并入列表块）
  '  const x = 1;',  // 9
  '  ```',           // 10
  '',                // 11
  '- 松散项一',      // 12（空行分隔的松散列表仍是一个块）
  '',                // 13
  '- 松散项二',      // 14
  '',                // 15
  '| 列A | 列B |',   // 16
  '| -- | -- |',     // 17
  '| a1 | b1 |',     // 18
  '',                // 19
  '> 引用行',        // 20
  '',                // 21
  '> 另一引用',      // 22（空行分隔：两个 blockquote）
  '',                // 23
  '```',             // 24
  '代码一',          // 25
  '```',             // 26
  '',                // 27
  '````',            // 28（四反引号围栏，内含三反引号不误闭）
  '内含 ``` 三反引号', // 29
  '````',            // 30
  '',                // 31
  '1. 有序项',       // 32
  '- 无序项',        // 33（异族列表相邻：顶层新块）
  '',                // 34
  '---',             // 35
  '',                // 36
  '- 列表项',        // 37
  '懒续行段落',      // 38（段后未缩进懒续行并入列表块）
  '',                // 39
  '尾段',            // 40
].join('\n');

/**
 * 场景：parseDocBlocks 1 基源行块解析 + docBlockMatches 配对校验。
 * 输入：覆盖全部块形态的公共夹具；配对校验以「删标记后子序列」的正反例驱动。
 * 预期：
 *   - 标题 / hr 单行成块；段落跨行合并；列表吸收缩进栅栏与懒续行；松散列表跨空行合并；
 *     表格连续行成块；引用跨空行分块；围栏按开栏记号长度收束；异族列表相邻分块
 *   - start/end 为 1 基闭区间；配对校验对渲染文本（去标记）命中、对无关文本不命中
 * 单号：REQ-20260909-014（移植自 doc-ctx-discuss-20260909-014 T1/T2）
 */
async function parseAndMatch() {
  const environment = await bootBoardActionEnvironment();
  try {
    const { parseDocBlocks, docBlockMatches } = environment.exports.items;
    // 跨 realm：VM 返回对象 deepEqual 前先 JSON 归一
    const hostOf = (v) => JSON.parse(JSON.stringify(v));
    const blocks = parseDocBlocks(md).map(hostOf);
    const at = (start) => blocks.find((b) => b.start === start);
    assert.deepEqual(at(1), { kind: 'heading', start: 1, end: 1, text: '# 标题' }, '标题单行成块');
    assert.deepEqual(at(3), { kind: 'para', start: 3, end: 4, text: '第一段第一行\n第一段第二行' }, '段落跨行合并');
    assert.equal(at(6).kind, 'list', '列表成块');
    assert.equal(at(6).end, 14, '缩进栅栏并入列表块且松散列表跨空行同族合并（6–14 一个块）');
    assert.equal(at(12), undefined, '12–14 不再是独立块（并入上方松散列表）');
    assert.equal(at(16).kind, 'table', '表格成块');
    assert.deepEqual(
      [at(20).kind, at(22).kind], ['quote', 'quote'],
      '引用跨空行分为两个 blockquote',
    );
    assert.equal(at(24).kind, 'fence', '围栏成块');
    assert.equal(at(28).end, 30, '四反引号围栏按开栏记号长度收束（28–30）');
    assert.equal(at(32).end, 32, '有序列表独立成块');
    assert.equal(at(33).kind, 'list', '无序列表独立成块（异族列表相邻分块）');
    assert.equal(at(35).kind, 'hr', 'hr 单行成块');
    assert.equal(at(37).end, 38, '段后未缩进懒续行并入列表块（37–38）');
    assert.equal(at(40).kind, 'para', '尾段成块');

    assert.equal(docBlockMatches('第一段第一行 第一段第二行', '第一段第一行\n第一段第二行'), true, '渲染文本是块源文本子序列（命中）');
    assert.equal(docBlockMatches('完全无关的内容', '第一段第一行'), false, '无关文本不命中');
    assert.equal(docBlockMatches('', '---'), true, '无文本元素（hr 等）恒命中');
    console.log('✓ parseDocBlocks/docBlockMatches：全块形态 1 基解析与配对校验正确');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：docSelLines 选区行换算（段落 / 围栏内精确到行，其余取整块）。
 * 输入：段落块内第二行选中、围栏块内代码行选中、列表块内选中文本三类。
 * 预期：段落按 beforeText 换行数推进起点；围栏跳过首行围栏行；非段落 / 围栏取整块范围。
 * 单号：REQ-20260909-014
 */
async function selectionLines() {
  const environment = await bootBoardActionEnvironment();
  try {
    const { docSelLines } = environment.exports.items;
    const hostOf = (v) => JSON.parse(JSON.stringify(v));
    // beforeText 为选区前渲染文本（含行尾换行）；段落 / 围栏按换行推进精确到行
    assert.deepEqual(
      hostOf(docSelLines(3, 4, 'para', '第一段第一行\n', '第一段第二行')),
      { start: 4, end: 4 },
      '段落内第二行选中精确定位',
    );
    assert.deepEqual(
      hostOf(docSelLines(24, 26, 'fence', '', '代码一')),
      { start: 25, end: 25 },
      '围栏内代码行选中跳过围栏行',
    );
    assert.deepEqual(
      hostOf(docSelLines(6, 10, 'list', '', '任意')),
      { start: 6, end: 10 },
      '非段落 / 围栏取整块范围',
    );
    console.log('✓ docSelLines：段落 / 围栏精确到行，其余取整块');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：docRefPath 引用路径三态 + buildDocRef 自包含引用文案。
 * 输入：需求单 / 独立 Bug / 归属需求 Bug 的路径组装；有选中 / 无选中 / Bug 单的引用组装。
 * 预期：
 *   - 路径：requirements/<单号>/、bugs/<单号>/、requirements/<REQ>/bugs/<单号>/；无项目根给相对路径
 *   - 文案：分区标记 + 单号 / 文档名 / 行范围（单行与区间两种表述）/ 路径 / 原文（可省）/
 *     「讨论要求」三条 commit 约定；末尾恰一个换行
 * 单号：REQ-20260914-004 / BUG-20260913-003 / BUG-20260914-019（移植自 doc-ctx-discuss 系列行为用例）
 */
async function docRefBuilding() {
  const environment = await bootBoardActionEnvironment();
  try {
    const { docRefPath, buildDocRef } = environment.exports.items;

    assert.equal(
      docRefPath('/Users/x/proj', 'REQ-20260909-014', 'design.md'),
      '/Users/x/proj/agent-team-board/data/requirements/REQ-20260909-014/design.md',
      '需求单路径',
    );
    assert.equal(
      docRefPath('/Users/x/proj', 'BUG-20260913-003', 'README.md', null),
      '/Users/x/proj/agent-team-board/data/bugs/BUG-20260913-003/README.md',
      '独立 Bug 路径',
    );
    assert.equal(
      docRefPath('/Users/x/proj', 'BUG-20260913-003', 'test-cases.md', 'REQ-20260909-014'),
      '/Users/x/proj/agent-team-board/data/requirements/REQ-20260909-014/bugs/BUG-20260913-003/test-cases.md',
      '归属需求 Bug 路径',
    );
    assert.equal(docRefPath('', 'BUG-20260913-003', 'design.md', null), 'agent-team-board/data/bugs/BUG-20260913-003/design.md', '无项目根给相对路径');

    const ref = buildDocRef({
      id: 'REQ-1', name: 'design.md',
      path: docRefPath('/Users/x/proj', 'REQ-1', 'design.md'),
      start: 3, end: 4, text: '原文片段',
    });
    assert.match(ref, /【文档讨论引用】/, '应含分区标记');
    assert.match(ref, /REQ-1 \/ design\.md 第 3–4 行/, '应含单号 / 文档名 / 行区间');
    assert.match(ref, /文档：\/Users\/x\/proj\//, '应含完整路径');
    assert.match(ref, /原文：\n原文片段/, '应含原文');
    assert.match(ref, /【讨论要求】请在本轮及后续讨论中遵守：/, '应含讨论要求标题');
    assert.match(ref, /同轮同步执行 git commit/, '指令①：同轮同步 commit');
    assert.match(ref, /commit message 须包含/, '指令②：message 口径');
    assert.ok(ref.includes('REQ-1'), '指令②：条目单号动态携带');
    assert.match(ref, /commit log 与 commit 号/, '指令③：回显 commit 口径');
    assert.equal(ref.endsWith('\n'), true, '末尾恰一个换行（粘贴后光标在新行）');
    assert.equal(ref.endsWith('\n\n'), false, '不得以空行结尾');

    const single = buildDocRef({ id: 'REQ-1', name: 'README.md', path: '/p/README.md', start: 42, end: 42, text: null });
    assert.match(single, /第 42 行(?!–)/, '单行范围不带区间符号');
    assert.doesNotMatch(single, /原文：/, '无选中不含原文段');
    assert.equal(single.endsWith('\n'), true, '无选中同样以单换行结尾');

    const bugRef = buildDocRef({ id: 'BUG-20260913-003', name: 'README.md', path: '/p/README.md', start: 5, end: 6, text: null });
    assert.match(bugRef, /BUG-20260913-003 \/ README\.md 第 5–6 行/, 'Bug 单同口径（不按文档名分支）');
    console.log('✓ docRefPath/buildDocRef：路径三态与自包含引用文案口径正确');
  } finally {
    await environment.dispose();
  }
}

await runCases([parseAndMatch, selectionLines, docRefBuilding]);
