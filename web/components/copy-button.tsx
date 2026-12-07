"use client";

import { useState } from "react";
import { IconCheck, IconCopy } from "./icons";

export function CopyButton({ text, label }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          /* clipboard blocked: nothing to do */
        }
      }}
      className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[12.5px] text-fg-3 transition-colors hover:bg-panel-2 hover:text-fg"
      aria-label={label ?? "Copy"}
    >
      {done ? <IconCheck size={14} className="text-ok" /> : <IconCopy size={14} />}
      {label && <span>{done ? "Copied" : label}</span>}
    </button>
  );
}
