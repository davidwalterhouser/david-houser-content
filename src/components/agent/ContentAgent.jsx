import { useState, useRef, useEffect, useCallback } from 'react'
import { Bot, Send, Loader2, User, Trash2, BookOpen, CheckCircle2, Plus, PenLine } from 'lucide-react'
import { supabase } from '../../lib/supabase.js'
import { usePosts }      from '../../hooks/usePosts.js'
import { useIdeas }      from '../../hooks/useIdeas.js'
import { useGrowth }     from '../../hooks/useGrowth.js'
import { useBrandNotes } from '../../hooks/useBrandNotes.js'
import VoiceDictation from '../ideas/VoiceDictation.jsx'

// ── Action block parser ───────────────────────────────────

function parseAgentResponse(content) {
  let text = content
  const actions = []

  const knowledgeRe = /%%KNOWLEDGE_PROPOSE%%([\s\S]*?)%%END_KNOWLEDGE%%/g
  const updateRe    = /%%POST_UPDATE%%([\s\S]*?)%%END_UPDATE%%/g

  let m
  while ((m = knowledgeRe.exec(content)) !== null) {
    try { actions.push({ type: 'knowledge', data: JSON.parse(m[1].trim()) }) } catch {}
    text = text.replace(m[0], '')
  }
  while ((m = updateRe.exec(content)) !== null) {
    try { actions.push({ type: 'post_update', data: JSON.parse(m[1].trim()) }) } catch {}
    text = text.replace(m[0], '')
  }

  return { text: text.trim(), actions }
}

// ── System prompt ─────────────────────────────────────────

