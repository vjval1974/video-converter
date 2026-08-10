import type { ConversionJob, ConversionStatus } from '../../shared/types'
import { ProgressBar } from './ProgressBar'

interface FileItemProps {
  job: ConversionJob
  muteAll: boolean
  onCancel: (jobId: string) => void
  onRemove: (jobId: string) => void
  onRequeue: (jobId: string) => void
  onMutedChange: (jobId: string, muted: boolean) => void
  onOverlayTextChange: (jobId: string, overlayText: string) => void
  onOverlayFontSizeChange: (jobId: string, overlayFontSize: number) => void
  onPreview: (jobId: string, inputPath: string) => void
  isSelected: boolean
}

const statusColors: Record<ConversionStatus, string> = {
  queued: 'bg-blue-500',
  converting: 'bg-yellow-500',
  done: 'bg-green-500',
  error: 'bg-red-500',
  cancelled: 'bg-gray-500'
}

export function FileItem({
  job,
  muteAll,
  onCancel,
  onRemove,
  onRequeue,
  onMutedChange,
  onOverlayTextChange,
  onOverlayFontSizeChange,
  onPreview,
  isSelected
}: FileItemProps) {
  const canRemove = job.status !== 'converting'
  const canEditOverlay = job.status !== 'converting'
  const canRequeue = job.status === 'done' || job.status === 'error' || job.status === 'cancelled'
  const effectiveMuted = muteAll || !!job.muted

  return (
    <div
      className={`rounded-lg p-3 flex flex-col gap-2 cursor-pointer ${isSelected ? 'bg-gray-700 ring-1 ring-blue-500' : 'bg-gray-800'}`}
      onClick={() => onPreview(job.id, job.inputPath)}
      role="button"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onPreview(job.id, job.inputPath)
        }
      }}
      aria-pressed={isSelected}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0 text-left">
          <span className={`w-2 h-2 rounded-full shrink-0 ${statusColors[job.status]}`} />
          <span className="truncate text-sm">{job.fileName}</span>
          <span className="text-xs text-gray-500 uppercase">{job.outputFormat}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-gray-400 capitalize">{job.status}</span>
          {job.status === 'converting' && (
            <button
              onClick={(event) => {
                event.stopPropagation()
                onCancel(job.id)
              }}
              className="text-xs text-red-400 hover:text-red-300"
            >
              Cancel
            </button>
          )}
          {canRequeue && (
            <button
              onClick={(event) => {
                event.stopPropagation()
                onRequeue(job.id)
              }}
              className="text-xs text-blue-300 hover:text-blue-200"
              title="Requeue for conversion"
            >
              Requeue
            </button>
          )}
          {canRemove && (
            <button
              onClick={(event) => {
                event.stopPropagation()
                onRemove(job.id)
              }}
              className="p-1 text-gray-400 hover:text-gray-200"
              aria-label="Remove item"
              title="Remove"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4">
                <path d="M3 6h18" />
                <path d="M8 6V4h8v2" />
                <path d="M19 6l-1 14H6L5 6" />
                <path d="M10 11v6" />
                <path d="M14 11v6" />
              </svg>
            </button>
          )}
        </div>
      </div>
      <label className="flex items-center gap-2" onClick={(event) => event.stopPropagation()}>
        <span className="text-xs text-gray-400 shrink-0">Mute</span>
        <input
          type="checkbox"
          checked={effectiveMuted}
          onChange={(event) => onMutedChange(job.id, event.target.checked)}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
          disabled={!canEditOverlay || muteAll}
          title={muteAll ? 'Mute all is enabled' : 'Mute this clip'}
          className="accent-blue-500"
        />
        <span className="text-xs text-gray-400 shrink-0">Overlay</span>
        <input
          type="text"
          value={job.overlayText ?? ''}
          onChange={(event) => onOverlayTextChange(job.id, event.target.value)}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
          disabled={!canEditOverlay}
          placeholder="Bottom-right text"
          className="w-full bg-gray-900 border border-gray-700 rounded px-2 py-1 text-xs text-gray-100 placeholder:text-gray-500 disabled:opacity-60"
        />
        <input
          type="number"
          min="12"
          max="400"
          step="1"
          value={job.overlayFontSize ?? 140}
          onChange={(event) => {
            const parsed = Number(event.target.value)
            if (!Number.isNaN(parsed)) {
              onOverlayFontSizeChange(job.id, parsed)
            }
          }}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
          disabled={!canEditOverlay}
          title="Overlay text size"
          aria-label="Overlay size in pixels"
          className="w-20 bg-gray-900 border border-gray-700 rounded px-2 py-1 text-xs text-gray-100 disabled:opacity-60"
        />
        <span className="text-xs text-gray-500">px</span>
      </label>
      {job.status === 'converting' && <ProgressBar percent={job.progress} />}
      {job.status === 'error' && job.error && <p className="text-xs text-red-400 truncate">{job.error}</p>}
    </div>
  )
}
