// BUG-20261209-004 本单新行为红灯用例：需求页筛选栏图标区分度——「批量操作」触发按钮改扳手线框
// 图标（方框系退场，不再与菜单「全选」的「方框 + 勾」雷同），AI 快捷入口图标随档位切换
// （已接受「文档 + 笔」/ 已计划「</>」/ 待测试「清单 + 勾」，播放圆圈退场），四个图标统一
// 线框规格（16×16、描边 1.6、圆角端点、无实心填充）。读屏名称 / 悬停提示 / 禁用态 / 点击行为
// 不回退（EXPECT-04 为护栏，由既有确认用例守护，见条目 test-cases.md 豁免说明）。
// 真实页面 + 生产前后端（lite 装配：i_openReqBoard 启动真实 atb serve + lite-browser 真实浏览器）。
// 断言约定：判定用 node:assert（红灯必须是断言失败）；就绪等待用 expect。图形事实全部来自页面
// 实测（viewBox、计算样式描边、getBBox 包围盒、getPointAtLength 起讫点、polyline 顶点数、
// 计算样式 fill），不检查源码字符串；隐喻签名用元素类型序列 + 包围盒几何表达，容忍坐标微调。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_boardData, i_item, i_openReqBoard } from '../../lib/lite-board.mjs';
import { i_lane, i_SEL } from '../../lib/req-selectors.mjs';

// 私有：读一个按钮内可见 SVG 的图标事实（规格 + 形状几何）。按钮或 SVG 缺失返回 null；
// 优先取可见的那一棵（实现若整棵替换则恒一棵）。几何用视框单位（getBBox / getPointAtLength），
// 与渲染缩放无关；solidParts 为「计算样式 fill !== none」的后代数（实心部件应为 0）。
async function f_iconFacts(page, buttonSelector) {
  return page.evaluate((sel) => {
    const btn = document.querySelector(sel);
    if (!btn) return null;
    const svgs = [...btn.querySelectorAll('svg')];
    const svg = svgs.find((s) => s.getClientRects().length > 0) || svgs[0];
    if (!svg) return null;
    const style = getComputedStyle(svg);
    const round1 = (n) => Math.round(n * 10) / 10;
    const shapes = [...svg.querySelectorAll('path, polyline, rect, circle, line, polygon')].map((el) => {
      const b = el.getBBox();
      const p0 = el.getPointAtLength(0);
      const pn = el.getPointAtLength(el.getTotalLength());
      return {
        tag: el.tagName.toLowerCase(),
        x: round1(b.x), y: round1(b.y), w: round1(b.width), h: round1(b.height),
        sx: round1(p0.x), sy: round1(p0.y), ex: round1(pn.x), ey: round1(pn.y),
        points: el.tagName.toLowerCase() === 'polyline' ? el.points.numberOfItems : null,
      };
    });
    const rect = svg.getBoundingClientRect();
    return {
      svgCount: svgs.length,
      viewBox: svg.getAttribute('viewBox'),
      width: round1(rect.width), height: round1(rect.height),
      strokeWidth: style.strokeWidth, linecap: style.strokeLinecap, linejoin: style.strokeLinejoin,
      solidParts: [...svg.querySelectorAll('*')].filter((el) => getComputedStyle(el).fill !== 'none').length,
      types: shapes.map((s) => s.tag).join('+'),
      fingerprint: shapes.map((s) => `${s.tag}:${s.x},${s.y},${s.w}x${s.h}`).join('|'),
      shapes,
    };
  }, buttonSelector);
}

// 私有：读一个按钮内 SVG 的元素类型序列（不取几何，用于同构比较，隐藏容器也可读）。
async function f_svgTags(page, buttonSelector) {
  return page.evaluate((sel) => {
    const btn = document.querySelector(sel);
    if (!btn) return null;
    const svg = btn.querySelector('svg');
    if (!svg) return null;
    return [...svg.querySelectorAll('path, polyline, rect, circle, line, polygon')].map((el) => el.tagName.toLowerCase()).join('+');
  }, buttonSelector);
}

