=== Pedarsalar Landing ===
Contributors: pedarsalar
Requires at least: 5.9
Tested up to: 6.7
Requires PHP: 7.4
Stable tag: 1.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html
Tags: one-column, custom-logo, custom-menu, translation-ready, rtl-language-support

A trilingual landing page for the Pedarsalar online supermarket at ps-mart.ir.

== Description ==

A self-contained WordPress landing page for پدرسالار / Pedarsalar, the online
supermarket at https://ps-mart.ir.

The page introduces the store and links straight to it:

* Hero with the brand tagline and two calls to action
* Trust strip: delivery, secure payment, freshness, support
* Eight category cards linked to the real store categories
* Four real products with links to their product pages
* "Why Pedarsalar" band with three key figures
* Three-step "how it works" section
* About section with a product collage
* Final call to action and a footer with store links, E-namad seal and language links

Languages:

* فارسی — Persian, right-to-left (default)
* English — left-to-right
* کوردی — Kurdish Sorani, right-to-left

The language menu sits in the header and footer. The choice is remembered in the
`pedarsalar_lang` cookie; you can also link directly with `?lang=fa`, `?lang=en`
or `?lang=ku`. The page direction and `<html lang>` are set per language.

No build step, no CDN, no external requests: the Vazirmatn font is bundled and
the icons are inline SVG. Works on any WordPress 5.9+ install with PHP 7.4+.

== Installation ==

1. In WordPress go to Appearance → Themes → Add New → Upload Theme, choose
   `pedarsalar-landing.zip`, install and activate it.
2. The theme renders the landing page automatically as the site front page
   (front-page.php). No page has to be created.
3. Go to Appearance → Customize → Pedarsalar Settings and set:
   * Store URL — defaults to https://ps-mart.ir
   * Default language — Persian, English or Kurdish
   * Hero image — leave empty to use the bundled banner
   * Phone, email, address, Instagram, Telegram — optional; the footer contact
     block only appears for the fields you fill in
4. Optional: Appearance → Customize → Site Identity to upload your own logo.
   The bundled Pedarsalar logo is used when no custom logo is set.
5. Optional: Appearance → Menus to replace the default anchor menu. Assign a
   menu to "Primary menu"; the footer menu location is also registered.

== Store links ==

Every store URL is built from the Store URL setting:

* Store home:        {store}/{fa|en}
* Products:          {store}/{fa|en}/products
* Deals:             {store}/{fa|en}/products?onSale=true
* Category listing:  {store}/{fa|en}/products?categories={slug}
* Product page:      {store}/{fa|en}/products/{slug}

Persian and Kurdish open the Persian storefront (`/fa`); English opens `/en`.
The storefront does not have a Kurdish interface yet, so Kurdish visitors are
sent to the Persian store.

The category and product lists live in `inc/helpers.php` — `ps_categories()`
and `ps_products()`. Update the slugs there if the store's catalogue changes.
The default E-namad link can be changed with the `pedarsalar_enamad_url` filter.

== Languages and copy ==

All interface strings are in `inc/i18n.php`, one array per language. Edit the
copy there; missing keys fall back to Persian. To add a language:

1. Add it to `pedarsalar_languages()` with its label, direction and locale.
2. Add a matching array to `pedarsalar_translations()`.

The Kurdish Sorani copy is included so the page is complete out of the box; a
native speaker should give it a final read before launch.

== Customization ==

* Brand colors and spacing are CSS variables at the top of
  `assets/css/main.css` (`--green`, `--orange`, `--cream`, `--radius`, ...).
* Logo: Appearance → Site Identity, or replace `assets/images/logo.webp`.
* Hero banner: the Customizer, or replace `assets/images/hero-banner.webp`.
  The bundled banner is cropped to show the shopping cart; a custom image
  should be roughly landscape (11:10 or wider).
* The storefront mark used in the About badge is `assets/images/mark.webp`.
* Contact and social details are optional Customizer fields; the footer block
  stays hidden until you fill them in.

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
  inc/i18n.php             fa / en / ku strings and language helpers
  inc/helpers.php          Store URLs, categories, products, icons
  inc/customizer.php       Store URL, language, hero image, contact fields
  template-parts/          hero, trust, categories, products, why, steps,
                           about, cta
  assets/css/main.css      All styles, RTL/LTR, responsive
  assets/js/main.js        Mobile menu, language menu, reveal on scroll
  assets/images/           Logo, banner, mark, four product photos
  assets/fonts/            Vazirmatn variable fonts + OFL licence

== Credits ==

* Vazirmatn by Saber Rastikerdar — SIL Open Font License 1.1.
  Licence text: assets/fonts/OFL.txt.
* Pedarsalar logo, hero banner and product photographs — © Pedarsalar.
* All icons are inline SVG created for this theme.
* Theme code — GNU General Public License v2 or later.

== Changelog ==

= 1.0.0 =
* Initial release: trilingual landing page, live store links, Customizer
  options, bundled brand assets and Vazirmatn font.
