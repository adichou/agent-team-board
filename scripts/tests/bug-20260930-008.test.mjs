#!/usr/bin/env node
// BUG-20260930-008 内测页面 What's New 区域与「同步到 ASC」按钮删除不显示 —— 测试：
//   G1 What's New 展示区移除（容器 bld-beta-wn / 标题行 / 摘要引用 / 同步状态 / 自动同步
//      提示），死样式规则一并清理；
//   G2 「同步 What's New 到 ASC / 重试同步」按钮与其前端动作（doBetaInfoSync、事件绑定、
//      已发布只读控件清单项）移除，无悬空入口；
//   G3 范围锚定（本单只删 What's New 相关展示）：版本信息（版本号 / 构建号只读）与
//      下一步指引保留；
//   G4 i18n 中英同步：随界面删除的词条从 EN / EN_DYNAMIC 清理；仍被其他界面使用的词条
//     （重试同步 / 同步中…）保留；
//   G5 服务端行为不变：/beta/info 路由与 CHANGELOG 自动同步（REQ-20260930-003）不受影响。
// 用法：node scripts/tests/bug-20260930-008.test.mjs

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '../web/i18n.js';

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');
const buildJs = fs.readFileSync(path.join(webRoot, 'build.js'), 'utf8');
const serverSrc = fs.readFileSync(path.join(webRoot, '..', 'server.mjs'), 'utf8');
const i18nSrc = fs.readFileSync(path.join(webRoot, 'i18n.js'), 'utf8');
const styleCss = fs.readFileSync(path.join(webRoot, 'style.css'), 'utf8');
const I18N = globalThis.ATBI18N;
const { EN, EN_DYNAMIC } = I18N._dict;

/* ---------- G1 What's New 展示区移除 ---------- */

t("G1a 内测页签不再渲染 What's New 区域容器与摘要引用（bld-beta-wn* 全清）", () => {
  assert.ok(!buildJs.includes('bld-beta-wn'), 'build.js 不应再含 bld-beta-wn 容器 / bld-beta-wn-text 摘要类');
});

t("G1b What's New 标题行、同步状态与自动同步提示文案移除", () => {
  assert.ok(!buildJs.includes("What's New（自动取 CHANGELOG"), '标题行「What\'s New（自动取 CHANGELOG 同步到 TestFlight）」应删除');
  assert.ok(!buildJs.includes('已同步（来源：'), '同步状态「✓ 已同步（来源：…）」应删除');
  assert.ok(!buildJs.includes("What's New 将在构建处理完成后"), '提示「What\'s New 将在构建处理完成后自动取 CHANGELOG 同步」应删除');
});

t('G1c style.css 死样式清理（bld-beta-wn-text）', () => {
  assert.ok(!styleCss.includes('.bld-beta-wn-text'), '样式规则应随展示区一并删除');
});

/* ---------- G2 同步按钮与前端动作移除 ---------- */

t('G2a 「同步 What\'s New 到 ASC / 重试同步」按钮入口全清（data-beta-info 无任何出现）', () => {
  assert.ok(!buildJs.includes('data-beta-info'), '渲染、事件绑定与只读控件清单中的 data-beta-info 应全部移除');
  assert.ok(!buildJs.includes("同步 What's New 到 ASC"), '按钮文案应删除');
});

t('G2b doBetaInfoSync 前端动作移除（无悬空函数 / 事件接线）', () => {
  assert.ok(!buildJs.includes('doBetaInfoSync'), '同步动作函数及其事件绑定应删除');
  assert.ok(!buildJs.includes('版本信息同步失败'), '其 toast 文案应删除');
});

/* ---------- G3 范围锚定：仅删 What's New 展示 ---------- */

t('G3a 版本信息（版本号 / 构建号只读）保留', () => {
  assert.match(buildJs, /取自版本计划，只读/, '版本号只读标注保留');
  assert.match(buildJs, /（自动生成，只读）/, '构建号只读标注保留');
  assert.match(buildJs, /bld-beta-facts/, '版本信息事实行容器保留');
});

t('G3b 下一步指引（REQ-20260930-003）保留', () => {
  assert.match(buildJs, /到 TestFlight 把构建/, '下一步指引文案保留');
  assert.match(buildJs, /data-beta-push/, '内测推送按钮保留');
});

/* ---------- G4 i18n 中英同步 ---------- */

t('G4a 随界面删除的词条从词典清理（EN 静态 + EN_DYNAMIC 动态）', () => {
  const goneEN = [
    "What's New（自动取 CHANGELOG 同步到 TestFlight）",
    "同步 What's New 到 ASC",
    "What's New 将在构建处理完成后自动取 CHANGELOG 同步",
    "✓ What's New 已同步到 ASC",
    '△ 未找到 CHANGELOG 对应版本小节（不写空文本）',
  ];
  const goneDyn = [
    '✓ 已同步（来源：◇）',
    "✕ What's New 同步失败：◇",
    '✕ 版本信息同步失败：◇',
  ];
  const leftover = [...goneEN.filter((k) => k in EN), ...goneDyn.filter((k) => k in EN_DYNAMIC)];
  assert.deepEqual(leftover, [], `界面已删词条应从词典清理：${leftover.join('、')}`);
});

t('G4b 仍被其他界面使用的词条保留（重试同步 / 同步中…）', () => {
  assert.ok('重试同步' in EN, '文档后台同步横幅仍用「重试同步」');
  assert.ok('同步中…' in EN, '远端同步按钮仍用「同步中…」');
});

t('G4c i18n 注释含本单锚点', () => {
  assert.ok(i18nSrc.includes('BUG-20260930-008'), 'i18n.js 应有 BUG-20260930-008 注释锚点');
});

/* ---------- G5 服务端行为不变 ---------- */

t('G5 服务端 /beta/info 路由与 CHANGELOG 自动同步保留（本单只删界面展示）', () => {
  assert.match(serverSrc, /pathname === '\/api\/build\/version\/beta\/info'/, 'info 路由保留');
  assert.match(serverSrc, /syncWhatsNewFromChangelog/, 'CHANGELOG 驱动自动同步链路保留');
});

/* ---------- 运行 ---------- */

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`✓ ${name}`);
  } catch (e) {
    failed += 1;
    console.error(`✕ ${name}\n  ${e && e.stack ? e.stack.split('\n').slice(0, 6).join('\n  ') : e}`);
  }
}
console.log(`\n共 ${cases.length} 例${failed ? `，失败 ${failed} 例` : '，全部通过'}`);
process.exit(failed ? 1 : 0);
