// Plays a built Blood game in real Chrome, under the arcade's own security policy.
//   node blood/check.mjs <out folder> <commit>         the files on disk
//   node blood/check.mjs --live <url> <commit>         a published copy
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { chromium } from 'playwright-core'

const live = process.argv[2] === '--live'
const [where, sha] = process.argv.slice(live ? 3 : 2)
const POLICY = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' blob:; worker-src 'self' blob:; media-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.txt': 'text/plain' }

// A real server, because Chrome fetches audio scripts where a test can't step in.
const server = http.createServer((request, answer) => {
  const at = new URL(request.url, 'http://localhost').pathname
  // Laid out the way it is published: a stable page that points into one release.
  const name = at.replace('/slaughter/play/', '').replace(`releases/${sha}/`, '') || 'index.html', file = path.join(where, name)
  if (!fs.existsSync(file)) return answer.writeHead(404).end()
  let body = fs.readFileSync(file)
  if (name === 'index.html') body = body.toString().replace('<head>', `<head><base href="./releases/${sha}/">`)
  answer.writeHead(200, { 'content-type': MIME[path.extname(name)], 'content-security-policy': POLICY }).end(body)
})
if (!live) await new Promise(r => server.listen(0, '127.0.0.1', r))
const url = live ? where : `http://127.0.0.1:${server.address().port}/slaughter/play/`

const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] })
async function open(size) {
  const context = await browser.newContext(size), page = await context.newPage(), wrong = []
  // Listens in on whatever the game sends to the speakers.
  await page.addInitScript(() => {
    const plug = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to instanceof AudioDestinationNode) { const ear = window.ear = to.context.createAnalyser(); ear.fftSize = 32768; plug.call(this, ear) }
      return plug.call(this, to, ...rest)
    }
  })
  const loud = () => page.evaluate(() => { const heard = new Float32Array(32768); window.ear?.getFloatTimeDomainData(heard); return heard.reduce((a, b) => Math.max(a, Math.abs(b)), 0) })
  page.on('pageerror', e => wrong.push(String(e)))
  page.on('console', m => { if (['error', 'warning'].includes(m.type())) wrong.push(m.text()) })
  page.on('response', r => { if (r.status() >= 400) wrong.push(`${r.status()} ${r.url()}`) })
  await page.goto(url)
  const said = async (want, wait = 15000) => {
    const until = Date.now() + wait
    let now = ''
    while (Date.now() < until) { now = await page.evaluate(() => document.getElementById('said').textContent); if (want instanceof RegExp ? want.test(now) : now.includes(want)) return now; await page.waitForTimeout(60) }
    throw Error(`Waited for ${want} but the page says ${JSON.stringify(now)}. ${wrong}`)
  }
  return { context, page, wrong, said, loud }
}
/** Moves across a line of the page until the pointer changes, and returns where. */
async function find(page, y, from, to) {
  for (let x = from; x < to; x += 5) {
    await page.mouse.move(x, y)
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))
    if (await page.evaluate(() => document.getElementById('page').style.cursor) === 'pointer') return x
  }
  throw Error(`Nothing to click at height ${y}`)
}

{
  const { context, page, wrong, said, loud } = await open({ viewport: { width: 1280, height: 640 } })
  await said('SLAUGHTER')
  assert.equal(await page.textContent('#build'), sha.slice(0, 7))
  assert.ok((await page.getAttribute('link[rel=icon]', 'href')).startsWith('data:image/png'))
  // Find the title's height by its letters, then cross out the first one with the mouse.
  const x = await find(page, 312, 140, 700)
  await page.mouse.click(x + 14, 312)
  await said(/^LAUGHTER/)
  await said('Nobody\'s done that before')
  assert.equal(await page.textContent('#build'), '')
  if (url.startsWith('https://games.khoit.dev/')) assert.equal(await page.getAttribute('script[data-build]', 'data-build'), sha)
  for (const line of ['sixteen clauses', 'you may cross things out', 'Nobody adds a letter', 'in your own blood', 'a classic']) {
    await page.waitForTimeout(150)
    await page.keyboard.press('Enter')
    await page.waitForTimeout(150)
    if (!(await page.textContent('#said')).includes(line)) await page.keyboard.press('Enter')
    await said(line)
  }
  // An early grave becomes an early rave. The first arrow key lands on the g.
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Space')
  await said('an early rave.')
  await page.keyboard.press('Backspace')
  await said('an early grave.')
  await page.keyboard.press('Space')
  await said('an early rave.')
  if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'check-rave.png') })
  await page.keyboard.press('Enter')
  await said('Doors at five in the morning', 20000)
  assert.ok(await loud() > 0.02, 'The game is silent')
  await page.keyboard.press('m')
  await page.waitForTimeout(1500)
  assert.ok(await loud() < 0.005, 'Sound off is not off')
  await page.keyboard.press('m')
  await page.waitForTimeout(1300)
  await page.keyboard.press('Enter')
  await said('haunt this house')
  await page.reload()
  await said('SLAUGHTER')
  const again = await find(page, 312, 140, 700)
  await page.mouse.click(again + 14, 312)
  await said('haunt this house', 20000)
  assert.deepEqual(wrong, [])
  await context.close()
}
{
  const { context, page, wrong, said } = await open({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })
  await said('SLAUGHTER')
  const spot = await page.evaluate(() => { const c = document.getElementById('page'); return [c.width, c.height] })
  assert.ok(spot[0] < spot[1])
  await page.touchscreen.tap(28, 390 - 5)
  await said(/^LAUGHTER/)
  await said('Nobody\'s done that before', 20000)
  await page.touchscreen.tap(200, 600)
  await page.waitForTimeout(100)
  await page.touchscreen.tap(200, 600)
  await said('sixteen clauses')
  if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'check-phone.png') })
  assert.deepEqual(wrong, [])
  await context.close()
}
await browser.close()
server.close()
console.log(`Played ${url} at ${sha.slice(0, 7)} with a mouse, a keyboard and a finger`)
