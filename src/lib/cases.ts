import fs from "node:fs";
import path from "node:path";

// Official bar exam cases (бодлого) with the Bar Association's model solutions.
// Source files live in content/cases/lawyer/<year>/<n>-<branch>.md, each with three sections:
// "## Бодлого", "## Бодолт", "## Онооны хуваарилалт". See content/cases/lawyer/README.md.

export const CASE_BRANCHES = {
  zahirgaa: { label: "Захиргааны эрх зүй", short: "Захиргаа" },
  irgen: { label: "Иргэний эрх зүй", short: "Иргэн" },
  eruu: { label: "Эрүүгийн эрх зүй", short: "Эрүү" },
} as const;

export type CaseBranch = keyof typeof CASE_BRANCHES;

export type ExamCase = {
  year: number;
  branch: CaseBranch;
  order: number;
  title: string;
  pageUrl: string;
  fileUrl: string;
  problem: string;
  solution: string;
  scoring: string;
};

const ROOT = path.join(process.cwd(), "content", "cases", "lawyer");
const FILE = /^(\d+)-(zahirgaa|irgen|eruu)\.md$/;

function section(text: string, heading: string): string {
  const start = text.indexOf(`\n## ${heading}\n`);
  if (start < 0) return "";
  const from = start + heading.length + 5;
  const next = text.indexOf("\n## ", from);
  return text.slice(from, next < 0 ? undefined : next).trim();
}

function parse(year: number, file: string): ExamCase | null {
  const m = FILE.exec(file);
  if (!m) return null;
  const text = fs.readFileSync(path.join(ROOT, String(year), file), "utf8").replace(/^﻿/, "");
  const links = [...text.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)].map((l) => l[1]);
  const problem = section(text, "Бодлого")
    // The documents repeat the branch name as their first heading; the page already shows it.
    .replace(/^### [^\n]*БОДЛОГО[^\n]*\n+/, "");
  return {
    year,
    branch: m[2] as CaseBranch,
    order: Number(m[1]),
    title: (text.match(/^# (.+)$/m)?.[1] || "").trim(),
    pageUrl: links[0] || "",
    fileUrl: links[1] || "",
    problem,
    solution: section(text, "Бодолт"),
    scoring: section(text, "Онооны хуваарилалт"),
  };
}

let cache: ExamCase[] | null = null;

export function loadCases(): ExamCase[] {
  if (cache) return cache;
  const out: ExamCase[] = [];
  for (const dir of fs.readdirSync(ROOT, { withFileTypes: true })) {
    if (!dir.isDirectory() || !/^\d{4}$/.test(dir.name)) continue;
    const year = Number(dir.name);
    for (const file of fs.readdirSync(path.join(ROOT, dir.name)).sort()) {
      const c = parse(year, file);
      if (c && c.problem && c.solution) out.push(c);
    }
  }
  cache = out.sort((a, b) => b.year - a.year || a.order - b.order);
  return cache;
}

export function getCase(year: number, branch: string): ExamCase | undefined {
  return loadCases().find((c) => c.year === year && c.branch === branch);
}

// First sentences of the facts, for the list page.
export function caseExcerpt(c: ExamCase, max = 220): string {
  const para = c.problem.split(/\n{2,}/).find((p) => !p.startsWith("#") && !p.startsWith("/") && p.length > 40) || "";
  return para.length > max ? `${para.slice(0, max).replace(/\s+\S*$/, "")}…` : para;
}