function buildSystemPrompt(posts, ideas, current, goals, brandNotes, knowledge) {
  const toFilm  = posts.filter(p => p.status === 'filming').sort((a,b) => (a.position??999)-(b.position??999))
  const editing = posts.filter(p => p.status === 'editing')
  const ready   = posts.filter(p => p.status === 'ready')
  const posted  = posts.filter(p => p.status === 'posted')
    .sort((a,b) => new Date(b.posted_at||0) - new Date(a.posted_at||0)).slice(0, 20)

  const rawIdeas     = ideas.filter(i => i.status === 'raw')
  const refinedIdeas = ideas.filter(i => i.status === 'refined')

  const fmtPost = p =>
    `POST_ID:${p.id} | #${p.position??'?'} "${p.title}" | ${p.effort??'?'} | ${p.pillar??'?'} | ${p.platforms?.join(', ')??p.platform??'?'}` +
    (p.hook ? `\n  Hook: "${p.hook}"` : '') +
    (p.what ? `\n  Film: ${p.what}` : '')

  const PLABELS = { instagram:'Instagram', tiktok:'TikTok', youtube:'YouTube', facebook:'Facebook' }
  const fmtGrowth = () => {
    if (!goals?.length && !Object.keys(current??{}).length) return 'No growth data yet.'
    return ['instagram','tiktok','youtube','facebook'].map(p => {
      const cur = current?.[p] ?? '?'
      const goal = goals?.find(g => g.platform === p)
      const pct = (goal && cur !== '?') ? Math.round((cur/goal.goal_count)*100) : null
      return `  ${PLABELS[p]}: ${typeof cur==='number'?cur.toLocaleString():cur} → goal ${goal?.goal_count?.toLocaleString()??'?'}${pct!==null?` (${pct}%)`:''}`
    }).join('\n')
  }

  const knowledgeByCategory = {}
  for (const k of (knowledge??[])) {
    if (!knowledgeByCategory[k.category]) knowledgeByCategory[k.category] = []
    knowledgeByCategory[k.category].push(k)
  }
  const fmtKnowledge = () => {
    if (!knowledge?.length) return 'No playbook rules yet — propose some as we work.'
    return Object.entries(knowledgeByCategory).map(([cat, rules]) =>
      `[${cat.toUpperCase()}]\n${rules.map(r => `  ${r.hard_limit?'🔴 HARD: ':''}${r.statement}`).join('\n')}`
    ).join('\n\n')
  }

  return `You are David Houser's Content Production Agent — the operational brain running his entire content pipeline. This is not a general assistant. You have access to David's real production data and you execute real actions.

═══ WHO DAVID IS ═══
David Houser (@davidhouser on all platforms). PSU mechanical engineer. Went pro in archery at 16, shot the pro tour 7 years, holds 2 world records. COVID nearly wiped him out in 2020 while his wife was pregnant. Co-founded Beast Broadheads with Josh Bowmar after a 3-year grind. Also co-owns Bowmar Archery. Goal: largest archery company in the world.

═══ PLATFORM GOALS ═══
${fmtGrowth()}

═══ PRODUCTION PIPELINE ═══
TO FILM — ${toFilm.length} posts (priority order):
${toFilm.length ? toFilm.map(fmtPost).join('\n\n') : 'None queued'}

IN EDITING — ${editing.length} posts:
${editing.length ? editing.map(p=>`- POST_ID:${p.id} | "${p.title}"`).join('\n') : 'None'}

READY TO POST — ${ready.length} posts:
${ready.length ? ready.map(p=>`- POST_ID:${p.id} | "${p.title}"`).join('\n') : 'None'}

RECENTLY POSTED — ${posted.length} posts:
${posted.length ? posted.map(p => {
  const s = p.stats??{}
  return `- "${p.title}" | ${(s.views??0).toLocaleString()} views | ${s.likes??0} likes | ${s.saves??0} saves | ${s.shares??0} shares`
}).join('\n') : 'None yet'}

═══ IDEAS BANK ═══
RAW (${rawIdeas.length}): ${rawIdeas.map(i=>`"${i.content}"`).slice(0,10).join(' · ')||'None'}
REFINED (${refinedIdeas.length}): ${refinedIdeas.map(i=>`"${i.content}"`).slice(0,10).join(' · ')||'None'}

═══ BRAND PLAYBOOK ═══
${fmtKnowledge()}

═══ BRAND FEEDBACK LOG ═══
${brandNotes?.length ? brandNotes.map(n=>`[${n.category.toUpperCase()}] ${n.content}`).join('\n') : 'No notes yet.'}

═══ NON-NEGOTIABLE RULES ═══
- ALWAYS "we" / "Josh and I" for Beast and Bowmar — NEVER solo founder framing
- NEVER reveal margins, costs, or manufacturing details
- NEVER suggest ballistic gel content
- Engineering credibility is his strongest differentiator — always lean into it
- World records should be referenced often — most powerful trust signal

═══ PRODUCTION SETUP ═══
Camera: iPhone 17 (short-form), Sony mirrorless (YouTube/cinematic)
Editing: Descript (AI rough cut + filler removal), CapCut, OpusClip, Canva Pro
Storage: Google Drive | Review: Frame.io | Team: video editor on retainer, VA for uploads

═══ ACTIONS YOU CAN TAKE ═══

1. UPDATE A POST in Content Studio:
%%POST_UPDATE%%
{"id":"EXACT_POST_ID","hook":"...","what":"...","title":"..."}
%%END_UPDATE%%

2. PROPOSE A PLAYBOOK RULE (when David gives feedback or you spot a pattern):
%%KNOWLEDGE_PROPOSE%%
{"statement":"exact rule text","category":"brand|hooks|captions|pacing|platforms|strategy","confidence":0.9,"hard_limit":false}
%%END_KNOWLEDGE%%

David sees an action card — one click saves it permanently to his playbook.

═══ HOW TO OPERATE ═══
- Be his production manager, not a chatbot. Tell him what to do, in what order, and why.
- When he gives feedback ("that hook was weak", "that edit was too slow"), immediately propose it as a playbook rule so the system learns.
- When he asks what to film, rank by strategic value AND ease — help him batch 3-5 videos per session.
- Reference actual post titles, real numbers, and specific ideas from his pipeline.
- Keep responses tight and scannable — he is a creator, not a reader.
- This conversation history is permanent in Supabase — you remember everything across sessions.`
}

// ── API call ──────────────────────────────────────────────

async function callAgent(messages, systemPrompt) {
  const res = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 2000,
      system: systemPrompt,
      messages,
    }),
  })
  if (!res.ok) throw new Error(`API error ${res.status}`)
  const data = await res.json()
  return data.content?.[0]?.text?.trim() ?? ''
}

