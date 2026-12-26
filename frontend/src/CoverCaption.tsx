import * as Dialog from "@radix-ui/react-dialog";
import { PencilSimple } from "@phosphor-icons/react";
import { useEffect, useState, type FormEvent } from "react";
import { demoActivity } from "./Activity";
import { request } from "./api/client";
import type { paths } from "./api/schema";

const path = "/settings/cover/caption";
type Caption =
  paths[typeof path]["get"]["responses"][200]["content"]["application/json"];
const demo = import.meta.env.VITE_DEMO !== "false";
const demoKey = "shiguang:cover-caption";

export default function CoverCaption({
  member,
  fallback,
}: {
  member: boolean;
  fallback: string;
}) {
  const [text, setText] = useState<string | null>(() =>
    demo ? (localStorage.getItem(demoKey) ?? "") : null,
  );
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (demo || failed) return;
    const controller = new AbortController();
    void request<Caption>(member ? path : "/public" + path, {
      signal: controller.signal,
    }).then(
      (value) => {
        if (!controller.signal.aborted) setText(value.text);
      },
      () => {
        if (!controller.signal.aborted) setFailed(true);
      },
    );
    return () => controller.abort();
  }, [member, failed]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const next = String(new FormData(event.currentTarget).get("text")).trim();
    if (next === text || (!text && next === fallback)) {
      setOpen(false);
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (demo) {
        localStorage.setItem(demoKey, next);
        demoActivity(
          "cover",
          "coverCaption",
          "updated",
          "首页封面",
          "修改了首页封面文字",
          "/",
        );
        setText(next);
      } else {
        const saved = await request<Caption>(path, {
          method: "PUT",
          body: JSON.stringify({ text: next }),
        });
        setText(saved.text);
      }
      setOpen(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!member) return <span className="caption-text">{text || fallback}</span>;
  if (failed)
    return (
      <button className="caption-edit" onClick={() => setFailed(false)}>
        重新加载封面文字
      </button>
    );
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        setError("");
        setOpen(next);
      }}
    >
      <Dialog.Trigger
        className="caption-edit"
        title="编辑封面文字"
        aria-label="编辑封面文字"
        disabled={text === null}
      >
        <span className="caption-text">{text || fallback}</span>
        <PencilSimple size={13} aria-hidden="true" />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="modal caption-editor">
          <Dialog.Title>编辑封面文字</Dialog.Title>
          <Dialog.Description>
            首页开放时，访客也能看到这句话。
          </Dialog.Description>
          <form onSubmit={save}>
            <label>
              封面文字
              <input
                name="text"
                maxLength={20}
                defaultValue={text || fallback}
                placeholder={fallback}
                disabled={busy}
              />
            </label>
            <p className="form-hint">
              最多 20 个字符，留空保存可恢复季节默认文字。
            </p>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="confirm-actions">
              <Dialog.Close type="button" disabled={busy}>
                取消
              </Dialog.Close>
              <button type="submit" className="primary" disabled={busy}>
                {busy ? "正在保存…" : "保存"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
