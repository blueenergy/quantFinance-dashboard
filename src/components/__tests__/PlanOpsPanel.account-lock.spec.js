import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import PlanOpsPanel from '../portfolio/PlanOpsPanel.vue'

const accounts = [
  { id: 'acct-1', label: 'miniQMT / A123 / live on', ready: true, reason: '' },
  { id: 'acct-2', label: 'miniQMT / A124 / live on', ready: true, reason: '' },
]

function mountPanel(props = {}) {
  return mount(PlanOpsPanel, {
    props: {
      visible: true,
      planId: 'plan-1',
      planStatus: 'approved',
      executionModeLabel: '实盘',
      executionVenue: 'live',
      executionVenueLabel: '实盘',
      selectedLiveAccountId: 'acct-1',
      liveAccountOptions: accounts,
      ...props,
    },
  })
}

describe('PlanOpsPanel lineage account lock', () => {
  it('locks the account selector to the lineage bound account', () => {
    const wrapper = mountPanel({ boundLiveAccountId: 'acct-1' })

    const select = wrapper.find('select')
    expect(select.element.disabled).toBe(true)
    expect(select.element.value).toBe('acct-1')
    expect(wrapper.text()).toContain('该血缘已绑定此账户，不可切换')
    expect(wrapper.text()).not.toContain('与血缘绑定账户不一致')
  })

  it('keeps the selector editable for a lineage without live signals', () => {
    const wrapper = mountPanel({ boundLiveAccountId: '' })

    const select = wrapper.find('select')
    expect(select.element.disabled).toBe(false)
    expect(wrapper.text()).not.toContain('该血缘已绑定此账户')
  })

  it('warns when the selected account differs from the bound account', () => {
    const wrapper = mountPanel({
      boundLiveAccountId: 'acct-1',
      selectedLiveAccountId: 'acct-2',
    })

    expect(wrapper.text()).toContain('当前所选账户与血缘绑定账户不一致，发布会被拒绝')
  })
})
