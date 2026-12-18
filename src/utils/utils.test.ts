import { describe, expect, it } from 'vitest';
import {
  LIMITS,
  collectErrors,
  extractInviteToken,
  hasErrors,
  validateEmail,
  validateFileSize,
  validateGroupName,
  validateGroupPassword,
  validateGroupPasswordUpdate,
  validateNoteContent,
  validateNoteTitle,
  validatePassword,
  validatePasswordMatch,
  validatePersonName,
} from './validators';
import { buildInviteUrl } from '@/features/groups/groupRoles';
import { formatConversationDate, formatFileSize, formatMessageTime, parseApiDate } from './formatters';
import { buildSearchSnippet, splitBySearchQuery } from './searchHighlight';

describe('validators', () => {
  it('e-posta', () => {
    expect(validateEmail('   ')).not.toBeNull();
    expect(validateEmail('ornek.com')).not.toBeNull();
    expect(validateEmail('  a@b.com ')).toBeNull();
    const long = `${'a'.repeat(95)}@b.com`;
    expect(validateEmail(long)).toBeNull();
    expect(validateEmail(long, { register: true })).not.toBeNull();
  });

  it('şifre', () => {
    expect(validatePassword('')).not.toBeNull();
    expect(validatePassword('12345')).not.toBeNull();
    expect(validatePassword('123456')).toBeNull();
    expect(validatePassword('x'.repeat(101))).toBeNull();
    expect(validatePassword('x'.repeat(101), { withMax: true })).not.toBeNull();
    expect(validatePasswordMatch('123456', '123457')).not.toBeNull();
    expect(validatePasswordMatch('123456', '123456')).toBeNull();
  });

  it('ad / soyad', () => {
    expect(validatePersonName('  ', 'Soyad')).toBe('Soyad boş olamaz.');
    expect(validatePersonName('a'.repeat(50))).toBeNull();
    expect(validatePersonName('a'.repeat(51))).not.toBeNull();
  });

  it('not başlığı ve içeriği (trim sonrası)', () => {
    expect(validateNoteTitle('   ')).not.toBeNull();
    expect(validateNoteTitle(` ${'a'.repeat(100)} `)).toBeNull();
    expect(validateNoteTitle('a'.repeat(101))).not.toBeNull();
    expect(validateNoteContent('\n\n')).not.toBeNull();
    expect(validateNoteContent('a'.repeat(LIMITS.noteContentMax))).toBeNull();
    expect(validateNoteContent('a'.repeat(LIMITS.noteContentMax + 1))).not.toBeNull();
  });

  it('grup ve dosya', () => {
    expect(validateGroupName('  ')).not.toBeNull();
    expect(validateGroupName('Fizik')).toBeNull();
    expect(validateGroupPassword('')).not.toBeNull();
    expect(validateGroupPasswordUpdate('123')).not.toBeNull();
    expect(validateGroupPasswordUpdate('1234')).toBeNull();
    expect(validateGroupPasswordUpdate('a'.repeat(101))).not.toBeNull();
    expect(validateFileSize({ size: 10 * 1024 * 1024 })).toBeNull();
    expect(validateFileSize({ size: 10 * 1024 * 1024 + 1 })).not.toBeNull();
  });

  it('collectErrors yalnızca hatalı alanları toplar', () => {
    const errors = collectErrors({ title: validateNoteTitle(''), content: validateNoteContent('ok') });
    expect(Object.keys(errors)).toEqual(['title']);
    expect(hasErrors(errors)).toBe(true);
    expect(hasErrors({})).toBe(false);
  });

  it('QR davet bağlantısı BASE_URL alt yolunu korur ve extractInviteToken her biçimi ayrıştırır', () => {
    const rootUrl = buildInviteUrl('tok_123', '/', 'http://localhost:5173');
    const ghPagesUrl = buildInviteUrl('tok_123', '/NoteP-Web/', 'https://user.github.io');
    expect(rootUrl).toBe('http://localhost:5173/groups/join?token=tok_123');
    expect(ghPagesUrl).toBe('https://user.github.io/NoteP-Web/groups/join?token=tok_123');
    expect(extractInviteToken('tok_123')).toBe('tok_123');
    expect(extractInviteToken(rootUrl)).toBe('tok_123');
    expect(extractInviteToken(ghPagesUrl)).toBe('tok_123');
  });
});

describe('formatters', () => {
  it('formatFileSize', () => {
    expect(formatFileSize(0)).toBe('0 B');
    expect(formatFileSize(1023)).toBe('1023 B');
    expect(formatFileSize(1536)).toBe('1.5 KB');
    expect(formatFileSize(5 * 1024 * 1024 + 300 * 1024)).toBe('5.3 MB');
  });

  it('parseApiDate saat dilimsiz değeri yerel saat kabul eder', () => {
    const d = parseApiDate('2026-12-11T03:15:42.123456')!;
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([
      2026, 11, 11, 3, 15,
    ]);
    expect(parseApiDate([2026, 12, 11, 3, 15])!.getHours()).toBe(3);
    expect(parseApiDate('geçersiz')).toBeNull();
    expect(parseApiDate(null)).toBeNull();
  });

  it('formatConversationDate: bugün HH:mm, dün "Dün", aksi halde G.A.YYYY', () => {
    const now = new Date(2026, 11, 11, 14, 0);
    expect(formatConversationDate('2026-12-11T09:05:00', now)).toBe('09:05');
    expect(formatConversationDate('2026-12-10T23:59:00', now)).toBe('Dün');
    expect(formatConversationDate('2026-03-04T10:00:00', now)).toBe('4.3.2026');
    // Ay/yıl sınırında "dün"
    expect(formatConversationDate('2026-12-31T10:00:00', new Date(2027, 0, 1, 8))).toBe('Dün');
  });

  it('formatMessageTime', () => {
    expect(formatMessageTime('2026-12-11T07:03:00')).toBe('07:03');
    expect(formatMessageTime(undefined)).toBe('');
  });
});

describe('searchHighlight', () => {
  it('eşleşme metnin sonundaysa çevresinden kesit üretir ve Türkçe harfleri doğru vurgular', () => {
    const longContent = `${'Başlangıç paragrafı '.repeat(12)}İndeksleme stratejisinde Partial Index kullanılır.`;
    const snippet = buildSearchSnippet(longContent, 'indeksleme');
    expect(snippet.startsWith('…')).toBe(true);
    expect(snippet).toContain('İndeksleme');

    const segments = splitBySearchQuery(snippet, 'indeksleme');
    expect(segments.some((s) => s.match && s.text === 'İndeksleme')).toBe(true);
  });

  it('eşleşme zaten metnin başındaysa kesit kırpmaz', () => {
    const text = 'PostgreSQL sorgu planı incelenir.';
    expect(buildSearchSnippet(text, 'sorgu')).toBe(text);
  });
});
