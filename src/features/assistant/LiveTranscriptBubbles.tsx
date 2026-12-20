import { Mic, Sparkles } from 'lucide-react';

export type LiveTranscriptBubblesProps = {
  userCaption: string;
  assistantCaption: string;
};

/**
 * Canlı sesli konuşma sırasında biriken geçici transkripsiyon balonları.
 * Tur tamamlanıp DB'den kalıcı mesaj gelince otomatik kaybolur.
 */
export function LiveTranscriptBubbles({
  userCaption,
  assistantCaption,
}: LiveTranscriptBubblesProps) {
  if (!userCaption && !assistantCaption) return null;

  return (
    <>
      {userCaption && (
        <div className="flex justify-end">
          <div className="max-w-[85%] rounded-sheet rounded-br-sm border border-dashed border-quink/40 bg-quink-wash px-4 py-2.5 text-quink-deep sm:max-w-[75%]">
            <p className="mb-1 inline-flex items-center gap-1 text-[0.72rem] font-semibold opacity-80">
              <Mic className="size-3" />
              Canlı
            </p>
            <p className="text-[0.95rem] leading-relaxed whitespace-pre-wrap break-words">
              {userCaption}
            </p>
          </div>
        </div>
      )}

      {assistantCaption && (
        <div className="flex justify-start">
          <div className="max-w-[92%] rounded-sheet rounded-bl-sm border border-dashed border-quink/35 bg-sheet px-4 py-3 text-ink shadow-sheet sm:max-w-[80%]">
            <p className="mb-1 inline-flex items-center gap-1.5 text-xs font-semibold text-graphite">
              <Sparkles className="size-3.5 text-quink" />
              Asistan (canlı)
            </p>
            <p className="font-serif text-[0.96875rem] leading-[1.7] whitespace-pre-wrap break-words">
              {assistantCaption}
            </p>
          </div>
        </div>
      )}
    </>
  );
}
