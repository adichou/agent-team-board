const BASE_POSITIONING = {
  intro: '一句话介绍', stage: 'validating', markets: '中文、英文', audience: '独立开发者',
  scenarios: '需求跟踪', painPoints: '工具割裂', alternatives: 'Trello', differentiators: '本地优先',
  links: 'https://example.com', stageGoal: '验证首次使用价值', primaryMetric: '激活人数',
  budget: 100, weeklyHours: 6,
};

export function statePayload(over = {}) {
  const { profile: profileOver = {}, ...restOver } = over;
  const { positioning: posOver = {}, ...profileRest } = profileOver;
  return {
    initialized: true,
    profile: {
      id: 'mp-1', revision: 2, createdAt: '2026-09-10T00:00:00.000Z', updatedAt: '2026-09-10T01:00:00.000Z',
      positioning: { ...BASE_POSITIONING, ...posOver },
      evidence: [{ id: 'ev-1', type: 'fact', content: '4/5 愿付费', source: '访谈', collectedAt: '2026-09-10' }],
      currentPricing: 'v1',
      ...profileRest,
    },
    versions: restOver.versions || [
      { version: 'v1', model: 'subscription', currency: 'CNY', cycle: 'monthly', packages: [{ name: '专业版', benefits: '全部功能', price: 29 }], costBasis: 'c', competitorBasis: 'k', validationMethod: 'm', createdAt: '2026-09-10T00:00:00.000Z' },
      { version: 'v2', model: 'onetime', currency: 'CNY', cycle: '', packages: [{ name: '买断', benefits: '全部', price: null }], costBasis: 'c', competitorBasis: 'k', validationMethod: 'm', createdAt: '2026-09-10T02:00:00.000Z' },
    ],
    current: restOver.current !== undefined ? restOver.current : 'v1',
  };
}