// 私有：统一线框规格断言（EXPECT-03 口径）：16×16 视框与渲染尺寸、描边 1.6、圆角端点与折角、
// 无实心填充部件、恰一棵内联 SVG。
function f_assertOutlineSpec(facts, what) {
  assert.ok(facts, `${what}：按钮内应有内联 SVG 图标`);
  assert.equal(facts.svgCount, 1, `${what}：按钮内应恰有一个内联 SVG（既有用例口径，不三棵并存）`);
  assert.equal(facts.viewBox, '0 0 16 16', `${what}：图标应为 16×16 视框`);
  assert.ok(Math.abs(facts.width - 16) <= 0.6 && Math.abs(facts.height - 16) <= 0.6, `${what}：图标渲染尺寸应为 16×16（实测 ${facts.width}x${facts.height}）`);
  assert.equal(facts.strokeWidth, '1.6px', `${what}：描边宽度应为 1.6（实测 ${facts.strokeWidth}）`);
  assert.equal(facts.linecap, 'round', `${what}：端点应为圆角（round）`);
  assert.equal(facts.linejoin, 'round', `${what}：折角应为圆角（round）`);
  assert.equal(facts.solidParts, 0, `${what}：不应有实心填充部件（线框风格，无填充）`);
}

/**
 * 场景：SC-01 批量操作触发按钮改用扳手线框图标（EXPECT-01）——「方框 + 两横线」退场，
 * 与菜单「全选」的「方框 + 勾」不再同构；扳手为对角大形、起笔位于右上（头朝右上、柄向左下）。
 * 输入：【界面】播种一条已接受条目，切已接受档使触发按钮可见。
 * 预期：规格事实（16×16 / 1.6 / round / 无填充）保持；图标不再含 rect 与 polyline 形状、
 * 恰为纯路径；路径包围盒 ≥8×8 且起笔点在右上区域（x≥8、y≤7）；与「全选」图标元素序列不同。
 * 单号：BUG-20261209-004。
 */
test('SC-01 批量操作触发按钮改用扳手线框图标', async function testBatchToggleSwitchesToWrenchOutlineIcon(t) {
  const f = await i_openReqBoard(t, i_boardData({ items: [i_item(1, { status: 'accepted' })] }));
  await expect(f.page.locator(i_SEL.board), '需求列表区应可见').toBeVisible();
  await i_lane(f, 'accepted');
  const toggle = f.page.locator(i_SEL.batchMenuToggle);
  await expect(toggle, '已接受档批量操作触发按钮应可见（显隐规则护栏）').toBeVisible();
  assert.equal(await toggle.getAttribute('aria-label'), '批量操作', '读屏名称护栏：aria-label 应保持「批量操作」');
  const facts = await f_iconFacts(f.page, '#batchMenuToggle');
  f_assertOutlineSpec(facts, '批量操作图标');
  // 旧「方框 + 两横线」退场：不再有方框（rect）与全选式勾折线（polyline），恰为纯路径扳手
  assert.equal(facts.types, 'path', `批量操作图标应为纯路径（扳手线稿）；现状为「${facts.types}」（方框 + 两横线，与全选雷同）`);
  const body = facts.shapes[0];
  assert.ok(body.w >= 8 && body.h >= 8, `扳手主体应为对角大形（包围盒 ≥8×8，实测 ${body.w}x${body.h}）`);
  assert.ok(body.sx >= 8 && body.sy <= 7, `扳手起笔应位于右上区域（头朝右上、柄向左下；实测起笔 ${body.sx},${body.sy}）`);
  // 与「全选」菜单项图标不再同构（元素类型序列不同）
  const selectTags = await f_svgTags(f.page, '#selectOperable');
  assert.notEqual(facts.types, selectTags, `批量操作图标不应与菜单「全选」图标同构（批量=「${facts.types}」，全选=「${selectTags}」）`);
});

