# Decisions

**Real docs, not a toy FAQ.** The knowledge base is the public Clip Me Money site, condensed into 35 articles (kb/articles.md). I left out two sentences I had added myself while condensing ("so you can stream on the same computer", and a line saying the site doesn't mention caption translation). The second would have made one eval question trivially easy.

**The eval was written before the bot.** The 80 questions were written first. The dev/test split is a seeded shuffle, so I couldn't choose which questions were easy. I looked at the 30 test questions once, after choosing v6. I changed nothing in v6 or the rules afterwards. One baseline grade was corrected in v1's favour (below).

**No LLM judge.** Each answerable question lists the facts a correct reply must contain. A judge model would read better, but its mistakes are invisible and its scores can drift. Rules can be read and re-run.

**Grader fixes, made on the dev set before the test run and applied to all versions:**
- "Autopilot" also accepts "workflow". The reply described the feature correctly without naming it.
- A refusal in the bot's own words counts as a refusal. The plain-prompt v1 has no NO_ANSWER signal, and it was being marked as making things up when it politely declined.
- A number that appears in the question is not counted as invented.

The first fix helped v2 to v6 (v1 already named Autopilot). The other two only moved v1, and both moved it up.

**Two hand-changed grades** ([evals/overrides.json](evals/overrides.json)), both for v1:
- On the resolution question (dev), v1 said "the help articles don't specify the resolution", so the rules counted it as a refusal. It then went on to say clips export at the same resolution as the stream, which the docs never say. I marked that reply as made up.
- On "when is version 0.3 coming out" (test), v1 said "I'm not aware of a specific release date". That is a decline, but the rule doesn't know the phrase "not aware", so it was counted as answering. I found it when I read every test failure for v1 and v6 one by one. Changing the rule after seeing the test set would bend the test, so this is a written-down exception instead. It moves v1 from 25/30 to 26/30, and it doesn't touch v6.

**One grade I didn't change.** On "whats your support phone number" (test), v1 said "We don't have a support phone number". The docs don't say that either, but the rule reads "don't have" as a decline, so v1 gets the point and v6 (which pointed to the Contact page) loses it. Changing it after the test run would only help v6, so it stays as graded.

**No score cutoff.** I planned to refuse when the best reranker score was low. The data says no: an unanswerable question scored 0.98, and answerable Roman Urdu questions scored about 0. The "I don't know" decision is left to the model, which reads the articles, with code checks around it (NO_ANSWER detection, citation validation).

**Kept the reranker without claiming it helped.** On dev, versions 3 to 6 differ by one question each, which is noise at n=50. I kept the reranker because the source order it produces reads better in the UI. It adds about 0.7 s (median, dev runs: 1.5 s for v4, 2.2 s for v5).

**Fixed refusal text.** The "I don't know" message is a constant in code, never model-written, so it can't promise something the team doesn't do.

**What's stored.** The live page logs the question text, whether it was answered, the top score and the latency. No IP, no cookie, no user id. The purpose is to find gaps in the docs.
