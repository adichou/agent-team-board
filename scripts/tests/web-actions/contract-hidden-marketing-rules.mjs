import assert from 'node:assert/strict';
import { bootBoardActionEnvironment, createComponents, runCases } from './utils.mjs';

// 营销域纯规则 / 查询 action 口径行为用例：客户端校验（定位 / 定价 / 看板推进）、推进载荷拆分、
// 空白形态工厂、过期与日期规则、CSV 列映射、数据查询族（effect / board / growth / 版本选择）。
// 这些规则已收归 marketing action（marketing.js View 留同名薄壳），此处直调真实导出。

/**
 * 场景：客户端校验规则（定位档案 / 定价候选 / 看板推进）。
 * 输入：负数预算与负数周投入；收费缺币种、订阅缺周期、候选负价；
 *   待发布缺内容草稿、发布缺时间与链接凭据、复盘缺依据与决策、停止缺原因。
 * 预期：各自产生字段级错误文案键（positioning.* / packages.* / contentDraft / publishedAt /
 *   publishUrl / reviewBasis / decision / stopReason），合法输入返回空对象。
 * 单号：REQ-20260910-019 / REQ-20260910-020 / REQ-20260910-021（营销三页签交付口径）
 */
async function validationRules() {
  const environment = await bootBoardActionEnvironment();
  try {
    const marketing = environment.exports.marketing;
    const hostOf = (v) => JSON.parse(JSON.stringify(v));

    const posErrs = marketing.clientValidate({ budget: -1, weeklyHours: '-3' });
    assert.match(posErrs['positioning.budget'], /预算不能为负数/, '负数预算应拦截');
    assert.match(posErrs['positioning.weeklyHours'], /每周可投入工时不能为负数/, '负数周投入应拦截');
    assert.deepEqual(hostOf(marketing.clientValidate({ budget: '', weeklyHours: 5 })), {}, '留空（未知）与合法数值不拦');

    const priceErrs = marketing.clientValidatePricing({
      model: 'subscription', currency: '', cycle: '',
      packages: [{ price: -2 }],
    });
    assert.match(priceErrs.currency, /收费定价必须填写币种/, '收费缺币种应拦截');
    assert.match(priceErrs.cycle, /订阅模式必须填写收费周期/, '订阅缺周期应拦截');
    assert.match(priceErrs['packages.0.price'], /候选价格不能为负数/, '候选负价应拦截');
    assert.deepEqual(hostOf(marketing.clientValidatePricing({ model: 'free' })), {}, '免费模式不要求币种 / 周期');

    const pendingErrs = marketing.drawerClientCheck({}, 'pending');
    assert.match(pendingErrs.contentDraft, /需要内容草稿/, '待发布缺内容草稿应拦截');
    const pubErrs = marketing.drawerClientCheck({ publishedAt: '' }, 'published');
    assert.match(pubErrs.publishedAt, /请登记发布时间/, '发布缺时间应拦截');
    assert.match(pubErrs.publishUrl, /必须填写发布链接/, '发布缺链接与凭据应拦截');
    const revErrs = marketing.drawerClientCheck({}, 'reviewed');
    assert.match(revErrs.reviewBasis, /复盘需记录结果依据/, '复盘缺依据应拦截');
    assert.match(revErrs.decision, /请选择决策/, '复盘缺决策应拦截');
    const stopErrs = marketing.drawerClientCheck({}, 'stopped');
    assert.match(stopErrs.stopReason, /停止需记录原因/, '停止缺原因应拦截');
    assert.deepEqual(hostOf(marketing.drawerClientCheck({ contentDraft: 'x' }, 'pending')), {}, '合法推进不拦');
    console.log('✓ 客户端校验：定位 / 定价 / 看板推进三套字段级规则正确');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：推进载荷拆分 + 空白形态工厂 + 纯工具规则。
 * 输入：draft 含全量登记字段，分别以 published / reviewed / stopped 推进；空 Pricing 工厂；
 *   负数与合法数值、合法与非法日历日期、CSV 列勾选映射。
 * 预期：载荷只带目标状态所需登记项（不带内容正文）；blankPricing 含一个空候选包；
 *   fmtNum 千分位、isValidDateStr 拒绝 2026-02-30、importMappingOf 反转列映射。
 * 单号：REQ-20260910-020 / REQ-20260910-021 / REQ-20260924-001（口径同 View 薄壳注释）
 */
async function payloadAndUtils() {
  const environment = await bootBoardActionEnvironment();
  try {
    const marketing = environment.exports.marketing;
    const draft = {
      contentDraft: '正文草稿', publishedAt: '2026-10-10', publishUrl: 'https://x.test',
      publishCredential: '凭据', reviewBasis: '数据充分', decision: 'scale', stoppedReason: '',
    };
    // 跨 realm 注意：VM 返回对象与宿主字面量原型不同，deepEqual 前先 JSON 归一
    const hostOf = (v) => JSON.parse(JSON.stringify(v));
    assert.deepEqual(
      hostOf(marketing.advancePayload(draft, 'published')),
      { publishedAt: '2026-10-10', publishUrl: 'https://x.test', publishCredential: '凭据' },
      '发布载荷只带时间 / 链接 / 凭据（不带内容正文）',
    );
    assert.deepEqual(
      hostOf(marketing.advancePayload(draft, 'reviewed')),
      { reviewBasis: '数据充分', decision: 'scale' },
      '复盘载荷只带依据与决策',
    );
    assert.deepEqual(hostOf(marketing.advancePayload(draft, 'stopped')), { stopReason: '' }, '停止载荷只带原因');

    const pricing = hostOf(marketing.blankPricing());
    assert.equal(pricing.model, 'free', '默认免费模式');
    assert.equal(pricing.packages.length, 1, '含一个空候选包');
    assert.deepEqual(hostOf(marketing.blankPackage()), { name: '', benefits: '', price: '' }, '空候选包形态');

    assert.equal(marketing.fmtNum(1234567), '1,234,567', '千分位');
    assert.equal(marketing.fmtNum(null), '', '空值回空串');
    assert.equal(marketing.isValidDateStr('2026-02-30'), false, '不存在日历日应拒绝');
    assert.equal(marketing.isValidDateStr('2026-10-10'), true, '合法日期通过');

    assert.deepEqual(
      hostOf(marketing.importMappingOf({ colFields: { 2: 'title', 0: '', 5: 'url' } })),
      { title: 2, url: 5 },
      'CSV 列勾选反转为 { 字段: 列序 }',
    );
    console.log('✓ 推进载荷拆分 / 空白工厂 / 工具规则正确');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：数据查询族（版本选择 / 未保存守卫 / effect / board / growth）与逾期规则。
 * 输入：手工构造 state（数据形态与 marketing.js 模块状态一致）。
 * 预期：版本选择当前优先、否则最后一个候选；dirty 任一维度即有未保存（非 ready 态不算）；
 *   effect / board / growth 仅 initialized === true 时返回数据，否则 null；查询器按 id / key
 *   命中对应实体；活动列表剔除损坏行并按渠道 / 实验过滤；逾期仅 draft / pending 且计划时间已过。
 * 单号：REQ-20260910-019 / REQ-20260910-020 / REQ-20260910-027
 */
async function dataQueries() {
  const environment = await bootBoardActionEnvironment();
  try {
    const marketing = environment.exports.marketing;
    const state = {
      project: '/mock/project',
      phase: 'ready',
      data: { current: 'v2', versions: [{ version: 'v1' }, { version: 'v2' }, { version: 'v3' }] },
      dirty: false, priceDirty: false, drawer: null, modal: null,
      effect: {
        initialized: true,
        channels: [{ id: 'ch1', platform: '小红书' }],
        experiments: [{ id: 'exp1', hypothesis: '假设 A' }],
        cards: [{ metricKey: 'pv', name: '曝光' }],
        definitions: [{ key: 'pv', name: '曝光量' }],
      },
      effChan: 'ch1', effExp: 'exp1', effMetric: 'pv',
      board: {
        initialized: true,
        channels: [{ id: 'c1' }],
        experiments: [{ id: 'e1' }],
        activities: [
          { id: 'a1', channelId: 'c1', experimentId: 'e1', status: 'draft', plannedAt: '2020-01-01' },
          { id: 'a2', channelId: 'c2', corrupt: true },
          { id: 'a3', channelId: 'c1', status: 'done' },
        ],
      },
      chanFilter: '', expFilter: '',
      drawerDraft: null,
      growth: { initialized: true, inputs: {} },
    };
    const components = { state };

    assert.equal(marketing.currentVersion(components).version, 'v2', '当前版本对象查询');
    assert.equal(marketing.defaultVersionSel(components), 'v2', '版本选择当前优先');
    state.data.current = null;
    assert.equal(marketing.defaultVersionSel(components), 'v3', '无当前版本取最后一个候选');

    assert.equal(marketing.hasUnsaved(components), false, '全干净态无未保存');
    state.dirty = true;
    assert.equal(marketing.hasUnsaved(components), true, '定位草稿脏即有未保存');
    state.dirty = false;
    state.phase = 'empty';
    state.modal = { x: 1 };
    assert.equal(marketing.hasUnsaved(components), false, '非 ready 态不算未保存');
    state.phase = 'ready';

    assert.ok(marketing.effectData(components), 'initialized 效果数据可查');
    assert.equal(marketing.metricNameOf(components, 'pv'), '曝光量', '指标名查询');
    assert.equal(marketing.metricNameOf(components, 'nope'), 'nope', '未知指标回退键名');
    assert.equal(marketing.channelLabelOf(components, 'ch1'), '小红书', '渠道标签查询');
    assert.equal(marketing.channelLabelOf(components, ''), '未指定归属', '空渠道给未指定归属');
    assert.equal(marketing.expLabelOf(components, 'exp1'), '假设 A', '实验标签查询');
    assert.equal(marketing.effCard(components, 'pv').metricKey, 'pv', '指标卡查询');

    assert.ok(marketing.boardData(components), 'initialized 看板可查');
    assert.equal(marketing.boardChannel(components, 'c1').id, 'c1', '渠道查询');
    assert.equal(marketing.boardExperiment(components, 'e1').id, 'e1', '实验查询');
    assert.equal(marketing.boardActivity(components, 'a1').id, 'a1', '活动查询');
    assert.deepEqual(
      marketing.filteredActivities(components).map((a) => a.id), ['a1', 'a3'],
      '活动列表剔除损坏行并保序',
    );
    state.chanFilter = 'c1';
    assert.deepEqual(marketing.filteredActivities(components).map((a) => a.id), ['a1', 'a3'], '渠道过滤收窄（a1 / a3 同渠道）');
    state.chanFilter = '';
    state.expFilter = 'e1';
    assert.deepEqual(marketing.filteredActivities(components).map((a) => a.id), ['a1'], '实验过滤收窄');
    state.expFilter = '';

    assert.equal(marketing.isOverdue({ status: 'draft', plannedAt: '2020-01-01' }), true, 'draft 且计划时间已过 = 逾期');
    assert.equal(marketing.isOverdue({ status: 'done', plannedAt: '2020-01-01' }), false, '非待办两态不判逾期');
    assert.equal(marketing.isOverdue({ status: 'pending', plannedAt: '' }), false, '无计划时间不判逾期');

    assert.ok(marketing.growthData(components), 'initialized 增长数据可查');
    console.log('✓ 数据查询族：版本选择 / 未保存守卫 / effect / board / growth / 逾期规则正确');
  } finally {
    await environment.dispose();
  }
}

await runCases([validationRules, payloadAndUtils, dataQueries]);
