import Anthropic from '@anthropic-ai/sdk'
import { captureScreen, executeTool } from './tools.js'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

async function fetchTranscript(videoId) {
  try {
    const url = `https://www.youtube.com/api/timedtext?lang=en&fmt=json3&v=${videoId}`
    const r = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
    })
    if (!r.ok) return null
    const data = await r.json()
    const text = (data.events ?? [])
      .filter(e => e.segs)
      .map(e => e.segs.map(s => s.utf8 ?? '').join(''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
    return text || null
  } catch {
    return null
  }
}

async function analyzeTranscript({ videoTitle, channelName, viewCount, transcript }) {
  const prompt = `Analyze this YouTube video for content strategy insights for David Houser — 2× world record archer, founder of Beast Broadheads, competitive bowhunter.

Video: "${videoTitle}" by ${channelName}
Views: ${Number(viewCount ?? 0).toLocaleString()}

TRANSCRIPT (first 8000 chars):
${transcript.slice(0, 8000)}

Provide:
1. HOOK: What is the first 10-second hook? Why does it stop the scroll?
2. STRUCTURE: How is the content organized? What's the pacing and format?
3. WHY IT WORKS: Audience psychology, algorithm behavior, topic demand — why does this get views?
4. STEAL THIS: 2-3 specific things David can directly adapt for archery/hunting/personal brand content.
5. PILLAR: Which of David's content pillars fits best? (Personal Brand, Education, Hunting, Product Demo, Fitness & Grind, Conservation/Values, Behind the Business)

Be specific and actionable. Cite exact moments from the transcript when possible.`

  const response = await client.messages.create({
    model: 'claude-sonnet-5-5',
    max_tokens: 1200,
    messages: [{ role: 'user', content: prompt }],
  })
  return response.content[0]?.text ?? ''
}

async function analyzeMetadataOnly({ videoTitle, channelName, viewCount }) {
  const prompt = `Based on this YouTube video's title and performance, provide content strategy insights for David Houser — 2× world record archer, founder of Beast Broadheads, competitive bowhunter.

Video: "${videoTitle}" by ${channelName}
Views: ${Number(viewCount ?? 0).toLocaleString()}
(Note: No transcript was available — analyze from title + performance signal only)

Provide:
1. HOOK: What about the title makes people click? What's the implied promise?
2. WHY IT WORKS: Based on the view count, what's driving this performance?
3. STEAL THIS: 2-3 things David can adapt for his niche.
4. PILLAR: Which of David's content pillars fits best?`

  const response = await client.messages.create({
    model: 'claude-haiku-5-5',
    max_tokens: 600,
    messages: [{ role: 'user', content: prompt }],
  })
  return response.content[0]?.text ?? ''
}

async function analyzeWithComputerUse({ videoUrl, videoTitle, onProgress }) {
  // Navigate to the YouTube video page and analyze what's visible
  onProgress('Opening YouTube video page…')
  const { base64, width, height } = await captureScreen()
  const messages = [
    {
      role: 'user',
      content: [
        {
          type: 'text',
          text: `Open a browser and navigate to ${videoUrl}

Once the page loads, look at: the title, thumbnail, description, view count, like count, top pinned comments, and any visible chapter markers.

Then summarize: what makes this video perform? Focus on the hook (title + thumbnail), content structure clues, and audience response (comments, likes). This is for content strategy research.

Do NOT play the video. Just analyze the page.`,
        },
      ],
    },
  ]

  const MAX_ITERS = 15
  for (let i = 0; i < MAX_ITERS; i++) {
    const response = await client.beta.messages.create({
      model: 'claude-sonnet-5-5',
      max_tokens: 2048,
      system: 'You are a content research assistant. Navigate to YouTube video pages and analyze their metadata for content strategy insights. Never play videos. Report your analysis as plain text.',
      tools: [{
        type: 'computer_20241022',
        name: 'computer',
        display_width_px: width,
        display_height_px: height,
        display_number: 1,
      }],
      messages,
      betas: ['computer-use-2024-10-22'],
    })

    messages.push({ role: 'assistant', content: response.content })

    for (const block of response.content) {
      if (block.type === 'text' && block.text?.trim()) {
        if (response.stop_reason === 'end_turn') return block.text
      }
    }

    if (response.stop_reason === 'end_turn') {
      return response.content.filter(b => b.type === 'text').map(b => b.text).join('\n')
    }

    const toolUses = response.content.filter(b => b.type === 'tool_use')
    if (!toolUses.length) break

    const results = []
    for (const tu of toolUses) {
      results.push({ type: 'tool_result', tool_use_id: tu.id, content: await executeTool(tu.input) })
    }
    messages.push({ role: 'user', content: results })
  }

  return null
}

export async function runVideoAnalysis({ videoId, videoTitle, channelName, videoUrl, viewCount, onProgress, onDone, onError, supabase }) {
  try {
    onProgress('Fetching transcript…')
    const transcript = await fetchTranscript(videoId)

    let analysis
    if (transcript && transcript.length > 100) {
      onProgress(`Transcript found (${transcript.length} chars). Analyzing with Claude…`)
      analysis = await analyzeTranscript({ videoTitle, channelName, viewCount, transcript })
    } else {
      onProgress('No transcript — trying page analysis…')
      const pageAnalysis = videoUrl ? await analyzeWithComputerUse({ videoUrl, videoTitle, onProgress }) : null
      if (pageAnalysis) {
        analysis = pageAnalysis
      } else {
        onProgress('Analyzing from title + metadata…')
        analysis = await analyzeMetadataOnly({ videoTitle, channelName, viewCount })
      }
    }

    // Save insight to Agent Brain
    if (supabase && analysis) {
      const statement = `VIDEO INSIGHT — "${videoTitle}" by ${channelName} (${Number(viewCount ?? 0).toLocaleString()} views): ${analysis.slice(0, 600)}`
      await supabase.from('knowledge_entries').insert({ category: 'video_insight', statement })
    }

    onDone(`DONE: Analyzed "${videoTitle}"\n\n${analysis}`)
  } catch (err) {
    onError(`Analysis failed: ${err.message}`)
  }
}
