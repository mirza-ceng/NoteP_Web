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
import type {
  ChatMessageResponse,
  ConversationSummaryResponse,
  PageResponse,
  UserResponse,
} from '@/types/api';
import { chatStore } from './chatStore';

const CURRENT_USER: UserResponse = {
  id: 42,
  name: 'Ayşe',
  surName: 'Yılmaz',
  eMail: 'ayse@uni.edu.tr',
};

const MY_NOTES: PageResponse[] = [
  {
    id: 10,
    title: 'Termodinamik 2. Yasa',
    content: 'Entropi kapalı sistemde azalmaz.',
    groupIds: [],
    ownerId: 42,
    ownerName: 'Ayşe Yılmaz',
  },
  {
    id: 20,
    title: 'Hücre Zarı Taşıma',
    content: 'Aktif taşımada ATP harcanır.',
    groupIds: [3],
    ownerId: 42,
    ownerName: 'Ayşe Yılmaz',
  },
];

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

async function mountAuthedApp(initialEntry: InitialEntry = '/assistant'): Promise<MountedApp> {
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

function setTextareaValue(el: HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype,
    'value',
  )?.set;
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

beforeEach(() => {
  chatStore.resetAll();
});

afterEach(async () => {
  if (activeCleanup) {
    await activeCleanup();
    activeCleanup = null;
  }
  chatStore.resetAll();
  document.body.innerHTML = '';
});

describe('Faz 6 — Yapay Zeka Asistanı ve Bağlam Yönetimi', () => {
  it('bağlam not seçimi, İptal koruması, sekmeler arası durum korunumu, Yeni Sohbet vs Sohbeti Temizle ve aktif sohbet silme (204) kurallarını doğrular', async () => {
    let conversations: ConversationSummaryResponse[] = [];
    const messagesByConv = new Map<number, ChatMessageResponse[]>();
    const chatPayloads: unknown[] = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        const u = String(url);
        const method = init?.method ?? 'GET';

        if (u.endsWith('/api/auth/me')) return json(CURRENT_USER);
        if (u.endsWith('/api/pages/my-list')) return json(MY_NOTES);
        if (u.endsWith('/api/groups/my-groups')) return json([]);
        if (u.endsWith('/api/chat/conversations') && method === 'GET') {
          return json(conversations);
        }
        if (u.endsWith('/api/chat') && method === 'POST') {
          const body = JSON.parse(String(init?.body)) as {
            message: string;
            pageIds?: number[];
            conversationId?: number;
          };
          chatPayloads.push(body);
          const convId = body.conversationId ?? 77;
          if (!conversations.some((c) => c.id === convId)) {
            conversations = [
              {
                id: convId,
                title: 'Termodinamik Özeti Sohbeti',
                createdDate: '2026-12-11T14:55:00',
              },
              ...conversations,
            ];
          }
          const existing = messagesByConv.get(convId) ?? [];
          messagesByConv.set(convId, [
            ...existing,
            {
              id: existing.length + 1,
              role: 'USER',
              content: body.message,
              createdDate: '2026-12-11T14:55:01',
            },
            {
              id: existing.length + 2,
              role: 'ASSISTANT',
              content: `Yanıt: ${body.message} için özet hazır.`,
              createdDate: '2026-12-11T14:55:02',
            },
          ]);
          return json({
            conversationId: convId,
            response: `Yanıt: ${body.message} için özet hazır.`,
          });
        }
        if (u.endsWith('/api/chat/conversations/77') && method === 'GET') {
          return json(messagesByConv.get(77) ?? []);
        }
        if (u.endsWith('/api/chat/conversations/77') && method === 'DELETE') {
          conversations = conversations.filter((c) => c.id !== 77);
          messagesByConv.delete(77);
          return new Response(null, { status: 204 });
        }
        return json({}, 404);
      }),
    );

    const app = await mountAuthedApp('/assistant');
    await flush();

    // 1. Başlangıçta "Otomatik RAG"
    expect(app.container.textContent).toContain('Otomatik RAG');

    // 2. Bağlam seçici modalı aç -> buton başlangıçta "Otomatik RAG (Bağlam Yok)", 2 not seçince "2 Not Seçildi"
    await act(async () => {
      findButtonByText(app.container, 'Not Seç (Bağlam)')!.click();
    });
    await flush();

    let modal = getOpenDialog(app.container);
    expect(modal.textContent).toContain('Otomatik RAG (Bağlam Yok)');

    const checkboxes = Array.from(modal.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    expect(checkboxes).toHaveLength(2);
    await act(async () => {
      checkboxes[0]!.click();
      checkboxes[1]!.click();
    });
    expect(modal.textContent).toContain('2 Not Seçildi');

    await act(async () => {
      findButtonByText(modal, '2 Not Seçildi')!.click();
    });
    expect(app.container.textContent).toContain('2 not');

    // 3. Modalı tekrar açıp seçimi kaldır, ardından "İptal" -> mevcut seçim ("2 not") değişmemeli!
    await act(async () => {
      findButtonByText(app.container, 'Not Seç (Bağlam)')!.click();
    });
    await flush();
    modal = getOpenDialog(app.container);
    await act(async () => {
      findButtonByText(modal, 'Seçimi kaldır')!.click();
    });
    expect(modal.textContent).toContain('Otomatik RAG (Bağlam Yok)');
    await act(async () => {
      findButtonByText(modal, 'İptal')!.click();
    });
    expect(app.container.textContent).toContain('2 not');

    // 4. Sekmeler arasında gezinme (/notes -> /assistant) seçili bağlamı korumalı
    const notesNavLink = app.container.querySelector<HTMLAnchorElement>('a[href="/notes"]')!;
    await act(async () => {
      notesNavLink.click();
    });
    await flush();
    expect(app.getPath()).toBe('/notes');

    const assistantNavLink = app.container.querySelector<HTMLAnchorElement>('a[href="/assistant"]')!;
    await act(async () => {
      assistantNavLink.click();
    });
    await flush();
    expect(app.getPath()).toBe('/assistant');
    expect(app.container.textContent).toContain('2 not');

    // 5. Enter ile ilk mesajı gönder -> yeni konuşma sol geçmiş paneline otomatik düşer
    const textarea = app.container.querySelector<HTMLTextAreaElement>('textarea[name="chat-message"]')!;
    await act(async () => {
      setTextareaValue(textarea, '  Bu iki notu karşılaştır  ');
    });
    await act(async () => {
      textarea.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', shiftKey: false, bubbles: true, cancelable: true }),
      );
    });
    await flush();

    expect(chatPayloads[0]).toEqual({
      message: 'Bu iki notu karşılaştır',
      pageIds: [10, 20],
    });
    expect(app.container.textContent).toContain('Yanıt: Bu iki notu karşılaştır için özet hazır.');
    // Sol geçmiş panelinde yeni konuşma başlığı görünür
    expect(app.container.textContent).toContain('Termodinamik Özeti Sohbeti');

    // İkinci mesajda conversationId: 77 gönderilir
    await act(async () => {
      setTextareaValue(
        app.container.querySelector<HTMLTextAreaElement>('textarea[name="chat-message"]')!,
        'Örnek soru yaz',
      );
    });
    await act(async () => {
      findButtonByText(app.container, 'Gönder')!.click();
    });
    await flush();

    expect(chatPayloads[1]).toEqual({
      message: 'Örnek soru yaz',
      pageIds: [10, 20],
      conversationId: 77,
    });

    // 6. "Sohbeti Temizle": mesajları sıfırlar, seçili bağlamı ("2 not") ve sunucudaki geçmişi KORUR
    await act(async () => {
      findButtonByText(app.container, 'Sohbeti Temizle')!.click();
    });
    await flush();
    expect(app.container.textContent).not.toContain('Yanıt: Bu iki notu karşılaştır için özet hazır.');
    expect(app.container.textContent).toContain('2 not');
    expect(app.container.textContent).toContain('Termodinamik Özeti Sohbeti');

    // 7. Sol panelden geçmiş konuşmaya tıkla -> mesajları geri yükler
    const convBtn = Array.from(app.container.querySelectorAll<HTMLButtonElement>('aside button')).find(
      (b) => b.textContent?.includes('Termodinamik Özeti Sohbeti'),
    )!;
    await act(async () => {
      convBtn.click();
    });
    await flush();
    expect(app.getPath()).toBe('/assistant/77');
    expect(app.container.textContent).toContain('Örnek soru yaz');

    // 8. Aktif olan sohbet geçmişten silindiğinde (204 No Content) mesaj ekranı hatasız sıfırlanır
    const deleteConvBtn = app.container.querySelector<HTMLButtonElement>(
      'button[aria-label="“Termodinamik Özeti Sohbeti” sohbetini sil"]',
    )!;
    await act(async () => {
      deleteConvBtn.click();
    });
    const confirmDelete = findButtonByText(getOpenDialog(app.container), 'Sohbeti sil')!;
    await act(async () => {
      confirmDelete.click();
    });
    await flush();

    expect(app.getPath()).toBe('/assistant');
    expect(app.container.textContent).not.toContain('Termodinamik Özeti Sohbeti');
    expect(app.container.textContent).not.toContain('Örnek soru yaz');

    // 9. "Yeni Sohbet": bağlamı da sıfırlar ("Otomatik RAG")
    await act(async () => {
      findButtonByText(app.container, 'Yeni Sohbet')!.click();
    });
    expect(app.container.textContent).toContain('Otomatik RAG');
  });

  it('yeni sohbette conversationId null dönerse fallback ile ilk konuşma ID değerini atar; gönderim hatasında sohbet akışına hata balonu ekler', async () => {
    const chatPayloads: unknown[] = [];
    let shouldFail = false;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        const u = String(url);
        const method = init?.method ?? 'GET';

        if (u.endsWith('/api/auth/me')) return json(CURRENT_USER);
        if (u.endsWith('/api/chat/conversations') && method === 'GET') {
          return json(
            chatPayloads.length > 0
              ? [{ id: 88, title: 'Fallback Sohbeti', createdDate: '2026-12-11T15:00:00' }]
              : [],
          );
        }
        if (u.endsWith('/api/chat') && method === 'POST') {
          const body = JSON.parse(String(init?.body));
          chatPayloads.push(body);
          if (shouldFail) {
            return json({ error: 'Model yanıt üretemedi' }, 500);
          }
          // Yeni sohbette conversationId null dönüyor -> fallback tetiklenmeli
          return json({ conversationId: null, response: 'İlk yanıt tamam.' });
        }
        return json({}, 404);
      }),
    );

    const app = await mountAuthedApp('/assistant');
    await flush();

    const textarea = app.container.querySelector<HTMLTextAreaElement>('textarea[name="chat-message"]')!;
    await act(async () => {
      setTextareaValue(textarea, 'Merhaba asistan');
    });
    await act(async () => {
      findButtonByText(app.container, 'Gönder')!.click();
    });
    await flush();

    expect(app.container.textContent).toContain('İlk yanıt tamam.');
    expect(app.getPath()).toBe('/assistant/88');

    // İkinci gönderim hata verecek, ama fallback'ten aldığı conversationId: 88 ile gidecek
    shouldFail = true;
    await act(async () => {
      setTextareaValue(
        app.container.querySelector<HTMLTextAreaElement>('textarea[name="chat-message"]')!,
        'Devam et',
      );
    });
    await act(async () => {
      findButtonByText(app.container, 'Gönder')!.click();
    });
    await flush();

    expect(chatPayloads[1]).toEqual({ message: 'Devam et', conversationId: 88 });
    expect(app.container.textContent).toContain('Bir hata oluştu: Model yanıt üretemedi');
  });
});
