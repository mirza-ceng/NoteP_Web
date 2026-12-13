// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { AuthProvider } from '@/features/auth/AuthContext';
import { TOKEN_KEY } from '@/lib/tokenStorage';
import type { UserResponse } from '@/types/api';

const CURRENT_USER: UserResponse = {
  id: 42,
  name: 'Ayşe',
  surName: 'Yılmaz',
  eMail: 'ayse@uni.edu.tr',
};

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
  unmount: () => Promise<void>;
};

let activeCleanup: (() => Promise<void>) | null = null;

async function mountAuthedApp(initialEntry = '/profile'): Promise<MountedApp> {
  localStorage.setItem(TOKEN_KEY, 'jwt.valid.token');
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
    unmount,
  };
}

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 25));
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 25));
  });
}

function setInputValue(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
  setter?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function getOpenDialog(container: ParentNode): HTMLDialogElement {
  const dialog = container.querySelector<HTMLDialogElement>('dialog[open]');
  if (!dialog) throw new Error('Açık bir dialog bulunamadı.');
  return dialog;
}

function findButtonByText(root: ParentNode, label: string): HTMLButtonElement | undefined {
  return Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
    b.textContent?.trim().includes(label),
  );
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

describe('Faz 7 — Profil Sayfası ve Şifre Güncelleme', () => {
  it('kullanıcı bilgilerini gösterir, açılır/kapanır şifre değiştirme doğrulamalarını ve onaylı çıkışı çalıştırır', async () => {
    const updatePayloads: unknown[] = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        const u = String(url);
        const method = init?.method ?? 'GET';

        if (u.endsWith('/api/auth/me')) return json(CURRENT_USER);
        if (u.endsWith('/api/auth/update') && method === 'PUT') {
          updatePayloads.push(JSON.parse(String(init?.body)));
          return json({ message: 'Kullanıcı güncelleme başarılı.' });
        }
        return json({}, 404);
      }),
    );

    const app = await mountAuthedApp('/profile');
    await flush();

    // 1. Profil bilgileri görüntülenir
    expect(app.container.textContent).toContain('İsim');
    expect(app.container.textContent).toContain('Ayşe');
    expect(app.container.textContent).toContain('Soyisim');
    expect(app.container.textContent).toContain('Yılmaz');
    expect(app.container.textContent).toContain('Email');
    expect(app.container.textContent).toContain('ayse@uni.edu.tr');

    // 2. Şifre değiştir bölümü başlangıçta kapalıdır
    expect(app.container.querySelector('#password-change-panel')).toBeNull();

    const toggleBtn = app.container.querySelector<HTMLButtonElement>(
      'button[aria-controls="password-change-panel"]',
    )!;
    await act(async () => {
      toggleBtn.click();
    });
    expect(app.container.querySelector('#password-change-panel')).not.toBeNull();

    // 3. Kısa şifre ve eşleşmeyen tekrar doğrulaması
    const pwInput = app.container.querySelector<HTMLInputElement>('input[name="new-password"]')!;
    const confirmInput = app.container.querySelector<HTMLInputElement>(
      'input[name="confirm-new-password"]',
    )!;
    await act(async () => {
      setInputValue(pwInput, '12345');
      setInputValue(confirmInput, '123456');
    });
    await act(async () => {
      app.container
        .querySelector<HTMLFormElement>('#password-change-panel')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(updatePayloads).toHaveLength(0);
    expect(app.container.textContent).toContain('Şifre en az 6 karakter olmalı.');
    expect(app.container.textContent).toContain('Şifreler eşleşmiyor.');

    // 4. Geçerli şifre güncelleme -> PUT /api/auth/update çağrılır ve form temizlenip kapanır
    await act(async () => {
      setInputValue(pwInput, 'YeniGucluSifre99');
      setInputValue(confirmInput, 'YeniGucluSifre99');
    });
    await act(async () => {
      app.container
        .querySelector<HTMLFormElement>('#password-change-panel')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await flush();

    expect(updatePayloads).toEqual([{ password: 'YeniGucluSifre99' }]);
    expect(app.container.querySelector('#password-change-panel')).toBeNull();
    expect(localStorage.getItem(TOKEN_KEY)).toBe('jwt.valid.token');

    // 5. Onay diyaloglu Çıkış Yap
    const logoutBtn = findButtonByText(
      app.container.querySelector('section[aria-labelledby="session-section-heading"]')!,
      'Çıkış Yap',
    )!;
    await act(async () => {
      logoutBtn.click();
    });
    const confirmDialog = getOpenDialog(app.container);
    await act(async () => {
      findButtonByText(confirmDialog, 'Çıkış Yap')!.click();
    });
    await flush();

    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(app.getPath()).toBe('/login');
  });

  it('kullanıcı alanları boş döndüğünde "Profil bilgisi bulunamadı" durumunu gösterir', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request) => {
        if (String(url).endsWith('/api/auth/me')) {
          return json({ id: 42, name: '', surName: '', eMail: '' });
        }
        return json({}, 404);
      }),
    );

    const app = await mountAuthedApp('/profile');
    await flush();

    expect(app.container.textContent).toContain('Profil bilgisi bulunamadı');
  });
});
