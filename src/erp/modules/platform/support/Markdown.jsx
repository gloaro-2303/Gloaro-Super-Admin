
/*
 * D2: a small, safe Markdown renderer for knowledge-base articles.
 *
 * It builds React elements directly (never dangerouslySetInnerHTML), so raw HTML in an article is
 * shown as text. Links accept http(s), mailto and in-app paths only; images accept https and
 * same-origin paths (/api/v1/public/kb/images/... from the article image upload).
 *
 * Supported: # headings (with anchors), paragraphs, **bold**, *italic* / _italic_, `code`,
 * fenced ``` code blocks, > quotes, - / * / 1. lists, --- rules, [links](url), ![images](url),
 * and simple | tables |.
 */

export function slugify(text) {
  return String(text || '').toLowerCase().replace(/[`*_[\]()!#]/g, '').trim()
    .replace(/[^a-z0-9ऀ-ॿ]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'section';
}

export function safeUrl(url, { image = false } = {}) {
  const u = String(url || '').trim();
  if (!u || /[\s<>"']/.test(u)) return null;
  if (/^\/(?!\/)/.test(u)) return u; // same-origin path (not protocol-relative //host)
  if (/^https:\/\//i.test(u)) return u;
  if (image) return null;
  if (/^http:\/\//i.test(u) || /^mailto:/i.test(u)) return u;
  if (/^#[\w-]+$/.test(u)) return u;
  return null;
}

// ------------------------------------------------------------------ inline

const INLINE = /(`[^`]+`)|(!\[[^\]]*\]\([^)\s]+\))|(\[[^\]]+\]\([^)\s]+\))|(\*\*[^*]+\*\*)|(\*[^*\s][^*]*\*|_[^_\s][^_]*_)/;

export function renderInline(text, keyPrefix = 'i') {
  const out = [];
  let rest = String(text ?? '');
  let i = 0;
  while (rest) {
    const m = INLINE.exec(rest);
    if (!m) { out.push(rest); break; }
    if (m.index > 0) out.push(rest.slice(0, m.index));
    const tok = m[0];
    const key = `${keyPrefix}-${i += 1}`;
    if (m[1]) {
      out.push(<code key={key} className="rounded bg-surface-subtle px-1 py-0.5 font-mono text-[0.85em]">{tok.slice(1, -1)}</code>);
    } else if (m[2]) {
      const [, alt, url] = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(tok);
      const src = safeUrl(url, { image: true });
      out.push(src ? <img key={key} src={src} alt={alt} loading="lazy" className="my-2 inline-block max-h-96 max-w-full rounded-lg border border-line" /> : tok);
    } else if (m[3]) {
      const [, label, url] = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(tok);
      const href = safeUrl(url);
      const external = href && /^https?:/i.test(href);
      out.push(href
        ? <a key={key} href={href} className="text-primary underline" {...(external ? { target: '_blank', rel: 'noopener noreferrer nofollow' } : {})}>{renderInline(label, key)}</a>
        : tok);
    } else if (m[4]) {
      out.push(<strong key={key}>{renderInline(tok.slice(2, -2), key)}</strong>);
    } else if (m[5]) {
      out.push(<em key={key}>{renderInline(tok.slice(1, -1), key)}</em>);
    }
    rest = rest.slice(m.index + tok.length);
  }
  return out;
}

// ------------------------------------------------------------------ blocks

const isTableRow = (line) => /^\s*\|.*\|\s*$/.test(line);
const isTableSep = (line) => /^\s*\|(\s*:?-{3,}:?\s*\|)+\s*$/.test(line);
const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

