import { fetchAssistantStatus, provisionAssistant } from '../../api.js'

/**
 * Shared assistant readiness helpers.
 *
 * The backend distinguishes "not entitled" (hide the entry) from "workspace
 * not initialised yet" (entitled, but the DSH workspace has to be created or
 * woken up). The mobile assistant mirrors the desktop drawer: it provisions on
 * demand instead of hiding behind an unavailable state.
 */

const NEEDS_PROVISION_REASONS = new Set([
  'workspace_not_initialized',
  'workspace_not_found',
  'workspace_pack_outdated',
  'unknown_principal',
])

const PROVISION_MESSAGE = '正在为你准备「问小悟」，首次使用约需半分钟…'

export function needsAssistantProvision(status) {
  if (!status || typeof status !== 'object') return false
  if (status.available === true) return false
  return NEEDS_PROVISION_REASONS.has(String(status.reason || ''))
}

export function assistantNotEntitled(status) {
  if (!status || typeof status !== 'object') return false
  if (status.reason === 'not_entitled') return true
  const module = status.module
  return Boolean(module && module.granted === false && status.entitled === false)
}

/**
 * Read status and, when requested, provision an entitled workspace once.
 * Returns the latest status object (or null when the endpoint is unreachable).
 */
export async function loadAssistantStatus({ autoProvision = false, onProvisioning } = {}) {
  let status = null
  try {
    const res = await fetchAssistantStatus()
    status = res && typeof res === 'object' ? res : null
  } catch {
    return null
  }
  if (!autoProvision || !needsAssistantProvision(status)) return status

  if (typeof onProvisioning === 'function') {
    onProvisioning({ ...status, message: PROVISION_MESSAGE })
  }
  try {
    const res = await provisionAssistant()
    if (res?.status && typeof res.status === 'object') return res.status
  } catch {
    // Fall through to a fresh status read; a failed provision is not fatal.
  }
  try {
    const refreshed = await fetchAssistantStatus()
    return refreshed && typeof refreshed === 'object' ? refreshed : status
  } catch {
    return status
  }
}
