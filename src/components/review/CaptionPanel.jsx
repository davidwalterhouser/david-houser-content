import { useState, useEffect } from 'react'
import { Sparkles, Copy, Check, RotateCcw, Loader2, ChevronDown, ChevronUp, BookOpen } from 'lucide-react'
import { generateCaptions, refineCaptionWithFeedback } from '../../lib/generateCaptions.js'
import { supabase } from '../../lib/supabase.js'

const PLATFORM_COLORS = {
  Instagram: 'text-pink-300 border-pink-700/40 bg-pink-950/20',
  TikTok:    'text-cyan-300 border-cyan-700/40 bg-cyan-950/20',
  YouTube:   'text-red-300 border-red-700/40 bg-red-950/20',
  Facebook:  'text-blue-300 border-blue-700/40 bg-blue-950/20',
}

function KnowledgeCard({ raw, onApprove, onDismiss }) {
  let parsed = null
  try { parsed = JSON.parse(raw) } catch { return null }
  if (!parsed?.rule) return null

  return (
    <div className="mt-3 bg-flo/5 border border-flo/25 rounded-xl p-3 space-y-2">
      <div className="flex items-center gap-2">
        <BookOpen size={11} className="text-flo" />
        <p className="text-xs font-semibold text-flo">Add to Caption Playbook?</p>
      </div>
      <p className="text-xs text-tac-100 leading-snug">{parsed.rule}</p>
      {parsed.example && (
        <p className="text-xs text-tac-400 italic">e.g. {parsed.example}</p>
      )}
      <div className="flex gap-2 pt-1">
        <button onClick={() => onApprove(parsed)} className="px-3 py-1 bg-flo text-tac-950 text-xs font-bold rounded-lg">
          Add Rule
        </button>
        <button onClick={onDismiss} className="px-3 py-1 bg-tac-700 text-tac-200 text-xs rounded-lg hover:bg-tac-600 transition-colors">
          Skip
        </button>
      </div>
    </div>
  )
}

