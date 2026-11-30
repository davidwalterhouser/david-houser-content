function fmt(n) {
  if (!n && n !== 0) return '0'
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M'
  if (n >= 1000)    return (n / 1000).toFixed(1) + 'k'
  return n.toLocaleString()
}

function calcER(stats) {
  if (!stats?.views || stats.views === 0) return null
  return (((stats.likes ?? 0) + (stats.comments ?? 0) + (stats.saves ?? 0)) / stats.views) * 100
}

function postSummary(post) {
  const stats = post.stats ?? {}
  const er = calcER(stats)
  return `"${post.title}" (${post.platform}, ${post.pillar ?? 'no pillar'}, ${post.type ?? 'video'}) — ${fmt(stats.views)} views, ${fmt(stats.likes)} likes, ${fmt(stats.saves)} saves, ${fmt(stats.shares)} shares${er !== null ? `, ${er.toFixed(1)}% ER` : ''}`
}

// Analyze a single post's stats and propose a knowledge rule
export async function analyzePostPerformance({ post, allPostedPosts = [] }) {
  const stats = post.stats ?? {}
  const er = calcER(stats)

  // Build context from other posts for comparison
  const otherPosts = allPostedPosts.filter(p => p.id !== post.id && p.stats)
  const avgViews = otherPosts.length
    ? otherPosts.reduce((s, p) => s + (p.stats?.views ?? 0), 0) / otherPosts.length
    : null

  const comparisonLine = avgViews !== null
    ? `Your average across ${otherPosts.length} other posted videos is ${fmt(Math.round(avgViews))} views.`
    : 'No other posted videos to compare against yet.'

  const prompt = `You are analyzing performance data for David Houser's social media content. David is a 2× world record archer, founder of Beast Broadheads, and content creator targeting hunters and bow hunters.

Post: "${post.title}"
Platform: ${post.platform}
Pillar: ${post.pillar ?? 'unknown'}
Type: ${post.type ?? 'video'}
Hook: ${post.hook ?? 'none recorded'}

Stats:
- Views: ${fmt(stats.views ?? 0)}
- Likes: ${fmt(stats.likes ?? 0)}
- Saves: ${fmt(stats.saves ?? 0)}
- Shares: ${fmt(stats.shares ?? 0)}
- Comments: ${fmt(stats.comments ?? 0)}
- Reach: ${fmt(stats.reach ?? 0)}
- Engagement Rate: ${er !== null ? er.toFixed(2) + '%' : 'unknown'}

${comparisonLine}

Based on this performance data, write 1–2 short sentences about what this result tells us about David's content strategy. Then, if the data is strong enough to justify a reusable rule (e.g. this pillar outperforms, this format gets saves, this hook style works), propose one using this exact format:

%%KNOWLEDGE_PROPOSE%%
{
  "category": "performance",
  "statement": "one clear insight that should inform future content decisions",
  "example": "brief supporting evidence from this post's data"
}
%%END_KNOWLEDGE%%

If the data is too thin or the post is average with nothing notable, write your 1–2 sentences but skip the %%KNOWLEDGE_PROPOSE%% block entirely. Never propose vague rules like "post more often."

Return only your analysis and optionally the knowledge block. No other commentary.`

  const res = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 400,
      messages: [{ role: 'user', content: prompt }],
    }),
  })

  if (!res.ok) throw new Error(`API error ${res.status}`)
  const data = await res.json()
  const raw = data.content?.[0]?.text?.trim() ?? ''

  const kMatch = raw.match(/%%KNOWLEDGE_PROPOSE%%([\s\S]*?)%%END_KNOWLEDGE%%/)
  const knowledge = kMatch ? kMatch[1].trim() : null
  const analysis = raw.replace(/%%KNOWLEDGE_PROPOSE%%[\s\S]*?%%END_KNOWLEDGE%%/, '').trim()

  return { analysis, knowledge }
}

// Digest: analyze ALL posted posts at once and surface cross-cutting patterns
export async function runPerformanceDigest({ posts }) {
  const posted = posts.filter(p => p.status === 'posted' && p.stats && Object.keys(p.stats).length > 0)
  if (posted.length === 0) throw new Error('No posts with stats logged yet.')

  const summaries = posted.map(postSummary).join('\n')

  const prompt = `You are analyzing all of David Houser's posted social media content performance. David is a 2× world record archer, founder of Beast Broadheads, targeting hunters and bow hunters.

Here are all his posted videos with stats:
${summaries}

Analyze these results and identify 2–4 clear patterns. For each pattern, propose a knowledge rule using this exact format:

%%KNOWLEDGE_PROPOSE%%
{
  "category": "performance",
  "statement": "clear, actionable insight for future content strategy",
  "example": "which posts support this"
}
%%END_KNOWLEDGE%%

Focus on: which pillars/formats/platforms outperform, what hook styles drive saves, what content gets shared vs watched passively. Be specific to the data — no generic advice.

After all the %%KNOWLEDGE_PROPOSE%% blocks, write a 2–3 sentence summary of the overall performance picture.`

  const res = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 1000,
      messages: [{ role: 'user', content: prompt }],
    }),
  })

  if (!res.ok) throw new Error(`API error ${res.status}`)
  const data = await res.json()
  const raw = data.content?.[0]?.text?.trim() ?? ''

  const proposals = []
  const regex = /%%KNOWLEDGE_PROPOSE%%([\s\S]*?)%%END_KNOWLEDGE%%/g
  let match
  while ((match = regex.exec(raw)) !== null) {
    proposals.push(match[1].trim())
  }
  const summary = raw.replace(/%%KNOWLEDGE_PROPOSE%%[\s\S]*?%%END_KNOWLEDGE%%/g, '').trim()

  return { proposals, summary }
}
