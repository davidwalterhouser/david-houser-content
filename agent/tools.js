import screenshot from 'screenshot-desktop'
import { exec as execCb } from 'child_process'
import { promisify } from 'util'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const exec = promisify(execCb)
const __dir = dirname(fileURLToPath(import.meta.url))
const PS_SCRIPT = join(__dir, 'win-input.ps1')

// ── Screenshot ────────────────────────────────────────────

export async function captureScreen() {
  const buf = await screenshot({ format: 'png' })
  // PNG IHDR chunk: width at bytes 16-19, height at 20-23
  const width  = buf.readUInt32BE(16)
  const height = buf.readUInt32BE(20)
  return { base64: buf.toString('base64'), width, height }
}

// ── Input via PowerShell ──────────────────────────────────

async function runPS(args) {
  const argStr = Object.entries(args)
    .map(([k, v]) => `-${k} "${String(v).replace(/"/g, '`"')}"`)
    .join(' ')
  await exec(`powershell -NoProfile -ExecutionPolicy Bypass -File "${PS_SCRIPT}" ${argStr}`)
  // Brief pause so the OS registers the action before the next screenshot
  await new Promise(r => setTimeout(r, 300))
}

// ── Tool dispatcher ───────────────────────────────────────

export async function executeTool(input) {
  const { action } = input

  if (action === 'screenshot') {
    const { base64 } = await captureScreen()
    return imageResult(base64)
  }

  if (action === 'left_click') {
    const [x, y] = input.coordinate
    await runPS({ Action: 'left_click', X: x, Y: y })
  }

  if (action === 'right_click') {
    const [x, y] = input.coordinate
    await runPS({ Action: 'right_click', X: x, Y: y })
  }

  if (action === 'double_click') {
    const [x, y] = input.coordinate
    await runPS({ Action: 'double_click', X: x, Y: y })
  }

  if (action === 'mouse_move') {
    const [x, y] = input.coordinate
    await runPS({ Action: 'mouse_move', X: x, Y: y })
  }

  if (action === 'type') {
    await runPS({ Action: 'type', Text: input.text })
  }

  if (action === 'key') {
    await runPS({ Action: 'key', Key: input.text })
  }

  if (action === 'scroll') {
    const [x, y] = input.coordinate
    await runPS({
      Action:    'scroll',
      X:         x,
      Y:         y,
      Direction: input.direction ?? 'down',
      Amount:    input.scroll_direction === 'up' || input.scroll_direction === 'down' ? 3 : 3,
    })
  }

  // After any action other than screenshot, return current screen state
  const { base64 } = await captureScreen()
  return imageResult(base64)
}

function imageResult(base64) {
  return [{
    type: 'image',
    source: { type: 'base64', media_type: 'image/png', data: base64 },
  }]
}
