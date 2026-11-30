import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase.js'

export function useReviewNotes(editId) {
  const [notes,   setNotes]   = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!editId || !supabase) { setLoading(false); return }
    supabase
      .from('review_notes')
      .select('*')
      .eq('edit_id', editId)
      .order('timecode_s', { ascending: true })
      .then(({ data }) => {
        setNotes(data ?? [])
        setLoading(false)
      })
  }, [editId])

  const addNote = useCallback(async (note) => {
    if (!supabase || !editId) return
    const { data } = await supabase
      .from('review_notes')
      .insert({ ...note, edit_id: editId })
      .select()
      .single()
    if (data) setNotes(prev => [...prev, data].sort((a, b) => (a.timecode_s ?? 0) - (b.timecode_s ?? 0)))
  }, [editId])

  const resolveNote = useCallback(async (id) => {
    if (!supabase) return
    await supabase.from('review_notes').update({ resolved: true }).eq('id', id)
    setNotes(prev => prev.map(n => n.id === id ? { ...n, resolved: true } : n))
  }, [])

  const deleteNote = useCallback(async (id) => {
    if (!supabase) return
    await supabase.from('review_notes').delete().eq('id', id)
    setNotes(prev => prev.filter(n => n.id !== id))
  }, [])

  return { notes, loading, addNote, resolveNote, deleteNote }
}
