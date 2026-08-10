import { describe, expect, test } from 'vitest'
import { getTargetBitrateKbps, getTargetSizeBytes } from '../../src/main/size-utils'

describe('converter size cap helpers', () => {
  test('converts target size MB into bytes', () => {
    expect(getTargetSizeBytes(17)).toBe(17 * 1024 * 1024)
  })

  test('calculates conservative bitrate with headroom for hard cap', () => {
    const bitrate = getTargetBitrateKbps(17, 60)
    expect(bitrate).toBeGreaterThan(0)
    expect(bitrate).toBeLessThan(Math.floor((17 * 8192) / 60))
  })
})
