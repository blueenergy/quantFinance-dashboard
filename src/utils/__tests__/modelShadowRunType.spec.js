import { describe, expect, it } from 'vitest'
import {
  shadowRunExecutionType,
  shadowRunTypeClass,
  shadowRunTypeLabel,
} from '../modelShadowRunType'

describe('modelShadowRunType', () => {
  it('prefers recorded execution_mode', () => {
    expect(shadowRunExecutionType({ execution_mode: 'artifact_inference' })).toBe('artifact_inference')
    expect(shadowRunExecutionType({ execution_mode: 'walk_forward_refit' })).toBe('walk_forward_refit')
    expect(shadowRunExecutionType({ execution_mode: 'full_sample_refit' })).toBe('full_sample_refit')
  })

  it('classifies legacy rows from train_mode and refit', () => {
    expect(shadowRunExecutionType({ train_mode: 'walk_forward_expanding', refit: false })).toBe('walk_forward_refit')
    expect(shadowRunExecutionType({ train_mode: 'full_sample', refit: false })).toBe('artifact_inference')
    expect(shadowRunExecutionType({ train_mode: 'full_sample', refit: true })).toBe('full_sample_refit')
    expect(shadowRunExecutionType({})).toBe('unknown')
  })

  it('provides labels and classes', () => {
    expect(shadowRunTypeLabel('walk_forward_refit')).toBe('walk-forward 重训')
    expect(shadowRunTypeLabel('full_sample_refit')).toBe('全样本重训')
    expect(shadowRunTypeLabel('artifact_inference')).toBe('仅推理')
    expect(shadowRunTypeClass('walk_forward_refit')).toBe('walk-forward')
    expect(shadowRunTypeClass('unknown')).toBe('unknown')
  })
})
