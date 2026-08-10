import ffmpeg, { FfmpegCommand } from 'fluent-ffmpeg'
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg'
import { app } from 'electron'
import { existsSync, unlinkSync, accessSync, constants, chmodSync, mkdirSync, statSync, utimesSync } from 'fs'
import { createHash } from 'crypto'
import * as path from 'path'
import { cpus } from 'os'
import { getTargetBitrateKbps, getTargetSizeBytes } from './size-utils'
import type {
  ConversionJob,
  OutputFormat,
  ProgressEvent,
  JobCompleteEvent,
  JobErrorEvent,
  VideoMetadata
} from '../shared/types'
import { AUDIO_ONLY_FORMATS } from '../shared/types'

function getFfmpegPath(): string {
  if (app.isPackaged) {
    return ffmpegInstaller.path.replace('app.asar', 'app.asar.unpacked')
  }
  return ffmpegInstaller.path
}

const ffmpegPath = getFfmpegPath()
ffmpeg.setFfmpegPath(ffmpegPath)

const AVAILABLE_CPU_THREADS = Math.max(cpus().length, 1)
const FFMPEG_THREAD_COUNT = Math.max(1, AVAILABLE_CPU_THREADS - 1)

if (process.platform === 'darwin' && app.isPackaged) {
  try {
    chmodSync(ffmpegPath, 0o755)
  } catch {
    /* already executable */
  }
}

function timemarkToSeconds(timemark: string): number {
  const parts = timemark.split(':')
  if (parts.length !== 3) return 0
  return parseFloat(parts[0]) * 3600 + parseFloat(parts[1]) * 60 + parseFloat(parts[2])
}

function getDuration(filePath: string): Promise<number> {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err) return reject(err)
      resolve(metadata.format.duration ?? 0)
    })
  })
}

function parseFrameRate(value?: string): number | undefined {
  if (!value || value === '0/0') return undefined
  const [numRaw, denRaw] = value.split('/')
  const numerator = Number(numRaw)
  const denominator = Number(denRaw)
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return undefined
  return numerator / denominator
}

export function getVideoMetadata(inputPath: string): Promise<VideoMetadata> {
  return new Promise((resolve, reject) => {
    if (!existsSync(inputPath)) {
      reject(new Error(`Input file not found: ${inputPath}`))
      return
    }

    const stats = statSync(inputPath)

    ffmpeg.ffprobe(inputPath, (err, metadata) => {
      if (err) {
        reject(err)
        return
      }

      const videoStream = metadata.streams?.find((stream) => stream.codec_type === 'video')
      const formatName = metadata.format.format_long_name || metadata.format.format_name || 'Unknown'
      const durationSeconds = Number(metadata.format.duration ?? 0)
      const bitrateBits = Number(metadata.format.bit_rate ?? 0)
      const creationTime = metadata.format.tags?.creation_time ?? videoStream?.tags?.creation_time
      const fps = parseFrameRate(videoStream?.avg_frame_rate || videoStream?.r_frame_rate)

      resolve({
        dateTaken: creationTime || stats.birthtime.toISOString(),
        durationSeconds: Number.isFinite(durationSeconds) ? durationSeconds : 0,
        format: formatName,
        bitrateKbps: bitrateBits > 0 ? Math.round(bitrateBits / 1000) : undefined,
        sizeBytes: stats.size,
        width: typeof videoStream?.width === 'number' ? videoStream.width : undefined,
        height: typeof videoStream?.height === 'number' ? videoStream.height : undefined,
        codec: videoStream?.codec_name,
        frameRate: fps
      })
    })
  })
}

function getVideoCodec(format: OutputFormat): string {
  switch (format) {
    case 'mp4':
    case 'mov':
    case 'mkv':
      return 'libx264'
    case 'avi':
      return 'libxvid'
    case 'webm':
      return 'libvpx-vp9'
    case 'gif':
      return 'gif'
    default:
      return 'libx264'
  }
}

function getAudioCodec(format: OutputFormat): string {
  switch (format) {
    case 'mp4':
    case 'mov':
    case 'mkv':
      return 'aac'
    case 'avi':
      return 'mp3'
    case 'webm':
      return 'libopus'
    case 'mp3':
      return 'libmp3lame'
    case 'aac':
      return 'aac'
    default:
      return 'aac'
  }
}

function getOutputPath(inputPath: string, outputDir: string, format: OutputFormat): string {
  const baseName = path.basename(inputPath, path.extname(inputPath))
  let outputPath = path.join(outputDir, `${baseName}.${format}`)
  let counter = 1
  while (existsSync(outputPath)) {
    outputPath = path.join(outputDir, `${baseName} (${counter}).${format}`)
    counter++
  }
  return outputPath
}

