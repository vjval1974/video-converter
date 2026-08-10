import type { ConversionJob } from '../../shared/types'
import { FileItem } from './FileItem'

interface ConversionQueueProps {
  jobs: ConversionJob[]
  muteAll: boolean
  onCancel: (jobId: string) => void
  onRemove: (jobId: string) => void
  onRequeue: (jobId: string) => void
  onMutedChange: (jobId: string, muted: boolean) => void
  onOverlayTextChange: (jobId: string, overlayText: string) => void
  onOverlayFontSizeChange: (jobId: string, overlayFontSize: number) => void
  onPreview: (jobId: string, inputPath: string) => void
  selectedJobId: string
}

export function ConversionQueue({
  jobs,
  muteAll,
  onCancel,
  onRemove,
  onRequeue,
  onMutedChange,
  onOverlayTextChange,
  onOverlayFontSizeChange,
  onPreview,
  selectedJobId
}: ConversionQueueProps) {
  if (jobs.length === 0) {
    return <div className="text-center text-gray-500 py-8">No files added yet</div>
  }

  return (
    <div className="flex flex-col gap-2">
      {jobs.map((job) => (
        <FileItem
          key={job.id}
          job={job}
          muteAll={muteAll}
          onCancel={onCancel}
          onRemove={onRemove}
          onRequeue={onRequeue}
          onMutedChange={onMutedChange}
          onOverlayTextChange={onOverlayTextChange}
          onOverlayFontSizeChange={onOverlayFontSizeChange}
          onPreview={onPreview}
          isSelected={job.id === selectedJobId}
        />
      ))}
    </div>
  )
}
