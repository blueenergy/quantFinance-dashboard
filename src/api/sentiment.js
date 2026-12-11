/** Sentiment board API — Eastmoney 千股千评 aggregate attention/institution data. */

import request from '../utils/request'

export async function fetchSentimentBoard(params = {}) {
  return request({
    url: '/market/sentiment-board',
    method: 'get',
    params,
  })
}
