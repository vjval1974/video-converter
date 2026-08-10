import { useState, useCallback } from 'react'
import { extractDropPaths } from './drop-paths'

interface FileDropZoneProps {
  onFilesAdded: (paths?: string[]) => void
}

export function FileDropZone({ onFilesAdded }: FileDropZoneProps) {
  const [isDragOver, setIsDragOver] = useState(false)
  const [dragDepth, setDragDepth] = useState(0)
  const [dropError, setDropError] = useState('')

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    e.dataTransfer.dropEffect = 'copy'
  }, [])

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragDepth((depth) => depth + 1)
    setIsDragOver(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragDepth((depth) => {
      const next = Math.max(0, depth - 1)
      if (next === 0) setIsDragOver(false)
      return next
    })
  }, [])

  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault()
      e.stopPropagation()
      setDragDepth(0)
      setIsDragOver(false)

      let resolvedPaths: string[] = []
      try {
        resolvedPaths = await window.electronAPI.resolveDroppedFiles(Array.from(e.dataTransfer.files))
      } catch {
        resolvedPaths = []
      }

      // Electron 43 can provide either File.path or text/uri-list depending on source app.
      const fallbackPaths = extractDropPaths(
        e.dataTransfer.files,
        e.dataTransfer.getData('text/uri-list'),
        e.dataTransfer.getData('text/plain')
      )

      const paths = Array.from(new Set([...resolvedPaths, ...fallbackPaths]))
      if (paths.length > 0) {
        setDropError('')
        onFilesAdded(paths)
        return
      }

      setDropError('Could not read dropped file paths. Drop from File Explorer or click to browse.')
    },
    [onFilesAdded]
  )

  return (
    <div
      onDragOver={handleDragOver}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      data-testid="drop-zone"
      className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors cursor-pointer ${
        isDragOver ? 'border-blue-400 bg-blue-900/20' : 'border-gray-600 hover:border-gray-400'
      }`}
      onClick={() => onFilesAdded()}
    >
      <p className="text-gray-400">
        {isDragOver ? 'Drop files here' : 'Drag and drop video files or click to browse'}
      </p>
      {dropError && <p className="text-xs text-amber-400 mt-2">{dropError}</p>}
    </div>
  )
}
