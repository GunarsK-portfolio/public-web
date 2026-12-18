// Adds the source tracking parameter to a file URL for audit logging
export function addSourceToFileUrl(url: string | undefined, source = 'public-web') {
  if (!url) {
    return url
  }

  // Check if source parameter already exists
  if (url.includes('source=')) {
    return url
  }

  try {
    // Only process absolute URLs with URL constructor
    const urlObj = new URL(url)
    urlObj.searchParams.set('source', source)
    return urlObj.toString()
  } catch {
    // Fallback for relative URLs - use URL encoding for source parameter
    const separator = url.includes('?') ? '&' : '?'
    return `${url}${separator}source=${encodeURIComponent(source)}`
  }
}
