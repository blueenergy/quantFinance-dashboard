/** Market events calendar API */

import request from '../utils/request'

export async function fetchMarketEvents(params = {}) {
  return request({
    url: '/market/events',
    method: 'get',
    params,
  })
}

export async function fetchMarketEventsStatus() {
  return request({
    url: '/market/events/status',
    method: 'get',
  })
}

export async function fetchMarketEventOutcomeAudit(params = {}) {
  return request({
    url: '/market/events/outcome-audit',
    method: 'get',
    params,
  })
}

export async function enqueueMarketEventBriefs(body = {}) {
  return request({
    url: '/market/events/enqueue-briefs',
    method: 'post',
    data: body,
  })
}

/** 全市场公司公告事件（关键词分类后的结构化事件流） */
export async function fetchCorporateEvents(params = {}) {
  return request({
    url: '/market/corporate-events',
    method: 'get',
    params,
  })
}

/** 宏观恐慌/贪婪综合指数（VIX/OVX/GVZ/UST10Y 分位合成） */
export async function fetchMacroFear(params = {}) {
  return request({
    url: '/market/macro-fear',
    method: 'get',
    params,
  })
}
