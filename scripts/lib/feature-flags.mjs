// REQ-20261211-007 需求特性开关：登记文件读写与机器标记（lib 包内协作——worktree.mjs 合回登记、
// server.mjs 只读接口消费；前端创建需求单时按同格式拼标记行，格式一致性由 SC-3 / SC-6 全链
// 用例端到端保证）。
// 登记文件固定为项目看板数据目录下的 data/requirements/feature-flags.json（README 登记文件
// 口径：JSON，UTF-8），每条记录四字段：sourceReq（原始需求编号）、sourceTitle（原始需求标题）、
// flagReq（特性开关加入的对应需求条目编号）、addedAt（加入时间 ISO 8601）。外壳 { version, flags }
// 沿现有 JSON 存储惯例；i_listItems 按目录过滤（读不到 status.json 的路径跳过），该文件不会被
// 误读为条目。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { i_writeJsonAtomic } from './core-base.mjs';

// 私有：登记文件固定位置（dataDir 为板根 agent-team-board 目录）。
function f_featureFlagFile(dataDir) {
  return path.join(dataDir, 'data', 'requirements', 'feature-flags.json');
}

// 内部：包内协作——读登记清单。永不抛错，三态返回：
//   { state:'ok', flags }    文件存在且为合法 JSON（flags 数组，异常形状兜底为空数组）
//   { state:'missing' }      文件不存在（按空清单处理，README SC-4 异常流程口径）
//   { state:'broken', reason } 文件存在但解析失败（非法 JSON 等；调用方展示失败态）
export function i_readFeatureFlagRegistry(dataDir) {
  const file = f_featureFlagFile(dataDir);
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (e) {
    if (e && e.code === 'ENOENT') return { state: 'missing', flags: [] };
    return { state: 'broken', reason: String(e && e.message ? e.message : e) };
  }
  try {
    const data = JSON.parse(text);
    return { state: 'ok', flags: Array.isArray(data?.flags) ? data.flags : [] };
  } catch (e) {
    return { state: 'broken', reason: String(e && e.message ? e.message : e) };
  }
}

// 内部：包内协作——原子写登记清单（数组包裹 + version 字段）。返回写入的完整文档对象。
export function i_writeFeatureFlagRegistry(dataDir, flags) {
  const doc = { version: 1, flags: Array.isArray(flags) ? flags : [] };
  i_writeJsonAtomic(f_featureFlagFile(dataDir), doc);
  return doc;
}

// 内部：包内协作——把一条登记记录并入清单（幂等：flagReq 为键，已有同键记录原样保留）。
// 返回是否发生变化（调用方据此决定是否需要提交）。
export function i_appendFeatureFlag(flags, row) {
  if (flags.some((it) => it.flagReq === row.flagReq)) return false;
  flags.push({
    sourceReq: row.sourceReq,
    sourceTitle: row.sourceTitle,
    flagReq: row.flagReq,
    addedAt: row.addedAt,
  });
  return true;
}

// 内部：包内协作——从清单移除一组对应需求条目编号的记录（记录不存在时如实跳过，README
// SC-6 异常流程口径）。返回是否发生变化。
export function i_removeFeatureFlags(flags, flagReqs) {
  const drop = new Set(flagReqs);
  const kept = flags.filter((it) => !drop.has(it.flagReq));
  if (kept.length === flags.length) return false;
  flags.length = 0;
  flags.push(...kept);
  return true;
}

// ---------- 机器标记行（创建需求单时写入描述，合回登记的唯一判定依据；不依赖标题文本） ----------
// 增加开关单：<!-- atb:feature-flag source=REQ-xxx -->
// 去掉开关单：<!-- atb:feature-flag-remove source=REQ-xxx flag=REQ-yyy; source=... flag=... -->
// 格式的构造侧在前端（浏览器只能加载 scripts/web 下的模块）：actions/items.mjs 的
// f_createFeatureFlagItem / f_removeFeatureFlagItems 与此各持一份，一致性由 SC-3 / SC-6
// 全链用例（页面创建 → 真实 CLI 合回 → 登记）端到端保证。

// 内部：包内协作——解析条目 README / 描述文本里的特性开关机器标记行。未命中返回 null；
// 命中返回 { kind:'add', sourceReq } 或 { kind:'remove', removals:[{ sourceReq, flagReq }] }。
// 标记残缺（无 source / remove 无 flag）按未命中处理（不误登记）。
export function i_featureFlagMarkOf(text) {
  const m = /<!--\s*atb:feature-flag(-remove)?\s+([\s\S]*?)-->/.exec(String(text || ''));
  if (!m) return null;
  const segments = m[2].split(';').map((s) => s.trim()).filter(Boolean);
  if (m[1]) {
    const removals = [];
    for (const seg of segments) {
      const pair = /^(source)=(\S+)\s+(flag)=(\S+)$/.exec(seg);
      if (pair) removals.push({ sourceReq: pair[2], flagReq: pair[4] });
    }
    return removals.length ? { kind: 'remove', removals } : null;
  }
  const pair = /^source=(\S+)$/.exec(segments[0] || '');
  return pair ? { kind: 'add', sourceReq: pair[1] } : null;
}
