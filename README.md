# HN Hiring Dashboard

A live, filterable view of the current Hacker News "Who is hiring?" thread, parsed into structured data a recruiter can actually skim.

**Live:** https://hn-hiring-dashboard.vercel.app

![Built with React 19, TypeScript, Vite, Tailwind v4](https://img.shields.io/badge/stack-React%2019%20%C2%B7%20TS%20%C2%B7%20Vite%20%C2%B7%20Tailwind%20v4-2e7d6a)

---

## What it does

The HN "Who is hiring?" thread runs the first of every month and collects ~300-600 hiring posts in a single flat comment list. The thread is useful but unsearchable: there are no filters, no search, no sort, and every post is plain text with a loose pipe-separated convention that nobody follows consistently.

This dashboard fixes that. It:

1. Auto-finds the current month's thread via the HN search API.
2. Pulls every top-level hiring post in a single request.
3. Parses each post into structured data: **company, role, location, remote y/n, tech tags, apply link, contact email**.
4. Renders a filterable grid with full-text search, tech-stack filter, location filter, remote-only toggle, dark mode, and pagination.

Click any card to expand the full post body with a one-tap **Apply** button that points at the actual application URL (not just the company homepage) when one exists in the post.

## Why this matters as a sample

The hard parts here are not the framework. They're:

- **Parsing freeform text reliably.** No two posts follow the same format. The parser uses a scoring approach over heuristics, falls back gracefully, and never inserts hallucinated data.
- **Picking the right network strategy.** A naive implementation (one request per comment) is hundreds of requests and 5-15 seconds. The right one is a single request to a search index.
- **Designing the data layer to be replaceable.** The fetch layer is isolated from the UI. Swapping HN's Firebase API for Algolia changed one file and zero call sites.
- **Building UX polish on top of working logic.** Search debouncing, page reset on filter change, keyboard shortcuts, accessible label association, theming, click-to-expand without breaking text selection.

---

## Architecture

```
src/
├── hn.ts              ← HN/Algolia API client. Knows nothing about UI.
├── parse.ts           ← Pure heuristic parser. Turns raw HN HTML into ParsedPost objects.
├── App.tsx            ← Top-level state, filters, pagination, theming.
├── components/
│   ├── FilterBar.tsx  ← Search, company, location, tech-tag, remote toggle.
│   └── PostCard.tsx   ← One hiring post, click-to-expand with apply CTA.
└── index.css          ← Theme tokens (CSS variables) for light + dark mode.
```

### Data flow

```
HN Algolia search ─→ fetchHiringPosts() ─→ HnItem[]
                                              │
                                              ▼
                                         parsePosts()
                                              │
                                              ▼
                                       ParsedPost[]
                                              │
                                              ▼
              ┌────────── App state ──────────┤
              │                               │
              ▼                               ▼
       filter + sort                   availableTags
              │                        (derived for dropdown)
              ▼
      paginate + render
```

State is owned at the top, filters are passed down, the filtered/sorted/paginated view is recomputed via `useMemo` per change. Search input is throttled via `useDeferredValue` so typing stays snappy with 300+ posts in memory.

---

## Engineering decisions

### 1. Algolia, not Firebase

HN exposes two public APIs. Firebase serves one item per request and has no bulk endpoint. With ~330 valid hiring posts in a thread, that's 330 round-trips. Browsers cap concurrent connections at ~6 per origin, so they queue. End-to-end: 5-15 seconds, depending on network.

Algolia indexes the same data and supports filter queries. One request returns up to 1000 hits.

```ts
const url = `${ALGOLIA}/search?tags=comment,story_${threadId}&hitsPerPage=1000`
```

Sub-second load, every time. The `tags=comment,story_${id}` filter returns everything under the thread; a follow-up filter on `parent_id === threadId` keeps only top-level hiring posts (excluding replies).

The Firebase shape and Algolia shape are different. The boundary is one `.map()` call that normalises Algolia hits to the project's internal `HnItem` type. The rest of the app doesn't care which source we use.

### 2. Parser: scoring, not greedy classification

The first attempt at parsing was greedy: walk pipe-separated chunks left to right, classify each into the first matching bucket (URL / role / location / remote-flag / employment-type), assign company to chunk 0, drop anything left over.

This breaks immediately. Consider:

```
Apple | Sr. DevOps Engineer | Bay Area | Onsite
```

Bay Area has no comma and isn't in any naive city list. The greedy parser assigns "Onsite" to location because it matches `onsite`. The actual location is silently lost.

The fix is to **score every chunk against every category**, then assign each bucket the chunk with the highest score for that bucket:

```ts
const scored = candidates.map(c => ({
  chunk: c,
  role: roleScore(c),
  loc: locationScore(c),
}))

// Pick highest-scoring chunk for role
let bestRole: typeof scored[number] | undefined
for (const s of scored) {
  if (s.role <= 0) continue
  if (!bestRole || s.role > bestRole.role) bestRole = s
}
```

Bay Area now wins location because it's in an expanded geo keyword list. Onsite still scores for location but loses to a more specific match. Employment-type markers like "Full-time" score *negative* for both role and location, so they never accidentally win a slot.

### 3. Falling back honestly

When the headline carries no role information (e.g. "Simple Ventures | Toronto, Canada | ONSITE | Full-time"), the parser tries one last move: it scans the body for **paragraph-leading phrases** that look like role titles:

```
Founding AI Engineer - the technical backbone...
New Venture Lead (0→1) - you'll operate like a founder...
```

It captures phrases at paragraph starts, up to the first " - ", " — ", or ":", that contain a role keyword. Up to three roles are joined.

When nothing identifies a role, the field displays "—". The dashboard would rather show its uncertainty than fabricate.

### 4. Picking the right Apply URL

A naive implementation uses whatever URL appears first in the post. That's almost always the company homepage (`https://acme.com/`), not the application page.

The Apply CTA scores every URL in the post:

- **+10** if the hostname is a known ATS (Lever, Greenhouse, Ashby, Workable, Smartrecruiters, Workday, etc.)
- **+3** for each apply-related keyword in the URL (`careers`, `jobs`, `apply`, `hiring`, `position`)
- **-2** if the URL is a bare domain (no path, or path is just `/en`)

The highest-scoring URL wins. If no URL exists, the CTA falls back to a `mailto:` for the first email found in the post.

### 5. Auto-detecting the monthly thread

The thread ID changes on the first of every month. Hardcoding it means the app silently breaks once a month.

The app queries Algolia for the latest stories by user `whoishiring` and picks the most recent one whose title matches the "Who is hiring?" pattern:

```ts
const url = `${ALGOLIA}/search_by_date?tags=story,author_whoishiring&hitsPerPage=10`
const match = data.hits.find(h => /who is hiring\?/i.test(h.title))
return match ? Number(match.objectID) : WHO_IS_HIRING_ID
```

A hardcoded fallback covers the rare case of API failure. No monthly maintenance.

### 6. Theming via CSS variables

Dark mode is implemented as a `data-theme` attribute on `<html>`. All themed colors come from CSS variables defined per theme:

```css
:root[data-theme="light"] { --c-bg: #fbf8ee; --c-text: #5a4530; ... }
:root[data-theme="dark"]  { --c-bg: #142222; --c-text: #d9cba0; ... }
```

Components reference variables (`text-[var(--c-text)]`), so no per-component theme branching. The theme preference is persisted to localStorage.

### 7. Stacking context for the dropdown

The Select component's dropdown sat at z-index 100, which lost to cards in the grid below. The cards have a `hover:-translate-y-0.5` for lift, and CSS transforms create new stacking contexts. So whichever card was hovered would briefly cover the dropdown, flickering as the cursor moved.

The fix wraps the filter bar in a `position: relative; z-index: 50` container and the grid in `z-0`. The entire filter area now sits in a stacking context above the entire grid, so card hover transforms can't compete.

---

## Performance notes

- All posts loaded in one HTTP request (Algolia, max 1000 hits).
- Filter recomputation is memoised, deferred for the search input via `useDeferredValue`.
- Tech-tag regexes are pre-compiled at module load, not in the hot path.
- Location-keyword matching uses a single pre-compiled alternation regex, not N word-boundary regexes per call.
- Best-role and best-location are chosen via O(n) single passes instead of `[...arr].sort()[0]`.

The bundle is large (~10MB of woff2 fonts shipped by the UI library). For a production app I'd code-split or strip the unused locale fonts. For this sample, deploy time and TTI are both fine.

---

## What was AI-assisted

The JD asked for honesty here.

- **Scaffolded with Claude Code** (`npm create vite`, project structure, initial component skeletons).
- **Parser heuristics** were iterated together. I described the bugs I saw in real posts ("Bay Area is missing", "URLs are doubling up", "the body is bleeding into the role field"), and the assistant proposed fixes, which I tested visually against the live dataset. About 6 iterations.
- **UI library integration.** I picked the `animal-island-ui` library; Claude wired up the components and dealt with a real CSS stacking-context bug we hit.
- **React Doctor pass.** Static-analysis tool flagged 20 issues at 92/100. We triaged together and fixed the meaningful ones (regex hoisting, Set lookups, useEffect refactors, a11y label association), skipping pure-style preferences. Final score: 96/100.

What I did myself: defined the product, made every visual judgment call, chose the data API (Algolia over Firebase), called out parser bugs as I spotted them in real data, set the styling direction, decided which features were worth building vs skipping.

---

## Run locally

```bash
git clone https://github.com/sealnerpa/hn-hiring-dashboard
cd hn-hiring-dashboard
npm install
npm run dev
```

Open http://localhost:5173.

```bash
npm run build       # production build → dist/
npm run preview     # serve the build locally
npm run lint        # eslint pass
```

---

## What I'd add next

- **CSV export** of filtered results. Recruiting workflows live in spreadsheets.
- **Historical view.** Algolia indexes past months. Trends across months (most-mentioned tech, hiring volume) is the obvious next chart.
- **Better tag extraction.** Current regex-based tagging misses tech that's not in the static list. A single Claude API call per post (cached) would classify any stack cleanly. Skipped for this sample because the brief said no paid APIs.
- **URL state.** Filters in the query string so a filtered view is shareable.
- **Comment threads.** Some posts have useful follow-ups (salary clarifications, recruiter responses) that aren't visible from the headline.

---

## License

MIT.
