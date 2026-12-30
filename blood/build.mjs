// Builds a game written in Blood into a folder of static files.
//   node blood/build.mjs <game folder> <out folder> <40-letter commit>
// BLOOD points at the compiler, and it needs clang and wasm-ld on the path.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

const [source, out, sha] = process.argv.slice(2)
if (!source || !out || !/^[a-f0-9]{40}$/.test(sha ?? '')) throw Error('usage: build.mjs <game folder> <out folder> <commit>')
const here = import.meta.dirname, blood = path.resolve(process.env.BLOOD ?? 'blood')
const run = (...args) => execFileSync(blood, args, { cwd: source, stdio: 'inherit', env: { ...process.env, BLOOD_TOOLCHAIN: 'local' } })
const name = /name:\s*"([a-z0-9]+)"/.exec(fs.readFileSync(path.join(source, 'package.blood'), 'utf8'))[1]

run('check')
run('test')
fs.rmSync(out, { recursive: true, force: true })
fs.mkdirSync(out, { recursive: true })
const wasm = path.resolve(out, 'game.wasm')
run('build', `${name}.game_root`, '--target', 'wasm32-unknown-unknown', '--emit', 'cdylib', '--opt', '3', '-o', wasm)
fs.chmodSync(wasm, 0o644)

// The game says what it's called.
const module = new WebAssembly.Module(fs.readFileSync(wasm))
if (WebAssembly.Module.imports(module).length) throw Error('A game should not need anything from the page')
const game = new WebAssembly.Instance(module, {}).exports
game.__wasm_call_ctors?.()
const at = game.blood_alloc(4096, 16) >>> 0, length = game.game_about(at, 4096)
const [title, line, thanks] = new TextDecoder().decode(new Uint8Array(game.memory.buffer, at, length)).split('\n')
const safe = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)

for (const file of fs.readdirSync(path.join(here, 'page'))) fs.copyFileSync(path.join(here, 'page', file), path.join(out, file))
const page = path.join(out, 'index.html')
fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replaceAll('GAME_NAME', safe(title)).replaceAll('GAME_LINE', safe(line)).replace('BUILD_SHA', sha))
fs.writeFileSync(path.join(out, 'build.txt'), sha + '\n')
fs.writeFileSync(path.join(out, 'licences.txt'), `${title}\n${thanks}\n\n${fs.readFileSync(path.join(here, 'licences', name + '.txt'), 'utf8')}`)
const size = fs.statSync(wasm).size, packed = zlib.brotliCompressSync(fs.readFileSync(wasm)).length
console.log(`${title} ${sha.slice(0, 7)}: ${(size / 1024).toFixed(0)} KB of WebAssembly, ${(packed / 1024).toFixed(0)} KB to download`)
