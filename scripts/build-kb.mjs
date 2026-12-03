// Builds the knowledge base the Worker searches.
//   node scripts/build-kb.mjs                       -> parse kb/articles.md into src/kb/docs.json + public/kb.json
//   node scripts/build-kb.mjs --embed <dev-url>     -> also embed every article with each embedding model, through
//                                                      the dev-only /api/dev/embed route of `wrangler dev` (DEV=1)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const md = readFileSync(new URL('kb/articles.md', root), 'utf8')

const docs = []
for (const block of md.split(/^## /m).slice(1)) {
  const [head, ...body] = block.split('\n')
  const [id, title, path] = head.split('|').map((s) => s.trim())
  const text = body.join(' ').replace(/\s+/g, ' ').trim()
  if (!id || !title || !path || !text) throw new Error(`bad article: ${head}`)
  docs.push({ id, title, path, text })
}
if (new Set(docs.map((d) => d.id)).size !== docs.length) throw new Error('duplicate ids')

mkdirSync(new URL('src/kb/', root), { recursive: true })
writeFileSync(new URL('src/kb/docs.json', root), JSON.stringify(docs, null, 1) + '\n')
writeFileSync(new URL('public/kb.json', root), JSON.stringify(docs) + '\n')
const words = docs.reduce((n, d) => n + d.text.split(' ').length, 0)
console.log(`${docs.length} articles, ${words} words`)

const i = process.argv.indexOf('--embed')
if (i > 0) {
  const base = process.argv[i + 1] || 'http://localhost:8787'
  for (const model of ['bge-base', 'bge-m3']) {
    let res
    for (let attempt = 0; attempt < 5; attempt++) {
      // wrangler dev reloads when the previous model's file is written, so retry a restart
      res = await fetch(`${base}/api/dev/embed`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model, texts: docs.map((d) => `${d.title}\n${d.text}`) })
      })
      if (res.status !== 503) break
      await new Promise((r) => setTimeout(r, 3000))
    }
    if (!res.ok) throw new Error(`${model}: ${res.status} ${await res.text()}`)
    const { vectors } = await res.json()
    const out = Object.fromEntries(docs.map((d, k) => [d.id, vectors[k].map((x) => Math.round(x * 1e5) / 1e5)]))
    writeFileSync(new URL(`src/kb/emb-${model}.json`, root), JSON.stringify(out) + '\n')
    console.log(`${model}: ${vectors.length} vectors × ${vectors[0].length} dims`)
  }
}
