"use client";

import * as React from "react";
import { X } from "lucide-react";
import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";

/** Sidebar screens (customers, orders, reports…) open in this frame over the billing screen, so the bill stays in view. */
export function PosNavPopup({
  title,
  icon: Icon,
  size = "lg",
  onClose,
  children,
}: {
  title: string;
  /** md: forms (vouchers, settings, discounts) · lg: lists and tables (customers, orders, reports, returns, GRN). */
  size?: "md" | "lg";
  icon?: LucideIcon;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const dialogRef = React.useRef<HTMLDivElement>(null);
  // Take focus off the scan box under the popup, so typing never lands in the hidden bill.
  React.useEffect(() => {
    const el = dialogRef.current;
    if (el && !el.contains(document.activeElement)) el.focus();
  }, []);
  return (
    <div
      className="fixed inset-0 z-[105] flex items-center justify-center p-3 sm:p-6 backdrop-blur-[2px]"
      style={{ background: "var(--pos-overlay)" }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.14, ease: "easeOut" }}
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`pos-nav-popup w-full ${size === "md" ? "max-w-[860px] h-[min(720px,90vh)]" : "max-w-[1140px] h-[min(820px,90vh)]"} flex flex-col rounded-2xl border overflow-hidden outline-none shadow-2xl`}
        style={{ background: "var(--pos-bg, var(--pos-panel))", borderColor: "var(--pos-border)" }}
      >
        <div className="flex items-center justify-between gap-3 h-14 px-5 border-b shrink-0" style={{ borderColor: "var(--pos-border)", background: "var(--pos-panel)" }}>
          <div className="flex items-center gap-2.5 min-w-0">
            {Icon && <Icon className="h-4 w-4 shrink-0" style={{ color: "var(--pos-accent)" }} />}
            <h2 className="text-base font-bold truncate" style={{ color: "var(--pos-text)" }}>{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-2 rounded-md flex items-center gap-1.5 text-xs font-semibold hover:bg-white/10"
            style={{ color: "var(--pos-muted)" }}
            aria-label="Close (Esc)"
            title="Close (Esc)"
          >
            <kbd className="hidden sm:inline px-1.5 py-0.5 rounded border text-[11px]" style={{ borderColor: "var(--pos-border)" }}>Esc</kbd>
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">{children}</div>
      </motion.div>
    </div>
  );
}
