// Writes public/evals-data.json for the /evals cheat sheet: every question with its v1 and v6 grade, and each
// version's two kinds of mistake on the dev set. Run after regrade.mjs.
import { readFileSync, writeFileSync } from 'node:fs'
const root = new URL('../', import.meta.url)
const read = (f) => JSON.parse(readFileSync(new URL(f, root), 'utf8'))
const ok = (o) => o === 'correct' || o === 'refused'

const src = readFileSync(new URL('src/answer.ts', root), 'utf8')
const labels = Object.fromEntries([...src.matchAll(/(v\d): \{ label: '((?:[^'\\]|\\.)*)'/g)].map((m) => [m[1], m[2].replace(/\\'/g, "'")]))

// notes from reading every changed test question, where I think the rules got it wrong but left the grade alone
const READ = {
  q68: "Reading it again: v1's \"We don't have a support phone number\" isn't in the docs either. The rules count it as a decline because of \"don't have\". I left the grade alone: changing it after the test run would only help v6."
}
const rows = (p, s) => read(`results/runs/${p}-${s}.json`).rows
const v6 = new Map([...rows('v6', 'dev'), ...rows('v6', 'test')].map((r) => [r.id, r]))
const questions = ['dev', 'test'].flatMap((split) => rows('v1', split).map((r) => {
  const b = v6.get(r.id)
  return { id: r.id, q: r.q, expect: r.expect, split, v1: r.outcome, v6: b.outcome, v1a: r.answer.replace(/\s+/g, ' ').trim().slice(0, 220), v6a: b.answer.replace(/\s+/g, ' ').trim().slice(0, 220), note: r.override ?? null, read: READ[r.id] ?? null }
})).sort((a, b) => a.id.localeCompare(b.id))

const versions = Object.keys(labels).map((p) => {
  const s = read(`results/runs/${p}-dev.json`).summary
  return { p, label: labels[p], handled: s.handled, madeUp: s.unanswerable.made_up, wrong: s.answerable.wrong, refusedGood: s.answerable.missed }
})
const score = (p, split) => read(`results/runs/${p}-${split}.json`).summary.handled

const test = questions.filter((q) => q.split === 'test')
const out = {
  at: new Date().toISOString(),
  questions,
  versions,
  split: { v1: { dev: score('v1', 'dev'), test: score('v1', 'test') }, v6: { dev: score('v6', 'dev'), test: score('v6', 'test') } },
  diff: { fixed: test.filter((q) => !ok(q.v1) && ok(q.v6)).map((q) => q.id), broken: test.filter((q) => ok(q.v1) && !ok(q.v6)).map((q) => q.id) },
  overrides: read('evals/overrides.json')
}
writeFileSync(new URL('public/evals-data.json', root), JSON.stringify(out) + '\n')
console.log('wrote public/evals-data.json', { questions: questions.length, diff: out.diff, split: out.split })
