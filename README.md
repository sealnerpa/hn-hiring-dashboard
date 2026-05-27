# Vibe Coder Demo: HN Hiring Dashboard

The 60-90 minute vibe-code sample for the Halo (or whoever it is) vibe-coder job application. Builds a small dashboard that pulls live hiring posts from HackerNews "Who's Hiring?" and renders them in a way that's actually useful to a recruiting agency.

## Why this one

Free. No LLM API calls, no OAuth, no paid services. Pulls from HN's public Firebase API. Deploys to Vercel free tier. Shows frontend taste + product thinking + Claude Code workflow in one shot, which is exactly what the JD is screening for.

## What to build

A single-page dashboard at the deployed URL. Three sections:

1. **Top of page:** "Who's Hiring on HN this month" headline, total post count, last-updated timestamp.
2. **Filters bar:** location (remote / city), tech tag (Python / TS / Go / etc.), company name search.
3. **Posts grid:** card per hiring post showing company name, role title, location, remote y/n, tech tags pulled from the post body. Click expands to full post text.
4. **Side panel (optional if time):** top 10 companies by post count this month, top 10 tech tags by frequency.

## Tech stack

- React + Vite + TypeScript (matches their stack: Next.js / React / Vercel in the JD)
- Tailwind CSS for styling
- Deployed to Vercel free tier
- No backend needed — direct fetch to HN Firebase API client-side

## API: HackerNews Firebase

Base URL: `https://hacker-news.firebaseio.com/v0/`

Endpoints used:
- `item/<id>.json` — get a single post by ID
- Find the latest "Who's Hiring?" thread ID by searching HN or hardcoding (whoishiring user posts these monthly: https://news.ycombinator.com/submitted?id=whoishiring)
- The Who's Hiring thread `kids` array has all the top-level hiring comments. Fetch each one's `item/<kid_id>.json` to get the post body.

Parse the body for company / role / location / tech tags using simple regex (HN Who's Hiring posts have a loose convention: line 1 is usually "Company | Role | Location | Remote y/n").

## Quick start

Open this folder in Claude Code, then prompt something like:

> Scaffold a React + Vite + TypeScript + Tailwind project in this folder. Fetch the latest HN Who's Hiring thread (start with hardcoded thread ID 38099086 as placeholder, we'll find the current one). Parse each kid post into structured data (company, role, location, remote, tech tags). Render a filter bar + grid of post cards. Make it look clean, not 2014 admin panel.

Let Claude Code do the scaffold + first pass. Iterate on the styling and parsing logic.

## 90-minute build sequence

- **0-15 min:** Scaffold project, get HN API fetch working, console.log raw data
- **15-40 min:** Parse posts into structured data, render basic grid
- **40-65 min:** Add filters (location, tech, search), wire up state
- **65-80 min:** Styling pass (Tailwind, clean cards, decent typography, dark or light pick one)
- **80-90 min:** Deploy to Vercel, get the live URL, record 2-min Loom

## What to send back to them

Per the JD:
- Live deployed URL
- 2-minute Loom walkthrough showing the dashboard working, brief explanation of the build, what was AI-assisted vs hand-written, what you'd iterate on next
- Optional: link to the GitHub repo (push it to github.com/paulambros/vibe-coder-demo or similar)

Send the messy version. The JD literally says "Don't polish it. Send us the messy version."

## Loom script (2 mins)

1. What this is (10 sec): "Vibe-code sample for [company]. Pulls HN Who's Hiring data and renders it for a recruiting team."
2. Live demo (60 sec): show filters working, click into a post, show the parsing
3. How it was built (30 sec): Claude Code scaffolded it, you iterated on the parsing logic and styling, X hours total
4. What you'd do next (20 sec): better tech tag extraction (maybe a tiny Claude API call to classify), historical trend across months, export filtered results to CSV

## Notes

- The JD calls out "good taste — UI doesn't need to win awards, but it shouldn't look like a 2014 admin panel." Don't go full editorial like your portfolio, but pick a clean typography + spacing + one accent color. Something like Linear or Vercel's docs aesthetic is the right reference.
- Keep the repo readable. CLAUDE.md is a bonus they explicitly mentioned in their Pax-style JD (different role but same vibe — they value AI-navigation-friendly code structure).
- If 90 minutes runs out before the side panel (top companies / top tags), ship without it. Half-done is better than 4-hour polish.
