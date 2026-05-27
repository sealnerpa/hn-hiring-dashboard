// Parse raw HN Who's Hiring posts into structured data.
// Heuristic-based. Gets most posts right, some will look weird. That's fine.

import type { HnItem } from "./hn"

export type ParsedPost = {
  id: number
  company: string
  role: string
  location: string
  remote: boolean
  tags: string[]
  applyUrl?: string
  applyEmail?: string
  rawText: string
  time: number
}

// Tech keywords to look for in post bodies. Longer/more-specific terms first
// so e.g. "Node.js" wins over a generic "node".
const TECH_TAGS = [
  "TypeScript", "JavaScript", "Node.js", "Next.js", "React", "Vue", "Svelte",
  "Angular", "Python", "Django", "Flask", "FastAPI", "Ruby", "Rails", "Go",
  "Rust", "Elixir", "Phoenix", "Java", "Kotlin", "Swift", "Scala", "Clojure",
  "Haskell", "C++", "C#", ".NET", "PHP", "Laravel", "PostgreSQL", "MySQL",
  "MongoDB", "Redis", "GraphQL", "AWS", "GCP", "Azure", "Kubernetes", "Docker",
  "Terraform", "Tailwind", "Linux", "LLM", "ML", "AI",
]

// Words that strongly indicate a chunk is a role title.
const ROLE_HINTS = [
  "engineer", "developer", "designer", "manager", "lead", "architect",
  "scientist", "researcher", "founder", "cto", "vp", "head of", "director",
  "intern", "analyst", "devops", "sre", "qa", "product", "marketing", "sales",
  "support", "roles", "hire", "hiring",
]

// Words that indicate a chunk is just an employment-type marker (not role/location).
const EMPLOYMENT_HINTS = [
  "full time", "full-time", "fulltime", "part time", "part-time", "parttime",
  "contract", "contractor", "freelance", "intern", "internship", "permanent",
  "temporary", "w2", "1099",
]

// Words/patterns suggesting a chunk is a location.
const LOCATION_HINTS = [
  "remote", "onsite", "on-site", "hybrid", "anywhere", "worldwide",
  "usa", "us", "uk", "eu", "europe", "asia",
  "bay area", "sf", "san francisco", "nyc", "new york", "london", "berlin",
  "paris", "tokyo", "singapore", "amsterdam", "dublin", "toronto", "boston",
  "seattle", "austin", "denver", "chicago", "los angeles", "la",
  "germany", "france", "spain", "italy", "canada", "australia", "india",
  "netherlands", "sweden", "norway", "finland", "denmark", "ireland",
]

