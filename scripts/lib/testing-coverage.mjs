// REQ-20261007-001：以内容基线确定完整函数范围；工具计数与显示百分比独立。
import { parse } from '@babel/parser';
import { createInstrumenter } from 'istanbul-lib-instrument';
import coverageLibrary from 'istanbul-lib-coverage';

function emptyCoverage(file, source, createTool = createInstrumenter) {
  const tool = createTool({ esModules: true });
  tool.instrumentSync(source, file);
  return tool.lastFileCoverage();
}

function functions(source) {
  const found = [];
  const visit = node => {
    if (!node) return;
    if (/Function|Method/.test(node.type) && node.body) {
      found.push({ start: node.start, end: node.end, loc: node.loc, text: source.slice(node.start, node.end) });
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(visit);
      else if (value && typeof value === 'object' && value.type) visit(value);
    }
  };
  visit(parse(source, { sourceType: 'unambiguous' }));
  return found;
}
const contains = (outer, inner) => {
  const before = (a, b) => a.line < b.line || (a.line === b.line && a.column <= b.column);
  return before(outer.start, inner.start) && before(inner.end, outer.end);
};

function summarize(branches, selectedFunctions) {
  const total = branches.length;
  const covered = branches.filter(branch => branch.count > 0).length;
  return { total, covered, percentage: total ? covered * 100 / total : null,
    complete: covered === total && selectedFunctions.every(fn => fn.executed),
    uncovered: branches.filter(branch => branch.count === 0), functions: selectedFunctions };
}

export function analyzeChangedCoverage({ sources, baseline, coverage, createTool = createInstrumenter }) {
  const allBranches = [], changedBranches = [], allFunctions = [], changedFunctions = [];
  for (const [file, source] of Object.entries(sources)) {
    const shape = emptyCoverage(file, source, createTool);
    const counts = coverage[file] || shape;
    if (counts.path !== file) throw new Error(`覆盖映射文件不一致：${file}`);
    const current = functions(source);
    const previous = functions(baseline[file] || '');
    const changed = current.filter(fn => !previous.some(old => old.text === fn.text));
    const top = text => {
      let result = text;
      for (const fn of functions(text).sort((a, b) => b.start - a.start)) result = result.slice(0, fn.start) + result.slice(fn.end);
      return result;
    };
    const topChanged = top(source) !== top(baseline[file] || '');
    for (const [id, fn] of Object.entries(shape.fnMap)) {
      if (!Number.isInteger(counts.f[id]) || counts.f[id] < 0) throw new Error(`函数覆盖映射缺失或损坏：${file} ${id}`);
      const model = { file, id, name: fn.name, location: fn.loc, executed: counts.f[id] > 0 };
      allFunctions.push(model);
      if (changed.some(item => contains(item.loc, fn.loc))) changedFunctions.push(model);
    }
    for (const [id, branch] of Object.entries(shape.branchMap)) {
      if (!Array.isArray(counts.b[id]) || counts.b[id].length !== shape.b[id].length || counts.b[id].some(n => !Number.isInteger(n) || n < 0)) {
        throw new Error(`分支覆盖映射缺失或损坏：${file} ${id}`);
      }
      const owner = current.filter(fn => contains(fn.loc, branch.loc));
      const included = changed.some(fn => contains(fn.loc, branch.loc)) || (!owner.length && topChanged);
      branch.locations.forEach((location, index) => {
        const position = Number.isInteger(location.start.line) ? location : branch.loc;
        const model = { file, id, index, location: position, count: counts.b[id][index] };
        allBranches.push(model);
        if (included) changedBranches.push(model);
      });
    }
  }
  return { changed: summarize(changedBranches, changedFunctions), all: summarize(allBranches, allFunctions) };
}

// 合并完整源码插桩后的探针；VM 和子进程与本进程共享同一种工具格式。
export function mergeInstrumentedCoverage(reports, sources) {
  const shapes = Object.fromEntries(Object.entries(sources).map(([file, source]) => [file, emptyCoverage(file, source)]));
  const merged = coverageLibrary.createCoverageMap(shapes);
  for (const report of reports) {
    for (const [file, data] of Object.entries(report)) {
      if (!Object.hasOwn(shapes, file)) throw new Error(`覆盖探针越出源码范围：${file}`);
      const expected = shapes[file];
      if (JSON.stringify(data.branchMap) !== JSON.stringify(expected.branchMap) || JSON.stringify(data.fnMap) !== JSON.stringify(expected.fnMap)) {
        throw new Error(`覆盖映射与源码不一致：${file}`);
      }
    }
    merged.merge(report);
  }
  return JSON.parse(JSON.stringify(merged.toJSON()));
}
