/**
 * Industry chain graph API
 */

import request from '../utils/request'

async function unwrapData(config) {
  const result = await request(config)
  return result.data
}

export async function getChainList() {
  return unwrapData({
    url: '/chain/chains',
    method: 'get',
  })
}

export async function getChain(chain, version) {
  return unwrapData({
    url: `/chain/${encodeURIComponent(chain)}`,
    method: 'get',
    params: version ? { version } : undefined,
  })
}

export async function simulateChain(chain, version, body) {
  return unwrapData({
    url: `/chain/${encodeURIComponent(chain)}/simulate`,
    method: 'post',
    params: version ? { version } : undefined,
    data: body,
  })
}

export async function getChainEvents(chain, version) {
  return unwrapData({
    url: `/chain/${encodeURIComponent(chain)}/events`,
    method: 'get',
    params: version ? { version } : undefined,
  })
}

export async function interpretChain(chain, version, body) {
  return unwrapData({
    url: `/chain/${encodeURIComponent(chain)}/interpret`,
    method: 'post',
    params: version ? { version } : undefined,
    data: body,
  })
}

export async function getInterpretTask(taskId) {
  // /analysis-tasks/{id} returns {task_meta, base_result, ...} at the top level.
  return request({
    url: `/analysis-tasks/${encodeURIComponent(taskId)}`,
    method: 'get',
  })
}
