# CalScan kurulum rehberi

Bu rehber siteyi ve API'yi Contabo sunucuna kurar, Cloudflare'i önüne koyar ve
GitHub'a her gönderimde sunucunun kendini otomatik güncellemesini sağlar.
Toplam süre: yaklaşık 30-45 dakika. Bir kere yapılıyor.

Düzen: **Ziyaretçi → Cloudflare → Apache/cPanel (Contabo) → site (3000) ve API (8788)**

---

## 1. Kodu GitHub'a koy (5 dk)

Tamamlandı: kod `saasdev1905/calscan` (private) reposunda.

## 2. WHM: calscanai.app hesabını aç (3 dk)

Sunucu cPanel (AlmaLinux + Apache) olduğu için CalScan, diğer siteler gibi cPanel'de bir hesap olarak durur.
nginx **kurulmaz**; Apache, calscanai.app isteklerini CalScan'e yönlendirir.

1. WHM → **Account Functions → Create a New Account**
   - Domain: `calscanai.app` · Username: `calscan` · güçlü bir şifre · Package: varsayılan
2. **Create**.

## 3. SSL: Cloudflare sertifikasını WHM'e kur (5 dk)

1. Cloudflare → **calscanai.app → SSL/TLS → Origin Server → Create Certificate**
   → varsayılanlar (calscanai.app ve *.calscanai.app, 15 yıl) → **Create**.
   Ekranda **Origin Certificate** ve **Private Key** çıkar. Sayfayı kapatma; Private Key bir daha gösterilmez.
2. WHM → **SSL/TLS → Install an SSL Certificate on a Domain**
   - Domain: `calscanai.app`
   - Certificate kutusuna **Origin Certificate**, Private Key kutusuna **Private Key** metnini yapıştır
   - **Install**.
3. (Önerilen) WHM → **SSL/TLS → Manage AutoSSL → Manage Users** → `calscan` için **Disable AutoSSL**.
   Böylece cPanel bu sertifikayı kendi sertifikasıyla değiştirmeye çalışmaz.

