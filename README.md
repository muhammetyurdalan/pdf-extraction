# KDV Hesapla

e-Fatura / e-Arşiv PDF'lerini okuyup "İndirilecek KDV Listesi" tablosuna yazar, tabloyu aynı biçimde `.xls` olarak dışa aktarır.

- `backend/`: Django 6.1 + Strawberry GraphQL, Python 3.15 (yapı: `backend_structure.md` standardı)
- `frontend/`: React 19 + Vite
- `vercel.json`: iki servis tek Vercel projesinde. `/api/*` backend'e, geri kalanı frontend'e gider.

## Lokal çalıştırma

```bash
cd backend
python3.15 -m venv venv && ./venv/bin/pip install -r requirements-dev.txt
./venv/bin/python manage.py migrate
./venv/bin/python manage.py runserver 8010

cd frontend                                      # ikinci terminal
yarn && yarn dev                                 # http://localhost:5173
```

`.env` olmadan SQLite ile çalışır. PostgreSQL için `backend/.env.example` dosyasına bakın (sürüm 15+).

Test: `cd backend && DJANGO_SETTINGS_MODULE=pdf_extraction.settings.test ./venv/bin/python manage.py test core`

## Vercel'de yayına alma

1. Repoyu Vercel'e tek proje olarak bağlayın. Root Directory repo kökü kalsın.
2. Bir PostgreSQL 15+ veritabanı ekleyin (ör. Vercel Marketplace > Neon). `DATABASE_URL` tanımlı olmalı.
3. Environment Variables: `SECRET_KEY` ve `JWT_SECRET` (ayrı, rastgele), özel domain varsa `ALLOWED_HOSTS`.
4. Tabloları kendi bilgisayarınızdan oluşturun. Migration'lar deploy sırasında **otomatik çalışmaz**; model her değiştiğinde ilk komutu tekrarlayın.

   ```bash
   cd backend
   DATABASE_URL='postgres://...' ./venv/bin/python manage.py migrate
   DATABASE_URL='postgres://...' ./venv/bin/python manage.py createsuperuser   # yalnızca Django admin için
   ```

Django admin: `/api/admin/`. Sağlık kontrolü: `/api/health-check/`.

## Kurumlar (multi-tenancy)

- Her kullanıcı ve KDV kaydı tek bir kuruma (`Company`) aittir. Kurum istekten değil, giriş yapan kullanıcıdan okunur.
- Yeni kurum giriş sayfasındaki "Kurum olarak kaydol" ile açılır; kaydolan kişi o kurumun ADMIN'i olur. Diğer kullanıcıları ADMIN ekler. Aynı VKN/TCKN ile ikinci kurum açılamaz.
- Resolver'larda her sorgu `Model.objects.of(user)` ile başlar. Yeni eklenen her API ucu `core/tests/test_companies.py` içinde sınıflandırılıp test edilmelidir, yoksa test kırılır.
- Django admin yalnızca `is_superuser` kullanıcılara açıktır ve **bütün kurumları** gösterir. `createsuperuser` ile açılan hesabın kurumu yoktur, siteye giriş yapamaz.
- PostgreSQL RLS kullanılmaz: lokaldeki SQLite'ta yoktur, Neon'un varsayılan rolü RLS'i atlar.

## Roller

Roller kurum içindir.

| | ADMIN | MANAGER | ACCOUNTANT |
|---|---|---|---|
| Listeleme, içe/dışa aktarma, ekleme, düzenleme | ✓ | ✓ | ✓ |
| Kayıt silme | ✓ | ✓ | |
| Kullanıcı yönetimi, kurum bilgileri | ✓ | | |
| Kendi profili, şifresi ve görünümü | ✓ | ✓ | ✓ |

## PDF okuma

Kod: `backend/core/extractors.py`. PDF'teki metin ve tablolar okunur; OCR yoktur, taranmış belgeler reddedilir.

- KDV dönemi seçilmezse fatura tarihinin ayı kullanılır.
- Aynı satıcı + seri + fatura no ikinci kez kaydedilmez.
- Alan eksikse, okunamadıysa veya toplamlar tutmuyorsa kayıt eklenmez, `ERR016` eksikleri listeler. Kullanıcı "Yine de ekle" derse (`allowMissing: true`) satır eksik haliyle kaydedilir ve listede "Eksik" görünür.
- PDF olmayan, okunamayan, taranmış veya faturaya benzemeyen dosyada "Format yanlış" hatası gösterilir. Dövizli fatura eklenmez.
- Mal cinsi ve miktar veritabanında tam saklanır, Excel'e örnek listedeki gibi ilk 100 / 70 karakter yazılır.

## `backend_structure.md`'den farklar

| Konu | Karar | Sebep |
|---|---|---|
| Channels, daphne, Celery, Redis, bildirimler | Yok | Vercel Functions'ta sürekli çalışan süreç yok, projede de ihtiyaç yok |
| `CorsMiddleware` | Yok | Frontend ve API aynı domain'de |
| `graphql-core` sabitlemesi (§1.3 #12) | 3.3.3'e yükseltildi | Dokümandaki eşzamanlılık testi `bad = 0` verdi |
| `assert` ile hata | `core/errors.py` içinde `check()` | `python -O` assert'leri kaldırır |
| §15 opsiyonel özellikler | Uygulanmadı | İstenmedi |