function getDefaultAudioBitrateKbps(format: OutputFormat): number {
  switch (format) {
    case 'webm':
      return 96
    case 'mp3':
      return 160
    case 'aac':
      return 160
    default:
      return 128
  }
}

function escapeDrawtextText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'")
    .replace(/%/g, '\\%')
    .replace(/\n/g, '\\n')
}

function getOverlayFilter(overlayText: string, overlayFontSize: number): string {
  const escaped = escapeDrawtextText(overlayText)
  const clampedFontSize = Math.min(Math.max(Math.floor(overlayFontSize), 12), 400)
  const overlayMargin = 44
  return `drawtext=text='${escaped}':fontcolor=white:fontsize=${clampedFontSize}:font='Arial Bold':borderw=2:bordercolor=white:x=w-tw-${overlayMargin}:y=h-th-${overlayMargin}`
}

interface ConversionCallbacks {
  onProgress: (event: ProgressEvent) => void
  onComplete: (event: JobCompleteEvent) => void
  onError: (event: JobErrorEvent) => void
}

const previewCache = new Map<string, string>()
const PREVIEW_CACHE_VERSION = 'v4-h264-baseline-full'
const PREVIEW_START_OFFSET_SECONDS = 0.5

function getPreviewCacheKey(inputPath: string): string {
  const stats = statSync(inputPath)
  return `${PREVIEW_CACHE_VERSION}|${inputPath}|${stats.size}|${stats.mtimeMs}`
}

export async function createPlayablePreview(inputPath: string): Promise<string> {
  if (!existsSync(inputPath)) {
    throw new Error(`Input file not found: ${inputPath}`)
  }

  const cacheKey = getPreviewCacheKey(inputPath)
  const cached = previewCache.get(cacheKey)
  if (cached && existsSync(cached)) {
    return cached
  }

  const previewsDir = path.join(app.getPath('temp'), 'video-converter-previews')
  mkdirSync(previewsDir, { recursive: true })

  const base = path.basename(inputPath, path.extname(inputPath))
  const hash = createHash('sha1').update(cacheKey).digest('hex').slice(0, 10)
  const outputPath = path.join(previewsDir, `${base}-${hash}.mp4`)

  if (existsSync(outputPath)) {
    previewCache.set(cacheKey, outputPath)
    return outputPath
  }

  await new Promise<void>((resolve, reject) => {
    ffmpeg(inputPath)
      .output(outputPath)
      .addOption('-ss', PREVIEW_START_OFFSET_SECONDS.toString())
      .addOption('-an')
      .videoCodec('libx264')
      .addOption('-preset', 'veryfast')
      .addOption('-crf', '28')
      .addOption('-profile:v', 'baseline')
      .addOption('-level', '3.0')
      .addOption('-movflags', '+faststart')
      .addOption('-pix_fmt', 'yuv420p')
      .addOption('-vf', 'scale=480:-2')
      .on('end', () => {
        previewCache.set(cacheKey, outputPath)
        resolve()
      })
      .on('error', (err, _stdout, stderr) => reject(new Error(stderr || err.message)))
      .run()
  })

  return outputPath
}

export class ConversionManager {
  private activeCommands = new Map<string, FfmpegCommand>()
  private queue: Array<{ job: Omit<ConversionJob, 'status' | 'progress'>; callbacks: ConversionCallbacks }> = []
  private isProcessing = false

  async startConversion(
    job: Omit<ConversionJob, 'status' | 'progress'>,
    callbacks: ConversionCallbacks
  ): Promise<void> {
    this.queue.push({ job, callbacks })
    this.processNext()
  }

  cancelConversion(jobId: string): void {
    const command = this.activeCommands.get(jobId)
    if (command) {
      command.kill('SIGKILL')
      this.activeCommands.delete(jobId)
    }
    this.queue = this.queue.filter((item) => item.job.id !== jobId)
  }

