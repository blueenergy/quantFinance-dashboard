import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'

const api = vi.hoisted(() => ({
  deleteModelTrainingJob: vi.fn(),
  getModelTrainingJob: vi.fn(),
  getModelTrainingPromotionContext: vi.fn(),
  getModelTrainingResults: vi.fn(),
}))

vi.mock('../../api/modelTraining', () => api)

import { useModelTrainingDetail } from '../useModelTrainingDetail'

function deferred() {
  let resolve
  let reject
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

function mountDetail(options = {}) {
  let detailApi
  const Host = defineComponent({
    setup() {
      detailApi = useModelTrainingDetail(options)
      return () => null
    },
  })
  const wrapper = mount(Host)
  return { wrapper, get detailApi() { return detailApi } }
}

describe('useModelTrainingDetail delete', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('deletes a finished job and clears the selection', async () => {
    const loadJobs = vi.fn()
    const setMessage = vi.fn()
    const setErrorMessage = vi.fn()
    vi.stubGlobal('confirm', vi.fn(() => true))
    api.deleteModelTrainingJob.mockResolvedValue({ data: { preserved_model_id: 'm1' } })
    const host = mountDetail({ loadJobs, setMessage, setErrorMessage })
    host.detailApi.selectedJobId.value = 'job-a'
    host.detailApi.selectedJob.value = { job_id: 'job-a', name: 'Job A', status: 'completed' }
    host.detailApi.resultDetail.value = { result_id: 'result-a' }
    host.detailApi.detailMaximized.value = true

    await host.detailApi.deleteJob()

    expect(api.deleteModelTrainingJob).toHaveBeenCalledWith('job-a')
    expect(host.detailApi.selectedJobId.value).toBe('')
    expect(host.detailApi.selectedJob.value).toBeNull()
    expect(host.detailApi.resultDetail.value).toBeNull()
    expect(host.detailApi.detailMaximized.value).toBe(false)
    expect(loadJobs).toHaveBeenCalledOnce()
    expect(setMessage).toHaveBeenCalledWith('已删除训练任务 job-a（模型注册表条目 m1 已保留）')
    expect(setErrorMessage).toHaveBeenCalledWith('')
    host.wrapper.unmount()
  })

  it('does not delete when the user cancels confirmation', async () => {
    vi.stubGlobal('confirm', vi.fn(() => false))
    const host = mountDetail()
    host.detailApi.selectedJobId.value = 'job-a'
    host.detailApi.selectedJob.value = { job_id: 'job-a', status: 'failed' }

    await host.detailApi.deleteJob()

    expect(api.deleteModelTrainingJob).not.toHaveBeenCalled()
    expect(host.detailApi.selectedJobId.value).toBe('job-a')
    host.wrapper.unmount()
  })

  it('keeps a newer selection when a slow deletion finishes', async () => {
    const deleting = deferred()
    const loadJobs = vi.fn()
    vi.stubGlobal('confirm', vi.fn(() => true))
    api.deleteModelTrainingJob.mockReturnValue(deleting.promise)
    const host = mountDetail({ loadJobs })
    host.detailApi.selectedJobId.value = 'job-a'
    host.detailApi.selectedJob.value = { job_id: 'job-a', status: 'completed' }

    const deletePromise = host.detailApi.deleteJob()
    host.detailApi.selectedJobId.value = 'job-b'
    host.detailApi.selectedJob.value = { job_id: 'job-b', status: 'completed' }
    deleting.resolve({ data: {} })
    await deletePromise

    expect(host.detailApi.selectedJobId.value).toBe('job-b')
    expect(loadJobs).toHaveBeenCalledOnce()
    host.wrapper.unmount()
  })

  it('reports a delete failure and keeps selection', async () => {
    const setErrorMessage = vi.fn()
    vi.stubGlobal('confirm', vi.fn(() => true))
    api.deleteModelTrainingJob.mockRejectedValue({ response: { data: { detail: 'cannot delete training job while status is running' } } })
    const host = mountDetail({ setErrorMessage })
    host.detailApi.selectedJobId.value = 'job-a'
    host.detailApi.selectedJob.value = { job_id: 'job-a', status: 'completed' }

    await host.detailApi.deleteJob()

    expect(host.detailApi.selectedJobId.value).toBe('job-a')
    expect(setErrorMessage).toHaveBeenCalled()
    expect(String(setErrorMessage.mock.calls.at(-1)[0])).toContain('cannot delete training job')
    host.wrapper.unmount()
  })
})
