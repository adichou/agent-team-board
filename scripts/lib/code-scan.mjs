// REQ-20261218-004 注释与字符串感知的结构扫描公共层：从 case-source.mjs 下放的纯函数集合，
// 供各栈 code-parser（stack-support/<lang>/code-parser.mjs）与 case-source 的 Java / Swift
// 兜底解析共用。全部是等长掩码 / 下标配对类的纯文本操作：掩码文本与原文下标对齐，切片、
// 紧邻注释提取都在原文上进行；不读文件、不执行代码。
//   - i_maskStructure：注释与字符串按等长掩码（换行保留），返回掩码文本并回填注释区间；
//   - i_scanDeclarations：掩码文本上的方法声明定位（Swift 以 func 引导，Java 按名称 + 括号形态）；
//   - i_matchPair / i_skipSignature（及内部 f_prevWord）：括号配对、签名区跳过与调用形态排除；
//   - i_adjacentComment（及内部 f_lineIndex / f_lineOf）：紧邻方法级注释与行号定位。
// 语义与下放前逐字一致（case-source 原实现搬移），调用方行为不变。

// 注释与字符串按等长掩码（换行保留）：掩码文本上的标识符/括号/花括号扫描不再受字面量干扰。
// comments 回填扫描中遇到的注释区间（start / end 为原文下标）。
export function i_maskStructure(source, comments, lang) {
  const out = source.split('');
  const isSwift = lang === 'swift';
  const n = source.length;
  let i = 0;
  while (i < n) {
    const ch = source[i];
    if (ch === '/' && source[i + 1] === '/') {
      const i_start = i;
      while (i < n && source[i] !== '\n') { out[i] = ' '; i++; }
      comments.push({ start: i_start, end: i });
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      const i_start = i;
      let depth = 0;
      while (i < n) {
        if (isSwift && source[i] === '/' && source[i + 1] === '*') { out[i] = ' '; out[i + 1] = ' '; depth++; i += 2; continue; }
        if (source[i] === '*' && source[i + 1] === '/') {
          out[i] = ' ';
          out[i + 1] = ' ';
          i += 2;
          depth--;
          if (depth <= 0) break;
          continue;
        }
        if (source[i] !== '\n') out[i] = ' ';
        i++;
      }
      comments.push({ start: i_start, end: Math.min(i, n) });
      continue;
    }
    if (ch === '"' || (!isSwift && ch === "'")) {
      const triple = isSwift && source.startsWith('"""', i);
      const quote = triple ? '"""' : ch;
      i += quote.length;
      while (i < n) {
        if (source[i] === '\\') { out[i] = ' '; if (i + 1 < n && source[i + 1] !== '\n') out[i + 1] = ' '; i += 2; continue; }
        if (source.startsWith(quote, i)) { for (let k = 0; k < quote.length; k++) out[i + k] = ' '; i += quote.length; break; }
        if (source[i] !== '\n') out[i] = ' ';
        i++;
      }
      continue;
    }
    i++;
  }
  return out.join('');
}

// 掩码文本上的方法声明定位：Swift 以 func 关键字引导；Java 以名称 + 括号形态定位
//（排除成员调用 new Foo( / Foo::bar / obj.bar），括号配对后要求签名字符后紧跟方法体花括号。
export function i_scanDeclarations(masked, method, isSwift) {
  const found = [];
  const re = isSwift ? /func\s+([A-Za-z_$][A-Za-z0-9_$]*)/g : /([A-Za-z_$][A-Za-z0-9_$]*)[ \t]*\(/g;
  for (let m = re.exec(masked); m; m = re.exec(masked)) {
    if (m[1] !== method) continue;
    if (!isSwift) {
      const prev = masked[m.index - 1];
      if (prev === '.' || prev === ':') continue;
      if (f_prevWord(masked, m.index) === 'new') continue;
    }
    const open = isSwift ? masked.indexOf('(', re.lastIndex) : m.index + m[0].length - 1;
    if (open === -1) continue;
    const closeParen = i_matchPair(masked, open, '(', ')');
    if (closeParen === -1) continue;
    const bodyOpen = i_skipSignature(masked, closeParen + 1, isSwift);
    if (bodyOpen === -1) continue;
    const bodyClose = i_matchPair(masked, bodyOpen, '{', '}');
    if (bodyClose === -1) continue;
    found.push({ start: masked.lastIndexOf('\n', m.index - 1) + 1, end: bodyClose + 1 });
  }
  return found;
}

// 名称前的上一个非空词（new Foo( 归因用）：无则返回空串。
function f_prevWord(text, index) {
  let end = index;
  while (end > 0 && /\s/.test(text[end - 1])) end--;
  const i_start = end - 1;
  if (i_start < 0 || !/[A-Za-z0-9_$]/.test(text[i_start])) return '';
  let begin = i_start;
  while (begin > 0 && /[A-Za-z0-9_$]/.test(text[begin - 1])) begin--;
  return text.slice(begin, end);
}

// 闭括号与参数列表之间的签名区跳过：仅允许空白与类型表达字符，其余（如 `;`、其他语句）拒绝。
export function i_skipSignature(text, from, isSwift) {
  const allowed = isSwift ? /[A-Za-z0-9_$<>,.?&:[\]()\- \t\r\n]/ : /[A-Za-z0-9_$.,&<[\] \t\r\n]/;
  let i = from;
  while (i < text.length) {
    const c = text[i];
    if (c === '{') return i;
    if (!allowed.test(c)) return -1;
    i++;
  }
  return -1;
}

// 从开符号起做深度配对，返回匹配闭符号下标；不配对返回 -1。
export function i_matchPair(text, openIndex, openCh, closeCh) {
  let depth = 0;
  for (let i = openIndex; i < text.length; i++) {
    if (text[i] === openCh) depth++;
    else if (text[i] === closeCh) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

// 紧邻方法级注释：结束行恰为方法起始行前一行、且注释起始行行首仅空白的最后一条注释；无则 null。
export function i_adjacentComment(source, comments, i_start) {
  const index = f_lineIndex(source);
  const startLine = f_lineOf(index, i_start);
  let best = null;
  for (const c of comments) {
    if (f_lineOf(index, c.end) !== startLine - 1) continue;
    const lineStartOffset = index[f_lineOf(index, c.start)];
    if (source.slice(lineStartOffset, c.start).trim() !== '') continue;
    best = c;
  }
  return best;
}

function f_lineIndex(source) {
  const index = [0];
  for (let i = 0; i < source.length; i++) {
    if (source[i] === '\n') index.push(i + 1);
  }
  return index;
}

function f_lineOf(index, offset) {
  let low = 0;
  let high = index.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (index[mid] <= offset) low = mid;
    else high = mid - 1;
  }
  return low;
}
