type ClassValue = string | number | bigint | boolean | null | undefined;

/** Koşullu sınıf adlarını birleştirir. */
export function cn(...values: ClassValue[]): string {
  return values.filter(Boolean).join(' ');
}
