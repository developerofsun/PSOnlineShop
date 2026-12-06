=== Pedarsalar Landing ===
Contributors: pedarsalar
Requires at least: 5.9
Tested up to: 6.7
Requires PHP: 7.4
Stable tag: 1.1.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html
Tags: one-column, custom-logo, custom-menu, translation-ready, rtl-language-support

A trilingual landing page for شرکت پدرسالار آریایی and its online supermarket at ps-mart.ir.

== Description ==

A self-contained WordPress landing page for پدرسالار / Pedarsalar. It introduces
the company (شرکت پدرسالار آریایی) and the online store, and links straight to the
live shop.

Categories and products are **not hard-coded**: they are read from the shop API
and cached, so changes made in the shop appear on the landing page automatically.

Sections:

* Hero with the brand tagline and two calls to action
* Trust strip: delivery, secure payment, freshness, support
* Category cards with live names, product counts and links
* Today's picks: live products with price, old price, discount and stock
* Company section: legal name, registration facts, address, contact and E-namad
* "Why Pedarsalar" band with live catalogue figures
* Three-step "how it works"
* About the online store
* Final call to action and footer

Languages: فارسی (RTL, default), English (LTR) and کوردی Sorani (RTL). The language
menu sits in the header and footer; the choice is stored in the `pedarsalar_lang`
cookie and can also be forced with `?lang=fa`, `?lang=en` or `?lang=ku`.

No build step and no CDN: the Vazirmatn font is bundled and all icons are inline SVG.

== Live data from the shop ==

The theme calls these public endpoints on the Store URL:

| Data            | Endpoint                                   |
|-----------------|--------------------------------------------|
| Categories      | `/api/catalog/categories?lang=fa|en`       |
| Products        | `/api/catalog/products?pageSize=…&lang=…`  |
| Filters/counts  | `/api/catalog/facets?lang=…`               |
| Home blocks     | `/api/content/home?lang=…`                 |
| Shop settings   | `/api/settings/public`                     |

Behaviour:

* Every response is cached for the "cache lifetime" set in the settings (default
  600 seconds). After that the page fetches fresh data on the next view.
* The last successful response is kept in the `pedarsalar_api_cache` option. If the
  shop is temporarily unreachable, the landing page keeps showing that copy instead
  of going blank.
* Appearance → Pedarsalar → «دریافت هم‌اکنون از فروشگاه» clears the cache, so the next
  page view shows the current catalogue immediately.
* Persian and Kurdish open the Persian storefront (`/fa`); English opens `/en`.

== Installation ==

1. Appearance → Themes → Add New → Upload Theme, choose `pedarsalar-landing.zip`,
   install and activate.
2. The landing page is rendered automatically as the front page (`front-page.php`).
3. Open **Appearance → Pedarsalar** (the top-level «پدرسالار» menu):
   * عمومی و اتصال — store URL, cache lifetime, default language, hero image,
     manual sync.
   * متن‌ها — every string on the page, editable per language. Empty fields fall
     back to the built-in copy.
   * اطلاعات شرکت — legal name, founded year, registration number, national ID,
     field of activity, address, phone, email, Instagram, Telegram, map link.
     Empty fields are simply not printed.
4. Optional: Appearance → Customize → Site Identity to upload your own logo.
5. Optional: Appearance → Menus to replace the default anchor menu.

== Company details ==

The company section and the footer contact block are driven by «اطلاعات شرکت».
Until registration details are entered, the company card shows the website and
store addresses instead of an empty panel.

The E-namad link defaults to the seal used on ps-mart.ir and can be changed with
the `pedarsalar_enamad_url` filter.

== Languages and copy ==

Built-in copy lives in `inc/i18n.php`, one array per language; the settings screen
writes overrides to the `pedarsalar_texts` option. Missing or cleared fields fall
back to the built-in copy.

To add a language:

1. Add it to `pedarsalar_languages()` with its label, direction and locale.
2. Add a matching array to `pedarsalar_translations()`.

The Kurdish Sorani copy is included so the page is complete out of the box; a
native speaker should give it a final read before launch.

== Customization ==

* Brand colors and spacing are CSS variables at the top of `assets/css/main.css`.
* Logo: Appearance → Site Identity, or replace `assets/images/logo.webp`.
* Hero banner: the settings screen, or replace `assets/images/hero-banner.webp`.
* The storefront mark used in the About badge is `assets/images/mark.webp`.

== Accessibility ==

Skip link, visible focus styles, labelled icon buttons, `aria-expanded` on the
mobile menu, reduced-motion support and print styles are included.

== File map ==

pedarsalar/
  style.css                Theme header
  functions.php            Setup, assets, language cookie
  header.php               <head>, header, language switcher
  footer.php               Footer, contact, E-namad, language links
  front-page.php           Landing page composition
  index.php                Fallback for other pages
  screenshot.png           1200 × 900 theme screenshot
  inc/i18n.php             fa / en / ku strings, language helpers, text overrides
  inc/api.php              Shop API client, cache, stale fallback, sync
  inc/helpers.php          URLs, company details, prices, icons
  inc/settings.php         Appearance → Pedarsalar settings screen
  template-parts/          hero, trust, categories, products, company, why,
                           steps, about, cta
  assets/css/main.css      All styles, RTL/LTR, responsive
  assets/js/main.js        Mobile menu, language menu, reveal on scroll
  assets/images/           Logo, banner, mark, fallback product photos
  assets/fonts/            Vazirmatn variable fonts + OFL licence

== Credits ==

* Vazirmatn by Saber Rastikerdar — SIL Open Font License 1.1
  (assets/fonts/OFL.txt).
* Pedarsalar logo, hero banner and product photographs — © Pedarsalar.
* All icons are inline SVG created for this theme.
* Theme code — GNU General Public License v2 or later.

== Changelog ==

= 1.1.0 =
* Categories, products, counts and product images now come from the shop API.
* Added caching with a stale fallback and a manual "sync now" button.
* Added the company section for شرکت پدرسالار آریایی with registration details.
* Added Appearance → Pedarsalar: edit every text in fa/en/ku, company details,
  store URL, cache lifetime, default language and hero image.
* Product cards now show price, old price, discount and stock.
* Category cards show live product counts.
* Live figures in the "why" band (products, categories, items on sale).

= 1.0.0 =
* Initial release.