const URL_RE = /https?:\/\/[^\s<>"|)]+/i
const URL_RE_GLOBAL = /https?:\/\/[^\s<>"|)]+/gi
const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.-]+/gi

// Pre-compile a regex per tech tag once at module load. Word-boundary, case-insensitive.
const TECH_TAG_REGEXES: Array<{ tag: string; re: RegExp }> = TECH_TAGS.map((tag) => {
  const escaped = tag.replace(/[.+*?^${}()|[\]\\]/g, "\\$&")
  return { tag, re: new RegExp(`\\b${escaped}\\b`, "i") }
})

// Pre-compile a single regex matching any LOCATION_HINTS word, with word boundaries.
const LOCATION_HINTS_RE = new RegExp(
  `\\b(?:${LOCATION_HINTS.map((h) => h.replace(/ /g, "\\s+")).join("|")})\\b`,
  "i",
)

// Known ATS / job-board hosts. URLs at these hosts are almost always
// specific application links, never company homepages.
const ATS_HOSTS = [
  "lever.co", "greenhouse.io", "boards.greenhouse.io", "ashbyhq.com",
  "workable.com", "smartrecruiters.com", "jobvite.com", "bamboohr.com",
  "myworkdayjobs.com", "workday.com", "applytojob.com", "recruitee.com",
  "jobs.eu.lever.co", "icims.com", "jobs.apple.com",
]

// Words in a URL that hint it's a careers / application page.
const APPLY_KEYWORDS = [
  "career", "careers", "jobs", "job", "apply", "hiring", "hire",
  "position", "positions", "opening", "openings", "recruit", "vacancies",
]

// Score a URL by how likely it's the "apply here" link (vs a generic homepage).
function applyScore(url: string): number {
  const lower = url.toLowerCase()
  let score = 0
  for (const host of ATS_HOSTS) if (lower.includes(host)) score += 10
  for (const kw of APPLY_KEYWORDS) if (lower.includes(kw)) score += 3
  // Penalise URLs that are just a domain (e.g. https://company.com/)
  const path = lower.replace(/^https?:\/\/[^/]+/, "")
  if (!path || path === "/" || path === "/en" || path === "/en-us") score -= 2
  return score
}

// Pick the best apply URL from a list. Highest score wins; ties broken by first seen.
function pickApplyUrl(urls: string[]): string | undefined {
  if (urls.length === 0) return undefined
  if (urls.length === 1) return urls[0]
  let best = urls[0]
  let bestScore = applyScore(best)
  for (const u of urls.slice(1)) {
    const s = applyScore(u)
    if (s > bestScore) {
      best = u
      bestScore = s
    }
  }
  return best
}

// Pull every URL out of a string (after entity decoding).
function findAllUrls(text: string): string[] {
  const decoded = decodeEntities(text)
  const matches = decoded.match(URL_RE_GLOBAL) ?? []
  // Strip trailing punctuation that's almost certainly not part of the URL.
  return [...new Set(matches.map((u) => u.replace(/[.,;:)\]>]+$/, "")))]
}

function findAllEmails(text: string): string[] {
  const decoded = decodeEntities(text)
  const matches = decoded.match(EMAIL_RE) ?? []
  return [...new Set(matches)]
}