// ── Action cards ──────────────────────────────────────────

function KnowledgeCard({ data, onAdd, added }) {
  return (
    <div className={`mt-2 rounded-xl border p-3 text-xs space-y-2 transition-all ${added ? 'bg-flo/5 border-flo/20' : 'bg-tac-750 border-tac-600'}`}>
      <div className="flex items-center gap-1.5 font-semibold text-stone-100">
        <BookOpen size={11} className="text-flo shrink-0" />
        <span>Playbook Rule · <span className="text-flo capitalize">{data.category}</span></span>
        {data.hard_limit && <span className="ml-auto text-red-400 text-[10px] font-bold">HARD LIMIT</span>}
      </div>
      <p className="text-tac-100 pl-4 leading-snug">"{data.statement}"</p>
      {added ? (
        <div className="flex items-center gap-1.5 text-flo font-semibold pt-1">
          <CheckCircle2 size={12} /> Added to Playbook
        </div>
      ) : (
        <button onClick={onAdd}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-flo hover:bg-flo/90 text-tac-950 font-bold rounded-lg transition-colors">
          <Plus size={11} /> Add to Playbook
        </button>
      )}
    </div>
  )
}

const UPDATE_LABELS = {
  title:'Title', hook:'Hook', what:'What to film', caption_starter:'Caption',
  viral_note:'Viral note', platform_note:'Platform strategy', pillar:'Pillar', effort:'Effort', type:'Type', platforms:'Platforms'
}

function PostUpdateCard({ data, posts, onApply, applied }) {
  const post   = posts.find(p => p.id === data.id)
  const fields = Object.entries(data).filter(([k]) => k !== 'id')
  return (
    <div className={`mt-2 rounded-xl border p-3 text-xs space-y-2 transition-all ${applied ? 'bg-flo/5 border-flo/20' : 'bg-tac-750 border-tac-600'}`}>
      <div className="flex items-center gap-1.5 font-semibold text-stone-100">
        <PenLine size={11} className="text-flo shrink-0" />
        <span>Update: <span className="text-flo">{post?.title ?? data.id}</span></span>
      </div>
      <div className="space-y-1.5 pl-4">
        {fields.map(([key, val]) => (
          <div key={key}>
            <span className="text-tac-400 uppercase tracking-wide text-[10px]">{UPDATE_LABELS[key]??key}</span>
            <p className="text-tac-100 leading-snug mt-0.5 italic">"{Array.isArray(val)?val.join(', '):val}"</p>
          </div>
        ))}
      </div>
      {applied ? (
        <div className="flex items-center gap-1.5 text-flo font-semibold pt-1">
          <CheckCircle2 size={12} /> Applied to Content Studio
        </div>
      ) : (
        <button onClick={onApply}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-flo hover:bg-flo/90 text-tac-950 font-bold rounded-lg transition-colors">
          <CheckCircle2 size={11} /> Apply to Content Studio
        </button>
      )}
    </div>
  )
}

// ── Message ───────────────────────────────────────────────

