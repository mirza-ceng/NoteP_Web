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
import type {
  GroupInviteResponse,
  GroupMemberResponse,
  GroupResponse,
  GroupRole,
  PageResponse,
  UserResponse,
} from '@/types/api';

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

function asMember(user: UserResponse, role: GroupRole): GroupMemberResponse {
  return { ...user, role, joinedAt: '2026-12-01T10:00:00' };
}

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
            {
              id: 1,
              name: body.name,
              ownerId: CURRENT_USER.id,
              ownerName: 'Ayşe Yılmaz',
              members: [asMember(CURRENT_USER, 'OWNER')],
              pages: [],
            },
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
              ownerId: OTHER_MEMBER.id,
              ownerName: 'Mehmet Kaya',
              members: [asMember(CURRENT_USER, 'MEMBER'), asMember(OTHER_MEMBER, 'OWNER')],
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
              ownerId: OTHER_MEMBER.id,
              ownerName: 'Mehmet Kaya',
              members: [asMember(CURRENT_USER, 'MEMBER'), asMember(OTHER_MEMBER, 'OWNER')],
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
            members: [asMember(CURRENT_USER, 'MEMBER'), asMember(OTHER_MEMBER, 'OWNER')],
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
            members: [asMember(CURRENT_USER, 'OWNER'), asMember(OTHER_MEMBER, 'MEMBER')],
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

  it('OWNER rol güncelleme, moderasyonla not çıkarma, fork (kopyala) ve kurucu ayrılma korumasını doğru çalıştırır', async () => {
    let otherRole: GroupRole = 'MEMBER';
    let pages: PageResponse[] = [
      {
        id: 201,
        title: 'Mehmetin Ders Notu',
        content: 'Grup içeriği',
        groupIds: [12],
        ownerId: OTHER_MEMBER.id,
        ownerName: 'Mehmet Kaya',
      },
    ];
    const roleCalls: unknown[] = [];
    const copyCalls: string[] = [];
    const moderateCalls: string[] = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        const u = String(url);
        const method = init?.method ?? 'GET';

        if (u.endsWith('/api/auth/me')) return json(CURRENT_USER);
        if (u.endsWith('/api/pages/my-list')) return json([]);
        if (u.endsWith('/api/groups/my-groups')) return json([]);
        if (u.endsWith('/api/groups/12') && method === 'GET') {
          return json({
            id: 12,
            name: 'RBAC Grubu',
            ownerId: CURRENT_USER.id,
            ownerName: 'Ayşe Yılmaz',
            members: [asMember(CURRENT_USER, 'OWNER'), asMember(OTHER_MEMBER, otherRole)],
            pages,
          } satisfies GroupResponse);
        }
        if (u.endsWith('/api/groups/12/members/999/role') && method === 'PUT') {
          const body = JSON.parse(String(init?.body)) as { role: GroupRole };
          roleCalls.push(body);
          otherRole = body.role;
          return json({ message: 'Üye rolü başarıyla güncellendi.' });
        }
        if (u.endsWith('/api/groups/12/pages/201/copy') && method === 'POST') {
          copyCalls.push(u);
          return json({
            id: 301,
            title: 'Mehmetin Ders Notu',
            content: 'Grup içeriği',
            groupIds: [],
            ownerId: CURRENT_USER.id,
            ownerName: 'Ayşe Yılmaz',
          } satisfies PageResponse);
        }
        if (u.endsWith('/api/groups/12/pages/201') && method === 'DELETE') {
          moderateCalls.push(u);
          pages = [];
          return json({ message: 'Not gruptan çıkarıldı.' });
        }
        return json({}, 404);
      }),
    );

    const app = await mountAuthedApp('/groups/12');
    await flush();

    // 1. Başka üye varken OWNER "Gruptan Ayrıl" tıklayınca yönlendirme modalı açılır
    await act(async () => {
      findButtonByText(app.container, 'Gruptan Ayrıl')!.click();
    });
    const blockedDialog = getOpenDialog(app.container);
    expect(blockedDialog.textContent).toContain('Önce kuruculuğu devretmelisiniz');
    await act(async () => {
      findButtonByText(blockedDialog, 'Üyelere Dön')!.click();
    });

    // 2. Üye işlemleri okuna tıklayıp rolünü ADMIN olarak güncelle
    expect(
      app.container.querySelector('select[aria-label="Mehmet Kaya rolünü değiştir"]'),
    ).toBeNull();
    const expandMemberBtn = app.container.querySelector<HTMLButtonElement>(
      'button[aria-label="Mehmet Kaya üye işlemlerini göster"]',
    )!;
    await act(async () => {
      expandMemberBtn.click();
    });
    const roleSelect = app.container.querySelector<HTMLSelectElement>(
      'select[aria-label="Mehmet Kaya rolünü değiştir"]',
    )!;
    await act(async () => {
      roleSelect.value = 'ADMIN';
      roleSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await flush();
    expect(roleCalls).toEqual([{ role: 'ADMIN' }]);

    // 3. Başkasının notunu kopyala (Fork)
    await act(async () => {
      findButtonByText(app.container, 'Notlarıma Kopyala')!.click();
    });
    await flush();
    expect(copyCalls).toHaveLength(1);

    // 4. Başkasının notunu moderasyonla gruptan çıkar (kişisel not silinmez açıklaması ile)
    await act(async () => {
      findButtonByText(app.container, 'Gruptan Çıkar')!.click();
    });
    const modDialog = getOpenDialog(app.container);
    expect(modDialog.textContent).toContain('not sahibinin kişisel notu ve dosyaları silinmez');
    await act(async () => {
      findButtonByText(modDialog, 'Gruptan Çıkar')!.click();
    });
    await flush();
    expect(moderateCalls).toHaveLength(1);
    expect(app.container.textContent).toContain('Bu grupta henüz not yok');
  });

  it('QR davet üretme, aktif davet iptali ve /groups/join?token=... ile gruba katılma çalışır', async () => {
    let invites: GroupInviteResponse[] = [];
    const joinedTokens: string[] = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        const u = String(url);
        const method = init?.method ?? 'GET';

        if (u.endsWith('/api/auth/me')) return json(CURRENT_USER);
        if (u.endsWith('/api/groups/my-groups')) return json([]);
        if (u.endsWith('/api/groups/15') && method === 'GET') {
          return json({
            id: 15,
            name: 'QR Çalışma Grubu',
            ownerId: CURRENT_USER.id,
            ownerName: 'Ayşe Yılmaz',
            members: [asMember(CURRENT_USER, 'OWNER')],
            pages: [],
          } satisfies GroupResponse);
        }
        if (u.endsWith('/api/groups/15/invites') && method === 'GET') {
          return json(invites);
        }
        if (u.endsWith('/api/groups/15/invites') && method === 'POST') {
          const created: GroupInviteResponse = {
            id: 77,
            token: 'tok_abc1234567890xyz',
            groupId: 15,
            groupName: 'QR Çalışma Grubu',
            createdById: CURRENT_USER.id,
            createdByName: 'Ayşe Yılmaz',
            defaultRole: 'MEMBER',
            expiresAt: '2026-12-20T12:00:00',
            maxUses: 5,
            usedCount: 0,
            revoked: false,
            createdAt: '2026-12-18T12:00:00',
          };
          invites = [created];
          return json(created);
        }
        if (u.endsWith('/api/groups/15/invites/77') && method === 'DELETE') {
          invites = [];
          return json({ message: 'Davet iptal edildi.' });
        }
        if (u.endsWith('/api/groups/join-by-invite') && method === 'POST') {
          const body = JSON.parse(String(init?.body)) as { token: string };
          joinedTokens.push(body.token);
          return json({
            id: 15,
            name: 'QR Çalışma Grubu',
            ownerId: OTHER_MEMBER.id,
            ownerName: 'Mehmet Kaya',
            members: [asMember(OTHER_MEMBER, 'OWNER'), asMember(CURRENT_USER, 'MEMBER')],
            pages: [],
          } satisfies GroupResponse);
        }
        return json({}, 404);
      }),
    );

    // 1. Grup detayında QR Davet modalını aç, davet üret ve iptal et
    const app = await mountAuthedApp('/groups/15');
    await flush();

    await act(async () => {
      findButtonByText(app.container, 'Davet Et (QR)')!.click();
    });
    await flush();

    const inviteDialog = getOpenDialog(app.container);
    expect(inviteDialog.textContent).toContain('Aktif davet bulunmuyor');

    await act(async () => {
      findButtonByText(inviteDialog, 'Davet Kodu Üret')!.click();
    });
    await flush();

    expect(inviteDialog.textContent).toContain('tok_abc1234567890xyz');
    expect(inviteDialog.querySelector('svg[aria-label="Grup davet QR kodu"]')).not.toBeNull();

    await act(async () => {
      findButtonByText(inviteDialog, 'İptal Et')!.click();
    });
    await flush();
    expect(inviteDialog.textContent).toContain('Aktif davet bulunmuyor');
    await app.unmount();

    // 2. Deep-link /groups/join?token=... ile gruba katıl -> doğrudan /groups/15'e yönlendirilir
    const joinApp = await mountAuthedApp('/groups/join?token=tok_deeplink_999');
    await flush();

    const tokenInput = joinApp.container.querySelector<HTMLInputElement>(
      'input[name="deep-link-invite-token"]',
    )!;
    expect(tokenInput.value).toBe('tok_deeplink_999');

    await act(async () => {
      findButtonByText(joinApp.container, 'Gruba Katıl')!.click();
    });
    await flush();

    expect(joinedTokens).toEqual(['tok_deeplink_999']);
    expect(joinApp.getPath()).toBe('/groups/15');
  });

  it('grup notlarında başlık, içerik ve yazar (ownerName) araması, sayaç ve sıralama çalışır', async () => {
    const pages: PageResponse[] = [
      {
        id: 10,
        title: 'Zaman Analizi',
        content: 'İlk notun içeriği.',
        groupIds: [20],
        ownerId: CURRENT_USER.id,
        ownerName: 'Ayşe Yılmaz',
      },
      {
        id: 22,
        title: 'Algoritma Tasarımı',
        content: `${'Giriş paragrafı '.repeat(12)}Dinamik programlama tablosu kullanılır.`,
        groupIds: [20],
        ownerId: OTHER_MEMBER.id,
        ownerName: 'Mehmet Kaya',
      },
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request) => {
        const u = String(url);
        if (u.endsWith('/api/auth/me')) return json(CURRENT_USER);
        if (u.endsWith('/api/groups/20')) {
          return json({
            id: 20,
            name: 'Algoritma Grubu',
            ownerId: CURRENT_USER.id,
            ownerName: 'Ayşe Yılmaz',
            members: [asMember(CURRENT_USER, 'OWNER'), asMember(OTHER_MEMBER, 'MEMBER')],
            pages,
          } satisfies GroupResponse);
        }
        return json({}, 404);
      }),
    );

    const app = await mountAuthedApp('/groups/20');
    await flush();

    const getNoteTitles = () =>
      Array.from(app.container.querySelectorAll('article h3')).map((el) => el.textContent?.trim());

    // Varsayılan: En yeni (id 22 -> id 10)
    expect(getNoteTitles()).toEqual(['Algoritma Tasarımı', 'Zaman Analizi']);

    // Sıralamayı Başlık (Z–A) yap
    const sortSelect = app.container.querySelector<HTMLSelectElement>(
      'select[aria-label="Grup notlarını sırala"]',
    )!;
    await act(async () => {
      sortSelect.value = 'title-desc';
      sortSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(getNoteTitles()).toEqual(['Zaman Analizi', 'Algoritma Tasarımı']);

    // Yazar adına göre ara -> yalnızca Mehmet'in notu kalır ve 1 / 2 not görünür
    const searchInput = app.container.querySelector<HTMLInputElement>(
      'input[aria-label="Grup notlarında ara"]',
    )!;
    await act(async () => {
      setFieldValue(searchInput, 'Mehmet');
    });
    expect(getNoteTitles()).toEqual(['Algoritma Tasarımı']);
    expect(app.container.textContent).toContain('1 / 2 not');
    expect(app.container.querySelector('mark')?.textContent).toBe('Mehmet');

    // İçeriğin sonundaki kelimeye göre ara -> kesit açılır ve <mark> vurgulanır
    await act(async () => {
      setFieldValue(searchInput, 'programlama');
    });
    expect(getNoteTitles()).toEqual(['Algoritma Tasarımı']);
    expect(app.container.querySelector('mark')?.textContent).toBe('programlama');
  });
});
