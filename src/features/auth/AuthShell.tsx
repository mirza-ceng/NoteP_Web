import { useState, type ReactNode } from 'react';
import {
  CopyPlus,
  FileText,
  Moon,
  NotebookPen,
  Paperclip,
  QrCode,
  Sparkles,
  Sun,
  Users,
} from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import { Button } from '@/components/ui';
import { useTheme } from '@/lib/theme';
import { cn } from '@/utils/cn';

type ShowcaseTab = 'note' | 'group' | 'assistant';

const SHOWCASE_TABS: Array<{ id: ShowcaseTab; label: string; icon: typeof NotebookPen }> = [
  { id: 'note', label: 'Not & Ekler', icon: NotebookPen },
  { id: 'group', label: 'Grup & QR', icon: Users },
  { id: 'assistant', label: 'AI Asistan', icon: Sparkles },
];

/**
 * Giriş/Kayıt sayfası çerçevesi.
 * Masaüstünde solda ürünün gerçek modüllerini sergileyen 3 sekmeli çalışma masası vitrini,
 * sağda form. Mobilde yalnızca marka + form.
 */
export function AuthShell({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <div className="min-h-dvh bg-paper lg:grid lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]">
      <aside
        aria-label="NoteP ürün önizlemesi"
        className="relative hidden overflow-hidden border-r border-rule bg-sheet-sunk lg:flex lg:flex-col lg:justify-between lg:p-12"
      >
        <BrandMark />
        <StudyDeskShowcase />
        <p className="max-w-md text-[0.9375rem] text-graphite">
          Ders notlarını yaz, dosya ekle, QR davetli çalışma gruplarında paylaş ve notlarına dayalı
          asistanla çalış.
        </p>
      </aside>

      <main className="relative flex min-h-dvh flex-col px-5 py-8 sm:px-10 lg:min-h-0 lg:justify-center lg:px-16">
        <div className="flex items-center justify-between lg:absolute lg:top-6 lg:right-8">
          <div className="lg:hidden">
            <BrandMark />
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            aria-label={isDark ? 'Gündüz moduna geç' : 'Gece moduna geç'}
            title={isDark ? 'Gündüz Modu' : 'Gece Modu'}
          >
            {isDark ? <Sun className="size-5" /> : <Moon className="size-5" />}
          </Button>
        </div>
        <div className="mx-auto my-auto w-full max-w-sm py-10 lg:my-0">
          <h1 className="text-title sm:text-[2rem]">{title}</h1>
          <div className="mt-2 text-graphite">{intro}</div>
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  );
}

function StudyDeskShowcase() {
  const [activeTab, setActiveTab] = useState<ShowcaseTab>('note');

  return (
    <div className="mx-auto w-full max-w-md py-8">
      {/* Sekme çubuğu */}
      <div
        role="tablist"
        aria-label="Önizleme modülleri"
        className="mb-5 inline-flex rounded-control bg-paper/90 p-1 shadow-[inset_0_0_0_1px_var(--color-rule)]"
      >
        {SHOWCASE_TABS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-[7px] px-3 py-1.5 text-xs font-medium transition-colors',
                active
                  ? 'bg-sheet text-ink shadow-sheet'
                  : 'text-graphite hover:text-ink',
              )}
            >
              <Icon className="size-3.5" />
              {label}
            </button>
          );
        })}
      </div>

      {/* Kâğıt katmanı + aktif vitrin kartı */}
      <div className="relative">
        <div
          aria-hidden
          className="absolute inset-x-5 top-3 bottom-3 rotate-[-2deg] rounded-sheet bg-sheet/65 shadow-sheet"
        />

        {activeTab === 'note' && <NoteShowcaseCard />}
        {activeTab === 'group' && <GroupShowcaseCard />}
        {activeTab === 'assistant' && <AssistantShowcaseCard />}
      </div>
    </div>
  );
}

