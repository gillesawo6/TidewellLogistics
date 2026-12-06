/** Minimal, safe Markdown (headings, paragraphs, lists, bold, italics, links). Text is escaped by React; no HTML passes through. */
function inline(s: string, key: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\((?:https?:\/\/|\/|mailto:)[^)]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("**")) out.push(<strong key={`${key}-${i++}`}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith("*")) out.push(<em key={`${key}-${i++}`}>{t.slice(1, -1)}</em>);
    else {
      const [, label, href] = /\[([^\]]+)\]\(([^)]+)\)/.exec(t)!;
      out.push(<a key={`${key}-${i++}`} href={href} className="link-u font-medium text-ink">{label}</a>);
    }
    last = m.index + t.length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

export function Markdown({ source }: { source: string }) {
  const blocks = source.replace(/\r/g, "").split(/\n{2,}/);
  return (
    <div className="space-y-5 text-[1.05rem] leading-relaxed text-ink-2">
      {blocks.map((b, i) => {
        if (b.startsWith("## ")) return <h2 key={i} className="t-h3 pt-6 text-ink">{b.slice(3)}</h2>;
        if (b.startsWith("### ")) return <h3 key={i} className="pt-4 text-lg font-semibold text-ink">{b.slice(4)}</h3>;
        if (/^[-*] /m.test(b) && b.split("\n").every((l) => /^[-*] /.test(l)))
          return <ul key={i} className="list-disc space-y-1.5 pl-5">{b.split("\n").map((l, j) => <li key={j}>{inline(l.slice(2), `${i}-${j}`)}</li>)}</ul>;
        return <p key={i}>{b.split("\n").flatMap((l, j) => (j ? [<br key={`br${j}`} />, ...inline(l, `${i}-${j}`)] : inline(l, `${i}-${j}`)))}</p>;
      })}
    </div>
  );
}
