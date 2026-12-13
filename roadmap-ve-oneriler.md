# NoteP — Ürün Değerlendirmesi, Eksikler ve Geliştirme Yol Haritası

Bu doküman, NoteP Web uygulamasının mevcut durumunun (Notion benzeri araçlarla kıyaslandığında) objektif değerlendirmesini, temel eksiklerini ve en yüksek etkiyi yaratacak geliştirme önerilerini içerir.

---

## 1. Konumlandırma Özeti

Notion bir "her şey çalışma alanı"dır (blok editör, veritabanları, kanban, takvim, şablon ekosistemi). NoteP için en güçlü strateji Notion'u birebir kopyalamak yerine **öğrenci ve çalışma grupları odaklı, sade ve AI-yerel (AI-native) not uygulaması** olarak konumlanmaktır.

### Şu An Öne Çıkan Güçlü Yönler
- **İki Modlu + Multimodal RAG Asistan:** Hiç not seçilmediğinde tüm kişisel ve grup notlarında `pgvector` ile **Otomatik RAG**, not seçildiğinde ise yalnızca seçili notlara ve ekli PDF/görsel dosyalarına odaklanan **Odak Modu**.
- **Sıfır Sürtünmeli Çalışma Grupları:** E-posta daveti veya karmaşık yetki rolleri olmadan `grup adı + şifre` ile saniyeler içinde ders çalışma grubu kurup çoklu grup (`N:M`) paylaşımı yapabilme.
- **Sadelik ve Okuma Konforu:** Blok/şablon karmaşası olmadan doğrudan not yazma ve okuma odaklı hızlı arayüz.

---

## 2. Mevcut Eksikler (Öncelik Sırasına Göre)

1. **Düz Metin Editörü (En Kritik Eksik):**
   Notlar şu an yalnızca düz `textarea` ile yazılıyor. Başlık, madde işareti, kalın/italik, kod bloğu ve yapılacaklar listesi desteği yok.
2. **AI Yanıtlarında Markdown Render Eksikliği:**
   Gemini yanıtları Markdown (`**kalın**`, listeler, kod blokları, tablolar) içerebiliyor ancak önyüzde ham metin olarak gösteriliyor.
3. **Organizasyon ve Ölçeklenme:**
   Etiket (`#vize`, `#fizik`), klasör veya sabitleme (pin) yok. Not sayısı arttıkça liste yönetimi zorlaşır.
4. **Otomatik Kaydetme (Autosave) ve Taslak Koruması:**
   Uzun not yazarken sayfa yanlışlıkla kapanırsa kaydedilmemiş metin kayboluyor.
5. **RAG Kaynak Gösterimi (Citations):**
   Asistan yanıtı üretirken *"Bu bilgiyi X notundan aldım"* şeklinde tıklanabilir kaynak bağlantısı sunmuyor.
6. **Tek Adımda Dosya/Görsel Ekleme:**
   Şu an önce notu oluşturup ardından detay sayfasından dosya yüklemek gerekiyor; `Ctrl+V` ile ekran görüntüsü yapıştırma veya sürükle-bırak yükleme yok.
7. **Karanlık Mod (Dark Mode):**
   Özellikle gece çalışan öğrenciler ve geliştiriciler için standart beklenti.

---

## 3. En Yüksek Etkiyi Verecek Geliştirme Önerileri (Yol Haritası)

### Öncelik 1 — Hızlı Kazanımlar (Backend Değişikliği Gerektirmez)
- [ ] **AI Yanıtlarında Markdown Render (`react-markdown` + `remark-gfm`):** Asistan yanıtlarındaki başlık, liste, tablo ve kod bloklarını okunaklı biçimde gösterme.
- [ ] **AI Yanıtını "Not Olarak Kaydet" Butonu:** Asistanın ürettiği özet veya ders çalışmasını tek tıkla yeni kişisel nota dönüştürme.
- [ ] **Öğrenci Çalışma Kısayolları (Prompt Şablonları):** Asistan ekranında tek tıkla **"Özet Çıkar"**, **"5 Sınav Sorusu Hazırla"** ve **"Kavram Kartı (Flashcard) Oluştur"** aksiyonları.
- [ ] **`localStorage` Taslak Koruması:** Not oluşturma/düzenleme ekranında yazılan içeriği yerel taslak olarak koruyup yanlışlıkla kapatmada geri yükleme.

### Öncelik 2 — Not Yazma ve Okuma Deneyimi
- [ ] **Hafif Rich Text / Markdown Editör (örn. TipTap):** Karmaşık blok sistemine girmeden başlık, kalın/italik, madde listesi, yapılacaklar listesi ve kod bloğu desteği.
- [ ] **Tek Adımda Not + Dosya Yükleme & `Ctrl+V` Görsel Yapıştırma:** Not oluşturma formuna sürükle-bırak / yapıştır ile dosya ekleme desteği.
- [ ] **Karanlık Mod (Dark Mode):** Tasarım token'ları üzerinden ışık/karanlık tema geçişi.

### Öncelik 3 — Backend Destekli Gelişmiş Özellikler
- [ ] **Etiket (Tag) / Klasör ve Not Sabitleme (Pin):** Notları ders/konu bazında filtreleme ve üstte tutma.
- [ ] **RAG Kaynak Gösterimi (Citations):** Backend'in `ChatResponse` içinde kullandığı kaynak `pageId`/`title` listesini dönmesi ve önyüzde tıklanabilir kaynak rozetleri olarak gösterilmesi.
- [ ] **Grup İçi Yorumlar veya Not Kopyalama (Fork):** Grup üyelerinin başkasının salt-okunur notunu kendi notlarına kopyalayabilmesi veya altına yorum bırakabilmesi.
