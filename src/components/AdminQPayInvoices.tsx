"use client";
import { useCallback, useEffect, useState } from "react";

type Invoice = {
  id: string;
  invoiceId: string | null;
  requestId: string;
  amount: number;
  paidAmount: number;
  status: "CREATING" | "UNPAID" | "PAID" | "FAILED" | "CANCELLED";
  paymentId: string | null;
  paymentStatus: string | null;
  error: string | null;
  createdAt: string;
  paidAt: string | null;
  checkedAt: string | null;
  planTitle: string;
  editionTitle: string;
  user: { id: string; name: string | null; phone: string | null; email: string } | null;
};

type Data = { invoices: Invoice[]; total: number; page: number; pageSize: number; counts: Record<string, number>; paidTotal: number };

const FILTERS = [
  { id: "", label: "Бүгд" },
  { id: "PAID", label: "Төлсөн" },
  { id: "UNPAID", label: "Төлөөгүй" },
  { id: "FAILED", label: "Амжилтгүй" },
  { id: "CANCELLED", label: "Солигдсон" },
] as const;

const STATUS: Record<Invoice["status"], { label: string; tone: string }> = {
  PAID: { label: "Төлсөн", tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300" },
  UNPAID: { label: "Төлөөгүй", tone: "bg-amber-50 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300" },
  FAILED: { label: "Амжилтгүй", tone: "bg-rose-50 text-rose-700 dark:bg-rose-400/10 dark:text-rose-300" },
  CANCELLED: { label: "Солигдсон", tone: "bg-zinc-100 text-zinc-600 dark:bg-white/10 dark:text-zinc-300" },
  CREATING: { label: "Үүсгэж байна", tone: "bg-zinc-100 text-zinc-600 dark:bg-white/10 dark:text-zinc-300" },
};

const fmt = (n: number) => n.toLocaleString("mn-MN");
const when = (iso: string) => new Date(iso).toLocaleString("mn-MN", { dateStyle: "short", timeStyle: "short" });

// Admin history of every QPay invoice: paid, unpaid, failed and replaced ones.
export default function AdminQPayInvoices() {
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [checking, setChecking] = useState<string | null>(null);
  const [note, setNote] = useState<Record<string, string>>({});

  const load = useCallback((status: string, p: number) =>
    fetch(`/api/admin/qpay-invoices?status=${encodeURIComponent(status)}&page=${p}`, { cache: "no-store" })
      .then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error || "Ачаалж чадсангүй"); return d as Data; }), []);

  useEffect(() => {
    let alive = true;
    load(filter, page)
      .then((d) => { if (alive) { setData(d); setErr(""); } })
      .catch((e: Error) => { if (alive) setErr(e.message); });
    return () => { alive = false; };
  }, [load, filter, page]);

  const recheck = async (inv: Invoice) => {
    setChecking(inv.id);
    try {
      const r = await fetch("/api/admin/qpay-invoices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: inv.id }) });
      const d = await r.json().catch(() => ({}));
      setNote((prev) => ({ ...prev, [inv.id]: !r.ok ? d.error || "Алдаа гарлаа" : d.invoice?.status === "PAID" ? "Төлөгдсөн байна — эрх нээгдсэн." : "Одоогоор төлөгдөөгүй." }));
      setData(await load(filter, page));
    } catch {
      // keep the current list; the note above says what happened
    } finally {
      setChecking(null);
    }
  };

  const counts = data?.counts ?? {};
  const all = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="mt-4 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 dark:border-white/10 dark:bg-white/[0.04]">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">QPay нэхэмжлэхүүд</h3>
        {data && <p className="text-xs text-zinc-500">Нийт орсон: <b className="text-emerald-700 dark:text-emerald-300">{fmt(data.paidTotal)}₮</b></p>}
      </div>
      <p className="mt-1 text-[11px] sm:text-xs text-zinc-500">Үүссэн бүх нэхэмжлэх: төлсөн, төлөөгүй, амжилтгүй болон шинээр солигдсон.</p>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {FILTERS.map((f) => {
          const n = f.id ? counts[f.id] ?? 0 : all;
          return (
            <button
              key={f.id || "all"}
              onClick={() => { setFilter(f.id); setPage(1); }}
              className={`min-h-[32px] rounded-full border px-3 py-1.5 text-[11px] sm:text-xs ${filter === f.id ? "border-transparent bg-indigo-600 text-white dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-1 dark:ring-inset dark:ring-indigo-400/25" : "border-zinc-200 dark:border-white/15"}`}
            >
              {f.label} <span className="opacity-70">{n}</span>
            </button>
          );
        })}
      </div>

      {err && <p role="alert" className="mt-3 text-sm text-rose-600 dark:text-rose-400">{err}</p>}
      {!data && !err && <p className="mt-4 text-sm text-zinc-500">Ачааллаж байна…</p>}

      {data && (
        <div className="mt-3 grid gap-2">
          {data.invoices.map((inv) => {
            const s = STATUS[inv.status] ?? STATUS.UNPAID;
            return (
              <div key={inv.id} className="rounded-xl border border-zinc-200 p-3 dark:border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs">{inv.user?.phone || inv.user?.email || "Устгагдсан хэрэглэгч"}</p>
                    {inv.user?.name && <p className="truncate text-xs text-zinc-500">{inv.user.name}</p>}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-semibold tabular-nums">{fmt(inv.amount)}₮</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${s.tone}`}>{s.label}</span>
                  </div>
                </div>
                <dl className="mt-2 grid gap-x-4 gap-y-0.5 text-[11px] text-zinc-500 sm:grid-cols-2">
                  <div className="flex gap-1.5"><dt>Үүссэн:</dt><dd className="text-zinc-700 dark:text-zinc-300">{when(inv.createdAt)}</dd></div>
                  {inv.paidAt && <div className="flex gap-1.5"><dt>Төлсөн:</dt><dd className="text-zinc-700 dark:text-zinc-300">{when(inv.paidAt)}</dd></div>}
                  <div className="flex gap-1.5"><dt>Төлөвлөгөө:</dt><dd className="truncate text-zinc-700 dark:text-zinc-300">{inv.editionTitle}, {inv.planTitle}</dd></div>
                  {inv.paidAmount > 0 && inv.paidAmount !== inv.amount && <div className="flex gap-1.5"><dt>Орсон дүн:</dt><dd className="text-zinc-700 dark:text-zinc-300">{fmt(inv.paidAmount)}₮</dd></div>}
                  {inv.paymentStatus && <div className="flex gap-1.5"><dt>QPay төлөв:</dt><dd className="text-zinc-700 dark:text-zinc-300">{inv.paymentStatus}</dd></div>}
                  {inv.invoiceId && <div className="flex min-w-0 gap-1.5"><dt>Нэхэмжлэх:</dt><dd className="truncate font-mono text-zinc-700 dark:text-zinc-300">{inv.invoiceId}</dd></div>}
                  {inv.paymentId && <div className="flex min-w-0 gap-1.5"><dt>Гүйлгээ:</dt><dd className="truncate font-mono text-zinc-700 dark:text-zinc-300">{inv.paymentId}</dd></div>}
                  {inv.checkedAt && <div className="flex gap-1.5"><dt>Сүүлд шалгасан:</dt><dd className="text-zinc-700 dark:text-zinc-300">{when(inv.checkedAt)}</dd></div>}
                </dl>
                {inv.error && <p className="mt-1.5 break-words text-[11px] text-rose-600 dark:text-rose-400">{inv.error}</p>}
                {inv.invoiceId && inv.status !== "PAID" && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => void recheck(inv)}
                      disabled={checking === inv.id}
                      className="min-h-[32px] rounded-full border border-zinc-200 px-3 py-1 text-[11px] sm:text-xs hover:bg-zinc-50 disabled:opacity-50 dark:border-white/15 dark:hover:bg-white/5"
                    >
                      {checking === inv.id ? "Шалгаж байна…" : "QPay-ээс шалгах"}
                    </button>
                    {note[inv.id] && <span className="text-[11px] text-zinc-500">{note[inv.id]}</span>}
                  </div>
                )}
              </div>
            );
          })}
          {data.invoices.length === 0 && <p className="py-6 text-center text-sm text-zinc-500">Нэхэмжлэх алга</p>}
        </div>
      )}

      {data && pages > 1 && (
        <div className="mt-3 flex items-center justify-center gap-2 text-xs">
          <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1} className="min-h-[32px] rounded-full border border-zinc-200 px-3 disabled:opacity-40 dark:border-white/15">Өмнөх</button>
          <span className="text-zinc-500">{page} / {pages}</span>
          <button onClick={() => setPage((p) => Math.min(pages, p + 1))} disabled={page >= pages} className="min-h-[32px] rounded-full border border-zinc-200 px-3 disabled:opacity-40 dark:border-white/15">Дараах</button>
        </div>
      )}
    </div>
  );
}
