import { BrowserWindow, dialog, ipcMain, shell, app } from 'electron'
import { readFileSync, writeFileSync, existsSync, renameSync } from 'fs'
import { readFile } from 'fs/promises'
import { join } from 'path'
import { ConversionManager, createPlayablePreview, getVideoMetadata } from './converter'
import { IPC_CHANNELS, IPC_EVENTS } from '../shared/types'
import type { AppSettings, ConversionJob } from '../shared/types'

const settingsPath = join(app.getPath('userData'), 'video-converter-settings.json')

function loadSettings(): AppSettings {
  const defaults: AppSettings = {
    lastOutputDir: app.getPath('videos'),
    defaultFormat: 'mp4',
    defaultPreset: 'medium',
    defaultCrf: 23
  }
  if (!existsSync(settingsPath)) return defaults
  try {
    return { ...defaults, ...JSON.parse(readFileSync(settingsPath, 'utf-8')) }
  } catch {
    return defaults
  }
}

function saveSettings(settings: AppSettings): void {
  const tmpPath = settingsPath + '.tmp'
  writeFileSync(tmpPath, JSON.stringify(settings, null, 2))
  renameSync(tmpPath, settingsPath)
}

export function registerIpcHandlers(mainWindow: BrowserWindow): void {
  const converter = new ConversionManager()
  let currentSettings = loadSettings()

  ipcMain.handle(IPC_CHANNELS.SELECT_FILES, async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: 'Video Files',
          extensions: ['mp4', 'mkv', 'avi', 'mov', 'webm', 'flv', 'wmv', 'mpg', 'mpeg', 'm4v']
        },
        { name: 'All Files', extensions: ['*'] }
      ],
      defaultPath: app.getPath('videos')
    })
    return result.canceled ? [] : result.filePaths
  })

  ipcMain.handle(IPC_CHANNELS.SELECT_OUTPUT_DIR, async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory'],
      defaultPath: currentSettings.lastOutputDir
    })
    if (result.canceled || result.filePaths.length === 0) return null
    const dir = result.filePaths[0]
    currentSettings = { ...currentSettings, lastOutputDir: dir }
    saveSettings(currentSettings)
    return dir
  })

  ipcMain.handle(
    IPC_CHANNELS.START_CONVERSION,
    async (_event, job: Omit<ConversionJob, 'status' | 'progress'>) => {
      await converter.startConversion(job, {
        onProgress: (event) => mainWindow.webContents.send(IPC_EVENTS.PROGRESS, event),
        onComplete: (event) => mainWindow.webContents.send(IPC_EVENTS.COMPLETE, event),
        onError: (event) => mainWindow.webContents.send(IPC_EVENTS.ERROR, event)
      })
    }
  )

  ipcMain.handle(IPC_CHANNELS.CANCEL_CONVERSION, async (_event, jobId: string) => {
    converter.cancelConversion(jobId)
  })

  ipcMain.handle(IPC_CHANNELS.OPEN_DIR, async (_event, dirPath: string) => {
    return shell.openPath(dirPath)
  })

  ipcMain.handle(IPC_CHANNELS.CREATE_PREVIEW, async (_event, inputPath: string) => {
    try {
      return await createPlayablePreview(inputPath)
    } catch {
      return null
    }
  })

  ipcMain.handle(IPC_CHANNELS.READ_PREVIEW_DATA, async (_event, previewPath: string) => {
    try {
      const bytes = await readFile(previewPath)
      return bytes.toString('base64')
    } catch {
      return null
    }
  })

  ipcMain.handle(IPC_CHANNELS.GET_VIDEO_METADATA, async (_event, inputPath: string) => {
    try {
      return await getVideoMetadata(inputPath)
    } catch {
      return null
    }
  })

  ipcMain.handle(IPC_CHANNELS.GET_SETTINGS, async () => {
    return currentSettings
  })

  ipcMain.handle(IPC_CHANNELS.SAVE_SETTINGS, async (_event, partial: Partial<AppSettings>) => {
    currentSettings = { ...currentSettings, ...partial }
    saveSettings(currentSettings)
  })
}