// Re-scores every saved run in results/runs with the current rules in grade.mjs. No model calls.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { grade, summarize, line } from './grade.mjs'
const root = new URL('../', import.meta.url)
// grades I changed by hand after reading the reply, each with the reason. Shown on the evals page.
const overrides = JSON.parse(readFileSync(new URL('evals/overrides.json', root), 'utf8'))
const golden = new Map(JSON.parse(readFileSync(new URL('evals/golden.json', root), 'utf8')).map((g) => [g.id, g]))
for (const f of readdirSync(new URL('results/runs/', root)).filter((f) => f.endsWith('.json')).sort()) {
  const url = new URL(`results/runs/${f}`, root)
  const run = JSON.parse(readFileSync(url, 'utf8'))
  run.rows = run.rows.map((r) => {
    const o = overrides.find((x) => x.pipeline === run.pipeline && x.id === r.id)
    return { ...r, ...grade(golden.get(r.id), r), ...(o ? { outcome: o.outcome, soft: o.soft ?? false, override: o.why } : {}) }
  })
  run.summary = summarize(run.rows)
  writeFileSync(url, JSON.stringify(run, null, 1) + '\n')
  console.log(line(run.pipeline, run.split, run.summary), f.includes('-dev-') || f.includes('-test-') ? `(${f})` : '')
}