/**
 * 场景：SC-02 AI 快捷入口图标随档位切换（EXPECT-02）——已接受档「文档 + 笔」、已计划档
 * 「尖括号 + 斜杆 </>」、待测试档「清单 + 勾」，三档图形两两不同；旧「圆圈 + 实心播放三角」
 * 退场（无 circle 形状、无实心部件）；读屏名称与悬停提示护栏保持。
 * 输入：【界面】播种待接受 / 已接受 / 已计划 / 待测试各一条，依次切档实测按钮内图标。
 * 预期：三档规格统一且隐喻签名成立——分析档纯路径（≥2 条：文档主体高 ≥10、右下角斜笔）、
 * 开发档恰两折线加一斜杆（斜杆陡峭且自右上划向左下、折线分居中轴两侧）、测试档 ≥2 条横线
 * 加右下角三点大勾；三档 fingerprint 两两不同。
 * 单号：BUG-20261209-004。
 */
test('SC-02 AI 快捷入口图标随档位切换且各档隐喻正确', async function testLaneQuickEntryIconSwitchesPerLane(t) {
  const items = [
    i_item(1),
    i_item(2, { status: 'accepted' }),
    i_item(3, { status: 'planned' }),
    i_item(4, { status: 'in-progress', agentCompletedAt: '2026-10-01T08:00:00.000Z' }),
  ];
  const f = await i_openReqBoard(t, i_boardData({ items }));
  await expect(f.page.locator(i_SEL.board), '需求列表区应可见').toBeVisible();
  const quick = f.page.locator(i_SEL.laneQuickEntry);
  const fingerprints = [];
  for (const [lane, label] of [['accepted', 'AI 分析'], ['planned', 'AI 开发'], ['confirming', 'AI 测试']]) {
    await i_lane(f, lane);
    await expect(quick, `${lane} 档 AI 快捷入口应可见`).toBeVisible();
    await expect(quick, `${lane} 档读屏名称护栏`).toHaveAttribute('aria-label', label);
    assert.ok((await quick.getAttribute('title') || '').includes(label), `${lane} 档悬停提示护栏：应保留含「${label}」的长说明`);
    const facts = await f_iconFacts(f.page, '#laneQuickEntry');
    f_assertOutlineSpec(facts, `${label}图标`);
    // 旧「圆圈 + 播放三角」退场：既无圆形形状，也无实心部件（规格断言已含无填充）
    assert.ok(!facts.types.includes('circle'), `${label}：图标不应再含圆形（播放圆圈退场；现状元素「${facts.types}」）`);
    if (lane === 'accepted') {
      // 文档 + 笔：≥2 条纯路径；文档主体高 ≥10，笔为右下角斜向小形
      assert.ok(facts.types.split('+').every((x) => x === 'path') && facts.shapes.length >= 2, `AI 分析图标应为「文档 + 笔」纯路径线稿（≥2 条 path；现状「${facts.types}」）`);
      const doc = facts.shapes.find((s) => s.h >= 10);
      assert.ok(doc, `AI 分析图标应含文档主体（高度 ≥10 的路径）`);
      const pen = facts.shapes.find((s) => s.x >= 8 && s.y >= 6.5 && s.w >= 2.5 && s.w <= 7 && s.h >= 2.5 && s.h <= 7);
      assert.ok(pen, `AI 分析图标应含右下角斜笔（包围盒位于右下、2.5~7 见方；实测形状 ${JSON.stringify(facts.shapes)}）`);
    } else if (lane === 'planned') {
      // </>：恰两条折线 + 一条斜杆；斜杆陡峭（宽 ≤4.5、高 ≥6.5）且自右上划向左下；折线分居中轴两侧
      const polylines = facts.shapes.filter((s) => s.tag === 'polyline');
      const slashes = facts.shapes.filter((s) => s.tag === 'path');
      assert.ok(polylines.length === 2 && slashes.length === 1, `AI 开发图标应为「尖括号 + 斜杆」（两折线 + 一斜杆；现状「${facts.types}」）`);
      const slash = slashes[0];
      assert.ok(slash.w <= 4.5 && slash.h >= 6.5, `斜杆应陡峭（宽 ≤4.5、高 ≥6.5；实测 ${slash.w}x${slash.h}）`);
      assert.ok(slash.sx > slash.ex && slash.sy < slash.ey, `斜杆应自右上划向左下（实测起讫 ${slash.sx},${slash.sy} → ${slash.ex},${slash.ey}）`);
      const centers = polylines.map((p) => p.x + p.w / 2).sort((a, b) => a - b);
      assert.ok(centers[0] < 7 && centers[1] > 9, `两条尖括号折线应分居中轴两侧（实测中心 ${centers.map((c) => Math.round(c * 10) / 10).join(' / ')}）`);
    } else {
      // 清单 + 勾：≥2 条横线路径（高 ≤1）+ 右下角三点大勾（包围盒 ≥4.5×4.5、位于右下区域）
      const lines = facts.shapes.filter((s) => s.tag === 'path' && s.h <= 1 && s.w >= 2.5);
      assert.ok(lines.length >= 2, `AI 测试图标应含至少两条清单横线（现状「${facts.types}」）`);
      const check = facts.shapes.find((s) => s.tag === 'polyline' && s.points === 3);
      assert.ok(check, `AI 测试图标应含三点勾折线`);
      assert.ok(check.w >= 4.5 && check.h >= 4.5, `勾应足够大（包围盒 ≥4.5×4.5；实测 ${check.w}x${check.h}）`);
      assert.ok(check.x >= 6 && check.y >= 7, `勾应位于右下区域（实测包围盒 ${check.x},${check.y}）`);
    }
    fingerprints.push(`${lane}=${facts.fingerprint}`);
  }
  assert.equal(new Set(fingerprints).size, 3, `三个档位的图标应两两不同（切档换图；实测 ${fingerprints.join(' / ')}）`);
});

