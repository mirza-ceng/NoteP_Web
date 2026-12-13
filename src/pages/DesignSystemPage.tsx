import { useState } from 'react';
import { toast } from 'sonner';
import { FilePlus2, LogOut, Mail, NotebookPen, Paperclip, Trash2, Users } from 'lucide-react';
import {
  Badge,
  Button,
  Chip,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Skeleton,
  Spinner,
  Textarea,
} from '@/components/ui';
import { env } from '@/config/env';

const swatches = [
  { name: 'Kağıt', token: 'paper', hex: '#EEF0E9' },
  { name: 'Yaprak', token: 'sheet', hex: '#FBFCF8' },
  { name: 'Cetvel', token: 'rule', hex: '#D3D8CC' },
  { name: 'Mürekkep', token: 'ink', hex: '#1A2130' },
  { name: 'Grafit', token: 'graphite', hex: '#5E6573' },
  { name: 'Dolma kalem', token: 'quink', hex: '#2846C4' },
  { name: 'Fosforlu', token: 'marker', hex: '#E6F05A' },
  { name: 'Uyarı', token: 'danger', hex: '#B4232C' },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-rule pt-8 pb-12">
      <h2 className="mb-6 text-title">{title}</h2>
      {children}
    </section>
  );
}

/** Faz 1 tasarım sistemi önizlemesi (/design). Faz 3 sonrası yalnızca geliştirme aracıdır. */
export function DesignSystemPage() {
  const [title, setTitle] = useState('Termodinamik — 2. yasa özeti');
  const [content, setContent] = useState(
    'Kapalı bir sistemde entropi kendiliğinden azalmaz.\n\nCarnot verimi: η = 1 − Tc/Th. Sınavda sorulan örnek: 500 K ve 300 K arasında çalışan makine için verim %40.',
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);

  const simulateDelete = () => {
    setDeleting(true);
    window.setTimeout(() => {
      setDeleting(false);
      setConfirmOpen(false);
      toast.success('Not silindi');
    }, 900);
  };

  return (
    <div className="mx-auto max-w-5xl px-5 py-10 sm:px-8 sm:py-16">
      <header className="mb-14 max-w-2xl">
        <p className="mb-3 text-sm text-graphite">NoteP tasarım sistemi</p>
        <h1 className="text-display">
          Notlarınız için <span className="marker-stroke">sakin bir masa</span>
        </h1>
        <p className="mt-5 text-lg text-graphite">
          Serin kağıt zemin, mavi-siyah mürekkep ve tek vurgu olarak fosforlu kalem. Okuma metni
          Literata, arayüz Schibsted Grotesk.
        </p>
        <p className="mt-4 text-sm text-pencil">API: {env.apiBaseUrl}</p>
      </header>

      <Section title="Renkler">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {swatches.map((s) => (
            <li key={s.token} className="overflow-hidden rounded-sheet bg-sheet shadow-sheet">
              <div className="h-16" style={{ background: s.hex }} />
              <div className="px-3 py-2.5">
                <p className="text-sm font-medium">{s.name}</p>
                <p className="text-sm text-graphite tabular-nums">{s.hex}</p>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Tipografi">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr]">
          <div className="space-y-3">
            <p className="font-serif text-display">Aa</p>
            <p className="text-title font-serif">Başlık · Literata 600</p>
            <p className="text-xl font-serif">Alt başlık · Literata</p>
            <p>Arayüz metni · Schibsted Grotesk 400</p>
            <p className="text-sm text-graphite">Yardımcı metin · 14px grafit</p>
          </div>
          <article className="rounded-sheet bg-sheet p-6 shadow-sheet sm:p-8">
            <h3 className="text-2xl">Hücre zarı ve taşıma</h3>
            <p className="mt-1 text-sm text-graphite">Ayşe Yılmaz</p>
            <p className="prose-note mt-5">
              Hücre zarı seçici geçirgendir. Küçük ve yüksüz moleküller difüzyonla geçerken, iyonlar
              kanal proteinlerine ihtiyaç duyar. Aktif taşımada ATP harcanır; sodyum-potasyum pompası
              her döngüde üç Na⁺ iyonunu dışarı, iki K⁺ iyonunu içeri taşır.
            </p>
          </article>
        </div>
      </Section>

      <Section title="Butonlar">
        <div className="flex flex-wrap items-center gap-3">
          <Button leadingIcon={<FilePlus2 className="size-4" />}>Yeni not</Button>
          <Button variant="secondary">Düzenle</Button>
          <Button variant="ghost">Vazgeç</Button>
          <Button variant="danger" leadingIcon={<Trash2 className="size-4" />}>
            Notu sil
          </Button>
          <Button
            loading={saving}
            loadingText="Kaydediliyor"
            onClick={() => {
              setSaving(true);
              window.setTimeout(() => setSaving(false), 1500);
            }}
          >
            Kaydet
          </Button>
          <Button disabled>Devre dışı</Button>
          <Button size="sm" variant="secondary">
            Küçük
          </Button>
          <Button size="icon" variant="ghost" aria-label="Çıkış yap">
            <LogOut className="size-5" />
          </Button>
        </div>
      </Section>

      <Section title="Form alanları">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-5">
            <Input
              label="E-posta"
              type="email"
              placeholder="ornek@universite.edu.tr"
              leadingIcon={<Mail />}
              autoComplete="email"
            />
            <Input label="Şifre" type="password" defaultValue="gizlisifre" hint="En az 6 karakter" />
            <Input label="Ad" defaultValue="" error="Ad boş olamaz" />
          </div>
          <div className="space-y-5">
            <Input
              label="Başlık"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
            />
            <Textarea
              label="İçerik"
              reading
              rows={7}
              maxChars={10000}
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
            <Textarea label="Kısa açıklama" maxChars={40} defaultValue="Bu metin sınıra yaklaştığında sayaç belirginleşir" />
          </div>
        </div>
      </Section>

      <Section title="Rozetler">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>Taslak</Badge>
          <Chip tone="quink" icon={<Users />} onClick={() => toast('Grup sayfasına gidilecek')}>
            Grupta
          </Chip>
          <Badge tone="marker">3 not seçildi</Badge>
          <Badge tone="ink" icon={<Paperclip />}>
            2 ek
          </Badge>
          <Badge tone="danger">10 MB sınırı aşıldı</Badge>
        </div>
      </Section>

      <Section title="Modal ve onay">
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => setModalOpen(true)}>
            Gruba ekle
          </Button>
          <Button variant="danger" onClick={() => setConfirmOpen(true)}>
            Notu sil
          </Button>
          <Button variant="ghost" onClick={() => toast.error('Bu notu düzenleme yetkiniz yok.')}>
            403 bildirimi
          </Button>
        </div>
        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Gruba ekle"
          description="Notun ekleneceği grubu seçin."
          footer={
            <>
              <Button variant="secondary" onClick={() => setModalOpen(false)}>
                Vazgeç
              </Button>
              <Button
                onClick={() => {
                  setModalOpen(false);
                  toast.success('Not gruba eklendi');
                }}
              >
                Gruba ekle
              </Button>
            </>
          }
        >
          <ul className="space-y-2 pb-2">
            {['Fizik 101 çalışma grubu', 'Biyokimya laboratuvarı'].map((g, i) => (
              <li key={g}>
                <label className="flex cursor-pointer items-center gap-3 rounded-control px-3 py-3 shadow-[inset_0_0_0_1px_var(--color-rule)] has-checked:bg-quink-wash has-checked:shadow-[inset_0_0_0_2px_var(--color-quink)]">
                  <input type="radio" name="group" defaultChecked={i === 0} className="accent-quink" />
                  <span>{g}</span>
                </label>
              </li>
            ))}
          </ul>
        </Modal>
        <ConfirmDialog
          open={confirmOpen}
          title="Not silinsin mi?"
          description="“Termodinamik — 2. yasa özeti” ve ekleri kalıcı olarak silinir."
          confirmLabel="Notu sil"
          loading={deleting}
          onConfirm={simulateDelete}
          onCancel={() => setConfirmOpen(false)}
        />
      </Section>

      <Section title="Yükleme, boş ve hata durumları">
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-3 rounded-sheet bg-sheet p-5 shadow-sheet">
            <div className="flex items-center gap-2 text-quink">
              <Spinner size="sm" />
              <span className="text-sm text-graphite">Notlar yükleniyor</span>
            </div>
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-2/3" />
          </div>
          <div className="rounded-sheet bg-sheet shadow-sheet">
            <EmptyState
              icon={<NotebookPen />}
              title="Henüz notunuz yok"
              description="Ders notlarınızı yazın; daha sonra grubunuzla paylaşabilir veya asistana bağlam olarak verebilirsiniz."
              action={<Button leadingIcon={<FilePlus2 className="size-4" />}>İlk Notu Oluştur</Button>}
            />
          </div>
          <div className="rounded-sheet bg-sheet shadow-sheet">
            <ErrorState
              title="Notlar yüklenemedi"
              description="Sunucuya ulaşılamadı. Bağlantınızı kontrol edip yeniden deneyin."
              onRetry={() => toast('Yeniden deneniyor')}
            />
          </div>
        </div>
      </Section>
    </div>
  );
}
