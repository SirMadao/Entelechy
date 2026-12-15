# Throwaway prototypes for R9 Academy

For [research/R9-academy.md](../../research/R9-academy.md). Throwaway ([D-024](../../DECISIONS.md)): never part of Entelechy, and the choice of JavaScript here chooses nothing for the real app. It was picked because the same code runs in a browser page and from the command line.

| File | What it is |
|---|---|
| `topics-aqa-7357.js` | AQA A-level Maths (7357) content codes with short paraphrased titles, and which sections each paper can examine |
| `ranking.js` | The weak-topic ranking exactly as described in R9 |
| `examples.test.js` | Checks R9's worked examples: `node examples.test.js` |
| `paper-logger.src.html` | The timing page: set up a paper, enter marks, both timed |
| `build.js` | `node build.js` inlines the two scripts into `paper-logger.html`, one self-contained page |
| `paper-logger.html` | Built page. Open it in a browser on the PC. Data stays in that browser only |

The timing page is also published as a private claude.ai page for Dan (link in the project thread).
