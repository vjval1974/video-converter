import { useReducer, useEffect, useCallback, useMemo, useState } from 'react'
import { initialState, reducer } from './state'
import { FileDropZone } from './components/FileDropZone'
import { FormatSelector } from './components/FormatSelector'
import { ConversionQueue } from './components/ConversionQueue'
import { VideoPreview } from './components/VideoPreview'

function directoryOf(filePath: string): string {
  return filePath.replace(/[\\/][^\\/]+$/, '')
}

export default function App() {
  const [state, dispatch] = useReducer(reducer, initialState)
  const [previewPath, setPreviewPath] = useState('')
  const [selectedJobId, setSelectedJobId] = useState('')
  const [statusMessage, setStatusMessage] = useState('')

  useEffect(() => {
    window.electronAPI.getSettings().then((settings) => {
      dispatch({ type: 'LOAD_SETTINGS', settings })
    })
  }, [])

  useEffect(() => {
    const unsubProgress = window.electronAPI.onProgress((event) => {
      dispatch({ type: 'UPDATE_PROGRESS', jobId: event.jobId, progress: event.percent })
    })
    const unsubComplete = window.electronAPI.onJobComplete((event) => {
      dispatch({ type: 'JOB_COMPLETE', jobId: event.jobId })
    })
    const unsubError = window.electronAPI.onJobError((event) => {
      dispatch({ type: 'JOB_ERROR', jobId: event.jobId, error: event.error })
    })
    return () => {
      unsubProgress()
      unsubComplete()
      unsubError()
    }
  }, [])

  useEffect(() => {
    if (state.jobs.length === 0) {
      setSelectedJobId('')
      setPreviewPath('')
      return
    }

    const selectedJob = state.jobs.find((job) => job.id === selectedJobId)
    if (!selectedJob) {
      const first = state.jobs[0]
      setSelectedJobId(first.id)
      setPreviewPath(first.inputPath)
    }
  }, [state.jobs, selectedJobId])

  const handleAddFiles = useCallback(async (paths?: string[]) => {
    const filePaths = paths ?? (await window.electronAPI.selectFiles())
    if (filePaths.length > 0) {
      const filesWithDate = await Promise.all(
        filePaths.map(async (filePath) => {
          const metadata = await window.electronAPI.getVideoMetadata(filePath).catch(() => null)
          const dateTaken = metadata?.dateTaken ? new Date(metadata.dateTaken).getTime() : Number.NaN
          return {
            path: filePath,
            dateTakenMs: Number.isFinite(dateTaken) ? dateTaken : undefined
          }
        })
      )

      dispatch({ type: 'ADD_FILES', files: filesWithDate })

      if (!state.outputDir.trim()) {
        const inferredDir = directoryOf(filePaths[0])
        if (inferredDir) {
          dispatch({ type: 'SET_OUTPUT_DIR', dir: inferredDir })
          window.electronAPI.saveSettings({ lastOutputDir: inferredDir })
        }
      }
    }
  }, [state.outputDir])

  const handleSelectOutputDir = useCallback(async () => {
    const dir = await window.electronAPI.selectOutputDir()
    if (dir) {
      dispatch({ type: 'SET_OUTPUT_DIR', dir })
      window.electronAPI.saveSettings({ lastOutputDir: dir })
    }
  }, [])

  const handleStartAll = useCallback(() => {
    const queued = state.jobs.filter((j) => j.status === 'queued')
    let targetOutputDir = state.outputDir.trim()

    if (!targetOutputDir && queued.length > 0) {
      const inferredDir = directoryOf(queued[0].inputPath)
      if (inferredDir) {
        targetOutputDir = inferredDir
        dispatch({ type: 'SET_OUTPUT_DIR', dir: inferredDir })
        window.electronAPI.saveSettings({ lastOutputDir: inferredDir })
      }
    }

    for (const job of queued) {
      dispatch({ type: 'START_JOB', jobId: job.id })
      window.electronAPI.startConversion({
        id: job.id,
        inputPath: job.inputPath,
        fileName: job.fileName,
        dateTakenMs: job.dateTakenMs,
        outputDir: targetOutputDir,
        outputFormat: state.outputFormat,
        qualityPreset: state.qualityPreset,
        crf: state.crf,
        targetSizeMb: state.targetSizeMb ?? undefined,
        muted: state.muteAll || !!job.muted,
        overlayText: job.overlayText?.trim() || undefined,
        overlayFontSize: job.overlayFontSize ?? 140
      })
    }
    setStatusMessage('')
  }, [state.jobs, state.outputDir, state.outputFormat, state.qualityPreset, state.crf, state.targetSizeMb, state.muteAll])

  const handleCancel = useCallback((jobId: string) => {
    window.electronAPI.cancelConversion(jobId)
    dispatch({ type: 'CANCEL_JOB', jobId })
  }, [])

  const handleRemove = useCallback((jobId: string) => {
    dispatch({ type: 'REMOVE_JOB', jobId })
  }, [])

  const handleRequeue = useCallback((jobId: string) => {
    dispatch({ type: 'REQUEUE_JOB', jobId })
  }, [])

  const handleSelectJob = useCallback((jobId: string, inputPath: string) => {
    setSelectedJobId(jobId)
    setPreviewPath(inputPath)
  }, [])

  const resolvedOutputDir = useMemo(() => {
    if (state.outputDir.trim()) return state.outputDir.trim()
    if (previewPath) return directoryOf(previewPath)
    if (state.jobs.length > 0) return directoryOf(state.jobs[0].inputPath)
    return ''
  }, [state.outputDir, previewPath, state.jobs])

  const handleOpenOutputDir = useCallback(async () => {
    if (!resolvedOutputDir) {
      setStatusMessage('No folder available yet. Add a file or choose an output folder first.')
      return
    }

    const selectedVideoDir = previewPath ? directoryOf(previewPath) : ''
    const result = await window.electronAPI.openOutputDir(resolvedOutputDir)
    if (result && selectedVideoDir && selectedVideoDir !== resolvedOutputDir) {
      const fallbackResult = await window.electronAPI.openOutputDir(selectedVideoDir)
      if (!fallbackResult) {
        dispatch({ type: 'SET_OUTPUT_DIR', dir: selectedVideoDir })
        window.electronAPI.saveSettings({ lastOutputDir: selectedVideoDir })
        setStatusMessage('')
        return
      }
      setStatusMessage(`Could not open folder: ${fallbackResult}`)
      return
    }

    if (result) {
      setStatusMessage(`Could not open folder: ${result}`)
      return
    }
    setStatusMessage('')
  }, [dispatch, previewPath, resolvedOutputDir])

  const queuedCount = state.jobs.filter((j) => j.status === 'queued').length
  const outputDirDisplay = resolvedOutputDir.split(/[\\/]/).slice(-2).join('/')
  const helperText = useMemo(() => {
    if (!state.settingsLoaded) return 'Loading settings...'
    if (!resolvedOutputDir) return 'No output folder selected: conversion will save next to the input file.'
    if (queuedCount === 0) return 'Add videos to build your conversion queue.'
    return `${queuedCount} file${queuedCount === 1 ? '' : 's'} ready to convert.`
  }, [queuedCount, resolvedOutputDir, state.settingsLoaded])

  return (
    <div className="flex flex-col h-screen overflow-hidden p-4 gap-4 bg-gradient-to-b from-gray-900 to-gray-950">
      <h1 className="text-2xl font-bold text-white">Video Converter</h1>

      <div className="grid grid-cols-1 md:grid-cols-[2fr_1fr] gap-4 min-h-0 flex-1 overflow-y-auto">
        <div className="flex flex-col gap-4 min-h-0">
          <FileDropZone onFilesAdded={handleAddFiles} />

          <FormatSelector
            format={state.outputFormat}
            preset={state.qualityPreset}
            crf={state.crf}
            targetSizeMb={state.targetSizeMb}
            muteAll={state.muteAll}
            onFormatChange={(f) => {
              dispatch({ type: 'SET_FORMAT', format: f })
              window.electronAPI.saveSettings({ defaultFormat: f })
            }}
            onPresetChange={(p) => {
              dispatch({ type: 'SET_PRESET', preset: p })
              window.electronAPI.saveSettings({ defaultPreset: p })
            }}
            onCrfChange={(c) => {
              dispatch({ type: 'SET_CRF', crf: c })
              window.electronAPI.saveSettings({ defaultCrf: c })
            }}
            onTargetSizeChange={(targetSizeMb) => {
              dispatch({ type: 'SET_TARGET_SIZE', targetSizeMb })
              window.electronAPI.saveSettings({ defaultTargetSizeMb: targetSizeMb ?? undefined })
            }}
            onMuteAllChange={(muteAll) => {
              dispatch({ type: 'SET_MUTE_ALL', muteAll })
            }}
          />

          <div className="flex-1 min-h-0 overflow-y-auto rounded-lg border border-gray-800 p-2 bg-black/10">
            <ConversionQueue
              jobs={state.jobs}
              muteAll={state.muteAll}
              onCancel={handleCancel}
              onRemove={handleRemove}
              onRequeue={handleRequeue}
              onMutedChange={(jobId, muted) => dispatch({ type: 'SET_JOB_MUTED', jobId, muted })}
              onOverlayTextChange={(jobId, overlayText) =>
                dispatch({ type: 'SET_JOB_OVERLAY_TEXT', jobId, overlayText })
              }
              onOverlayFontSizeChange={(jobId, overlayFontSize) =>
                dispatch({ type: 'SET_JOB_OVERLAY_FONT_SIZE', jobId, overlayFontSize })
              }
              onPreview={(jobId, inputPath) => handleSelectJob(jobId, inputPath)}
              selectedJobId={selectedJobId}
            />
          </div>
        </div>

        <VideoPreview filePath={previewPath} />
      </div>

      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-t border-gray-700 pt-3">
        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={handleSelectOutputDir}
            title={resolvedOutputDir || 'Auto: source file folder'}
            className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 rounded text-sm"
          >
            Output: {outputDirDisplay || 'Auto (source folder)'}
          </button>
          <button
            onClick={handleOpenOutputDir}
            disabled={!resolvedOutputDir}
            data-testid="open-folder"
            className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 rounded text-sm disabled:opacity-40"
          >
            Open Folder
          </button>
          <span className="text-sm text-gray-400">{helperText}</span>
        </div>
        <button
          onClick={handleStartAll}
          disabled={queuedCount === 0}
          className="px-5 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-600 disabled:opacity-50 rounded font-medium"
        >
          Convert {queuedCount > 0 ? `(${queuedCount})` : ''}
        </button>
      </div>
      {statusMessage && <p className="text-xs text-red-300">{statusMessage}</p>}
    </div>
  )
}
