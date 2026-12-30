// Everything a Blood game can't do for itself: a canvas, a pointer, a speaker and somewhere to keep 32 numbers.
// The rules, pictures, letters and sounds are all in game.wasm.
const $ = id => document.getElementById(id)
const canvas = $('page'), pen = canvas.getContext('2d', { alpha: false })
const build = document.querySelector('meta[name=build]').content
const id = /\/([a-z0-9-]+)\/play\//.exec(location.pathname)?.[1] ?? 'game'
const PIXELS = 4400000, KEEP = 32, TEXT = 1024
const REDRAW = 1, SAVED = 2, STARTED = 4, POINTING = 8, MUSIC = 13, NOTHING = 0xffffffff

const bytes = await fetch('game.wasm').then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer() }).catch(trouble)
const { instance } = await WebAssembly.instantiate(bytes, {}).catch(trouble)
const game = instance.exports
game.__wasm_call_ctors?.()
const world = game.blood_alloc(game.game_size(), 16) >>> 0
const pixels = game.blood_alloc(PIXELS * 4, 16) >>> 0
const kept = game.blood_alloc(KEEP * 4, 16) >>> 0
const text = game.blood_alloc(TEXT, 16) >>> 0
const numbers = () => new Uint32Array(game.memory.buffer, kept, KEEP)

function trouble(error) {
  $('trouble').textContent = 'This game couldn\u2019t start here. Reload to try again, or use a newer browser.'
  $('trouble').hidden = false
  throw error
}

// ---------- the tab's picture ----------
{
  const side = game.game_icon(pixels, PIXELS), icon = Object.assign(document.createElement('canvas'), { width: side, height: side })
  icon.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(game.memory.buffer, pixels, side * side * 4), side, side), 0, 0)
  document.querySelector('link[rel=icon]').href = icon.toDataURL()
}

// ---------- saving ----------
const slot = `${id}.save`
numbers().fill(0)
try { const old = JSON.parse(localStorage.getItem(slot)); if (Array.isArray(old) && old.length === KEEP) numbers().set(old) } catch { /* A fresh start is fine. */ }
const silent = numbers()[20] === 1
game.game_start(world, kept, KEEP, crypto.getRandomValues(new Uint32Array(1))[0])
function save() {
  game.game_save(world, kept, KEEP)
  try { localStorage.setItem(slot, JSON.stringify([...numbers()])) } catch { /* Private windows may refuse. */ }
}

// ---------- the window ----------
let wide = 0, tall = 0, fitting = 0
function fit() {
  const dots = devicePixelRatio || 1
  const size = game.game_fit(world, innerWidth * dots, innerHeight * dots) >>> 0
  wide = size >>> 16
  tall = size & 65535
  if (canvas.width !== wide || canvas.height !== tall) { canvas.width = wide; canvas.height = tall }
}
fit()
addEventListener('resize', () => { clearTimeout(fitting); fitting = setTimeout(fit, 120) })

// ---------- sound ----------
let speaker, desk, tune = silent ? [MUSIC | 100 << 8] : []
async function wake() {
  if (speaker) { if (speaker.state === 'suspended' && !document.hidden) speaker.resume(); return }
  try {
    speaker = new AudioContext({ latencyHint: 'interactive' })
    await speaker.audioWorklet.addModule(new URL('sound.js', import.meta.url))
    desk = new AudioWorkletNode(speaker, 'band', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { bytes, seed: Date.now() >>> 0 } })
    desk.connect(speaker.destination)
    for (const cue of tune) desk.port.postMessage(cue)
  } catch (error) { console.warn('No sound:', error) }
}
function play(cue) {
  if (desk) desk.port.postMessage(cue)
  else if ((cue & 255) === MUSIC) tune.push(cue)
}
document.addEventListener('visibilitychange', () => { if (document.hidden) speaker?.suspend(); else speaker?.resume() })

// ---------- pointer and keys ----------
const FINGER = 8, MOVE = 0, PRESS = 1, RELEASE = 2, LEAVE = 3
function point(kind, e) {
  const box = canvas.getBoundingClientRect()
  game.game_point(world, kind + (e.pointerType === 'touch' ? FINGER : 0), (e.clientX - box.left) * wide / box.width, (e.clientY - box.top) * tall / box.height)
}
canvas.addEventListener('pointerdown', e => {
  if (e.button !== 0 || !e.isPrimary) return
  canvas.setPointerCapture(e.pointerId)
  wake()
  point(PRESS, e)
})
canvas.addEventListener('pointermove', e => { if (e.isPrimary) point(MOVE, e) })
for (const kind of ['pointerup', 'pointercancel']) canvas.addEventListener(kind, e => { if (e.isPrimary) { point(RELEASE, e); wake() } })
canvas.addEventListener('pointerleave', e => { if (e.isPrimary) point(LEAVE, e) })
canvas.addEventListener('contextmenu', e => e.preventDefault())
if (matchMedia('(pointer: coarse)').matches) game.game_point(world, LEAVE + FINGER, 0, 0)

const KEYS = { ArrowLeft: 0, ArrowUp: 0, ArrowRight: 1, ArrowDown: 1, ' ': 2, x: 2, Enter: 3, h: 4, m: 5, Escape: 6, Backspace: 7, z: 7 }
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  const key = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]
  if (key === undefined) return
  e.preventDefault()
  if (e.repeat && key > 1) return
  wake()
  game.game_key(world, key)
})

// ---------- time ----------
let last = 0, read = 0, words = ''
function frame(now) {
  requestAnimationFrame(frame)
  const did = game.game_frame(world, pixels, PIXELS, Math.min((now - last) / 1000, 0.05))
  last = now
  if (did & REDRAW) pen.putImageData(new ImageData(new Uint8ClampedArray(game.memory.buffer, pixels, wide * tall * 4), wide, tall), 0, 0)
  if (did & SAVED) save()
  if (did & STARTED) started()
  canvas.style.cursor = did & POINTING ? 'pointer' : 'default'
  for (let cue; (cue = game.game_cue(world) >>> 0) !== NOTHING;) play(cue)
  if (now - read > 400) {
    read = now
    const n = game.game_text(world, text, TEXT), said = new TextDecoder().decode(new Uint8Array(game.memory.buffer, text, n))
    if (said !== words) $('said').textContent = words = said
  }
}
requestAnimationFrame(now => { last = now; frame(now) })
$('build').textContent = build.slice(0, 7)
canvas.focus({ preventScroll: true })

/** The arcade counts a visit once the player has done something, never for looking at the title. */
function started() {
  $('build').textContent = ''
  if (location.origin !== 'https://games.khoit.dev' || !/^[a-f0-9]{40}$/.test(build)) return
  const counter = document.createElement('script')
  counter.src = '/play-stats.js'
  counter.dataset.build = build
  document.head.append(counter)
}
