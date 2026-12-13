/**
 * Form doğrulama yardımcıları. Her fonksiyon hata varsa Türkçe mesaj, yoksa `null` döner.
 * Sınırlar backend DTO kısıtlarıyla birebir aynıdır.
 */

export const LIMITS = {
  emailMax: 100,
  passwordMin: 6,
  passwordMax: 100,
  groupPasswordMin: 4,
  groupPasswordMax: 100,
  personNameMax: 50,
  noteTitleMax: 100,
  noteContentMax: 10_000,
  fileMaxBytes: 10 * 1024 * 1024,
} as const;

export type ValidationResult = string | null;

export function validateEmail(value: string, options: { register?: boolean } = {}): ValidationResult {
  const email = value.trim();
  if (!email) return 'E-posta boş olamaz.';
  if (!email.includes('@')) return 'Geçerli bir e-posta adresi girin.';
  if (options.register && email.length > LIMITS.emailMax) {
    return `E-posta en fazla ${LIMITS.emailMax} karakter olabilir.`;
  }
  return null;
}

/**
 * Şifre: boş olamaz, en az 6 karakter. Kayıt ve profilde (`withMax`) en fazla 100 karakter.
 * Şifreler kırpılmaz; boşluk kontrolü yalnızca tamamen boş girişi engeller.
 */
export function validatePassword(value: string, options: { withMax?: boolean } = {}): ValidationResult {
  if (!value || !value.trim()) return 'Şifre boş olamaz.';
  if (value.length < LIMITS.passwordMin) return `Şifre en az ${LIMITS.passwordMin} karakter olmalı.`;
  if (options.withMax && value.length > LIMITS.passwordMax) {
    return `Şifre en fazla ${LIMITS.passwordMax} karakter olabilir.`;
  }
  return null;
}

export function validatePasswordMatch(password: string, confirm: string): ValidationResult {
  if (!confirm) return 'Şifreyi tekrar girin.';
  if (password !== confirm) return 'Şifreler eşleşmiyor.';
  return null;
}

/** Ad / Soyad. `label` örn. "Ad" veya "Soyad". */
export function validatePersonName(value: string, label = 'Ad'): ValidationResult {
  const name = value.trim();
  if (!name) return `${label} boş olamaz.`;
  if (name.length > LIMITS.personNameMax) return `${label} en fazla ${LIMITS.personNameMax} karakter olabilir.`;
  return null;
}

export function validateNoteTitle(value: string): ValidationResult {
  const title = value.trim();
  if (!title) return 'Başlık boş olamaz.';
  if (title.length > LIMITS.noteTitleMax) return `Başlık en fazla ${LIMITS.noteTitleMax} karakter olabilir.`;
  return null;
}

export function validateNoteContent(value: string): ValidationResult {
  const content = value.trim();
  if (!content) return 'İçerik boş olamaz.';
  if (content.length > LIMITS.noteContentMax) {
    return `İçerik en fazla ${LIMITS.noteContentMax.toLocaleString('tr-TR')} karakter olabilir.`;
  }
  return null;
}

export function validateGroupName(value: string): ValidationResult {
  return value.trim() ? null : 'Grup adı boş olamaz.';
}

export function validateGroupPassword(value: string): ValidationResult {
  return value ? null : 'Grup şifresi boş olamaz.';
}

/** Grup şifresi güncelleme / sıfırlama: zorunlu, 4..100 karakter. */
export function validateGroupPasswordUpdate(value: string): ValidationResult {
  if (!value || !value.trim()) return 'Grup şifresi boş olamaz.';
  if (value.length < LIMITS.groupPasswordMin) {
    return `Grup şifresi en az ${LIMITS.groupPasswordMin} karakter olmalı.`;
  }
  if (value.length > LIMITS.groupPasswordMax) {
    return `Grup şifresi en fazla ${LIMITS.groupPasswordMax} karakter olabilir.`;
  }
  return null;
}

export function validateFileSize(file: Pick<File, 'size'>): ValidationResult {
  return file.size <= LIMITS.fileMaxBytes ? null : 'Dosya boyutu en fazla 10 MB olabilir.';
}

/** Alan → hata eşlemesinden yalnızca hatalı alanları döndürür; boşsa form geçerlidir. */
export function collectErrors<K extends string>(
  results: Record<K, ValidationResult>,
): Partial<Record<K, string>> {
  const errors: Partial<Record<K, string>> = {};
  for (const key in results) {
    const message = results[key];
    if (message) errors[key] = message;
  }
  return errors;
}

export function hasErrors(errors: Partial<Record<string, string>>): boolean {
  return Object.keys(errors).length > 0;
}