function NoteShowcaseCard() {
  return (
    <div className="relative">
      <article className="rounded-sheet bg-sheet px-7 py-6 shadow-lift">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-chip bg-quink-wash px-2.5 py-0.5 text-xs font-medium text-quink-deep">
            <Users className="size-3" />
            Fizik 101 · 4 üye
          </span>
          <span className="inline-flex items-center gap-1 rounded-chip bg-sheet-sunk px-2.5 py-0.5 text-xs font-medium text-graphite">
            <Paperclip className="size-3" />
            PDF · 2 ek
          </span>
        </div>

        <h2 className="mt-3 text-[1.35rem] leading-tight text-ink">Termodinamiğin 2. yasası</h2>

        <div className="mt-3.5 space-y-2.5 font-serif text-[0.95rem] leading-[1.7] text-ink/85">
          <p>
            Isı, kendiliğinden soğuk cisimden sıcak cisme akmaz.{' '}
            <mark className="bg-marker/90 px-0.5 text-marker-ink">
              Kapalı bir sistemde entropi hiçbir zaman azalmaz.
            </mark>
          </p>
          <p>Carnot verimi: η = 1 − T₂/T₁. 500 K ile 300 K arasında çalışan makine için %40.</p>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-rule pt-3 text-xs text-graphite">
          <span className="inline-flex items-center gap-1.5">
            <QrCode className="size-3.5 text-quink" />
            QR Davet · Üye
          </span>
          <span className="text-pencil">notlar-hafta4.pdf</span>
        </div>
      </article>

      <div className="relative mt-4 ml-auto w-[86%] rounded-sheet rounded-tr-sm bg-ink px-5 py-4 text-[0.9rem] leading-relaxed text-sheet shadow-lift">
        <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-sheet/75">Asistan</span>
          <span className="inline-flex items-center gap-1 rounded-chip bg-sheet/12 px-2 py-0.5 text-[0.7rem] text-marker">
            <Sparkles className="size-2.5" />
            Otomatik RAG
          </span>
        </div>
        Notuna ve PDF ekine göre: entropi artışı ısının tek yönlü akışını açıklar. Bir örnek soru
        hazırlayayım mı?
      </div>
    </div>
  );
}

function GroupShowcaseCard() {
  return (
    <div className="relative">
      <article className="rounded-sheet bg-sheet px-7 py-6 shadow-lift">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-control bg-ink font-serif text-lg font-semibold text-sheet">
              F
            </span>
            <div>
              <h2 className="text-[1.2rem] leading-tight text-ink">Fizik 101 Çalışma Grubu</h2>
              <p className="mt-0.5 text-xs text-graphite">4 üye · 12 ortak not</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-chip bg-quink-wash px-2.5 py-0.5 text-xs font-medium text-quink-deep">
            <QrCode className="size-3" />
            QR Aktif
          </span>
        </div>

        <ul className="mt-4 divide-y divide-rule text-sm">
          <li className="flex items-center justify-between py-2 first:pt-0">
            <span className="font-medium text-ink">Ayşe Yılmaz</span>
            <span className="rounded-chip bg-quink-wash px-2 py-0.5 text-xs font-medium text-quink-deep">
              Kurucu
            </span>
          </li>
          <li className="flex items-center justify-between py-2">
            <span className="font-medium text-ink">Mehmet Kaya</span>
            <span className="rounded-chip bg-marker/90 px-2 py-0.5 text-xs font-medium text-marker-ink">
              Yönetici
            </span>
          </li>
          <li className="flex items-center justify-between py-2 last:pb-0">
            <span className="font-medium text-ink">Zeynep Arslan</span>
            <span className="rounded-chip bg-sheet-sunk px-2 py-0.5 text-xs font-medium text-graphite">
              İzleyici
            </span>
          </li>
        </ul>

        <div className="mt-4 flex items-center justify-between rounded-control bg-sheet-sunk/80 px-3.5 py-2.5 text-xs">
          <span className="text-graphite">Ortak notu ekleriyle kopyala</span>
          <span className="inline-flex items-center gap-1 font-medium text-quink">
            <CopyPlus className="size-3.5" />
            Notlarıma Kopyala
          </span>
        </div>
      </article>
    </div>
  );
}

function AssistantShowcaseCard() {
  return (
    <div className="relative space-y-3">
      <div className="rounded-sheet bg-sheet px-6 py-5 shadow-lift">
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-chip bg-quink-wash px-2.5 py-0.5 text-xs font-medium text-quink-deep">
            <Sparkles className="size-3" />
            Otomatik RAG
          </span>
          <span className="inline-flex items-center gap-1 rounded-chip bg-sheet-sunk px-2.5 py-0.5 text-xs text-graphite">
            <FileText className="size-3" />
            Termodinamik.pdf
          </span>
          <span className="inline-flex items-center gap-1 rounded-chip bg-sheet-sunk px-2.5 py-0.5 text-xs text-graphite">
            <Users className="size-3" />
            Fizik 101
          </span>
        </div>

        <div className="ml-auto w-[85%] rounded-sheet rounded-br-sm bg-quink px-4 py-2.5 text-sm text-sheet">
          Vize öncesi Carnot verimi ve entropi ilişkisini 2 maddede özetler misin?
        </div>

        <div className="mt-3 rounded-sheet rounded-tl-sm bg-sheet-sunk px-4 py-3.5 text-sm leading-relaxed text-ink">
          <p className="font-medium text-ink">Kişisel ve grup notlarından özet:</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[0.875rem] text-graphite">
            <li>
              <strong className="text-ink">Entropi:</strong> Kapalı sistemlerde kendiliğinden azalmaz.
            </li>
            <li>
              <strong className="text-ink">Carnot:</strong> Verim yalnızca sıcak/soğuk kaynak
              oranına (1 − T₂/T₁) bağlıdır.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
