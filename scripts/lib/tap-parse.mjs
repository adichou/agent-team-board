// TAP 输出失败用例解析（纯函数叶子模块，不导入本包其他模块）。
// 定时全量测试、发布前 main 全量测试与开发合回后全量测试共用同一解析实现；原先落在
// cron-tasks.mjs 里经再导出保持既有引用面不变。独立成叶子模块的原因：batch.mjs 要用同一
// 解析器，而 cron-tasks.mjs 静态依赖 core.mjs、core.mjs 又静态依赖 batch.mjs——batch 若
// 直接引 cron-tasks 会构成依赖循环（atb/no-import-cycles 的下沉指引）。
// 解析 TAP 输出中的失败用例（名称 / 所在文件 / 错误信息；取 not ok 块的 YAML 面）。
// 除断言现场里的 message: / at: 之外，兼容 node --test 失败块的 location:（'./文件:行:列'）
// 与 error: 字段——先出现的字段优先。错误信息写成 YAML 块标量（`error: |-` / `message: |-`
// 等形式，断言正文在后续缩进行）时收集缩进内容行作为信息正文，不把 `|-` 指示符当成整条信息；
// 单行形态与 location: 解析结果不变。
export function i_parseTapFailures(text) {
  const lines = String(text || '').split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^not ok\s+\d*\s*-?\s*(.*)$/);
    if (!m) continue;
    const name = m[1].trim();
    let message = '';
    let file = '';
    for (let j = i + 1; j < Math.min(lines.length, i + 40); j++) {
      const line = lines[j];
      if (/^(ok|not ok|#)\b/.test(line)) break; // 下一条断言 / 汇总段：本条结束
      if (line.trim() === '...') break;
      if (line.trim() === '---') continue;
      const bm = line.match(/^(\s+)(?:message|error):\s*\|[+-]?\s*$/); // 块标量指示行（如 `error: |-`）
      if (bm && !message) {
        const block = f_collectBlockScalar(lines, j + 1, bm[1].length);
        message = block.text;
        j = block.end - 1; // 块结束行交回既有逐行扫描
        continue;
      }
      const mm = line.match(/^\s+message:\s*(.*)$/);
      if (mm && !message) message = i_stripQuotes(mm[1].trim());
      const em = line.match(/^\s+error:\s*(.*)$/);
      if (em && !message) message = i_stripQuotes(em[1].trim());
      const am = line.match(/^\s+at:[^(]*\(([^)]+)\)/);
      if (am && !file) file = am[1].replace(/:\d+(?::\d+)?$/, '').trim();
      const lm = line.match(/^\s+location:\s*(.*)$/);
      if (lm && !file) file = i_stripQuotes(lm[1].trim()).replace(/:\d+(?::\d+)?$/, '').replace(/^\.\//, '').trim();
    }
    out.push({ name, file, message, itemId: null, itemStatus: null, excluded: false, excludeReason: '', rerunRounds: 0 });
  }
  return out;
}

// 包内协作：从 YAML 块标量指示行的下一行起收集缩进内容行。块缩进按指示行前导空白计；内容行
// 的块缩进取全部非空内容行中的最小缩进——node --test 按固定基础缩进原样输出错误文本，正文
// 首行自带前导空格时首行会比后续行多缩进，按首个非空行切片会把后续行行首字符一起切掉（首行
// 多缩时次行变 EVEN、缩进更少时整行丢失），取最小缩进则各行的额外缩进原样保留、任何一行的
// 字符都不丢。信息正文按行拼接；块内空行保留（信息里的空行属于断言现场），尾部空行按块标量
// 收尾口径不进信息。遇到缩进不超过指示行的行（下一个 YAML 字段或面结束标记）即块结束，返回
// { text, end }——end 指向该结束行的下标。
function f_collectBlockScalar(lines, start, keyIndent) {
  let end = start;
  let contentIndent = -1;
  for (let k = start; k < lines.length; k++) {
    const line = lines[k];
    if (!line.trim()) { end = k + 1; continue; }
    const indent = line.length - line.trimStart().length;
    if (indent <= keyIndent) break;
    if (contentIndent < 0 || indent < contentIndent) contentIndent = indent;
    end = k + 1;
  }
  const body = [];
  for (let t = start; t < end; t++) {
    const line = lines[t];
    if (!line.trim()) { body.push(''); continue; }
    body.push(contentIndent > 0 ? line.slice(contentIndent) : line);
  }
  while (body.length && !body[body.length - 1].trim()) body.pop();
  return { text: body.join('\n'), end };
}

// 包内协作：剥掉 YAML 单值两侧的成对引号（node --test 对含空格文本会加引号输出）。
export function i_stripQuotes(s) {
  const t = String(s || '');
  if ((t.startsWith("'") && t.endsWith("'")) || (t.startsWith('"') && t.endsWith('"'))) return t.slice(1, -1);
  return t;
}
