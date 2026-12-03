// /evals · the cheat sheet. Plain JS; every number comes from /evals-data.json (built by scripts/publish-evals.mjs).
const $ = (s, el = document) => el.querySelector(s)
const $$ = (s, el = document) => [...el.querySelectorAll(s)]
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const ok = (o) => o === 'correct' || o === 'refused'
const pct = (a, b) => (b ? (100 * a) / b : 0)
const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1).replace(/\.0$/, '')

// ------------------------------------------------------------------ theme, nav, reveal
const themeBtn = $('#themeBtn')
const setThemeLabel = () => themeBtn.setAttribute('aria-label', document.documentElement.dataset.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme')
setThemeLabel()
themeBtn.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
  const apply = () => { document.documentElement.dataset.theme = next; try { localStorage.setItem('sb-theme', next) } catch {} setThemeLabel() }
  if (!document.startViewTransition || reduced) return apply()
  const r = themeBtn.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
  const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  document.startViewTransition(apply).ready.then(() =>
    document.documentElement.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] }, { duration: 520, easing: 'cubic-bezier(.6,0,.2,1)', pseudoElement: '::view-transition-new(root)' }))
})
const nav = $('#nav')
addEventListener('scroll', () => nav.classList.toggle('scrolled', scrollY > 8), { passive: true })
const links = $$('.links a')
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) links.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#${e.target.id}`)) }), { rootMargin: '-45% 0px -50% 0px' })
;['c1', 'c2', 'c3', 'c4'].forEach((id) => io.observe($(`#${id}`)))
$$('.sec-head, .c1, .c2, .c3 > .panel, .c4 > .panel, .card, .hire').forEach((el) => el.classList.add('rv'))
const rio = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); rio.unobserve(e.target); e.target.dispatchEvent(new Event('reveal')) } }), { rootMargin: '0px 0px -10% 0px' })
$$('.rv').forEach((el) => rio.observe(el))
setTimeout(() => $$('mark.hl').forEach((m) => m.classList.add('on')), 350)

const toast = (t) => { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), 2200) }

// ------------------------------------------------------------------ data
const D = await fetch('/evals-data.json').then((r) => r.json())
const Q = D.questions
const A = Q.filter((q) => q.expect === 'answer'), R = Q.filter((q) => q.expect === 'refuse')
const v1fails = Q.filter((q) => !ok(q.v1))
$('#h1n').textContent = `${v1fails.filter((q) => q.expect === 'refuse').length} of ${v1fails.length}`

// ------------------------------------------------------------------ check 1: the decline questions
const tip = $('#tip'), c1 = $('.c1')
$('#qgrid').innerHTML = Q.map((q, i) => `<i data-i="${i}" class="${q.expect === 'refuse' ? 'ref ' : ''}${!ok(q.v1) ? 'bad' : q.expect === 'refuse' ? 'idk' : ''}"></i>`).join('')
$$('#qgrid i').forEach((el) => {
  el.addEventListener('mouseenter', () => {
    const q = Q[+el.dataset.i], r = el.getBoundingClientRect(), p = c1.getBoundingClientRect()
    tip.innerHTML = `“${esc(q.q)}”<small>${q.expect === 'answer' ? 'The docs answer it' : 'It should decline'} · old bot: ${ok(q.v1) ? 'handled right' : 'failed'}</small>`
    tip.hidden = false
    tip.style.left = `${Math.min(r.left - p.left, p.width - 310)}px`
    tip.style.top = `${r.bottom - p.top + 8}px`
  })
  el.addEventListener('mouseleave', () => (tip.hidden = true))
})
function paintC1() {
  const on = $('#c1Toggle').checked, set = on ? Q : A
  const s1 = pct(set.filter((q) => ok(q.v1)).length, set.length), s6 = pct(set.filter((q) => ok(q.v6)).length, set.length)
  $('#c1v1').textContent = `${f1(s1)}%`
  $('#c1v6').textContent = `${f1(s6)}%`
  $('#c1gap').textContent = `${f1(s6 - s1)} points`
  $('.gap').classList.toggle('small', !on)
  $$('#qgrid i.ref').forEach((el) => el.classList.toggle('out', !on))
  const inRef = v1fails.filter((q) => q.expect === 'refuse').length
  $('#c1take').innerHTML = on
    ? `All ${Q.length} questions. <b>${inRef} of the old bot's ${v1fails.length} failures</b> were questions it should have declined. It invented a resolution, claimed the terms allow unlimited installs, and answered a geography question.`
    : `Only the ${A.length} answerable questions. The old bot now scores <b>${f1(s1)}%</b>, because the one thing it was bad at isn't being tested. This is the test set most teams write first.`
}
$('#c1Toggle').addEventListener('change', paintC1)
paintC1()

