import * as Dialog from "@radix-ui/react-dialog";
import { ClockCounterClockwise, X } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { ApiError, request } from "./api/client";
import { demoActivity } from "./Activity";
import ConfirmAction from "./ConfirmAction";
import type { paths } from "./api/schema";
import { postTime } from "./dates";

type HistoryPage =
  paths["/settings/cover/history"]["get"]["responses"][200]["content"]["application/json"];
type Entry = HistoryPage["entries"][number];
type DemoCover = { current: string; entries: Entry[] };

const demo = import.meta.env.VITE_DEMO !== "false";
const coverKey = "shiguang:cover";
const defaultCover = "/images/cover.webp";

export function readDemoCover(): DemoCover {
  try {
    const stored = JSON.parse(localStorage.getItem(coverKey) ?? "null");
    if (typeof stored === "string" && stored)
      return { current: stored, entries: [] };
    if (stored?.current && Array.isArray(stored.entries)) return stored;
  } catch {
    // A legacy or unreadable value falls back to the bundled photo.
  }
  return { current: defaultCover, entries: [] };
}

export function replaceDemoCover(imageUrl: string) {
  const { current, entries } = readDemoCover();
  if (imageUrl === current) return false;
  localStorage.setItem(
    coverKey,
    JSON.stringify({
      current: imageUrl,
      entries: [
        {
          id: (entries[0]?.id ?? 0) + 1,
          replacedAt: new Date().toISOString(),
          imageUrl: current,
        },
        ...entries,
      ],
    }),
  );
  return true;
}

function HistoryGallery() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [selectedId, setSelectedId] = useState<number>();
  const selected =
    entries.find((entry) => entry.id === selectedId) ?? entries[0];
  const [before, setBefore] = useState<number>();
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [imageFailed, setImageFailed] = useState(false);
  const [imageAttempt, setImageAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const history = demo
      ? Promise.resolve({ entries: readDemoCover().entries, nextBefore: null })
      : request<HistoryPage>(
          `/settings/cover/history${before === undefined ? "" : `?before=${before}`}`,
          {
            signal: controller.signal,
          },
        );
    void history
      .then(
        (page) => {
          if (controller.signal.aborted) return;
          setEntries((previous) =>
            before === undefined
              ? page.entries
              : [...previous, ...page.entries],
          );
          setNextBefore(page.nextBefore);
        },
        (error: Error) => {
          if (!controller.signal.aborted) setError(error.message);
        },
      )
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt, before]);

  async function remove(entry: Entry) {
    if (demo) {
      const stored = readDemoCover();
      const remaining = stored.entries.filter(
        (item) => item.id !== entry.id || item.replacedAt !== entry.replacedAt,
      );
      if (remaining.length !== stored.entries.length) {
        localStorage.setItem(
          coverKey,
          JSON.stringify({ ...stored, entries: remaining }),
        );
        demoActivity(
          "cover",
          `history-${entry.id}`,
          "deleted",
          "历史封面",
          "删除了一张历史封面",
          "/",
        );
      }
    } else {
      try {
        await request(`/settings/cover/history/${entry.id}`, {
          method: "DELETE",
        });
      } catch (error) {
        // The other member may already have removed this entry.
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      }
    }
    const index = entries.indexOf(entry);
    setEntries((previous) => previous.filter((item) => item.id !== entry.id));
    setSelectedId((entries[index + 1] ?? entries[index - 1])?.id);
    setImageFailed(false);
    if (entries.length === 1 && nextBefore !== null) {
      setLoading(true);
      setError("");
      if (before === nextBefore) setAttempt((value) => value + 1);
      setBefore(nextBefore);
    }
  }

  return (
    <>
      {selected && (
        <figure className="cover-history-preview">
          <ConfirmAction
            key={selected.id}
            title="删除这张历史封面？"
            description={`这张在 ${postTime(selected.replacedAt)} 换下的封面将永久删除。当前首页封面不受影响。`}
            onConfirm={() => remove(selected)}
            disabled={loading}
          >
            <button
              className="cover-history-delete"
              aria-label="删除这张历史封面"
              title="删除这张历史封面"
            >
              <X size={16} weight="bold" aria-hidden="true" />
            </button>
          </ConfirmAction>
          {imageFailed ? (
            <button
              className="subtle-link"
              onClick={() => {
                setImageFailed(false);
                setImageAttempt((value) => value + 1);
              }}
            >
              重新加载照片
            </button>
          ) : (
            <img
              key={`${selected.id}-${imageAttempt}`}
              src={selected.imageUrl}
              alt={`历史封面，更换于 ${postTime(selected.replacedAt)}`}
              decoding="async"
              onError={() => setImageFailed(true)}
            />
          )}
          <figcaption>更换于 {postTime(selected.replacedAt)}</figcaption>
        </figure>
      )}
      {entries.length > 0 && (
        <ul className="cover-history-items" aria-label="按更换时间选择封面">
          {entries.map((entry) => (
            <li key={entry.id}>
              <button
                aria-pressed={selected?.id === entry.id}
                onClick={() => {
                  setImageFailed(false);
                  setSelectedId(entry.id);
                }}
              >
                <time dateTime={entry.replacedAt}>
                  {postTime(entry.replacedAt)}
                </time>
              </button>
            </li>
          ))}
        </ul>
      )}
      {loading ? (
        <p role="status">正在翻找旧封面…</p>
      ) : error ? (
        <div>
          <p role="alert">{error}</p>
          <button
            className="subtle-link"
            onClick={() => {
              setLoading(true);
              setError("");
              setAttempt((value) => value + 1);
            }}
          >
            重试
          </button>
        </div>
      ) : !entries.length ? (
        <p>更换封面后，之前用过的照片会留在这里。</p>
      ) : nextBefore !== null ? (
        <button
          className="subtle-link"
          onClick={() => {
            setLoading(true);
            setBefore(nextBefore);
          }}
        >
          查看更早的封面
        </button>
      ) : null}
    </>
  );
}

export default function CoverHistory() {
  return (
    <Dialog.Root>
      <Dialog.Trigger
        className="cover-history-trigger"
        aria-label="查看历史封面"
        title="查看历史封面"
      >
        <ClockCounterClockwise size={19} aria-hidden="true" />
        <span>历史封面</span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="modal cover-history-modal">
          <Dialog.Close className="close" aria-label="关闭历史封面">
            <X />
          </Dialog.Close>
          <Dialog.Title>历史封面</Dialog.Title>
          <Dialog.Description>
            每一次换下来的封面，只有你们两个人能翻看。
          </Dialog.Description>
          <HistoryGallery />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