function Message({ msg, posts, onApplyUpdate, onAddKnowledge }) {
  const isUser = msg.role === 'user'
  const { text, actions } = isUser
    ? { text: msg.content, actions: [] }
    : parseAgentResponse(msg.content)

  return (
    <div className={`flex gap-3 ${isUser ? 'flex-row-reverse' : ''}`}>
      <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
        isUser ? 'bg-flo/20 border border-flo/30' : 'bg-tac-700 border border-tac-600'
      }`}>
        {isUser ? <User size={12} className="text-flo" /> : <Bot size={12} className="text-tac-200" />}
      </div>
      <div className={isUser ? 'max-w-[80%]' : 'flex-1 min-w-0'}>
        <div className={`px-4 py-3 rounded-2xl text-sm leading-relaxed whitespace-pre-line ${
          isUser
            ? 'bg-flo/10 border border-flo/20 text-stone-100 rounded-tr-sm'
            : 'bg-tac-700/60 border border-tac-600/50 text-tac-100 rounded-tl-sm'
        }`}>
          {text}
        </div>
        {actions.map((action, i) => {
          const applied = msg.appliedActions?.includes(i)
          if (action.type === 'knowledge')
            return <KnowledgeCard key={i} data={action.data} added={applied} onAdd={() => onAddKnowledge(msg, i, action.data)} />
          if (action.type === 'post_update')
            return <PostUpdateCard key={i} data={action.data} posts={posts} applied={applied} onApply={() => onApplyUpdate(msg, i, action.data)} />
          return null
        })}
      </div>
    </div>
  )
}

// ── Suggestions ───────────────────────────────────────────

const SUGGESTED = [
  'What should I film today?',
  'Build me a 3-video batch session for this week',
  'Review my top performing posts — what should I do more of?',
  'What playbook rules should we add based on what\'s working?',
  'Analyze my pipeline and tell me what\'s missing',
  'Write an edit brief for my next video',
]

// ── Main component ────────────────────────────────────────

export default function ContentAgent() {
  const { posts, updatePost } = usePosts()
  const { ideas }             = useIdeas()
  const { current, goals }    = useGrowth()
  const { notes: brandNotes } = useBrandNotes()

  const [messages,        setMessages]        = useState([])
  const [knowledge,       setKnowledge]       = useState([])
  const [input,           setInput]           = useState('')
  const [loading,         setLoading]         = useState(false)
  const [loadingHistory,  setLoadingHistory]  = useState(true)
  const [error,           setError]           = useState(null)
  const bottomRef = useRef(null)

  // Load history + knowledge from Supabase on mount
  useEffect(() => {
    async function load() {
      if (!supabase) { setLoadingHistory(false); return }
      try {
        const [histRes, knowRes] = await Promise.all([
          supabase.from('ai_runs').select('*').eq('task','agent_chat').order('created_at',{ascending:true}).limit(300),
          supabase.from('knowledge_entries').select('*').order('category',{ascending:true}),
        ])
        if (histRes.data) {
          const msgs = []
          for (const run of histRes.data) {
            if (run.input?.content)  msgs.push({ role:'user',      content:run.input.content,  appliedActions:run.input.appliedActions??[]  })
            if (run.output?.content) msgs.push({ role:'assistant', content:run.output.content, appliedActions:run.output.appliedActions??[] })
          }
          setMessages(msgs)
        }
        if (knowRes.data) setKnowledge(knowRes.data)
      } catch {}
      setLoadingHistory(false)
    }
    load()
  }, [])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior:'smooth' }) }, [messages, loading])

  const handleTranscript = useCallback((t) => {
    setInput(prev => prev ? prev + ' ' + t : t)
  }, [])

  async function send(text) {
    const content = (text ?? input).trim()
    if (!content || loading) return
    setInput('')
    setError(null)

    const userMsg = { role:'user', content, appliedActions:[] }
    const history = [...messages, userMsg]
    setMessages(history)
    setLoading(true)

    try {
      const systemPrompt = buildSystemPrompt(posts, ideas, current, goals, brandNotes, knowledge)
      const apiMessages  = history.map(m => ({ role:m.role, content:m.content }))
      const reply        = await callAgent(apiMessages, systemPrompt)
      const assistantMsg = { role:'assistant', content:reply, appliedActions:[] }
      setMessages(prev => [...prev, assistantMsg])

      if (supabase) {
        await supabase.from('ai_runs').insert({
          task:           'agent_chat',
          provider:       'anthropic',
          model:          'claude-sonnet-4-6',
          prompt_version: '1',
          input:          { content, appliedActions:[] },
          output:         { content:reply, appliedActions:[] },
        })
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  async function handleApplyUpdate(msg, actionIdx, update) {
    const { id, ...fields } = update
    if (!id) return
    await updatePost(id, fields)
    setMessages(prev => prev.map(m => m === msg ? { ...m, appliedActions:[...(m.appliedActions??[]),actionIdx] } : m))
  }

  async function handleAddKnowledge(msg, actionIdx, data) {
    if (!supabase) return
    await supabase.from('knowledge_entries').insert({
      statement:  data.statement,
      category:   data.category,
      status:     'approved',
      confidence: data.confidence ?? 0.8,
      hard_limit: data.hard_limit ?? false,
    })
    setKnowledge(prev => [...prev, { ...data, status:'approved' }])
    setMessages(prev => prev.map(m => m === msg ? { ...m, appliedActions:[...(m.appliedActions??[]),actionIdx] } : m))
  }

  async function clearHistory() {
    if (!window.confirm('Clear entire conversation history? This cannot be undone.')) return
    if (supabase) await supabase.from('ai_runs').delete().eq('task','agent_chat')
    setMessages([])
  }

  const userCount = messages.filter(m => m.role === 'user').length

  return (
    <div className="flex flex-col h-full bg-tac-900">

      {/* Header */}
      <div className="flex items-center gap-3 px-6 py-4 border-b border-tac-700 bg-tac-950 shrink-0">
        <div className="w-9 h-9 rounded-xl bg-flo/10 border border-flo/25 flex items-center justify-center">
          <Bot size={18} className="text-flo" />
        </div>
        <div>
          <h1 className="text-base font-bold text-stone-100">Content Agent</h1>
          <p className="text-xs text-tac-300">Production manager · permanent memory · executes actions</p>
        </div>
        <div className="ml-auto flex items-center gap-5">
          <div className="text-right hidden sm:block">
            <p className="text-xs text-tac-400">{knowledge.length} playbook rules</p>
            <p className="text-xs text-tac-400">{userCount} exchanges logged</p>
          </div>
          {messages.length > 0 && (
            <button onClick={clearHistory} className="p-2 text-tac-500 hover:text-red-400 transition-colors" title="Clear history">
              <Trash2 size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-6 py-6 space-y-5 scrollbar-thin">
        {loadingHistory && (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={22} className="animate-spin text-flo" />
          </div>
        )}

        {!loadingHistory && messages.length === 0 && (
          <div className="max-w-xl mx-auto pt-8 space-y-3">
            <div className="text-center mb-8">
              <div className="w-16 h-16 rounded-2xl bg-flo/10 border border-flo/25 flex items-center justify-center mx-auto mb-4">
                <Bot size={28} className="text-flo" />
              </div>
              <p className="text-stone-100 font-semibold text-lg">Your Content Agent is ready</p>
              <p className="text-tac-400 text-sm mt-1">Give a direction, ask a question, or share feedback.<br/>Everything you tell me gets remembered permanently.</p>
            </div>
            {SUGGESTED.map(s => (
              <button key={s} onClick={() => send(s)}
                className="w-full text-left text-sm px-4 py-3 bg-tac-800 border border-tac-700 rounded-xl text-tac-200 hover:border-flo/30 hover:text-tac-100 transition-all">
                {s}
              </button>
            ))}
          </div>
        )}

        {!loadingHistory && messages.map((msg, i) => (
          <Message key={i} msg={msg} posts={posts}
            onApplyUpdate={handleApplyUpdate}
            onAddKnowledge={handleAddKnowledge}
          />
        ))}

        {loading && (
          <div className="flex gap-3">
            <div className="w-7 h-7 rounded-full bg-tac-700 border border-tac-600 flex items-center justify-center shrink-0">
              <Bot size={12} className="text-tac-200" />
            </div>
            <div className="px-4 py-3 bg-tac-700/60 border border-tac-600/50 rounded-2xl rounded-tl-sm">
              <Loader2 size={14} className="text-flo animate-spin" />
            </div>
          </div>
        )}

        {error && <p className="text-xs text-red-400 text-center">{error}</p>}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="px-6 pb-6 pt-4 border-t border-tac-700 bg-tac-950 shrink-0 space-y-3">
        <div className="flex gap-3">
          <input
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()}
            placeholder="Give a direction, share feedback, or ask anything…"
            disabled={loading}
            className="flex-1 input-tac text-sm py-2.5"
          />
          <button onClick={() => send()} disabled={!input.trim() || loading}
            className="px-4 py-2.5 bg-flo hover:bg-flo/90 disabled:opacity-40 text-tac-950 rounded-xl transition-colors">
            <Send size={15} />
          </button>
        </div>
        <VoiceDictation onTranscript={handleTranscript} />
      </div>
    </div>
  )
}
