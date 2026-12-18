// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useLocation, type InitialEntry } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { AuthProvider } from '@/features/auth/AuthContext';
import { TOKEN_KEY } from '@/lib/tokenStorage';
import type { AttachmentResponse, GroupResponse, PageResponse, UserResponse } from '@/types/api';
import { attachmentSessionStore } from './attachmentSessionStore';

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

async function mountAuthedApp(initialEntry: InitialEntry = '/notes'): Promise<MountedApp> {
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
    await new Promise((r) => setTimeout(r, 20));
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
}

function getOpenDialog(container: ParentNode): HTMLDialogElement {
  const dialog = container.querySelector<HTMLDialogElement>('dialog[open]');
  if (!dialog) throw new Error('Açık bir dialog bulunamadı.');
  return dialog;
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

function findButtonByText(root: ParentNode, label: string): HTMLButtonElement | undefined {
  return Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
    b.textContent?.trim().includes(label),
  );
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  attachmentSessionStore.clearAll();
});

afterEach(async () => {
  if (activeCleanup) {
    await activeCleanup();
    activeCleanup = null;
  }
  attachmentSessionStore.clearAll();
  document.body.innerHTML = '';
});

describe('Faz 4 — Kişisel Notlar, Not Detayı, Sahiplik ve Dosya Ekleri', () => {
  it('boş durumdan not oluşturur, düzenler ve siler; liste ve detay sayfa yenilemeden güncel kalır', async () => {
    let notes: PageResponse[] = [];
    const savedBodies: unknown[] = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        const u = String(url);
        const method = init?.method ?? 'GET';

        if (u.endsWith('/api/auth/me')) return json(CURRENT_USER);
        if (u.endsWith('/api/pages/my-list') && method === 'GET') return json(notes);
        if (u.endsWith('/api/groups/my-groups') && method === 'GET') return json([]);
        if (u.endsWith('/api/pages/save') && method === 'POST') {
          const body = JSON.parse(String(init?.body)) as { title: string; content: string };
          savedBodies.push(body);
          notes = [
            ...notes,
            {
              id: 10,
              title: body.title,
              content: body.content,
              groupIds: [],
              ownerId: CURRENT_USER.id,
              ownerName: 'Ayşe Yılmaz',
            },
          ];
          return json({ message: 'Not oluşturma başarılı.' });
        }
        if (u.endsWith('/api/pages/10') && method === 'PUT') {
          const body = JSON.parse(String(init?.body)) as { title: string; content: string };
          notes = notes.map((n) =>
            n.id === 10 ? { ...n, title: body.title, content: body.content } : n,
          );
          return json({ message: 'Update başarılı.' });
        }
        if (u.endsWith('/api/pages/10') && method === 'DELETE') {
          notes = notes.filter((n) => n.id !== 10);
          return json({ message: 'Silme işlemi başarılı.' });
        }
        if (u.endsWith('/api/pages/10/attachments') && method === 'GET') {
          return json({ error: 'Method Not Allowed' }, 405);
        }
        return json({}, 404);
      }),
    );

    const app = await mountAuthedApp('/notes');
    await flush();

    // 1. Boş durum
    expect(app.container.textContent).toContain('Henüz notunuz yok');
    const createCta = findButtonByText(app.container, 'İlk Notu Oluştur')!;
    await act(async () => {
      createCta.click();
    });
    expect(app.getPath()).toBe('/notes/new');

    // 2. Doğrulama + trim ile oluşturma
    const form = app.container.querySelector('form')!;
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(app.container.textContent).toContain('Başlık boş olamaz.');
    expect(app.container.textContent).toContain('İçerik boş olamaz.');

    await act(async () => {
      setFieldValue(
        app.container.querySelector<HTMLInputElement>('input[name="title"]')!,
        '  Termodinamik Özeti  ',
      );
      setFieldValue(
        app.container.querySelector<HTMLTextAreaElement>('textarea[name="content"]')!,
        '  Entropi kapalı sistemde azalmaz.  ',
      );
    });
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await flush();

    expect(savedBodies).toEqual([
      { title: 'Termodinamik Özeti', content: 'Entropi kapalı sistemde azalmaz.' },
    ]);
    expect(app.getPath()).toBe('/notes');
    expect(app.container.textContent).toContain('Termodinamik Özeti');

    // 3. Karta tıklayıp detaya geç -> Düzenle -> Kaydet -> Detay anında güncellenir
    const cardLink = app.container.querySelector<HTMLAnchorElement>('a[href="/notes/10"]')!;
    await act(async () => {
      cardLink.click();
    });
    await flush();
    expect(app.getPath()).toBe('/notes/10');

    const editBtn = findButtonByText(app.container, 'Düzenle')!;
    await act(async () => {
      editBtn.click();
    });
    await flush();
    expect(app.getPath()).toBe('/notes/10/edit');

    await act(async () => {
      setFieldValue(
        app.container.querySelector<HTMLInputElement>('input[name="title"]')!,
        'Termodinamik 2. Yasa',
      );
    });
    await act(async () => {
      app.container
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await flush();

    expect(app.getPath()).toBe('/notes/10');
    expect(app.container.querySelector('h1')?.textContent).toBe('Termodinamik 2. Yasa');

    // 4. Detaydan onaylı silme -> listeye döner ve boş duruma geçer
    const deleteBtn = findButtonByText(app.container, 'Sil')!;
    await act(async () => {
      deleteBtn.click();
    });
    const confirmDelete = findButtonByText(getOpenDialog(app.container), 'Notu sil')!;
    await act(async () => {
      confirmDelete.click();
    });
    await flush();

    expect(app.getPath()).toBe('/notes');
    expect(app.container.textContent).toContain('Henüz notunuz yok');
  });

  it('çoklu gruba ekleme (boş grup uyarısı dahil), grup adı rozeti ve tekil gruptan çıkarma kurallarını uygular', async () => {
    let note: PageResponse = {
      id: 21,
      title: 'Biyokimya Notu',
      content: 'ATP sentezi özeti',
      groupIds: [],
      ownerId: CURRENT_USER.id,
      ownerName: 'Ayşe Yılmaz',
    };
    let groups: GroupResponse[] = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        const u = String(url);
        const method = init?.method ?? 'GET';

        if (u.endsWith('/api/auth/me')) return json(CURRENT_USER);
        if (u.endsWith('/api/pages/my-list')) return json([note]);
        if (u.endsWith('/api/pages/21/attachments')) return json({}, 404);
        if (u.endsWith('/api/groups/my-groups')) return json(groups);
        if (u.endsWith('/api/pages/21/add-to-group/5') && method === 'PUT') {
          note = { ...note, groupIds: Array.from(new Set([...note.groupIds, 5])) };
          return json({ message: 'Not başarıyla gruba dahil edildi.' });
        }
        if (u.endsWith('/api/pages/21/add-to-group/6') && method === 'PUT') {
          note = { ...note, groupIds: Array.from(new Set([...note.groupIds, 6])) };
          return json({ message: 'Not başarıyla gruba dahil edildi.' });
        }
        if (u.endsWith('/api/pages/21/remove-from-group/5') && method === 'PUT') {
          note = { ...note, groupIds: note.groupIds.filter((gid) => gid !== 5) };
          return json({ message: 'Not belirtilen gruptan çıkarıldı.' });
        }
        return json({}, 404);
      }),
    );

    const app = await mountAuthedApp('/notes/21');
    await flush();

    // Başlangıçta grupta değil: "Gruba Ekle" görünür, "Gruptan Çıkar" gizli
    expect(findButtonByText(app.container, 'Gruba Ekle')).toBeDefined();
    expect(findButtonByText(app.container, 'Gruptan Çıkar')).toBeUndefined();

    // 1. Hiç grubu yokken uyarı mesajı gösterilir
    await act(async () => {
      findButtonByText(app.container, 'Gruba Ekle')!.click();
    });
    await flush();
    expect(app.container.textContent).toContain(
      'Hiç grubunuz yok. Önce bir grup oluşturun veya katılın.',
    );

    await act(async () => {
      findButtonByText(getOpenDialog(app.container), 'Kapat')!.click();
    });

    // 2. İki grup varken (+ bir VIEWER grup devre dışı) ilk gruba ekle
    groups = [
      {
        id: 5,
        name: 'Biyokimya Lab',
        members: [{ ...CURRENT_USER, role: 'MEMBER', joinedAt: '2026-12-01T10:00:00' }],
        pages: [],
      },
      {
        id: 6,
        name: 'Fizik 101',
        members: [{ ...CURRENT_USER, role: 'OWNER', joinedAt: '2026-12-01T10:00:00' }],
        pages: [],
      },
      {
        id: 7,
        name: 'Sadece İzle Grubu',
        members: [{ ...CURRENT_USER, role: 'VIEWER', joinedAt: '2026-12-01T10:00:00' }],
        pages: [],
      },
    ];
    await act(async () => {
      findButtonByText(app.container, 'Gruba Ekle')!.click();
    });
    await flush();

    // VIEWER rolündeki grup listede devre dışı ve "İzleyici" rozetli olmalı
    const addDialog = getOpenDialog(app.container);
    expect(addDialog.textContent).toContain('Sadece İzle Grubu');
    expect(addDialog.textContent).toContain('İzleyici');
    const radios = Array.from(addDialog.querySelectorAll<HTMLInputElement>('input[type="radio"]'));
    expect(radios[2]?.disabled).toBe(true);

    const dialogConfirm = Array.from(
      getOpenDialog(app.container).querySelectorAll<HTMLButtonElement>('footer button'),
    ).find((b) => b.textContent?.trim() === 'Gruba Ekle')!;
    await act(async () => {
      dialogConfirm.click();
    });
    await flush();

    // N:M paylaşım: "Gruba Ekle" hâlâ açık kalır, "Biyokimya Lab" rozeti ve "Gruptan Çıkar" görünür
    expect(findButtonByText(app.container, 'Gruba Ekle')).toBeDefined();
    expect(findButtonByText(app.container, 'Gruptan Çıkar')).toBeDefined();
    expect(findButtonByText(app.container, 'Biyokimya Lab')).toBeDefined();

    // 3. İkinci gruba da ekle -> "Tüm Gruplardan Çıkar" görünür
    await act(async () => {
      findButtonByText(app.container, 'Gruba Ekle')!.click();
    });
    await flush();
    const dialogConfirm2 = Array.from(
      getOpenDialog(app.container).querySelectorAll<HTMLButtonElement>('footer button'),
    ).find((b) => b.textContent?.trim() === 'Gruba Ekle')!;
    await act(async () => {
      dialogConfirm2.click();
    });
    await flush();

    expect(findButtonByText(app.container, 'Fizik 101')).toBeDefined();
    expect(findButtonByText(app.container, 'Tüm Gruplardan Çıkar')).toBeDefined();

    // 4. Rozet üzerindeki X ile yalnızca "Biyokimya Lab" (id: 5) grubundan çıkar -> Fizik 101 korunur
    const removeSingleBtn = app.container.querySelector<HTMLButtonElement>(
      'button[aria-label="“Biyokimya Lab” grubundan çıkar"]',
    )!;
    await act(async () => {
      removeSingleBtn.click();
    });
    await flush();

    expect(findButtonByText(app.container, 'Biyokimya Lab')).toBeUndefined();
    expect(findButtonByText(app.container, 'Fizik 101')).toBeDefined();
    expect(findButtonByText(app.container, 'Gruptan Çıkar')).toBeDefined();
  });

  it('not sahibi olmayan kullanıcıya salt-okunur görünüm sunar ve tüm yazma/ek kontrollerini gizler', async () => {
    const foreignNote: PageResponse = {
      id: 88,
      title: 'Ortak Fizik Notu',
      content: 'Dalga denklemi çıkarımı',
      groupIds: [9],
      ownerId: 999,
      ownerName: 'Mehmet Kaya',
      attachments: [
        {
          id: 301,
          fileName: 'cozum.pdf',
          fileUrl: 'https://cdn.example.com/cozum.pdf',
          fileType: 'application/pdf',
          fileSize: 2048,
          createdTime: '2026-12-11T10:00:00',
        },
      ],
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request) => {
        const u = String(url);
        if (u.endsWith('/api/auth/me')) return json(CURRENT_USER);
        if (u.endsWith('/api/pages/my-list')) return json([]);
        if (u.endsWith('/api/groups/my-groups')) return json([]);
        if (u.endsWith('/api/pages/88/attachments')) return json({}, 405);
        return json({}, 404);
      }),
    );

    const app = await mountAuthedApp({
      pathname: '/notes/88',
      state: { page: foreignNote },
    });
    await flush();

    expect(app.container.querySelector('h1')?.textContent).toBe('Ortak Fizik Notu');
    expect(app.container.textContent).toContain('Mehmet Kaya');
    expect(app.container.textContent).toContain('Salt-okunur');
    // Ek dosyayı görüntüleyip indirebilir ama silemez ve yeni dosya yükleyemez
    expect(app.container.textContent).toContain('cozum.pdf');
    expect(app.container.textContent).toContain('Aç / İndir');

    expect(findButtonByText(app.container, 'Düzenle')).toBeUndefined();
    expect(findButtonByText(app.container, 'Sil')).toBeUndefined();
    expect(findButtonByText(app.container, 'Gruba Ekle')).toBeUndefined();
    expect(findButtonByText(app.container, 'Gruptan Çıkar')).toBeUndefined();
    expect(findButtonByText(app.container, 'Dosya Ekle')).toBeUndefined();
    expect(app.container.querySelector('button[title="Dosyayı sil"]')).toBeNull();
  });

  it('hibrit ek stratejisi: 405 yanıtında yerel listeye düşer, >10 MB dosyayı engeller, geçerli dosyayı yükler ve siler', async () => {
    const note: PageResponse = {
      id: 33,
      title: 'Laboratuvar Raporu',
      content: 'Deney verileri ekte.',
      groupIds: [],
      ownerId: CURRENT_USER.id,
      ownerName: 'Ayşe Yılmaz',
    };
    let uploadCallCount = 0;
    let deleteCalledId: number | null = null;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        const u = String(url);
        const method = init?.method ?? 'GET';

        if (u.endsWith('/api/auth/me')) return json(CURRENT_USER);
        if (u.endsWith('/api/pages/my-list')) return json([note]);
        if (u.endsWith('/api/groups/my-groups')) return json([]);
        if (u.endsWith('/api/pages/33/attachments') && method === 'GET') {
          return json({ error: 'Method Not Allowed' }, 405);
        }
        if (u.endsWith('/api/pages/33/attachments') && method === 'POST') {
          uploadCallCount += 1;
          const uploaded: AttachmentResponse = {
            id: 501,
            fileName: 'tablo.pdf',
            fileUrl: 'https://cdn.example.com/tablo.pdf',
            fileType: 'application/pdf',
            fileSize: 1572864, // 1.5 MB
            createdTime: '2026-12-11T14:00:00',
          };
          return json(uploaded);
        }
        if (u.endsWith('/api/pages/33/attachments/501') && method === 'DELETE') {
          deleteCalledId = 501;
          return json({ message: 'Dosya Silme Basarili' });
        }
        return json({}, 404);
      }),
    );

    const app = await mountAuthedApp('/notes/33');
    await flush();

    // 405 sessizce karşılanır, hata ekranı gösterilmez
    expect(app.container.textContent).not.toContain('Dosya ekleri yüklenemedi');

    const fileInput = app.container.querySelector<HTMLInputElement>('input[type="file"]')!;

    // 1. > 10 MB dosya istemci tarafında engellenir, API çağrılmaz
    const oversizedFile = new File(['x'], 'dev-video.mp4', { type: 'video/mp4' });
    Object.defineProperty(oversizedFile, 'size', { value: 11 * 1024 * 1024 });

    await act(async () => {
      Object.defineProperty(fileInput, 'files', {
        value: [oversizedFile],
        configurable: true,
      });
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await flush();

    expect(uploadCallCount).toBe(0);
    expect(app.container.textContent).toContain('Dosya boyutu en fazla 10 MB olabilir.');

    // 2. Geçerli dosya yüklenir -> listede boyut ve Aç / İndir bağlantısıyla görünür
    const validFile = new File(['%PDF-1.4'], 'tablo.pdf', { type: 'application/pdf' });
    await act(async () => {
      Object.defineProperty(fileInput, 'files', {
        value: [validFile],
        configurable: true,
      });
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await flush();

    expect(uploadCallCount).toBe(1);
    expect(app.container.textContent).toContain('tablo.pdf');
    expect(app.container.textContent).toContain('1.5 MB');

    const downloadLink = app.container.querySelector<HTMLAnchorElement>(
      'a[href="https://cdn.example.com/tablo.pdf"]',
    )!;
    expect(downloadLink).not.toBeNull();
    expect(downloadLink.getAttribute('target')).toBe('_blank');
    expect(downloadLink.getAttribute('rel')).toBe('noopener noreferrer');

    // 3. Onaylı silme -> listeden anında kalkar
    const removeFileBtn = app.container.querySelector<HTMLButtonElement>(
      'button[title="Dosyayı sil"]',
    )!;
    await act(async () => {
      removeFileBtn.click();
    });
    const confirmRemove = findButtonByText(getOpenDialog(app.container), 'Dosyayı sil')!;
    await act(async () => {
      confirmRemove.click();
    });
    await flush();

    expect(deleteCalledId).toBe(501);
    expect(app.container.textContent).not.toContain('tablo.pdf');
  });

  it('notlar sayfasında Kart/Liste görünüm geçişi, sıralama (En yeni / A–Z) ve gece/gündüz tema geçişini localStorage ile korur', async () => {
    const pages: PageResponse[] = [
      {
        id: 10,
        title: 'Zaman Serileri',
        content: 'İlk oluşturulan not.',
        groupIds: [],
        ownerId: CURRENT_USER.id,
        ownerName: 'Ayşe Yılmaz',
      },
      {
        id: 25,
        title: 'Algoritmalar',
        content: 'En yeni oluşturulan not.',
        groupIds: [],
        ownerId: CURRENT_USER.id,
        ownerName: 'Ayşe Yılmaz',
      },
      {
        id: 18,
        title: 'Biyokimya',
        content: 'Ortanca not.',
        groupIds: [],
        ownerId: CURRENT_USER.id,
        ownerName: 'Ayşe Yılmaz',
      },
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request) => {
        const u = String(url);
        if (u.endsWith('/api/auth/me')) return json(CURRENT_USER);
        if (u.endsWith('/api/pages/my-list')) return json(pages);
        if (u.endsWith('/api/groups/my-groups')) return json([]);
        return json({}, 404);
      }),
    );

    const app = await mountAuthedApp('/notes');
    await flush();

    const getTitles = () =>
      Array.from(app.container.querySelectorAll('article h2')).map((el) => el.textContent?.trim());

    // 1. Varsayılan sıralama: En yeni (id: 25 -> 18 -> 10)
    expect(getTitles()).toEqual(['Algoritmalar', 'Biyokimya', 'Zaman Serileri']);

    // 2. Başlık (Z–A) sıralaması
    const sortSelect = app.container.querySelector<HTMLSelectElement>('select[aria-label="Notları sırala"]')!;
    await act(async () => {
      sortSelect.value = 'title-desc';
      sortSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(getTitles()).toEqual(['Zaman Serileri', 'Biyokimya', 'Algoritmalar']);
    expect(localStorage.getItem('notep_notes_sort')).toBe('title-desc');

    // 3. Liste görünümüne geç
    const listBtn = app.container.querySelector<HTMLButtonElement>('button[aria-label="Liste görünümü"]')!;
    await act(async () => {
      listBtn.click();
    });
    expect(listBtn.getAttribute('aria-pressed')).toBe('true');
    expect(localStorage.getItem('notep_notes_view')).toBe('list');

    // 4. Gece moduna geç -> documentElement[data-theme="dark"] ve localStorage güncellenir
    const themeBtn = app.container.querySelector<HTMLButtonElement>('button[aria-label="Gece moduna geç"]')!;
    await act(async () => {
      themeBtn.click();
    });
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('notep_theme')).toBe('dark');
  });

  it('not editöründe kaydedilmemiş değişiklik koruması, canlı kelime sayacı ve Ctrl+S kısayolu çalışır', async () => {
    const createdPayloads: unknown[] = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        const u = String(url);
        const method = init?.method ?? 'GET';
        if (u.endsWith('/api/auth/me')) return json(CURRENT_USER);
        if (u.endsWith('/api/pages/my-list')) return json([]);
        if (u.endsWith('/api/groups/my-groups')) return json([]);
        if (u.endsWith('/api/pages/save') && method === 'POST') {
          createdPayloads.push(JSON.parse(String(init?.body)));
          return json({ message: 'Not oluşturuldu.' });
        }
        return json({}, 404);
      }),
    );

    const app = await mountAuthedApp('/notes/new');
    await flush();

    // Başlık ve içerik yaz -> kelime sayısı ve "Kaydedilmedi" görünür
    await act(async () => {
      setFieldValue(app.container.querySelector('input[name="title"]')!, 'Hızlı Not');
      setFieldValue(
        app.container.querySelector('textarea[name="content"]')!,
        'Bir iki üç dört beş',
      );
    });
    expect(app.container.textContent).toContain('5 kelime');
    expect(app.container.textContent).toContain('Kaydedilmedi');

    // Vazgeç -> onay diyaloğu açılır, "Yazmaya Devam Et" ile formda kalınır
    await act(async () => {
      findButtonByText(app.container, 'Vazgeç')!.click();
    });
    const guardDialog = getOpenDialog(app.container);
    expect(guardDialog.textContent).toContain('Kaydedilmemiş değişiklikler var');
    await act(async () => {
      findButtonByText(guardDialog, 'Yazmaya Devam Et')!.click();
    });
    expect(app.getPath()).toBe('/notes/new');

    // Ctrl+S ile kaydet -> POST /api/pages/create çağrılır
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true }));
    });
    await flush();

    expect(createdPayloads).toEqual([{ title: 'Hızlı Not', content: 'Bir iki üç dört beş' }]);
    expect(app.getPath()).toBe('/notes');
  });

  it('kullanım rehberi ilk girişte bir kez otomatik açılır, sonra yalnızca menüden açılır', async () => {
    localStorage.removeItem('notep_guide_seen');

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request) => {
        const u = String(url);
        if (u.endsWith('/api/auth/me')) return json(CURRENT_USER);
        if (u.endsWith('/api/pages/my-list')) return json([]);
        if (u.endsWith('/api/groups/my-groups')) return json([]);
        return json({}, 404);
      }),
    );

    const app = await mountAuthedApp('/notes');
    await flush();

    // 1. İlk giriş: rehber otomatik açık
    const guide = getOpenDialog(app.container);
    expect(guide.textContent).toContain('NoteP Kullanım Rehberi');

    // 2. Sekme geçişi: Asistan bölümü
    await act(async () => {
      findButtonByText(guide, 'Asistan')!.click();
    });
    expect(guide.textContent).toContain('Otomatik RAG');

    // 3. "Anladım" ile kapat -> görüldü olarak işaretlenir
    await act(async () => {
      findButtonByText(guide, 'Anladım')!.click();
    });
    expect(app.container.querySelector('dialog[open]')).toBeNull();
    expect(localStorage.getItem('notep_guide_seen')).toBe('1');

    // 4. Menüden tekrar açılabilir
    await act(async () => {
      findButtonByText(app.container, 'Kullanım Rehberi')!.click();
    });
    expect(getOpenDialog(app.container).textContent).toContain('NoteP Kullanım Rehberi');
  });
});
