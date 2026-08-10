const TARGET_SIZE_HEADROOM = 0.92

export function getTargetSizeBytes(targetSizeMb: number): number {
  return Math.max(1, Math.floor(targetSizeMb * 1024 * 1024))
}

export function getTargetBitrateKbps(targetSizeMb: number, durationSeconds: number): number {
  const budgetBits = targetSizeMb * TARGET_SIZE_HEADROOM * 8192
  return Math.max(Math.floor(budgetBits / durationSeconds), 1)
}
