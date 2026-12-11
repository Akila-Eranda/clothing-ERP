"use client";

import * as React from "react";
import { AlertTriangle, X } from "lucide-react";

export type ReasonOptions = {
  title: string;
  message?: string;
  placeholder?: string;
  /** Quick answers: one tap fills the box (the cashier can still edit it). */
  chips?: readonly string[];
  minLength?: number;
  confirmLabel?: string;
};
export type ConfirmOptions = {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
};

type Pending =
  | { kind: "reason"; opts: ReasonOptions; resolve: (v: string | null) => void }
  | { kind: "confirm"; opts: ConfirmOptions; resolve: (v: boolean) => void };

/**
 * POS replacements for window.prompt / window.confirm: same one-line call (`await askReason(...)`), but the dialog
 * matches the POS theme, owns Enter / Escape (so the barcode and shortcut handlers stay out of it) and is a proper
 * accessible dialog. Render `dialogs` once in the component that calls them.
 */
export function usePosDialogs() {
  const [pending, setPending] = React.useState<Pending | null>(null);

  const askReason = React.useCallback(
    (opts: ReasonOptions) => new Promise<string | null>((resolve) => setPending({ kind: "reason", opts, resolve })),
    [],
  );
  const askConfirm = React.useCallback(
    (opts: ConfirmOptions) => new Promise<boolean>((resolve) => setPending({ kind: "confirm", opts, resolve })),
    [],
  );

  const settle = (value: string | boolean | null) => {
    setPending((cur) => {
      if (cur?.kind === "reason") cur.resolve(typeof value === "string" ? value : null);
      else if (cur?.kind === "confirm") cur.resolve(value === true);
      return null;
    });
  };

  const dialogs = pending ? (
    pending.kind === "reason" ? (
      <ReasonDialog opts={pending.opts} onDone={(v) => settle(v)} />
    ) : (
      <ConfirmDialog opts={pending.opts} onDone={(v) => settle(v)} />
    )
  ) : null;

  return { askReason, askConfirm, dialogs };
}

const OVERLAY = "fixed inset-0 z-[210] flex items-center justify-center p-4 backdrop-blur-[2px]";

function ReasonDialog({ opts, onDone }: { opts: ReasonOptions; onDone: (v: string | null) => void }) {
  const [value, setValue] = React.useState("");
  const min = opts.minLength ?? 3;
  const clean = value.replace(/\s+/g, " ").trim();
  const ok = clean.length >= min;
  const id = React.useId();

  return (
    <div className={OVERLAY} style={{ background: "var(--pos-overlay)" }} onMouseDown={(e) => { if (e.target === e.currentTarget) onDone(null); }}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        aria-describedby={opts.message ? `${id}-d` : undefined}
        data-pos-own-keys="true"
        onSubmit={(e) => { e.preventDefault(); if (ok) onDone(clean.slice(0, 200)); }}
        onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onDone(null); } }}
        className="w-full max-w-[440px] rounded-2xl border shadow-2xl overflow-hidden"
        style={{ background: "var(--pos-panel)", borderColor: "var(--pos-border)" }}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
          <div className="min-w-0">
            <h2 id={`${id}-t`} className="text-base font-bold" style={{ color: "var(--pos-text)" }}>{opts.title}</h2>
            {opts.message && <p id={`${id}-d`} className="text-sm mt-0.5" style={{ color: "var(--pos-muted)" }}>{opts.message}</p>}
          </div>
          <button type="button" onClick={() => onDone(null)} className="h-8 w-8 rounded-md flex items-center justify-center hover:bg-white/10 shrink-0" style={{ color: "var(--pos-muted)" }} aria-label="Cancel (Esc)">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-5 pb-4 space-y-3">
          {opts.chips && opts.chips.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {opts.chips.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setValue(c)}
                  className="h-8 px-3 rounded-full text-xs font-semibold"
                  style={{
                    background: clean === c ? "rgba(var(--pos-accent-rgb),0.14)" : "var(--pos-input)",
                    color: clean === c ? "var(--pos-accent)" : "var(--pos-text-soft)",
                    border: `1px solid ${clean === c ? "var(--pos-accent)" : "var(--pos-border)"}`,
                  }}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
          <input
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value.slice(0, 200))}
            placeholder={opts.placeholder ?? "Type the reason"}
            aria-label="Reason"
            className="w-full h-11 rounded-lg px-3 text-sm outline-none focus:border-[var(--pos-accent)]"
            style={{ background: "var(--pos-input)", border: "1px solid var(--pos-border)", color: "var(--pos-text)" }}
          />
          {!ok && value.length > 0 && <p className="text-xs" style={{ color: "var(--pos-warn-soft)" }}>At least {min} characters.</p>}
        </div>
        <div className="flex justify-end gap-2 px-5 h-16 items-center border-t" style={{ borderColor: "var(--pos-border)" }}>
          <button type="button" onClick={() => onDone(null)} className="h-11 px-5 rounded-lg text-sm font-semibold hover:bg-white/5" style={{ border: "1px solid var(--pos-border)", color: "var(--pos-text-soft)" }}>
            Cancel
          </button>
          <button type="submit" disabled={!ok} className="h-11 px-5 rounded-lg text-sm font-bold text-white disabled:opacity-40" style={{ background: "var(--pos-accent)" }}>
            {opts.confirmLabel ?? "Continue"} <kbd className="text-[11px] opacity-80">Enter</kbd>
          </button>
        </div>
      </form>
    </div>
  );
}

function ConfirmDialog({ opts, onDone }: { opts: ConfirmOptions; onDone: (v: boolean) => void }) {
  const id = React.useId();
  return (
    <div className={OVERLAY} style={{ background: "var(--pos-overlay)" }} onMouseDown={(e) => { if (e.target === e.currentTarget) onDone(false); }}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        aria-describedby={`${id}-d`}
        data-pos-own-keys="true"
        onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onDone(false); } }}
        className="w-full max-w-[440px] rounded-2xl border shadow-2xl overflow-hidden"
        style={{ background: "var(--pos-panel)", borderColor: "var(--pos-border)" }}
      >
        <div className="flex items-start gap-3 px-5 pt-5 pb-4">
          <div className="h-9 w-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: opts.danger ? "rgba(239,68,68,0.14)" : "var(--pos-warn-bg)" }}>
            <AlertTriangle className="h-4 w-4" style={{ color: opts.danger ? "#ef4444" : "var(--pos-warn-soft)" }} />
          </div>
          <div className="min-w-0">
            <h2 id={`${id}-t`} className="text-base font-bold" style={{ color: "var(--pos-text)" }}>{opts.title}</h2>
            <p id={`${id}-d`} className="text-sm mt-1 whitespace-pre-line" style={{ color: "var(--pos-muted)" }}>{opts.message}</p>
          </div>
        </div>
        <div className="flex justify-end gap-2 px-5 h-16 items-center border-t" style={{ borderColor: "var(--pos-border)" }}>
          <button type="button" onClick={() => onDone(false)} className="h-11 px-5 rounded-lg text-sm font-semibold hover:bg-white/5" style={{ border: "1px solid var(--pos-border)", color: "var(--pos-text-soft)" }}>
            {opts.cancelLabel ?? "Cancel"} <kbd className="text-[11px] opacity-60">Esc</kbd>
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => onDone(true)}
            className="h-11 px-5 rounded-lg text-sm font-bold text-white"
            style={{ background: opts.danger ? "#ef4444" : "var(--pos-accent)" }}
          >
            {opts.confirmLabel ?? "Confirm"}
          </button>
        </div>
      </div>
    </div>
  );
}
