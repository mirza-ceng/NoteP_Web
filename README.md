# NoteP-Web

[NoteP](https://github.com/mirza-ceng/NoteP) backend'i için geliştirilmiş React + TypeScript web istemcisi. Notlar, dosya ekleri, parola korumalı gruplar ve notlar üzerinden sohbet edilen yapay zeka asistanı tek arayüzde toplanır.

## Canlı Demo

- **Uygulama:** `https://mirza-ceng.github.io/NoteP_Web/`
- **API dokümantasyonu (Swagger):** `https://notep.onrender.com/swagger-ui.html`
> **İlk açılış yavaş olabilir.** Backend, ücretsiz Render planında çalışıyor ve bir süre istek almazsa uykuya geçiyor. Uyku sonrası ilk istek (giriş dahil) **yaklaşık 1 dakika** sürebilir. Bu bir hata değildir; sunucu uyandıktan sonra uygulama normal hızda çalışır. Giriş ekranı birkaç saniye cevap vermezse sayfayı yenilemeden bekleyin.

## Özellikler

- Kayıt, giriş ve profil (şifre güncelleme); JWT ile oturum yönetimi, süresi dolan oturumda otomatik çıkış
- Not oluşturma, düzenleme, silme ve dosya ekleme
- Parola korumalı grup oluşturma, gruba katılma/ayrılma, grup notlarını görüntüleme ve düzenleme
- Bir notu birden fazla gruba ekleme/çıkarma
- Yapay zeka asistanı: seçilen notlar üzerinden veya tüm notlarda arama yaparak (RAG) çok mesajlı sohbet, sohbet geçmişi

## Teknolojiler

React 19, TypeScript, Vite, Tailwind CSS 4, TanStack Query, React Router 7, Sonner, Vitest

## Yerel Geliştirme

Gereksinim: Node.js 22 veya üzeri ve çalışan bir NoteP backend'i.

```bash
npm install
cp .env.example .env   # VITE_API_BASE_URL değerini kendi backend adresinle değiştir
npm run dev            # http://localhost:5173
```

> `.env.example` varsayılan olarak canlı API'yi gösterebilir. Yerelde geliştirirken `VITE_API_BASE_URL=http://localhost:8081` kullan; aksi halde canlı veriyi değiştirirsin.

`VITE_` ile başlayan değişkenler tarayıcı paketine gömülür. Bu dosyaya gizli anahtar yazma.

| Komut | Açıklama |
| --- | --- |
| `npm run dev` | Geliştirme sunucusu |
| `npm run build` | Tip kontrolü ve production derlemesi |
| `npm run typecheck` | Yalnızca TypeScript kontrolü |
| `npm test` | Vitest testleri |

## Dağıtım

`main` dalına yapılan push, GitHub Actions ile derlenip GitHub Pages'e yayınlanır (`.github/workflows/deploy.yml`).
