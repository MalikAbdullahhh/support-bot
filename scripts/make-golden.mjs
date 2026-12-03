// Writes evals/golden.json from scripts/golden.src.mjs with stable ids and a fixed, stratified 50/30 dev/test split.
// The split is decided by a seeded shuffle, not by hand, so I can't put the easy ones in the test set.
import { writeFileSync } from 'node:fs'
import { QUESTIONS } from './golden.src.mjs'

let seed = 20261204
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648)
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }

const rows = QUESTIONS.map(([expect, q, gold = [], must = []], i) => ({ id: `q${String(i + 1).padStart(2, '0')}`, expect, q, gold, must }))
const answer = shuffle(rows.filter((r) => r.expect === 'answer'))
const refuse = shuffle(rows.filter((r) => r.expect === 'refuse'))
const testA = Math.round(30 * answer.length / rows.length), testR = 30 - testA
answer.forEach((r, i) => (r.split = i < testA ? 'test' : 'dev'))
refuse.forEach((r, i) => (r.split = i < testR ? 'test' : 'dev'))
writeFileSync(new URL('../evals/golden.json', import.meta.url), JSON.stringify(rows, null, 1) + '\n')
const c = (f) => rows.filter(f).length
console.log(`total ${rows.length} · answer ${answer.length} · refuse ${refuse.length} · dev ${c((r) => r.split === 'dev')} (${c((r) => r.split === 'dev' && r.expect === 'refuse')} refuse) · test ${c((r) => r.split === 'test')} (${c((r) => r.split === 'test' && r.expect === 'refuse')} refuse)`)
