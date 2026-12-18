import { splitBySearchQuery } from '@/utils/searchHighlight';

export type HighlightedTextProps = {
  text: string;
  query: string;
};

/** Metin içindeki arama eşleşmelerini çalışma masası fosforlu vurgusuyla işaretler. */
export function HighlightedText({ text, query }: HighlightedTextProps) {
  if (!query.trim()) return <>{text}</>;
  const segments = splitBySearchQuery(text, query);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.match ? (
          <mark key={idx} className="rounded-[3px] bg-marker/90 px-0.5 text-marker-ink">
            {seg.text}
          </mark>
        ) : (
          <span key={idx}>{seg.text}</span>
        ),
      )}
    </>
  );
}
