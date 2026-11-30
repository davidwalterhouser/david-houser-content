export async function generateCaptions({ post, knowledgeRules = [] }) {
  const rulesBlock = knowledgeRules.length
    ? `\n\nCaption rules you have learned from David's feedback (follow these exactly):\n${knowledgeRules.map((r, i) => `${i + 1}. ${r}`).join('\n')}`
    : ''

  const platforms = post.platforms?.length
    ? post.platforms
    : platformsFromPost(post)

  const prompt = `You are writing social media captions for David Houser — 2× world record archer, founder of Beast Broadheads, competitive bowhunter, personal brand builder. His tone is authentic, confident, direct. Speaks to hunters and bow hunters. Never corporate or salesy.

Post details:
- Title: "${post.title}"
- Type: ${post.type ?? 'video'}
- Platforms: ${platforms.join(', ')}
- Pillar: ${post.pillar ?? ''}
- Hook (first 3 sec): ${post.hook ? `"${post.hook}"` : 'none'}
- Script excerpt: ${post.script ? post.script.slice(0, 400) + (post.script.length > 400 ? '…' : '') : 'none'}
- Caption starter: ${post.caption_starter ?? 'none'}
- Viral note: ${post.viral_note ?? 'none'}${rulesBlock}

Write a caption for each platform listed. Format exactly like this (one block per platform, no extra commentary):

%%PLATFORM: Instagram%%
[caption here]
%%END%%

%%PLATFORM: TikTok%%
[caption here]
%%END%%

%%PLATFORM: YouTube%%
[caption here — this should be a YouTube description with relevant keywords and a CTA to subscribe]
%%END%%

Only include platforms that are listed above. Keep each caption in David's voice — punchy, real, hunter-focused. Instagram and TikTok should feel native to those apps (IG can be a bit longer with hashtags at the end, TikTok short and punchy). YouTube gets a proper description.`

  const res = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 1200,
      messages: [{ role: 'user', content: prompt }],
    }),
  })

  if (!res.ok) throw new Error(`API error ${res.status}`)
  const data = await res.json()
  const raw = data.content?.[0]?.text?.trim() ?? ''
  return parseCaptions(raw)
}

function platformsFromPost(post) {
  const p = post.platform?.toLowerCase() ?? ''
  if (p === 'instagram') return ['Instagram']
  if (p === 'tiktok')    return ['TikTok']
  if (p === 'youtube')   return ['YouTube']
  if (p === 'facebook')  return ['Facebook']
  if (p === 'multi')     return ['Instagram', 'TikTok', 'YouTube']
  return ['Instagram']
}

function parseCaptions(raw) {
  const results = {}
  const regex = /%%PLATFORM:\s*(.+?)%%\s*([\s\S]*?)%%END%%/g
  let match
  while ((match = regex.exec(raw)) !== null) {
    const platform = match[1].trim()
    const caption  = match[2].trim()
    results[platform] = caption
  }
  return results
}

export async function refineCaptionWithFeedback({ post, platform, currentCaption, feedback, knowledgeRules = [] }) {
  const rulesBlock = knowledgeRules.length
    ? `\nCaption rules learned from past feedback:\n${knowledgeRules.map((r, i) => `${i + 1}. ${r}`).join('\n')}`
    : ''

  const prompt = `You are refining a ${platform} caption for David Houser based on his feedback.

Post: "${post.title}"

Current caption:
${currentCaption}

David's feedback: "${feedback}"
${rulesBlock}

Rewrite the caption incorporating his feedback. Keep his authentic voice.

Also, if this feedback reveals a reusable rule for future captions (something that should always or never be done), propose it using this exact format at the end of your response:

%%KNOWLEDGE_PROPOSE%%
{
  "category": "caption",
  "rule": "one-sentence rule that applies to future ${platform} captions",
  "example": "brief example of the rule in practice"
}
%%END_KNOWLEDGE%%

If the feedback is too specific to this post to be a general rule, skip the %%KNOWLEDGE_PROPOSE%% block entirely.

Return only the revised caption (and optionally the knowledge block). No other commentary.`

  const res = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 600,
      messages: [{ role: 'user', content: prompt }],
    }),
  })

  if (!res.ok) throw new Error(`API error ${res.status}`)
  const data = await res.json()
  const raw = data.content?.[0]?.text?.trim() ?? ''

  // Split caption from knowledge proposal
  const kMatch = raw.match(/%%KNOWLEDGE_PROPOSE%%([\s\S]*?)%%END_KNOWLEDGE%%/)
  const knowledge = kMatch ? kMatch[1].trim() : null
  const caption = raw.replace(/%%KNOWLEDGE_PROPOSE%%[\s\S]*?%%END_KNOWLEDGE%%/, '').trim()

  return { caption, knowledge }
}
