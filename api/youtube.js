// Vercel serverless function — YouTube Data API v3 proxy
// Required env vars: YOUTUBE_API_KEY, YOUTUBE_CHANNEL_ID

const BASE = 'https://www.googleapis.com/youtube/v3'

export default async function handler(req, res) {
  const key       = process.env.YOUTUBE_API_KEY
  const channelId = process.env.YOUTUBE_CHANNEL_ID

  if (!key) return res.status(500).json({ error: 'YOUTUBE_API_KEY not configured' })

  const { action, q, maxResults = '8', videoId } = req.query

  try {
    if (action === 'channel') {
      if (!channelId) return res.status(500).json({ error: 'YOUTUBE_CHANNEL_ID not configured' })
      const url = `${BASE}/channels?part=statistics,snippet&id=${channelId}&key=${key}`
      const data = await yt(url)
      return res.json(data.items?.[0] ?? null)
    }

    if (action === 'videos') {
      if (!channelId) return res.status(500).json({ error: 'YOUTUBE_CHANNEL_ID not configured' })
      // Get recent video IDs
      const searchUrl = `${BASE}/search?channelId=${channelId}&part=snippet&order=date&type=video&maxResults=${maxResults}&key=${key}`
      const searchData = await yt(searchUrl)
      const ids = (searchData.items ?? []).map(i => i.id.videoId).filter(Boolean).join(',')
      if (!ids) return res.json([])
      // Fetch stats for each
      const statsUrl = `${BASE}/videos?part=statistics,snippet&id=${ids}&key=${key}`
      const statsData = await yt(statsUrl)
      return res.json(statsData.items ?? [])
    }

    if (action === 'search') {
      const query = q || 'hunting archery broadhead'
      const url = `${BASE}/search?q=${encodeURIComponent(query)}&part=snippet&type=video&order=viewCount&maxResults=${maxResults}&key=${key}`
      const data = await yt(url)
      // Get stats for results
      const ids = (data.items ?? []).map(i => i.id.videoId).filter(Boolean).join(',')
      if (!ids) return res.json([])
      const statsUrl = `${BASE}/videos?part=statistics,snippet&id=${ids}&key=${key}`
      const statsData = await yt(statsUrl)
      return res.json(statsData.items ?? [])
    }

    if (action === 'transcript') {
      if (!videoId) return res.status(400).json({ error: 'videoId required' })
      // YouTube's undocumented timed-text endpoint
      const url = `https://www.youtube.com/api/timedtext?lang=en&fmt=json3&v=${videoId}`
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } })
      if (!r.ok) return res.json({ transcript: null })
      const data = await r.json()
      const lines = (data.events ?? [])
        .filter(e => e.segs)
        .map(e => e.segs.map(s => s.utf8 ?? '').join(''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
      return res.json({ transcript: lines || null })
    }

    return res.status(400).json({ error: 'Unknown action' })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
}

async function yt(url) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`YouTube API ${r.status}: ${await r.text()}`)
  return r.json()
}
