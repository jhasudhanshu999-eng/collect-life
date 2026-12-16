/**
 * Lightweight, XSS-safe markdown-ish text renderer for AI chat responses.
 * Supports paragraphs, bullet lists, **bold**, and *italic* without dangerouslySetInnerHTML.
 */
function renderInline(line, keyPrefix) {
  const tokens = String(line || '').split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    const key = `${keyPrefix}-${i}`;
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return <strong key={key}>{tok.slice(2, -2)}</strong>;
    }
    if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
      return <em key={key}>{tok.slice(1, -1)}</em>;
    }
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
      return (
        <code key={key} className="inline-code-pill">
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <span key={key}>{tok}</span>;
  });
}

export default function SafeMessageText({ text = '', className = '' }) {
  const lines = String(text || '').split(/\r?\n/);
  const blocks = [];
  let currentList = [];

  function flushList(idx) {
    if (currentList.length > 0) {
      blocks.push(
        <ul key={`ul-${idx}`} className="safe-md-list">
          {currentList.map((item, j) => (
            <li key={`li-${idx}-${j}`}>{renderInline(item, `li-${idx}-${j}`)}</li>
          ))}
        </ul>
      );
      currentList = [];
    }
  }

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }
    if (/^[•\-*]\s+/.test(line)) {
      currentList.push(line.replace(/^[•\-*]\s+/, ''));
      return;
    }
    flushList(idx);
    blocks.push(
      <p key={`p-${idx}`} className="safe-md-para">
        {renderInline(line, `p-${idx}`)}
      </p>
    );
  });
  flushList('end');

  return <div className={`safe-md ${className}`}>{blocks}</div>;
}
