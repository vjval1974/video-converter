import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { ElectronAPI } from '../shared/types'
import { IPC_CHANNELS, IPC_EVENTS } from '../shared/types'

const api: ElectronAPI = {
  selectFiles: () => ipcRenderer.invoke(IPC_CHANNELS.SELECT_FILES),
  resolveDroppedFiles: async (files) => {
    const resolved = new Set<string>()
    for (const file of files) {
      try {
        const webUtilsPath = webUtils.getPathForFile(file)
        if (webUtilsPath) {
          resolved.add(webUtilsPath)
          continue
        }
      } catch {
        // Keep trying alternative extraction paths below.
      }

      const fileWithPath = file as File & { path?: string }
      const directPath = fileWithPath.path?.trim()
      if (directPath) {
        resolved.add(directPath)
      }
    }
    return Array.from(resolved)
  },
  selectOutputDir: () => ipcRenderer.invoke(IPC_CHANNELS.SELECT_OUTPUT_DIR),
  startConversion: (job) => ipcRenderer.invoke(IPC_CHANNELS.START_CONVERSION, job),
  cancelConversion: (jobId) => ipcRenderer.invoke(IPC_CHANNELS.CANCEL_CONVERSION, jobId),
  createPlayablePreview: (inputPath) => ipcRenderer.invoke(IPC_CHANNELS.CREATE_PREVIEW, inputPath),
  readPreviewData: (previewPath) => ipcRenderer.invoke(IPC_CHANNELS.READ_PREVIEW_DATA, previewPath),
  getVideoMetadata: (inputPath) => ipcRenderer.invoke(IPC_CHANNELS.GET_VIDEO_METADATA, inputPath),
  openOutputDir: (dirPath) => ipcRenderer.invoke(IPC_CHANNELS.OPEN_DIR, dirPath),
  getSettings: () => ipcRenderer.invoke(IPC_CHANNELS.GET_SETTINGS),
  saveSettings: (settings) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_SETTINGS, settings),

  onProgress: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: unknown): void =>
      callback(data as Parameters<typeof callback>[0])
    ipcRenderer.on(IPC_EVENTS.PROGRESS, handler)
    return () => {
      ipcRenderer.removeListener(IPC_EVENTS.PROGRESS, handler)
    }
  },
  onJobComplete: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: unknown): void =>
      callback(data as Parameters<typeof callback>[0])
    ipcRenderer.on(IPC_EVENTS.COMPLETE, handler)
    return () => {
      ipcRenderer.removeListener(IPC_EVENTS.COMPLETE, handler)
    }
  },
  onJobError: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: unknown): void =>
      callback(data as Parameters<typeof callback>[0])
    ipcRenderer.on(IPC_EVENTS.ERROR, handler)
    return () => {
      ipcRenderer.removeListener(IPC_EVENTS.ERROR, handler)
    }
  }
}

contextBridge.exposeInMainWorld('electronAPI', api)
