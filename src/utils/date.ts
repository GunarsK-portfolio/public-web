// Formats an ISO date as "Mon YYYY", e.g. "Aug 2015"
export const formatDate = (dateString: string | null | undefined) => {
  if (!dateString) return ''
  const date = new Date(dateString)
  if (isNaN(date.getTime())) {
    console.error(`Invalid date string: ${dateString}`)
    return ''
  }
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
}

// Formats a date range, ending in "Present" for ongoing items
export const formatDateRange = (
  startDate: string | null | undefined,
  endDate: string | null | undefined,
  isOngoing = false
) => {
  if (!startDate) {
    console.error('formatDateRange: startDate is required')
    return ''
  }
  const start = formatDate(startDate)
  if (!start) return ''
  const end = isOngoing ? 'Present' : formatDate(endDate)
  return `${start} - ${end}`
}
