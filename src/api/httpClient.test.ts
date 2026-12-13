import { describe, expect, it, vi } from 'vitest';
import { ApiError, MESSAGES, UNAUTHORIZED_EVENT, http } from './httpClient';
import { authApi, parseLoginToken } from './authApi';
import { chatApi, buildChatRequest } from './chatApi';
import { pagesApi } from './pagesApi';
import { TOKEN_KEY } from '@/lib/tokenStorage';
import { env } from '@/config/env';

type FetchCall = { url: string; init: RequestInit };

function mockFetch(factory: () => Response | Promise<Response>) {
  const calls: FetchCall[] = [];
  const fn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return factory();
  });
  vi.stubGlobal('fetch', fn);
  return calls;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const headersOf = (call: FetchCall) => call.init.headers as Record<string, string>;

describe('httpClient', () => {
  it('token varsa Authorization: Bearer başlığını ekler', async () => {
    localStorage.setItem(TOKEN_KEY, 'abc.def');
    const calls = mockFetch(() => json([]));
    await http.get('/api/pages/my-list');
    expect(calls[0].url).toBe(`${env.apiBaseUrl}/api/pages/my-list`);
    expect(headersOf(calls[0]).Authorization).toBe('Bearer abc.def');
  });

  it('token yoksa Authorization başlığı eklenmez', async () => {
    const calls = mockFetch(() => json([]));
    await http.get('/api/pages/my-list');
    expect(headersOf(calls[0]).Authorization).toBeUndefined();
  });

  it('JSON gövdede Content-Type: application/json gönderir', async () => {
    const calls = mockFetch(() => json({ message: 'ok' }));
    await http.post('/api/pages/save', { title: 'a', content: 'b' });
    expect(headersOf(calls[0])['Content-Type']).toBe('application/json');
    expect(calls[0].init.body).toBe(JSON.stringify({ title: 'a', content: 'b' }));
  });

  it('FormData gövdede Content-Type başlığı eklemez', async () => {
    const calls = mockFetch(() => json({ id: 1 }));
    const file = new File(['merhaba'], 'not.txt', { type: 'text/plain' });
    await pagesApi.uploadAttachment(7, file);
    expect(calls[0].url).toBe(`${env.apiBaseUrl}/api/pages/7/attachments`);
    expect(calls[0].init.body).toBeInstanceOf(FormData);
    expect((calls[0].init.body as FormData).get('file')).toBeInstanceOf(File);
    expect(headersOf(calls[0])['Content-Type']).toBeUndefined();
  });

  it('204 No Content yanıtını JSON parse etmeden undefined döner', async () => {
    const calls = mockFetch(() => new Response(null, { status: 204 }));
    await expect(chatApi.deleteConversation(3)).resolves.toBeUndefined();
    expect(calls[0].init.method).toBe('DELETE');
    expect(calls[0].url).toBe(`${env.apiBaseUrl}/api/chat/conversations/3`);
  });

  it('content-length: 0 yanıtını boş kabul eder', async () => {
    mockFetch(() => new Response('', { status: 200, headers: { 'content-length': '0' } }));
    await expect(http.delete('/api/x')).resolves.toBeUndefined();
  });

  it('401: token silinir, auth:unauthorized olayı yayılır ve oturum mesajı fırlatılır', async () => {
    localStorage.setItem(TOKEN_KEY, 'expired');
    mockFetch(() => json({ error: 'JWT expired', status: 401 }, 401));
    const listener = vi.fn();
    window.addEventListener(UNAUTHORIZED_EVENT, listener);

    const error = await http.get('/api/auth/me').catch((e: unknown) => e);
    window.removeEventListener(UNAUTHORIZED_EVENT, listener);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(401);
    expect((error as ApiError).message).toBe(MESSAGES.sessionExpired);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('403: oturum kapatılmaz, backend error mesajı korunur', async () => {
    localStorage.setItem(TOKEN_KEY, 'valid');
    mockFetch(() => json({ error: 'Bu notu düzenleme yetkiniz yok.', status: 403 }, 403));
    const listener = vi.fn();
    window.addEventListener(UNAUTHORIZED_EVENT, listener);

    const error = (await http.put('/api/pages/5', {}).catch((e: unknown) => e)) as ApiError;
    window.removeEventListener(UNAUTHORIZED_EVENT, listener);

    expect(error.status).toBe(403);
    expect(error.isForbidden).toBe(true);
    expect(error.message).toBe('Bu notu düzenleme yetkiniz yok.');
    expect(listener).not.toHaveBeenCalled();
    expect(localStorage.getItem(TOKEN_KEY)).toBe('valid');
  });

  it('hata mesajında error → message → bilinmeyen hata sırasını izler', async () => {
    mockFetch(() => json({ message: 'Mesaj alanı' }, 400));
    await expect(http.get('/a')).rejects.toThrow('Mesaj alanı');

    mockFetch(() => json({}, 500));
    await expect(http.get('/a')).rejects.toThrow(MESSAGES.unknown);
  });

  it('400 validasyon hatalarını alan bazında sunar', async () => {
    mockFetch(() =>
      json({ error: 'title: Başlık boş olamaz', validationErrors: { title: 'Başlık boş olamaz' } }, 400),
    );
    const error = (await http.post('/api/pages/save', {}).catch((e: unknown) => e)) as ApiError;
    expect(error.validationErrors).toEqual({ title: 'Başlık boş olamaz' });
  });

  it('ağ hatasında Türkçe bağlantı mesajı üretir', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    const error = (await http.get('/a').catch((e: unknown) => e)) as ApiError;
    expect(error.kind).toBe('network');
    expect(error.message).toBe(MESSAGES.network);
  });

  it('zaman aşımında Türkçe zaman aşımı mesajı üretir', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
          }),
      ),
    );
    const error = (await http.get('/a', { timeoutMs: 20 }).catch((e: unknown) => e)) as ApiError;
    expect(error.kind).toBe('timeout');
    expect(error.message).toBe(MESSAGES.timeout);
  });
});

