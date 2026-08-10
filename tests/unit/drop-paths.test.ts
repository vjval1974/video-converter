import { describe, expect, test } from 'vitest'
import { extractDropPaths, extractPathsFromUriList } from '../../src/renderer/components/drop-paths'

describe('drop path extraction', () => {
  test('uses direct File.path values when present', () => {
    const paths = extractDropPaths([
      { path: 'C:\\Videos\\sample.mp4' },
      { path: 'C:\\Videos\\second.mov' }
    ])

    expect(paths).toEqual(['C:\\Videos\\sample.mp4', 'C:\\Videos\\second.mov'])
  })

  test('falls back to text/uri-list parsing for Electron 43 drops', () => {
    const uriList = 'file:///C:/Repos/Personal/Conversion/MVI_1265.MP4\nfile:///C:/Temp/out.mkv\n'
    const paths = extractDropPaths([], uriList)

    expect(paths).toEqual([
      'C:\\Repos\\Personal\\Conversion\\MVI_1265.MP4',
      'C:\\Temp\\out.mkv'
    ])
  })

  test('ignores comments and non-file URIs from uri-list', () => {
    const uriList = '# dropped from explorer\nhttps://example.com\nfile:///C:/A/B/test.mp4\n'
    const paths = extractPathsFromUriList(uriList)

    expect(paths).toEqual(['C:\\A\\B\\test.mp4'])
  })

  test('extracts Windows paths from text/plain payload', () => {
    const plain = 'C:\\Users\\me\\Videos\\clip.mp4\nC:\\Users\\me\\Videos\\clip2.mov'
    const paths = extractDropPaths([], '', plain)
    expect(paths).toEqual([
      'C:\\Users\\me\\Videos\\clip.mp4',
      'C:\\Users\\me\\Videos\\clip2.mov'
    ])
  })

  test('deduplicates paths from mixed payload sources', () => {
    const uriList = 'file:///C:/Users/me/Videos/clip.mp4'
    const plain = 'C:\\Users\\me\\Videos\\clip.mp4'
    const paths = extractDropPaths([{ path: 'C:\\Users\\me\\Videos\\clip.mp4' }], uriList, plain)
    expect(paths).toEqual(['C:\\Users\\me\\Videos\\clip.mp4'])
  })
})
