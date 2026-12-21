import { useState, type ReactNode } from 'react';
import { Keyboard, MessagesSquare, NotebookPen, Users } from 'lucide-react';
import { Button, Modal } from '@/components/ui';
import { cn } from '@/utils/cn';

export const GUIDE_SEEN_KEY = 'notep_guide_seen';

export function hasSeenGuide(): boolean {
  try {
    return localStorage.getItem(GUIDE_SEEN_KEY) === '1';
  } catch {
    return true;
  }
}

export function markGuideSeen(): void {
  try {
    localStorage.setItem(GUIDE_SEEN_KEY, '1');
  } catch {
    // Depolama kısıtlıysa yoksay.
  }
}

type GuideTab = 'notes' | 'groups' | 'assistant' | 'shortcuts';

const TABS: Array<{ id: GuideTab; label: string; icon: typeof NotebookPen }> = [
  { id: 'notes', label: 'Notlar', icon: NotebookPen },
  { id: 'groups', label: 'Gruplar', icon: Users },
  { id: 'assistant', label: 'Asistan', icon: MessagesSquare },
  { id: 'shortcuts', label: 'Kısayollar', icon: Keyboard },
];

function Item({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="rounded-control bg-sheet-sunk/60 px-4 py-3">
      <p className="text-[0.9375rem] font-semibold text-ink">{title}</p>
      <p className="mt-1 text-sm leading-relaxed text-graphite">{children}</p>
    </li>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded-[5px] bg-sheet px-1.5 py-0.5 font-mono text-[0.75rem] text-ink shadow-sheet">
      {children}
    </kbd>
  );
}

export function GuideModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<GuideTab>('notes');

  const handleClose = () => {
    markGuideSeen();
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="NoteP Kullanım Rehberi"
      description="Ders notlarını yaz, grubunla paylaş, asistanla çalış — temel özellikler bir bakışta."
      size="lg"
      footer={<Button onClick={handleClose}>Anladım</Button>}
    >
      <div className="space-y-4 py-1">
        <div
          role="tablist"
          aria-label="Rehber bölümleri"
          className="grid grid-cols-2 gap-1 rounded-control bg-sheet-sunk p-1 sm:grid-cols-4"
        >
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                'inline-flex items-center justify-center gap-1.5 rounded-[7px] px-3 py-2 text-sm font-medium transition-colors',
                tab === id ? 'bg-sheet text-ink shadow-sheet' : 'text-graphite hover:text-ink',
              )}
            >
              <Icon className="size-3.5" />
              {label}
            </button>
          ))}
        </div>

        {tab === 'notes' && (
          <ul className="space-y-2.5">
            <Item title="Not oluştur ve düzenle">
              “Yeni Not” ile başlık ve içerik yaz. Kaydetmeden çıkmaya çalışırsan seni uyarırız;
              <Kbd>Ctrl</Kbd> + <Kbd>S</Kbd> ile hızlıca kaydedebilirsin.
            </Item>
            <Item title="Dosya ekleri">
              Not detayından PDF, görsel veya doküman ekle (en fazla 10 MB). Ekler asistanın
              bağlamına da dahil edilir.
            </Item>
            <Item title="Arama, sıralama ve görünüm">
              Başlık veya içerikte ara — eşleşen kelime fosforlu kalemle vurgulanır. “En yeni / A–Z”
              sıralaması ve Kart / Liste görünümü tercihin hatırlanır.
            </Item>
          </ul>
        )}

        {tab === 'groups' && (
          <ul className="space-y-2.5">
            <Item title="Gruba katıl">
              Grup adı + şifre ile ya da arkadaşının paylaştığı QR kod / davet bağlantısıyla katıl.
            </Item>
            <Item title="Roller">
              <strong className="text-ink">Kurucu</strong> her şeyi yönetir ·{' '}
              <strong className="text-ink">Yönetici</strong> üye çıkarır ve not moderasyonu yapar ·{' '}
              <strong className="text-ink">Üye</strong> not paylaşır ve davet üretir ·{' '}
              <strong className="text-ink">İzleyici</strong> yalnızca okur ve kopyalar.
            </Item>
            <Item title="Not paylaş ve kopyala">
              Not detayında “Gruba Ekle” ile notunu birden fazla gruba bağlayabilirsin. Başkasının
              notunu “Notlarıma Kopyala” ile ekleriyle birlikte kendi notlarına alabilirsin.
            </Item>
          </ul>
        )}

        {tab === 'assistant' && (
          <ul className="space-y-2.5">
            <Item title="Otomatik RAG (varsayılan)">
              Hiç not seçmezsen asistan tüm kişisel ve grup notlarında otomatik arama yapıp en ilgili
              parçalara göre yanıt verir.
            </Item>
            <Item title="Not Seç (Bağlam)">
              Belirli notlara odaklanmak için “Not Seç” ile notları işaretle; asistan yalnızca bu
              notları ve eklerini kullanır.
            </Item>
            <Item title="Canlı Sesli Asistan">
              Mesaj kutusunun yanındaki “Sesli” düğmesiyle gerçek zamanlı konuşabilirsin. Konuşurken
              asistanın sözünü kesip araya girebilir, “Sessize Al” ile bekletebilir ve canlı
              altyazıyı takip edebilirsin; tüm turlar sohbet geçmişine otomatik kaydedilir.
            </Item>
            <Item title="Sohbet geçmişi">
              Yazılı ve sesli sohbetlerin aynı listede kaydedilir; soldan eski sohbetlere dönebilir
              veya silebilirsin.
            </Item>
          </ul>
        )}

        {tab === 'shortcuts' && (
          <ul className="space-y-2.5">
            <Item title="Klavye kısayolları">
              Not editöründe <Kbd>Ctrl</Kbd> + <Kbd>S</Kbd> kaydeder. Asistanda <Kbd>Enter</Kbd>{' '}
              gönderir, <Kbd>Shift</Kbd> + <Kbd>Enter</Kbd> yeni satır açar.
            </Item>
            <Item title="Gece Modu">
              Sol menüdeki “Gece Modu” düğmesiyle karanlık temaya geç; tercihin hatırlanır.
            </Item>
            <Item title="Telefona uygulama olarak kur">
              Android / Chrome’da “Uygulamayı Yükle” düğmesine bas. iPhone’da Safari’de Paylaş →
              “Ana Ekrana Ekle” seç.
            </Item>
          </ul>
        )}
      </div>
    </Modal>
  );
}
