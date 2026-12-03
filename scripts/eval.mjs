// Runs the golden questions through one or more pipelines and grades every reply. No LLM judge: every check is a rule
// you can read (evals/golden.json + scripts/grade.mjs), so a score can't drift because a judge model had a bad day.
//
//   node scripts/eval.mjs --base http://localhost:8790 --split dev --pipelines v1,v2,v3
//   node scripts/eval.mjs --base https://supportbot.abdullahmalik.work --split test --pipelines v6
//
// EVAL_KEY comes from the environment or .dev.vars.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { grade, summarize, line } from './grade.mjs'

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def }
const base = arg('base', 'http://localhost:8790')
const split = arg('split', 'dev')
const pipelines = arg('pipelines', 'v6').split(',')
const tag = arg('tag', '')
const root = new URL('../', import.meta.url)
const key = process.env.EVAL_KEY || (existsSync(new URL('.dev.vars', root)) && readFileSync(new URL('.dev.vars', root), 'utf8').match(/EVAL_KEY=(\S+)/)?.[1])
if (!key) throw new Error('EVAL_KEY missing')

const golden = JSON.parse(readFileSync(new URL('evals/golden.json', root), 'utf8')).filter((g) => split === 'all' || g.split === split)

async function ask(q, pipeline) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(`${base}/api/ask`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-eval-key': key }, body: JSON.stringify({ q, pipeline }) })
      if (res.ok) return await res.json()
      if (attempt === 3) throw new Error(`${res.status} ${await res.text()}`)
    } catch (e) { if (attempt === 3) throw e }
    await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)))
  }
}

async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const j = i++; out[j] = await fn(items[j], j) } }))
  return out
}

mkdirSync(new URL('results/runs/', root), { recursive: true })
for (const p of pipelines) {
  const t0 = Date.now()
  const rows = await pool(golden, 4, async (g) => {
    const r = await ask(g.q, p)
    return { id: g.id, q: g.q, expect: g.expect, ...grade(g, r), refused: r.refused, reason: r.reason, answer: r.answer, raw: r.raw, sources: r.sources.map((s) => s.id), hits: r.hits.slice(0, 4).map((h) => [h.id, h.rerank ?? h.dense]), gateScore: r.gate.score, ms: r.ms.total }
  })
  const summary = summarize(rows)
  const file = `results/runs/${p}-${split}${tag ? '-' + tag : ''}.json`
  writeFileSync(new URL(file, root), JSON.stringify({ pipeline: p, split, base, at: new Date().toISOString(), summary, rows }, null, 1) + '\n')
  console.log(line(p, split, summary), `${((Date.now() - t0) / 1000).toFixed(0)}s → ${file}`)
}
