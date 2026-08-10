import type { OutputFormat, QualityPreset } from '../../shared/types'
import { OUTPUT_FORMATS } from '../../shared/types'

interface FormatSelectorProps {
  format: OutputFormat
  preset: QualityPreset
  crf: number
  targetSizeMb: number | null
  muteAll: boolean
  onFormatChange: (format: OutputFormat) => void
  onPresetChange: (preset: QualityPreset) => void
  onCrfChange: (crf: number) => void
  onTargetSizeChange: (targetSizeMb: number | null) => void
  onMuteAllChange: (muteAll: boolean) => void
}

const presets: QualityPreset[] = ['fast', 'medium', 'slow']

export function FormatSelector({
  format,
  preset,
  crf,
  targetSizeMb,
  muteAll,
  onFormatChange,
  onPresetChange,
  onCrfChange,
  onTargetSizeChange,
  onMuteAllChange
}: FormatSelectorProps) {
  const usingTargetSize = typeof targetSizeMb === 'number' && targetSizeMb > 0

  return (
    <div className="flex flex-col gap-3 text-sm rounded-lg border border-gray-800 bg-black/10 p-3">
      <div className="flex flex-wrap items-center gap-4">
      <label className="flex items-center gap-2">
        <span className="text-gray-400">Format:</span>
        <select
          value={format}
          onChange={(e) => onFormatChange(e.target.value as OutputFormat)}
          className="bg-gray-800 border border-gray-600 rounded px-2 py-1 text-white"
        >
          {OUTPUT_FORMATS.map((f) => (
            <option key={f} value={f}>
              {f.toUpperCase()}
            </option>
          ))}
        </select>
      </label>

      <div className="flex items-center gap-2">
        <span
          className="text-gray-400"
          title="Higher conversion speeds are faster but can reduce output quality and compression efficiency."
        >
          Conversion speed:
        </span>
        {presets.map((p) => (
          <button
            key={p}
            onClick={() => onPresetChange(p)}
            className={`px-2 py-1 rounded text-xs font-medium ${
              preset === p ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`}
          >
            {p}
          </button>
        ))}
      </div>

      <label className="flex items-center gap-2">
        <span className="text-gray-400" title="Lower values keep more quality and larger files.">
          Quality level ({crf}):
        </span>
        <input
          type="range"
          min="0"
          max="51"
          value={crf}
          onChange={(e) => onCrfChange(Number(e.target.value))}
          className="w-24 accent-blue-500"
          disabled={usingTargetSize}
        />
        <span className="text-xs text-gray-500 w-20">
          {crf <= 18 ? 'High' : crf <= 28 ? 'Medium' : 'Low'}
        </span>
      </label>

      <label className="flex items-center gap-2">
        <span className="text-gray-400">Target size (MB):</span>
        <input
          type="number"
          min="1"
          step="1"
          value={targetSizeMb ?? ''}
          onChange={(e) => {
            const value = e.target.value.trim()
            if (!value) {
              onTargetSizeChange(null)
              return
            }
            const parsed = Number(value)
            if (Number.isNaN(parsed) || parsed <= 0) {
              onTargetSizeChange(null)
              return
            }
            onTargetSizeChange(Math.floor(parsed))
          }}
          placeholder="Auto"
          className="w-24 bg-gray-800 border border-gray-600 rounded px-2 py-1 text-white"
        />
      </label>

      <label className="flex items-center gap-2 text-gray-300">
        <input
          type="checkbox"
          checked={muteAll}
          onChange={(event) => onMuteAllChange(event.target.checked)}
          className="accent-blue-500"
        />
        <span>Mute all clips</span>
      </label>
      </div>

      <p className="text-xs text-gray-400">
        Speed controls encode time vs compression: fast converts quicker with larger files, slow takes longer with smaller files.
        {usingTargetSize
          ? ' Target size is enabled, so the converter estimates bitrate to hit that file size.'
          : ' Leave target size empty to use quality level mode.'}
      </p>
    </div>
  )
}
