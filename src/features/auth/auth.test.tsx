// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { AuthProvider } from './AuthContext';
import { TOKEN_KEY } from '@/lib/tokenStorage';

function LocationProbe({ onChange }: { onChange: (path: string) => void }) {
  const loc = useLocation();
  onChange(loc.pathname);
  return null;
}

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 30_000, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  });
}

type MountedApp = {
  container: HTMLDivElement;
  getPath: () => string;
  queryClient: QueryClient;
  unmount: () => Promise<void>;
};

let activeCleanup: (() => Promise<void>) | null = null;

async function mountApp(initialEntry = '/notes'): Promise<MountedApp> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  const queryClient = createTestQueryClient();
  let currentPath = initialEntry;

  await act(async () => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <LocationProbe onChange={(p) => (currentPath = p)} />
          <AuthProvider>
            <App />
          </AuthProvider>
          <Toaster />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });

  const unmount = async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  };
  activeCleanup = unmount;

  return {
    container,
    getPath: () => currentPath,
    queryClient,
    unmount,
  };
}

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 25));
  });
}

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(async () => {
  if (activeCleanup) {
    await activeCleanup();
    activeCleanup = null;
  }
  document.body.innerHTML = '';
});

describe('Faz 3 — Auth yaşam döngüsü ve rota korumaları', () => {
  it('oturumsuz kullanıcıyı /notes rotasından /login sayfasına yönlendirir', async () => {
    const app = await mountApp('/notes');
    await flush();

    expect(app.getPath()).toBe('/login');
    expect(app.container.querySelector('h1')?.textContent).toBe('Giriş yap');
  });

  it('kayıt formunu doğrular, başarılı kayıtta otomatik giriş yapmadan /login sayfasına e-postayı taşır', async () => {
    const payloads: unknown[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        if (String(url).endsWith('/api/auth/register')) {
          payloads.push(JSON.parse(String(init?.body)));
          return json({ message: 'Kullanıcı oluşturuldu.' });
        }
        return json({ error: 'Beklenmeyen istek' }, 500);
      }),
    );

    const app = await mountApp('/register');
    await flush();

    const form = app.container.querySelector('form')!;
    // Boş gönderim: doğrulama hataları görünmeli, API çağrılmamalı
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(payloads).toHaveLength(0);
    expect(app.container.textContent).toContain('Ad boş olamaz.');
    expect(app.container.textContent).toContain('Soyad boş olamaz.');

    // Alanları doldur ve gönder
    await act(async () => {
      setInputValue(app.container.querySelector('input[name="given-name"]')!, '  Ayşe ');
      setInputValue(app.container.querySelector('input[name="family-name"]')!, ' Yılmaz ');
      setInputValue(app.container.querySelector('input[name="email"]')!, ' ayse@uni.edu.tr ');
      setInputValue(app.container.querySelector('input[name="new-password"]')!, 'Sifre123');
      setInputValue(app.container.querySelector('input[name="confirm-password"]')!, 'Sifre123');
    });
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await flush();

    expect(payloads).toEqual([
      {
        name: 'Ayşe',
        surName: 'Yılmaz',
        eMail: 'ayse@uni.edu.tr',
        password: 'Sifre123',
      },
    ]);
    // Otomatik giriş yapılmaz
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(app.getPath()).toBe('/login');
    const loginEmail = app.container.querySelector<HTMLInputElement>('input[name="email"]')!;
    expect(loginEmail.value).toBe('ayse@uni.edu.tr');
  });

  it('hatalı girişte 401 backend mesajını gösterir ve oturum süresi doldu demez', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json({ error: 'E-posta veya şifre hatalı.' }, 401)),
    );

    const app = await mountApp('/login');
    await act(async () => {
      setInputValue(app.container.querySelector('input[name="email"]')!, 'ayse@uni.edu.tr');
      setInputValue(app.container.querySelector('input[name="password"]')!, 'yanlis12');
    });
    await act(async () => {
      app.container
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await flush();

    expect(app.getPath()).toBe('/login');
    expect(app.container.textContent).toContain('E-posta veya şifre hatalı.');
    expect(app.container.textContent).not.toContain('Oturum süresi doldu');
  });

  it('giriş → F5 yenileme sonrası oturumun korunması → misafir rota yönlendirmesi → onaylı çıkış akışını tamamlar', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        const u = String(url);
        if (u.endsWith('/api/auth/login')) {
          return new Response('jwt.valid.token', { status: 200 });
        }
        if (u.endsWith('/api/auth/me')) {
          const auth = (init?.headers as Record<string, string> | undefined)?.Authorization;
          if (auth === 'Bearer jwt.valid.token') {
            return json({ id: 42, name: 'Ayşe', surName: 'Yılmaz', eMail: 'ayse@uni.edu.tr' });
          }
          return json({ error: 'Unauthorized' }, 401);
        }
        if (u.endsWith('/api/pages/my-list')) {
          return json([]);
        }
        if (u.endsWith('/api/groups/my-groups')) {
          return json([]);
        }
        return json({}, 404);
      }),
    );

    // 1. Giriş yap (/groups rotasından yönlenmiş olsun)
    const app = await mountApp('/groups');
    await flush();
    expect(app.getPath()).toBe('/login');

    await act(async () => {
      setInputValue(app.container.querySelector('input[name="email"]')!, 'ayse@uni.edu.tr');
      setInputValue(app.container.querySelector('input[name="password"]')!, 'Sifre123');
    });
    await act(async () => {
      app.container
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await flush();

    // Geldiği korumalı rotaya (/groups) dönmeli ve AppLayout kullanıcı bilgisini göstermeli
    expect(localStorage.getItem(TOKEN_KEY)).toBe('jwt.valid.token');
    expect(app.getPath()).toBe('/groups');
    expect(app.container.textContent).toContain('Ayşe Yılmaz');
    expect(app.container.textContent).toContain('ayse@uni.edu.tr');

    await app.unmount();
    activeCleanup = null;

    // 2. Sayfa yenileme (F5): token localStorage'da dururken yeniden mount edilir
    const reloaded = await mountApp('/groups');
    await flush();
    expect(reloaded.getPath()).toBe('/groups');
    expect(reloaded.container.textContent).toContain('Ayşe Yılmaz');

    await reloaded.unmount();
    activeCleanup = null;

    // 3. Oturumlu kullanıcı /login adresine giderse /notes'a yönlendirilir
    const guestCheck = await mountApp('/login');
    await flush();
    expect(guestCheck.getPath()).toBe('/notes');

    // 4. Onaylı çıkış: kenar çubuğundaki Çıkış yap butonu onay diyaloğunu açar
    const logoutBtn = guestCheck.container.querySelector<HTMLButtonElement>(
      'button[aria-label="Çıkış yap"]',
    )!;
    await act(async () => {
      logoutBtn.click();
    });
    expect(guestCheck.container.textContent).toContain('Çıkış yapılsın mı?');

    const confirmBtns = Array.from(
      guestCheck.container.querySelectorAll<HTMLButtonElement>('dialog button'),
    );
    const confirmLogout = confirmBtns.find((b) => b.textContent?.trim() === 'Çıkış yap')!;
    await act(async () => {
      confirmLogout.click();
    });
    await flush();

    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(guestCheck.getPath()).toBe('/login');
  });

  it.each([401, 403])(
    'geçersiz token durumunda (/api/auth/me → %i) takılı kalmadan /login ekranına düşer',
    async (status) => {
      localStorage.setItem(TOKEN_KEY, 'bozuk.jwt.token');
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => json({ error: 'Geçersiz oturum' }, status)),
      );

      const app = await mountApp('/notes');
      await flush();

      expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
      expect(app.getPath()).toBe('/login');
      expect(app.container.querySelector('h1')?.textContent).toBe('Giriş yap');
    },
  );

  it('oturumsuz QR davet bağlantısında /login → /register → /login geçişinde hedefi korur ve giriş sonrası /groups/join ekranına döndürür', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request) => {
        const u = String(url);
        if (u.endsWith('/api/auth/register')) return json({ message: 'Kayıt başarılı' });
        if (u.endsWith('/api/auth/login')) return new Response('jwt.new.user', { status: 200 });
        if (u.endsWith('/api/auth/me')) {
          return json({ id: 55, name: 'Kerem', surName: 'Demir', eMail: 'kerem@uni.edu.tr' });
        }
        return json({}, 404);
      }),
    );

    const app = await mountApp('/groups/join?token=tok_qr_redirect_77');
    await flush();

    // 1. /login ekranına düşer ve davet bilgi mesajını gösterir
    expect(app.getPath()).toBe('/login');
    expect(app.container.textContent).toContain('Giriş yaptıktan sonra grup davetine yönlendirileceksiniz.');

    // 2. "Kayıt ol" bağlantısına geçer, state.from korunur
    await act(async () => {
      app.container.querySelector<HTMLAnchorElement>('a[href="/register"]')!.click();
    });
    await flush();
    expect(app.getPath()).toBe('/register');
    expect(app.container.textContent).toContain('Hesabınızı oluşturup giriş yaptıktan sonra grup davetine yönlendirileceksiniz.');

    // 3. Kayıt olur -> /login'e e-posta ve from korunarak döner
    await act(async () => {
      setInputValue(app.container.querySelector('input[name="given-name"]')!, 'Kerem');
      setInputValue(app.container.querySelector('input[name="family-name"]')!, 'Demir');
      setInputValue(app.container.querySelector('input[name="email"]')!, 'kerem@uni.edu.tr');
      setInputValue(app.container.querySelector('input[name="new-password"]')!, 'Sifre123');
      setInputValue(app.container.querySelector('input[name="confirm-password"]')!, 'Sifre123');
    });
    await act(async () => {
      app.container
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await flush();

    expect(app.getPath()).toBe('/login');
    expect(app.container.textContent).toContain('Giriş yaptıktan sonra grup davetine yönlendirileceksiniz.');
    expect(app.container.querySelector<HTMLInputElement>('input[name="email"]')?.value).toBe('kerem@uni.edu.tr');

    // 4. Giriş yapar -> otomatik /groups/join?token=tok_qr_redirect_77 sayfasına döner ve token dolu gelir
    await act(async () => {
      setInputValue(app.container.querySelector('input[name="password"]')!, 'Sifre123');
    });
    await act(async () => {
      app.container
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await flush();

    expect(app.getPath()).toBe('/groups/join');
    expect(
      app.container.querySelector<HTMLInputElement>('input[name="deep-link-invite-token"]')?.value,
    ).toBe('tok_qr_redirect_77');
  });
});