describe('authApi.login', () => {
  it('düz metin JWT yanıtını döndürür ve 401 yönlendirmesi yapmaz', async () => {
    const calls = mockFetch(() => new Response('eyJhbGciOi.payload.sig', { status: 200 }));
    await expect(authApi.login({ eMail: 'a@b.com', password: '123456' })).resolves.toBe(
      'eyJhbGciOi.payload.sig',
    );
    expect(calls[0].init.body).toBe(JSON.stringify({ eMail: 'a@b.com', password: '123456' }));
  });

  it('JSON fallback: token veya accessToken alanını okur', () => {
    expect(parseLoginToken('{"token":"t1"}')).toBe('t1');
    expect(parseLoginToken('{"accessToken":"t2"}')).toBe('t2');
    expect(parseLoginToken('"t3"')).toBe('t3');
    expect(() => parseLoginToken('{"foo":1}')).toThrow(ApiError);
    expect(() => parseLoginToken('')).toThrow(ApiError);
  });

  it('hatalı girişte 401 backend mesajını korur, oturum olayı yaymaz', async () => {
    mockFetch(() => json({ error: 'E-posta veya şifre hatalı' }, 401));
    const listener = vi.fn();
    window.addEventListener(UNAUTHORIZED_EVENT, listener);
    await expect(authApi.login({ eMail: 'a@b.com', password: 'x' })).rejects.toThrow(
      'E-posta veya şifre hatalı',
    );
    window.removeEventListener(UNAUTHORIZED_EVENT, listener);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('pagesApi.getAttachments (hibrit)', () => {
  it('200 yanıtında listeyi döner', async () => {
    mockFetch(() => json([{ id: 1, fileName: 'a.pdf' }]));
    await expect(pagesApi.getAttachments(1)).resolves.toHaveLength(1);
  });

  it.each([404, 405])('%i yanıtında sessizce null döner', async (status) => {
    mockFetch(() => json({ error: 'Not supported' }, status));
    await expect(pagesApi.getAttachments(1)).resolves.toBeNull();
  });

  it('diğer hataları yukarı fırlatır', async () => {
    mockFetch(() => json({ error: 'Yetkisiz' }, 403));
    await expect(pagesApi.getAttachments(1)).rejects.toThrow('Yetkisiz');
  });
});

describe('buildChatRequest', () => {
  it('boş pageIds ve null conversationId anahtarlarını eklemez', () => {
    expect(buildChatRequest('selam', [], null)).toEqual({ message: 'selam' });
    expect(JSON.stringify(buildChatRequest('selam', null, undefined))).toBe('{"message":"selam"}');
  });

  it('dolu değerleri ekler (conversationId 0 dahil)', () => {
    expect(buildChatRequest('m', [1, 2], 0)).toEqual({ message: 'm', pageIds: [1, 2], conversationId: 0 });
  });
});
