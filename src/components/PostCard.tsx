import { useState } from "react"
import { Button, Divider } from "animal-island-ui"
import type { ParsedPost } from "../parse"

type Props = {
  post: ParsedPost
}

export function PostCard({ post }: Props) {
  const [expanded, setExpanded] = useState(false)
  const hnUrl = `https://news.ycombinator.com/item?id=${post.id}`

  return (
    <article className="relative rounded-2xl border border-[var(--c-card-border)] bg-[var(--c-card)] shadow-[0_2px_0_var(--c-card-shadow)] transition hover:-translate-y-0.5 hover:shadow-[0_4px_0_var(--c-card-shadow)]">
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="block w-full cursor-pointer p-5 text-left"
      >
        <header className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-semibold leading-tight text-[var(--c-heading)]">
            {post.company}
          </h3>
          {post.remote && (
            <span className="shrink-0 rounded-full bg-[var(--c-accent)] px-2.5 py-0.5 text-xs font-semibold tracking-wide text-white">
              remote
            </span>
          )}
        </header>

        <p className="mt-1.5 text-sm font-medium text-[var(--c-text)]">{post.role}</p>
        <p className="mt-0.5 text-sm text-[var(--c-muted)]">📍 {post.location}</p>

        {post.tags.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {post.tags.map((tag) => (
              <li
                key={tag}
                className="rounded-full border border-[var(--c-card-border)] bg-[var(--c-tag-bg)] px-2 py-0.5 font-mono text-[11px] tracking-tight text-[var(--c-text)]"
              >
                {tag}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-3 flex items-center justify-end font-mono text-[10px] tracking-wider text-[var(--c-muted)] uppercase">
          {expanded ? "click to collapse ▴" : "click to read more ▾"}
        </div>
      </button>

      {expanded && (
        <div className="px-5 pb-5">
          <Divider type="line-brown" />
          <div className="pt-4 text-sm leading-relaxed whitespace-pre-wrap break-words text-[var(--c-heading)]">
            {post.rawText}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--c-card-border)] pt-4">
            <div className="flex flex-col gap-1 min-w-0">
              {(post.applyUrl || post.applyEmail) && (
                <span className="truncate text-xs text-[var(--c-muted)]">
                  {post.applyUrl ?? post.applyEmail}
                </span>
              )}
              <a
                href={hnUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-[var(--c-muted)] underline hover:text-[var(--c-text)]"
              >
                view on HN ↗
              </a>
            </div>

            {post.applyUrl ? (
              <a href={post.applyUrl} target="_blank" rel="noopener noreferrer">
                <Button type="primary" size="small">
                  Apply →
                </Button>
              </a>
            ) : post.applyEmail ? (
              <a href={`mailto:${post.applyEmail}`}>
                <Button type="primary" size="small">
                  Email →
                </Button>
              </a>
            ) : null}
          </div>
        </div>
      )}
    </article>
  )
}
