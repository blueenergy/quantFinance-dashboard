/**
 * Futures K-line API
 */

import request from '../utils/request'

async function unwrapData(config) {
  const result = await request(config)
  return result.data
}

export async function getFuturesVarieties() {
  return unwrapData({
    url: '/futures/varieties',
    method: 'get',
  })
}

export async function getCommodityMoves(params) {
  return unwrapData({
    url: '/futures/commodity-moves',
    method: 'get',
    params,
  })
}
