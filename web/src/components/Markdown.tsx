import { Fragment, type ReactNode } from "react";

/** Minimal, dependency-free markdown renderer for summary panels. */
export function Markdown({ source }: { source: string }) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let list: string[] = [];

  const flushList = (key: number) => {
    if (!list.length) return;
    blocks.push(
      <ul key={`ul${key}`} className="list-none space-y-1 my-1">
        {list.map((item, i) => (
          <li key={i} className="flex gap-2">
            <span className="text-hud-cyan">▸</span>
            <span>{inline(item)}</span>
          </li>
        ))}
      </ul>,
    );
    list = [];
  };

  lines.forEach((raw, idx) => {
    const line = raw.trimEnd();
    if (/^###\s+/.test(line)) {
      flushList(idx);
      blocks.push(
        <h4 key={idx} className="font-head text-hud-amber tracking-wide mt-2">
          {inline(line.replace(/^###\s+/, ""))}
        </h4>,
      );
    } else if (/^##\s+/.test(line)) {
      flushList(idx);
      blocks.push(
        <h3
          key={idx}
          className="font-head text-hud-cyan tracking-wider text-lg mt-2 glow-cyan"
        >
          {inline(line.replace(/^##\s+/, ""))}
        </h3>,
      );
    } else if (/^#\s+/.test(line)) {
      flushList(idx);
      blocks.push(
        <h2
          key={idx}
          className="font-display text-hud-cyan tracking-wider text-xl mt-2 glow-cyan"
        >
          {inline(line.replace(/^#\s+/, ""))}
        </h2>,
      );
    } else if (/^[-*]\s+/.test(line)) {
      list.push(line.replace(/^[-*]\s+/, ""));
    } else if (line.trim() === "") {
      flushList(idx);
    } else {
      flushList(idx);
      blocks.push(
        <p key={idx} className="my-1 leading-relaxed">
          {inline(line)}
        </p>,
      );
    }
  });
  flushList(lines.length);

  return <div className="text-sm text-hud-text">{blocks}</div>;
}

/** Inline **bold**, *italic*, `code`. */
function inline(text: string): ReactNode {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (/^\*\*[^*]+\*\*$/.test(tok))
      return (
        <strong key={i} className="text-hud-cyan font-semibold">
          {tok.slice(2, -2)}
        </strong>
      );
    if (/^\*[^*]+\*$/.test(tok))
      return (
        <em key={i} className="text-hud-amber">
          {tok.slice(1, -1)}
        </em>
      );
    if (/^`[^`]+`$/.test(tok))
      return (
        <code
          key={i}
          className="px-1 rounded bg-hud-cyan/10 text-hud-cyan font-mono text-xs"
        >
          {tok.slice(1, -1)}
        </code>
      );
    return <Fragment key={i}>{tok}</Fragment>;
  });
}