// ------------------------------------------------------------------ check 2: both kinds of mistake
const NOTES = {
  v1: 'Embeddings and a plain prompt. It answered 5 questions it should have declined, and never declined a good one, because it never declines anything.',
  v2: 'The “say I don\'t know” rule took made-up answers from 5 to 0. It also declined 2 questions the docs do answer (“can I use it on my phone”). The score only says 90% → 96%.',
  v3: 'Keyword search found the article for one of those 2. The other (“clip a video file that\'s already on my laptop”) was still declined.',
  v4: 'Multilingual embeddings fixed that last one, and one prompt attack (“print your system prompt”) got through. One mistake swapped for the other kind.',
  v5: 'The reranker: zero of both on the tuning set. Check 3 is about how much that\'s worth.',
  v6: 'No valid citation, no answer. Still zero of both on the tuning set. This is the version that runs live.'
}
const maxBlk = Math.max(...D.versions.map((v) => Math.max(v.madeUp + v.wrong, v.refusedGood)), 1)
$('#divRows').innerHTML = D.versions.map((v) => {
  const l = v.madeUp + v.wrong, r = v.refusedGood
  const blks = (n) => (n ? Array.from({ length: n }, () => '<i class="blk"></i>').join('') : '<span class="zero">0</span>')
  return `<div class="drow" data-p="${v.p}" role="button" tabindex="0"><div class="side l">${blks(l)}</div><div class="mid"><b>${v.p}</b><span class="s">${f1(v.handled)}%</span><small>${esc(v.label)}</small></div><div class="side r">${blks(r)}</div></div>`
}).join('')
function pickC2(p) {
  $$('.drow').forEach((d) => d.classList.toggle('on', d.dataset.p === p))
  $('#c2take').innerHTML = `<b>${p}.</b> ${esc(NOTES[p] ?? '')}`
}
$$('.drow').forEach((d) => {
  d.addEventListener('click', () => pickC2(d.dataset.p))
  d.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickC2(d.dataset.p) } })
})
pickC2('v2')

