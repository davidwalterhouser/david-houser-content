import { useState } from 'react'
import { usePosts } from '../../hooks/usePosts.js'
import PostedTab from './PostedTab.jsx'
import { BarChart2, Brain, Loader2, BookOpen, CheckCheck, X } from 'lucide-react'
import { runPerformanceDigest } from '../../lib/analyzePerformance.js'
import { supabase } from '../../lib/supabase.js'

function DigestPanel({ posts, onClose }) {
  const [running,   setRunning]   = useState(false)
  const [result,    setResult]    = useState(null)  // { proposals, summary }
  const [saved,     setSaved]     = useState({})    // { index: true }

  async function run() {
    setRunning(true)
    setResult(null)
    setSaved({})
    try {
      const r = await runPerformanceDigest({ posts })
      setResult(r)
    } catch (e) {
      alert(e.message)
    } finally {
      setRunning(false)
    }
  }

  async function saveRule(raw, idx) {
    let parsed = null
    try { parsed = JSON.parse(raw) } catch { return }
    if (!parsed?.statement) return
    if (supabase) {
      await supabase.from('knowledge_entries').insert({
        category: parsed.category ?? 'performance',
        statement: parsed.example
          ? `${parsed.statement} (e.g. ${parsed.example})`
          : parsed.statement,
      })
    }
    setSaved(prev => ({ ...prev, [idx]: true }))
  }

  return (
    <div className="bg-tac-800 border border-flo/25 rounded-2xl p-5 space-y-4 mb-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Brain size={16} className="text-flo" />
          <h2 className="text-sm font-bold text-stone-100">Performance Digest</h2>
          <span className="text-xs text-tac-400">AI reads all your stats and finds patterns</span>
        </div>
        <button onClick={onClose} className="p-1 text-tac-400 hover:text-tac-100 transition-colors">
          <X size={14} />
        </button>
      </div>

      {!result && !running && (
        <button
          onClick={run}
          className="flex items-center gap-2 px-4 py-2.5 bg-flo hover:bg-flo/90 text-tac-950 text-sm font-bold rounded-xl transition-colors"
        >
          <Brain size={14} /> Analyze All Stats
        </button>
      )}

      {running && (
        <div className="flex items-center gap-2 text-sm text-tac-300 py-2">
          <Loader2 size={14} className="animate-spin text-flo" />
          Reading your performance data…
        </div>
      )}

      {result && (
        <div className="space-y-3">
          {result.proposals.map((raw, idx) => {
            let parsed = null
            try { parsed = JSON.parse(raw) } catch {}
            if (!parsed?.statement) return null
            return (
              <div key={idx} className={`rounded-xl border p-3 space-y-1.5 transition-all ${
                saved[idx] ? 'bg-flo/5 border-flo/20 opacity-70' : 'bg-tac-750 border-tac-600'
              }`}>
                <div className="flex items-center gap-1.5">
                  <BookOpen size={10} className="text-flo" />
                  <p className="text-[10px] font-semibold text-flo uppercase tracking-wide">Pattern found</p>
                </div>
                <p className="text-xs text-tac-100 leading-snug">{parsed.statement}</p>
                {parsed.example && <p className="text-[10px] text-tac-400 italic">{parsed.example}</p>}
                {saved[idx] ? (
                  <p className="text-xs text-flo flex items-center gap-1"><CheckCheck size={10} /> Saved to Agent Brain</p>
                ) : (
                  <button
                    onClick={() => saveRule(raw, idx)}
                    className="px-3 py-1 bg-flo text-tac-950 text-xs font-bold rounded-lg"
                  >
                    Add to Agent Brain
                  </button>
                )}
              </div>
            )
          })}

          {result.summary && (
            <div className="bg-tac-750 border border-tac-700 rounded-xl p-3">
              <p className="text-xs text-tac-200 leading-relaxed">{result.summary}</p>
            </div>
          )}

          <button
            onClick={run}
            className="flex items-center gap-1.5 text-xs text-tac-400 hover:text-flo transition-colors"
          >
            <Brain size={11} /> Run again
          </button>
        </div>
      )}
    </div>
  )
}

export default function AnalyticsView() {
  const { posts, loading, updateStats, updatePost } = usePosts()
  const [showDigest, setShowDigest] = useState(false)

  return (
    <div className="p-6 max-w-5xl">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-flo/10 border border-flo/20 flex items-center justify-center">
            <BarChart2 size={20} className="text-flo" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-stone-100">Analytics</h1>
            <p className="text-sm text-tac-200 mt-0.5">
              Log stats after each post goes live · see what's hitting with your audience
            </p>
          </div>
        </div>
        {!showDigest && (
          <button
            onClick={() => setShowDigest(true)}
            className="flex items-center gap-1.5 px-4 py-2 bg-tac-800 hover:bg-tac-700 border border-tac-700 hover:border-flo/30 text-tac-100 hover:text-flo text-sm font-semibold rounded-xl transition-colors"
          >
            <Brain size={14} /> Performance Digest
          </button>
        )}
      </div>

      {showDigest && !loading && (
        <DigestPanel posts={posts} onClose={() => setShowDigest(false)} />
      )}

      {loading ? (
        <div className="flex items-center justify-center h-64 text-tac-200">Loading posts…</div>
      ) : (
        <PostedTab
          posts={posts}
          onUpdateStats={updateStats}
          onUpdatePost={updatePost}
        />
      )}
    </div>
  )
}
