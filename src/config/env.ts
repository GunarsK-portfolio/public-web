// Without mock data the app needs both API paths
if (import.meta.env.VITE_USE_MOCK_DATA !== 'true') {
  const missing = (['VITE_API_URL', 'VITE_MESSAGE_API_URL'] as const).filter(
    (key) => !import.meta.env[key]
  )
  if (missing.length > 0) {
    throw new Error(
      `Missing environment variables: ${missing.join(', ')}. Set VITE_USE_MOCK_DATA=true to use mock data instead.`
    )
  }
}

export const env = {
  apiUrl: import.meta.env.VITE_API_URL,
  messageApiUrl: import.meta.env.VITE_MESSAGE_API_URL,
}
