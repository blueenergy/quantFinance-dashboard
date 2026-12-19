export const SHADOW_RUN_TYPES = [
  { value: 'walk_forward_refit', label: 'walk-forward 重训', className: 'walk-forward' },
  { value: 'full_sample_refit', label: '全样本重训', className: 'full-sample' },
  { value: 'artifact_inference', label: '仅推理', className: 'inference' },
  { value: 'unknown', label: '未知', className: 'unknown' },
]

export const SHADOW_RUN_TYPE_OPTIONS = SHADOW_RUN_TYPES.filter(
  (item) => item.value !== 'unknown',
)

const LABELS = Object.fromEntries(SHADOW_RUN_TYPES.map((item) => [item.value, item.label]))
const CLASSES = Object.fromEntries(SHADOW_RUN_TYPES.map((item) => [item.value, item.className]))

export function shadowRunExecutionType(run) {
  const recorded = run?.execution_mode
  if (recorded && LABELS[recorded]) return recorded
  const trainMode = String(run?.train_mode || '').toLowerCase()
  // walk-forward ignores use_saved_artifact and always refits point-in-time.
  if (trainMode === 'walk_forward' || trainMode === 'walk_forward_expanding') {
    return 'walk_forward_refit'
  }
  if (run?.refit === false) return 'artifact_inference'
  if (run?.refit === true) return 'full_sample_refit'
  return 'unknown'
}

export function shadowRunTypeLabel(type) {
  return LABELS[type] || LABELS.unknown
}

export function shadowRunTypeClass(type) {
  return CLASSES[type] || CLASSES.unknown
}