  private async processNext(): Promise<void> {
    if (this.isProcessing || this.queue.length === 0) return

    this.isProcessing = true
    const { job, callbacks } = this.queue.shift()!

    if (!existsSync(job.inputPath)) {
      callbacks.onError({ jobId: job.id, error: `Input file not found: ${job.inputPath}` })
      this.isProcessing = false
      this.processNext()
      return
    }

    let effectiveOutputDir = job.outputDir
    try {
      accessSync(effectiveOutputDir, constants.W_OK)
    } catch {
      const fallbackDir = path.dirname(job.inputPath)
      try {
        accessSync(fallbackDir, constants.W_OK)
        effectiveOutputDir = fallbackDir
      } catch {
        callbacks.onError({ jobId: job.id, error: `Output directory not writable: ${job.outputDir}` })
        this.isProcessing = false
        this.processNext()
        return
      }
    }

    const outputPath = getOutputPath(job.inputPath, effectiveOutputDir, job.outputFormat)
    const inputStats = statSync(job.inputPath)
    const isAudioOnly = AUDIO_ONLY_FORMATS.includes(job.outputFormat)
    const muted = !!job.muted
    const overlayText = job.overlayText?.trim() ?? ''
    const overlayFontSize = job.overlayFontSize ?? 140

    let duration = 0
    try {
      duration = await getDuration(job.inputPath)
    } catch {
      // Keep converting even when ffprobe is unavailable; progress will use ffmpeg's percent fallback.
      duration = 0
    }

    const command = ffmpeg(job.inputPath).output(outputPath)
    command.addOption('-threads', FFMPEG_THREAD_COUNT.toString())

    if (job.outputFormat !== 'gif') {
      command.addOption('-map_metadata', '0')
      if (job.outputFormat === 'mp4' || job.outputFormat === 'mov') {
        command.addOption('-movflags', '+use_metadata_tags')
      }
    }

    if (job.targetSizeMb && job.targetSizeMb > 0 && job.outputFormat !== 'gif') {
      command.addOption('-fs', getTargetSizeBytes(job.targetSizeMb).toString())
    }

    if (isAudioOnly) {
      command.noVideo().audioCodec(getAudioCodec(job.outputFormat))

      if (muted) {
        command.audioFilters('volume=0')
      }

      if (job.targetSizeMb && duration > 0) {
        const audioBitrate = getTargetBitrateKbps(job.targetSizeMb, duration)
        command.audioBitrate(`${audioBitrate}k`)
      }
    } else {
      command.videoCodec(getVideoCodec(job.outputFormat))

      if (muted) {
        command.noAudio()
      } else {
        command.audioCodec(getAudioCodec(job.outputFormat))
      }

      if (overlayText) {
        command.videoFilters(getOverlayFilter(overlayText, overlayFontSize))
      }

      if (job.targetSizeMb && duration > 0 && job.outputFormat !== 'gif') {
        const totalBitrate = getTargetBitrateKbps(job.targetSizeMb, duration)
        const audioBitrate = muted ? 0 : getDefaultAudioBitrateKbps(job.outputFormat)
        const videoBitrate = Math.max(totalBitrate - audioBitrate, 200)

        if (!muted) {
          command.audioBitrate(`${audioBitrate}k`)
        }
        command.videoBitrate(`${videoBitrate}k`)

        if (job.outputFormat === 'webm') {
          const speed = job.qualityPreset === 'fast' ? '4' : job.qualityPreset === 'medium' ? '2' : '1'
          command.addOption('-speed', speed)
        } else {
          const preset =
            job.qualityPreset === 'fast' ? 'veryfast' : job.qualityPreset === 'medium' ? 'medium' : 'slow'
          command.addOption('-preset', preset)
        }
      } else if (job.outputFormat === 'webm') {
        const speed = job.qualityPreset === 'fast' ? '4' : job.qualityPreset === 'medium' ? '2' : '1'
        command.addOption('-crf', job.crf.toString()).addOption('-b:v', '0').addOption('-speed', speed)
      } else if (job.outputFormat !== 'gif') {
        const preset =
          job.qualityPreset === 'fast' ? 'veryfast' : job.qualityPreset === 'medium' ? 'medium' : 'slow'
        command.addOption('-crf', job.crf.toString()).addOption('-preset', preset)
      }
    }

    command
      .on('progress', (progress) => {
        const computedPercent =
          duration > 0
            ? Math.min((timemarkToSeconds(progress.timemark) / duration) * 100, 100)
            : Math.min(progress.percent ?? 0, 100)
        callbacks.onProgress({ jobId: job.id, percent: computedPercent, timemark: progress.timemark ?? '0:00:00.00' })
      })
      .on('end', () => {
        this.activeCommands.delete(job.id)
        this.isProcessing = false
        try {
          utimesSync(outputPath, inputStats.atime, inputStats.mtime)
        } catch {
          /* non-critical: filesystem may not support setting timestamps */
        }
        callbacks.onComplete({ jobId: job.id, outputPath })
        this.processNext()
      })
      .on('error', (err, _stdout, stderr) => {
        this.activeCommands.delete(job.id)
        this.isProcessing = false

        if (err.message.includes('SIGKILL') || err.message.includes('SIGTERM')) {
          try {
            unlinkSync(outputPath)
          } catch {
            /* partial file may not exist */
          }
          this.processNext()
          return
        }

        callbacks.onError({ jobId: job.id, error: stderr || err.message })
        this.processNext()
      })

    this.activeCommands.set(job.id, command)
    command.run()
  }
}
