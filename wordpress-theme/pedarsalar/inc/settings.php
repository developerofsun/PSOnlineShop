<?php
/**
 * Appearance → Pedarsalar: connection, editable texts, company details.
 *
 * Every string on the landing page can be changed here, per language, without
 * touching the templates. Empty fields fall back to the built-in copy.
 *
 * @package Pedarsalar
 */

defined( 'ABSPATH' ) || exit;

/**
 * Option names and their sanitizers.
 */
function pedarsalar_register_settings() {
	register_setting( 'pedarsalar_group', 'pedarsalar_store_url', array( 'sanitize_callback' => 'esc_url_raw', 'default' => 'https://ps-mart.ir' ) );
	register_setting( 'pedarsalar_group', 'pedarsalar_default_lang', array( 'sanitize_callback' => 'sanitize_key', 'default' => 'fa' ) );
	register_setting( 'pedarsalar_group', 'pedarsalar_hero_image', array( 'sanitize_callback' => 'esc_url_raw', 'default' => '' ) );
	register_setting( 'pedarsalar_group', 'pedarsalar_cache_ttl', array( 'sanitize_callback' => 'absint', 'default' => 600 ) );
	register_setting( 'pedarsalar_group', 'pedarsalar_texts', array( 'sanitize_callback' => 'pedarsalar_sanitize_texts', 'default' => array() ) );
	register_setting( 'pedarsalar_group', 'pedarsalar_company', array( 'sanitize_callback' => 'pedarsalar_sanitize_company', 'default' => array() ) );

	// Manual sync: admin.php?page=pedarsalar&ps_sync=1&_wpnonce=...
	if ( isset( $_GET['ps_sync'] ) && current_user_can( 'manage_options' ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		check_admin_referer( 'ps_sync' );
		ps_cache_flush();
		wp_safe_redirect( add_query_arg( array( 'page' => 'pedarsalar', 'ps_synced' => 1 ), admin_url( 'admin.php' ) ) );
		exit;
	}
}
add_action( 'admin_init', 'pedarsalar_register_settings' );

/**
 * Keep only filled-in text overrides, safely sanitised.
 *
 * @param mixed $input Posted value.
 * @return array<string, array<string, string>>
 */
function pedarsalar_sanitize_texts( $input ) {
	$output = array();

	if ( ! is_array( $input ) ) {
		return $output;
	}

	foreach ( array_keys( pedarsalar_languages() ) as $code ) {
		if ( ! isset( $input[ $code ] ) || ! is_array( $input[ $code ] ) ) {
			continue;
		}

		foreach ( $input[ $code ] as $key => $value ) {
			$key   = sanitize_text_field( (string) $key );
			$value = sanitize_textarea_field( (string) $value );

			if ( '' !== trim( $value ) ) {
				$output[ $code ][ $key ] = $value;
			}
		}
	}

	return $output;
}

/**
 * Company details.
 *
 * @param mixed $input Posted value.
 * @return array<string, string>
 */
function pedarsalar_sanitize_company( $input ) {
	$fields = array( 'legal_name', 'founded', 'registration_no', 'national_id', 'activity', 'address', 'phone', 'email', 'instagram', 'telegram', 'map_url' );
	$output = array();

	if ( ! is_array( $input ) ) {
		return $output;
	}

	foreach ( $fields as $field ) {
		$value = $input[ $field ] ?? '';
		$value = ( 'email' === $field ) ? sanitize_email( (string) $value ) : sanitize_text_field( (string) $value );

		if ( '' !== trim( $value ) ) {
			$output[ $field ] = $value;
		}
	}

	return $output;
}

/**
 * Add the settings screen.
 */
function pedarsalar_admin_menu() {
	add_menu_page(
		'پدرسالار',
		'پدرسالار',
		'manage_options',
		'pedarsalar',
		'pedarsalar_render_settings',
		'dashicons-cart',
		58
	);
}
add_action( 'admin_menu', 'pedarsalar_admin_menu' );

/**
 * Text keys grouped by their prefix, for the editor.
 *
 * @return array<string, array<string, string>> Group label => [key => default fa text].
 */
function pedarsalar_text_groups() {
	$labels = array(
		'site'     => 'نام و معرفی سایت',
		'nav'      => 'منوی سایت',
		'hero'     => 'بخش اول (هیرو)',
		'trust'    => 'نوار اعتماد',
		'cat'      => 'دسته‌بندی‌ها',
		'products' => 'محصولات',
		'p'        => 'نام محصولات پشتیبان',
		'why'      => 'چرا پدرسالار',
		'stats'    => 'اعداد و آمار',
		'steps'    => 'مراحل خرید',
		'company'  => 'معرفی شرکت',
		'about'    => 'درباره فروشگاه',
		'cta'      => 'دعوت نهایی',
		'contact'  => 'تماس',
		'footer'   => 'فوتر',
		'a11y'     => 'دسترس‌پذیری',
		'lang'     => 'زبان',
	);

	$fa  = pedarsalar_translations()['fa'];
	$out = array();

	foreach ( $fa as $key => $text ) {
		$prefix = explode( '.', $key )[0];
		$group  = isset( $labels[ $prefix ] ) ? $labels[ $prefix ] : 'سایر';
		$out[ $group ][ $key ] = $text;
	}

	return $out;
}

/**
 * Render the settings screen.
 */
function pedarsalar_render_settings() {
	$languages = pedarsalar_languages();
	$current   = sanitize_key( wp_unslash( $_GET['ps_tab'] ?? 'general' ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
	$lang_tab  = sanitize_key( wp_unslash( $_GET['ps_lang'] ?? 'fa' ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
	$texts     = (array) get_option( 'pedarsalar_texts', array() );
	$company   = (array) get_option( 'pedarsalar_company', array() );
	$texts     = wp_parse_args( $texts, array() );

	if ( ! array_key_exists( $lang_tab, $languages ) ) {
		$lang_tab = 'fa';
	}

	$page_url = admin_url( 'admin.php?page=pedarsalar' );
	$tabs     = array(
		'general' => 'عمومی و اتصال',
		'texts'   => 'متن‌ها',
		'company' => 'اطلاعات شرکت',
	);

	$cached_at = ps_api_cached_at( 'catalog/categories', array( 'lang' => ps_store_lang() ) );
	?>
	<div class="wrap ps-admin">
		<h1>پدرسالار — تنظیمات صفحهٔ اصلی</h1>

		<?php if ( isset( $_GET['ps_synced'] ) ) : // phpcs:ignore WordPress.Security.NonceVerification.Recommended ?>
			<div class="notice notice-success is-dismissible"><p>داده‌ها از فروشگاه دوباره خوانده شد.</p></div>
		<?php endif; ?>

		<div class="ps-status">
			<span>فروشگاه: <code><?php echo esc_html( ps_base_url() ); ?></code></span>
			<span>آخرین دریافت دسته‌بندی‌ها:
				<?php echo $cached_at ? esc_html( sprintf( '%s قبل', human_time_diff( $cached_at ) ) ) : 'هنوز دریافت نشده'; ?>
			</span>
			<span>کش: <?php echo esc_html( (string) ps_cache_ttl() ); ?> ثانیه</span>
		</div>

		<h2 class="nav-tab-wrapper">
			<?php foreach ( $tabs as $slug => $label ) : ?>
				<a class="nav-tab<?php echo $current === $slug ? ' nav-tab-active' : ''; ?>"
					href="<?php echo esc_url( add_query_arg( 'ps_tab', $slug, $page_url ) ); ?>">
					<?php echo esc_html( $label ); ?>
				</a>
			<?php endforeach; ?>
		</h2>

		<form method="post" action="options.php">
			<?php settings_fields( 'pedarsalar_group' ); ?>

			<?php if ( 'general' === $current ) : ?>
				<h2>اتصال به فروشگاه</h2>
				<table class="form-table" role="presentation">
					<tr>
						<th scope="row"><label for="ps-store-url">نشانی فروشگاه</label></th>
						<td>
							<input class="regular-text code" id="ps-store-url" type="url" name="pedarsalar_store_url"
								value="<?php echo esc_attr( (string) ps_option( 'store_url', 'https://ps-mart.ir' ) ); ?>">
							<p class="description">همهٔ لینک‌ها و داده‌ها از همین نشانی خوانده می‌شوند (<code>/api/catalog/...</code>).</p>
						</td>
					</tr>
					<tr>
						<th scope="row"><label for="ps-cache-ttl">مدت اعتبار کش</label></th>
						<td>
							<input id="ps-cache-ttl" type="number" min="60" step="60" name="pedarsalar_cache_ttl"
								value="<?php echo esc_attr( (string) ps_option( 'cache_ttl', 600 ) ); ?>" class="small-text">
							ثانیه
							<p class="description">دسته‌بندی‌ها و محصولات هر این مدت از فروشگاه دوباره خوانده می‌شوند. پیش‌فرض ۶۰۰ (۱۰ دقیقه).</p>
						</td>
					</tr>
					<tr>
						<th scope="row">همگام‌سازی دستی</th>
						<td>
							<a class="button" href="<?php echo esc_url( wp_nonce_url( add_query_arg( 'ps_sync', 1, $page_url ), 'ps_sync' ) ); ?>">
								دریافت هم‌اکنون از فروشگاه
							</a>
							<p class="description">کش را پاک می‌کند؛ صفحهٔ بعدی جدیدترین دسته‌ها و محصولات را نشان می‌دهد.</p>
						</td>
					</tr>
				</table>

				<h2>زبان و ظاهر</h2>
				<table class="form-table" role="presentation">
					<tr>
						<th scope="row"><label for="ps-default-lang">زبان پیش‌فرض</label></th>
						<td>
							<select id="ps-default-lang" name="pedarsalar_default_lang">
								<?php foreach ( $languages as $code => $language ) : ?>
									<option value="<?php echo esc_attr( $code ); ?>" <?php selected( ps_option( 'default_lang', 'fa' ), $code ); ?>>
										<?php echo esc_html( $language['label'] ); ?> (<?php echo 'rtl' === $language['dir'] ? 'راست‌به‌چپ' : 'چپ‌به‌راست'; ?>)
									</option>
								<?php endforeach; ?>
							</select>
						</td>
					</tr>
					<tr>
						<th scope="row"><label for="ps-hero-image">تصویر بخش اول</label></th>
						<td>
							<input class="regular-text code" id="ps-hero-image" type="url" name="pedarsalar_hero_image"
								value="<?php echo esc_attr( (string) ps_option( 'hero_image', '' ) ); ?>">
							<button type="button" class="button" id="ps-hero-pick">انتخاب از رسانه</button>
							<p class="description">خالی بگذارید تا تصویر همراه قالب نمایش داده شود.</p>
						</td>
					</tr>
				</table>

			<?php elseif ( 'texts' === $current ) : ?>
				<p class="description">
					متن دلخواه خود را بنویسید؛ هر فیلدی که خالی بماند، متن پیش‌فرض قالب را نشان می‌دهد.
					برای بازیابی متن پیش‌فرض، فیلد را پاک کنید.
				</p>

				<h2 class="nav-tab-wrapper">
					<?php foreach ( $languages as $code => $language ) : ?>
						<a class="nav-tab<?php echo $lang_tab === $code ? ' nav-tab-active' : ''; ?>"
							href="<?php echo esc_url( add_query_arg( array( 'ps_tab' => 'texts', 'ps_lang' => $code ), $page_url ) ); ?>">
							<?php echo esc_html( $language['label'] ); ?>
						</a>
					<?php endforeach; ?>
				</h2>

				<?php foreach ( pedarsalar_text_groups() as $group => $keys ) : ?>
					<details class="ps-group" open>
						<summary><strong><?php echo esc_html( $group ); ?></strong> <span class="ps-count">(<?php echo count( $keys ); ?>)</span></summary>
						<table class="form-table ps-table" role="presentation">
							<?php foreach ( $keys as $key => $default ) : ?>
								<?php
								$saved = $texts[ $lang_tab ][ $key ] ?? '';
								$name  = 'pedarsalar_texts[' . $lang_tab . '][' . $key . ']';
								?>
								<tr>
									<th scope="row">
										<label for="ps-<?php echo esc_attr( $lang_tab . '-' . sanitize_title( $key ) ); ?>">
											<?php echo esc_html( $key ); ?>
										</label>
									</th>
									<td>
										<textarea
											id="ps-<?php echo esc_attr( $lang_tab . '-' . sanitize_title( $key ) ); ?>"
											name="<?php echo esc_attr( $name ); ?>"
											rows="2" class="large-text"
											placeholder="<?php echo esc_attr( $default ); ?>"><?php echo esc_textarea( $saved ); ?></textarea>
										<p class="description">پیش‌فرض: <?php echo esc_html( $default ); ?></p>
									</td>
								</tr>
							<?php endforeach; ?>
						</table>
					</details>
				<?php endforeach; ?>

				<?php
				// Keep the other languages untouched when this tab is saved.
				foreach ( $languages as $code => $language ) :
					if ( $code === $lang_tab ) {
						continue;
					}

					foreach ( (array) ( $texts[ $code ] ?? array() ) as $key => $value ) :
						?>
						<input type="hidden" name="pedarsalar_texts[<?php echo esc_attr( $code ); ?>][<?php echo esc_attr( $key ); ?>]" value="<?php echo esc_attr( $value ); ?>">
						<?php
					endforeach;
				endforeach;
				?>

			<?php else : ?>
				<p class="description">این اطلاعات در بخش «معرفی شرکت» و فوتر نمایش داده می‌شود. هر فیلد خالی، پنهان می‌ماند.</p>
				<table class="form-table" role="presentation">
					<?php
					$fields = array(
						'legal_name'      => array( 'نام حقوقی شرکت', 'شرکت پدرسالار آریایی' ),
						'founded'         => array( 'سال تأسیس', 'مثلاً ۱۳۹۵' ),
						'registration_no' => array( 'شمارهٔ ثبت', '' ),
						'national_id'     => array( 'شناسهٔ ملی', '' ),
						'activity'        => array( 'حوزهٔ فعالیت', 'خرده‌فروشی مواد غذایی و کالاهای مصرفی' ),
						'address'         => array( 'نشانی دفتر', '' ),
						'phone'           => array( 'تلفن', '' ),
						'email'           => array( 'ایمیل', '' ),
						'instagram'       => array( 'اینستاگرام (نشانی یا @نام)', '' ),
						'telegram'        => array( 'تلگرام (نشانی یا @نام)', '' ),
						'map_url'         => array( 'لینک نقشه (اختیاری)', '' ),
					);

					foreach ( $fields as $field => $meta ) :
						?>
						<tr>
							<th scope="row"><label for="ps-company-<?php echo esc_attr( $field ); ?>"><?php echo esc_html( $meta[0] ); ?></label></th>
							<td>
								<input class="regular-text" id="ps-company-<?php echo esc_attr( $field ); ?>"
									name="pedarsalar_company[<?php echo esc_attr( $field ); ?>]"
									type="<?php echo 'email' === $field ? 'email' : ( 'map_url' === $field ? 'url' : 'text' ); ?>"
									value="<?php echo esc_attr( $company[ $field ] ?? '' ); ?>"
									placeholder="<?php echo esc_attr( $meta[1] ); ?>">
							</td>
						</tr>
					<?php endforeach; ?>
				</table>
			<?php endif; ?>

			<?php submit_button( 'ذخیرهٔ تنظیمات' ); ?>
		</form>
	</div>

	<style>
		.ps-admin .ps-status { display:flex; flex-wrap:wrap; gap:8px 22px; padding:10px 14px; margin:12px 0 18px;
			background:#fff; border:1px solid #dcdcde; border-radius:6px; font-size:13px; }
		.ps-admin .ps-group { margin:14px 0; border:1px solid #dcdcde; border-radius:8px; background:#fff; }
		.ps-admin .ps-group > summary { padding:10px 14px; cursor:pointer; background:#f6f7f7; border-bottom:1px solid #dcdcde; }
		.ps-admin .ps-group .ps-table { margin:0; padding:0 14px; }
		.ps-admin .ps-group .ps-table th { width:190px; font-weight:600; }
		.ps-admin .ps-group .ps-table textarea { font-family:inherit; }
		.ps-admin .ps-count { color:#646970; }
	</style>
	<script>
		(function () {
			var button = document.getElementById('ps-hero-pick');
			if (!button || !window.wp || !window.wp.media) return;
			button.addEventListener('click', function () {
				var frame = window.wp.media({ title: 'انتخاب تصویر بخش اول', button: { text: 'انتخاب' }, multiple: false });
				frame.on('select', function () {
					var attachment = frame.state().get('selection').first().toJSON();
					document.getElementById('ps-hero-image').value = attachment.url;
				});
				frame.open();
			});
		})();
	</script>
	<?php
}

/**
 * Load the media library on the theme screen.
 *
 * @param string $hook Current admin page.
 */
function pedarsalar_admin_assets( $hook ) {
	if ( 'toplevel_page_pedarsalar' !== $hook ) {
		return;
	}

	wp_enqueue_media();
}
add_action( 'admin_enqueue_scripts', 'pedarsalar_admin_assets' );