function decodeEntities(s: string): string {
  return s
    .replace(/&#x27;/gi, "'")
    .replace(/&#x2F;/gi, "/")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
}

function htmlToText(html: string): string {
  // Replace <a href="X">label</a>. If label equals the URL, just keep one copy.
  const out = html
    .replace(/<p>/gi, "\n\n")
    .replace(/<a[^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/gi, (_, href, label) => {
      const decodedHref = decodeEntities(href)
      const labelTrim = decodeEntities(label).trim()
      if (!labelTrim || labelTrim === decodedHref) return decodedHref
      return `${labelTrim} (${decodedHref})`
    })
    .replace(/<[^>]+>/g, "")
  return decodeEntities(out).trim()
}

// Get just the body text (skipping the headline line).
function getBodyOnly(html: string): string {
  // Find where the body starts: first <p> or first newline.
  const pIdx = html.indexOf("<p>")
  const nlIdx = html.search(/\r?\n/)
  const candidates = [pIdx, nlIdx].filter((i) => i >= 0)
  if (!candidates.length) return ""
  return htmlToText(html.slice(Math.min(...candidates)))
}

// Extract the headline (text before first <p> or first newline) as plain text.
// Pulls out anchor URLs separately so we can dedupe them from the visible text.
function extractHeadline(html: string): { text: string; urls: string[] } {
  // The headline ends at the first <p> tag OR the first newline,
  // whichever comes first. Posts don't always use <p>.
  const pIdx = html.indexOf("<p>")
  const nlIdx = html.search(/\r?\n/)
  const candidates = [pIdx, nlIdx].filter((i) => i >= 0)
  const cutoff = candidates.length ? Math.min(...candidates) : -1
  const raw = cutoff === -1 ? html : html.slice(0, cutoff)

  const urls: string[] = []
  // Replace <a href="X">Y</a> with just Y (the link text), capture X separately.
  // If the link text is the same URL, drop it so we don't get duplicates.
  const stripped = raw.replace(
    /<a[^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/gi,
    (_, href, label) => {
      // Decode entities in the href so URLs are usable.
      urls.push(decodeEntities(href))
      // If label is essentially the URL, suppress it.
      const labelTrim = label.trim()
      if (labelTrim === href || labelTrim.startsWith("http")) return ""
      return labelTrim
    },
  )

  // Clean up empty parens/brackets left behind when anchor labels got suppressed.
  const cleaned = stripped
    .replace(/<[^>]+>/g, "")
    .replace(/\(\s*\)/g, "")
    .replace(/\[\s*\]/g, "")
    .replace(/\s+/g, " ")

  return {
    text: decodeEntities(cleaned).trim(),
    urls,
  }
}

function extractTags(text: string): string[] {
  const found: string[] = []
  for (const { tag, re } of TECH_TAG_REGEXES) {
    if (re.test(text)) found.push(tag)
  }
  return found
}

// Score how "role-like" a chunk is. Higher = more confident it's a role.
function roleScore(chunk: string): number {
  const lower = chunk.toLowerCase()
  let score = 0
  for (const h of ROLE_HINTS) if (lower.includes(h)) score += 2
  // Penalise if it's clearly an employment type, not a role.
  if (EMPLOYMENT_HINTS.some((h) => lower === h || lower.includes(h))) score -= 3
  return score
}

// Score how "location-like" a chunk is.
function locationScore(chunk: string): number {
  const lower = chunk.toLowerCase()
  let score = 0
  if (chunk.includes(",")) score += 2
  // Use a single pre-compiled regex; matchAll counts each distinct hit.
  const matches = lower.matchAll(new RegExp(LOCATION_HINTS_RE, "gi"))
  for (const _ of matches) score += 2
  // Penalise URLs and employment markers.
  if (URL_RE.test(chunk)) score -= 5
  if (EMPLOYMENT_HINTS.some((h) => lower === h)) score -= 5
  return score
}

// When the headline doesn't have a role, mine the body for role-like phrases.
// Looks for paragraphs that start with "<Capitalized phrase> - ..." or ": ..."
// where the phrase contains a role hint. Returns up to N comma-joined matches.
function extractRoleFromBody(body: string, max = 3): string {
  const paragraphs = body
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
  // Use a Set for O(1) dedupe checks instead of Array.includes.
  const seen = new Set<string>()
  const found: string[] = []

  for (const p of paragraphs) {
    // Capture the start of paragraph up to first " - ", " — ", or ":"
    const m = p.match(/^([A-Z][^\n.]{2,70}?)\s+[-—:]\s/)
    if (!m) continue
    const candidate = m[1].trim()
    if (roleScore(candidate) > 0 && !seen.has(candidate)) {
      seen.add(candidate)
      found.push(candidate)
      if (found.length >= max) break
    }
  }

  return found.join(", ")
}

function isEmploymentMarker(chunk: string): boolean {
  const lower = chunk.toLowerCase().trim()
  return EMPLOYMENT_HINTS.some((h) => lower === h || lower === h.replace(/-/g, " "))
}

function parsePost(item: HnItem): ParsedPost | null {
  if (!item.text) return null

  const { text: headline, urls: headlineUrls } = extractHeadline(item.text)
  // Use body-only (skipping the headline) so the expanded view doesn't repeat info.
  const body = getBodyOnly(item.text) || htmlToText(item.text)

  // Split headline on pipes. If no pipes, try " - " or " — " as a fallback.
  let chunks = headline.split("|").map((c) => c.trim()).filter(Boolean)
  if (chunks.length === 1) {
    chunks = headline.split(/\s+[-—]\s+/).map((c) => c.trim()).filter(Boolean)
  }
  if (chunks.length === 0) return null

  // Detect inverted convention: some posters put role first, company second.
  // If chunk[0] reads like a role and chunk[1] doesn't, swap them.
  if (
    chunks.length >= 2 &&
    roleScore(chunks[0]) > 0 &&
    roleScore(chunks[1]) <= 0
  ) {
    ;[chunks[0], chunks[1]] = [chunks[1], chunks[0]]
  }

  // First chunk is always company. Strip any leftover URL from it.
  let company = chunks[0].replace(URL_RE, "").trim()
  // If the company chunk is too long, it's probably a non-conventional headline.
  // Truncate to first sentence-ish.
  if (company.length > 80) company = company.split(/[.,]/)[0].trim()

  const rest = chunks.slice(1)

  // Detect remote flag from anywhere.
  const remote = rest.some((c) => /\bremote\b/i.test(c)) ||
                 /\bremote\b/i.test(headline)

  // Collect ALL URLs from the whole post (headline + body) and pick the best
  // candidate for the Apply CTA. Scored by ATS host and apply-keyword hints,
  // so a careers/lever/greenhouse link beats a generic homepage.
  const allUrls = [
    ...headlineUrls,
    ...findAllUrls(item.text),
  ]
  const applyUrl = pickApplyUrl([...new Set(allUrls)])

  // If no URL at all, look for an email address to use as fallback CTA.
  const emails = findAllEmails(item.text)
  const applyEmail = emails[0]

  // Build candidates: chunks that aren't pure URL or pure employment marker.
  const candidates = rest.filter(
    (c) => !URL_RE.test(c) || c.replace(URL_RE, "").trim().length > 0,
  )

  // Score every candidate for role-ness and location-ness, then pick winners.
  type Scored = { chunk: string; role: number; loc: number }
  const scored: Scored[] = candidates.map((c) => ({
    chunk: c,
    role: roleScore(c),
    loc: locationScore(c),
  }))

  // Best role: highest role score (must be positive). O(n) single pass.
  let bestRole: typeof scored[number] | undefined
  for (const s of scored) {
    if (s.role <= 0) continue
    if (!bestRole || s.role > bestRole.role) bestRole = s
  }

  // Best location: highest location score (must be positive) and not the chunk we picked for role.
  let bestLoc: typeof scored[number] | undefined
  for (const s of scored) {
    if (s.loc <= 0 || s.chunk === bestRole?.chunk) continue
    if (!bestLoc || s.loc > bestLoc.loc) bestLoc = s
  }

  let role = bestRole?.chunk ?? ""
  let location = bestLoc?.chunk ?? ""

  // Fallbacks if scoring found nothing:
  // - role: first non-employment, non-URL, non-location-y chunk
  // - location: any leftover chunk
  if (!role) {
    role = candidates.find(
      (c) =>
        !isEmploymentMarker(c) &&
        c !== location &&
        locationScore(c) <= 0,
    ) ?? ""
  }
  if (!location) {
    location = candidates.find(
      (c) => !isEmploymentMarker(c) && c !== role && !URL_RE.test(c),
    ) ?? ""
  }

  // Last resort for role: mine the body. Works for posts that list multiple
  // roles in the body like "Founding AI Engineer - ..." \n "New Venture Lead - ..."
  if (!role) {
    role = extractRoleFromBody(body)
  }

  // Safety cap. If any field is implausibly long, the parser made a mistake.
  // Drop the field rather than render a wall of text.
  const cap = (s: string, max: number) => (s.length > max ? "" : s)

  return {
    id: item.id,
    company: cap(company, 80) || "Unknown",
    role: cap(role, 120) || "—",
    location: cap(location, 100) || "—",
    remote,
    tags: extractTags(body),
    applyUrl,
    applyEmail,
    rawText: body,
    time: item.time ?? 0,
  }
}

// Roles too vague to be useful for a recruiter.
const VAGUE_ROLES = [
  "multiple roles", "various roles", "several roles", "many roles",
  "multiple positions", "various positions", "several positions",
  "multiple", "various", "several", "all", "open positions",
]

function isUsefulRole(role: string): boolean {
  if (!role || role === "—") return false
  const lower = role.toLowerCase().trim()
  return !VAGUE_ROLES.some((v) => lower === v || lower.startsWith(v + " "))
}

export function parsePosts(items: HnItem[]): ParsedPost[] {
  return items
    .map(parsePost)
    .filter((p): p is ParsedPost => p !== null)
    .filter((p) => isUsefulRole(p.role))
}
