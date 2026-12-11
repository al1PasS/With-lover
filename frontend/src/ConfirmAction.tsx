import { useRef, useState, type ReactElement } from "react";
import * as Dialog from "@radix-ui/react-dialog";

type ConfirmActionProps = {
  children: ReactElement;
  title: string;
  description: string;
  onConfirm: () => void | Promise<void | boolean>;
  confirmLabel?: string;
  pendingLabel?: string;
  disabled?: boolean;
};

export default function ConfirmAction({
  children,
  title,
  description,
  onConfirm,
  confirmLabel = "确认删除",
  pendingLabel = "正在删除…",
  disabled = false,
}: ConfirmActionProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const cancel = useRef<HTMLButtonElement>(null);

  async function confirm() {
    if (pending.current || disabled) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if ((await onConfirm()) === false) setError("操作未完成，请重试。");
      else setOpen(false);
    } catch (error) {
      setError(error instanceof Error ? error.message : "操作未完成，请重试。");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (pending.current) return;
        if (next) setError("");
        setOpen(next);
      }}
    >
      <Dialog.Trigger asChild disabled={disabled}>
        {children}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay confirm-overlay" />
        <Dialog.Content
          className="modal confirm-action"
          role="alertdialog"
          aria-modal="true"
          onPointerDownOutside={(event) => event.preventDefault()}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            cancel.current?.focus();
          }}
        >
          <Dialog.Title>{title}</Dialog.Title>
          <Dialog.Description>{description}</Dialog.Description>
          {error && (
            <p className="confirm-error" role="alert">
              {error}
            </p>
          )}
          <div className="confirm-actions">
            <Dialog.Close ref={cancel} disabled={busy}>
              取消
            </Dialog.Close>
            <button
              type="button"
              className="primary"
              disabled={busy || disabled}
              onClick={confirm}
            >
              {busy ? pendingLabel : confirmLabel}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
