<?php
/**
 * Dependency-free translations for the landing page.
 *
 * Three languages ship with the theme:
 *   fa — Persian (default, RTL)
 *   en — English (LTR)
 *   ku — Kurdish Sorani (RTL)
 *
 * The visitor's choice is carried by ?lang=xx and remembered in a cookie,
 * so the theme works on any WordPress install without Polylang or WPML.
 *
 * @package Pedarsalar
 */

defined( 'ABSPATH' ) || exit;

/**
 * Language metadata.
 *
 * @return array<string, array<string, string>>
 */
function pedarsalar_languages() {
	return array(
		'fa' => array(
			'label'  => 'فارسی',
			'short'  => 'FA',
			'dir'    => 'rtl',
			'locale' => 'fa-IR',
		),
		'en' => array(
			'label'  => 'English',
			'short'  => 'EN',
			'dir'    => 'ltr',
			'locale' => 'en-US',
		),
		'ku' => array(
			'label'  => 'کوردی',
			'short'  => 'KU',
			'dir'    => 'rtl',
			'locale' => 'ckb',
		),
	);
}

/**
 * The current language code.
 *
 * Priority: ?lang= → cookie → Customizer default → Persian.
 *
 * @return string
 */
function ps_lang() {
	static $lang = null;

	if ( null !== $lang ) {
		return $lang;
	}

	$available = array_keys( pedarsalar_languages() );

	if ( isset( $_GET['lang'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$requested = sanitize_key( wp_unslash( $_GET['lang'] ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		if ( in_array( $requested, $available, true ) ) {
			return $lang = $requested;
		}
	}

	if ( isset( $_COOKIE['pedarsalar_lang'] ) ) {
		$cookie = sanitize_key( wp_unslash( $_COOKIE['pedarsalar_lang'] ) );
		if ( in_array( $cookie, $available, true ) ) {
			return $lang = $cookie;
		}
	}

	$default = sanitize_key( (string) ps_option( 'default_lang', 'fa' ) );
	if ( in_array( $default, $available, true ) ) {
		return $lang = $default;
	}

	return $lang = 'fa';
}

/**
 * Text direction of the current language.
 *
 * @return string
 */
function ps_dir() {
	$languages = pedarsalar_languages();

	return isset( $languages[ ps_lang() ]['dir'] ) ? $languages[ ps_lang() ]['dir'] : 'rtl';
}

/**
 * HTML lang attribute (BCP 47-ish) of the current language.
 *
 * @return string
 */
function ps_html_lang() {
	$languages = pedarsalar_languages();

	return isset( $languages[ ps_lang() ]['locale'] ) ? $languages[ ps_lang() ]['locale'] : 'fa-IR';
}

/**
 * The language the storefront itself should be opened in.
 * The shop currently supports Persian and English; Kurdish visitors get Persian.
 *
 * @return string
 */
function ps_store_lang() {
	return 'en' === ps_lang() ? 'en' : 'fa';
}

/**
 * Translate a key into the current language, falling back to Persian.
 *
 * @param string $key Translation key.
 * @return string
 */
function ps_t( $key ) {
	static $all      = null;
	static $overrides = null;

	if ( null === $all ) {
		$all = pedarsalar_translations();
	}

	if ( null === $overrides ) {
		$overrides = get_option( 'pedarsalar_texts', array() );
		$overrides = is_array( $overrides ) ? $overrides : array();
	}

	$lang = ps_lang();

	if ( isset( $overrides[ $lang ][ $key ] ) && '' !== trim( (string) $overrides[ $lang ][ $key ] ) ) {
		return (string) $overrides[ $lang ][ $key ];
	}

	if ( isset( $all[ $lang ][ $key ] ) && '' !== $all[ $lang ][ $key ] ) {
		return $all[ $lang ][ $key ];
	}

	if ( isset( $all['fa'][ $key ] ) ) {
		return $all['fa'][ $key ];
	}

	return $key;
}

/**
 * Echo a translated key, escaped.
 *
 * @param string $key Translation key.
 */
function ps_e( $key ) {
	echo esc_html( ps_t( $key ) );
}

/**
 * URL of the current page in another language.
 *
 * @param string $code Language code.
 * @return string
 */
function ps_lang_url( $code ) {
	$base = is_front_page() ? home_url( '/' ) : get_permalink();
	if ( ! $base ) {
		$base = home_url( '/' );
	}

	return add_query_arg( 'lang', $code, $base );
}

/**
 * All strings, per language.
 *
 * @return array<string, array<string, string>>
 */
function pedarsalar_translations() {
	return array(
		'fa' => array(
			// Site.
			'site.name'        => 'پدرسالار',
			'site.tagline'     => 'حس یک خرید خوب',
			'site.description' => 'پدرسالار، سوپرمارکت آنلاین؛ میوه و سبزی تازه، خواروبار روزمره و ارسال سریع تا درِ خانه.',
			'common.currency'  => 'تومان',

			// Navigation.
			'nav.menu'       => 'منو',
			'nav.home'       => 'خانه',
			'nav.categories' => 'دسته‌بندی‌ها',
			'nav.products'   => 'پیشنهاد امروز',
			'nav.why'        => 'چرا پدرسالار؟',
			'nav.steps'      => 'نحوه خرید',
			'nav.about'      => 'درباره ما',
			'nav.contact'    => 'تماس',
			'nav.company'    => 'شرکت',
			'nav.shop'       => 'ورود به فروشگاه',

			// Accessibility.
			'a11y.skip'      => 'رفتن به محتوای اصلی',
			'a11y.menuOpen'  => 'باز کردن منو',
			'a11y.menuClose' => 'بستن منو',
			'a11y.lang'      => 'تغییر زبان',
			'a11y.external'  => 'باز شدن در پنجره جدید',
			'a11y.main'      => 'محتوای اصلی',
			'lang.label'     => 'زبان',

			// Hero.
			'hero.badge'     => 'سوپرمارکت آنلاین پدرسالار',
			'hero.title1'    => 'حس یک',
			'hero.title2'    => 'خرید خوب.',
			'hero.sub'       => 'میوه و سبزی تازه، خواروبار روزمره و همه‌ی نیازهای خانه؛ با ارسال سریع و پرداخت امن، مستقیم تا درِ خانه.',
			'hero.cta'       => 'شروع خرید از فروشگاه',
			'hero.cta2'      => 'مشاهده دسته‌بندی‌ها',
			'hero.note'      => 'بدون صف، بدون رفت‌وآمد؛ خرید از هر جا، در هر ساعت.',
			'hero.trust1'    => 'ارسال سریع',
			'hero.trust2'    => 'پرداخت امن',
			'hero.trust3'    => 'تازگی تضمینی',
			'hero.imageAlt'  => 'سبد خرید پر از خریدهای تازه و بسته‌بندی‌شده — پدرسالار',
			'hero.float1'    => 'ارسال تا درِ خانه',
			'hero.float2'    => 'تازگی تضمینی',

			// Trust strip.
			'trust.delivery.t' => 'ارسال سریع و به‌موقع',
			'trust.delivery.d' => 'سفارش شما در کوتاه‌ترین زمان ممکن به دستتان می‌رسد.',
			'trust.payment.t'  => 'پرداخت امن',
			'trust.payment.d'  => 'پرداخت آنلاین از طریق درگاه‌های معتبر و امن.',
			'trust.fresh.t'    => 'تازگی و کیفیت',
			'trust.fresh.d'    => 'میوه و سبزی تازه، انتخاب‌شده برای سفره‌ی خانه‌ی شما.',
			'trust.support.t'  => 'پشتیبانی همیشگی',
			'trust.support.d'  => 'در تمام مراحل خرید، پاسخگوی سوال‌های شما هستیم.',

			// Categories.
			'cat.title'     => 'دسته‌بندی‌ها',
			'cat.sub'       => 'هر چیزی که برای خانه لازم دارید، در یک‌جا.',
			'cat.all'       => 'مشاهده همه دسته‌بندی‌ها',
			'cat.browse'    => 'مشاهده محصولات',
			'cat.groceries' => 'خوراکی‌ها',
			'cat.fruit'     => 'میوه و سبزیجات',
			'cat.sweets'    => 'قند، شکر و شیرینی‌جات',
			'cat.cleaning'  => 'شوینده',
			'cat.dairy'     => 'لبنیات و تخم‌مرغ',
			'cat.bread'     => 'نان و غلات',
			'cat.protein'   => 'پروتئین',
			'cat.drinks'    => 'نوشیدنی',

			// Products.
			'products.title' => 'پیشنهاد امروز',
			'products.sub'   => 'منتخبی از کالاهای پرفروش فروشگاه پدرسالار.',
			'products.view'  => 'مشاهده در فروشگاه',
			'products.all'   => 'مشاهده همه محصولات',
			'products.discount' => 'تخفیف',
			'products.inStock'  => 'موجود',
			'products.outOfStock' => 'ناموجود',
			'products.empty'    => 'در حال حاضر محصولی برای نمایش نیست؛ از فروشگاه دیدن کنید.',
			'cat.count'      => '%s کالا',
			'p.rice'         => 'برنج هزار دستان هندی',
			'p.oil'          => 'روغن خوراکی هایلی',
			'p.sugar'        => 'قند برمک',
			'p.shampoo'      => 'شامپو کلیر ویژه بانوان',

			// Why.
			'why.title' => 'چرا پدرسالار؟',
			'why.sub'   => 'چون خرید روزانه باید ساده، مطمئن و دلچسب باشد.',
			'why.1.t'   => 'خرید ساده و سریع',
			'why.1.d'   => 'محصولات را جستجو کنید، به سبد اضافه کنید و در چند دقیقه سفارش را ثبت کنید.',
			'why.2.t'   => 'قیمت منصفانه و تخفیف روزانه',
			'why.2.d'   => 'پیشنهادهای ویژه و تخفیف‌های روزانه برای خرید هوشمندانه‌تر.',
			'why.3.t'   => 'تحویل به‌موقع',
			'why.3.d'   => 'سفارش‌ها با دقت بسته‌بندی و در زمان وعده‌داده‌شده تحویل می‌شوند.',
			'why.4.t'   => 'پشتیبانی انسانی',
			'why.4.d'   => 'تیم پشتیبانی پدرسالار در تمام مراحل خرید در کنار شماست.',
			'why.cta'   => 'آشنایی با فروشگاه',

			// Stats.
			'stats.l1' => 'محصول فعال در فروشگاه',
			'stats.l2' => 'دسته‌بندی',
			'stats.l3' => 'کالای تخفیف‌دار',

			// Company.
			'company.eyebrow'      => 'معرفی شرکت',
			'company.title'         => 'شرکت پدرسالار آریایی',
			'company.lead'          => 'مجموعه‌ای فعال در حوزهٔ خرده‌فروشی و تأمین کالاهای مصرفی خانوار.',
			'company.text'          => 'شرکت پدرسالار آریایی با هدف ساده‌کردن خرید روزانه شکل گرفته است؛ از تأمین و توزیع کالاهای مصرفی تا ادارهٔ فروشگاه آنلاین پدرسالار. تیم ما تلاش می‌کند کالاهای تازه و باکیفیت، با قیمت منصفانه و در کوتاه‌ترین زمان، به دست خانواده‌های ایرانی برسد.',
			'company.li1'           => 'تأمین و توزیع کالاهای مصرفی روزمره',
			'company.li2'           => 'ادارهٔ فروشگاه آنلاین پدرسالار در ps-mart.ir',
			'company.li3'           => 'خدمات ارسال و تحویل تا درِ مشتری',
			'company.cta'           => 'دیدن فروشگاه',
			'company.more'          => 'مشاهدهٔ اطلاعات ثبتی',
			'company.k.founded'     => 'سال تأسیس',
			'company.k.registration' => 'شمارهٔ ثبت',
			'company.k.nationalId'  => 'شناسهٔ ملی',
			'company.k.activity'    => 'حوزهٔ فعالیت',
			'company.k.hq'          => 'دفتر مرکزی',
			'company.k.website'     => 'وب‌سایت',
			'company.k.store'       => 'فروشگاه آنلاین',

			// Steps.
			'steps.title' => 'خرید در سه قدم',
			'steps.sub'   => 'از انتخاب تا تحویل، فقط چند دقیقه.',
			'steps.1.t'   => 'انتخاب کالا',
			'steps.1.d'   => 'از میان دسته‌بندی‌ها، کالاهای موردنیازتان را پیدا کنید.',
			'steps.2.t'   => 'ثبت سفارش',
			'steps.2.d'   => 'آدرس تحویل را مشخص کنید و پرداخت را به‌صورت امن انجام دهید.',
			'steps.3.t'   => 'تحویل درِ خانه',
			'steps.3.d'   => 'سفارش شما آماده و به آدرس شما ارسال می‌شود.',

			// About.
			'about.title'    => 'درباره پدرسالار',
			'about.lead'     => 'سوپرمارکت آنلاینی که خرید روزانه را ساده می‌کند.',
			'about.text'     => 'پدرسالار با یک هدف ساده راه‌اندازی شده است: خرید روزانه‌ی خانه باید آسان‌تر باشد. از میوه و سبزی تازه و لبنیات تا خواروبار، شوینده و نوشیدنی؛ کافی است سفارش دهید تا بقیه‌اش را ما انجام دهیم.',
			'about.li1'      => 'تنوع کامل کالاهای روزمره',
			'about.li2'      => 'بسته‌بندی و ارسال سریع',
			'about.li3'      => 'پرداخت امن و پشتیبانی پاسخگو',
			'about.cta'      => 'مشاهده فروشگاه',
			'about.imageAlt' => 'کالاهای تازه و پرفروش فروشگاه پدرسالار',

			// Final call to action.
			'cta.title' => 'امروز خریدتان را به پدرسالار بسپارید.',
			'cta.sub'   => 'وارد فروشگاه آنلاین شوید، سبد خریدتان را پر کنید و تحویل را به ما بسپارید.',
			'cta.btn'   => 'ورود به فروشگاه',
			'cta.note'  => 'ps-mart.ir — خرید آنلاین، ساده و مطمئن',

			// Contact.
			'contact.phone'     => 'تلفن',
			'contact.email'     => 'ایمیل',
			'contact.address'   => 'نشانی',
			'contact.instagram' => 'اینستاگرام',
			'contact.telegram'  => 'تلگرام',

			// Footer.
			'footer.about'   => 'پدرسالار؛ سوپرمارکت آنلاین برای خرید ساده‌تر و سریع‌تر.',
			'footer.quick'   => 'دسترسی سریع',
			'footer.cats'    => 'دسته‌بندی‌های محبوب',
			'footer.contact' => 'ارتباط با ما',
			'footer.lang'    => 'زبان',
			'footer.rights'  => '© %s پدرسالار. همه حقوق محفوظ است.',
			'footer.enamad'  => 'نماد اعتماد الکترونیکی',
			'footer.site'    => 'ps-mart.ir',
			'footer.tagline' => 'حس یک خرید خوب',
		),

		'en' => array(
			'site.name'        => 'Pedarsalar',
			'site.tagline'     => 'The feeling of a good purchase',
			'site.description' => 'Pedarsalar is an online supermarket with fresh produce, everyday groceries and fast delivery to your door.',
			'common.currency'  => 'Toman',

			'nav.menu'       => 'Menu',
			'nav.home'       => 'Home',
			'nav.categories' => 'Categories',
			'nav.products'   => "Today's picks",
			'nav.why'        => 'Why Pedarsalar?',
			'nav.steps'      => 'How it works',
			'nav.about'      => 'About us',
			'nav.contact'    => 'Contact',
			'nav.company'    => 'Company',
			'nav.shop'       => 'Visit the store',

			'a11y.skip'      => 'Skip to main content',
			'a11y.menuOpen'  => 'Open menu',
			'a11y.menuClose' => 'Close menu',
			'a11y.lang'      => 'Change language',
			'a11y.external'  => 'Opens in a new window',
			'a11y.main'      => 'Main content',
			'lang.label'     => 'Language',

			'hero.badge'    => 'Pedarsalar online supermarket',
			'hero.title1'   => 'The feeling of a',
			'hero.title2'   => 'good purchase.',
			'hero.sub'      => 'Fresh produce, everyday groceries and everything your home needs — delivered fast, paid securely.',
			'hero.cta'      => 'Start shopping',
			'hero.cta2'     => 'Browse categories',
			'hero.note'     => 'No queues, no traffic — shop from anywhere, any time.',
			'hero.trust1'   => 'Fast delivery',
			'hero.trust2'   => 'Secure payment',
			'hero.trust3'   => 'Freshness guaranteed',
			'hero.imageAlt' => 'A shopping cart filled with fresh, packaged groceries — Pedarsalar',
			'hero.float1'   => 'Delivered to your door',
			'hero.float2'   => 'Freshness guaranteed',

			'trust.delivery.t' => 'Fast, on-time delivery',
			'trust.delivery.d' => 'Your order reaches you in the shortest possible time.',
			'trust.payment.t'  => 'Secure payment',
			'trust.payment.d'  => 'Online payment through trusted, secure gateways.',
			'trust.fresh.t'    => 'Freshness and quality',
			'trust.fresh.d'    => "Fresh produce, picked for your family's table.",
			'trust.support.t'  => 'Always-on support',
			'trust.support.d'  => 'We answer your questions at every step of the way.',

			'cat.title'     => 'Categories',
			'cat.sub'       => 'Everything your home needs, in one place.',
			'cat.all'       => 'See all categories',
			'cat.browse'    => 'Browse products',
			'cat.groceries' => 'Groceries',
			'cat.fruit'     => 'Fruit & vegetables',
			'cat.sweets'    => 'Sugar & sweets',
			'cat.cleaning'  => 'Cleaning',
			'cat.dairy'     => 'Dairy & eggs',
			'cat.bread'     => 'Bread & grains',
			'cat.protein'   => 'Protein',
			'cat.drinks'    => 'Beverages',

			'products.title' => "Today's picks",
			'products.sub'   => "A selection of Pedarsalar's best-selling items.",
			'products.view'  => 'View in store',
			'products.all'   => 'See all products',
			'products.discount' => 'off',
			'products.inStock'  => 'In stock',
			'products.outOfStock' => 'Out of stock',
			'products.empty'    => 'No products to show right now — please visit the store.',
			'cat.count'      => '%s products',
			'p.rice'         => 'Hazar Dastan Indian Rice',
			'p.oil'          => 'Haily Cooking Oil',
			'p.sugar'        => 'Barmak Sugar',
			'p.shampoo'      => 'Clear Shampoo for Women',

			'why.title' => 'Why Pedarsalar?',
			'why.sub'   => 'Because everyday shopping should be simple, safe and enjoyable.',
			'why.1.t'   => 'Simple, fast shopping',
			'why.1.d'   => 'Search for products, add them to your basket and order in minutes.',
			'why.2.t'   => 'Fair prices, daily deals',
			'why.2.d'   => 'Special offers and daily discounts for smarter shopping.',
			'why.3.t'   => 'On-time delivery',
			'why.3.d'   => 'Orders are packed with care and delivered when promised.',
			'why.4.t'   => 'Human support',
			'why.4.d'   => 'The Pedarsalar team is with you at every step of your order.',
			'why.cta'   => 'Explore the store',

			'stats.l1' => 'Active products',
			'stats.l2' => 'Categories',
			'stats.l3' => 'Items on sale',

			// Company.
			'company.eyebrow'      => 'Our company',
			'company.title'         => 'Pedarsalar Ariayi Co.',
			'company.lead'          => 'A company working in retail and the supply of everyday consumer goods.',
			'company.text'          => 'Pedarsalar Ariayi was founded on a simple idea: daily shopping should be easier. From sourcing and distributing everyday goods to running the Pedarsalar online store, we work to bring fresh, quality products to Iranian families at fair prices and in the shortest possible time.',
			'company.li1'           => 'Sourcing and distributing everyday consumer goods',
			'company.li2'           => 'Running the Pedarsalar online store at ps-mart.ir',
			'company.li3'           => 'Delivery and fulfilment to the customer\'s door',
			'company.cta'           => 'Explore the store',
			'company.more'          => 'Registration details',
			'company.k.founded'     => 'Founded',
			'company.k.registration' => 'Registration no.',
			'company.k.nationalId'  => 'National ID',
			'company.k.activity'    => 'Field of activity',
			'company.k.hq'          => 'Head office',
			'company.k.website'     => 'Website',
			'company.k.store'       => 'Online store',

			'steps.title' => 'Shop in three steps',
			'steps.sub'   => 'From picking to delivery, in just a few minutes.',
			'steps.1.t'   => 'Pick your items',
			'steps.1.d'   => 'Find what you need across our categories.',
			'steps.2.t'   => 'Place your order',
			'steps.2.d'   => 'Set your delivery address and pay securely.',
			'steps.3.t'   => 'Delivered to your door',
			'steps.3.d'   => 'We prepare your order and send it to your address.',

			'about.title'    => 'About Pedarsalar',
			'about.lead'     => 'The online supermarket that makes everyday shopping simple.',
			'about.text'     => 'Pedarsalar was built around one simple idea: daily shopping should be easier. From fresh produce and dairy to pantry staples, cleaning supplies and drinks — just place your order and we take care of the rest.',
			'about.li1'      => 'A full range of everyday goods',
			'about.li2'      => 'Careful packing and fast delivery',
			'about.li3'      => 'Secure payment and responsive support',
			'about.cta'      => 'Explore the store',
			'about.imageAlt' => 'Fresh, best-selling items from the Pedarsalar store',

			'cta.title' => "Leave today's shopping to Pedarsalar.",
			'cta.sub'   => 'Head to the online store, fill your basket and leave the delivery to us.',
			'cta.btn'   => 'Visit the store',
			'cta.note'  => 'ps-mart.ir — online shopping, simple and secure',

			'contact.phone'     => 'Phone',
			'contact.email'     => 'Email',
			'contact.address'   => 'Address',
			'contact.instagram' => 'Instagram',
			'contact.telegram'  => 'Telegram',

			'footer.about'   => 'Pedarsalar — the online supermarket for simpler, faster shopping.',
			'footer.quick'   => 'Quick links',
			'footer.cats'    => 'Popular categories',
			'footer.contact' => 'Get in touch',
			'footer.lang'    => 'Language',
			'footer.rights'  => '© %s Pedarsalar. All rights reserved.',
			'footer.enamad'  => 'E-commerce trust seal',
			'footer.site'    => 'ps-mart.ir',
			'footer.tagline' => 'The feeling of a good purchase',
		),

		'ku' => array(
			'site.name'        => 'پەدەرسالار',
			'site.tagline'     => 'هەستی کڕینێکی باش',
			'site.description' => 'پەدەرسالار، سوپەرمارکێتێکی ئۆنلاین؛ میوە و سەوزەی تازە، پێداویستییەکانی ڕۆژانە و گواستنەوەی خێرا تا بەردەرگای ماڵ.',
			'common.currency'  => 'تۆمان',

			'nav.menu'       => 'مێنیو',
			'nav.home'       => 'سەرەتا',
			'nav.categories' => 'پۆلەکان',
			'nav.products'   => 'پێشنیاری ئەمڕۆ',
			'nav.why'        => 'بۆچی پەدەرسالار؟',
			'nav.steps'      => 'چۆنیەتی کڕین',
			'nav.about'      => 'دەربارەی ئێمە',
			'nav.contact'    => 'پەیوەندی',
			'nav.company'    => 'کۆمپانیا',
			'nav.shop'       => 'چوونەژوورەوەی فرۆشگا',

			'a11y.skip'      => 'چوون بۆ ناوەڕۆکی سەرەکی',
			'a11y.menuOpen'  => 'کردنەوەی مێنیو',
			'a11y.menuClose' => 'داخستنی مێنیو',
			'a11y.lang'      => 'گۆڕینی زمان',
			'a11y.external'  => 'لە پەنجەرەیەکی نوێدا دەکرێتەوە',
			'a11y.main'      => 'ناوەڕۆکی سەرەکی',
			'lang.label'     => 'زمان',

			'hero.badge'    => 'سوپەرمارکێتی ئۆنلاینی پەدەرسالار',
			'hero.title1'   => 'هەستی',
			'hero.title2'   => 'کڕینێکی باش.',
			'hero.sub'      => 'میوە و سەوزەی تازە، پێداویستییەکانی ڕۆژانە و هەموو ئەوەی ماڵ پێویستی پێیەتی — بە گواستنەوەی خێرا و پارەدانی پارێزراو، تا بەردەرگای ماڵ.',
			'hero.cta'      => 'دەستپێکردنی کڕین',
			'hero.cta2'     => 'بینینی پۆلەکان',
			'hero.note'     => 'بێ ڕیز، بێ گەڕان — لە هەر شوێنێک و هەر کاتێک بکڕە.',
			'hero.trust1'   => 'گواستنەوەی خێرا',
			'hero.trust2'   => 'پارەدانی پارێزراو',
			'hero.trust3'   => 'تازەیی مسۆگەر',
			'hero.imageAlt' => 'سەبەتەیەکی کڕین پڕ لە کاڵای تازە و پاکەتکراو — پەدەرسالار',
			'hero.float1'   => 'گەیاندن تا بەردەرگا',
			'hero.float2'   => 'تازەیی مسۆگەر',

			'trust.delivery.t' => 'گواستنەوەی خێرا و بەکات',
			'trust.delivery.d' => 'داواکارییەکەت لە کەمترین کاتدا دەگاتە دەستت.',
			'trust.payment.t'  => 'پارەدانی پارێزراو',
			'trust.payment.d'  => 'پارەدانی ئۆنلاین بە دەروازەی متمانەپێکراو و پارێزراو.',
			'trust.fresh.t'    => 'تازەیی و کوالیتی',
			'trust.fresh.d'    => 'میوە و سەوزەی تازە، هەڵبژێردراو بۆ خوانی ماڵی تۆ.',
			'trust.support.t'  => 'پشتگیری هەمیشەیی',
			'trust.support.d'  => 'لە هەموو هەنگاوەکانی کڕیندا وەڵامی پرسیارەکانت دەدەینەوە.',

			'cat.title'     => 'پۆلەکان',
			'cat.sub'       => 'هەرچی بۆ ماڵ پێویستە، لە یەک شوێن.',
			'cat.all'       => 'بینینی هەموو پۆلەکان',
			'cat.browse'    => 'بینینی بەرهەمەکان',
			'cat.groceries' => 'خواردەمەنییەکان',
			'cat.fruit'     => 'میوە و سەوزە',
			'cat.sweets'    => 'شەکر و شیرینی',
			'cat.cleaning'  => 'پاککەرەوە',
			'cat.dairy'     => 'شیرەمەنی و هێلکە',
			'cat.bread'     => 'نان و دانەوێڵە',
			'cat.protein'   => 'پرۆتین',
			'cat.drinks'    => 'خواردنەوە',

			'products.title' => 'پێشنیاری ئەمڕۆ',
			'products.sub'   => 'هەڵبژاردەیەک لە بەرهەمە بەفرۆشەکانی پەدەرسالار.',
			'products.view'  => 'بینین لە فرۆشگا',
			'products.all'   => 'بینینی هەموو بەرهەمەکان',
			'products.discount' => 'داشکاندن',
			'products.inStock'  => 'بەردەستە',
			'products.outOfStock' => 'نەماوە',
			'products.empty'    => 'ئێستا هیچ بەرهەمێک نییە — تکایە سەردانی فرۆشگا بکە.',
			'cat.count'      => '%s بەرهەم',
			'p.rice'         => 'برنجی هەزار دەستانی هیندی',
			'p.oil'          => 'زەیتی خواردنی هایلی',
			'p.sugar'        => 'شەکری بەرمەک',
			'p.shampoo'      => 'شامپۆی کلێر بۆ ژنان',

			'why.title' => 'بۆچی پەدەرسالار؟',
			'why.sub'   => 'چونکە کڕینی ڕۆژانە دەبێت ئاسان و دڵنیا و خۆش بێت.',
			'why.1.t'   => 'کڕینی ئاسان و خێرا',
			'why.1.d'   => 'بەرهەمەکان بگەڕێ، بخە سەبەتە و لە چەند خولەکێکدا داواکاری تۆمار بکە.',
			'why.2.t'   => 'نرخی گونجاو و داشکاندنی ڕۆژانە',
			'why.2.d'   => 'پێشنیاری تایبەت و داشکاندنی ڕۆژانە بۆ کڕینی زیرەکانە.',
			'why.3.t'   => 'گەیاندنی بەکات',
			'why.3.d'   => 'داواکارییەکان بە وردی پاکەت دەکرێن و لە کاتی بەڵێندراو دەگەیێنرێن.',
			'why.4.t'   => 'پشتگیری مرۆیی',
			'why.4.d'   => 'تیمی پشتگیری پەدەرسالار لە هەموو هەنگاوەکانی کڕیندا لەگەڵتدایە.',
			'why.cta'   => 'ناسینی فرۆشگا',

			'stats.l1' => 'بەرهەمی چالاک',
			'stats.l2' => 'پۆل',
			'stats.l3' => 'بەرهەمی داشکاندن',

			// Company.
			'company.eyebrow'      => 'ناساندنی کۆمپانیا',
			'company.title'         => 'کۆمپانیای پەدەرسالاری ئاریایی',
			'company.lead'          => 'کۆمپانیایەک لە بواری فرۆشتنی کاڵا و دابینکردنی پێداویستییەکانی ڕۆژانەی ماڵ.',
			'company.text'          => 'کۆمپانیای پەدەرسالاری ئاریایی بە بیرۆکەیەکی سادە دامەزراوە: کڕینی ڕۆژانە دەبێت ئاسانتر بێت. لە دابینکردن و بڵاوکردنەوەی کاڵا ڕۆژانەکانەوە تا بەڕێوەبردنی فرۆشگای ئۆنلاینی پەدەرسالار، تیمەکەمان هەوڵ دەدات کاڵای تازە و بەکوالیتی بە نرخی گونجاو و لە کەمترین کاتدا بگاتە دەستی خێزانە ئێرانییەکان.',
			'company.li1'           => 'دابینکردن و بڵاوکردنەوەی کاڵای ڕۆژانە',
			'company.li2'           => 'بەڕێوەبردنی فرۆشگای ئۆنلاینی پەدەرسالار لە ps-mart.ir',
			'company.li3'           => 'خزمەتگوزاری ناردن و گەیاندن تا بەردەرگای کڕیار',
			'company.cta'           => 'بینینی فرۆشگا',
			'company.more'          => 'زانیارییەکانی تۆمارکردن',
			'company.k.founded'     => 'ساڵی دامەزراندن',
			'company.k.registration' => 'ژمارەی تۆمار',
			'company.k.nationalId'  => 'ناسنامەی نیشتمانی',
			'company.k.activity'    => 'بواری چالاکی',
			'company.k.hq'          => 'ئۆفیسی سەرەکی',
			'company.k.website'     => 'وێبسایت',
			'company.k.store'       => 'فرۆشگای ئۆنلاین',

			'steps.title' => 'کڕین لە سێ هەنگاو',
			'steps.sub'   => 'لە هەڵبژاردنەوە تا گەیاندن، تەنها چەند خولەک.',
			'steps.1.t'   => 'هەڵبژاردنی کاڵا',
			'steps.1.d'   => 'لە نێوان پۆلەکاندا کاڵاکانی پێویستت بدۆزەرەوە.',
			'steps.2.t'   => 'تۆمارکردنی داواکاری',
			'steps.2.d'   => 'ناونیشانی گەیاندن دیاری بکە و بە شێوەیەکی پارێزراو پارە بدە.',
			'steps.3.t'   => 'گەیاندن بۆ بەردەرگا',
			'steps.3.d'   => 'داواکارییەکەت ئامادە دەکرێت و بۆ ناونیشانت دەنێردرێت.',

			'about.title'    => 'دەربارەی پەدەرسالار',
			'about.lead'     => 'سوپەرمارکێتێکی ئۆنلاین کە کڕینی ڕۆژانە ئاسان دەکات.',
			'about.text'     => 'پەدەرسالار بە بیرۆکەیەکی سادە دامەزراوە: کڕینی ڕۆژانەی ماڵ دەبێت ئاسانتر بێت. لە میوە و سەوزەی تازە و شیرەمەنییەوە تا خواردەمەنی، پاککەرەوە و خواردنەوە؛ تەنها داواکاری بکە، ئەوەی دیکە لە ئێمەیە.',
			'about.li1'      => 'هەمەجۆری تەواوی کاڵاکانی ڕۆژانە',
			'about.li2'      => 'پاکەتکردن و گواستنەوەی خێرا',
			'about.li3'      => 'پارەدانی پارێزراو و پشتگیری وەڵامدەر',
			'about.cta'      => 'بینینی فرۆشگا',
			'about.imageAlt' => 'کاڵا تازە و بەفرۆشەکانی فرۆشگای پەدەرسالار',

			'cta.title' => 'ئەمڕۆ کڕینەکەت بسپێرە بە پەدەرسالار.',
			'cta.sub'   => 'بچۆ فرۆشگای ئۆنلاین، سەبەتەکەت پڕ بکەرەوە و گەیاندنەکە بسپێرە بە ئێمە.',
			'cta.btn'   => 'چوونەژوورەوەی فرۆشگا',
			'cta.note'  => 'ps-mart.ir — کڕینی ئۆنلاین، ئاسان و دڵنیا',

			'contact.phone'     => 'تەلەفۆن',
			'contact.email'     => 'ئیمەیڵ',
			'contact.address'   => 'ناونیشان',
			'contact.instagram' => 'ئینستاگرام',
			'contact.telegram'  => 'تێلێگرام',

			'footer.about'   => 'پەدەرسالار؛ سوپەرمارکێتی ئۆنلاین بۆ کڕینی ئاسانتر و خێراتر.',
			'footer.quick'   => 'دەستگەیشتنی خێرا',
			'footer.cats'    => 'پۆلە بەناوبانگەکان',
			'footer.contact' => 'پەیوەندی بە ئێمەوە',
			'footer.lang'    => 'زمان',
			'footer.rights'  => '© %s پەدەرسالار. هەموو مافەکان پارێزراون.',
			'footer.enamad'  => 'مۆری متمانەی ئەلیکترۆنی',
			'footer.site'    => 'ps-mart.ir',
			'footer.tagline' => 'هەستی کڕینێکی باش',
		),
	);
}
