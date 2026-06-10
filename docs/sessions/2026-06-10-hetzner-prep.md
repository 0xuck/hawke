# Session log — 2026-06-10: Hetzner deploy prep (Firecrawl removal, cleanup, security)

Branch: `feat/section-boundary-experiment`. Changes are **NOT committed yet**.

## Decision: Self-host on Hetzner

- Vercel'de Playwright/Chromium çalışmıyor (GPU crash, timeout, OOM). Park edildi.
- Tüm uygulama Hetzner'e taşınacak (Next.js full-stack, tek process).
- Domain: `hawke-app.xyz` alındı. DNS Cloudflare üzerinden Hetzner'e yönlendirilecek.
- Vercel sadece frontend olarak kullanılmayacak — her şey Hetzner'de.

## Completed tasks

### Task 1: Firecrawl kaldırıldı
- `@mendable/firecrawl-js` paketi package.json'dan silindi, `pnpm install` yapıldı
- `lib/pipeline/scrape.ts`: Firecrawl client, `scrape()`, `firecrawlScrape()` silindi. `finishScrape` ve shared types korundu.
- `lib/pipeline/orchestrator.ts`: `ScrapeEngine` type silindi, engine seçimi kaldırıldı, artık sadece `scrapePlaywright` çağrılıyor. Firecrawl branch'i kaldırıldı — slice-vision artık her zaman ilk deneniyor, DOM-sections ve lowStructure fallback olarak kalıyor.
- `app/api/analyze/route.ts`: engine parametresi kaldırıldı
- `lib/client/analyze-client.ts`: engine option kaldırıldı
- `lib/env.ts`: `FIRECRAWL_API_KEY` requirement kaldırıldı
- `lib/env.test.ts`: Firecrawl test'leri güncellendi
- `lib/errors.ts`: `FIRECRAWL_API_ERROR` → `SCRAPE_ERROR` olarak rename edildi
- `lib/client/error-titles.ts`: aynı rename
- `app/page.tsx`: `ENGINE` const kaldırıldı
- `scripts/scrape.ts`: `scrapePlaywright` kullanacak şekilde güncellendi
- Tüm Firecrawl yorumları güncellendi
- `pnpm-workspace.yaml`: `packages: []` eklendi (pnpm v11 uyumluluğu)
- 21 test / 137 test pass, build başarılı

### Task 2: Analiz sonrası artifact temizliği
- `JobStore.cleanup()` metodu eklendi: crops, prompts, raw HTML, DOM blocks temizleniyor. Screenshot ve report.json korunuyor.
- `orchestrator.ts`: pipeline başarılı tamamlandığında `store.cleanup()` çağrılıyor
- `PERSIST_ARTIFACTS` default'u değişti: artık her zaman açık (`HAWKE_DEBUG_ARTIFACTS=0` ile kapatılabilir). Self-host için dosya sistemi her zaman mevcut.
- Mevcut `data/` klasöründe 650MB veri var (101 job), deploy öncesi temizlenebilir

### Task 3: Güvenlik audit + fix'ler
- **SSRF koruması genişletildi** (`lib/pipeline/url.ts`): `169.254.x.x` (link-local / cloud metadata), `127.x.x.x` tüm loopback range, `0.x.x.x`, `metadata.google.internal`, `metadata.goog` eklendi
- **Rate limiting eklendi** (`lib/rate-limit.ts`): in-memory sliding window, IP başına saatte 5 analiz
- **Request size limit** (`app/api/analyze/route.ts`): 4KB body limit, Content-Length kontrolü
- **Security headers** (`middleware.ts`): CSP, X-Frame-Options DENY, X-Content-Type-Options nosniff, Referrer-Policy
- **Debug hata sızıntısı kapatıldı** (`orchestrator.ts`): `HAWKE_DEBUG_ERRORS` SSE'ye artık cause göndermez. Hatalar sadece server log'da.
- `.env.local` git'te tracked değil (doğrulandı)
- Build ve testler geçiyor

### Task 4: Rapor URL'leri — zaten mevcut
- `/report/[host]/[ts]` route'u var, Hetzner'de test edilecek

### Task 5: Admin paneli — BAŞLANMADI
- Şifre korumalı admin paneli
- İçerik: ziyaretçi sayısı, rapor sayısı, tüm raporlar + linkleri
- Mevcut tasarım asset'lerinden yola çıkılacak

## pnpm-workspace.yaml notu
`packages: []` eklendi çünkü pnpm v11 bunu gerektiriyor. Bu olmadan hiçbir pnpm komutu çalışmıyordu. Mevcut yapı monorepo değil, tek paket.

## Kalan işler
1. **Task 5**: Admin paneli (şifre girişli, ziyaretçi/rapor istatistikleri)
2. **Hetzner deploy**: Docker veya `next start`, Cloudflare DNS, Let's Encrypt/Cloudflare SSL
3. **Report storage**: Hetzner'de Vercel Blob yerine dosya sistemi tabanlı storage'a geçiş (veya Blob'u koruyup token'ı set et)
4. **Mevcut data/ temizliği**: 650MB eski job verileri
5. **Report URL güvenliği**: Tahmin edilebilir URL'ler — random token eklenebilir (audit'te medium bulgu)
