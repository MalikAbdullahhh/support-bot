// Finding the right help articles: keyword search (BM25), meaning search (embeddings), both fused, then a reranker.
import DOCS from './kb/docs.json'
import EMB_BASE from './kb/emb-bge-base.json'
import EMB_M3 from './kb/emb-bge-m3.json'

export interface Doc { id: string; title: string; path: string; text: string }
export const docs = DOCS as Doc[]
export const docById = new Map(docs.map((d) => [d.id, d]))

export type EmbedModel = 'bge-base' | 'bge-m3'
export const EMBED_MODELS: Record<EmbedModel, string> = { 'bge-base': '@cf/baai/bge-base-en-v1.5', 'bge-m3': '@cf/baai/bge-m3' }
const VECTORS: Record<EmbedModel, Record<string, number[]>> = { 'bge-base': EMB_BASE as Record<string, number[]>, 'bge-m3': EMB_M3 as Record<string, number[]> }
export const RERANKER = '@cf/baai/bge-reranker-base'

export interface Hit {
  id: string
  rank: number
  bm25?: number
  dense?: number
  fused?: number
  rerank?: number
}

// ------------------------------------------------------------------ keyword search (BM25)
const STOP = new Set('a an the and or but of to in on at for with is are was were be been it its this that i me my you your we our do does did can could will would should how what which who when where why there their they them if as by from about into than then so not no yes ye hai ke ki ka se pe ko'.split(' '))
export const tokens = (s: string): string[] =>
  s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9.+]+/g, ' ').split(' ').map((t) => t.replace(/^\.+|\.+$/g, '')).filter((t) => t && !STOP.has(t)).map(stem)
function stem(t: string): string {
  if (t.length > 4 && t.endsWith('ies')) return t.slice(0, -3) + 'y'
  if (t.length > 4 && t.endsWith('ing')) return t.slice(0, -3)
  if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) return t.slice(0, -1)
  return t
}
const docTokens = docs.map((d) => tokens(`${d.title} ${d.title} ${d.text}`))
const avgLen = docTokens.reduce((n, t) => n + t.length, 0) / docTokens.length
const df = new Map<string, number>()
for (const t of docTokens) for (const w of new Set(t)) df.set(w, (df.get(w) ?? 0) + 1)
const tf = docTokens.map((t) => { const m = new Map<string, number>(); for (const w of t) m.set(w, (m.get(w) ?? 0) + 1); return m })

export function bm25(query: string): { id: string; score: number }[] {
  const q = [...new Set(tokens(query))]
  const N = docs.length, k1 = 1.2, b = 0.75
  return docs
    .map((d, i) => {
      let s = 0
      for (const w of q) {
        const f = tf[i].get(w)
        if (!f) continue
        const idf = Math.log(1 + (N - (df.get(w) ?? 0) + 0.5) / ((df.get(w) ?? 0) + 0.5))
        s += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * docTokens[i].length) / avgLen)))
      }
      return { id: d.id, score: s }
    })
    .sort((a, b) => b.score - a.score)
}

// ------------------------------------------------------------------ meaning search (embeddings)
const BGE_QUERY_PREFIX = 'Represent this sentence for searching relevant passages: '

export async function embed(ai: Ai, model: EmbedModel, texts: string[], asQuery = false): Promise<number[][]> {
  const input = asQuery && model === 'bge-base' ? texts.map((t) => BGE_QUERY_PREFIX + t) : texts
  const out = (await ai.run(EMBED_MODELS[model] as any, { text: input } as any)) as unknown as { data: number[][] }
  return out.data
}

const cos = (a: number[], b: number[]) => {
  let d = 0, na = 0, nb = 0
  for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i] }
  return d / (Math.sqrt(na * nb) || 1)
}

export async function dense(ai: Ai, model: EmbedModel, query: string): Promise<{ id: string; score: number }[]> {
  const [q] = await embed(ai, model, [query], true)
  const vecs = VECTORS[model]
  return docs.map((d) => ({ id: d.id, score: cos(q, vecs[d.id]) })).sort((a, b) => b.score - a.score)
}

// ------------------------------------------------------------------ reranker (reads the question and each article together)
export async function rerank(ai: Ai, query: string, ids: string[]): Promise<Map<string, number>> {
  const out = (await ai.run(RERANKER as any, { query, contexts: ids.map((id) => ({ text: `${docById.get(id)!.title}\n${docById.get(id)!.text}` })) } as any)) as unknown as {
    response: { id: number; score: number }[]
  }
  return new Map(out.response.map((r) => [ids[r.id], r.score]))
}

export interface SearchOptions {
  mode: 'dense' | 'hybrid'
  embed: EmbedModel
  rerank: boolean
  /** how many articles the model reads */
  k: number
}

/** Reciprocal rank fusion: an article high on either list ends up high. */
export async function search(ai: Ai, query: string, o: SearchOptions): Promise<Hit[]> {
  const [d, kw] = await Promise.all([dense(ai, o.embed, query), Promise.resolve(o.mode === 'hybrid' ? bm25(query) : [])])
  const hits = new Map<string, Hit>()
  d.forEach((h, i) => hits.set(h.id, { id: h.id, rank: 0, dense: round(h.score), fused: 1 / (60 + i + 1) }))
  if (o.mode === 'hybrid') kw.forEach((h, i) => { const x = hits.get(h.id)!; x.bm25 = round(h.score); if (h.score > 0) x.fused! += 1 / (60 + i + 1) })
  let list = [...hits.values()].sort((a, b) => b.fused! - a.fused!)
  if (o.rerank) {
    const pool = list.slice(0, 8)
    const scores = await rerank(ai, query, pool.map((h) => h.id))
    pool.forEach((h) => (h.rerank = round(scores.get(h.id) ?? 0)))
    list = pool.sort((a, b) => b.rerank! - a.rerank!)
  }
  return list.slice(0, Math.max(o.k, 6)).map((h, i) => ({ ...h, rank: i + 1, fused: h.fused !== undefined ? round(h.fused * 1000) : undefined }))
}

const round = (x: number) => Math.round(x * 10000) / 10000
