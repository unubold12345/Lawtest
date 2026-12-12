import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { requireAdmin } from "@/lib/admin";
import { QUESTION_EDITING } from "@/lib/questionEditing";
import { clearQuestionsCache, loadQuestions } from "@/lib/questions";

export const dynamic = "force-dynamic";

const DATA_DIR = path.join(process.cwd(), "data");

type EditBody = {
  id?: unknown;
  question?: unknown;
  options?: unknown;
  answer?: unknown;
  explanation?: unknown;
  lawRef?: unknown;
};

// PATCH /api/admin/questions — rewrites the question in its data/*.json file, the only place
// questions are stored. Works only under `next dev` (see questionEditing.ts).
export async function PATCH(req: Request) {
  if (!QUESTION_EDITING) {
    return NextResponse.json({ error: "Сорилгыг сайт дээрээс засах боломжгүй — data/ хавтсын JSON файлд засна уу" }, { status: 403 });
  }
  const gate = await requireAdmin();
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });

  let body: EditBody;
  try {
    body = (await req.json()) as EditBody;
  } catch {
    return NextResponse.json({ error: "Буруу хүсэлт" }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id : "";
  const question = typeof body.question === "string" ? body.question.trim() : "";
  const options = Array.isArray(body.options) ? body.options.map((o) => (typeof o === "string" ? o.trim() : "")) : [];
  const explanation = typeof body.explanation === "string" ? body.explanation.trim() : undefined;
  const lawRef = typeof body.lawRef === "string" ? body.lawRef.trim() : undefined;

  let answer: number | null = null;
  if (body.answer !== null && body.answer !== undefined) {
    if (typeof body.answer !== "number" || !Number.isInteger(body.answer)) {
      return NextResponse.json({ error: "Хариултын формат буруу" }, { status: 400 });
    }
    answer = body.answer;
  }

  if (!id) return NextResponse.json({ error: "Сорилгын id дутуу" }, { status: 400 });
  if (!question) return NextResponse.json({ error: "Асуултын текст хоосон байна" }, { status: 400 });
  if (options.length < 2 || options.length > 6) return NextResponse.json({ error: "2–6 сонголттой байх ёстой" }, { status: 400 });
  if (options.some((o) => !o)) return NextResponse.json({ error: "Сонголтын текст хоосон байна" }, { status: 400 });
  if (answer !== null && (answer < 0 || answer >= options.length)) {
    return NextResponse.json({ error: "Зөв хариултын дугаар буруу" }, { status: 400 });
  }

  const found = loadQuestions().questions.find((q) => q.id === id);
  if (!found) return NextResponse.json({ error: "Сорилго олдсонгүй" }, { status: 404 });
  if (!found.source || found.sourceIndex === undefined || !found.source.toLowerCase().endsWith(".json")) {
    return NextResponse.json({ error: "Зөвхөн JSON файлаас ачаалагдсан сорилгыг засах боломжтой" }, { status: 400 });
  }

  const full = path.join(DATA_DIR, found.source);
  let arr: unknown[];
  let trailingNewline = false;
  let usesCRLF = false;
  try {
    const raw = fs.readFileSync(full, "utf-8").replace(/^\uFEFF/, "");
    trailingNewline = raw.endsWith("\n");
    usesCRLF = raw.includes("\r\n");
    const parsed = JSON.parse(raw);
    arr = Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return NextResponse.json({ error: "Файлыг уншиж чадсангүй" }, { status: 500 });
  }

  const target = arr[found.sourceIndex] as Record<string, unknown> | undefined;
  if (!target || typeof target !== "object") {
    return NextResponse.json({ error: "Файл доторх байрлал таарахгүй байна — хуудсаа дахин ачаална уу" }, { status: 409 });
  }
  if (Array.isArray(target.answer)) {
    return NextResponse.json({ error: "Олон зөв хариулттай сорилгыг энэ хэлбэрээр засах боломжгүй" }, { status: 400 });
  }

  target.question = question;
  target.options = options;
  if (explanation !== undefined) {
    if (explanation) target.explanation = explanation;
    else delete target.explanation;
  }
  if (lawRef !== undefined) {
    if (lawRef) target.lawRef = lawRef;
    else delete target.lawRef;
  }
  if (answer === null) delete target.answer;
  else if ("answer" in target) target.answer = answer;
  else {
    // a first answer goes right after the options, like in the rest of the bank
    arr[found.sourceIndex] = Object.fromEntries(
      Object.entries(target).flatMap(([k, v]): [string, unknown][] => (k === "options" ? [[k, v], ["answer", answer]] : [[k, v]])),
    );
  }

  try {
    let out = JSON.stringify(arr, null, 2) + (trailingNewline ? "\n" : "");
    if (usesCRLF) out = out.replace(/\n/g, "\r\n");
    fs.writeFileSync(full, out, "utf8");
  } catch {
    return NextResponse.json({ error: "Файлд хадгалж чадсангүй" }, { status: 500 });
  }
  clearQuestionsCache();

  return NextResponse.json({ ok: true, id, source: found.source, index: found.sourceIndex });
}
