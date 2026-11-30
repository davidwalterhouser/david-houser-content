import Anthropic from '@anthropic-ai/sdk'
import { captureScreen, executeTool } from './tools.js'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

const SYSTEM = `You are a video editing assistant controlling a Windows desktop to implement review notes in Descript.

Descript is a video editing desktop app. Its projects are listed in a sidebar on the left. The timeline/transcript is in the center.

HOW TO NAVIGATE DESCRIPT:
- If Descript isn't open, look for it in the taskbar or start it
- Click the project name in the sidebar to open it
- Use the timeline scrubber or type a timecode to jump to a position
- To trim/cut: select the range and press Delete or use Edit menu
- To add a note in Descript: use the Comments panel
- To adjust audio: select the clip and use the audio panel

RULES:
- Always screenshot first to understand current state before acting
- Confirm each action worked before moving to the next
- Implement notes in order of timecode (earliest first)
- If Descript shows a different project, navigate to the correct one
- When ALL notes are implemented, respond with text starting with DONE: and summarize what you changed
- If you hit an unrecoverable error, respond with ERROR: and describe the issue
- Never close Descript or save over a file without confirming the edit is correct`

function fmtTimecode(s) {
  const m = Math.floor(s / 60)
  const sec = Math.floor(s % 60)
  return `${m}:${sec.toString().padStart(2, '0')}`
}

export async function runDescriptAgent({ postTitle, notes, onProgress, onDone, onError }) {
  const { base64, width, height } = await captureScreen()

  const sortedNotes = [...notes].sort((a, b) => (a.timecode_s ?? 0) - (b.timecode_s ?? 0))
  const noteList = sortedNotes
    .map((n, i) => `${i + 1}. [${n.tag.toUpperCase()}] ${fmtTimecode(n.timecode_s ?? 0)} — ${n.note}`)
    .join('\n')

  const messages = [
    {
      role: 'user',
      content: [
        {
          type: 'text',
          text: `Open Descript and implement these review notes for the project titled "${postTitle}":

${noteList}

Start by taking a screenshot to see the current state of the screen.`,
        },
      ],
    },
  ]

  const MAX_ITERS = 60
  let iters = 0

  while (iters < MAX_ITERS) {
    iters++

    let response
    try {
      response = await client.beta.messages.create({
        model:      'claude-sonnet-5-5',
        max_tokens: 4096,
        system:     SYSTEM,
        tools: [
          {
            type:              'computer_20241022',
            name:              'computer',
            display_width_px:  width,
            display_height_px: height,
            display_number:    1,
          },
        ],
        messages,
        betas: ['computer-use-2024-10-22'],
      })
    } catch (err) {
      onError(`API error: ${err.message}`)
      return
    }

    messages.push({ role: 'assistant', content: response.content })

    // Surface any text to the progress callback
    for (const block of response.content) {
      if (block.type === 'text' && block.text?.trim()) {
        const text = block.text.trim()
        if (text.startsWith('DONE:') || text.startsWith('Done:')) {
          onDone(text)
          return
        }
        if (text.startsWith('ERROR:') || text.startsWith('Error:')) {
          onError(text)
          return
        }
        onProgress(text)
      }
    }

    if (response.stop_reason === 'end_turn') {
      const lastText = response.content.filter(b => b.type === 'text').map(b => b.text).join('\n').trim()
      onDone(lastText || 'All notes implemented.')
      return
    }

    // Execute tool calls
    const toolUses = response.content.filter(b => b.type === 'tool_use')
    if (toolUses.length === 0) continue

    const toolResults = []
    for (const tu of toolUses) {
      const content = await executeTool(tu.input)
      toolResults.push({ type: 'tool_result', tool_use_id: tu.id, content })
    }

    messages.push({ role: 'user', content: toolResults })
  }

  onError('Max iterations reached without completing all notes.')
}
