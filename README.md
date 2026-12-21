# Bakım 360

Next.js App Router, JavaScript, Tailwind CSS ve Supabase ile Türkçe bakım yönetimi pilotu. Node 24 ve npm kullanıldı. Web ve arka plan süreçleri aynı sürümle çalışmalıdır.

## İlk çalıştırma

Mevcut kurulumda .env.local ayarlıdır. Bu dosyayı dağıtmayın. Sunucu durmuşsa proje klasöründe şu komutları çalıştırın.

```powershell
npm ci
npm run build
npm start
```

İkinci bir terminalde `npm run worker` çalıştırın. [Kurum girişi](http://127.0.0.1:3610/giris/bakim360) için kullanıcı adı **yonetici**. İlk erişim belgesi Git dışında .bakim klasöründedir. Yönetim bölümünde hesabınızı seçip yeni şifre bağlantısı oluşturun. Bağlantıyı açın ve en az 10 karakterlik şifrenizi belirleyin. Ardından ilk erişim dosyasını güvenle kaldırın. Bu dosyanın ve .env.local dosyasının erişim izinlerini işletim sistemi düzeyinde sınırlandırın.

Geliştirme için üretim sunucusunu durdurup `npm run dev` çalıştırın. İki kip de 127.0.0.1 üzerinde 3610 portunu kullanır. Yerel kurulumda APP_ORIGIN tarayıcıdaki adresle aynı olmalıdır.

Vercel üretim ve önizleme dağıtımlarında sistem ortam değişkenlerini etkin bırakın. VERCEL=1 olduğunda API, tarayıcının HTTPS kaynağını isteğin Host alanıyla karşılaştırır. Bu dağıtımlarda APP_ORIGIN gerekmez. Yerel .env.local dosyasını Vercel'e yüklemeyin.

## Boş bir ortama kurulum

1. Node 24, npm, Docker ve Supabase CLI hazırlayın. Bağımlılıklar için `npm ci` çalıştırın. Yerel Supabase için `npx supabase init` ile yapılandırmayı oluşturun. supabase/config.toml içinde [auth] bölümünde enable_signup değerini false yapın. `npx supabase start` ve `npx supabase status` çalıştırın. Yalnızca sıfırlanabilir yerel test veritabanına göçleri yeniden kurmak için `npx supabase db reset --local` kullanın. Bu son komut yerel verileri siler.
2. Yeni barındırılan Supabase projesinde SQL editöründe supabase/migrations altındaki SQL dosyalarını ad sırasıyla bir kez uygulayın. Mevcut Bakım 360 projesinde şema zaten bulunuyor. Auth panelinde Allow new users to sign up kapalı olmalıdır. bakim-private özel kalmalıdır.
3. Yeni ortamda .env.example dosyasını .env.local olarak kopyalayın. SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY, APP_ORIGIN ve denetiminizdeki LOGIN_DOMAIN değerlerini ayarlayın. Gizli anahtarı hiçbir NEXT_PUBLIC değişkenine eklemeyin. İç e-posta adresleri rastgele ve sabittir. Kullanıcı adları Türkçe küçük harfe çevrilir, ı harfi i olur ve aksanlar kaldırılır. Ömer ve omer aynı kurumda çakışır.
4. Her yeni kurum için yalnızca güvenilen sunucudan bir kez çalıştırın.

```powershell
npm run bootstrap -- fabrika-a "Fabrika A" yonetici "İlk Yönetici"
npm run bootstrap -- fabrika-b "Fabrika B" yonetici "İlk Yönetici"
```

Giriş yolları /giris/fabrika-a ve /giris/fabrika-b olur. Kurum listesi yayımlanmaz. Kullanıcı yönetiminde ilk şifre ve sıfırlama bağlantıları 30 dakika geçerlidir. Yenisi eskisini geçersiz kılar. WhatsApp seçeneği taslak açar. Otomatik ileti gönderilmez.

## Operatör akışı

- Yönetim ekranından personeli ve izinlerini oluşturun. Pasif hesap uygulamaya erişemez. Geçmişi saklamak için pasifleştirme kullanılır. Aktif oturumları bitirip açık işleri yeniden atayın.
- Varlıklar bölümünde makine, tesis, bölüm ve masraf merkezi girin. QR etiketini ayrıntıdan yazdırın. Kılavuz veya fotoğraf ekleyin. PDF metin araması arka plan süreci sonrasında çalışır. İlk 40 sayfa ve sayfa başına 4000 karakter sınırı vardır. Taranmış belgelere OCR uygulanmaz.
- Arıza Bildir ile varlık ve etkiyi seçin. Aynı varlıktaki açık işleri gözden geçirin. Mevcut işe not ekleyebilir veya farklı arıza açabilirsiniz. Yönetici Ata ile sorumlu ve yardımcıları belirler.
- Teknisyen Kabul Et ve Başlat ile çalışmaya girer. Beklet için gerekçe girilir. Devam Et yeni oturum açar. Çalışmayı Bitir işçilik süresini durdurur. Kaydet ile her makine için neden, yöntem, sonuç, kontrol ve malzeme beyanı girin. Üretime dönüşü yalnızca fiilen gerçekleştikten sonra kaydedin. Kontrole Gönder sonrasında yetkili kişi kapatır veya düzeltmeye yollar.
- Periyodik Bakım ekranında ilk yerel tarih, aralık ve ön süreyi ayarlayın. İki aylık plan için 2 ve Ay seçin. Her kontrol ayrı satırdır. Ambarlarda aynı stok için aynı malzeme kodu, aynı birim ve farklı kayıt kodları kullanın. Tüketim anında stok düşer. İade ters miktar ekler.
- İş Zekâsı ekranında dönem seçin. MTTR teknik bitişe, PB uyumu ilk termine göre hesaplanır. Varlık duruşları makine başına birleştirilir. Hedef ve gerçekleşen değerler elle girilir. Hedef satırından aksiyon ekleyin.

## Arka plan ve bağlantılar

`npm run worker` yaklaşık 30 saniye aralıkla tarar. Alternatif olarak görev zamanlayıcıdan proje klasöründe dakikada bir `npm run worker -- --once` çalıştırın. Aynı anda tek sürekli süreç tercih edin. Kayıt değişirse işlem yeni kurum sürümüyle yeniden denenir. Plan başına her turda en fazla 50 dönem açılır. Kuyruk durumları records tablosundaki job kayıtlarında tutulur.

- Web Push için `node -e "console.log(require('web-push').generateVAPIDKeys())"` komutunu yalnızca özel terminalde kullanın. VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY ve VAPID_CONTACT (mailto adresi) ayarlayın. HTTPS üzerinden uygulamayı tarayıcı menüsünden ana ekrana ekleyin. Bildirimler içinde Web bildirimleri ile izin verin. İzin yoksa uygulama içi kutu çalışır. Gerçek telefon ve şirket ağında teslimi ayrıca sınayın.

- Müşteri ortamında HTTPS ters vekilini 127.0.0.1:3610 adresine yönlendirin. APP_ORIGIN değerini dış adres yapın. Sunucu sırları, kurum kodları, zaman dilimi, ağ izinleri, yedekleme, kayıt saklama, yük ve erişim testleri müşteri ortamında belirlenmelidir.

## AI Bridge bağlantısı

Köprü, twltlzqjulofrenyufql projesinde ayrı bir Supabase oturumu kullanır. Linux makinesine doğrudan bağlantı kurulmaz. Bakım 360 için tanımlanan SUPABASE_ değerlerini değiştirmeyin. .env.local içinde şu alanları doldurun. Şifre özel karakter içeriyorsa tırnak içine alın. Anahtarı ve şifreyi tarayıcıya veya Git'e aktarmayın.

```dotenv
BRIDGE_SUPABASE_PUBLISHABLE_KEY=
BRIDGE_EMAIL=
BRIDGE_PASSWORD=
BRIDGE_ORGS=
```

1. İlk üç değeri köprü projesinin yayınlanabilir anahtarı ve yetkilendirilen hesapla doldurun. `npm run bridge:check` ile oturum, jobs sütunları ve bridge_devices erişimini sınayın. Bu işlem üretim isteği oluşturmaz. Görünen cihaz sayısı çevrimiçi olma garantisi vermez.
2. Veri gönderimi için izin verilen kurum kodlarını BRIDGE_ORGS alanına virgülle ayırarak yazın. Örneğin yalnızca ilk kurum onaylıysa `BRIDGE_ORGS=bakim360` kullanın. Boş liste veya eksik hesap bilgileri aktarımı kapatır. Demo ve geçmiş aktarımı bu bağlantıyı kullanmaz.
3. Web sunucusunu ve `npm run worker` sürecini yeniden başlatın. Sürekli çalışan, yeni işleri yaklaşık 30 saniye arayla tarar. Başlatılmış işlerin durumunu 4 saniyede bir kontrol eder. --once yalnızca tek işlem adımı yürütür.
4. Yeni A tipi arızalarda geçerli teknik alarm kodu otomatik analiz başlatır. Serbest açıklamalar, personel, iletişim, geçmiş ve kılavuzlar otomatik aktarılmaz. İş emrindeki Yapay Zekâ Yorumu alanında atama yetkilisi veya sorumlu teknisyen ekli bir fotoğraf seçip içeriğini kontrol ederek ayrıca onaylayabilir. Onaylanan fotoğraf ai-bridge alanına kopyalanır. Köprü projesindeki erişim ve saklama sürelerini kullanımdan önce belirleyin.
5. Sonuç aynı iş emrinde görünür. Hatalı veya doğrulanamayan sonuçlar öneri olarak sunulmaz. Uzak ekleme sonucu belirsizse manuel kontrol gerekir. Yeniden analiz ayrı bir üretim isteğidir. Önceki işi doğrulamadan yeniden göndermeyin.

Sunucu bağdaştırıcısı lib/bridge.mjs içinde metin ve görsel işlerini, en fazla dört referans yüklemeyi ve hesap klasöründeki sonuç görsellerini indirmeyi destekler. Bakım ekranı yalnızca metin analizi ister. Görsel üretme ve düzenleme için ayrı kullanıcı ekranı yoktur. Yetkili hesabın jobs tablosunda ekleme ve kendi sonuçlarını okuma, ai-bridge içinde kendi dizinine erişme izinleri gerekir. Çalışan komutları ile web sunucusuna aynı ortam değerlerini sağlayın.

## Geçmiş aktarımı

scripts/sample.csv UTF-8 ve noktalı virgül kullanır. Excel dosyalarını kod sütunlarını metin olarak koruyarak bu biçime dönüştürün. company tam kurum kodu, id eski kaynak kimliği, number eski iş numarası, asset mevcut varlık kodu, created saat farkı içeren ISO zamanıdır. person tarihsel nottur. Yalnızca kapalı arızalar aktarılır. Önce kuru çalıştırma yapın.

```powershell
node --env-file=.env.local scripts/import.mjs scripts/sample.csv metal eski --dry-run
node --env-file=.env.local scripts/import.mjs scripts/sample.csv metal eski --apply
```

Gerçek ortamda kendi dosyanızı, kurumunuzu ve sabit kaynak adınızı kullanın. 100 satırlık işlemler uygulanır. Kaynak, yıl ve kimlik anahtarı sayesinde kesinti sonrası aynı komut tekrarlanabilir. .bakim içindeki JSONL raporunda satır ve ret gerekçesi bulunur. Kurum ve yıllık toplamları kaynakla karşılaştırın. Kuru çalışma operasyonel veri yazmaz.

## Yerel deneme ve doğrulama

```powershell
node scripts/seed.mjs --local-only
$env:BAKIM_DEMO="1"
npm run dev
```

Örnek oluşturma yerel demo kayıtlarını ve parolalarını yeniler. .bakim/hesaplar.txt içindeki metal ve boru hesaplarını kullanın. Bu kipte Supabase yerine dosya kullanılır. Hesap davetleri ve gerçek ağ hizmetleri için Supabase gerekir. Geri dönmek için terminali kapatın. Kaynak kod testleri için `npm test`, `npm run lint`, `npm run build` çalıştırın. Yerel örnek hazırken ve başka geliştirme sunucusu çalışmıyorken Chrome ile `node tests/browser.mjs` çalıştırın. Sonuçlar ve sınırlar PROGRESS.md içindedir.
