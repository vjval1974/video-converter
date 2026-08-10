function toWindowsPath(fileUri: string): string {
  const decoded = decodeURIComponent(fileUri.trim())
  const withoutPrefix = decoded.replace(/^file:\/\//i, '')
  const normalized = withoutPrefix.startsWith('/') ? withoutPrefix.slice(1) : withoutPrefix
  return normalized.replace(/\//g, '\\')
}

function extractPathsFromPlainText(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => {
      if (line.toLowerCase().startsWith('file://')) return toWindowsPath(line)
      return line
    })
    .filter((line) => /^[a-zA-Z]:\\/.test(line) || /^\\\\/.test(line))
}

export function extractPathsFromUriList(uriList: string): string[] {
  return uriList
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'))
    .filter((line) => line.toLowerCase().startsWith('file://'))
    .map(toWindowsPath)
}

export function extractDropPaths(
  files: ArrayLike<{ path?: string; name?: string }>,
  uriList = '',
  plainText = ''
): string[] {
  const directPaths = Array.from(files)
    .map((file) => file.path?.trim() ?? '')
    .filter((path) => path.length > 0)

  const uriPaths = uriList ? extractPathsFromUriList(uriList) : []
  const textPaths = plainText ? extractPathsFromPlainText(plainText) : []
  return Array.from(new Set([...directPaths, ...uriPaths, ...textPaths]))
}
