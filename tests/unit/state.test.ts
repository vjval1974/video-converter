import { describe, expect, test, vi } from 'vitest'
import { initialState, reducer } from '../../src/renderer/state'

describe('app reducer', () => {
  test('adds dropped files into queued jobs', () => {
    const uuidSpy = vi
      .spyOn(globalThis.crypto, 'randomUUID')
      .mockReturnValue('00000000-0000-4000-8000-000000000001')

    const state = reducer(initialState, {
      type: 'ADD_FILES',
      files: [{ path: 'C:\\Repos\\Personal\\Conversion\\MVI_1265.MP4' }]
    })

    expect(state.jobs).toHaveLength(1)
    expect(state.jobs[0]).toMatchObject({
      id: '00000000-0000-4000-8000-000000000001',
      fileName: 'MVI_1265.MP4',
      status: 'queued',
      progress: 0
    })

    uuidSpy.mockRestore()
  })

  test('keeps table jobs ordered by date taken', () => {
    const uuidSpy = vi.spyOn(globalThis.crypto, 'randomUUID')
    uuidSpy
      .mockReturnValueOnce('00000000-0000-4000-8000-000000000011')
      .mockReturnValueOnce('00000000-0000-4000-8000-000000000022')

    const state = reducer(initialState, {
      type: 'ADD_FILES',
      files: [
        { path: 'C:\\video\\later.mp4', dateTakenMs: 2000 },
        { path: 'C:\\video\\earlier.mp4', dateTakenMs: 1000 }
      ]
    })

    expect(state.jobs.map((job) => job.fileName)).toEqual(['earlier.mp4', 'later.mp4'])

    uuidSpy.mockRestore()
  })

  test('loads MP4 as default format for non-technical default behavior', () => {
    const state = reducer(initialState, {
      type: 'LOAD_SETTINGS',
      settings: {
        lastOutputDir: 'C:\\Temp',
        defaultFormat: 'webm',
        defaultPreset: 'fast',
        defaultCrf: 30
      }
    })

    expect(state.outputFormat).toBe('mp4')
  })

  test('marks job as done at 100 percent', () => {
    const seeded = {
      ...initialState,
      jobs: [
        {
          id: 'job-1',
          inputPath: 'C:\\Repos\\Personal\\Conversion\\MVI_1265.MP4',
          fileName: 'MVI_1265.MP4',
          outputDir: 'C:\\Temp',
          outputFormat: 'mp4' as const,
          qualityPreset: 'medium' as const,
          crf: 23,
          status: 'converting' as const,
          progress: 64
        }
      ]
    }

    const state = reducer(seeded, { type: 'JOB_COMPLETE', jobId: 'job-1' })
    expect(state.jobs[0].status).toBe('done')
    expect(state.jobs[0].progress).toBe(100)
  })

  test('requeues a completed job for reconversion', () => {
    const seeded = {
      ...initialState,
      jobs: [
        {
          id: 'job-1',
          inputPath: 'C:\\Repos\\Personal\\Conversion\\MVI_1265.MP4',
          fileName: 'MVI_1265.MP4',
          outputDir: 'C:\\Temp',
          outputFormat: 'mp4' as const,
          qualityPreset: 'medium' as const,
          crf: 23,
          status: 'done' as const,
          progress: 100,
          error: 'old error'
        }
      ]
    }

    const state = reducer(seeded, { type: 'REQUEUE_JOB', jobId: 'job-1' })
    expect(state.jobs[0].status).toBe('queued')
    expect(state.jobs[0].progress).toBe(0)
    expect(state.jobs[0].error).toBeUndefined()
  })

  test('toggles mute all for queue-wide mute control', () => {
    const state = reducer(initialState, { type: 'SET_MUTE_ALL', muteAll: true })
    expect(state.muteAll).toBe(true)
  })

  test('toggles per-file mute state', () => {
    const seeded = {
      ...initialState,
      jobs: [
        {
          id: 'job-1',
          inputPath: 'C:\\Repos\\Personal\\Conversion\\MVI_1265.MP4',
          fileName: 'MVI_1265.MP4',
          outputDir: 'C:\\Temp',
          outputFormat: 'mp4' as const,
          qualityPreset: 'medium' as const,
          crf: 23,
          status: 'queued' as const,
          progress: 0,
          muted: false
        }
      ]
    }

    const state = reducer(seeded, { type: 'SET_JOB_MUTED', jobId: 'job-1', muted: true })
    expect(state.jobs[0].muted).toBe(true)
  })
})
