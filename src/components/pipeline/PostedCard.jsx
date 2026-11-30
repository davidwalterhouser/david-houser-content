import { useState } from 'react'
import { ExternalLink, Crown, Flame, Gem, Zap, ChevronDown, ChevronUp, Save, CalendarDays, Pencil, Brain, Loader2, BookOpen, CheckCheck } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { analyzePostPerformance } from '../../lib/analyzePerformance.js'
import { supabase } from '../../lib/supabase.js'

const PLATFORM_COLORS = {
  instagram: '#ec4899', tiktok: '#06b6d4', youtube: '#ef4444',
  facebook: '#3b82f6', multi: '#AAFF00',
}

const DEST_STYLES = {
  'IG Reel':     'bg-pink-950/50 text-pink-300',
  'IG Feed':     'bg-pink-950/50 text-pink-300',
  'IG Carousel': 'bg-pink-950/50 text-pink-300',
  'IG Stories':  'bg-pink-950/50 text-pink-300',
  'TikTok':      'bg-cyan-950/50 text-cyan-300',
  'YT Shorts':   'bg-red-950/50 text-red-300',
  'YT':          'bg-red-950/50 text-red-300',
  'FB':          'bg-blue-950/50 text-blue-300',
  'FB Video':    'bg-blue-950/50 text-blue-300',
}

const DEST_ACTIVE = {
  'IG Reel':     'bg-pink-900/70 text-pink-100 ring-1 ring-pink-500/60',
  'IG Feed':     'bg-pink-900/70 text-pink-100 ring-1 ring-pink-500/60',
  'IG Carousel': 'bg-pink-900/70 text-pink-100 ring-1 ring-pink-500/60',
  'IG Stories':  'bg-pink-900/70 text-pink-100 ring-1 ring-pink-500/60',
  'TikTok':      'bg-cyan-900/70 text-cyan-100 ring-1 ring-cyan-500/60',
  'YT Shorts':   'bg-red-900/70 text-red-100 ring-1 ring-red-500/60',
  'YT':          'bg-red-900/70 text-red-100 ring-1 ring-red-500/60',
  'FB':          'bg-blue-900/70 text-blue-100 ring-1 ring-blue-500/60',
  'FB Video':    'bg-blue-900/70 text-blue-100 ring-1 ring-blue-500/60',
}

const STAT_FIELDS = [
  { key: 'views',    label: 'Views' },
  { key: 'likes',    label: 'Likes' },
  { key: 'saves',    label: 'Saves' },
  { key: 'shares',   label: 'Shares' },
  { key: 'comments', label: 'Comments' },
  { key: 'reach',    label: 'Reach' },
]

function fmt(n) {
  if (!n && n !== 0) return '—'
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M'
  if (n >= 10000)   return (n / 1000).toFixed(0) + 'k'
  if (n >= 1000)    return (n / 1000).toFixed(1) + 'k'
  return n.toLocaleString()
}

function calcER(stats) {
  if (!stats?.views || stats.views === 0) return null
  return (((stats.likes ?? 0) + (stats.comments ?? 0) + (stats.saves ?? 0)) / stats.views) * 100
}

function ERPill({ er }) {
  if (er === null) return <span className="text-xs text-tac-300 italic">No stats yet</span>
  const r = er.toFixed(1)
  if (er >= 5)  return <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-flo/15 text-flo border border-flo/25">{r}% ER</span>
  if (er >= 3)  return <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-tan/15 text-tan border border-tan/25">{r}% ER</span>
  if (er >= 1)  return <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-yellow-900/30 text-yellow-400 border border-yellow-700/30">{r}% ER</span>
  return              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-tac-700 text-tac-200 border border-tac-600">{r}% ER</span>
}