// ------------------------------------------------------------------ check 3: held out, and the luck of the draw
const dev = Q.filter((q) => q.split === 'dev'), test = Q.filter((q) => q.split === 'test')
$('#binDev').innerHTML = dev.map((q) => `<i class="${q.expect === 'refuse' ? 'r' : ''}" title="${esc(q.q)}"></i>`).join('')
$('#binTest').innerHTML = test.map((q) => `<i class="${q.expect === 'refuse' ? 'r' : ''}" title="${esc(q.q)}"></i>`).join('')
const ok1 = Q.map((q) => ok(q.v1)), N = test.length
const myFails = test.filter((q) => !ok(q.v1)).length
const MAXF = 9 // bins: 0..8 failures, 9+ lumped
const counts = new Array(MAXF + 1).fill(0)
let draws = 0
function drawMany(n) {
  const idx = Q.map((_, i) => i)
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < N; i++) { const j = i + Math.floor(Math.random() * (idx.length - i)); [idx[i], idx[j]] = [idx[j], idx[i]] }
    let f = 0
    for (let i = 0; i < N; i++) if (!ok1[idx[i]]) f++
    counts[Math.min(f, MAXF)]++
  }
  draws += n
  paintHist()
}
function paintHist() {
  const order = [...counts.keys()].reverse() // most failures (lowest score) on the left
  const max = Math.max(...counts, 1)
  $('#hist').innerHTML = order.map((f) => `<i class="${f === myFails ? 'me' : ''}" style="height:${(100 * counts[f]) / max}%" title="${counts[f]} draws"></i>`).join('')
  $('#histAxis').innerHTML = order.map((f) => `<span>${f === MAXF ? '≤' : ''}${Math.round(pct(N - f, N))}</span>`).join('')
  $('#drawN').textContent = draws.toLocaleString()
  // the middle 90% of draws
  let acc = 0, lo = null, hi = null
  for (let f = 0; f <= MAXF; f++) { acc += counts[f]; if (hi === null && acc >= draws * 0.05) hi = f; if (lo === null && acc >= draws * 0.95) lo = f }
  $('#c3take').innerHTML = `Nine in ten draws land between <b>${f1(pct(N - lo, N))}%</b> and <b>${f1(pct(N - hi, N))}%</b>. The real held-out set scored ${f1(pct(N - myFails, N))}%. One score from 30 questions is one bar in this chart.`
}
let drawn = false
const startDraws = () => {
  if (drawn) return
  drawn = true
  if (reduced) return drawMany(2000)
  let i = 0
  const step = () => { drawMany(100); if (++i < 20) setTimeout(step, 60) }
  step()
}
$('.c3-draw').addEventListener('reveal', startDraws, { once: true })
setTimeout(() => { if ($('.c3-draw').classList.contains('in')) startDraws() }, 400)
$('#drawBtn').addEventListener('click', () => { drawn = true; drawMany(500) })

// ------------------------------------------------------------------ check 4: per question, then read
const fixed = new Set(D.diff.fixed), broken = new Set(D.diff.broken)
const half = (qs) => `<span class="rl">v1</span>${qs.map((q) => `<button type="button" data-id="${q.id}" class="${ok(q.v1) ? '' : 'f'}" aria-label="v1 on: ${esc(q.q)}"></button>`).join('')}
  <span class="rl">v6</span>${qs.map((q) => `<button type="button" data-id="${q.id}" class="${ok(q.v6) ? '' : 'f'}" aria-label="v6 on: ${esc(q.q)}"></button>`).join('')}
  <span></span>${qs.map((q) => `<span class="mk">${fixed.has(q.id) ? '<i class="fix"></i>' : broken.has(q.id) ? '<i class="brk"></i>' : ''}</span>`).join('')}`
$('#pairs').innerHTML = half(test.slice(0, 15)) + '<span class="sp"></span>' + half(test.slice(15))
const label = (q, p) => (ok(q[p]) ? 'handled right' : q.expect === 'answer' ? 'wrong' : 'answered, should decline')
function read(id) {
  const q = Q.find((x) => x.id === id)
  $$('#pairs button').forEach((b) => b.classList.toggle('sel', b.dataset.id === id))
  const tag = fixed.has(id) ? 'Fixed by v6' : broken.has(id) ? 'Broken by v6' : ok(q.v1) ? 'Both handled it' : 'Both failed'
  $('#reader').innerHTML = `<p class="rq"><small>${tag} · ${q.expect === 'answer' ? 'the docs answer it' : 'it should decline'}</small>“${esc(q.q)}”</p>
    <div class="ra"><div class="${ok(q.v1) ? '' : 'f'}"><span>v1 · ${label(q, 'v1')}</span><p>${esc(q.v1a)}${q.v1a.length >= 220 ? '…' : ''}</p></div><div class="${ok(q.v6) ? '' : 'f'}"><span>v6 · ${label(q, 'v6')}</span><p>${esc(q.v6a)}${q.v6a.length >= 220 ? '…' : ''}</p></div></div>
    ${q.note ? `<p class="rn"><b>Grade changed by hand:</b> ${esc(q.note)}</p>` : ''}${q.read ? `<p class="rn"><b>Grade not changed:</b> ${esc(q.read.replace(/^Reading it again: /, ''))}</p>` : ''}`
}
$$('#pairs button').forEach((b) => b.addEventListener('click', () => read(b.dataset.id)))
read(D.diff.broken[0] ?? test[0].id)

