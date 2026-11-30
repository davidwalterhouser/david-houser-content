import { useState, useRef, useEffect } from 'react'
import { ArrowLeft, Flag, CheckCircle2, XCircle, Trash2, CheckCheck, Clock, FolderOpen, Video, Loader2, MessageSquare, Sparkles, Bot, AlertCircle, StopCircle } from 'lucide-react'
import { supabase } from '../../lib/supabase.js'
import { useReviewNotes } from '../../hooks/useReviewNotes.js'
import { usePosts } from '../../hooks/usePosts.js'
import { useAgentJobs } from '../../hooks/useAgentJobs.js'
import CaptionPanel from './CaptionPanel.jsx'

// ── Helpers ───────────────────────────────────────────────

function fmtTime(s) {
  if (!s && s !== 0) return '—'
  const m = Math.floor(s / 60)
  const sec = Math.floor(s % 60)
  return `${m}:${sec.toString().padStart(2, '0')}`
}

function parseTime(str) {
  if (!str) return 0
  const parts = str.split(':').map(Number)
  if (parts.length === 2) return parts[0] * 60 + parts[1]
  return Number(str) || 0
}

const TAG_STYLES = {
  hook:     'bg-amber-100 text-amber-800 border-amber-300',
  pacing:   'bg-blue-100 text-blue-800 border-blue-300',
  captions: 'bg-violet-100 text-violet-800 border-violet-300',
  broll:    'bg-emerald-100 text-emerald-800 border-emerald-300',
  audio:    'bg-orange-100 text-orange-800 border-orange-300',
  other:    'bg-tac-700 text-tac-200 border-tac-600',
}

const TAGS = ['hook', 'pacing', 'captions', 'broll', 'audio', 'other']

// ── Video player ──────────────────────────────────────────

function VideoPlayer({ url, videoRef, onTimeUpdate }) {
  if (!url) {
    return (
      <div className="bg-tac-800 border border-tac-700 rounded-xl aspect-video flex items-center justify-center">
        <p className="text-tac-400 text-sm text-center px-6">Paste the edit video URL below<br/><span className="text-tac-500 text-xs">YouTube, direct mp4, or any video link</span></p>
      </div>
    )
  }

  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/)
  if (yt) {
    return (
      <div className="aspect-video rounded-xl overflow-hidden bg-black">
        <iframe
          src={`https://www.youtube.com/embed/${yt[1]}?rel=0`}
          className="w-full h-full"
          allowFullScreen
          title="Review video"
        />
      </div>
    )
  }

  if (/\.(mp4|mov|webm|m4v)(\?|$)/i.test(url)) {
    return (
      <video
        ref={videoRef}
        src={url}
        controls
        onTimeUpdate={onTimeUpdate}
        className="w-full rounded-xl bg-black aspect-video"
      />
    )
  }

  return (
    <div className="bg-tac-800 border border-tac-700 rounded-xl aspect-video flex flex-col items-center justify-center gap-3">
      <Video size={28} className="text-tac-500" />
      <p className="text-tac-300 text-sm">External video link</p>
      <a href={url} target="_blank" rel="noreferrer"
        className="px-4 py-2 bg-flo text-tac-950 font-bold rounded-xl text-sm hover:bg-flo/90 transition-colors">
        Open video →
      </a>
    </div>
  )
}

// ── Note card ─────────────────────────────────────────────

function NoteCard({ note, onResolve, onDelete, onSeek }) {
  return (
    <div className={`rounded-xl border p-3 text-xs space-y-1.5 transition-all ${
      note.resolved ? 'opacity-50 bg-tac-800/40 border-tac-700/40' : 'bg-tac-800 border-tac-700'
    }`}>
      <div className="flex items-center gap-2">
        <button
          onClick={() => onSeek(note.timecode_s ?? 0)}
          className="flex items-center gap-1 text-tac-400 hover:text-flo transition-colors font-mono"
        >
          <Clock size={10} />
          {fmtTime(note.timecode_s)}
        </button>
        <span className={`px-1.5 py-0.5 rounded-md border text-[10px] font-semibold uppercase tracking-wide ${TAG_STYLES[note.tag] ?? TAG_STYLES.other}`}>
          {note.tag}
        </span>
        {note.resolved && (
          <span className="ml-auto text-flo text-[10px] font-semibold flex items-center gap-1">
            <CheckCheck size={10} /> Done
          </span>
        )}
      </div>
      <p className="text-tac-100 leading-snug pl-1">{note.note}</p>
      {!note.resolved && (
        <div className="flex gap-2 pt-0.5">
          <button onClick={() => onResolve(note.id)} className="text-flo/60 hover:text-flo text-[10px] flex items-center gap-1 transition-colors">
            <CheckCircle2 size={10} /> Resolve
          </button>
          <button onClick={() => onDelete(note.id)} className="text-red-500/50 hover:text-red-400 text-[10px] flex items-center gap-1 transition-colors">
            <Trash2 size={10} /> Delete
          </button>
        </div>
      )}
    </div>
  )
}

