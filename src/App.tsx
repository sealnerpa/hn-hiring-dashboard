import {
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from "react"
import { Button, Footer, Time, Typewriter } from "animal-island-ui"
import {
  fetchHiringPosts,
  fetchLatestWhoIsHiringId,
  WHO_IS_HIRING_ID,
} from "./hn"
import { parsePosts, type ParsedPost } from "./parse"
import { PostCard } from "./components/PostCard"
import { FilterBar, SEARCH_INPUT_ID, type Filters } from "./components/FilterBar"

const EMPTY_FILTERS: Filters = {
  search: "",
  company: "",
  location: "",
  tag: "",
  remoteOnly: false,
}

const PAGE_SIZE = 60

type Theme = "light" | "dark"

function App() {
  const [posts, setPosts] = useState<ParsedPost[]>([])
  const [loading, setLoading] = useState(true)
  const [fetchedAt, setFetchedAt] = useState<Date | null>(null)
  const [threadId, setThreadId] = useState<number>(WHO_IS_HIRING_ID)
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS)
  const [page, setPage] = useState(1)
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem("theme") as Theme | null
    return saved ?? "light"
  })

  // Defer the search value so 300-card re-filtering doesn't lag keystrokes.
  const deferredSearch = useDeferredValue(filters.search)


  // Persist theme + apply attribute to <html> so CSS can react.
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem("theme", theme)
  }, [theme])

  // Auto-find the latest Who's Hiring thread, then fetch its posts.
  useEffect(() => {
    fetchLatestWhoIsHiringId().then((id) => {
      setThreadId(id)
      return fetchHiringPosts(id)
    }).then((items) => {
      const parsed = parsePosts(items).sort((a, b) => b.time - a.time)
      setPosts(parsed)
      setFetchedAt(new Date())
      setLoading(false)
    })
  }, [])

  // "/" focuses search. Ignore when already typing in an input.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/") return
      const target = e.target as HTMLElement
      const isTyping =
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable
      if (isTyping) return
      const el = document.getElementById(SEARCH_INPUT_ID) as HTMLInputElement | null
      if (!el) return
      e.preventDefault()
      el.focus()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  // Wrap setFilters so the page reset is co-located with the filter change
  // (avoids a derived-state useEffect).
  const updateFilters = (next: Filters) => {
    setFilters(next)
    setPage(1)
  }
  const resetFilters = () => {
    setFilters(EMPTY_FILTERS)
    setPage(1)
  }

  const availableTags = useMemo(() => {
    const counts = new Map<string, number>()
    for (const p of posts) {
      for (const tag of p.tags) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1)
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([tag]) => tag)
  }, [posts])

  const filteredPosts = useMemo(() => {
    const search = deferredSearch.toLowerCase().trim()
    const company = filters.company.toLowerCase().trim()
    const location = filters.location.toLowerCase().trim()

    return posts.filter((p) => {
      if (company && !p.company.toLowerCase().includes(company)) return false
      if (location && !p.location.toLowerCase().includes(location)) return false
      if (filters.tag && !p.tags.includes(filters.tag)) return false
      if (filters.remoteOnly && !p.remote) return false
      if (search) {
        const haystack = (
          p.company +
          " " +
          p.role +
          " " +
          p.location +
          " " +
          p.rawText +
          " " +
          p.tags.join(" ")
        ).toLowerCase()
        if (!haystack.includes(search)) return false
      }
      return true
    })
  }, [posts, filters.company, filters.location, filters.tag, filters.remoteOnly, deferredSearch])

  const totalPages = Math.max(1, Math.ceil(filteredPosts.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageStart = (currentPage - 1) * PAGE_SIZE
  const pagedPosts = filteredPosts.slice(pageStart, pageStart + PAGE_SIZE)

  return (
    <div className="min-h-screen">
      <div className="mx-auto max-w-7xl px-6 py-10">
        <header className="relative">
          <div className="flex flex-wrap items-end justify-between gap-6 border-b-2 border-dashed border-[var(--c-border)] pb-6">
            <div>
              <h1
                className="font-semibold leading-tight tracking-tight text-[var(--c-heading)]"
                style={{ fontSize: "2.5rem", letterSpacing: "-0.02em" }}
              >
                Who's Hiring on HN
              </h1>
              <p className="mt-1 max-w-2xl text-sm text-[var(--c-text)]">
                Live Hacker News "Who is hiring?" posts, parsed into something
                you can actually skim.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <Time />
              <button
                type="button"
                onClick={() => setTheme(theme === "light" ? "dark" : "light")}
                aria-label="Toggle theme"
                className="shrink-0 rounded-full border border-[var(--c-border)] bg-[var(--c-surface)] px-3 py-1.5 text-xs font-medium text-[var(--c-text)] transition hover:bg-[var(--c-surface-hover)]"
              >
                {theme === "light" ? "🌙 night" : "☀️ day"}
              </button>
              <a
                href={`https://news.ycombinator.com/item?id=${threadId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 rounded-full border border-[var(--c-border)] bg-[var(--c-surface)] px-3 py-1.5 text-xs font-medium text-[var(--c-text)] transition hover:bg-[var(--c-surface-hover)]"
              >
                source ↗
              </a>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-xs text-[var(--c-muted)]">
            <span className="font-semibold text-[var(--c-accent)]">
              {loading
                ? "loading…"
                : filteredPosts.length === posts.length
                  ? `${posts.length} posts`
                  : `${filteredPosts.length} of ${posts.length} posts`}
            </span>
            {fetchedAt && (
              <span>updated {fetchedAt.toLocaleTimeString()}</span>
            )}
            <span>sorted newest first</span>
            <span className="ml-auto hidden sm:inline">
              press <kbd className="rounded border border-[var(--c-border)] bg-[var(--c-surface)] px-1.5 py-0.5 text-[10px]">/</kbd> to search
            </span>
          </div>
        </header>

        {!loading && (
          <div className="relative z-50 mt-6">
            <FilterBar
              filters={filters}
              onChange={updateFilters}
              availableTags={availableTags}
              onReset={resetFilters}
            />
          </div>
        )}

        <main className="relative z-0 mt-6 mb-10">
          {loading ? (
            <div className="text-center text-[var(--c-muted)]">
              <Typewriter speed={50}>
                <p>Looking for hiring posts on Hacker News…</p>
              </Typewriter>
            </div>
          ) : filteredPosts.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-[var(--c-border)] bg-[var(--c-surface)] p-12 text-center">
              <p className="text-[var(--c-muted)]">
                No posts match these filters.
              </p>
              <div className="mt-4">
                <Button type="primary" onClick={resetFilters}>
                  Clear filters
                </Button>
              </div>
            </div>
          ) : (
            <>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {pagedPosts.map((post) => (
                  <li key={post.id}>
                    <PostCard post={post} />
                  </li>
                ))}
              </ul>

              {totalPages > 1 && (
                <Pagination
                  page={currentPage}
                  totalPages={totalPages}
                  onChange={(p) => {
                    setPage(p)
                    window.scrollTo({ top: 0, behavior: "smooth" })
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>

      <Footer type="tree" />
    </div>
  )
}

function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number
  totalPages: number
  onChange: (page: number) => void
}) {
  // Compact page list with ellipses for long ranges.
  const pages: (number | "…")[] = []
  const add = (n: number | "…") => {
    if (pages[pages.length - 1] !== n) pages.push(n)
  }
  add(1)
  if (page > 3) add("…")
  for (let i = Math.max(2, page - 1); i <= Math.min(totalPages - 1, page + 1); i++) {
    add(i)
  }
  if (page < totalPages - 2) add("…")
  if (totalPages > 1) add(totalPages)

  return (
    <nav className="mt-8 flex items-center justify-center gap-1 font-mono text-sm">
      <PageBtn disabled={page === 1} onClick={() => onChange(page - 1)}>
        ‹ prev
      </PageBtn>
      {pages.map((p, i) =>
        p === "…" ? (
          <span key={`gap-${i}`} className="px-2 text-[var(--c-muted)]">…</span>
        ) : (
          <PageBtn
            key={p}
            active={p === page}
            onClick={() => onChange(p)}
          >
            {p}
          </PageBtn>
        ),
      )}
      <PageBtn disabled={page === totalPages} onClick={() => onChange(page + 1)}>
        next ›
      </PageBtn>
    </nav>
  )
}

function PageBtn({
  children,
  active,
  disabled,
  onClick,
}: {
  children: React.ReactNode
  active?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={[
        "min-w-9 rounded-full px-3 py-1 transition",
        active
          ? "bg-[var(--c-accent)] text-white"
          : "border border-[var(--c-border)] bg-[var(--c-surface)] text-[var(--c-text)] hover:bg-[var(--c-surface-hover)]",
        disabled ? "cursor-not-allowed opacity-40" : "cursor-pointer",
      ].join(" ")}
    >
      {children}
    </button>
  )
}

export default App
