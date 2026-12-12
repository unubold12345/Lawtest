"use client";
import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { fetchQuestionsByIds } from "@/lib/fetchQuestionsByIds";
import QuestionEditor, { AutoGrowTextarea } from "@/components/QuestionEditor";
import { fixKey, pairFromRel } from "@/lib/categoryFix";
import { QUESTION_EDITING } from "@/lib/questionEditing";
import AdminSettingsPanel from "@/components/AdminSettingsPanel";
import AdminQPayInvoices from "@/components/AdminQPayInvoices";

type ErrorRow = { id: string; file: string; category: string; subCategory: string; question: string; optionsCount: number; answer: number | null; reason: string };
type RecentUser = { id: string; phone: string | null; email: string; role: string; createdAt: string };
type RecentAttempt = { id: string; category: string; mode: string; score: number; total: number; createdAt: string; user: { phone: string | null; email: string } | null };

type Stats = {
  questions: { total: number; byMain: Record<string, number>; sources: { file: string; count: number }[]; errors: ErrorRow[]; fixes?: { category: string; subCategory: string }[] };
  users: number;
  attempts: number;
  comments: number;
  saved: number;
  otps: number;
  recentUsers?: RecentUser[];
  recentAttempts?: RecentAttempt[];
};

type UserRow = { id: string; phone: string | null; email: string; role: string; paidAt: string | null; createdAt: string; _count: { attempts: number; comments: number; savedAnswers?: number; notes?: number; mistakes?: number }; lastAttemptAt: string | null; lastSeen: string | null; lastScore: { score: number; total: number } | null; lastElapsed: number | null };

type DayViews = { day: string; views: number; uniques: number };
type DayCount = { day: string; count: number };
type Analytics = {
  visits: { total30d: number; unique30d: number; todayViews: number; todayUniques: number; perDay: DayViews[]; topPages: { path: string; views: number }[]; guestViews: number; memberViews: number };
  users: { total: number; paid: number; newToday: number; new7d: number; newPerDay: DayCount[] };
  engagement: { dau: number; wau: number; mau: number; attemptsPerDay: DayCount[]; buckets: { active7d: number; singleTry: number; dormant: number; idle30d: number }; avgAttempts: number; paidRate: number; totalAttempts: number };
};

type ActivityRow = { phone: string; state: string; mode: string | null; label: string | null; idx: number; total: number; answered: number; updatedAt: string };
type ActivityFeedRow = { id: string; phone: string; type: string; mode: string | null; label: string | null; total: number; score: number | null; createdAt: string };
type V2Activity = {
  now: string;
  active: ActivityRow[];
  recent: ActivityRow[];
  today: { v2Views: number; v2Uniques: number; v2Members: number; activeUsers24h: number; started: number; finished: number; studyStarted: number; examStarted: number; yStarted: number; yFinished: number; yViews: number };
  feed: ActivityFeedRow[];
};

type UserFilter = "all" | "active" | "single" | "dormant" | "paid";

type PaymentRow = { editionId: string; planId: string; amount: number; id: string; status: string; provider?: string; createdAt: string; decidedAt: string | null; user: { id: string; name: string | null; phone: string | null; email: string; paidAt: string | null } };

type ReportRow = { id: string; questionId: string; type: string; message: string; status: string; createdAt: string; user: { id: string; name: string | null; email: string; phone: string | null } };

type AnnouncementRow = { id: string; body: string; broadcast?: boolean; createdAt: string; readCount: number; recipientCount: number };

type TabId = "overview" | "activity" | "users" | "questions" | "attempts" | "reports" | "payments" | "announcements" | "settings";

const REPORT_TYPES: Record<string, string> = {
  WRONG_ANSWER: "Зөв хариулт буруу",
  WRONG_OPTIONS: "Сонголтууд буруу / дутуу",
  QUESTION_ERROR: "Сорилгын текстэнд алдаа",
  OTHER: "Бусад",
};

const SECTIONS: { id: TabId; label: string; desc: string }[] = [
  { id: "overview", label: "Тойм", desc: "Ерөнхий үзүүлэлт, сүүлийн идэвх" },
  { id: "activity", label: "Идэвх", desc: "v2 хуудсан дахь шууд хэрэглэгчийн идэвх" },
  { id: "users", label: "Хэрэглэгчид", desc: "Эрх, төлбөртэй хандалт удирдах" },
  { id: "payments", label: "Төлбөр", desc: "QPay нэхэмжлэхүүд, төлбөрийн хүсэлтүүд" },
  { id: "attempts", label: "Оролдлогууд", desc: "Хэрэглэгчдийн шалгалтын үр дүн" },
  { id: "questions", label: "Сорилгууд", desc: "Асуултын сан, чанарын хяналт" },
  { id: "reports", label: "Мэдээлэл", desc: "Хэрэглэгчдийн мэдээлсэн алдаа" },
  { id: "announcements", label: "Мэдэгдэл", desc: "Хэрэглэгчдэд мэдэгдэл илгээх" },
  { id: "settings", label: "Тохиргоо", desc: "Шинэчлэлтийн горим, төлөвлөгөөний үнэ" },
];

const ICONS: Record<TabId, ReactNode> = {
  settings: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
      <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
      <circle cx="16" cy="6" r="2" />
      <circle cx="10" cy="12" r="2" />
      <circle cx="18" cy="18" r="2" />
    </svg>
  ),
  overview: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
      <rect x="3" y="3" width="7.5" height="7.5" rx="1.5" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" />
    </svg>
  ),
  activity: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
      <path d="M3 12h4l2.5-7 4 14 2.5-7H21" />
    </svg>
  ),
  users: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4.2 3.6-6.5 8-6.5s8 2.3 8 6.5" />
    </svg>
  ),
  payments: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
      <rect x="2.5" y="5.5" width="19" height="13" rx="2" />
      <path d="M2.5 10h19" />
    </svg>
  ),
  attempts: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" />
    </svg>
  ),
  questions: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
      <ellipse cx="12" cy="5" rx="8" ry="2.8" />
      <path d="M4 5v14c0 1.55 3.6 2.8 8 2.8s8-1.25 8-2.8V5" />
      <path d="M4 12c0 1.55 3.6 2.8 8 2.8s8-1.25 8-2.8" />
    </svg>
  ),
  reports: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
      <path d="M5 3v18" />
      <path d="M5 4h13l-2.5 4L18 12H5" />
    </svg>
  ),
  announcements: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
      <path d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0" />
    </svg>
  ),
};

function NavItem({ active, icon, label, badge, tone = "rose", onClick }: { active: boolean; icon: ReactNode; label: string; badge?: number; tone?: "amber" | "rose"; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${active ? "bg-indigo-600 text-white shadow-sm shadow-indigo-600/30 dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-1 dark:ring-inset dark:ring-indigo-400/25" : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-white/5"}`}
    >
      <span className={active ? "" : "text-zinc-400 dark:text-zinc-500"}>{icon}</span>
      <span className="truncate">{label}</span>
      {!!badge && badge > 0 && (
        <span className={`ml-auto shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold text-white ${tone === "amber" ? "bg-amber-500" : "bg-rose-500"}`}>{badge}</span>
      )}
    </button>
  );
}

function AlertCard({ tone, title, desc, cta, onClick }: { tone: "amber" | "indigo" | "rose"; title: string; desc: string; cta: string; onClick: () => void }) {
  const tones = {
    amber: "border-amber-200 bg-amber-50 dark:border-amber-400/30 dark:bg-amber-400/10",
    indigo: "border-indigo-200 bg-indigo-50 dark:border-indigo-400/30 dark:bg-indigo-400/10",
    rose: "border-rose-200 bg-rose-50 dark:border-rose-400/30 dark:bg-rose-400/10",
  };
  return (
    <button onClick={onClick} className={`rounded-2xl border p-4 text-left transition hover:brightness-[1.02] dark:hover:bg-white/[0.06] ${tones[tone]}`}>
      <p className="text-sm font-semibold">{title}</p>
      <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-300">{desc}</p>
      <span className="mt-2 inline-block text-xs font-medium text-indigo-600 dark:text-indigo-300">{cta}</span>
    </button>
  );
}

const PAGE_SIZE = 20;
const SRC_PAGE_SIZE = 10;

function Pager({ page, pageSize, total, onChange }: { page: number; pageSize: number; total: number; onChange: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const cur = Math.min(Math.max(1, page), pages);
  const from = (cur - 1) * pageSize + 1;
  const to = Math.min(total, cur * pageSize);
  const nums: (number | "…")[] = [];
  for (let p = 1; p <= pages; p++) {
    if (p === 1 || p === pages || Math.abs(p - cur) <= 1) nums.push(p);
    else if (nums[nums.length - 1] !== "…") nums.push("…");
  }
  const btn = "flex h-9 min-w-9 items-center justify-center rounded-lg border px-2 text-xs font-medium transition";
  const idle = "border-zinc-200 bg-white hover:bg-zinc-50 dark:border-white/15 dark:bg-white/[0.04] dark:hover:bg-white/10";
  const active = "border-transparent bg-indigo-600 text-white dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-1 dark:ring-inset dark:ring-indigo-400/25";
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
      <p className="text-[11px] text-zinc-500 sm:text-xs">{from}–{to} / {total}</p>
      <div className="flex items-center gap-1">
        <button type="button" onClick={() => onChange(cur - 1)} disabled={cur === 1} aria-label="Өмнөх хуудас" className={`${btn} ${idle} disabled:opacity-40`}>‹</button>
        {nums.map((n, i) =>
          n === "…" ? (
            <span key={`e${i}`} className="px-1 text-xs text-zinc-400">…</span>
          ) : (
            <button key={n} type="button" onClick={() => onChange(n)} aria-current={n === cur ? "page" : undefined} className={`${btn} ${n === cur ? active : idle}`}>{n}</button>
          )
        )}
        <button type="button" onClick={() => onChange(cur + 1)} disabled={cur === pages} aria-label="Дараах хуудас" className={`${btn} ${idle} disabled:opacity-40`}>›</button>
      </div>
    </div>
  );
}

function fmtAgo(iso: string | null): string {
  if (!iso) return "—";
  const ms = Date.now() - new Date(iso).getTime();
  if (ms < 0) return "—";
  const m = Math.floor(ms / 60000);
  if (m < 1) return "саяхан";
  if (m < 60) return `${m} мин өмнө`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} цаг өмнө`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d} хоногийн өмнө`;
  return new Date(iso).toLocaleDateString("mn-MN");
}

