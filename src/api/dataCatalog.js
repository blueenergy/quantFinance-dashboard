import request from '../utils/request'

export function listDataCatalog(params = {}) {
  return request({ url: '/data-catalog', method: 'get', params })
}

export function listCatalogDatabases() {
  return request({ url: '/data-catalog/databases', method: 'get' })
}

export function getCatalogEntry(database, collection) {
  return request({
    url: `/data-catalog/${encodeURIComponent(database)}/${encodeURIComponent(collection)}`,
    method: 'get',
  })
}

export function getCatalogGovernance() {
  return request({ url: '/data-catalog/governance', method: 'get' })
}

export function listCatalogExperiments() {
  return request({ url: '/data-catalog/experiments', method: 'get' })
}
