// Renders the small Markdown subset the case files use: ### headings, paragraphs,
// "- " lists, pipe tables (cells may hold <br>) and ```text blocks. Plain text only, no HTML.

type Block =
  | { kind: "heading"; text: string }
  | { kind: "para"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "table"; rows: string[][] }
  | { kind: "pre"; text: string };

function parse(source: string): Block[] {
  const blocks: Block[] = [];
  const lines = source.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    if (line.startsWith("```")) {
      const body: string[] = [];
      for (i++; i < lines.length && !lines[i].startsWith("```"); i++) body.push(lines[i]);
      blocks.push({ kind: "pre", text: body.join("\n") });
    } else if (line.startsWith("|")) {
      const rows: string[][] = [];
      for (; i < lines.length && lines[i].startsWith("|"); i++) {
        if (/^\|(\s*-+\s*\|)+\s*$/.test(lines[i])) continue;
        rows.push(lines[i].replace(/^\|\s?|\s?\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|")));
      }
      i--;
      blocks.push({ kind: "table", rows });
    } else if (/^#{2,4} /.test(line)) {
      blocks.push({ kind: "heading", text: line.replace(/^#+ /, "") });
    } else if (line.startsWith("- ")) {
      const last = blocks[blocks.length - 1];
      if (last?.kind === "list") last.items.push(line.slice(2));
      else blocks.push({ kind: "list", items: [line.slice(2)] });
    } else {
      blocks.push({ kind: "para", text: line });
    }
  }
  return blocks;
}

function Cell({ text }: { text: string }) {
  const parts = text.split("<br>");
  return <>{parts.map((p, i) => <span key={i}>{i > 0 && <br />}{p}</span>)}</>;
}

export default function CaseMarkdown({ source }: { source: string }) {
  return <div className="space-y-3 text-[15px] leading-7 text-zinc-800 dark:text-zinc-200">
    {parse(source).map((b, i) => {
      switch (b.kind) {
        case "heading":
          return <h3 key={i} className="pt-2 text-sm font-semibold uppercase tracking-wide text-zinc-900 dark:text-zinc-100">{b.text}</h3>;
        case "list":
          return <ul key={i} className="list-disc space-y-1 pl-6">{b.items.map((it, j) => <li key={j}>{it}</li>)}</ul>;
        case "pre":
          return <pre key={i} className="overflow-x-auto rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-[12.5px] leading-5 dark:border-white/10 dark:bg-white/[0.03]">{b.text}</pre>;
        case "table": {
          const [head, ...body] = b.rows;
          return <div key={i} className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-white/10">
            <table className="w-full text-left text-[13.5px] leading-6">
              <thead className="bg-zinc-50 dark:bg-white/[0.04]"><tr>{head.map((c, j) => <th key={j} scope="col" className="px-3 py-2 align-top font-semibold"><Cell text={c} /></th>)}</tr></thead>
              <tbody>{body.map((r, j) => <tr key={j} className="border-t border-zinc-200 dark:border-white/10">{r.map((c, k) => <td key={k} className="px-3 py-2 align-top"><Cell text={c} /></td>)}</tr>)}</tbody>
            </table>
          </div>;
        }
        default:
          return <p key={i}>{b.text}</p>;
      }
    })}
  </div>;
}