function fmtDur(sec?: number | null): string {
  if (!sec || sec <= 0) return "—";
  if (sec < 60) return `${sec}с`;
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} мин`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h}ц ${m % 60}м` : `${h} цаг`;
}

function dayTitle(key: string): string {
  const [y, mo, d] = key.split("-").map(Number);
  const dt = new Date(y, mo - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((today.getTime() - dt.getTime()) / 86400000);
  if (diff === 0) return "Өнөөдөр";
  if (diff === 1) return "Өчигдөр";
  return dt.toLocaleDateString("mn-MN", dt.getFullYear() === now.getFullYear() ? { month: "long", day: "numeric" } : { year: "numeric", month: "long", day: "numeric" });
}

function MiniTile({ value, label, sub }: { value: string | number; label: string; sub?: string }) {
  return (
    <div className="rounded-xl bg-zinc-50 px-3 py-2.5 dark:bg-white/5">
      <p className="text-lg font-bold leading-none tabular-nums">{value}</p>
      <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">{label}</p>
      {!!sub && <p className="text-[10px] text-zinc-400 dark:text-zinc-500">{sub}</p>}
    </div>
  );
}

function Bars({ points, emptyHint }: { points: { label: string; value: number }[]; emptyHint: string }) {
  const max = Math.max(1, ...points.map((p) => p.value));
  const total = points.reduce((s, p) => s + p.value, 0);
  if (total === 0) return <p className="py-6 text-center text-xs text-zinc-500">{emptyHint}</p>;
  const rangeLabel = `${points[0]?.label ?? ""} – ${points[points.length - 1]?.label ?? ""}: нийт ${total}`;
  return (
    <div>
      <div className="flex h-24 items-end gap-[3px]" role="img" aria-label={rangeLabel}>
        {points.map((p) => (
          <div
            key={p.label}
            title={`${p.label} · ${p.value}`}
            className={`min-w-0 flex-1 rounded-sm ${p.value > 0 ? "bg-gradient-to-t from-indigo-500 to-violet-500" : "bg-zinc-200 dark:bg-white/10"}`}
            style={{ height: p.value > 0 ? `${Math.max(6, Math.round((p.value / max) * 100))}%` : "3px" }}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-zinc-400 dark:text-zinc-500">
        <span>{points[0]?.label.slice(5)}</span>
        <span>{points[points.length - 1]?.label.slice(5)}</span>
      </div>
    </div>
  );
}

const editorInput = "w-full rounded-xl border border-zinc-200 px-3 py-2 text-[13px] sm:text-sm dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-indigo-400/60 disabled:opacity-50";

export default function AdminClient() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [attempts, setAttempts] = useState<any[]>([]);
  const [attemptsTotal, setAttemptsTotal] = useState(0);
  const [attemptsPage, setAttemptsPage] = useState(1);
  const [attemptsPageSize, setAttemptsPageSize] = useState(PAGE_SIZE);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [reportsTotal, setReportsTotal] = useState(0);
  const [reportsPage, setReportsPage] = useState(1);
  const [srcPage, setSrcPage] = useState(1);
  const [openReports, setOpenReports] = useState(0);
  const [reportFilter, setReportFilter] = useState<"OPEN" | "RESOLVED" | "all">("OPEN");
  const [tab, setTab] = useState<TabId>("overview");
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [pendingPayments, setPendingPayments] = useState(0);
  const [paymentFilter, setPaymentFilter] = useState<"PENDING" | "all">("PENDING");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [navOpen, setNavOpen] = useState(false);
  const [reportQ, setReportQ] = useState<Record<string, { question: string; source?: string }>>({});
  const [editReport, setEditReport] = useState<ReportRow | null>(null);
  const [announcements, setAnnouncements] = useState<AnnouncementRow[]>([]);
  const [annBody, setAnnBody] = useState("");
  const [annSaving, setAnnSaving] = useState(false);
  const [annMode, setAnnMode] = useState<"all" | "picked">("all");
  const [annUsers, setAnnUsers] = useState<UserRow[]>([]);
  const [annUserQ, setAnnUserQ] = useState("");
  const [annPicked, setAnnPicked] = useState<string[]>([]);
  const [annUserMap, setAnnUserMap] = useState<Record<string, string>>({});
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [activity, setActivity] = useState<V2Activity | null>(null);
  const [userFilter, setUserFilter] = useState<UserFilter>("all");
  const [fixedKeys, setFixedKeys] = useState<Set<string>>(new Set());

  const fetchStats = async () => {
    const r = await fetch("/api/admin/stats");
    if (!r.ok) throw new Error((await r.json()).error || "stats failed");
    const d = (await r.json()) as Stats;
    setStats(d);
    setFixedKeys(new Set((d.questions.fixes ?? []).map((f) => fixKey(f.category, f.subCategory))));
  };

  const toggleFix = async (file: string) => {
    const { category, subCategory } = pairFromRel(file);
    const k = fixKey(category, subCategory);
    const next = !fixedKeys.has(k);
    setFixedKeys((prev) => {
      const s = new Set(prev);
      if (next) s.add(k);
      else s.delete(k);
      return s;
    });
    try {
      const r = await fetch("/api/admin/category-fixes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, subCategory, fixed: next }),
      });
      if (!r.ok) throw new Error();
    } catch {
      setFixedKeys((prev) => {
        const s = new Set(prev);
        if (next) s.delete(k);
        else s.add(k);
        return s;
      });
    }
  };
  const fetchUsers = async (search = q) => {
    const r = await fetch(`/api/admin/users?q=${encodeURIComponent(search)}&take=100`);
    if (!r.ok) throw new Error("users failed");
    const d = await r.json();
    setUsers(d.users);
  };
  const fetchAttempts = async (p = attemptsPage, ps = attemptsPageSize) => {
    const r = await fetch(`/api/admin/attempts?page=${p}&pageSize=${ps}`);
    if (!r.ok) throw new Error("attempts failed");
    const d = await r.json();
    setAttempts(d.attempts);
    setAttemptsTotal(d.total);
    setAttemptsPage(d.page);
  };
  const fetchReports = async (f = reportFilter, p = reportsPage) => {
    const r = await fetch(`/api/admin/reports?status=${f === "all" ? "" : f}&page=${p}&pageSize=${PAGE_SIZE}`);
    if (!r.ok) throw new Error("reports failed");
    const d = await r.json();
    setReports(d.reports);
    setReportsTotal(d.total);
    setReportsPage(d.page);
    setOpenReports(d.open);
  };
  const fetchPayments = async (f = paymentFilter) => {
    const r = await fetch(`/api/admin/payments${f === "all" ? "" : `?status=${f}`}`);
    if (!r.ok) throw new Error("payments failed");
    const d = await r.json();
    setPayments(d.requests);
    setPendingPayments(d.pending);
  };
  const fetchAnnouncements = async () => {
    const r = await fetch("/api/admin/announcements");
    if (!r.ok) throw new Error("announcements failed");
    const d = await r.json();
    setAnnouncements(d.announcements || []);
  };
  const fetchAnalytics = async () => {
    const r = await fetch("/api/admin/analytics");
    if (!r.ok) throw new Error("analytics failed");
    setAnalytics(await r.json());
  };
  const fetchActivity = async () => {
    const r = await fetch("/api/admin/v2-activity");
    if (!r.ok) throw new Error("activity failed");
    setActivity(await r.json());
  };
  const fetchAnnUsers = async (search = annUserQ) => {
    const r = await fetch(`/api/admin/users?q=${encodeURIComponent(search)}`);
    if (!r.ok) throw new Error("users failed");
    const d = await r.json();
    setAnnUsers(d.users);
    setAnnUserMap((prev) => {
      const next = { ...prev };
      for (const u of d.users as UserRow[]) next[u.id] = u.phone || u.email || u.id;
      return next;
    });
  };

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        await Promise.all([fetchStats(), fetchUsers(""), fetchAttempts(), fetchReports("OPEN"), fetchPayments("PENDING")]);
        fetchAnalytics().catch(() => {});
      } catch (e: any) {
        setErr(e.message || "Алдаа");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    const ids = [...new Set(reports.map((r) => r.questionId).filter(Boolean))];
    if (ids.length === 0) { setReportQ({}); return; }
    let alive = true;
    (async () => {
      try {
        const qs = await fetchQuestionsByIds(ids);
        if (!alive) return;
        const m: Record<string, { question: string; source?: string }> = {};
        for (const x of qs) m[x.id] = { question: x.question, source: x.source };
        setReportQ(m);
      } catch { /* keep placeholders */ }
    })();
    return () => { alive = false; };
  }, [reports]);

  useEffect(() => {
    if (tab !== "activity") return;
    fetchActivity().catch(() => {});
    const t = setInterval(() => fetchActivity().catch(() => {}), 20000);
    return () => clearInterval(t);
  }, [tab]);

  const select = (id: TabId) => {
    setTab(id);
    setNavOpen(false);
    if (id === "reports") fetchReports();
    if (id === "payments") fetchPayments();
    if (id === "overview" && !analytics) fetchAnalytics().catch(() => {});
    if (id === "announcements") {
      fetchAnnouncements();
      fetchAnnUsers();
    }
  };

  const setReportStatus = async (id: string, status: "OPEN" | "RESOLVED") => {
    const r = await fetch(`/api/admin/reports/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
    if (!r.ok) { alert("Амжилтгүй"); return; }
    const leaves = !(reportFilter === "all" || reportFilter === status);
    await fetchReports(reportFilter, leaves && reports.length === 1 && reportsPage > 1 ? reportsPage - 1 : reportsPage);
  };
  const delReport = async (id: string) => {
    if (!confirm("Мэдээллийг устгах уу?")) return;
    const r = await fetch(`/api/admin/reports/${id}`, { method: "DELETE" });
    if (!r.ok) { alert("Амжилтгүй"); return; }
    await fetchReports(reportFilter, reports.length === 1 && reportsPage > 1 ? reportsPage - 1 : reportsPage);
  };

  const publishAnnouncement = async () => {
    const body = annBody.trim();
    if (body.length < 3) return;
    if (annMode === "picked" && annPicked.length === 0) return;
    setAnnSaving(true);
    try {
      const r = await fetch("/api/admin/announcements", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body, userIds: annMode === "picked" ? annPicked : [] }) });
      if (!r.ok) { alert((await r.json()).error || "Амжилтгүй"); return; }
      const d = await r.json();
      setAnnouncements((prev) => [d.announcement, ...prev]);
      setAnnBody("");
      setAnnPicked([]);
    } finally {
      setAnnSaving(false);
    }
  };
  const delAnnouncement = async (id: string) => {
    if (!confirm("Мэдэгдлийг устгах уу?")) return;
    const r = await fetch(`/api/admin/announcements?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!r.ok) { alert("Амжилтгүй"); return; }
    setAnnouncements((prev) => prev.filter((a) => a.id !== id));
  };

  const toggleRole = async (u: UserRow) => {
    const next = u.role === "ADMIN" ? "USER" : "ADMIN";
    if (!confirm(`${u.phone || u.email} → ${next} болгох уу?`)) return;
    const r = await fetch("/api/admin/users", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: u.id, role: next }) });
    if (!r.ok) { alert("Амжилтгүй"); return; }
    setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, role: next } : x)));
  };
  const togglePaid = async (u: UserRow) => {
    const next = !u.paidAt;
    if (!confirm(`${u.phone || u.email} → төлбөртэй эрх ${next ? "НЭЭХ" : "ХААХ"} уу?`)) return;
    const r = await fetch("/api/admin/users", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: u.id, paid: next }) });
    if (!r.ok) { alert("Амжилтгүй"); return; }
    const d = await r.json();
    setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, paidAt: d.user.paidAt } : x)));
  };
  const decidePayment = async (id: string, action: "approve" | "reject") => {
    if (!confirm(action === "approve" ? "Төлбөр баталгаажиж, эрхийг НЭЭХ үү?" : "Хүсэлтийг татгалзах уу?")) return;
    const r = await fetch("/api/admin/payments", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action }) });
    if (!r.ok) { alert("Амжилтгүй"); return; }
    fetchPayments();
    fetchUsers();
  };
  const delUser = async (u: UserRow) => {
    if (!confirm(`${u.phone || u.email} устгах уу?`)) return;
    const r = await fetch(`/api/admin/users?id=${u.id}`, { method: "DELETE" });
    if (!r.ok) { const d = await r.json(); alert(d.error || "Устгаж чадсангүй"); return; }
    setUsers((prev) => prev.filter((x) => x.id !== u.id));
  };

  const dayGroups = useMemo(() => {
    const m = new Map<string, any[]>();
    for (const a of attempts) {
      const d = new Date(a.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const arr = m.get(key);
      if (arr) arr.push(a);
      else m.set(key, [a]);
    }
    return Array.from(m.entries()).map(([key, items]) => ({ key, title: dayTitle(key), items }));
  }, [attempts]);

  if (loading) return <div className="mx-auto max-w-7xl px-3 sm:px-6 py-8"><p className="text-sm text-zinc-500">Ачаалж байна…</p></div>;
  if (err) return <div className="mx-auto max-w-7xl px-3 sm:px-6 py-8"><p className="text-sm text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 dark:bg-rose-400/10 dark:border-rose-400/30 dark:text-rose-400">{err}</p></div>;

  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
  const current = SECTIONS.find((s) => s.id === tab) || SECTIONS[0];
  const errCount = stats?.questions.errors?.length || 0;
  const maxMain = stats ? Math.max(1, ...Object.values(stats.questions.byMain)) : 1;
  const sourcesSorted = stats ? [...stats.questions.sources].sort((a, b) => collator.compare(a.file, b.file)) : [];
  const srcPages = Math.max(1, Math.ceil(sourcesSorted.length / SRC_PAGE_SIZE));
  const srcSafe = Math.min(Math.max(1, srcPage), srcPages);
  const srcRows = sourcesSorted.slice((srcSafe - 1) * SRC_PAGE_SIZE, srcSafe * SRC_PAGE_SIZE);
  const navMeta: Record<TabId, { badge: number; tone: "amber" | "rose" }> = {
    overview: { badge: 0, tone: "rose" },
    activity: { badge: 0, tone: "rose" },
    users: { badge: 0, tone: "rose" },
    payments: { badge: pendingPayments, tone: "amber" },
    attempts: { badge: 0, tone: "rose" },
    questions: { badge: errCount, tone: "rose" },
    reports: { badge: openReports, tone: "rose" },
    announcements: { badge: 0, tone: "rose" },
    settings: { badge: 0, tone: "amber" },
  };

  const navList = (onPick: (id: TabId) => void) => (
    <nav className="grid gap-1">
      {SECTIONS.map((s) => (
        <NavItem key={s.id} active={tab === s.id} icon={ICONS[s.id]} label={s.label} badge={navMeta[s.id].badge} tone={navMeta[s.id].tone} onClick={() => onPick(s.id)} />
      ))}
    </nav>
  );

  const SEVEN_D = 7 * 24 * 60 * 60 * 1000;
  const filteredUsers = users.filter((u) => {
    if (userFilter === "paid") return !!u.paidAt;
    if (userFilter === "dormant") return u._count.attempts === 0;
    if (userFilter === "single") return u._count.attempts === 1;
    if (userFilter === "active") return !!u.lastSeen && Date.now() - new Date(u.lastSeen).getTime() < SEVEN_D;
    return true;
  });

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 py-6 sm:py-8">
      {/* mobile top bar */}
      <div className="flex items-center gap-3 lg:hidden">
        <button onClick={() => setNavOpen(true)} aria-label="Цэс нээх" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-white dark:border-white/15 dark:bg-white/[0.04]">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-5 w-5"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
        </button>
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-400 dark:text-zinc-500">Админ</p>
          <h1 className="truncate text-lg font-bold leading-tight">{current.label}</h1>
        </div>
        <Link href="/" aria-label="Нүүр" className="ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-white dark:border-white/15 dark:bg-white/[0.04]">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5"><path d="M3 10.5L12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /></svg>
        </Link>
      </div>

      {/* mobile drawer */}
      {navOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button aria-label="Хаах" onClick={() => setNavOpen(false)} className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
          <div className="relative flex h-full w-72 max-w-[82%] flex-col overflow-y-auto border-r border-zinc-200 bg-white p-4 shadow-xl dark:border-white/10 dark:bg-[#0c0c14]">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-bold">Админ панель</p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Lexlab удирдлага</p>
              </div>
              <button onClick={() => setNavOpen(false)} aria-label="Хаах" className="flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200 dark:border-white/15">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-4 w-4"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </div>
            <div className="mt-4 flex-1">{navList(select)}</div>
            <div className="mt-4 grid gap-1.5 border-t border-zinc-200 pt-4 dark:border-white/10">
              <Link href="/" className="rounded-full border border-zinc-200 px-4 py-2 text-center text-xs hover:bg-zinc-50 dark:border-white/15 dark:hover:bg-white/5">Нүүр</Link>
              <Link href="/exams/lawyer/2026/browse" className="rounded-full border border-zinc-200 px-4 py-2 text-center text-xs hover:bg-zinc-50 dark:border-white/15 dark:hover:bg-white/5">Сорилго</Link>
            </div>
          </div>
        </div>
      )}

      <div className="lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start lg:gap-6">
        {/* desktop sidebar */}
        <aside className="hidden lg:sticky lg:top-24 lg:flex lg:flex-col lg:rounded-2xl lg:border lg:border-zinc-200 lg:bg-white lg:p-3 dark:lg:border-white/10 dark:lg:bg-white/[0.04]">
          <div className="px-2 pb-3 pt-1">
            <p className="text-sm font-bold">Админ панель</p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Lexlab удирдлага</p>
          </div>
          {navList(select)}
          <div className="mt-3 grid gap-1.5 border-t border-zinc-200 pt-3 dark:border-white/10">
            <Link href="/" className="rounded-full border border-zinc-200 px-4 py-2 text-center text-xs hover:bg-zinc-50 dark:border-white/15 dark:hover:bg-white/5">Нүүр</Link>
            <Link href="/exams/lawyer/2026/browse" className="rounded-full border border-zinc-200 px-4 py-2 text-center text-xs hover:bg-zinc-50 dark:border-white/15 dark:hover:bg-white/5">Сорилго</Link>
          </div>
        </aside>

        <main className="mt-4 min-w-0 lg:mt-0">
          <div className="hidden lg:flex items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold">{current.label}</h1>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">{current.desc}</p>
            </div>
          </div>

          {tab === "overview" && stats && (
            <div className="grid grid-cols-1 gap-4 lg:mt-4">
              {(pendingPayments > 0 || openReports > 0 || errCount > 0) && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {pendingPayments > 0 && <AlertCard tone="amber" title={`${pendingPayments} төлбөр хүлээгдэж байна`} desc="Баталгаажуулбал хэрэглэгчийн эрх нээгдэнэ" cta="Төлбөр рүү →" onClick={() => select("payments")} />}
                  {openReports > 0 && <AlertCard tone="indigo" title={`${openReports} мэдээлэл нээлттэй`} desc="Хэрэглэгчдийн мэдээлсэн алдааг шалгана уу" cta="Мэдээлэл рүү →" onClick={() => select("reports")} />}
                  {errCount > 0 && <AlertCard tone="rose" title={`${errCount} алдаатай сорилго`} desc="Хариулт эсвэл сонголтын тоо буруу байна" cta="Сорилгууд руу →" onClick={() => select("questions")} />}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3">
                <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:bg-white/[0.04] dark:border-white/10"><p className="text-2xl font-bold">{stats.questions.total}</p><p className="text-xs text-zinc-500">Сорилго</p></div>
                <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:bg-white/[0.04] dark:border-white/10"><p className="text-2xl font-bold">{stats.users}</p><p className="text-xs text-zinc-500">Хэрэглэгч</p></div>
                <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:bg-white/[0.04] dark:border-white/10"><p className="text-2xl font-bold">{stats.attempts}</p><p className="text-xs text-zinc-500">Оролдлого</p></div>
                <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:bg-white/[0.04] dark:border-white/10"><p className="text-2xl font-bold">{stats.comments}</p><p className="text-xs text-zinc-500">Сэтгэгдэл</p></div>
                <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:bg-white/[0.04] dark:border-white/10"><p className="text-2xl font-bold">{stats.saved}</p><p className="text-xs text-zinc-500">Хадгалсан хариу</p></div>
                <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:bg-white/[0.04] dark:border-white/10"><p className="text-2xl font-bold">{stats.otps}</p><p className="text-xs text-zinc-500">OTP</p></div>
              </div>

              <div className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 dark:bg-white/[0.04] dark:border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-sm">Хандалт — зочид ба гишүүд</h3>
                  <span className="text-[11px] text-zinc-500">сүүлийн 30 хоног</span>
                </div>
                {!analytics ? (
                  <p className="py-6 text-center text-xs text-zinc-500">Ачаалж байна… (шинэ хяналт дөнгөж суусан бол эхний хандалтаар тоо гарна)</p>
                ) : (
                  <>
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <MiniTile value={analytics.visits.todayViews} label="Өнөөдөр үзэлт" sub={`${analytics.visits.todayUniques} зочин`} />
                      <MiniTile value={analytics.visits.total30d} label="Нийт үзэлт" sub="30 хоног" />
                      <MiniTile value={analytics.visits.unique30d} label="Өвөрмөц зочин" sub="30 хоног" />
                      <MiniTile
                        value={analytics.visits.total30d > 0 ? `${Math.round((analytics.visits.guestViews / analytics.visits.total30d) * 100)}%` : "—"}
                        label="Зочдын хувь"
                        sub={`${analytics.visits.guestViews} зочин · ${analytics.visits.memberViews} гишүүн`}
                      />
                    </div>
                    <div className="mt-3">
                      <Bars points={analytics.visits.perDay.map((d) => ({ label: d.day, value: d.views }))} emptyHint="Хандалт бүртгэгдээгүй байна" />
                    </div>
                    {analytics.visits.total30d > 0 && (
                      <>
                        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-white/10">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500"
                            style={{ width: `${Math.round((analytics.visits.guestViews / analytics.visits.total30d) * 100)}%` }}
                            title={`Зочин ${analytics.visits.guestViews} · Гишүүн ${analytics.visits.memberViews}`}
                          />
                        </div>
                        <p className="mt-1 text-[11px] text-zinc-500">🟧 Зочин (нэвтрээгүй) · 🟪 Гишүүн (нэвтэрсэн)</p>
                      </>
                    )}
                    {analytics.visits.topPages.length > 0 && (
                      <div className="mt-3 grid grid-cols-1 gap-1.5">
                        {analytics.visits.topPages.map((p) => (
                          <div key={p.path} className="flex items-center justify-between gap-2 rounded-xl bg-zinc-50 px-3 py-1.5 dark:bg-white/5">
                            <span className="min-w-0 truncate font-mono text-xs">{p.path}</span>
                            <b className="shrink-0 text-xs tabular-nums">{p.views}</b>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 dark:bg-white/[0.04] dark:border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-sm">Идэвх — оролдож байна уу, орхив уу</h3>
                  <span className="text-[11px] text-zinc-500">шалгалтын оролдлогоор</span>
                </div>
                {!analytics ? (
                  <p className="py-6 text-center text-xs text-zinc-500">Ачаалж байна…</p>
                ) : (
                  <>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      <MiniTile value={analytics.engagement.dau} label="Өнөөдөр идэвхтэй" sub="DAU" />
                      <MiniTile value={analytics.engagement.wau} label="7 хоногт" sub="WAU" />
                      <MiniTile value={analytics.engagement.mau} label="30 хоногт" sub="MAU" />
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <MiniTile value={analytics.engagement.buckets.active7d} label="Идэвхтэй 7х" sub="шалгалт өгсөн" />
                      <MiniTile value={analytics.engagement.buckets.singleTry} label="1 удаа оролдсон" sub="орхиж магадгүй" />
                      <MiniTile value={analytics.engagement.buckets.dormant} label="Огт шалгалт өгөөгүй" sub="зүгээр бүртгүүлсэн" />
                      <MiniTile value={analytics.engagement.buckets.idle30d} label="30+ хоног сул" sub="эргэж ирээгүй" />
                    </div>
                    <div className="mt-3">
                      <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Өдөр тутмын шалгалт</p>
                      <Bars points={analytics.engagement.attemptsPerDay.map((d) => ({ label: d.day, value: d.count }))} emptyHint="Оролдлого бүртгэгдээгүй байна" />
                    </div>
                    <div className="mt-3">
                      <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Өдөр тутмын бүртгэл</p>
                      <Bars points={analytics.users.newPerDay.map((d) => ({ label: d.day, value: d.count }))} emptyHint="Бүртгэл бүртгэгдээгүй байна" />
                    </div>
                    <p className="mt-2 text-[11px] text-zinc-500">
                      Нэг хэрэглэгчид дунджаар {analytics.engagement.avgAttempts} шалгалт · Төлбөртэй {analytics.engagement.paidRate}% · Өнөөдөр +{analytics.users.newToday} · 7 хоногт +{analytics.users.new7d}
                    </p>
                  </>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 dark:bg-white/[0.04] dark:border-white/10">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-sm">Сүүлийн хэрэглэгчид</h3>
                    <button onClick={() => select("users")} className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-300">Бүгдийг →</button>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-2">
                    {(stats.recentUsers || []).map((u) => (
                      <div key={u.id} className="flex items-center justify-between gap-2 rounded-xl bg-zinc-50 px-3 py-2 dark:bg-white/5">
                        <div className="min-w-0">
                          <p className="truncate font-mono text-xs">{u.phone || u.email}</p>
                          <p className="text-[11px] text-zinc-500">{new Date(u.createdAt).toLocaleDateString("mn-MN")}</p>
                        </div>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${u.role === "ADMIN" ? "bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300" : "bg-zinc-100 dark:bg-white/5"}`}>{u.role}</span>
                      </div>
                    ))}
                    {(stats.recentUsers || []).length === 0 && <p className="py-4 text-center text-sm text-zinc-500">Хэрэглэгч алга</p>}
                  </div>
                </div>

                <div className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 dark:bg-white/[0.04] dark:border-white/10">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-sm">Сүүлийн оролдлогууд</h3>
                    <button onClick={() => select("attempts")} className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-300">Бүгдийг →</button>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-2">
                    {(stats.recentAttempts || []).map((a) => (
                      <div key={a.id} className="flex items-center justify-between gap-2 rounded-xl bg-zinc-50 px-3 py-2 dark:bg-white/5">
                        <div className="min-w-0">
                          <p className="truncate font-mono text-xs">{a.user?.phone || a.user?.email || "—"}</p>
                          <p className="truncate text-[11px] text-zinc-500">{a.category} · {new Date(a.createdAt).toLocaleDateString("mn-MN")}</p>
                        </div>
                        <b className="shrink-0 text-xs">{a.score}/{a.total}</b>
                      </div>
                    ))}
                    {(stats.recentAttempts || []).length === 0 && <p className="py-4 text-center text-sm text-zinc-500">Оролдлого алга</p>}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 dark:bg-white/[0.04] dark:border-white/10">
                <h3 className="font-semibold text-sm">Ангиллаар (main)</h3>
                <div className="mt-3 grid grid-cols-1 gap-3">
                  {Object.entries(stats.questions.byMain).sort((a, b) => b[1] - a[1]).map(([k, v]) => (
                    <div key={k}>
                      <div className="flex justify-between gap-2 text-sm">
                        <span className="min-w-0 truncate">{k}</span>
                        <b className="shrink-0">{v}</b>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-white/10">
                        <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" style={{ width: `${Math.round((v / maxMain) * 100)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === "activity" && (
            <div className="grid grid-cols-1 gap-4 lg:mt-4">
              <div className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 dark:bg-white/[0.04] dark:border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    </span>
                    <h3 className="text-sm font-semibold">Одоо v2 дотор</h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="hidden text-[11px] text-zinc-500 sm:inline">20с тутам шинэчлэгдэнэ</span>
                    <button onClick={() => fetchActivity().catch(() => {})} className="rounded-full border border-zinc-200 px-3 py-1 text-[11px] font-medium hover:bg-zinc-50 dark:border-white/15 dark:hover:bg-white/5 min-h-[32px]">Сэргээх</button>
                  </div>
                </div>
                {!activity ? (
                  <p className="py-6 text-center text-xs text-zinc-500">Ачаалж байна…</p>
                ) : activity.active.length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-500">Одоогоор хэн ч v2 хуудсан дээр ажиллахгүй байна</p>
                ) : (
                  <div className="mt-3 grid grid-cols-1 gap-2">
                    {activity.active.map((a, i) => (
                      <div key={`${a.phone}-${i}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-emerald-50/60 px-3 py-2 dark:bg-emerald-400/[0.07]">
                        <span className="font-mono text-xs">{a.phone}</span>
                        {a.state === "run" ? (
                          <>
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${a.mode === "exam" ? "bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300" : "bg-indigo-100 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300"}`}>
                              {a.mode === "exam" ? "Шалгалт" : "Сургалт"}
                            </span>
                            {a.label && <span className="max-w-[220px] min-w-0 truncate text-[11px] text-zinc-600 dark:text-zinc-300">{a.label}</span>}
                            <span className="text-[11px] text-zinc-500 tabular-nums">{a.total > 0 ? `${a.idx + 1}/${a.total} · ` : ""}{a.answered} хариулсан</span>
                          </>
                        ) : (
                          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-white/5 dark:text-zinc-300">Сорилго төв</span>
                        )}
                        <span className="ml-auto text-[11px] text-zinc-400">{fmtAgo(a.updatedAt)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <MiniTile value={activity?.today.v2Views ?? "—"} label="Өнөөдөр v2 үзэлт" sub={activity ? `${activity.today.v2Uniques} unique · өчигдөр ${activity.today.yViews}` : undefined} />
                <MiniTile value={activity?.today.activeUsers24h ?? "—"} label="Гишүүн идэвхтэй" sub="сүүлийн 24 цаг" />
                <MiniTile value={activity?.today.started ?? "—"} label="Сорилт эхэлсэн" sub={activity ? `Сургалт ${activity.today.studyStarted} · Шалгалт ${activity.today.examStarted} · өчигдөр ${activity.today.yStarted}` : undefined} />
                <MiniTile value={activity?.today.finished ?? "—"} label="Дуусгасан" sub={activity ? `өчигдөр ${activity.today.yFinished}` : undefined} />
              </div>

              <div className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 dark:bg-white/[0.04] dark:border-white/10">
                <h3 className="text-sm font-semibold">Өнөөдрийн үйл явдал</h3>
                {!activity ? (
                  <p className="py-6 text-center text-xs text-zinc-500">Ачаалж байна…</p>
                ) : activity.feed.length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-500">Өнөөдөр бүртгэгдсэн үйл явдал алга</p>
                ) : (
                  <div className="mt-3 grid grid-cols-1 gap-1.5">
                    {activity.feed.map((e) => (
                      <div key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 rounded-xl bg-zinc-50 px-3 py-1.5 dark:bg-white/5">
                        <span className="w-10 shrink-0 text-[11px] text-zinc-400 tabular-nums">{new Date(e.createdAt).toLocaleTimeString("mn-MN", { hour: "2-digit", minute: "2-digit" })}</span>
                        <span className="font-mono text-xs">{e.phone}</span>
                        <span className={`text-[11px] font-medium ${e.type === "run_finish" ? "text-emerald-600 dark:text-emerald-300" : "text-indigo-600 dark:text-indigo-300"}`}>
                          {e.type === "run_finish" ? "Дуусгасан" : "Эхлүүлсэн"}
                        </span>
                        <span className="text-[11px] text-zinc-500">{e.mode === "exam" ? "Шалгалт" : "Сургалт"}{e.label ? ` · ${e.label}` : ""}</span>
                        <span className="ml-auto text-[11px] text-zinc-400 tabular-nums">
                          {e.type === "run_finish" ? `${e.score ?? 0}/${e.total}` : `${e.total} асуулт`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 dark:bg-white/[0.04] dark:border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">Сүүлийн 24 цагт v2-д</h3>
                  <span className="text-[11px] text-zinc-500">{activity?.recent.length ?? 0} гишүүн</span>
                </div>
                {!activity ? (
                  <p className="py-6 text-center text-xs text-zinc-500">Ачаалж байна…</p>
                ) : activity.recent.length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-500">Сүүлийн 24 цагт идэвх алга</p>
                ) : (
                  <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {activity.recent.slice(0, 20).map((a, i) => (
                      <div key={`${a.phone}-${i}`} className="flex items-center justify-between gap-2 rounded-xl bg-zinc-50 px-3 py-1.5 dark:bg-white/5">
                        <span className="min-w-0 truncate font-mono text-xs">{a.phone}</span>
                        <span className="shrink-0 text-[11px] text-zinc-500">{a.state === "run" ? (a.mode === "exam" ? "Шалгалт" : "Сургалт") : "Төв"} · {fmtAgo(a.updatedAt)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "users" && (
            <div className="mt-4 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 dark:bg-white/[0.04] dark:border-white/10">
              <div className="flex flex-col sm:flex-row gap-2">
                <input value={q} onChange={(e)=>setQ(e.target.value)} onKeyDown={(e)=>{ if(e.key==='Enter') fetchUsers(); }} placeholder="Хайх: утас / имэйл" className="flex-1 rounded-xl border border-zinc-200 px-4 py-3 sm:py-2.5 text-sm dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-indigo-400/60 min-h-[44px]" />
                <button onClick={()=>fetchUsers()} className="rounded-full bg-indigo-600 px-5 py-3 sm:py-2.5 text-sm text-white shadow-sm shadow-indigo-600/30 hover:bg-indigo-500 dark:bg-gradient-to-r dark:from-indigo-500 dark:to-violet-500 dark:text-white dark:shadow-lg dark:shadow-indigo-950/40 dark:hover:from-indigo-400 dark:hover:to-violet-400 min-h-[44px]">Хайх</button>
              </div>
              <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {(["all", "active", "single", "dormant", "paid"] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setUserFilter(f)}
                    className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-[11px] sm:text-xs min-h-[32px] ${userFilter === f ? "bg-indigo-600 text-white border-transparent dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-1 dark:ring-inset dark:ring-indigo-400/25" : "border-zinc-200 dark:border-white/15"}`}
                  >
                    {f === "all" ? `Бүгд · ${users.length}` : f === "active" ? "Идэвхтэй 7х" : f === "single" ? "1 удаа оролдсон" : f === "dormant" ? "Огт идэвхгүй" : "Төлбөртэй"}
                  </button>
                ))}
              </div>
              {userFilter !== "all" && <p className="mt-1.5 text-[11px] text-zinc-500">{filteredUsers.length} хэрэглэгч</p>}
              <div className="mt-4 grid gap-2">
                {filteredUsers.map(u=>(
                  <div key={u.id} className="rounded-xl border border-zinc-200 p-3 transition hover:bg-zinc-50/70 sm:p-3.5 dark:border-white/10 dark:hover:bg-white/[0.03]">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                      <div className="flex min-w-0 items-center gap-3 lg:w-[300px] lg:shrink-0 xl:w-[340px]">
                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${u.paidAt ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300" : "bg-zinc-100 text-zinc-500 dark:bg-white/10 dark:text-zinc-300"}`}>
                          {u.phone ? u.phone.replace(/[^0-9]/g, "").slice(-2) : (u.email[0] || "?").toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate font-mono text-[13px] font-semibold">{u.phone || u.email}</p>
                            {u.role === "ADMIN" && <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-medium text-violet-700 dark:bg-violet-400/15 dark:text-violet-300">ADMIN</span>}
                            {u.paidAt && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300">💰 2026 эрхтэй</span>}
                          </div>
                          <p className="truncate text-xs text-zinc-500">{u.email}</p>
                          <p className="text-[11px] text-zinc-400">Бүртгүүлсэн: {new Date(u.createdAt).toLocaleDateString("mn-MN")}</p>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2 lg:flex-1">
                        <div className="rounded-lg bg-zinc-50 px-2.5 py-1.5 dark:bg-white/5">
                          <p className="text-[10px] uppercase tracking-wide text-zinc-400">Шалгалт</p>
                          <p className="text-[13px] font-semibold tabular-nums">{u._count.attempts}</p>
                        </div>
                        <div className="rounded-lg bg-zinc-50 px-2.5 py-1.5 dark:bg-white/5">
                          <p className="text-[10px] uppercase tracking-wide text-zinc-400">Сүүлийн оноо</p>
                          <p className="text-[13px] font-semibold tabular-nums">{u.lastScore ? `${u.lastScore.score}/${u.lastScore.total}` : "—"}</p>
                        </div>
                        <div className="rounded-lg bg-zinc-50 px-2.5 py-1.5 dark:bg-white/5" title={u.lastSeen ? new Date(u.lastSeen).toLocaleString("mn-MN") : "Идэвх бүртгэгдээгүй"}>
                          <p className="text-[10px] uppercase tracking-wide text-zinc-400">Идэвх</p>
                          <p className="truncate text-[13px] font-semibold">{fmtAgo(u.lastSeen)}</p>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 lg:flex lg:shrink-0">
                        <button onClick={()=>togglePaid(u)} className="rounded-full border border-zinc-200 px-3 py-2 text-xs hover:bg-zinc-50 dark:border-white/15 dark:hover:bg-white/5 min-h-[40px] lg:min-h-[36px]">{u.paidAt ? '2026 эрх хаах' : '2026 эрх нээх'}</button>
                        <button onClick={()=>toggleRole(u)} className="rounded-full border border-zinc-200 px-3 py-2 text-xs hover:bg-zinc-50 dark:border-white/15 dark:hover:bg-white/5 min-h-[40px] lg:min-h-[36px]">{u.role==='ADMIN' ? 'USER болгох' : 'ADMIN болгох'}</button>
                        <button onClick={()=>delUser(u)} className="rounded-full border border-rose-200 px-3 py-2 text-xs text-rose-600 hover:bg-rose-50 dark:border-rose-400/30 dark:text-rose-400 dark:hover:bg-rose-400/10 min-h-[40px] lg:min-h-[36px]">Устгах</button>
                      </div>
                    </div>
                  </div>
                ))}
                {filteredUsers.length===0 && <p className="text-sm text-zinc-500 text-center py-6">Хэрэглэгч алга</p>}
              </div>
            </div>
          )}

          {tab === "questions" && stats && (
            <div className="mt-4 grid gap-4">
            {(stats.questions.errors?.length || 0) > 0 && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 sm:p-5 dark:bg-rose-400/10 dark:border-rose-400/30">
                <h3 className="font-semibold text-sm text-rose-700 dark:text-rose-300">Алдаатай сорилго ({stats.questions.errors.length})</h3>
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-300">Хариултын индекс буруу эсвэл 4-өөс өөр сонголттой — JSON файл дээр нь засаарай. Файл тус бүрээр бүлэглэв.</p>
                <div className="mt-3 space-y-2">
                  {Object.entries(
                    stats.questions.errors.reduce<Record<string, ErrorRow[]>>((m, r) => {
                      (m[r.file] = m[r.file] || []).push(r);
                      return m;
                    }, {})
                  )
                    .sort(([a], [b]) => collator.compare(a, b))
                    .map(([file, rows]) => (
                    <details key={file} className="overflow-hidden rounded-xl border border-rose-200 bg-white dark:bg-white/[0.04] dark:border-rose-400/30">
                      <summary className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-sm min-h-[44px]">
                        <span className="break-all font-medium">{file}</span>
                        <span className="shrink-0 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-medium text-white">{rows.length}</span>
                      </summary>
                      <div className="space-y-2 border-t border-rose-100 p-3 dark:border-rose-400/30">
                        {rows.map((r) => (
                          <div key={`${r.file}::${r.id}`}>
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-medium text-white">{r.reason}</span>
                              <span className="font-mono text-[10px] text-zinc-500">{r.id} · {r.optionsCount} сонголт</span>
                            </div>
                            <p className="mt-1.5 text-[13px] font-medium leading-snug break-words">{r.question}</p>
                            {r.subCategory ? <p className="mt-1 text-[11px] text-zinc-500 break-all">{r.subCategory}</p> : null}
                          </div>
                        ))}
                      </div>
                    </details>
                  ))}
                </div>
              </div>
            )}
            <div className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 dark:bg-white/[0.04] dark:border-white/10">
              <p className="text-sm text-zinc-600 dark:text-zinc-400">Нийт {stats.questions.total} сорилго. Жагсаалтыг дэлгэрэнгүй харах бол <Link href="/exams/lawyer/2026/browse" className="underline">Бүх сорилго</Link> руу орно уу. Доор файл тус бүрээр харуулав.</p>
              {fixedKeys.size > 0 && (
                <p className="mt-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">Зассан: {fixedKeys.size} файл — админд /browse шүүлтүүрт ногооноор харагдана.</p>
              )}
              <div className="mt-3 space-y-2">
                {srcRows.map(s=>{
                  const { category, subCategory } = pairFromRel(s.file);
                  const fixed = fixedKeys.has(fixKey(category, subCategory));
                  return (
                  <div key={s.file} className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm ${fixed ? "border-emerald-300 bg-emerald-50/60 dark:border-emerald-400/30 dark:bg-emerald-400/10" : "border-zinc-200 dark:border-white/10"}`}>
                    <span className={`min-w-0 break-all ${fixed ? "text-emerald-700 dark:text-emerald-300" : ""}`}>{s.file}</span>
                    <div className="flex shrink-0 items-center gap-2">
                      <b className="tabular-nums">{s.count}</b>
                      <button
                        onClick={() => toggleFix(s.file)}
                        aria-pressed={fixed}
                        title={fixed ? "Зассан тэмдэглэгээг авах" : "Зассан гэж тэмдэглэх"}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium min-h-[36px] ${fixed ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-400/30 dark:bg-emerald-500/20 dark:text-emerald-200" : "border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-white/15 dark:text-zinc-300 dark:hover:bg-white/5"}`}
                      >
                        {fixed ? "✓ Зассан" : "Зассан"}
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
              <Pager page={srcSafe} pageSize={SRC_PAGE_SIZE} total={sourcesSorted.length} onChange={setSrcPage} />
            </div>
            </div>
          )}

          {tab === "reports" && (
            <div className="mt-4 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 dark:bg-white/[0.04] dark:border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-sm">Хэрэглэгчдийн мэдээлсэн алдаа{openReports > 0 ? ` · ${openReports} нээлттэй` : ""}</h3>
                <div className="flex gap-1.5">
                  {(["OPEN", "RESOLVED", "all"] as const).map((f) => (
                    <button
                      key={f}
                      onClick={() => { setReportFilter(f); fetchReports(f, 1); }}
                      className={`rounded-full border px-3 py-1.5 text-[11px] sm:text-xs min-h-[32px] ${reportFilter === f ? "bg-indigo-600 text-white dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-1 dark:ring-inset dark:ring-indigo-400/25" : "border-zinc-200 dark:border-white/15"}`}
                    >
                      {f === "OPEN" ? "Нээлттэй" : f === "RESOLVED" ? "Шийдэгдсэн" : "Бүгд"}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-3 grid gap-2">
                {reports.map((r) => (
                  <div key={r.id} className="rounded-xl border border-zinc-200 p-3 dark:border-white/10">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${r.status === "OPEN" ? "bg-indigo-600 text-white dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-1 dark:ring-inset dark:ring-indigo-400/25" : "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300"}`}>
                          {r.status === "OPEN" ? "Нээлттэй" : "Шийдэгдсэн"}
                        </span>
                        <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] dark:bg-white/5">{REPORT_TYPES[r.type] || r.type}</span>
                      </div>
                      <span className="font-mono text-[10px] text-zinc-500 break-all">{r.questionId}</span>
                    </div>
                    <p className="mt-1.5 text-[13px] leading-snug break-words whitespace-pre-wrap">{r.message}</p>
                    <div className="mt-2 rounded-xl bg-zinc-50 px-3 py-2 dark:bg-white/5">
                      <p className="text-[10px] font-medium uppercase tracking-wide text-zinc-400 dark:text-zinc-500">Сорилго</p>
                      <p className="mt-0.5 text-[12px] leading-snug break-words">{reportQ[r.questionId]?.question || "…"}</p>
                      {reportQ[r.questionId]?.source && <p className="mt-1 break-all font-mono text-[10px] text-zinc-400 dark:text-zinc-500">📄 {reportQ[r.questionId].source}</p>}
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-500">{r.user?.phone || r.user?.name || r.user?.email} · {new Date(r.createdAt).toLocaleString("mn-MN")}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {QUESTION_EDITING && (
                        <button onClick={() => setEditReport(r)} className="rounded-full border border-zinc-200 px-4 py-1.5 text-[11px] sm:text-xs min-h-[32px] hover:bg-zinc-50 dark:border-white/15 dark:hover:bg-white/5">✎ Сорилго засах</button>
                      )}
                      {r.status === "OPEN" ? (
                        <button onClick={() => setReportStatus(r.id, "RESOLVED")} className="rounded-full bg-indigo-600 px-4 py-1.5 text-[11px] sm:text-xs text-white shadow-sm shadow-indigo-600/30 hover:bg-indigo-500 dark:bg-gradient-to-r dark:from-indigo-500 dark:to-violet-500 dark:text-white dark:shadow-lg dark:shadow-indigo-950/40 dark:hover:from-indigo-400 dark:hover:to-violet-400 min-h-[32px]">Шийдэгдсэн болгох</button>
                      ) : (
                        <button onClick={() => setReportStatus(r.id, "OPEN")} className="rounded-full border border-zinc-200 px-4 py-1.5 text-[11px] sm:text-xs dark:border-white/15 min-h-[32px]">Дахин нээх</button>
                      )}
                      <button onClick={() => delReport(r.id)} className="rounded-full border border-rose-200 px-4 py-1.5 text-[11px] sm:text-xs text-rose-600 dark:border-rose-400/30 dark:text-rose-400 min-h-[32px]">Устгах</button>
                    </div>
                  </div>
                ))}
                {reports.length === 0 && <p className="text-sm text-zinc-500 text-center py-6">Мэдээлэл алга</p>}
              </div>
              <Pager page={reportsPage} pageSize={PAGE_SIZE} total={reportsTotal} onChange={(p) => fetchReports(reportFilter, p)} />
            </div>
          )}

          {tab === "announcements" && (
            <div className="mt-4 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 dark:bg-white/[0.04] dark:border-white/10">
              <h3 className="font-semibold text-sm">Хэрэглэгчдэд мэдэгдэл илгээх</h3>
              <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">Сонгосон хэрэглэгчдийн хонхон дээр харагдана. Хоосон бол бүх хэрэглэгчид.</p>
              <div className="mt-3">
                <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300">Хүлээн авагч</p>
                <div className="mt-1.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setAnnMode("all")}
                    className={`flex-1 rounded-full px-3 py-1.5 text-[11px] sm:text-xs font-medium border transition-colors min-h-[32px] ${annMode === "all" ? "bg-indigo-600 text-white border-transparent shadow-sm shadow-indigo-600/30 dark:bg-gradient-to-r dark:from-indigo-500 dark:to-violet-500 dark:shadow-none" : "border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-white/15 dark:text-zinc-300 dark:hover:bg-white/5"}`}
                  >
                    Бүх хэрэглэгч
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnnMode("picked")}
                    className={`flex-1 rounded-full px-3 py-1.5 text-[11px] sm:text-xs font-medium border transition-colors min-h-[32px] ${annMode === "picked" ? "bg-indigo-600 text-white border-transparent shadow-sm shadow-indigo-600/30 dark:bg-gradient-to-r dark:from-indigo-500 dark:to-violet-500 dark:shadow-none" : "border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-white/15 dark:text-zinc-300 dark:hover:bg-white/5"}`}
                  >
                    Сонгосон хэрэглэгчид{annPicked.length > 0 ? ` (${annPicked.length})` : ""}
                  </button>
                </div>
                {annMode === "picked" && (
                  <div className="mt-2 rounded-xl border border-zinc-200 p-3 dark:border-white/10">
                    <div className="flex gap-2">
                      <input
                        value={annUserQ}
                        onChange={(e) => setAnnUserQ(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); fetchAnnUsers(); } }}
                        placeholder="Утас / имэйлээр хайх"
                        className={`${editorInput} flex-1`}
                      />
                      <button type="button" onClick={() => fetchAnnUsers()} className="rounded-full border border-zinc-200 px-3 text-[11px] sm:text-xs dark:border-white/15 dark:hover:bg-white/5 min-h-[32px]">
                        Хайх
                      </button>
                    </div>
                    <div className="mt-2 max-h-56 overflow-y-auto grid gap-1">
                      {annUsers.map((u) => (
                        <label key={u.id} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] cursor-pointer ${annPicked.includes(u.id) ? "bg-indigo-50 dark:bg-indigo-500/15" : "hover:bg-zinc-50 dark:hover:bg-white/5"}`}>
                          <input type="checkbox" checked={annPicked.includes(u.id)} onChange={() => setAnnPicked((p) => p.includes(u.id) ? p.filter((x) => x !== u.id) : [...p, u.id])} className="accent-indigo-600" />
                          <span className="truncate">{u.phone || u.email}{u.role === "ADMIN" ? " · админ" : ""}</span>
                        </label>
                      ))}
                      {annUsers.length === 0 && <p className="text-xs text-zinc-500 text-center py-3">Хэрэглэгч олдсонгүй</p>}
                    </div>
                    {annPicked.length > 0 && (
                      <div className="mt-2 grid gap-1.5">
                        <div className="flex flex-wrap gap-1">
                          {annPicked.map((id) => (
                            <span key={id} className="inline-flex items-center gap-1 rounded-full bg-indigo-50 py-0.5 pl-2 pr-1 text-[10px] sm:text-[11px] text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200">
                              <span className="max-w-32 truncate">{annUserMap[id] || `${id.slice(0, 6)}…`}</span>
                              <button type="button" onClick={() => setAnnPicked((p) => p.filter((x) => x !== id))} aria-label="Хасах" className="grid h-4 w-4 place-items-center rounded-full hover:bg-indigo-200/60 dark:hover:bg-indigo-400/20">×</button>
                            </span>
                          ))}
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] text-zinc-500">{annPicked.length} сонгогдсон</span>
                          <button type="button" onClick={() => setAnnPicked([])} className="text-[11px] text-rose-600 dark:text-rose-400">Цэвэрлэх</button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <div className="mt-3 grid gap-2">
                <AutoGrowTextarea value={annBody} onChange={(e) => setAnnBody(e.target.value)} disabled={annSaving} className={editorInput} />
                <div className="flex justify-end">
                  <button
                    onClick={publishAnnouncement}
                    disabled={annSaving || annBody.trim().length < 3 || (annMode === "picked" && annPicked.length === 0)}
                    className="rounded-full bg-indigo-600 px-4 py-1.5 text-[11px] sm:text-xs text-white shadow-sm shadow-indigo-600/30 hover:bg-indigo-500 dark:bg-gradient-to-r dark:from-indigo-500 dark:to-violet-500 dark:shadow-lg dark:shadow-indigo-950/40 dark:hover:from-indigo-400 dark:hover:to-violet-400 disabled:opacity-50 min-h-[32px]"
                  >
                    {annSaving ? "Илгээж байна…" : "Мэдэгдэл илгээх"}
                  </button>
                </div>
              </div>
              <div className="mt-3 grid gap-2">
                {announcements.map((a) => (
                  <div key={a.id} className="rounded-xl border border-zinc-200 p-3 dark:border-white/10">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[13px] leading-snug break-words whitespace-pre-wrap">{a.body}</p>
                      <button onClick={() => delAnnouncement(a.id)} className="shrink-0 rounded-full border border-rose-200 px-4 py-1.5 text-[11px] sm:text-xs text-rose-600 dark:border-rose-400/30 dark:text-rose-400 min-h-[32px]">Устгах</button>
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-500">{new Date(a.createdAt).toLocaleString("mn-MN")} · {a.broadcast ? "Бүх хэрэглэгч" : `${a.recipientCount} хэрэглэгчид`} · {a.readCount} уншсан</p>
                  </div>
                ))}
                {announcements.length === 0 && <p className="text-sm text-zinc-500 text-center py-6">Мэдэгдэл алга</p>}
              </div>
            </div>
          )}

          {tab === "attempts" && (
            <div className="mt-4 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 dark:bg-white/[0.04] dark:border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-sm">Сүүлийн оролдлогууд<span className="ml-1.5 text-xs font-normal text-zinc-500">· нийт {attemptsTotal}</span></h3>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-zinc-400">Харуулах:</span>
                  {[20, 50, 100].map((ps) => (
                    <button
                      key={ps}
                      onClick={() => { setAttemptsPageSize(ps); fetchAttempts(1, ps); }}
                      className={`rounded-full border px-3 py-1 text-[11px] font-medium min-h-[30px] ${attemptsPageSize === ps ? "border-transparent bg-indigo-600 text-white dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-1 dark:ring-inset dark:ring-indigo-400/25" : "border-zinc-200 text-zinc-500 dark:border-white/15 dark:text-zinc-400"}`}
                    >{ps}</button>
                  ))}
                </div>
              </div>
              <div className="mt-3 grid gap-4">
                {dayGroups.map((g) => (
                  <div key={g.key}>
                    <div className="flex items-center gap-2">
                      <p className="shrink-0 text-xs font-semibold text-zinc-500 dark:text-zinc-400">{g.title}</p>
                      <span className="shrink-0 rounded-full bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 dark:bg-white/10 dark:text-zinc-400">{g.items.length}</span>
                      <div className="h-px flex-1 bg-zinc-200 dark:bg-white/10" />
                    </div>
                    <div className="mt-2 grid gap-1.5">
                      {g.items.map((a:any)=>{
                        const pct = a.total > 0 ? a.score / a.total : 0;
                        const tone = pct >= 0.8 ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-300" : pct >= 0.5 ? "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-300" : "border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-300";
                        const parts = String(a.category || "").split(" · ");
                        const scope = parts[0] === "all" ? "Бүх сэдэв" : parts[0];
                        const rest = parts.slice(1).join(" · ");
                        const t = new Date(a.createdAt);
                        const time = `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
                        return (
                          <div key={a.id} className="flex items-center gap-3 rounded-xl border border-zinc-200 px-3 py-2.5 transition hover:bg-zinc-50/70 dark:border-white/10 dark:hover:bg-white/[0.03]">
                            <span title={`${Math.round(pct * 100)}%`} className={`flex h-9 w-14 shrink-0 items-center justify-center rounded-lg border text-[13px] font-bold tabular-nums ${tone}`}>{a.score}/{a.total}</span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-mono text-xs sm:text-[13px]">{a.user?.phone || a.user?.email || "—"}</p>
                              <p className="truncate text-[11px] text-zinc-500">{scope}{rest ? ` · ${rest}` : ""}</p>
                            </div>
                            <span className="hidden shrink-0 rounded-full border border-zinc-200 px-2 py-0.5 text-[10px] font-medium text-zinc-500 sm:inline-block dark:border-white/15 dark:text-zinc-400">{a.mode === "study" ? "Сургалт" : "Шалгалт"}</span>
                            <span className="hidden shrink-0 text-[11px] text-zinc-400 tabular-nums sm:inline">⏱ {fmtDur(a.elapsed)}</span>
                            <span className="shrink-0 text-[11px] text-zinc-400 tabular-nums">{time}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
                {attempts.length===0 && <p className="text-sm text-zinc-500 text-center py-6">Оролдлого алга</p>}
              </div>
              <Pager page={attemptsPage} pageSize={attemptsPageSize} total={attemptsTotal} onChange={(p) => fetchAttempts(p)} />
            </div>
          )}

          {tab === "settings" && <AdminSettingsPanel />}

          {tab === "payments" && <AdminQPayInvoices />}

          {tab === "payments" && (
            <div className="mt-4 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 dark:bg-white/[0.04] dark:border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-sm">Дансны шилжүүлгийн хүсэлтүүд{pendingPayments > 0 ? ` · ${pendingPayments} хүлээгдэж буй` : ""}</h3>
                <div className="flex gap-1.5">
                  {(["PENDING", "all"] as const).map((f) => (
                    <button
                      key={f}
                      onClick={() => { setPaymentFilter(f); fetchPayments(f); }}
                      className={`rounded-full border px-3 py-1.5 text-[11px] sm:text-xs min-h-[32px] ${paymentFilter === f ? "bg-indigo-600 text-white dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-1 dark:ring-inset dark:ring-indigo-400/25" : "border-zinc-200 dark:border-white/15"}`}
                    >
                      {f === "PENDING" ? "Хүлээгдэж буй" : "Бүгд"}
                    </button>
                  ))}
                </div>
              </div>
              <p className="mt-1 text-[11px] sm:text-xs text-zinc-500">Хүсэлт бүрийн шалгалт, хувилбар, төлбөрийн дүнг шалгаад зөвхөн тухайн хувилбарын эрхийг нээнэ үү.</p>
              <div className="mt-3 grid gap-2">
                {payments.map((p) => (
                  <div key={p.id} className="rounded-xl border border-zinc-200 p-3 dark:border-white/10">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-mono text-xs">{p.user?.phone || p.user?.email}</span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-300">{p.editionId} · {p.amount.toLocaleString("mn-MN")}₮</span>
                        {p.provider === "QPAY" && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-medium text-sky-700 dark:bg-sky-400/10 dark:text-sky-300">QPay</span>}
                        {p.editionId === "lawyer-2026" && p.user?.paidAt && <span className="rounded-full px-2 py-0.5 text-[10px] font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300">💰 2026 эрхтэй</span>}
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${p.status === "PENDING" ? "bg-amber-50 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300" : p.status === "APPROVED" ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300" : "bg-rose-50 text-rose-700 dark:bg-rose-400/10 dark:text-rose-300"}`}>
                          {p.status === "PENDING" ? "Хүлээгдэж буй" : p.status === "APPROVED" ? "Зөвшөөрсөн" : "Татгалзсан"}
                        </span>
                      </div>
                    </div>
                    {p.user?.name && <p className="text-xs text-zinc-500">{p.user.name}</p>}
                    <p className="mt-1 text-[11px] text-zinc-500">{new Date(p.createdAt).toLocaleString("mn-MN")}</p>
                    {p.status === "PENDING" && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <button onClick={() => decidePayment(p.id, "approve")} className="rounded-full bg-indigo-600 px-4 py-1.5 text-[11px] sm:text-xs text-white shadow-sm shadow-indigo-600/30 hover:bg-indigo-500 dark:bg-gradient-to-r dark:from-indigo-500 dark:to-violet-500 dark:text-white dark:shadow-lg dark:shadow-indigo-950/40 dark:hover:from-indigo-400 dark:hover:to-violet-400 min-h-[32px]">✓ Эрх нээх</button>
                        <button onClick={() => decidePayment(p.id, "reject")} className="rounded-full border border-rose-200 px-4 py-1.5 text-[11px] sm:text-xs text-rose-600 dark:border-rose-400/30 dark:text-rose-400 min-h-[32px]">Татгалзах</button>
                      </div>
                    )}
                  </div>
                ))}
                {payments.length === 0 && <p className="text-sm text-zinc-500 text-center py-6">Хүсэлт алга</p>}
              </div>
            </div>
          )}
        </main>
      </div>
      {editReport && (
        <QuestionEditor
          questionId={editReport.questionId}
          report={editReport}
          onClose={() => setEditReport(null)}
          onSaved={(updated, resolved) => {
            setReportQ((prev) => ({ ...prev, [updated.id]: { question: updated.question, source: updated.source } }));
            if (resolved) fetchReports(reportFilter, reports.length === 1 && reportsPage > 1 ? reportsPage - 1 : reportsPage);
          }}
        />
      )}
    </div>
  );
}
