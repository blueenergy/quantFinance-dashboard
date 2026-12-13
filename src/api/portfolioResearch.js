import request from '../utils/request'

export function listSwL1Catalog() {
  return request({ url: '/portfolio-research/sw-l1-catalog', method: 'get' })
}

export function listPortfolioResearchJobs(params = {}) {
  return request({ url: '/portfolio-research/jobs', method: 'get', params })
}

export function createPortfolioResearchJob(data) {
  return request({ url: '/portfolio-research/jobs', method: 'post', data })
}

export function rerunPortfolioResearchJob(jobId, data = {}) {
  return request({ url: `/portfolio-research/jobs/${jobId}/rerun`, method: 'post', data })
}

export function createPortfolioResearchOosValidation(jobId, data) {
  return request({
    url: `/portfolio-research/jobs/${jobId}/oos-validation`,
    method: 'post',
    data,
  })
}

export function deletePortfolioResearchJob(jobId) {
  return request({ url: `/portfolio-research/jobs/${jobId}`, method: 'delete' })
}

export function getPortfolioResearchJob(jobId) {
  return request({ url: `/portfolio-research/jobs/${jobId}`, method: 'get' })
}

export function getPortfolioResearchResults(jobId) {
  return request({ url: `/portfolio-research/jobs/${jobId}/results`, method: 'get' })
}

export function getPortfolioResearchScorecard(jobId) {
  return request({ url: `/portfolio-research/jobs/${jobId}/scorecard`, method: 'get' })
}

export function createPortfolioResearchLivePreview(resultId, data = {}) {
  return request({
    url: `/portfolio-research/results/${resultId}/live-preview`,
    method: 'post',
    data,
  })
}

export function getPortfolioResearchLivePreview(taskId) {
  return request({ url: `/portfolio-research/live-preview/${taskId}`, method: 'get' })
}

export function activatePortfolioResearchLivePreview(taskId, data = {}) {
  return request({ url: `/portfolio-research/live-preview/${taskId}/activate`, method: 'post', data })
}

export function cancelPortfolioResearchActivation(activationId) {
  return request({ url: `/portfolio-research/activations/${activationId}/cancel`, method: 'post' })
}

export function getPortfolioResearchResultRows(jobId, params = {}) {
  return request({ url: `/portfolio-research/jobs/${jobId}/results/rows`, method: 'get', params })
}

export function listPortfolioResearchCombos(jobId) {
  return request({ url: `/portfolio-research/jobs/${jobId}/combos`, method: 'get' })
}

export function getPortfolioResearchComboDetail(jobId, comboKey) {
  return request({ url: `/portfolio-research/jobs/${jobId}/combos/${encodeURIComponent(comboKey)}`, method: 'get' })
}

export function publishPortfolioResearchResult(resultId, data = {}) {
  return request({ url: `/portfolio-research/results/${resultId}/publish`, method: 'post', data })
}

export function disablePortfolioResearchPreset(presetId) {
  return request({ url: `/portfolio-research/parameter-presets/${presetId}/disable`, method: 'post' })
}
