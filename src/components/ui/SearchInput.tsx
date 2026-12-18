import { Search, X } from 'lucide-react';
import { cn } from '@/utils/cn';
import { Input } from './Input';

export type SearchInputProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
};

/** Arama ikonu ve tek tık temizleme (X) butonlu ortak arama çubuğu. */
export function SearchInput({
  value,
  onChange,
  placeholder = 'Ara…',
  ariaLabel = 'Ara',
  className,
}: SearchInputProps) {
  return (
    <div className={cn('relative flex-1', className)}>
      <Input
        type="search"
        aria-label={ariaLabel}
        placeholder={placeholder}
        leadingIcon={<Search />}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Aramayı temizle"
          className="absolute inset-y-1.5 right-1.5 grid w-8 place-items-center rounded-control text-graphite hover:bg-sheet-sunk hover:text-ink"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}