/**
 * 场景：SC-03 四个筛选栏图标统一线框规格（EXPECT-03）——批量操作扳手与三个 AI 档位图标全部
 * 16×16、描边 1.6、圆角端点与折角、无实心填充；与排序按钮既有线框图标同规格（排序为基线对照，
 * 只读不改）。
 * 输入：【界面】同 SC-02 播种四档条目，逐档实测四个按钮内图标。
 * 预期：排序基线满足规格（护栏，现状即满足）；批量操作与三档 AI 入口全部满足同一规格——
 * 任一档 AI 入口现状为实心播放三角，本例在此红灯。
 * 单号：BUG-20261209-004。
 */
test('SC-03 四个筛选栏图标统一线框规格', async function testRailIconsShareUnifiedOutlineSpec(t) {
  const items = [
    i_item(1),
    i_item(2, { status: 'accepted' }),
    i_item(3, { status: 'planned' }),
    i_item(4, { status: 'in-progress', agentCompletedAt: '2026-10-01T08:00:00.000Z' }),
  ];
  const f = await i_openReqBoard(t, i_boardData({ items }));
  await expect(f.page.locator(i_SEL.board), '需求列表区应可见').toBeVisible();
  // 基线护栏：排序按钮既有图标满足本规格（现状即满足，证明规格口径与既有图标一致）
  f_assertOutlineSpec(await f_iconFacts(f.page, '#reqSortToggle'), '排序按钮（既有基线）');
  // 批量操作：现档实测（已接受档触发按钮在场）
  await i_lane(f, 'accepted');
  await expect(f.page.locator(i_SEL.batchMenuToggle), '已接受档批量操作触发按钮应可见').toBeVisible();
  f_assertOutlineSpec(await f_iconFacts(f.page, '#batchMenuToggle'), '批量操作图标');
  // 三个档位的 AI 快捷入口逐一实测同一规格
  const quick = f.page.locator(i_SEL.laneQuickEntry);
  for (const [lane, label] of [['accepted', 'AI 分析'], ['planned', 'AI 开发'], ['confirming', 'AI 测试']]) {
    await i_lane(f, lane);
    await expect(quick, `${lane} 档 AI 快捷入口应可见`).toBeVisible();
    await expect(quick, `${lane} 档读屏名称护栏`).toHaveAttribute('aria-label', label);
    f_assertOutlineSpec(await f_iconFacts(f.page, '#laneQuickEntry'), `${label}图标`);
  }
});
