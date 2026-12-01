function fmt(n) {
  if (!n) return '0'
  const num = Number(n)
  if (num >= 1_000_000) return (num / 1_000_000).toFixed(1) + 'M'
  if (num >= 1_000)     return (num / 1_000).toFixed(1) + 'k'
  return num.toLocaleString()
}

async function ytFetch(params) {
  const qs = new URLSearchParams(params).toString()
  const r = await fetch(`/api/youtube?${qs}`)
  if (!r.ok) throw new Error(`YouTube API error ${r.status}`)
  return r.json()
}

export async function fetchChannelStats() {
  return ytFetch({ action: 'channel' })
}

export async function fetchMyVideos(maxResults = 10) {
  return ytFetch({ action: 'videos', maxResults })
}

export async function searchVideos(q, maxResults = 8) {
  return ytFetch({ action: 'search', q, maxResults })
}

export async function fetchTranscript(videoId) {
  const data = await ytFetch({ action: 'transcript', videoId })
  return data.transcript ?? null
}

export { fmt }
