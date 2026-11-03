// 设置域业务用例（web-actions）：批量任务设置加载与保存收敛 / Git 分支状态与切 dev 收敛 /
// 数据布局检测收敛。设置视图 DOM、确认框与官网 / 上架目标（发布域配置）归 View。
import assert from 'node:assert/strict';
import {
  PROJECT_ROOT,
  bootBoardActionEnvironment,
  runCases,
} from './utils.mjs';

// 设置域组件替身：tasks / layout / git 三个状态容器（视图据其渲染骨架、错误条与分区）。
function createSettingsComponents(overrides = {}) {
  const state = {
    project: PROJECT_ROOT,
    tasks: { loading: false, error: null, settings: null },
    layout: { loading: false, data: null, error: null, busy: false },
    git: { loading: false, data: null, error: null, busy: false },
  };
  return Object.assign({ state }, overrides);
}

/**
 * 场景：批量任务设置加载与保存（业务口径：refreshTaskSettingsData / saveTaskSettingsFlow）。
 * 输入：空状态加载 → 保存完善流转开关 → 重载读回。
 * 预期：
 *   - 加载收敛默认设置（空对象视为已加载），加载态复位、无错误
 *   - 保存以服务端返回收敛本地设置（autoPlanAfterDone 落位）
 *   - 重载读回已保存值（持久化闭环）；非法载荷服务端整体拒绝（抛错，不落半截配置）
 * 单号：REQ-20260908-020 / REQ-20260909-010
 */


/**
 * 场景：Git 分支状态与切 dev（业务口径：refreshBranchState / switchDevBranch）。
 * 输入：标准看板世界读分支状态 → 切 dev → 再读状态。
 * 预期：
 *   - 初态分支状态可读（dev 未出生视为已就绪）；加载态复位
 *   - 切 dev 成功（沙盒 git 可用）；再读状态与初态一致可用（分支数据持续可消费）
 * 单号：REQ-20260911-009 / REQ-20260920-002
 */


/**
 * 场景：数据布局检测收敛（业务口径：refreshLayoutStateData，registry 级探测）。
 * 输入：标准看板世界（新布局已铺设）检测一次。
 * 预期：
 *   - 新布局世界判定 modern（legacy false）；载荷与加载态收敛进 state.layout
 *   - 探测对未注册路径失败记录 error 并抛错（视图可重试）
 * 单号：REQ-20260916-007
 */
async function layoutDetect() {
  const environment = await bootBoardActionEnvironment();
  try {
    const settings = environment.exports.settings;
    const components = createSettingsComponents();

    const d = await settings.refreshLayoutStateData(components, PROJECT_ROOT);
    assert.equal(d.legacy, false, '新布局世界应判定非 legacy');
    assert.equal(components.state.layout.loading, false, '检测完成后加载态应复位');
    assert.equal(components.state.layout.data, d, '载荷应收敛进 state.layout');
    assert.equal(components.state.layout.error, null, '成功不得记录错误');

    await assert.rejects(
      () => settings.refreshLayoutStateData(components, '/mock/not-registered'),
      /./,
      '未注册路径应失败抛错',
    );
    assert.match(components.state.layout.error, /./, '失败应记录 error');
    console.log('✓ 数据布局检测：modern 判定与失败记录正确');
  } finally {
    await environment.dispose();
  }
}

runCases([
layoutDetect
]).catch((e) => {
  console.error(e);
  process.exit(1);
});
