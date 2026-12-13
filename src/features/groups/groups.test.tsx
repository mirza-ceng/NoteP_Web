// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useLocation, type InitialEntry } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { AuthProvider } from '@/features/auth/AuthContext';
import { TOKEN_KEY } from '@/lib/tokenStorage';
import type { GroupResponse, PageResponse, UserResponse } from '@/types/api';

const CURRENT_USER: UserResponse = {
  id: 42,
  name: 'Ayşe',
  surName: 'Yılmaz',
  eMail: 'ayse@uni.edu.tr',
};

const OTHER_MEMBER: UserResponse = {
  id: 999,
  name: 'Mehmet',
  surName: 'Kaya',
  eMail: 'mehmet@uni.edu.tr',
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

async function mountAuthedApp(initialEntry: InitialEntry = '/groups'): Promise<MountedApp> {
  localStorage.setItem(TOKEN_KEY, 'jwt.valid.token');
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  const queryClient = createTestQueryClient();
  let currentPath = typeof initialEntry === 'string' ? initialEntry : (initialEntry.pathname ?? '/');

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

function setFieldValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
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

describe('Faz 5 — Gruplar ve İşbirlikçi Grup Notları', () => {
  it('grup oluşturma, grup adıyla katılma (groupName) ve onaylı gruptan ayrılma akışlarını tamamlar', async () => {
    let groups: GroupResponse[] = [];
    const createPayloads: unknown[] = [];
    const joinPayloads: unknown[] = [];
    const leftGroupIds: number[] = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        const u = String(url);
        const method = init?.method ?? 'GET';

        if (u.endsWith('/api/auth/me')) return json(CURRENT_USER);
        if (u.endsWith('/api/groups/my-groups') && method === 'GET') return json(groups);
        if (u.endsWith('/api/pages/my-list')) return json([]);

        if (u.endsWith('/api/groups/create') && method === 'POST') {
          const body = JSON.parse(String(init?.body)) as { name: string; password: string };
          createPayloads.push(body);
          groups = [
            ...groups,
            { id: 1, name: body.name, members: [CURRENT_USER], pages: [] },
          ];
          return json({ message: 'Grup Oluşturma Başarılı!' });
        }

        if (u.endsWith('/api/groups/join') && method === 'POST') {
          const body = JSON.parse(String(init?.body)) as { groupName: string; password: string };
          joinPayloads.push(body);
          groups = [
            ...groups,
            {
              id: 2,
              name: body.groupName,
              members: [CURRENT_USER, OTHER_MEMBER],
              pages: [],
            },
          ];
          return json({ message: 'Gruba Katılım Başarılı!' });
        }

        if (u.endsWith('/api/groups/1') && method === 'DELETE') {
          leftGroupIds.push(1);
          groups = groups.filter((g) => g.id !== 1);
          return json({ message: 'Ayrılma işlemi başarılı.' });
        }

        return json({}, 404);
      }),
    );

    const app = await mountAuthedApp('/groups');
    await flush();

    // 1. Boş durum
    expect(app.container.textContent).toContain('Henüz bir çalışma grubunda değilsiniz');

    // 2. Grup Oluştur (trim kontrolü dahil)
    await act(async () => {
      findButtonByText(app.container, 'Grup Oluştur')!.click();
    });
    const createDialog = getOpenDialog(app.container);
    await act(async () => {
      setFieldValue(
        createDialog.querySelector<HTMLInputElement>('input[name="group-name"]')!,
        '  Fizik 101  ',
      );
      setFieldValue(
        createDialog.querySelector<HTMLInputElement>('input[name="group-password"]')!,
        'fizikSifre',
      );
    });
    await act(async () => {
      createDialog
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await flush();

    expect(createPayloads).toEqual([{ name: 'Fizik 101', password: 'fizikSifre' }]);
    expect(app.container.textContent).toContain('Fizik 101');
    expect(app.container.textContent).toContain('1 üye, 0 not');

    // 3. Gruba Katıl (ID değil, groupName gönderilmeli)
    await act(async () => {
      findButtonByText(app.container, 'Gruba Katıl')!.click();
    });
    const joinDialog = getOpenDialog(app.container);
    await act(async () => {
      setFieldValue(
        joinDialog.querySelector<HTMLInputElement>('input[name="join-group-name"]')!,
        '  Biyokimya Lab  ',
      );
      setFieldValue(
        joinDialog.querySelector<HTMLInputElement>('input[name="join-group-password"]')!,
        'lab123',
      );
    });
    await act(async () => {
      joinDialog
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await flush();

    expect(joinPayloads).toEqual([{ groupName: 'Biyokimya Lab', password: 'lab123' }]);
    expect(app.container.textContent).toContain('Biyokimya Lab');
    expect(app.container.textContent).toContain('2 üye, 0 not');

    // 4. Onaylı Gruptan Ayrıl
    const leaveFizikBtn = app.container.querySelector<HTMLButtonElement>(
      'button[aria-label="“Fizik 101” grubundan ayrıl"]',
    )!;
    await act(async () => {
      leaveFizikBtn.click();
    });
    const leaveDialog = getOpenDialog(app.container);
    await act(async () => {
      findButtonByText(leaveDialog, 'Gruptan Ayrıl')!.click();
    });
    await flush();

    expect(leftGroupIds).toEqual([1]);
    expect(app.container.textContent).not.toContain('Fizik 101');
    expect(app.container.textContent).toContain('Biyokimya Lab');
  });

  it('grup detayında üyeleri listeler, kendi notunda grup içi düzenlemeye izin verirken başkasının notunu salt-okunur açar', async () => {
    let ownNote: PageResponse = {
      id: 101,
      title: 'Enzim Kinetiği',
      content: 'Michaelis-Menten denklemi',
      groupIds: [2],
      ownerId: CURRENT_USER.id,
      ownerName: 'Ayşe Yılmaz',
    };
    const memberNote: PageResponse = {
      id: 102,
      title: 'Spektrofotometre Kalibrasyonu',
      content: 'Dalga boyu 540 nm ayarlanır.',
      groupIds: [2],
      ownerId: OTHER_MEMBER.id,
      ownerName: 'Mehmet Kaya',
    };

    const groupUpdateCalls: Array<{ url: string; body: unknown }> = [];
    let personalPutCalled = false;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        const u = String(url);
        const method = init?.method ?? 'GET';

        if (u.endsWith('/api/auth/me')) return json(CURRENT_USER);
        if (u.endsWith('/api/pages/my-list')) return json([ownNote]);
        if (u.endsWith('/api/groups/my-groups')) {
          return json([
            {
              id: 2,
              name: 'Biyokimya Lab',
              members: [CURRENT_USER, OTHER_MEMBER],
              pages: [ownNote, memberNote],
            },
          ]);
        }
        if (u.endsWith('/api/groups/2') && method === 'GET') {
          return json({
            id: 2,
            name: 'Biyokimya Lab',
            ownerId: OTHER_MEMBER.id,
            ownerName: 'Mehmet Kaya',
            members: [CURRENT_USER, OTHER_MEMBER],
            pages: [ownNote, memberNote],
          } satisfies GroupResponse);
        }
        if (u.endsWith('/api/groups/2/pages/101') && method === 'PUT') {
          const body = JSON.parse(String(init?.body)) as { title: string; content: string };
          groupUpdateCalls.push({ url: u, body });
          ownNote = { ...ownNote, title: body.title, content: body.content };
          return json({ message: 'Update başarılı.' });
        }
        if (u.endsWith('/api/pages/101') && method === 'PUT') {
          personalPutCalled = true;
          return json({ message: 'Yanlış endpoint' });
        }
        if (u.includes('/attachments')) return json({}, 405);
        return json({}, 404);
      }),
    );

    const app = await mountAuthedApp('/groups/2');
    await flush();

    // 1. Üyeler, kurucu rozeti ve notlar görünür; aktif kullanıcı kurucu değilse şifre güncelleme gizlidir
    expect(app.container.querySelector('h1')?.textContent).toBe('Biyokimya Lab');
    expect(app.container.textContent).toContain('2 üye, 2 not');
    expect(app.container.textContent).toContain('Ayşe Yılmaz');
    expect(app.container.textContent).toContain('Kurucu');
    expect(app.container.textContent).toContain('mehmet@uni.edu.tr');
    expect(findButtonByText(app.container, 'Grup Şifresini Güncelle')).toBeUndefined();

    // 2. Yalnızca kendi notunda "Düzenle" butonu bulunur; başkasının notunda bulunmaz
    const ownEditBtn = app.container.querySelector<HTMLButtonElement>(
      'button[aria-label="“Enzim Kinetiği” grup notunu düzenle"]',
    );
    const foreignEditBtn = app.container.querySelector<HTMLButtonElement>(
      'button[aria-label="“Spektrofotometre Kalibrasyonu” grup notunu düzenle"]',
    );
    expect(ownEditBtn).not.toBeNull();
    expect(foreignEditBtn).toBeNull();

    // 3. Başkasının notunu görüntüle -> salt-okunur detay -> Gruba dön
    const foreignNoteLink = app.container.querySelector<HTMLAnchorElement>('a[href="/notes/102"]')!;
    await act(async () => {
      foreignNoteLink.click();
    });
    await flush();

    expect(app.getPath()).toBe('/notes/102');
    expect(app.container.textContent).toContain('Salt-okunur');
    expect(findButtonByText(app.container, 'Düzenle')).toBeUndefined();
    expect(findButtonByText(app.container, 'Sil')).toBeUndefined();

    const backToGroup = app.container.querySelector<HTMLAnchorElement>('a[href="/groups/2"]')!;
    await act(async () => {
      backToGroup.click();
    });
    await flush();
    expect(app.getPath()).toBe('/groups/2');

    // 4. Kendi grup notunu düzenle -> "Grup notu düzenleniyor" etiketi ve PUT /api/groups/2/pages/101
    await act(async () => {
      app.container
        .querySelector<HTMLButtonElement>(
          'button[aria-label="“Enzim Kinetiği” grup notunu düzenle"]',
        )!
        .click();
    });
    await flush();

    expect(app.getPath()).toBe('/groups/2/pages/101/edit');
    expect(app.container.textContent).toContain('Grup notu düzenleniyor');

    await act(async () => {
      setFieldValue(
        app.container.querySelector<HTMLInputElement>('input[name="title"]')!,
        'Enzim Kinetiği ve İnhibisyon',
      );
    });
    await act(async () => {
      app.container
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await flush();

    expect(personalPutCalled).toBe(false);
    expect(groupUpdateCalls).toHaveLength(1);
    expect(groupUpdateCalls[0]!.url).toContain('/api/groups/2/pages/101');
    expect(groupUpdateCalls[0]!.body).toEqual({
      title: 'Enzim Kinetiği ve İnhibisyon',
      content: 'Michaelis-Menten denklemi',
    });
    expect(app.getPath()).toBe('/groups/2');
    expect(app.container.textContent).toContain('Enzim Kinetiği ve İnhibisyon');
  });

  it('yalnızca grup yöneticisi (owner) grup şifresini güncelleyebilir; 4..100 karakter ve tekrar eşleşme doğrulaması çalışır', async () => {
    const passwordUpdates: unknown[] = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        const u = String(url);
        const method = init?.method ?? 'GET';

        if (u.endsWith('/api/auth/me')) return json(CURRENT_USER);
        if (u.endsWith('/api/groups/9') && method === 'GET') {
          return json({
            id: 9,
            name: 'Yönetici Grubu',
            ownerId: CURRENT_USER.id,
            ownerName: 'Ayşe Yılmaz',
            members: [CURRENT_USER, OTHER_MEMBER],
            pages: [],
          } satisfies GroupResponse);
        }
        if (u.endsWith('/api/groups/9/password') && method === 'PUT') {
          passwordUpdates.push(JSON.parse(String(init?.body)));
          return json({ message: 'Grup şifresi başarıyla güncellendi.' });
        }
        return json({}, 404);
      }),
    );

    const app = await mountAuthedApp('/groups/9');
    await flush();

    // Yönetici olduğu için buton görünür
    const openBtn = findButtonByText(app.container, 'Grup Şifresini Güncelle');
    expect(openBtn).toBeDefined();

    await act(async () => {
      openBtn!.click();
    });

    const dialog = getOpenDialog(app.container);
    const pwInput = dialog.querySelector<HTMLInputElement>('input[name="new-group-password"]')!;
    const confirmInput = dialog.querySelector<HTMLInputElement>(
      'input[name="confirm-group-password"]',
    )!;

    // < 4 karakter ve eşleşmeyen tekrar engellenir
    await act(async () => {
      setFieldValue(pwInput, '123');
      setFieldValue(confirmInput, '1234');
    });
    await act(async () => {
      dialog
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(passwordUpdates).toHaveLength(0);
    expect(dialog.textContent).toContain('Grup şifresi en az 4 karakter olmalı.');
    expect(dialog.textContent).toContain('Şifreler eşleşmiyor.');

    // Geçerli şifre + eşleşen tekrar -> PUT /api/groups/9/password çağrılır ve modal kapanır
    await act(async () => {
      setFieldValue(pwInput, 'yeniGrupSifresi123');
      setFieldValue(confirmInput, 'yeniGrupSifresi123');
    });
    await act(async () => {
      dialog
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await flush();

    expect(passwordUpdates).toEqual([{ password: 'yeniGrupSifresi123' }]);
    expect(app.container.querySelector('dialog[open]')).toBeNull();
  });
});
