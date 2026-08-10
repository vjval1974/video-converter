export type ConversionStatus = 'queued' | 'converting' | 'done' | 'error' | 'cancelled'

export type OutputFormat = 'mp4' | 'mkv' | 'avi' | 'mov' | 'webm' | 'mp3' | 'aac' | 'gif'

export type QualityPreset = 'fast' | 'medium' | 'slow'

export const OUTPUT_FORMATS: OutputFormat[] = ['mp4', 'mkv', 'avi', 'mov', 'webm', 'mp3', 'aac', 'gif']

export const AUDIO_ONLY_FORMATS: OutputFormat[] = ['mp3', 'aac']

export interface ConversionJob {
  id: string
  inputPath: string
  fileName: string
  dateTakenMs?: number
  outputDir: string
  outputFormat: OutputFormat
  qualityPreset: QualityPreset
  crf: number
  targetSizeMb?: number
  muted?: boolean
  overlayText?: string
  overlayFontSize?: number
  status: ConversionStatus
  progress: number
  error?: string
}

export interface ProgressEvent {
  jobId: string
  percent: number
  timemark: string
}

export interface JobCompleteEvent {
  jobId: string
  outputPath: string
}

export interface JobErrorEvent {
  jobId: string
  error: string
}

export interface VideoMetadata {
  dateTaken?: string
  durationSeconds: number
  format: string
  bitrateKbps?: number
  sizeBytes: number
  width?: number
  height?: number
  codec?: string
  frameRate?: number
}

export interface AppSettings {
  lastOutputDir: string
  defaultFormat: OutputFormat
  defaultPreset: QualityPreset
  defaultCrf: number
  defaultTargetSizeMb?: number
}

export interface ElectronAPI {
  selectFiles(): Promise<string[]>
  resolveDroppedFiles(files: File[]): Promise<string[]>
  selectOutputDir(): Promise<string | null>
  startConversion(job: Omit<ConversionJob, 'status' | 'progress'>): Promise<void>
  cancelConversion(jobId: string): Promise<void>
  openOutputDir(dirPath: string): Promise<string>
  createPlayablePreview(inputPath: string): Promise<string | null>
  readPreviewData(previewPath: string): Promise<string | null>
  getVideoMetadata(inputPath: string): Promise<VideoMetadata | null>
  getSettings(): Promise<AppSettings>
  saveSettings(settings: Partial<AppSettings>): Promise<void>
  onProgress(callback: (event: ProgressEvent) => void): () => void
  onJobComplete(callback: (event: JobCompleteEvent) => void): () => void
  onJobError(callback: (event: JobErrorEvent) => void): () => void
}

export const IPC_CHANNELS = {
  SELECT_FILES: 'dialog:selectFiles',
  SELECT_OUTPUT_DIR: 'dialog:selectOutputDir',
  START_CONVERSION: 'conversion:start',
  CANCEL_CONVERSION: 'conversion:cancel',
  CREATE_PREVIEW: 'preview:createPlayable',
  READ_PREVIEW_DATA: 'preview:readData',
  GET_VIDEO_METADATA: 'preview:getMetadata',
  OPEN_DIR: 'shell:openDir',
  GET_SETTINGS: 'settings:get',
  SAVE_SETTINGS: 'settings:save'
} as const

export const IPC_EVENTS = {
  PROGRESS: 'conversion:progress',
  COMPLETE: 'conversion:complete',
  ERROR: 'conversion:error'
} as const