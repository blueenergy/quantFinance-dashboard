/** Sentiment board API — Eastmoney 千股千评 aggregate attention/institution data. */

import request from '../utils/request'

export async function fetchSentimentBoard(params = {}) {
  return request({
    url: '/market/sentiment-board',
    method: 'get',
    params,
  })
}

export async function fetchSentimentNarrative(params = {}) {
  return request({
    url: '/market/sentiment-board/narrative',
    method: 'get',
    params,
  })
}

export async function fetchIrmQaSummary(params = {}) {
  return request({
    url: '/market/irm-qa-summary',
    method: 'get',
    params,
  })
}
