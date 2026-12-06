/**
 * Splits a line of text into masked words for the word-by-word reveal. The real spaces stay between the
 * words, so the heading's text (for screen readers, search and copy-paste) is exactly the original line.
 */
export function Words({ text, start = 0 }: { text: string; start?: number }) {
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <>
      {words.map((w, i) => (
        <span key={i}>
          <span className="w">
            <span style={{ "--i": start + i } as React.CSSProperties}>{w}</span>
          </span>
          {i < words.length - 1 ? " " : null}
        </span>
      ))}
    </>
  );
}