/** Parse Markdown into a block list (pure; tested). */
export function parseMarkdown(source) {
  const lines = String(source || '').replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  const used = new Map();
  const uniqueId = (text) => {
    const base = slugify(text);
    const n = used.get(base) || 0;
    used.set(base, n + 1);
    return n ? `${base}-${n}` : base;
  };
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i += 1; continue; }
    const fence = /^\s*```/.exec(line);
    if (fence) {
      const body = [];
      i += 1;
      while (i < lines.length && !/^\s*```/.test(lines[i])) { body.push(lines[i]); i += 1; }
      i += 1;
      blocks.push({ type: 'code', text: body.join('\n') });
      continue;
    }
    const h = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (h) {
      blocks.push({ type: 'heading', level: h[1].length, text: h[2], id: uniqueId(h[2]) });
      i += 1;
      continue;
    }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { blocks.push({ type: 'hr' }); i += 1; continue; }
    if (/^\s*>/.test(line)) {
      const body = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) { body.push(lines[i].replace(/^\s*>\s?/, '')); i += 1; }
      blocks.push({ type: 'quote', text: body.join(' ') });
      continue;
    }
    if (isTableRow(line) && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && isTableRow(lines[i])) { rows.push(cells(lines[i])); i += 1; }
      blocks.push({ type: 'table', head, rows });
      continue;
    }
    const ul = /^\s*[-*+]\s+(.*)$/;
    const ol = /^\s*\d+[.)]\s+(.*)$/;
    if (ul.test(line) || ol.test(line)) {
      const ordered = ol.test(line) && !ul.test(line);
      const re = ordered ? ol : ul;
      const items = [];
      while (i < lines.length && re.test(lines[i])) { items.push(re.exec(lines[i])[1]); i += 1; }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,6})\s|^\s*```|^\s*>|^\s*[-*+]\s+|^\s*\d+[.)]\s+/.test(lines[i])
      && !(isTableRow(lines[i]) && i + 1 < lines.length && isTableSep(lines[i + 1]))) {
      para.push(lines[i].trim());
      i += 1;
    }
    if (para.length) blocks.push({ type: 'p', text: para.join(' ') });
    else i += 1;
  }
  return blocks;
}

/** Headings (levels 2–3, or 1 when the article has no h2) for a table of contents. */
export function markdownToc(source) {
  const heads = parseMarkdown(source).filter((b) => b.type === 'heading');
  const hasH2 = heads.some((h) => h.level === 2);
  return heads.filter((h) => (hasH2 ? h.level === 2 || h.level === 3 : h.level <= 3)).map(({ level, text, id }) => ({ level, text, id }));
}

const H_CLS = {
  1: 'text-xl font-semibold text-ink-strong', 2: 'text-lg font-semibold text-ink-strong', 3: 'text-base font-semibold text-ink-strong',
  4: 'text-sm font-semibold text-ink-strong', 5: 'text-sm font-semibold text-ink-body', 6: 'text-xs font-semibold uppercase text-ink-muted',
};

export function Markdown({ source, className = '' }) {
  const blocks = parseMarkdown(source);
  return (
    <div className={`space-y-3 text-sm leading-relaxed text-ink-body ${className}`}>
      {blocks.map((b, n) => {
        const key = `b${n}`;
        switch (b.type) {
          case 'heading': {
            const Tag = `h${b.level}`;
            return <Tag key={key} id={b.id} className={`${H_CLS[b.level]} scroll-mt-20 pt-1`}>{renderInline(b.text, key)}</Tag>;
          }
          case 'code':
            return <pre key={key} className="overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-xs text-slate-100"><code>{b.text}</code></pre>;
          case 'quote':
            return <blockquote key={key} className="border-l-4 border-primary-200 bg-surface-subtle px-3 py-2 italic">{renderInline(b.text, key)}</blockquote>;
          case 'hr':
            return <hr key={key} className="border-line" />;
          case 'list': {
            const Tag = b.ordered ? 'ol' : 'ul';
            return (
              <Tag key={key} className={`${b.ordered ? 'list-decimal' : 'list-disc'} space-y-1 pl-5`}>
                {b.items.map((it, j) => <li key={`${key}-${j}`}>{renderInline(it, `${key}-${j}`)}</li>)}
              </Tag>
            );
          }
          case 'table':
            return (
              <div key={key} className="overflow-x-auto">
                <table className="min-w-full border border-line text-left text-xs">
                  <thead className="bg-surface-subtle"><tr>{b.head.map((c, j) => <th key={j} className="border-b border-line px-2 py-1.5 font-semibold">{renderInline(c, `${key}-h${j}`)}</th>)}</tr></thead>
                  <tbody>{b.rows.map((r, j) => <tr key={j} className="border-b border-line last:border-0">{r.map((c, k) => <td key={k} className="px-2 py-1.5 align-top">{renderInline(c, `${key}-${j}-${k}`)}</td>)}</tr>)}</tbody>
                </table>
              </div>
            );
          default:
            return <p key={key}>{renderInline(b.text, key)}</p>;
        }
      })}
    </div>
  );
}

export function TableOfContents({ source, title = 'On this page' }) {
  const toc = markdownToc(source);
  if (toc.length < 2) return null;
  return (
    <nav aria-label={title} className="rounded-card border border-line bg-surface-subtle p-3 text-sm">
      <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">{title}</div>
      <ul className="space-y-1">
        {toc.map((t) => (
          <li key={t.id} className={t.level === 3 ? 'pl-3' : ''}>
            <a href={`#${t.id}`} className="text-primary hover:underline" onClick={(e) => {
              const el = document.getElementById(t.id);
              if (el) { e.preventDefault(); el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
            }}>
              {t.text.replace(/[*_`]/g, '')}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