// ── Agent status card ─────────────────────────────────────

const STATUS_CONFIG = {
  queued:    { label: 'Queued',    color: 'bg-tan/10 text-tan border-tan/25',     dot: 'bg-tan'     },
  running:   { label: 'Running',   color: 'bg-blue-100 text-blue-700 border-blue-300', dot: 'bg-blue-500 animate-pulse' },
  done:      { label: 'Done',      color: 'bg-flo/10 text-flo border-flo/25',     dot: 'bg-flo'     },
  failed:    { label: 'Failed',    color: 'bg-red-100 text-red-700 border-red-300', dot: 'bg-red-500' },
  cancelled: { label: 'Cancelled', color: 'bg-tac-700 text-tac-300 border-tac-600', dot: 'bg-tac-400' },
}

function AgentStatusCard({ job, onCancel }) {
  const cfg = STATUS_CONFIG[job.status] ?? STATUS_CONFIG.queued
  return (
    <div className="bg-tac-800 border border-tac-700 rounded-xl overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-2.5 border-b border-tac-700">
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cfg.dot}`} />
        <span className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full border ${cfg.color}`}>
          {cfg.label}
        </span>
        <span className="ml-auto text-[10px] text-tac-500">
          {new Date(job.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      </div>

      {job.progress && (
        <div className="px-3 py-2.5 border-b border-tac-700">
          <p className="text-xs text-tac-200 leading-snug">{job.progress}</p>
        </div>
      )}

      {job.result && (
        <div className="px-3 py-2.5 border-b border-tac-700">
          <p className="text-[10px] font-semibold text-flo mb-1 uppercase tracking-wide">Result</p>
          <p className="text-xs text-tac-100 leading-snug whitespace-pre-wrap">{job.result}</p>
        </div>
      )}

      {job.error && (
        <div className="px-3 py-2.5 border-b border-tac-700 bg-red-50">
          <div className="flex items-center gap-1.5 mb-1">
            <AlertCircle size={11} className="text-red-600" />
            <p className="text-[10px] font-semibold text-red-700 uppercase tracking-wide">Error</p>
          </div>
          <p className="text-xs text-red-700 leading-snug">{job.error}</p>
        </div>
      )}

      {job.status === 'running' || job.status === 'queued' ? (
        <div className="px-3 py-2.5">
          <button onClick={onCancel} className="flex items-center gap-1 text-[10px] text-red-500 hover:text-red-700 transition-colors">
            <StopCircle size={11} /> Cancel
          </button>
        </div>
      ) : null}
    </div>
  )
}

// ── Main component ────────────────────────────────────────

