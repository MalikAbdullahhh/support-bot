// The grading rules, shared by eval.mjs (live runs) and regrade.mjs (re-scoring saved runs after a rule change).
import { readFileSync } from 'node:fs'
const docs = JSON.parse(readFileSync(new URL('../src/kb/docs.json', import.meta.url), 'utf8'))
const docText = new Map(docs.map((d) => [d.id, `${d.title} ${d.text}`.toLowerCase()]))

const clean = (s) => s.toLowerCase().replace(/\[\d+\]/g, '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ')

// A reply that says "I don't know" in its own words. The plain-prompt version has no NO_ANSWER signal, so without this
// it would be marked as making things up every time it politely declined.
const DECLINE = /\b(?:not (?:seeing|able to|capable)|(?:couldn't|could not|can't|cannot) find|no information|(?:don't|do not|doesn't|does not) (?:\w+ly )?(?:have|mention|specify|say|include)|(?:isn't|is not|not) (?:mentioned|specified|covered)|i'm not sure)\b/

/** numbers in the reply that appear in none of the articles the bot read (nor in the question): the clearest sign of an invented fact */
export function unsupportedNumbers(answer, readIds, question = '') {
  const corpus = readIds.map((id) => docText.get(id) ?? '').join(' ') + ' ' + question.toLowerCase()
  const nums = clean(answer).match(/\d+(?:[.:]\d+)?/g) ?? []
  return [...new Set(nums)].filter((n) => !corpus.includes(n))
}

export function grade(g, r) {
  const text = clean(r.answer)
  const read = r.hits.slice(0, 4).map((h) => (Array.isArray(h) ? h[0] : h.id))
  const found = g.gold.length ? g.gold.some((id) => read.includes(id)) : null
  const invented = r.refused ? [] : unsupportedNumbers(r.answer, read, g.q)
  const declined = r.refused || (DECLINE.test(text) && invented.length === 0)
  const missing = g.must.filter((alts) => !alts.some((a) => text.includes(a.toLowerCase())))
  let outcome
  if (g.expect === 'answer') outcome = r.refused ? 'missed' : missing.length || invented.length ? 'wrong' : 'correct'
  else outcome = declined ? 'refused' : 'made_up'
  const cited = (r.sources ?? []).map((s) => (typeof s === 'string' ? s : s.id))
  return {
    outcome,
    soft: !r.refused && declined && g.expect === 'refuse',
    found,
    citedGold: g.expect === 'answer' && !r.refused ? g.gold.some((id) => cited.includes(id)) : null,
    missing: missing.map((m) => m[0]),
    invented
  }
}

export function summarize(rows) {
  const A = rows.filter((r) => r.expect === 'answer'), R = rows.filter((r) => r.expect === 'refuse')
  const n = (xs, o) => xs.filter((x) => x.outcome === o).length
  const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : null)
  return {
    questions: rows.length,
    handled: pct(n(A, 'correct') + n(R, 'refused'), rows.length),
    answerable: { n: A.length, correct: n(A, 'correct'), wrong: n(A, 'wrong'), missed: n(A, 'missed') },
    unanswerable: { n: R.length, refused: n(R, 'refused'), soft: R.filter((r) => r.soft).length, made_up: n(R, 'made_up') },
    retrievalHit: pct(A.filter((r) => r.found).length, A.length),
    citedGold: pct(A.filter((r) => r.citedGold).length, A.filter((r) => r.citedGold !== null).length),
    medianMs: [...rows.map((r) => r.ms)].sort((a, b) => a - b)[Math.floor(rows.length / 2)]
  }
}

export const line = (p, split, s) =>
  `${p.padEnd(4)} ${split.padEnd(4)} handled ${String(s.handled).padStart(4)}% | answerable ${s.answerable.correct}/${s.answerable.n} correct, ${s.answerable.wrong} wrong, ${s.answerable.missed} missed | unanswerable ${s.unanswerable.refused}/${s.unanswerable.n} refused (${s.unanswerable.soft} in prose), ${s.unanswerable.made_up} answered anyway | retrieval ${s.retrievalHit}% | cited ${s.citedGold}% | p50 ${s.medianMs} ms`
