import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent } from 'vue'

const requestMock = vi.fn()

vi.mock('../src/utils/request', () => ({
  default: (...args) => requestMock(...args),
}))

import UserProfile from '../src/components/UserProfile.vue'

const ServiceCatalogStub = defineComponent({
  name: 'ServiceCatalog',
  props: {
    currentUser: { type: Object, default: null },
  },
  template: '<div class="service-catalog-stub" />',
})

const CONFIG = {
  id: 'cfg-1',
  name: 'MiniMax-M3.1-Flash',
  provider: 'Minimax',
  base_url: 'https://api.minimax.io/v1',
  model: 'MiniMax-M3.1-Flash',
}

function mockRequests({ testResult }) {
  requestMock.mockImplementation(async (config) => {
    const url = config?.url || ''
    if (url === '/user/profile') {
      return {
        success: true,
        user: {
          id: 'u1',
          username: 'test',
          email: 't@example.com',
          full_name: 'T',
          email_verified: true,
          is_admin: false,
          active_llm_config_id: 'cfg-1',
        },
      }
    }
    if (url === '/user/security-settings') {
      return { success: true, two_factor_enabled: false }
    }
    if (url === '/user/llm-configs') {
      return [CONFIG]
    }
    if (url === '/user/llm-configs/cfg-1/test') {
      return testResult
    }
    return { success: true }
  })
}

async function mountOnAiTab() {
  const wrapper = mount(UserProfile, {
    global: {
      stubs: { ServiceCatalog: ServiceCatalogStub },
    },
  })
  await flushPromises()
  wrapper.vm.switchTab('ai')
  await flushPromises()
  return wrapper
}

describe('UserProfile - LLM config test button', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    requestMock.mockReset()
  })

  it('calls the saved-config test endpoint and shows the result', async () => {
    mockRequests({
      testResult: {
        success: true,
        message: '连接成功（MiniMax-M3.1-Flash，320ms）',
      },
    })
    const wrapper = await mountOnAiTab()

    const testButton = wrapper
      .findAll('button')
      .find((btn) => btn.text() === '测试')
    expect(testButton).toBeTruthy()

    await testButton.trigger('click')
    await flushPromises()

    const testCall = requestMock.mock.calls
      .map(([cfg]) => cfg)
      .find((cfg) => cfg?.url === '/user/llm-configs/cfg-1/test')
    expect(testCall).toBeTruthy()
    expect(testCall.method).toBe('post')
    expect(wrapper.text()).toContain('连接成功（MiniMax-M3.1-Flash，320ms）')

    wrapper.unmount()
  })

  it('renders the failure reason returned by the backend', async () => {
    mockRequests({
      testResult: {
        success: false,
        message: 'HTTP 429（额度用尽或触发限流）：Token Plan rate limit reached',
      },
    })
    const wrapper = await mountOnAiTab()

    const testButton = wrapper
      .findAll('button')
      .find((btn) => btn.text() === '测试')
    await testButton.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('HTTP 429（额度用尽或触发限流）')
    expect(wrapper.find('.config-test-result.fail').exists()).toBe(true)

    wrapper.unmount()
  })
})
