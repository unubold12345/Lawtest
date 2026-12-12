"use client";

import { useEffect, useRef } from "react";

// The reader's own answer, kept in this browser only, so they can solve before opening the model solution.
export default function CaseDraft({ id }: { id: string }) {
  const key = `lexlab:case-draft:${id}`;
  const box = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const el = box.current;
    try { if (el) el.value = localStorage.getItem(key) || ""; } catch {}
    return () => {
      // Leaving the page within the debounce window still keeps the last keystrokes.
      clearTimeout(timer.current);
      try { if (el?.value) localStorage.setItem(key, el.value); } catch {}
    };
  }, [key]);

  const save = (text: string) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      try { if (text) localStorage.setItem(key, text); else localStorage.removeItem(key); } catch {}
    }, 400);
  };

  return <div className="space-y-2">
    <label htmlFor={`draft-${id}`} className="block text-sm font-semibold">Таны бодолт</label>
    <p className="text-xs text-zinc-500">Бодолтоо эхлээд өөрөө бичээд, дараа нь жишиг бодолттой харьцуулаарай. Зөвхөн энэ төхөөрөмжид хадгалагдана.</p>
    <textarea id={`draft-${id}`} ref={box} onChange={(e) => save(e.target.value)} rows={10}
      placeholder="Шаардах эрхийн үндэслэл, хэрэглэх хууль, дүгнэлт…"
      className="w-full rounded-lg border border-zinc-300 bg-white p-3 text-[15px] leading-7 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/15 dark:bg-white/[0.03]" />
  </div>;
}