export default function ReviewScreen({ postId, onBack }) {
  const { posts, updatePost, updateStatus } = usePosts()
  const post = posts.find(p => p.id === postId)

  const [editId,       setEditId]       = useState(null)
  const [editRound,    setEditRound]    = useState(1)
  const [loadingEdit,  setLoadingEdit]  = useState(true)
  const [approving,    setApproving]    = useState(false)
  const [requesting,   setRequesting]   = useState(false)

  const [currentTime,  setCurrentTime]  = useState(0)
  const [noteTag,      setNoteTag]      = useState('hook')
  const [noteTime,     setNoteTime]     = useState('')
  const [noteText,     setNoteText]     = useState('')
  const [savingNote,   setSavingNote]   = useState(false)

  const [footageUrl,   setFootageUrl]   = useState(post?.footage_url ?? '')
  const [videoUrl,     setVideoUrl]     = useState(post?.video_url   ?? '')
  const [savingUrls,   setSavingUrls]   = useState(false)
  const [rightTab,     setRightTab]     = useState('notes') // 'notes' | 'captions' | 'agent'
  const [sendingAgent, setSendingAgent] = useState(false)

  const videoRef = useRef(null)

  const { notes, addNote, resolveNote, deleteNote } = useReviewNotes(editId)
  const { job: agentJob, sendToAgent, cancelJob } = useAgentJobs(postId)

  // Find or create edit record for this post
  useEffect(() => {
    if (!supabase || !postId) { setLoadingEdit(false); return }
    async function loadEdit() {
      const { data } = await supabase
        .from('edits')
        .select('id, round')
        .eq('post_id', postId)
        .order('round', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (data) {
        setEditId(data.id)
        setEditRound(data.round ?? 1)
      } else {
        const { data: created } = await supabase
          .from('edits')
          .insert({ post_id: postId, round: 1, status: 'in_review', direction: '' })
          .select('id, round')
          .single()
        if (created) {
          setEditId(created.id)
          setEditRound(1)
        }
      }
      setLoadingEdit(false)
    }
    loadEdit()
  }, [postId])

  function handleTimeUpdate() {
    if (videoRef.current) setCurrentTime(videoRef.current.currentTime)
  }

  function seekTo(seconds) {
    if (videoRef.current) {
      videoRef.current.currentTime = seconds
      videoRef.current.play()
    }
  }

  function flagCurrentTime() {
    setNoteTime(fmtTime(currentTime))
  }

  async function saveUrls() {
    setSavingUrls(true)
    await updatePost(postId, { footage_url: footageUrl, video_url: videoUrl })
    setSavingUrls(false)
  }

  async function submitNote() {
    if (!noteText.trim() || !editId) return
    setSavingNote(true)
    await addNote({
      tag:        noteTag,
      note:       noteText.trim(),
      timecode_s: noteTime ? parseTime(noteTime) : null,
      round:      editRound,
      resolved:   false,
    })
    setNoteText('')
    setSavingNote(false)
  }

  async function handleApprove() {
    setApproving(true)
    if (supabase && editId) await supabase.from('edits').update({ status: 'approved' }).eq('id', editId)
    await updateStatus(postId, 'ready')
    setApproving(false)
    onBack()
  }

  async function handleRequestChanges() {
    if (!notes.filter(n => !n.resolved).length) {
      alert('Add at least one review note before requesting changes.')
      return
    }
    setRequesting(true)
    if (supabase && editId) {
      await supabase.from('edits').update({ status: 'changes_requested' }).eq('id', editId)
      // Start new round
      const { data: newEdit } = await supabase
        .from('edits')
        .insert({ post_id: postId, round: editRound + 1, status: 'in_review', direction: '' })
        .select('id, round')
        .single()
      if (newEdit) { setEditId(newEdit.id); setEditRound(newEdit.round) }
    }
    setRequesting(false)
  }

  async function handleSendToAgent() {
    const openNotes = notes.filter(n => !n.resolved)
    if (!openNotes.length) {
      alert('Add at least one open review note before sending to the agent.')
      return
    }
    setSendingAgent(true)
    await sendToAgent({
      postTitle: post.title,
      notes:     openNotes.map(n => ({ tag: n.tag, note: n.note, timecode_s: n.timecode_s })),
      editId,
    })
    setRightTab('agent')
    setSendingAgent(false)
  }

  if (!post) return null

  const openNotes = notes.filter(n => !n.resolved)
  const doneNotes = notes.filter(n => n.resolved)

  return (
    <div className="flex flex-col h-full bg-tac-900">

      {/* Header */}
      <div className="flex items-center gap-3 px-6 py-4 border-b border-tac-700 bg-tac-950 shrink-0">
        <button onClick={onBack} className="flex items-center gap-1.5 text-tac-400 hover:text-tac-100 transition-colors text-sm">
          <ArrowLeft size={15} /> Pipeline
        </button>
        <div className="w-px h-5 bg-tac-700" />
        <div className="min-w-0 flex-1">
          <h1 className="text-sm font-semibold text-stone-100 truncate">{post.title}</h1>
          <p className="text-xs text-tac-400">Round {editRound} · {openNotes.length} open note{openNotes.length !== 1 ? 's' : ''}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handleRequestChanges}
            disabled={requesting}
            className="flex items-center gap-1.5 px-4 py-2 bg-tac-700 hover:bg-tac-600 border border-tac-600 text-tac-100 text-sm font-semibold rounded-xl transition-colors disabled:opacity-50"
          >
            {requesting ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} className="text-red-400" />}
            Request Changes
          </button>
          <button
            onClick={handleApprove}
            disabled={approving}
            className="flex items-center gap-1.5 px-4 py-2 bg-flo hover:bg-flo/90 text-tac-950 text-sm font-bold rounded-xl transition-colors disabled:opacity-50"
          >
            {approving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
            Approve
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 flex overflow-hidden">

        {/* Left — video + links */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-4 scrollbar-thin">

          {loadingEdit ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 size={22} className="animate-spin text-flo" />
            </div>
          ) : (
            <>
              <VideoPlayer url={post.video_url} videoRef={videoRef} onTimeUpdate={handleTimeUpdate} />

              {/* URL inputs */}
              <div className="bg-tac-800 border border-tac-700 rounded-xl p-4 space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-tac-300 flex items-center gap-1.5">
                    <FolderOpen size={11} /> Footage folder (Google Drive)
                  </label>
                  <input
                    value={footageUrl}
                    onChange={e => setFootageUrl(e.target.value)}
                    placeholder="https://drive.google.com/drive/folders/..."
                    className="input-tac w-full text-xs py-2"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-tac-300 flex items-center gap-1.5">
                    <Video size={11} /> Edit video URL
                  </label>
                  <input
                    value={videoUrl}
                    onChange={e => setVideoUrl(e.target.value)}
                    placeholder="YouTube link, .mp4 URL, Frame.io link…"
                    className="input-tac w-full text-xs py-2"
                  />
                </div>
                <button
                  onClick={saveUrls}
                  disabled={savingUrls}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-flo/10 hover:bg-flo/20 border border-flo/25 text-flo text-xs font-semibold rounded-lg transition-colors disabled:opacity-50"
                >
                  {savingUrls ? <Loader2 size={11} className="animate-spin" /> : <CheckCircle2 size={11} />}
                  Save links
                </button>
              </div>
            </>
          )}
        </div>

        {/* Right — notes / captions */}
        <div className="w-80 shrink-0 border-l border-tac-700 flex flex-col bg-tac-900">

          {/* Tab switcher */}
          <div className="flex border-b border-tac-700 shrink-0">
            <button
              onClick={() => setRightTab('notes')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-3 text-xs font-semibold transition-colors ${
                rightTab === 'notes' ? 'text-flo border-b-2 border-flo' : 'text-tac-400 hover:text-tac-100'
              }`}
            >
              <MessageSquare size={12} /> Notes
              {openNotes.length > 0 && (
                <span className="bg-tan/20 text-tan text-[10px] px-1.5 py-0.5 rounded-full font-bold">{openNotes.length}</span>
              )}
            </button>
            <button
              onClick={() => setRightTab('captions')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-3 text-xs font-semibold transition-colors ${
                rightTab === 'captions' ? 'text-flo border-b-2 border-flo' : 'text-tac-400 hover:text-tac-100'
              }`}
            >
              <Sparkles size={12} /> Captions
            </button>
            <button
              onClick={() => setRightTab('agent')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-3 text-xs font-semibold transition-colors relative ${
                rightTab === 'agent' ? 'text-flo border-b-2 border-flo' : 'text-tac-400 hover:text-tac-100'
              }`}
            >
              <Bot size={12} /> Agent
              {agentJob?.status === 'running' && (
                <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-flo animate-pulse" />
              )}
            </button>
          </div>

          {/* Notes panel */}
          {rightTab === 'notes' && (
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2 scrollbar-thin">
            <p className="text-xs font-semibold text-tac-400 uppercase tracking-wide mb-3">
              Review Notes
              {notes.length > 0 && <span className="ml-2 text-tac-500 normal-case font-normal">{notes.length} total</span>}
            </p>

            {notes.length === 0 && (
              <p className="text-xs text-tac-500 italic text-center py-6">No notes yet — flag moments as you watch</p>
            )}

            {openNotes.map(note => (
              <NoteCard key={note.id} note={note} onResolve={resolveNote} onDelete={deleteNote} onSeek={seekTo} />
            ))}

            {doneNotes.length > 0 && (
              <>
                <p className="text-[10px] text-tac-500 uppercase tracking-wide pt-2">Resolved</p>
                {doneNotes.map(note => (
                  <NoteCard key={note.id} note={note} onResolve={resolveNote} onDelete={deleteNote} onSeek={seekTo} />
                ))}
              </>
            )}
          </div>
          )}

          {/* Captions panel */}
          {rightTab === 'captions' && (
            <div className="flex-1 overflow-y-auto px-4 py-4 scrollbar-thin">
              <CaptionPanel post={post} />
            </div>
          )}

          {/* Agent panel */}
          {rightTab === 'agent' && (
            <div className="flex-1 overflow-y-auto px-4 py-4 scrollbar-thin space-y-4">
              <div>
                <p className="text-xs font-semibold text-stone-100 mb-0.5">Descript Agent</p>
                <p className="text-xs text-tac-400 leading-snug">
                  Sends your open review notes to the local agent running on your machine.
                  The agent will open Descript, navigate to the project, and implement each note.
                </p>
              </div>

              {/* Status card */}
              {agentJob ? (
                <AgentStatusCard job={agentJob} onCancel={cancelJob} />
              ) : (
                <div className="bg-tac-800 border border-tac-700 rounded-xl p-4 text-center space-y-3">
                  <Bot size={28} className="text-tac-500 mx-auto" />
                  <p className="text-xs text-tac-400">No agent job yet for this post.</p>
                </div>
              )}

              {/* Send button */}
              {(!agentJob || agentJob.status === 'done' || agentJob.status === 'failed' || agentJob.status === 'cancelled') && (
                <button
                  onClick={handleSendToAgent}
                  disabled={sendingAgent || !openNotes.length}
                  className="w-full flex items-center justify-center gap-2 py-2.5 bg-flo hover:bg-flo/90 disabled:opacity-40 text-white text-xs font-bold rounded-xl transition-colors"
                >
                  {sendingAgent
                    ? <><Loader2 size={13} className="animate-spin" /> Queuing…</>
                    : <><Bot size={13} /> {agentJob ? 'Send Again' : 'Send to Descript Agent'}</>
                  }
                </button>
              )}

              {!openNotes.length && (
                <p className="text-[10px] text-tac-500 text-center">Add open review notes first.</p>
              )}

              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-1">
                <p className="text-xs font-semibold text-amber-800">Make sure the agent is running</p>
                <p className="text-[11px] text-amber-700 leading-snug">
                  In a terminal: <code className="bg-amber-100 px-1 rounded font-mono">cd agent && npm start</code>
                </p>
              </div>
            </div>
          )}

          {/* Add note form — notes tab only */}
          {rightTab === 'notes' && <div className="border-t border-tac-700 p-4 space-y-3 shrink-0">
            <div className="flex items-center gap-2">
              <select
                value={noteTag}
                onChange={e => setNoteTag(e.target.value)}
                className="flex-1 input-tac text-xs py-1.5 capitalize"
              >
                {TAGS.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
              <div className="flex items-center gap-1 bg-tac-800 border border-tac-700 rounded-lg px-2 py-1.5">
                <Clock size={10} className="text-tac-400" />
                <input
                  value={noteTime}
                  onChange={e => setNoteTime(e.target.value)}
                  placeholder="0:00"
                  className="w-12 text-xs bg-transparent outline-none text-tac-200 font-mono"
                />
              </div>
              <button
                onClick={flagCurrentTime}
                title="Flag current video time"
                className="p-1.5 bg-tan/10 border border-tan/25 text-tan rounded-lg hover:bg-tan/20 transition-colors"
              >
                <Flag size={12} />
              </button>
            </div>

            <textarea
              value={noteText}
              onChange={e => setNoteText(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && e.metaKey && submitNote()}
              placeholder="What needs attention here…"
              rows={2}
              className="input-tac w-full text-xs py-2 resize-none"
            />

            <button
              onClick={submitNote}
              disabled={!noteText.trim() || savingNote || !editId}
              className="w-full flex items-center justify-center gap-1.5 py-2 bg-flo hover:bg-flo/90 disabled:opacity-40 text-tac-950 text-xs font-bold rounded-xl transition-colors"
            >
              {savingNote ? <Loader2 size={12} className="animate-spin" /> : <Flag size={12} />}
              Add Note
            </button>
          </div>}
        </div>
      </div>
    </div>
  )
}