function PlatformCaption({ platform, caption: initial, post, knowledgeRules, onKnowledgeSave }) {
  const [caption,       setCaption]       = useState(initial)
  const [expanded,      setExpanded]      = useState(true)
  const [copied,        setCopied]        = useState(false)
  const [feedback,      setFeedback]      = useState('')
  const [refining,      setRefining]      = useState(false)
  const [showRefine,    setShowRefine]    = useState(false)
  const [pendingRule,   setPendingRule]   = useState(null) // { raw, parsed }

  async function copy() {
    await navigator.clipboard.writeText(caption)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  async function refine() {
    if (!feedback.trim()) return
    setRefining(true)
    try {
      const { caption: newCaption, knowledge } = await refineCaptionWithFeedback({
        post,
        platform,
        currentCaption: caption,
        feedback,
        knowledgeRules,
      })
      setCaption(newCaption)
      setFeedback('')
      setShowRefine(false)
      if (knowledge) setPendingRule(knowledge)
    } catch (e) {
      alert(e.message)
    } finally {
      setRefining(false)
    }
  }

  async function approveRule(parsed) {
    if (supabase) {
      const statement = parsed.example
        ? `${parsed.rule} (e.g. ${parsed.example})`
        : parsed.rule
      await supabase.from('knowledge_entries').insert({
        category: 'caption',
        statement,
      })
    }
    onKnowledgeSave?.(`${platform} caption: ${parsed.rule}`)
    setPendingRule(null)
  }

  const colorClass = PLATFORM_COLORS[platform] ?? 'text-tac-200 border-tac-600 bg-tac-800'

  return (
    <div className={`rounded-xl border ${colorClass} overflow-hidden`}>
      <div className="flex items-center gap-2 px-3 py-2.5">
        <span className="text-xs font-bold uppercase tracking-wide">{platform}</span>
        <div className="ml-auto flex items-center gap-1.5">
          <button onClick={copy} className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-md border border-current/30 hover:bg-white/5 transition-colors font-medium">
            {copied ? <><Check size={10} /> Copied</> : <><Copy size={10} /> Copy</>}
          </button>
          <button onClick={() => setShowRefine(v => !v)} className="p-1 hover:bg-white/5 rounded transition-colors" title="Refine with feedback">
            <Sparkles size={12} />
          </button>
          <button onClick={() => setExpanded(v => !v)} className="p-1 hover:bg-white/5 rounded transition-colors">
            {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="px-3 pb-3 border-t border-current/10 pt-2.5 space-y-2">
          <textarea
            value={caption}
            onChange={e => setCaption(e.target.value)}
            rows={caption.length > 200 ? 7 : 4}
            className="w-full text-xs text-tac-100 bg-transparent outline-none resize-none leading-relaxed"
          />

          {showRefine && (
            <div className="space-y-2 pt-1 border-t border-current/10">
              <input
                autoFocus
                value={feedback}
                onChange={e => setFeedback(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && refine()}
                placeholder="Your feedback… e.g. make it shorter, add urgency, end with a question"
                className="w-full text-xs bg-tac-800 border border-tac-600 rounded-lg px-3 py-2 text-tac-100 outline-none focus:border-tac-400 placeholder-tac-500 transition-colors"
                disabled={refining}
              />
              <div className="flex gap-2">
                {refining
                  ? <Loader2 size={14} className="animate-spin text-flo mt-1" />
                  : <>
                      <button onClick={refine} className="px-3 py-1 bg-flo text-tac-950 text-xs font-bold rounded-lg">Refine →</button>
                      <button onClick={() => { setShowRefine(false); setFeedback('') }} className="p-1 text-tac-400 hover:text-tac-100 transition-colors">
                        <RotateCcw size={11} />
                      </button>
                    </>
                }
              </div>
            </div>
          )}

          {pendingRule && (
            <KnowledgeCard
              raw={pendingRule}
              onApprove={approveRule}
              onDismiss={() => setPendingRule(null)}
            />
          )}
        </div>
      )}
    </div>
  )
}

export default function CaptionPanel({ post, onDone }) {
  const [captions,       setCaptions]       = useState({})
  const [generating,     setGenerating]     = useState(false)
  const [generated,      setGenerated]      = useState(false)
  const [knowledgeRules, setKnowledgeRules] = useState([])
  const [savedRules,     setSavedRules]     = useState([])

  // Load caption-specific knowledge rules on mount
  useEffect(() => {
    if (!supabase) return
    supabase
      .from('knowledge_entries')
      .select('statement')
      .eq('category', 'caption')
      .then(({ data }) => {
        if (data) setKnowledgeRules(data.map(r => r.statement).filter(Boolean))
      })
  }, [])

  async function generate() {
    setGenerating(true)
    try {
      const result = await generateCaptions({ post, knowledgeRules })
      setCaptions(result)
      setGenerated(true)
    } catch (e) {
      alert(e.message)
    } finally {
      setGenerating(false)
    }
  }

  function handleRuleSaved(rule) {
    setSavedRules(prev => [...prev, rule])
    setKnowledgeRules(prev => [...prev, rule])
  }

  const platforms = Object.keys(captions)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-stone-100">Captions</h3>
          {savedRules.length > 0 && (
            <p className="text-xs text-flo mt-0.5">{savedRules.length} rule{savedRules.length !== 1 ? 's' : ''} saved to playbook</p>
          )}
        </div>
        <button
          onClick={generate}
          disabled={generating}
          className="flex items-center gap-1.5 px-3 py-2 bg-flo hover:bg-flo/90 disabled:opacity-50 text-tac-950 text-xs font-bold rounded-xl transition-colors"
        >
          {generating
            ? <><Loader2 size={12} className="animate-spin" /> Generating…</>
            : generated
            ? <><RotateCcw size={12} /> Regenerate</>
            : <><Sparkles size={12} /> Generate Captions</>
          }
        </button>
      </div>

      {!generated && !generating && (
        <p className="text-xs text-tac-400 italic">
          Hit Generate to create platform-specific captions from your script and hook.
          {knowledgeRules.length > 0 && ` Using ${knowledgeRules.length} saved rule${knowledgeRules.length !== 1 ? 's' : ''} from your playbook.`}
        </p>
      )}

      {generating && (
        <div className="flex items-center gap-2 text-xs text-tac-300 py-4">
          <Loader2 size={14} className="animate-spin text-flo" />
          Writing captions in your voice…
        </div>
      )}

      {platforms.map(platform => (
        <PlatformCaption
          key={platform}
          platform={platform}
          caption={captions[platform]}
          post={post}
          knowledgeRules={knowledgeRules}
          onKnowledgeSave={handleRuleSaved}
        />
      ))}

      {generated && onDone && (
        <button
          onClick={onDone}
          className="w-full py-2 text-xs text-tac-400 hover:text-tac-100 border border-tac-700 hover:border-tac-500 rounded-xl transition-colors"
        >
          Done with captions
        </button>
      )}
    </div>
  )
}
