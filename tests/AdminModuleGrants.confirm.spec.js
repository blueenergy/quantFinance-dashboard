/**
 * 模块权限写入前的确认：误点一次就会改线上权限，所有写操作都必须先 confirm，
 * 取消时不得发出任何 PUT。
 */
import { mount } from '@vue/test-utils'
import { vi, beforeEach, afterEach } from 'vitest'
import Grants from '../src/components/AdminModuleGrants.vue'
import Catalog from '../src/components/AdminModuleCatalog.vue'

const req = vi.fn(async (cfg) => {
  if (cfg.url === '/admin/modules') {
    return {
      modules: [
        { key: 'n', title: '国家队动向', state: 'subscribable', order: 1, admin_only: false, quota: null },
        { key: 'q', title: 'Q', state: 'quota', order: 2, admin_only: false, quota: { default: { limit: 2, period: 'week' }, subscribed: { limit: 20, period: 'week' } } },
      ],
    }
  }
  if (cfg.url === '/admin/module-requests') {
    return { requests: [{ _id: 'r1', username: 'bob', module_key: 'n' }] }
  }
  if (cfg.url === '/admin/entitlements/matrix') {
    return {
      columns: [
        { key: 'n', title: '国家队动向', state: 'subscribable' },
        { key: 'q', title: 'Q', state: 'quota' },
      ],
      rows: [{ username: 'alice', service_level: 'free', is_admin: false, cells: { q: { mark: 'quota', used: 1 } } }],
      truncated: false,
    }
  }
  return {}
})
vi.mock('../src/utils/request', () => ({ default: (...args) => req(...args) }))

// happy-dom 不提供 window.confirm，测试里挂一个可控桩
function stubConfirm(answer) {
  const fn = vi.fn().mockReturnValue(answer)
  globalThis.confirm = fn
  return fn
}

const flush = () => new Promise(r => setTimeout(r, 10))

// 模块设置页默认只读快览，测试里先勾上「编辑」
const enableEditing = async (w) => {
  const toggle = w.findAll('label.checkline').find(l => l.text().includes('编辑')).find('input')
  await toggle.setValue(true)
  await flush()
}

beforeEach(() => { req.mockClear() })
afterEach(() => { delete globalThis.confirm })

test('点击矩阵空格先确认，取消则不发请求', async () => {
  const confirmFn = stubConfirm(false)
  const w = mount(Grants)
  await flush()
  await w.find('.c-off').trigger('click')
  await flush()
  const msg = confirmFn.mock.calls[0][0]
  expect(msg).toContain('国家队动向')
  expect(msg).toContain('alice')
  expect(req.mock.calls.some(c => c[0].method === 'put')).toBe(false)
})

test('点击矩阵空格确认后按格子模块开通', async () => {
  const confirmFn = stubConfirm(true)
  const w = mount(Grants)
  await flush()
  await w.find('.c-off').trigger('click')
  await flush()
  expect(confirmFn).toHaveBeenCalledTimes(1)
  const put = req.mock.calls.find(c => c[0].method === 'put')
  expect(put[0].url).toBe('/admin/entitlements/user/alice')
  expect(put[0].data).toEqual({ module_key: 'n', granted: true })
})

test('批准/拒绝申请前确认，文案带用户名与模块名', async () => {
  const confirmFn = stubConfirm(false)
  const w = mount(Grants)
  await flush()
  const approve = w.findAll('button').find(b => b.text() === '批准')
  await approve.trigger('click')
  const msg = confirmFn.mock.calls.at(-1)[0]
  expect(msg).toContain('bob')
  expect(msg).toContain('国家队动向')
  expect(req.mock.calls.some(c => c[0].method === 'put')).toBe(false)
})

test('取消在「直接授权」里同样拦截', async () => {
  const confirmFn = stubConfirm(false)
  const w = mount(Grants)
  await flush()
  const inputs = w.findAll('input.input')
  await inputs[0].setValue('carol')
  await w.findAll('select')[0].setValue('n')
  const grantBtn = w.findAll('button').find(b => b.text() === '开通')
  await grantBtn.trigger('click')
  await flush()
  expect(confirmFn).toHaveBeenCalled()
  expect(req.mock.calls.some(c => c[0].method === 'put')).toBe(false)
})

test('模块状态修改前确认，取消则控件回滚', async () => {
  const confirmFn = stubConfirm(false)
  const w = mount(Catalog)
  await flush()
  await enableEditing(w)
  await flush()
  const selects = w.findAll('select.state-select')
  await selects[0].setValue('default')
  await flush()
  expect(confirmFn).toHaveBeenCalled()
  const msg = confirmFn.mock.calls[0][0]
  expect(msg).toContain('国家队动向')
  expect(msg).toContain('立即对全部用户生效')
  expect(req.mock.calls.some(c => c[0].method === 'put')).toBe(false)
})

test('额度保存确认一次（不重复确认）', async () => {
  const confirmFn = stubConfirm(false)
  const w = mount(Catalog)
  await flush()
  await enableEditing(w)
  await flush()
  const num = w.find('input.num')
  await num.setValue(5)
  await flush()
  const saveBtn = w.findAll('button').find(b => b.text() === '保存')
  await saveBtn.trigger('click')
  await flush()
  expect(confirmFn).toHaveBeenCalledTimes(1)
  expect(confirmFn.mock.calls[0][0]).toContain('额度')
  expect(req.mock.calls.filter(c => c[0].method === 'put').length).toBe(0)
})
