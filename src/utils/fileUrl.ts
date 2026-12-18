const SOURCE = 'public-web'

// Adds the source tracking parameter to a file URL for audit logging
export const addSourceToFileUrl = (url: string | undefined) => {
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
    urlObj.searchParams.set('source', SOURCE)
    return urlObj.toString()
  } catch {
    // A relative URL gets the parameter appended
    const separator = url.includes('?') ? '&' : '?'
    return `${url}${separator}source=${SOURCE}`
  }
}