function MilestoneBadges({ stats }) {
  const badges = []
  if (stats?.views >= 10000) badges.push({ icon: Gem,   label: fmt(stats.views) + ' views', cls: 'bg-flo/10 text-flo border-flo/20' })
  const er = calcER(stats)
  if (er !== null && er >= 5) badges.push({ icon: Flame, label: 'Hot', cls: 'bg-red-900/30 text-red-400 border-red-700/30' })
  if (stats?.saves >= 1000)   badges.push({ icon: Zap,   label: fmt(stats.saves) + ' saves', cls: 'bg-tan/10 text-tan border-tan/20' })
  if (!badges.length) return null
  return (
    <div className="flex gap-1 flex-wrap">
      {badges.map(({ icon: Icon, label, cls }, i) => (
        <span key={i} className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full border ${cls}`}>
          <Icon size={10} /> {label}
        </span>
      ))}
    </div>
  )
}

export default function PostedCard({ post, isTop, onUpdateStats, onUpdatePost, allPostedPosts = [] }) {
  const platforms = post.platforms?.length > 0 ? post.platforms : []
  const multiPlatform = platforms.length > 1

  const [activePlatform, setActivePlatform] = useState(platforms[0] ?? null)
  const [logging,       setLogging]       = useState(false)
  const [draft,         setDraft]         = useState({})
  const [urlEdit,       setUrlEdit]       = useState(false)
  const [url,           setUrl]           = useState(post.post_url ?? '')
  const [dateEdit,      setDateEdit]      = useState(false)
  const [dateVal,       setDateVal]       = useState(post.posted_at ?? '')
  const [analyzing,     setAnalyzing]     = useState(false)
  const [insight,       setInsight]       = useState(null)   // { analysis, knowledge }
  const [ruleSaved,     setRuleSaved]     = useState(false)

  const color = PLATFORM_COLORS[post.platform] ?? PLATFORM_COLORS.multi

  // Per-platform stats map: { 'IG Reel': { views, likes, ... }, 'TikTok': { ... } }
  const platformStats = post.platform_stats ?? {}

  // Stats to display: active platform's stats (fall back to legacy post.stats for old single-platform posts)
  const activeStats = activePlatform
    ? (platformStats[activePlatform] ?? (!multiPlatform ? post.stats : null) ?? {})
    : (post.stats ?? {})

  // Aggregate across all platforms (for milestone badges)
  const hasPerPlatform = Object.keys(platformStats).length > 0
  const aggregateStats = hasPerPlatform
    ? STAT_FIELDS.reduce((agg, { key }) => {
        agg[key] = Object.values(platformStats).reduce((s, ps) => s + (ps[key] ?? 0), 0)
        return agg
      }, {})
    : post.stats

  const er       = calcER(activeStats)
  const hasStats = activeStats && STAT_FIELDS.some(({ key }) => (activeStats[key] ?? 0) > 0)

  function platformHasStats(pl) {
    const s = platformStats[pl]
    return s && STAT_FIELDS.some(({ key }) => (s[key] ?? 0) > 0)
  }

  function openLogging() {
    setDraft(
      activePlatform
        ? (platformStats[activePlatform] ?? (!multiPlatform ? post.stats : {})) ?? {}
        : post.stats ?? {}
    )
    setLogging(true)
  }

  function saveStats() {
    const parsed = {}
    STAT_FIELDS.forEach(({ key }) => {
      const v = parseInt(draft[key], 10)
      if (!isNaN(v)) parsed[key] = v
    })

    if (activePlatform && platforms.length > 0) {
      const newPlatformStats = { ...platformStats, [activePlatform]: parsed }
      const aggregate = STAT_FIELDS.reduce((agg, { key }) => {
        agg[key] = Object.values(newPlatformStats).reduce((s, ps) => s + (ps[key] ?? 0), 0)
        return agg
      }, {})
      onUpdatePost(post.id, { platform_stats: newPlatformStats, stats: aggregate })
    } else {
      onUpdateStats(post.id, parsed)
    }
    setLogging(false)
  }

  function saveUrl() {
    onUpdatePost(post.id, { post_url: url })
    setUrlEdit(false)
  }

  function saveDate() {
    onUpdatePost(post.id, { posted_at: dateVal })
    setDateEdit(false)
  }

  function switchPlatform(pl) {
    setActivePlatform(pl)
    setLogging(false)
  }

  async function sendToBrain() {
    setAnalyzing(true)
    setInsight(null)
    try {
      const result = await analyzePostPerformance({ post, allPostedPosts })
      setInsight(result)
    } catch (e) {
      alert(e.message)
    } finally {
      setAnalyzing(false)
    }
  }

  async function saveRule(parsed) {
    if (!supabase) return
    try {
      await supabase.from('knowledge_entries').insert({
        category: parsed.category ?? 'performance',
        statement: parsed.example
          ? `${parsed.statement} (e.g. ${parsed.example})`
          : parsed.statement,
      })
      setRuleSaved(true)
    } catch (e) {
      alert(e.message)
    }
  }

  return (
    <div className={`bg-tac-800 rounded-2xl overflow-hidden transition-all flex flex-col ${
      isTop ? 'ring-2 ring-flo ring-offset-1 ring-offset-tac-900 shadow-flo' : 'border border-tac-700 hover:border-tac-500'
    }`}>
      <div className="h-1.5 w-full" style={{ background: color }} />

      <div className="p-4 flex flex-col flex-1 gap-3">

        {/* Top row: badges + date */}
        <div className="flex items-center gap-2">
          {isTop && (
            <span className="flex items-center gap-1 text-xs font-bold text-flo bg-flo/10 border border-flo/25 px-2 py-0.5 rounded-full">
              <Crown size={10} /> Top Post
            </span>
          )}
          {post.effort && (
            <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
              post.effort === 'Low' ? 'bg-flo/10 text-flo' :
              post.effort === 'Medium' ? 'bg-tan/10 text-tan' : 'bg-red-900/40 text-red-400'
            }`}>{post.effort}</span>
          )}
          <div className="ml-auto flex items-center gap-1">
            {dateEdit ? (
              <>
                <input type="date" value={dateVal} onChange={e => setDateVal(e.target.value)}
                  className="input-tac text-xs py-0.5 px-2 w-32" />
                <button onClick={saveDate} className="p-1 bg-flo text-tac-950 rounded-lg"><Save size={10} /></button>
                <button onClick={() => setDateEdit(false)} className="p-1 text-tac-400 hover:text-tac-100">✕</button>
              </>
            ) : (
              <button onClick={() => setDateEdit(true)}
                className="flex items-center gap-1 text-xs text-tac-300 hover:text-flo transition-colors group">
                <CalendarDays size={11} />
                {post.posted_at
                  ? <><span>{format(parseISO(post.posted_at), 'MMM d, yyyy')}</span><Pencil size={9} className="opacity-0 group-hover:opacity-60 transition-opacity" /></>
                  : <span className="text-tac-500">Set posted date</span>
                }
              </button>
            )}
          </div>
        </div>

        {/* Title */}
        <div>
          <p className="text-sm font-semibold text-stone-100 leading-snug line-clamp-2">{post.title}</p>
          {post.pillar && <p className="text-xs text-tac-200 mt-0.5">{post.pillar}</p>}
        </div>

        {/* Platform selector — clickable tabs when multi-platform */}
        {platforms.length > 0 && (
          <div className="flex gap-1 flex-wrap">
            {platforms.map(pl => (
              <button
                key={pl}
                onClick={() => multiPlatform ? switchPlatform(pl) : undefined}
                className={`text-xs px-2.5 py-1 rounded-full font-medium transition-all ${
                  multiPlatform
                    ? activePlatform === pl
                      ? (DEST_ACTIVE[pl] ?? 'bg-flo/20 text-flo ring-1 ring-flo/40')
                      : (DEST_STYLES[pl] ?? 'bg-tac-700 text-tac-100') + ' opacity-50 hover:opacity-100'
                    : (DEST_STYLES[pl] ?? 'bg-tac-700 text-tac-100')
                } ${multiPlatform ? 'cursor-pointer' : 'cursor-default'}`}
              >
                {pl}
                {multiPlatform && platformHasStats(pl) && (
                  <span className="ml-1.5 inline-block w-1.5 h-1.5 rounded-full bg-flo align-middle" />
                )}
              </button>
            ))}
          </div>
        )}

        {/* Active platform label when multi */}
        {multiPlatform && activePlatform && (
          <p className="text-xs text-tac-400">
            Showing stats for <span className="text-tac-100 font-medium">{activePlatform}</span>
            {!platformHasStats(activePlatform) && ' — no stats logged yet'}
          </p>
        )}

        <MilestoneBadges stats={aggregateStats} />

        {/* Stats grid */}
        {hasStats ? (
          <div className="grid grid-cols-3 gap-2">
            {STAT_FIELDS.map(({ key, label }) => (
              <div key={key} className="bg-tac-750 border border-tac-700 rounded-xl p-2.5 text-center">
                <p className="text-xs text-tac-200 mb-0.5">{label}</p>
                <p className="text-sm font-bold text-stone-100">{fmt(activeStats[key])}</p>
              </div>
            ))}
          </div>
        ) : (
          <button onClick={openLogging}
            className="w-full text-xs text-tac-300 border border-dashed border-tac-600 rounded-xl py-3 hover:border-flo/40 hover:text-flo transition-colors">
            + Log stats{multiPlatform && activePlatform ? ` for ${activePlatform}` : ''}
          </button>
        )}

        {/* ER + link row */}
        <div className="flex items-center justify-between gap-2">
          <ERPill er={er} />
          {post.post_url ? (
            <a href={post.post_url} target="_blank" rel="noreferrer"
              className="flex items-center gap-1 text-xs text-tac-300 hover:text-flo transition-colors">
              <ExternalLink size={12} /> Open post
            </a>
          ) : (
            <button onClick={() => setUrlEdit(v => !v)} className="text-xs text-tac-400 hover:text-tac-100 transition-colors">
              + Add link
            </button>
          )}
        </div>

        {/* URL input */}
        {urlEdit && (
          <div className="flex gap-2">
            <input autoFocus value={url} onChange={e => setUrl(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && saveUrl()}
              placeholder="https://instagram.com/p/..."
              className="input-tac flex-1" />
            <button onClick={saveUrl} className="p-1.5 bg-flo text-tac-950 rounded-lg hover:bg-flo/90">
              <Save size={12} />
            </button>
          </div>
        )}

        {/* Update stats toggle */}
        {hasStats && (
          <button
            onClick={() => { if (!logging) openLogging(); else setLogging(false) }}
            className="flex items-center gap-1 text-xs text-tac-300 hover:text-flo transition-colors"
          >
            {logging ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            {logging ? 'Cancel' : `Update stats${multiPlatform && activePlatform ? ` · ${activePlatform}` : ''}`}
          </button>
        )}

        {/* Logging form */}
        {logging && (
          <div className="space-y-3 pt-1 border-t border-tac-700">
            {multiPlatform && activePlatform && (
              <p className="text-xs font-semibold text-tac-200 pt-2">
                Logging <span className="text-flo">{activePlatform}</span> stats
              </p>
            )}
            <div className="grid grid-cols-3 gap-2">
              {STAT_FIELDS.map(({ key, label }) => (
                <div key={key}>
                  <label className="text-xs text-tac-200 block mb-1">{label}</label>
                  <input type="number" value={draft[key] ?? ''}
                    onChange={e => setDraft(p => ({ ...p, [key]: e.target.value }))}
                    placeholder="0" className="input-tac w-full" />
                </div>
              ))}
            </div>
            <button onClick={saveStats}
              className="w-full py-2 bg-flo hover:bg-flo/90 text-tac-950 text-xs font-bold rounded-xl transition-colors">
              Save{multiPlatform && activePlatform ? ` ${activePlatform} Stats` : ' Stats'}
            </button>
          </div>
        )}

        {/* Send to Brain */}
        {hasStats && !analyzing && !insight && (
          <button
            onClick={sendToBrain}
            className="flex items-center gap-1.5 text-xs text-tac-400 hover:text-flo transition-colors"
          >
            <Brain size={12} /> Send to Agent Brain
          </button>
        )}

        {analyzing && (
          <div className="flex items-center gap-1.5 text-xs text-tac-300">
            <Loader2 size={12} className="animate-spin text-flo" /> Analyzing performance…
          </div>
        )}

        {insight && (
          <div className="bg-tac-750 border border-tac-600 rounded-xl p-3 space-y-2">
            <p className="text-xs text-tac-100 leading-snug">{insight.analysis}</p>
            {insight.knowledge && !ruleSaved && (() => {
              let parsed = null
              try { parsed = JSON.parse(insight.knowledge) } catch {}
              if (!parsed?.statement) return null
              return (
                <div className="bg-flo/5 border border-flo/20 rounded-lg p-2.5 space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <BookOpen size={10} className="text-flo" />
                    <p className="text-[10px] font-semibold text-flo uppercase tracking-wide">Add to Agent Brain?</p>
                  </div>
                  <p className="text-xs text-tac-100">{parsed.statement}</p>
                  {parsed.example && <p className="text-[10px] text-tac-400 italic">{parsed.example}</p>}
                  <button
                    onClick={() => saveRule(parsed)}
                    className="px-3 py-1 bg-flo text-tac-950 text-xs font-bold rounded-lg"
                  >
                    Save Rule
                  </button>
                </div>
              )
            })()}
            {ruleSaved && (
              <p className="text-xs text-flo flex items-center gap-1">
                <CheckCheck size={11} /> Rule saved to Agent Brain
              </p>
            )}
            <button onClick={() => { setInsight(null); setRuleSaved(false) }} className="text-[10px] text-tac-500 hover:text-tac-300 transition-colors">
              Dismiss
            </button>
          </div>
        )}

      </div>
    </div>
  )
}
