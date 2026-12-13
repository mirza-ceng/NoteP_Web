import { AlertCircle } from 'lucide-react';

/** Form üstü hata bandı (sunucu hataları için). */
export function FormAlert({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="flex gap-2.5 rounded-control bg-danger-wash px-3.5 py-3 text-[0.9375rem] text-danger">
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      <p>{message}</p>
    </div>
  );
}
