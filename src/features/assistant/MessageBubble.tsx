import { AlertCircle, Sparkles } from 'lucide-react';
import { Spinner } from '@/components/ui';
import { cn } from '@/utils/cn';
import { formatMessageTime } from '@/utils/formatters';
import type { UiChatMessage } from './chatStore';

export function MessageBubble({ message }: { message: UiChatMessage }) {
  const isUser = message.role === 'USER';
  const isError =
    !isUser && (Boolean(message.isError) || message.content.startsWith('Bir hata oluştu:'));
  const timeText = formatMessageTime(message.createdDate);

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-sheet rounded-br-sm bg-user-bubble px-4 py-3 text-user-bubble-text shadow-sheet sm:max-w-[75%] sm:px-5">
          <p className="text-[0.95rem] leading-relaxed whitespace-pre-wrap break-words">
            {message.content}
          </p>
          {timeText && (
            <p className="mt-1.5 text-right text-[0.72rem] text-user-bubble-text/65 tabular-nums">
              {timeText}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-start">
      <div
        role={isError ? 'alert' : undefined}
        className={cn(
          'max-w-[92%] rounded-sheet rounded-bl-sm px-4 py-3.5 sm:max-w-[80%] sm:px-5 sm:py-4',
          isError ? 'bg-danger-wash text-danger' : 'bg-sheet text-ink shadow-sheet',
        )}
      >
        <div className="mb-1.5 flex items-center justify-between gap-4">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 text-xs font-semibold',
              isError ? 'text-danger' : 'text-graphite',
            )}
          >
            {isError ? (
              <AlertCircle className="size-3.5 shrink-0" />
            ) : (
              <Sparkles className="size-3.5 shrink-0 text-quink" />
            )}
            Asistan
          </span>
          {timeText && (
            <span
              className={cn(
                'text-[0.72rem] tabular-nums',
                isError ? 'text-danger/75' : 'text-pencil',
              )}
            >
              {timeText}
            </span>
          )}
        </div>

        <div
          className={cn(
            'text-[0.96875rem] leading-[1.7] whitespace-pre-wrap break-words',
            !isError && 'font-serif',
          )}
        >
          {message.content}
        </div>
      </div>
    </div>
  );
}

export function AssistantThinkingBubble() {
  return (
    <div className="flex justify-start">
      <div className="inline-flex items-center gap-2.5 rounded-sheet rounded-bl-sm bg-sheet px-4 py-3 text-sm text-graphite shadow-sheet">
        <Spinner size="sm" className="text-quink" label="Asistan yanıt hazırlıyor" />
        <span>Asistan yanıt hazırlıyor…</span>
      </div>
    </div>
  );
}
