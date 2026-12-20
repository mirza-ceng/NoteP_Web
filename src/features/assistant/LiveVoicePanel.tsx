import { AlertCircle, Mic, MicOff, PhoneOff, RotateCcw, Search, Sparkles, Volume2 } from 'lucide-react';
import { Button, Spinner } from '@/components/ui';
import { cn } from '@/utils/cn';
import type { LiveVoiceSnapshot } from './live/liveVoiceClient';

export type LiveVoicePanelProps = {
  state: LiveVoiceSnapshot;
  onToggleMute: () => void;
  onStop: () => void;
  onRetry: () => void;
  onDismissError: () => void;
};

function AudioLevelBars({ level, active }: { level: number; active: boolean }) {
  const weights = [0.55, 1, 0.8, 0.45];
  return (
    <span aria-hidden className="inline-flex h-5 items-center gap-[3px]">
      {weights.map((weight, idx) => {
        const heightPct = active ? Math.max(22, Math.min(100, Math.round(level * weight * 100))) : 22;
        return (
          <span
            key={idx}
            style={{ height: `${heightPct}%` }}
            className={cn(
              'w-[3px] rounded-full transition-[height] duration-100',
              active ? 'bg-quink' : 'bg-pencil/60',
            )}
          />
        );
      })}
    </span>
  );
}

export function LiveVoicePanel({
  state,
  onToggleMute,
  onStop,
  onRetry,
  onDismissError,
}: LiveVoicePanelProps) {
  if (state.status === 'error') {
    return (
      <div
        role="alert"
        className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 rounded-sheet bg-danger-wash px-4 py-3 text-danger shadow-sheet"
      >
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <p className="text-sm font-medium">{state.error ?? 'Sesli oturumda bir hata oluştu.'}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            leadingIcon={<RotateCcw className="size-3.5" />}
            onClick={onRetry}
          >
            Yeniden Bağlan
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={onDismissError}>
            Kapat
          </Button>
        </div>
      </div>
    );
  }

  if (state.sleeping && state.status === 'idle') {
    return (
      <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 rounded-sheet bg-sheet px-4 py-3 shadow-sheet">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 text-sm text-graphite">
          <MicOff className="size-4 shrink-0 text-pencil" />
          <span>Oturum sessizlik nedeniyle uyku modunda. Devam etmek için mikrofonu açın.</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            size="sm"
            leadingIcon={<Mic className="size-3.5" />}
            onClick={onToggleMute}
          >
            Devam Et
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={onStop}>
            Kapat
          </Button>
        </div>
      </div>
    );
  }

  const isConnecting = state.status === 'connecting';
  const isSearching = state.status === 'searching_notes';
  const isSpeaking = state.status === 'speaking';

  const statusLabel = isConnecting
    ? 'Sesli asistan bağlanıyor…'
    : state.muted
      ? 'Mikrofon sessiz'
      : isSearching
        ? state.activeToolQuery
          ? `Notlarında arıyor: “${state.activeToolQuery}”`
          : 'Notlarında arıyor…'
        : isSpeaking
          ? 'Konuşuyor…'
          : 'Dinliyor…';

  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 rounded-sheet bg-sheet px-4 py-3 shadow-sheet ring-1 ring-quink/25"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {isConnecting ? (
          <Spinner size="sm" className="text-quink" label="Bağlanıyor" />
        ) : isSearching ? (
          <Search className="size-4 shrink-0 animate-pulse text-quink" />
        ) : isSpeaking ? (
          <Volume2 className="size-4 shrink-0 text-quink" />
        ) : state.muted ? (
          <MicOff className="size-4 shrink-0 text-pencil" />
        ) : (
          <AudioLevelBars level={state.micLevel} active={!state.muted} />
        )}

        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">{statusLabel}</p>
          {!isConnecting && (
            <p className="flex items-center gap-1 text-xs text-graphite">
              <Sparkles className="size-3 text-quink" />
              Canlı ses aktif · Sözünü kesip araya girebilirsin
            </p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Button
          type="button"
          variant={state.muted ? 'primary' : 'secondary'}
          size="sm"
          disabled={isConnecting}
          leadingIcon={state.muted ? <Mic className="size-3.5" /> : <MicOff className="size-3.5" />}
          onClick={onToggleMute}
          aria-pressed={state.muted}
        >
          {state.muted ? 'Sesi Aç' : 'Sessize Al'}
        </Button>
        <Button
          type="button"
          variant="danger"
          size="sm"
          leadingIcon={<PhoneOff className="size-3.5" />}
          onClick={onStop}
        >
          Bitir
        </Button>
      </div>
    </div>
  );
}
