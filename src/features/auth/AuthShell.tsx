import type { ReactNode } from 'react';
import { BrandMark } from '@/components/BrandMark';

/**
 * Giriş/Kayıt sayfası çerçevesi.
 * Masaüstünde solda ürünün kendisini anlatan bir not yaprağı, sağda form.
 * Mobilde yalnızca marka + form.
 */
export function AuthShell({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-paper lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside
        aria-hidden
        className="relative hidden overflow-hidden border-r border-rule bg-sheet-sunk lg:flex lg:flex-col lg:justify-between lg:p-12"
      >
        <BrandMark />
        <NotePreview />
        <p className="max-w-sm text-[0.9375rem] text-graphite">
          Ders notlarını yaz, çalışma grubunla paylaş, asistana notlarını bağlam olarak ver.
        </p>
      </aside>

      <main className="flex min-h-dvh flex-col px-5 py-8 sm:px-10 lg:min-h-0 lg:justify-center lg:px-16">
        <div className="lg:hidden">
          <BrandMark />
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

/** Ürünün özünü gösteren statik not yaprağı: altı çizilmiş bir cümle ve asistan notu. */
function NotePreview() {
  return (
    <div className="relative mx-auto w-full max-w-md py-10">
      <div className="absolute inset-x-6 top-14 bottom-4 rotate-[-2.5deg] rounded-sheet bg-sheet/70 shadow-sheet" />
      <article className="relative rounded-sheet bg-sheet px-8 py-7 shadow-lift">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-[1.375rem] leading-tight">Termodinamiğin 2. yasası</h2>
          <span className="shrink-0 text-sm text-pencil">Fizik 101</span>
        </div>
        <div className="mt-4 space-y-3 font-serif text-[0.975rem] leading-[1.75] text-ink/85">
          <p>
            Isı, kendiliğinden soğuk cisimden sıcak cisme akmaz.{' '}
            <mark className="bg-marker/90 px-0.5 text-ink">
              Kapalı bir sistemde entropi hiçbir zaman azalmaz.
            </mark>
          </p>
          <p>Carnot verimi: η = 1 − T₂/T₁. 500 K ile 300 K arasında çalışan makine için %40.</p>
        </div>
      </article>
      <div className="relative mt-4 ml-auto w-[82%] rounded-sheet rounded-tr-sm bg-ink px-5 py-4 text-[0.9375rem] leading-relaxed text-sheet shadow-lift">
        <p className="mb-1 text-sm text-sheet/60">Asistan</p>
        Notuna göre: entropi artışı, ısının neden tek yönde aktığını açıklıyor. Bir örnek soru
        hazırlayayım mı?
      </div>
    </div>
  );
}
