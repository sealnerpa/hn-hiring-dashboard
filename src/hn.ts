// Hacker News API client.
// Uses HN's Algolia search index for bulk fetch (one request for all comments
// under a story), instead of HN's Firebase API (one request per item).
// Algolia docs: https://hn.algolia.com/api

const ALGOLIA = "https://hn.algolia.com/api/v1"

// Hardcoded fallback if Algolia lookup fails.
export const WHO_IS_HIRING_ID = 47975571

// Fetch the latest "Who's Hiring?" thread ID from Algolia by searching for
// stories posted by user `whoishiring` and picking the most recent one whose
// title matches "Who is hiring?". Returns the fallback if the lookup fails.
export async function fetchLatestWhoIsHiringId(): Promise<number> {
  try {
    const url = `${ALGOLIA}/search_by_date?tags=story,author_whoishiring&hitsPerPage=10`
    const res = await fetch(url)
    if (!res.ok) return WHO_IS_HIRING_ID
    const data: { hits: Array<{ objectID: string; title: string }> } =
      await res.json()
    const match = data.hits.find((h) => /who is hiring\?/i.test(h.title))
    return match ? Number(match.objectID) : WHO_IS_HIRING_ID
  } catch {
    return WHO_IS_HIRING_ID
  }
}

// Shape of one comment as Algolia returns it.
// Algolia uses different field names than the Firebase API.
type AlgoliaHit = {
  objectID: string
  author: string
  comment_text?: string
  created_at_i: number
  parent_id: number
  story_id: number
}

// Our normalised shape, matching what we used to get from Firebase.
export type HnItem = {
  id: number
  by?: string
  time?: number
  text?: string
}

// Fetch all top-level hiring posts under the Who's Hiring story in one request.
// Algolia returns up to 1000 hits per page, which covers every Who's Hiring thread
// we've seen. If a thread ever exceeds 1000, add pagination.
export async function fetchHiringPosts(threadId: number): Promise<HnItem[]> {
  const url = `${ALGOLIA}/search?tags=comment,story_${threadId}&hitsPerPage=1000`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Algolia request failed: ${res.status}`)
  const data: { hits: AlgoliaHit[] } = await res.json()

  // Keep only TOP-LEVEL comments (direct replies to the story).
  // Algolia returns nested replies too, which we don't want.
  const topLevel = data.hits.filter(
    (h) => h.parent_id === threadId && !!h.comment_text,
  )

  // Normalise to our HnItem shape.
  return topLevel.map((h) => ({
    id: Number(h.objectID),
    by: h.author,
    time: h.created_at_i,
    text: h.comment_text,
  }))
}
