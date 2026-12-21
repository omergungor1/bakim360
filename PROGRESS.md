# Bakım 360 pilot durumu

- [x] Supabase MCP OAuth, uzak proje şema ve özel alan kontrolü, ilk yönetici, genel kayıt kapatma
- [x] JavaScript ve Tailwind arayüzü, logo, favicon, PWA simgeleri
- [x] Kurum girişi, personel ve yetkiler, varlık kartları, QR etiketi
- [x] İş emri, atama, işçilik, duruş, teknik bitiş, idari kapanış ve hareket geçmişi
- [x] Plan üretimi, kontrol listeleri, ambar hareketleri, tekrar uyarıları, temel raporlar, hedef ve aksiyon
- [x] Yerel iki kurum örneği, kapalı arıza CSV aktarımı, arka plan süreci ve işletim kılavuzu

## Doğrulananlar

- npm test ile 14 test. PGlite üzerinde şema, çapraz şirket yabancı anahtarı, sınırlı rol, sürüm çatışması ve uygulama kuralları.
- npm run lint ve npm run build başarılı.
- Chrome yerel sentetik yöneticiyle giriş, 360/390/768/1440 piksel ana sayfa taşma kontrolü ve 360 pikselde arıza bildiriminden kapanışa akış.
- Yerel CSV kuru çalışma ve iki uygulama. Yabancı kurum reddedildi, tekrar atlandı. İki çalışan turunda tek tekrar uyarısı.
- Hedef Supabase üzerinde sunucu API'siyle yönetici girişi, oturum, çıkış ve bir çalışan turu. Uzak projeye deneme iş emirleri yüklenmedi.

## Üretimden önce kalan işler

- Tam ölçekli geçmiş için sunucudaki kurum kayıtlarını topluca okuma yöntemini PostgreSQL tarafında yetkili arama, sıralama, sayfalama ve BI sorgularına taşıyın. Mevcut sürümde oturum ve üyelik kullanıcı istemcisiyle doğrulanır. İş verilerini sunucu hizmet anahtarıyla okur, kurum ve yetki filtrelerini uygulama katmanında uygular. Doğrudan istemci erişimi kapalıdır. Gerçek çok kurumlu sınırlı rol, paralel yük, geri yükleme ve güvenlik kabul çalışması yapılmadı.
- Tesis ve ambar bazlı ek erişim kapsamları, bölüm ağacı, ekip/vardiya katalogları, takipçi ayrımı, tüm gelişmiş tarih filtreleri, personelin güvenli kalıcı silinmesi ve tüm değişikliklerin ayrıntılı karşılaştırması eksik.
- Malzeme hareketleri işlem anında kaydedilir. Kapanışta toplu stok kaydı, kullanılmayan rezervasyonları serbest bırakma, kurum toplam eşiği ve stoksuz kip tamamlanmadı. Bekleyen aktif oturum varken hesap kapatılmadan önce çalışma bitirilmeli.
- Takvim görünümü, plan revizyon arayüzü, sayısal kontrol tipleri, başarısız kontrolden bağlantılı arıza ve imzalı devir eksik. Tekrar uyarısı kapatıldığında aynı anahtar için yeni dönem açılması gerekiyor.
- BI temel göstergeler içerir. Gelişmiş Pareto, otomatik KPI hedef sapması, dönem onayı ve kapsamlı personel karşılaştırmaları eksik. Duruş kırpma Türkiye saatine göre. Eski personel not olarak tutulur. XLSX doğrudan okunmaz, toplu stok ve personel aktarımı yoktur.
- AI Bridge için ayrı Supabase oturumu, jobs kuyruğu, durum kontrolü ve onaylı fotoğraf aktarımı eklendi. Bağdaştırıcı sahte ağ yanıtlarıyla sınandı. Canlı hesapla oturum, jobs okuma ve üç cihaz kaydına erişim doğrulandı. Belge kaynaklı analiz ve yetkili hesapla canlı üretim testi eksik. Özel dosya yükleme, PDF çözümleme, kamera, hesap daveti, gerçek cihazlarda Web Push ve ağ teslimi uçtan uca doğrulanmadı. Harici dağıtım yapılmadı.