Cloudflare tarafındaki DNS kaydını (A → sunucu IP'si, turuncu bulut açık), **Full (strict)** SSL modunu ve
**Always Use HTTPS** ayarını Claude yapar.

## 4. Sunucuyu kur (15 dk)

Sunucuda root olarak:

```bash
# Sunucunun özel repoyu okuyabilmesi için bir "deploy key"
ssh-keygen -t ed25519 -f ~/.ssh/calscan_repo -N ""
cat ~/.ssh/calscan_repo.pub
#   Çıkan satırı GitHub → saasdev1905/calscan → Settings → Deploy keys → Add deploy key
#   (Allow write access KAPALI) → Add key
# Ayrı takma ad: sunucudaki diğer GitHub ayarları etkilenmez
printf "Host github-calscan\n  HostName github.com\n  IdentityFile ~/.ssh/calscan_repo\n  IdentitiesOnly yes\n" >> ~/.ssh/config

git clone git@github-calscan:saasdev1905/calscan.git /var/www/calscan
bash /var/www/calscan/deploy/setup-server.sh
```

Betik şunları yapar ve diğer sitelere **dokunmaz**:
- Node.js 22'yi ayrı bir klasöre (`/opt/calscan-node`) kurar; sistemde Node varsa ona dokunmaz
- PM2'yi kurar, API'yi (8788) ve siteyi (3000) derleyip başlatır, sunucu yeniden açılınca otomatik kalkmalarını sağlar
- `server/.env` dosyasını oluşturur, gizli anahtarları rastgele üretir
- Apache'ye sadece calscanai.app için bir cPanel "userdata include" dosyası ekler
  (`/etc/apache2/conf.d/userdata/.../calscanai.app/calscan-proxy.conf`). cPanel güncellemelerinde kaybolmaz.
  Apache testi geçmezse dosya geri alınır, diğer siteler etkilenmez.

> 3000 veya 8788 portu başka bir program tarafından kullanılıyorsa betik durur
> ve hiçbir şeyi değiştirmez. Bu durumda Claude'a söyle, portları değiştiririz.

**CoinGecko anahtarını ekle:**
```bash
nano /var/www/calscan/server/.env
# USDA_API_KEY=buraya_anahtar        (bedava: https://fdc.nal.usda.gov/api-key-signup)
# ANTHROPIC_API_KEY=                   (CalScan Brief + Photo Scan)
# STRIPE_SECRET_KEY=sk_live_...        (Stripe → Developers → API keys)
# STRIPE_WEBHOOK_SECRET=whsec_...      (Stripe → Developers → Webhooks → endpoint https://calscanai.app/api/v1/billing/webhook)
# RESEND_API_KEY=                      (giriş e-postaları; resend.com, domain doğrulanmış olmalı)
# SESSION_SECRET=                      (uzun rastgele: openssl rand -hex 32)
pm2 restart calscan-api --update-env
```
Demo key ile yenileme hızları otomatik yavaşlar (ayda 10.000 çağrı sınırının altında kalmak için),
elle bir şey değiştirmen gerekmez. Basic plana geçince `COINGECKO_PLAN=pro` yapman yeterli.

**Kontrol:**
```bash
curl -s http://127.0.0.1:8788/v1/health | head -c 600
pm2 status
```
Tarayıcıda https://calscanai.app açılmalı.

## 5. Otomatik güncelleme (1 dk)

Sunucu her 2 dakikada GitHub'a bakar; yeni kod varsa kendini günceller. GitHub'a hiçbir anahtar veya şifre konmaz.

```bash
bash /var/www/calscan/deploy/enable-auto-update.sh
```

Kayıtlar: `tail -f /var/log/calscan-deploy.log`. Derleme başarısız olursa canlı site eskisi gibi çalışmaya devam eder.

## 6. Google'a tanıt (5 dk)

1. https://search.google.com/search-console → **Add property** → **Domain** → `calscanai.app`
2. Verdiği TXT kaydını Cloudflare DNS'e ekle (Type `TXT`, Name `@`).
3. Doğrulandıktan sonra **Sitemaps** → `https://calscanai.app/sitemap.xml` gönder.

---

## Sık kullanılan komutlar

| İş | Komut |
|---|---|
| Durum | `pm2 status` |
| API kayıtları | `pm2 logs calscan-api --lines 100` |
| Site kayıtları | `pm2 logs calscan-site --lines 100` |
| Elle güncelle | `bash /var/www/calscan/deploy/deploy.sh` |
| API kullanım sayısı | `curl -s -H "Authorization: Bearer ADMIN_TOKEN" http://127.0.0.1:8788/v1/health` |

`ADMIN_TOKEN` değeri `server/.env` içinde.


## 7. Stripe (10 dk)

1. Stripe → Developers → API keys → **Secret key** (`sk_live_...`) → `.env` içine `STRIPE_SECRET_KEY`.
2. Stripe → Developers → Webhooks → **Add endpoint**:
   - URL: `https://calscanai.app/api/v1/billing/webhook`
   - Events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`
   - Açılan **Signing secret** (`whsec_...`) → `.env` içine `STRIPE_WEBHOOK_SECRET`.
3. Stripe → Settings → Billing → **Customer portal** → "Activate" (iptal ve kart değişimi müşteride).
4. `pm2 restart calscan-api`. Ürünler ve fiyatlar Stripe'ta ilk satın almada kendiliğinden oluşur (`config/products.json`).

Test için önce `sk_test_` anahtarıyla dene; Stripe test kartı `4242 4242 4242 4242`.

## 8. Giriş e-postaları (5 dk)

Şifre yok; kullanıcı e-postasına tek kullanımlık link gider. resend.com'da hesap aç → Domains → `calscanai.app` ekle →
verdiği DNS kayıtlarını Cloudflare'e gir → API key al → `.env` içine `RESEND_API_KEY`. Boşsa linkler sadece loga yazılır.
