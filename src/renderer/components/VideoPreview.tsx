import { useEffect, useMemo, useRef, useState } from 'react'
import type { VideoMetadata } from '../../shared/types'

interface VideoPreviewProps {
  filePath: string
}

export function VideoPreview({ filePath }: VideoPreviewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const previewBlobUrlRef = useRef<string | null>(null)
  const [previewSrc, setPreviewSrc] = useState('')
  const [isGeneratingFallback, setIsGeneratingFallback] = useState(false)
  const [fallbackError, setFallbackError] = useState('')
  const [metadata, setMetadata] = useState<VideoMetadata | null>(null)
  const [isLoadingMetadata, setIsLoadingMetadata] = useState(false)

  const replacePreviewSrc = (nextSrc: string): void => {
    const previous = previewBlobUrlRef.current
    if (previous && previous.startsWith('blob:')) {
      URL.revokeObjectURL(previous)
    }
    previewBlobUrlRef.current = nextSrc.startsWith('blob:') ? nextSrc : null
    setPreviewSrc(nextSrc)
  }

  const base64ToBlobUrl = (base64: string): string => {
    const binary = atob(base64)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i)
    }
    return URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' }))
  }

  const toFileUrl = (inputPath: string): string => {
    const normalized = inputPath.replace(/\\/g, '/')
    return `file:///${encodeURI(normalized)}`
  }

  const handlePlayPreview = (): void => {
    const video = videoRef.current
    if (!video) return
    void video.play().catch(() => {
      setFallbackError('Click play on the video controls if browser autoplay is blocked.')
    })
  }

  const src = previewSrc

  const metadataRows = useMemo(() => {
    if (!metadata) return []

    const formatDate = (input?: string): string => {
      if (!input) return 'Unknown'
      const parsed = new Date(input)
      if (Number.isNaN(parsed.getTime())) return input
      return parsed.toLocaleString()
    }

    const formatDuration = (seconds: number): string => {
      if (!Number.isFinite(seconds) || seconds <= 0) return 'Unknown'
      const total = Math.floor(seconds)
      const hours = Math.floor(total / 3600)
      const minutes = Math.floor((total % 3600) / 60)
      const secs = total % 60
      if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
      return `${minutes}:${String(secs).padStart(2, '0')}`
    }

    const formatSize = (bytes: number): string => {
      if (!Number.isFinite(bytes) || bytes <= 0) return 'Unknown'
      const units = ['B', 'KB', 'MB', 'GB']
      let value = bytes
      let unitIndex = 0
      while (value >= 1024 && unitIndex < units.length - 1) {
        value /= 1024
        unitIndex++
      }
      return `${value.toFixed(value >= 100 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`
    }

    const resolution =
      metadata.width && metadata.height ? `${metadata.width}x${metadata.height}` : 'Unknown'
    const frameRate = metadata.frameRate ? `${metadata.frameRate.toFixed(2)} fps` : 'Unknown'
    const bitrate = metadata.bitrateKbps ? `${metadata.bitrateKbps.toLocaleString()} kbps` : 'Unknown'

    return [
      { label: 'Date taken', value: formatDate(metadata.dateTaken) },
      { label: 'Length', value: formatDuration(metadata.durationSeconds) },
      { label: 'Format', value: metadata.format || 'Unknown' },
      { label: 'Codec', value: metadata.codec || 'Unknown' },
      { label: 'Quality', value: `${resolution} @ ${frameRate}` },
      { label: 'Bitrate', value: bitrate },
      { label: 'Size', value: formatSize(metadata.sizeBytes) }
    ]
  }, [metadata])

  useEffect(() => {
    if (!filePath) {
      replacePreviewSrc('')
      setMetadata(null)
    } else {
      replacePreviewSrc(toFileUrl(filePath))
    }
    setFallbackError('')
    setIsGeneratingFallback(false)
  }, [filePath])

  useEffect(() => {
    if (!filePath) return

    let cancelled = false
    setIsLoadingMetadata(true)

    void window.electronAPI
      .getVideoMetadata(filePath)
      .then((result) => {
        if (!cancelled) {
          setMetadata(result)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMetadata(null)
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingMetadata(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [filePath])

  useEffect(() => {
    return () => {
      const existing = previewBlobUrlRef.current
      if (existing && existing.startsWith('blob:')) {
        URL.revokeObjectURL(existing)
      }
      previewBlobUrlRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!filePath) return

    let cancelled = false
    setIsGeneratingFallback(true)

    void (async () => {
      const playablePath = await window.electronAPI.createPlayablePreview(filePath)
      if (cancelled) return

      if (!playablePath) {
        setFallbackError('Could not generate compatible preview for this file.')
        return
      }

      const base64 = await window.electronAPI.readPreviewData(playablePath)
      if (cancelled) return

      if (!base64) {
        setFallbackError('Could not load preview data for this file.')
        return
      }

      replacePreviewSrc(base64ToBlobUrl(base64))
    })()
      .catch(() => {
        if (!cancelled) {
          setFallbackError('Could not generate compatible preview for this file.')
        }
      })
      .finally(() => {
        if (!cancelled) setIsGeneratingFallback(false)
      })

    return () => {
      cancelled = true
    }
  }, [filePath])

  const handlePreviewError = async (): Promise<void> => {
    if (!filePath || isGeneratingFallback) return
    setFallbackError('Preview failed to render. Re-select the file to regenerate preview.')
  }

  return (
    <aside className="rounded-lg border border-gray-800 bg-black/30 p-3 flex flex-col gap-2 min-h-0 overflow-hidden">
      <h2 className="text-sm font-semibold text-gray-200">Preview</h2>
      {!filePath && <p className="text-xs text-gray-500">Pick a file to preview it here.</p>}
      {filePath && !src && (
        <p className="text-xs text-gray-500">
          Preview is available for MP4, WEBM, MOV, and M4V files. You can still convert this file.
        </p>
      )}
      {isGeneratingFallback && <p className="text-xs text-gray-500">Buffering preview...</p>}
      {fallbackError && <p className="text-xs text-amber-400">{fallbackError}</p>}
      {src && (
        <video
          ref={videoRef}
          key={src}
          controls
          autoPlay
          muted
          playsInline
          src={src}
          className="w-full rounded bg-black aspect-video max-h-[240px]"
          preload="auto"
          onCanPlay={(event) => {
            setFallbackError('')
            const video = event.currentTarget
            if (video.paused) {
              void video.play().catch(() => {
                // Keep controls visible for manual play if autoplay is blocked.
              })
            }
          }}
          onStalled={() => {
            void handlePreviewError()
          }}
          onLoadedMetadata={(event) => {
            const video = event.currentTarget
            if (Number.isFinite(video.duration) && video.duration > 1) {
              video.currentTime = 1
            }
            if (video.paused) {
              void video.play().catch(() => {
                // Keep controls visible for manual play if autoplay is blocked.
              })
            }
          }}
          onError={() => {
            void handlePreviewError()
          }}
        />
      )}
      {src && (
        <button
          type="button"
          onClick={handlePlayPreview}
          className="self-start px-2.5 py-1 text-xs rounded bg-blue-600 hover:bg-blue-500 text-white"
        >
          Play Preview
        </button>
      )}
      {filePath && (
        <div className="mt-1 rounded border border-gray-800 bg-black/20 p-2">
          <h3 className="text-xs font-semibold text-gray-200">Metadata</h3>
          {isLoadingMetadata && <p className="text-xs text-gray-500 mt-1">Loading metadata...</p>}
          {!isLoadingMetadata && metadataRows.length === 0 && (
            <p className="text-xs text-gray-500 mt-1">Metadata unavailable for this file.</p>
          )}
          {!isLoadingMetadata && metadataRows.length > 0 && (
            <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
              {metadataRows.map((row) => (
                <div key={row.label} className="contents">
                  <dt className="text-gray-500">
                    {row.label}
                  </dt>
                  <dd className="text-gray-300 break-all">
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
      {filePath && <p className="text-xs text-gray-400 break-all">{filePath}</p>}
    </aside>
  )
}