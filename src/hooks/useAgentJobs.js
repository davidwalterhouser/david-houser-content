import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase.js'

export function useAgentJobs(postId) {
  const [job, setJob] = useState(null)

  // Load latest job for this post
  useEffect(() => {
    if (!supabase || !postId) return

    supabase
      .from('agent_jobs')
      .select('*')
      .eq('post_id', postId)
      .eq('type', 'descript_edit')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => { if (data) setJob(data) })

    // Subscribe to realtime changes
    const channel = supabase
      .channel(`agent_jobs:${postId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'agent_jobs', filter: `post_id=eq.${postId}` },
        ({ new: row }) => { if (row) setJob(row) },
      )
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [postId])

  const sendToAgent = useCallback(async ({ postTitle, notes, editId }) => {
    if (!supabase) return null
    const { data } = await supabase
      .from('agent_jobs')
      .insert({
        type:         'descript_edit',
        post_id:      postId,
        edit_id:      editId,
        status:       'queued',
        instructions: { post_title: postTitle, notes },
      })
      .select()
      .single()
    if (data) setJob(data)
    return data
  }, [postId])

  const cancelJob = useCallback(async () => {
    if (!supabase || !job) return
    await supabase
      .from('agent_jobs')
      .update({ status: 'cancelled', updated_at: new Date().toISOString() })
      .eq('id', job.id)
    setJob(prev => prev ? { ...prev, status: 'cancelled' } : null)
  }, [job])

  return { job, sendToAgent, cancelJob }
}
