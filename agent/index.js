import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'
import { runDescriptAgent } from './computer-use.js'
import { runVideoAnalysis } from './video-analysis.js'

const POLL_MS = Number(process.env.POLL_INTERVAL_MS ?? 3000)

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY,
)

let busy = false

async function setStatus(id, status, fields = {}) {
  await supabase
    .from('agent_jobs')
    .update({ status, updated_at: new Date().toISOString(), ...fields })
    .eq('id', id)
}

async function setProgress(id, progress) {
  await supabase
    .from('agent_jobs')
    .update({ progress, updated_at: new Date().toISOString() })
    .eq('id', id)
}

async function pickUpJob() {
  if (busy) return

  const { data: job } = await supabase
    .from('agent_jobs')
    .select('*, posts(title, video_url)')
    .eq('status', 'queued')
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (!job) return

  busy = true
  console.log(`[agent] picked up job ${job.id} (${job.type})`)
  await setStatus(job.id, 'running', { progress: 'Starting…' })

  try {
    if (job.type === 'video_analysis') {
      const instr = job.instructions ?? {}
      await runVideoAnalysis({
        videoId:     instr.video_id,
        videoTitle:  instr.video_title   ?? 'Unknown video',
        channelName: instr.channel_name  ?? 'Unknown channel',
        videoUrl:    instr.video_url,
        viewCount:   instr.view_count    ?? 0,
        supabase,
        onProgress: async (text) => {
          console.log(`[agent] progress: ${text}`)
          await setProgress(job.id, text)
        },
        onDone: async (text) => {
          console.log(`[agent] done`)
          await setStatus(job.id, 'done', { result: text, progress: 'Complete — insight saved to Agent Brain' })
        },
        onError: async (text) => {
          console.error(`[agent] error: ${text}`)
          await setStatus(job.id, 'failed', { error: text })
        },
      })
    } else if (job.type === 'descript_edit') {
      const instr = job.instructions ?? {}
      const postTitle = instr.post_title ?? job.posts?.title ?? 'Unknown project'
      const notes     = instr.notes ?? []

      await runDescriptAgent({
        postTitle,
        notes,
        onProgress: async (text) => {
          console.log(`[agent] progress: ${text.slice(0, 120)}`)
          await setProgress(job.id, text)
        },
        onDone: async (text) => {
          console.log(`[agent] done: ${text.slice(0, 120)}`)
          await setStatus(job.id, 'done', { result: text, progress: 'Complete' })
        },
        onError: async (text) => {
          console.error(`[agent] error: ${text}`)
          await setStatus(job.id, 'failed', { error: text, progress: 'Failed' })
        },
      })
    } else {
      await setStatus(job.id, 'failed', { error: `Unknown job type: ${job.type}` })
    }
  } catch (err) {
    console.error('[agent] unhandled error', err)
    await setStatus(job.id, 'failed', { error: err.message })
  } finally {
    busy = false
  }
}

async function main() {
  console.log('Content agent running. Polling for jobs every', POLL_MS, 'ms…')
  console.log('Supabase:', process.env.SUPABASE_URL)

  // Initial poll
  await pickUpJob()

  // Keep polling
  setInterval(pickUpJob, POLL_MS)
}

main().catch(err => {
  console.error('Fatal:', err)
  process.exit(1)
})
