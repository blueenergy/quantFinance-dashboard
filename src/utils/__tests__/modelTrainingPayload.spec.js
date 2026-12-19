import { describe, expect, it } from 'vitest'
import {
  buildModelTrainingPayload,
  formFromJobParams,
  parseFeatureNamesText,
  parseModelParamsText,
  withModelTrainingRerunNameSuffix,
} from '../modelTrainingPayload'

describe('modelTrainingPayload', () => {
  it('formFromJobParams restores walk-forward and parquet fields', () => {
    const form = formFromJobParams(
      {
        index_code: 'csi1000',
        model_kind: 'lightgbm',
        train_days: 60,
        test_days: 20,
        purge_days: 60,
        parquet_path: 's3://aipoc/quant_ml/snapshots/csi1000/uuid.parquet',
        snapshot_id: 'uuid',
      },
      'ML训练',
    )
    expect(form.model_kind).toBe('lightgbm')
    expect(form.parquet_path).toContain('s3://')
    expect(form.snapshot_id).toBe('uuid')
    expect(form.showAdvanced).toBe(true)
    const payload = buildModelTrainingPayload(form)
    expect(payload.parquet_path).toBe(form.parquet_path)
    expect(payload.snapshot_id).toBe('uuid')
  })

  it('round-trips the optional registry model_id', () => {
    const form = formFromJobParams({ model_id: 'csi1000-raw5-v2' })
    expect(form.model_id).toBe('csi1000-raw5-v2')
    const payload = buildModelTrainingPayload(form)
    expect(payload.model_id).toBe('csi1000-raw5-v2')
  })

  it('round-trips optional feature_names and model_params', () => {
    const form = formFromJobParams({
      model_kind: 'ridge',
      feature_names: ['momentum_20d', 'volatility_20d'],
      model_params: { alpha: 10 },
    })
    expect(form.feature_names_text).toBe('momentum_20d, volatility_20d')
    expect(form.model_params_text).toBe('{"alpha":10}')
    expect(form.showAdvanced).toBe(true)
    const payload = buildModelTrainingPayload(form)
    expect(payload.feature_names).toEqual(['momentum_20d', 'volatility_20d'])
    expect(payload.model_params).toEqual({ alpha: 10 })
  })

  it('parses feature lists and JSON object params, and omits empty input', () => {
    expect(parseFeatureNamesText('a_b, c_d，e_f d_g')).toEqual(['a_b', 'c_d', 'e_f', 'd_g'])
    expect(parseFeatureNamesText('   ')).toBeUndefined()
    expect(() => parseFeatureNamesText('bad-name')).toThrow(/非法名称/)
    expect(() => parseFeatureNamesText('dup dup')).toThrow(/重复/)
    expect(parseModelParamsText('{"alpha": 2, "l1_ratio": 0.3}', 'elasticnet')).toEqual({
      alpha: 2,
      l1_ratio: 0.3,
    })
    expect(parseModelParamsText('  ')).toBeUndefined()
    expect(parseModelParamsText('{}')).toBeUndefined()
    expect(() => parseModelParamsText('not json')).toThrow(/合法 JSON/)
    expect(() => parseModelParamsText('[1, 2]')).toThrow(/JSON 对象/)
    expect(() => parseModelParamsText('{"alpha": 1}', 'rule_baseline')).toThrow(/rule_baseline/)
    const form = formFromJobParams({})
    const payload = buildModelTrainingPayload(form)
    expect(payload.feature_names).toBeUndefined()
    expect(payload.model_params).toBeUndefined()
  })

  it('withModelTrainingRerunNameSuffix avoids double suffix', () => {
    expect(withModelTrainingRerunNameSuffix('foo')).toBe('foo (rerun)')
    expect(withModelTrainingRerunNameSuffix('foo (rerun)')).toBe('foo (rerun)')
  })
})
