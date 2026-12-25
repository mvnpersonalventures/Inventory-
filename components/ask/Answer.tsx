import { Fragment } from "react";

/** The assistant writes paragraphs, bullets and bold. Nothing here renders HTML or links. */
function bold(text: string) {
  return text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : <Fragment key={i}>{part}</Fragment>));
}

export function Answer({ text }: { text: string }) {
  const blocks: { list: boolean; lines: string[] }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const item = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)/);
    const last = blocks.at(-1);
    if (!line) { if (last && !last.list) blocks.push({ list: false, lines: [] }); }
    else if (item) { if (last?.list) last.lines.push(item[1]!); else blocks.push({ list: true, lines: [item[1]!] }); }
    else if (last && !last.list) last.lines.push(line.replace(/^#+\s*/, ""));
    else blocks.push({ list: false, lines: [line.replace(/^#+\s*/, "")] });
  }
  return (
    <div className="space-y-3 leading-relaxed">
      {blocks.filter((b) => b.lines.length).map((b, i) => b.list
        ? <ul key={i} className="list-disc space-y-1.5 pl-5">{b.lines.map((l, j) => <li key={j}>{bold(l)}</li>)}</ul>
        : <p key={i}>{bold(b.lines.join(" "))}</p>)}
    </div>
  );
}
