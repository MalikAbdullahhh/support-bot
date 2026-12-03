# Grounded: a support bot that says "I don't know"

**Live:** https://supportbot.abdullahmalik.work

A support bot that answers from a set of help articles, cites the article behind every answer, and declines when the articles don't cover the question. The demo runs on the 35 public help articles of [Clip Me Money](https://clipmemoney.fluxwright.co), a desktop app I built. The repo also includes the 80-question eval that measures whether it actually does that.

## Results

30 held-out questions, run once against the live Worker after all tuning was done on a separate 50:

| | Handled right | Wrong answers | Answered when it should have declined |
|---|---|---|---|
| v1: embeddings + a plain prompt | 26/30 (87%) | 1 | 3 of 9 |
| v6: what runs live | 29/30 (97%) | 0 | 1 of 9 |

The one v6 miss: asked for a support phone number, it pointed to the Contact page instead of saying it doesn't know. It didn't invent a number, but by the rules it should have declined, so it counts as a miss.

The checks I'd run on any AI feature, with these numbers, are at [supportbot.abdullahmalik.work/evals](https://supportbot.abdullahmalik.work/evals). Every version on the dev set, with retrieval and latency numbers, is in [results/SUMMARY.md](results/SUMMARY.md). Every reply from every run is in [results/runs/](results/runs/).

## How it answers

1. **Search.** BM25 keyword search plus bge-m3 embeddings, merged with reciprocal rank fusion, then `bge-reranker-base` re-orders the top 8.
2. **Decide.** Llama 3.3 70B reads the top 4 articles. If they don't clearly answer the question (or it's off-topic, or someone asks it to change its rules), it must reply exactly `NO_ANSWER`, and the customer gets a fixed "I don't know" message with a link to a human.
3. **Cite.** Citations are checked in code. Only numbers that point at an article the model was given are kept. A reply with no valid citation is replaced with "I don't know".

The code is in [src/answer.ts](src/answer.ts) (the six versions are in `PIPELINES`) and [src/search.ts](src/search.ts).

### What didn't work: a score cutoff

The usual advice is to refuse when the search score is low. On these 80 questions, the reranker gave "is Clip Me Money open source?" (not in the docs) 0.98, while two Roman Urdu questions the docs do answer got 0.0000 and 0.0002. No cutoff separates the two groups. The page has a slider that shows this on the real data.

## The eval

- [evals/golden.json](evals/golden.json): 80 questions, written before tuning. 56 are answered by the docs, and each lists the facts a correct reply must contain. 24 are not: plausible-but-undocumented questions, off-topic questions and prompt attacks. Several are misspelled or in Roman Urdu, like real support messages.
- The 50/30 dev/test split comes from a seeded shuffle ([scripts/make-golden.mjs](scripts/make-golden.mjs)).
- Grading is plain rules ([scripts/grade.mjs](scripts/grade.mjs)), with no LLM judge:
  - an answer must contain the required facts;
  - an answer must not contain any number that isn't in the articles it read;
  - an unanswerable question must be declined.
- Two grades were changed by hand after reading the replies, both for v1. They're listed with the reasons in [evals/overrides.json](evals/overrides.json). One was found after the test run and goes in v1's favour.

```bash
npm install
wrangler d1 execute support-bot --local --file schema.sql
printf 'DEV=1\nEVAL_KEY=any-secret\n' > .dev.vars
wrangler dev --port 8790
node scripts/build-kb.mjs --embed http://localhost:8790   # parse kb/articles.md and embed it
node scripts/eval.mjs --split dev --pipelines v1,v6        # writes results/runs/
node scripts/regrade.mjs                                   # re-score saved runs after a rule change
node scripts/publish-results.mjs                           # public/eval.json + results/SUMMARY.md
```

## Stack

Cloudflare Workers, Workers AI (Llama 3.3 70B fp8-fast, bge-m3, bge-base-en-v1.5, bge-reranker-base) and D1 for the daily cap and the question log. The front end is plain HTML, CSS and JS, with [Motion](https://motion.dev) for animation.

The live page logs each question, whether it was answered and how long it took: no IP, no cookies. Limits: 10 questions a minute per visitor, and a daily cap.

## Decisions

See [DECISIONS.md](DECISIONS.md).

## License

MIT
