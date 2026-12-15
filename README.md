# PolyLens: Multilingual RAG

Ask questions about Spanish and French videos, PDFs and images, and get answers in **English** with clickable citations: a video timestamp, a PDF page or the source image.

**Live demo:** https://polylens-multilingual-rag.vercel.app/
**Quality dashboard:https://polylens-multilingual-rag.vercel.app//quality

## What it does

- **Add sources:** a public YouTube link (the link only, nothing is downloaded), a video uploaded from your device, PDFs and images.
- **Ask in English, Spanish or French.** The source can be in Spanish or French. Answers are always in English.
- **Clickable citations:** a video citation jumps the player to that moment, a PDF citation names the page, and an image citation shows the image.
- **Reads the whole video:** speech and on-screen text such as slides.
- **Ask everything:** one question searches across all saved videos, PDFs and images.
- **Self-checking answers:** every claim in an answer is checked against the retrieved sources. Unsupported claims trigger a new search and a rewritten answer, up to 3 attempts. The app shows whether the answer passed.
- **Quality dashboard:** accuracy, speed and cost from an automated benchmark, at `/quality`.

## How it works

1. **Ingest.** Gemini reads a YouTube link directly, or an uploaded file through the Files API. It returns time-stamped segments, each with the original speech, on-screen text and an English version. PDFs and images are read per page and per image the same way.
2. **Embed.** Each segment, page and image description is embedded with `gemini-embedding-001` (768 dimensions) and stored in Postgres with pgvector, using an HNSW cosine index. One multilingual embedding model is used, so a Spanish question finds French or Spanish content without a translation step.
3. **Retrieve.** The question is embedded as a query. The top matches from videos, PDFs and images are merged.
4. **Answer.** Gemini answers in English using numbered sources (S1, S2, ...) and cites them by number.
5. **Verify.** A strict checker (temperature 0) splits the answer into claims and marks each as supported or not. Unsupported claims are used for a second search. This repeats up to 3 times.

## Benchmark

An automated benchmark runs the real pipeline on 60 questions: 20 saved sources, each asked in English, Spanish and French.

| Metric | Result |
|---|---|
| Right source found at rank 1 | about 95% |
| Right source found in top 3 | 100% |
| Right source cited in the answer | 100% |
| Answer judged correct | 100% |
| Passed the self-check | 100% |
| Median response time (search, answer, verify) | about 7 s |
| Estimated cost | about $1.40 per 1,000 questions (chat model tokens only, paid-tier prices) |

Results by language and source type are on the dashboard (`/quality`) and in `eval/results.json`. Spanish, French and English scored within 1 point of each other.

Re-run it with:

```bash
npx tsx --env-file=.env.local scripts/eval-generate.ts   # writes eval/questions.json
npx tsx --env-file=.env.local scripts/eval-run.ts        # writes eval/results.json
```

## Limitations

- **The benchmark is easy and automated.** Gemini wrote the questions from the same sources, and Gemini judges the answers. It shows the system is consistent across languages, but it is not a human-labelled test, and 100% answer correctness should not be read as the real-world accuracy. 48 of the 60 questions come from video segments.
- **PDF pages are harder to rank.** The right PDF page was found at rank 1 in 66.7% of PDF questions (9 questions). Neighbouring pages of one PDF are very similar.
- **The verifier can miss errors.** In one manual test it passed a misspelled name ("Minous" instead of "Minou").
- **Live demo limits.** Vercel accepts request bodies of about 4.5 MB, so large PDFs and video uploads do not work on the hosted version. They work locally. Uploaded videos are not stored, so they cannot be replayed from "Ask everything".
- **Rate limits.** The demo runs on a free-tier Gemini key, so it can return a quota error under heavy use.

## Tech stack

Next.js (App Router, TypeScript), Gemini API (`@google/genai`), Zod, Postgres with pgvector on Neon, deployed on Vercel. No UI framework. The hero uses a WebGL shader.

## Run it locally

```bash
git clone https://github.com/stoicflame7/polylens-multilingual-rag
cd polylens-multilingual-rag
npm install
```

Create `.env.local`:

```
GEMINI_API_KEY=your key
GEMINI_MODEL=a Gemini chat model name you have access to
EMBED_MODEL=gemini-embedding-001
DATABASE_URL=your Postgres connection string (with the pgvector extension)
```

Create the tables with the scripts in `scripts/` (`migrate.mjs`, then `add-detail.mjs`, `add-pdf.mjs`, `add-images.mjs`):

```bash
node --env-file=.env.local scripts/migrate.mjs
```

Then:

```bash
npm run dev
```

## Project layout

```
app/                 pages and API routes (summarize, upload-*, ask, search)
components/          hero and shader background
lib/                 gemini, embeddings, retrieval, verification, pipeline
scripts/             migrations and the benchmark
eval/                benchmark questions and results
```

## What I would do next

- Store uploaded videos (object storage) so they can be replayed from search results
- A human-labelled test set, plus questions whose answer is not in the sources
- Reranking, to improve PDF page ranking