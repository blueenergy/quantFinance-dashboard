import request from '../utils/request'

/**
 * 概念跟涨 T+1 预测与验证面板。
 * @param {{ date?: string, limit?: number }} params
 */
export function getConceptFollowPanel(params = {}) {
  return request({
    url: '/concept-follow/panel',
    method: 'get',
    params,
  })
}

/**
 * 历史验证汇总（页面主要用 panel 内嵌的 reliability）。
 * @param {number} days
 */
export function getConceptFollowReliability(days = 120) {
  return request({
    url: '/concept-follow/reliability',
    method: 'get',
    params: { days },
  })
}
