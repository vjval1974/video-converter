import type { ConversionJob, OutputFormat, QualityPreset, AppSettings } from '../shared/types'

export interface AppState {
  jobs: ConversionJob[]
  outputDir: string
  outputFormat: OutputFormat
  qualityPreset: QualityPreset
  crf: number
  targetSizeMb: number | null
  muteAll: boolean
  settingsLoaded: boolean
}

interface AddedFile {
  path: string
  dateTakenMs?: number
}

function sortJobsByDateTaken(jobs: ConversionJob[]): ConversionJob[] {
  return [...jobs].sort((a, b) => {
    const left = a.dateTakenMs ?? Number.MAX_SAFE_INTEGER
    const right = b.dateTakenMs ?? Number.MAX_SAFE_INTEGER
    if (left !== right) return left - right
    return a.fileName.localeCompare(b.fileName)
  })
}

export type AppAction =
  | { type: 'LOAD_SETTINGS'; settings: AppSettings }
  | { type: 'ADD_FILES'; files: AddedFile[] }
  | { type: 'UPDATE_PROGRESS'; jobId: string; progress: number }
  | { type: 'JOB_COMPLETE'; jobId: string }
  | { type: 'JOB_ERROR'; jobId: string; error: string }
  | { type: 'SET_OUTPUT_DIR'; dir: string }
  | { type: 'SET_FORMAT'; format: OutputFormat }
  | { type: 'SET_PRESET'; preset: QualityPreset }
  | { type: 'SET_CRF'; crf: number }
  | { type: 'SET_TARGET_SIZE'; targetSizeMb: number | null }
  | { type: 'SET_MUTE_ALL'; muteAll: boolean }
  | { type: 'SET_JOB_OVERLAY_TEXT'; jobId: string; overlayText: string }
  | { type: 'SET_JOB_OVERLAY_FONT_SIZE'; jobId: string; overlayFontSize: number }
  | { type: 'SET_JOB_MUTED'; jobId: string; muted: boolean }
  | { type: 'REQUEUE_JOB'; jobId: string }
  | { type: 'REMOVE_JOB'; jobId: string }
  | { type: 'CANCEL_JOB'; jobId: string }
  | { type: 'START_JOB'; jobId: string }

export const initialState: AppState = {
  jobs: [],
  outputDir: '',
  outputFormat: 'mp4',
  qualityPreset: 'medium',
  crf: 23,
  targetSizeMb: null,
  muteAll: false,
  settingsLoaded: false
}

export function reducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'LOAD_SETTINGS':
      return {
        ...state,
        outputDir: action.settings.lastOutputDir,
        outputFormat: 'mp4',
        qualityPreset: action.settings.defaultPreset,
        crf: action.settings.defaultCrf,
        targetSizeMb: action.settings.defaultTargetSizeMb ?? null,
        muteAll: false,
        settingsLoaded: true
      }
    case 'ADD_FILES': {
      const newJobs: ConversionJob[] = action.files.map(({ path: filePath, dateTakenMs }) => ({
        id: crypto.randomUUID(),
        inputPath: filePath,
        fileName: filePath.split(/[\\/]/).pop() || filePath,
        dateTakenMs,
        outputDir: state.outputDir,
        outputFormat: state.outputFormat,
        qualityPreset: state.qualityPreset,
        crf: state.crf,
        targetSizeMb: state.targetSizeMb ?? undefined,
        overlayText: '',
        overlayFontSize: 140,
        muted: false,
        status: 'queued',
        progress: 0
      }))
      return { ...state, jobs: sortJobsByDateTaken([...state.jobs, ...newJobs]) }
    }
    case 'UPDATE_PROGRESS':
      return {
        ...state,
        jobs: state.jobs.map((j) =>
          j.id === action.jobId ? { ...j, progress: action.progress, status: 'converting' } : j
        )
      }
    case 'JOB_COMPLETE':
      return {
        ...state,
        jobs: state.jobs.map((j) =>
          j.id === action.jobId ? { ...j, status: 'done', progress: 100 } : j
        )
      }
    case 'JOB_ERROR':
      return {
        ...state,
        jobs: state.jobs.map((j) =>
          j.id === action.jobId ? { ...j, status: 'error', error: action.error } : j
        )
      }
    case 'START_JOB':
      return {
        ...state,
        jobs: state.jobs.map((j) =>
          j.id === action.jobId ? { ...j, status: 'converting', progress: 0, error: undefined } : j
        )
      }
    case 'SET_OUTPUT_DIR':
      return { ...state, outputDir: action.dir }
    case 'SET_FORMAT':
      return { ...state, outputFormat: action.format }
    case 'SET_PRESET':
      return { ...state, qualityPreset: action.preset }
    case 'SET_CRF':
      return { ...state, crf: action.crf }
    case 'SET_TARGET_SIZE':
      return { ...state, targetSizeMb: action.targetSizeMb }
    case 'SET_MUTE_ALL':
      return { ...state, muteAll: action.muteAll }
    case 'SET_JOB_OVERLAY_TEXT':
      return {
        ...state,
        jobs: state.jobs.map((j) =>
          j.id === action.jobId && j.status !== 'converting' ? { ...j, overlayText: action.overlayText } : j
        )
      }
    case 'SET_JOB_OVERLAY_FONT_SIZE':
      return {
        ...state,
        jobs: state.jobs.map((j) =>
          j.id === action.jobId && j.status !== 'converting'
            ? { ...j, overlayFontSize: Math.min(Math.max(Math.floor(action.overlayFontSize), 12), 400) }
            : j
        )
      }
    case 'SET_JOB_MUTED':
      return {
        ...state,
        jobs: state.jobs.map((j) =>
          j.id === action.jobId && j.status !== 'converting' ? { ...j, muted: action.muted } : j
        )
      }
    case 'REQUEUE_JOB':
      return {
        ...state,
        jobs: state.jobs.map((j) =>
          j.id === action.jobId
            ? {
                ...j,
                status: 'queued',
                progress: 0,
                error: undefined
              }
            : j
        )
      }
    case 'REMOVE_JOB':
      return { ...state, jobs: state.jobs.filter((j) => j.id !== action.jobId) }
    case 'CANCEL_JOB':
      return {
        ...state,
        jobs: state.jobs.map((j) => (j.id === action.jobId ? { ...j, status: 'cancelled' } : j))
      }
    default:
      return state
  }
}
