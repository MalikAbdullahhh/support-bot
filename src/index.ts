import { answer, LIVE, PIPELINES } from './answer'
import { embed, type EmbedModel } from './search'

export interface Env {
  AI: Ai
  DB: D1Database
  RL: RateLimit
  ASSETS: Fetcher
  DAILY_CAP: string
  /** secret: lets scripts/eval.mjs pick a pipeline and skip the per-minute limit */
  EVAL_KEY?: string
  /** "1" only in .dev.vars: enables /api/dev/embed for scripts/build-kb.mjs */
  DEV?: string
}

const json = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } })

const MAX_CHARS = 400

async function ask(req: Request, env: Env): Promise<Response> {
  const isEval = !!env.EVAL_KEY && req.headers.get('x-eval-key') === env.EVAL_KEY
  if (!isEval) {
    const ip = req.headers.get('cf-connecting-ip') ?? 'local'
    const { success } = await env.RL.limit({ key: ip })
    if (!success) return json({ error: 'Easy there: 10 questions a minute. Try again in a few seconds.' }, 429)
  }

  let body: { q?: string; pipeline?: string; history?: { role: string; content: string }[] }
  try { body = await req.json() } catch { return json({ error: 'Bad JSON' }, 400) }
  const q = String(body.q ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_CHARS)
  if (!q) return json({ error: 'Ask a question first.' }, 400)
  const history = (Array.isArray(body.history) ? body.history : [])
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-4)
    .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content.slice(0, MAX_CHARS) }))
  const pipeline = isEval && body.pipeline && PIPELINES[body.pipeline] ? body.pipeline : LIVE

  if (!isEval) {
    const day = new Date().toISOString().slice(0, 10)
    const row = await env.DB.prepare('INSERT INTO daily (day, n) VALUES (?1, 1) ON CONFLICT(day) DO UPDATE SET n = n + 1 RETURNING n').bind(day).first<{ n: number }>()
    if ((row?.n ?? 0) > Number(env.DAILY_CAP || 1500))
      return json({ error: "Today's free AI budget is used up. The bot is back tomorrow (UTC)." }, 503)
  }

  let a
  try {
    a = await answer(env.AI, q, pipeline, isEval ? [] : history)
  } catch (e) {
    console.error('answer_error', (e as Error)?.message)
    return json({ error: 'The model had a hiccup. Try again in a moment.' }, 502)
  }

  if (!isEval) {
    // the question, whether it was answered, and timings. No IP, no cookie. The page says this.
    await env.DB.prepare('INSERT INTO asks (ts, q, refused, reason, top_score, ms) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
      .bind(Date.now(), q.slice(0, 300), a.refused ? 1 : 0, a.reason, a.gate.score, a.ms.total).run()
  }
  if (!isEval) delete a.raw
  return json(a)
}

async function devEmbed(req: Request, env: Env): Promise<Response> {
  const { model, texts } = (await req.json()) as { model: EmbedModel; texts: string[] }
  const vectors: number[][] = []
  for (let i = 0; i < texts.length; i += 50) vectors.push(...(await embed(env.AI, model, texts.slice(i, i + 50))))
  return json({ vectors })
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url)
    if (url.pathname === '/api/ask' && req.method === 'POST') return ask(req, env)
    if (url.pathname === '/api/health') return json({ ok: true, pipeline: LIVE, label: PIPELINES[LIVE].label })
    if (url.pathname === '/api/dev/embed' && req.method === 'POST' && env.DEV === '1') return devEmbed(req, env)
    if (url.pathname.startsWith('/api/')) return json({ error: 'Not found' }, 404)
    return env.ASSETS.fetch(req)
  }
} satisfies ExportedHandler<Env>