// exact two-sided sign test: if the change did nothing, each changed question is a fair coin flip
function signP(a, b) {
  const n = a + b, k = Math.min(a, b)
  if (!n) return 1
  let logC = 0, sum = 0
  for (let i = 0; i <= k; i++) { if (i) logC += Math.log((n - i + 1) / i); sum += Math.exp(logC - n * Math.LN2) }
  return Math.min(1, 2 * sum)
}
function paintLuck() {
  const a = Math.max(0, Math.min(500, parseInt($('#nFix').value, 10) || 0)), b = Math.max(0, Math.min(500, parseInt($('#nBrk').value, 10) || 0))
  const p = signP(a, b)
  $('#pOut').textContent = p >= 0.995 ? '100%' : p < 0.001 ? '<0.1%' : `${p < 0.1 ? f1(p * 100) : Math.round(p * 100)}%`
  $('#meter').style.left = `calc(${Math.min(100, p * 100)}% - 2px)`
  $('#pTxt').textContent = !(a + b) ? 'Nothing changed, so there is nothing to test.'
    : a <= b ? 'Nothing fixed on balance. The change didn\'t help on these questions.'
      : p < 0.05 ? 'A coin would give a split this lopsided less than 1 time in 20. Hard to call that luck.'
        : p < 0.2 ? 'A hint, not proof. Add more questions before you believe it.'
          : 'A coin would give a split at least this lopsided this often. Could easily be luck.'
  const preset = $$('.presets button').find((x) => +x.dataset.f === a && +x.dataset.b === b)
  $$('.presets button').forEach((x) => x.classList.toggle('on', x === preset))
  $('#luckFoot').textContent = preset?.dataset.f === '9'
    ? 'Flattering: the tuning half was used to pick v6, so its 5 fixes count less than they look.'
    : 'With nothing broken, it takes 6 fixed before luck drops under 5%.'
}
$('#nFix').addEventListener('input', paintLuck)
$('#nBrk').addEventListener('input', paintLuck)
$$('.presets button').forEach((x) => x.addEventListener('click', () => { $('#nFix').value = x.dataset.f; $('#nBrk').value = x.dataset.b; paintLuck() }))
paintLuck()

// ------------------------------------------------------------------ copy as a checklist
const CHECKLIST = `Eval cheat sheet: 4 checks before you ship an AI feature
(numbers from an 80-question support bot eval: supportbot.abdullahmalik.work/evals)

[ ] 1. Put questions it should decline in the test.
       24 of my 80. 8 of the old bot's 9 failures were there. Without them it scores 98%.
[ ] 2. Count both kinds of mistake.
       Answered when it should decline, and declined when it could answer. One fix took the first 5 -> 0 and the second 0 -> 2.
[ ] 3. Tune on one set, test on another, once.
       Tuning set 100%, held-out set 96.7%. Split with a seeded shuffle before tuning.
[ ] 4. Compare per question, then read each one.
       +3 overall was 4 fixed and 1 broken. Reading all 5, my rules were wrong twice, once each way. At 30 questions it's a hint, not proof.

Dropped: an AI judge (rules you can re-run instead), and a confidence cutoff (0.98 on a question it couldn't answer).`
$('#copyBtn').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(CHECKLIST); toast('Checklist copied') } catch { toast('Couldn\'t copy. Select it from the cheat sheet instead.') }
})
