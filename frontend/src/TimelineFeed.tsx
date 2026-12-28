import { MagnifyingGlass } from "@phosphor-icons/react";
import { useSearchParams } from "react-router-dom";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { request } from "./api/client";
import type { paths } from "./api/schema";

type Page =
  paths["/memories/cards"]["get"]["responses"][200]["content"]["application/json"];
type Card = Page["items"][number];
type Snapshot = Page & { page: number };
export type TimelineCache = Map<string, Snapshot>;

// Keep keystrokes and IME composition local. Only a committed filter changes
// the URL, tears down the current list and starts a request.
export function TimelineFilters({
  query,
  tag,
}: {
  query: string;
  tag: string;
}) {
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState(query);
  const [composing, setComposing] = useState(false);
  useEffect(() => setText(query), [query, params]);
  useEffect(() => {
    if (composing || text === query) return;
    const timer = window.setTimeout(
      () => setParams({ q: text, tag }),
      text ? 220 : 0,
    );
    return () => window.clearTimeout(timer);
  }, [text, query, tag, composing, setParams]);

  return (
    <div className="filter-bar">
      <div className="filter-tabs">
        {["烟火日常", "小小幸福"].map((t) => (
          <button
            className={tag === t ? "active" : ""}
            key={t}
            onClick={() => setParams({ q: text, tag: t })}
          >
            {t}
          </button>
        ))}
      </div>
      <label className="search">
        <MagnifyingGlass />
        <input
          aria-label="搜索回忆"
          placeholder="找找某一段回忆…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={() => setComposing(false)}
        />
      </label>
    </div>
  );
}

export default function TimelineFeed({
  guest,
  tag,
  query,
  defer,
  cache,
  cacheKey,
  renderCard,
  skeleton,
  empty,
}: {
  guest: boolean;
  tag: string;
  query: string;
  defer: boolean;
  cache: TimelineCache;
  cacheKey: string;
  renderCard: (card: Card) => ReactNode;
  skeleton: ReactNode;
  empty: ReactNode;
}) {
  const cacheable = !query && ["烟火日常", "小小幸福"].includes(tag);
  const [result, setResult] = useState<Snapshot>(
    () =>
      (cacheable ? cache.get(cacheKey) : undefined) ?? {
        page: -1,
        items: [],
        hasMore: false,
      },
  );
  const [page, setPage] = useState(Math.max(0, result.page));
  const [error, setError] = useState("");
  const more = useRef<HTMLDivElement>(null);
  const deferred = defer && page === 0;
  const loading = result.page !== page && !error;

  useEffect(() => {
    if (!loading || deferred) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ tag, q: query, page: String(page) });
    const timer = window.setTimeout(() => {
      void request<Page>(`${guest ? "/public" : ""}/memories/cards?${params}`, {
        signal: controller.signal,
      }).then(
        (data) => {
          if (controller.signal.aborted) return;
          setResult((previous) => {
            const existing = new Set(previous.items.map((item) => item.id));
            return {
              page,
              items:
                page === 0
                  ? data.items
                  : [
                      ...previous.items,
                      ...data.items.filter((item) => !existing.has(item.id)),
                    ],
              hasMore: data.hasMore,
            };
          });
        },
        (error: Error) => {
          if (!controller.signal.aborted) setError(error.message);
        },
      );
    }, 0);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [deferred, guest, loading, page, query, tag]);

  useEffect(() => {
    if (cacheable && result.page >= 0) cache.set(cacheKey, result);
  }, [cache, cacheKey, cacheable, result]);

  useEffect(() => {
    if (
      loading ||
      error ||
      !result.hasMore ||
      !more.current ||
      !window.IntersectionObserver
    )
      return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        setPage(result.page + 1);
      },
      { rootMargin: "200px 0px" },
    );
    observer.observe(more.current);
    return () => observer.disconnect();
  }, [error, loading, result.hasMore, result.page]);

  return (
    <>
      <div className="timeline-grid">
        {result.items.map(renderCard)}
        {loading && page === 0 && skeleton}
      </div>
      {error ? (
        <div className="timeline-more">
          <p role="alert">{error}</p>
          <button className="subtle-link" onClick={() => setError("")}>
            重试加载回忆
          </button>
        </div>
      ) : loading || result.hasMore ? (
        <div className="timeline-more" ref={more}>
          {loading ? (
            <p role="status">
              {page === 0 ? "正在加载回忆…" : "正在加载更多回忆…"}
            </p>
          ) : (
            <button
              className="subtle-link"
              onClick={() => setPage(result.page + 1)}
            >
              加载更多回忆
            </button>
          )}
        </div>
      ) : result.items.length === 0 ? (
        empty
      ) : null}
    </>
  );
}
