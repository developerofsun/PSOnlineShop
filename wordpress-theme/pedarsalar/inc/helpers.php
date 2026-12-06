<?php
/**
 * URLs, company details and small rendering helpers.
 *
 * Category and product data comes from the shop API (see inc/api.php);
 * this file only builds links and formats what the templates print.
 *
 * @package Pedarsalar
 */

defined( 'ABSPATH' ) || exit;

/**
 * URL of an asset inside the theme.
 *
 * @param string $path Path relative to /assets.
 * @return string
 */
function ps_asset( $path ) {
	return get_template_directory_uri() . '/assets/' . ltrim( $path, '/' );
}

/**
 * Storefront URL in the matching store language.
 *
 * @param string $path Optional path below /fa or /en.
 * @return string
 */
function ps_store_url( $path = '' ) {
	$url = ps_base_url() . '/' . ps_store_lang();

	if ( '' !== $path ) {
		$url .= '/' . ltrim( $path, '/' );
	}

	return $url;
}

/**
 * All products in the store.
 *
 * @return string
 */
function ps_products_url() {
	return ps_store_url( 'products' );
}

/**
 * Current deals in the store.
 *
 * @return string
 */
function ps_deals_url() {
	return ps_products_url() . '?onSale=true';
}

/**
 * A category listing URL.
 *
 * @param string $slug Category slug exactly as the shop returns it.
 * @return string
 */
function ps_category_url( $slug ) {
	return ps_products_url() . '?categories=' . rawurlencode( $slug );
}

/**
 * A product page URL.
 *
 * @param string $slug Product slug exactly as the shop returns it.
 * @return string
 */
function ps_product_url( $slug ) {
	return ps_store_url( 'products/' . rawurlencode( $slug ) );
}

/**
 * Hero image: the one chosen in settings, or the bundled banner.
 *
 * @return string
 */
function ps_hero_image_url() {
	$url = trim( (string) ps_option( 'hero_image', '' ) );

	return $url ? $url : ps_asset( 'images/hero-banner.webp' );
}

/**
 * Company details, filled in under Appearance → Pedarsalar → اطلاعات شرکت.
 *
 * @return array<string, string>
 */
function ps_company() {
	$saved = get_option( 'pedarsalar_company', array() );

	return array(
		'legal_name'      => (string) ( $saved['legal_name'] ?? ps_t( 'company.title' ) ),
		'founded'         => (string) ( $saved['founded'] ?? '' ),
		'registration_no' => (string) ( $saved['registration_no'] ?? '' ),
		'national_id'     => (string) ( $saved['national_id'] ?? '' ),
		'activity'        => (string) ( $saved['activity'] ?? '' ),
		'address'         => (string) ( $saved['address'] ?? '' ),
		'phone'           => (string) ( $saved['phone'] ?? '' ),
		'email'           => (string) ( $saved['email'] ?? '' ),
		'instagram'       => (string) ( $saved['instagram'] ?? '' ),
		'telegram'        => (string) ( $saved['telegram'] ?? '' ),
		'map_url'         => (string) ( $saved['map_url'] ?? '' ),
	);
}

/**
 * Company facts shown in the company section, in display order.
 *
 * @return array<int, array<string, string>>
 */
function ps_company_facts() {
	$company = ps_company();
	$facts   = array(
		array( 'key' => 'founded', 'label' => ps_t( 'company.k.founded' ), 'value' => ps_digits( $company['founded'] ) ),
		array( 'key' => 'registration', 'label' => ps_t( 'company.k.registration' ), 'value' => ps_digits( $company['registration_no'] ) ),
		array( 'key' => 'national_id', 'label' => ps_t( 'company.k.nationalId' ), 'value' => ps_digits( $company['national_id'] ) ),
		array( 'key' => 'activity', 'label' => ps_t( 'company.k.activity' ), 'value' => $company['activity'] ),
	);

	return array_filter(
		$facts,
		static function ( $fact ) {
			return '' !== trim( (string) $fact['value'] );
		}
	);
}

/**
 * Social profiles that have been filled in.
 *
 * @return array<int, array<string, string>>
 */
function ps_social_links() {
	$company  = ps_company();
	$networks = array(
		'instagram' => array(
			'icon'  => 'instagram',
			'label' => ps_t( 'contact.instagram' ),
			'base'  => 'https://instagram.com/',
		),
		'telegram'  => array(
			'icon'  => 'telegram',
			'label' => ps_t( 'contact.telegram' ),
			'base'  => 'https://t.me/',
		),
	);

	$links = array();

	foreach ( $networks as $key => $network ) {
		$value = trim( $company[ $key ] );

		if ( '' === $value ) {
			continue;
		}

		if ( ! preg_match( '#^https?://#i', $value ) ) {
			$value = $network['base'] . ltrim( $value, '@' );
		}

		$links[] = array(
			'icon'  => $network['icon'],
			'label' => $network['label'],
			'url'   => $value,
		);
	}

	return $links;
}

/**
 * Contact rows that have been filled in.
 *
 * @return array<int, array<string, string>>
 */
function ps_contact_items() {
	$company = ps_company();
	$items   = array();

	if ( '' !== trim( $company['phone'] ) ) {
		$items[] = array(
			'icon'  => 'phone',
			'label' => ps_t( 'contact.phone' ),
			'value' => ps_digits( $company['phone'] ),
			'url'   => 'tel:' . preg_replace( '/[^0-9+]/', '', $company['phone'] ),
		);
	}

	if ( '' !== trim( $company['email'] ) ) {
		$items[] = array(
			'icon'  => 'mail',
			'label' => ps_t( 'contact.email' ),
			'value' => $company['email'],
			'url'   => 'mailto:' . $company['email'],
		);
	}

	if ( '' !== trim( $company['address'] ) ) {
		$items[] = array(
			'icon'  => 'pin',
			'label' => ps_t( 'contact.address' ),
			'value' => $company['address'],
			'url'   => $company['map_url'],
		);
	}

	return $items;
}

/**
 * Format an amount the way the shop does: "۱٬۸۹۹٬۰۰۰ تومان".
 *
 * @param int $amount Amount in Toman.
 * @return string
 */
function ps_price( $amount ) {
	$formatted = number_format( (int) $amount, 0, '.', '٬' );

	return ps_digits( $formatted ) . ' ' . ps_t( 'common.currency' );
}

/**
 * Convert Latin digits to Persian digits on the Persian page.
 *
 * @param string $text Text to convert.
 * @return string
 */
function ps_digits( $text ) {
	$text = (string) $text;

	if ( 'fa' !== ps_lang() ) {
		return $text;
	}

	return strtr(
		$text,
		array(
			'0' => '۰',
			'1' => '۱',
			'2' => '۲',
			'3' => '۳',
			'4' => '۴',
			'5' => '۵',
			'6' => '۶',
			'7' => '۷',
			'8' => '۸',
			'9' => '۹',
			',' => '٬',
		)
	);
}

/**
 * Current year, localised for the footer.
 *
 * @return string
 */
function ps_year() {
	return ps_digits( wp_date( 'Y' ) );
}

/**
 * Link to the E-namad trust seal shown on the storefront.
 *
 * @return string
 */
function ps_enamad_url() {
	return (string) apply_filters(
		'pedarsalar_enamad_url',
		'https://trustseal.enamad.ir/?id=8011316&Code=oOVNcMKNhaavBZd9HRWdVxesI6qu14jj'
	);
}

/**
 * Inline SVG icons.
 *
 * @param string $name  Icon name.
 * @param string $class Extra CSS class.
 * @return string
 */
function ps_icon( $name, $class = '' ) {
	$paths = array(
		'basket'    => '<path d="M4 10h16l-2 9H6l-2-9Z"/><path d="m8.5 10 3-6M15.5 10l-3-6"/><path d="M9.5 13.5v2M14.5 13.5v2"/>',
		'apple'     => '<path d="M12 8c-2.8-2-6-.5-6 3.5 0 3.6 2.8 7.5 6 7.5s6-3.9 6-7.5c0-4-3.2-5.5-6-3.5Z"/><path d="M12 8c0-2 1-3.2 2.5-4"/><path d="M12 8c0-1.2-.8-2.6-2-3.2"/>',
		'candy'     => '<path d="M8.5 8.5 5 5v14l3.5-3.5h7L19 19V5l-3.5 3.5h-7Z"/><circle cx="12" cy="12" r="2.5"/>',
		'spray'     => '<path d="M9 9h6v11H9z"/><path d="M10 9V6h4v3"/><path d="M16 5.5h3M16 8.5h3M16 11.5h3"/><path d="M11 13.5h2"/>',
		'milk'      => '<path d="M9 3h6v3l2 3v11H7V9l2-3V3Z"/><path d="M7 12h10"/>',
		'bread'     => '<path d="M5 12c0-3.9 3.1-6 7-6s7 2.1 7 6v7H5v-7Z"/><path d="M9 9.5v2M12 8.5v2M15 9.5v2"/>',
		'fish'      => '<path d="M3 12c4-4.5 9-4.5 13 0-4 4.5-9 4.5-13 0Z"/><path d="m16 12 5-3v6l-5-3Z"/><circle cx="7.5" cy="11.3" r=".6" fill="currentColor" stroke="none"/>',
		'bottle'    => '<path d="M10 3h4v4l2 3v9a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1v-9l2-3V3Z"/><path d="M8 13h8"/>',
		'leaf'      => '<path d="M5 19C5 11 11 5 19 5c0 8-6 14-14 14Z"/><path d="M5 19c3-5 7-8 11-10"/>',
		'truck'     => '<path d="M3 6h11v10H3z"/><path d="M14 9h4l3 3v4h-7"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>',
		'shield'    => '<path d="M12 3 5 6v5c0 4.2 3 7.4 7 9 4-1.6 7-4.8 7-9V6l-7-3Z"/><path d="m9 12 2 2 4-4"/>',
		'headset'   => '<path d="M4 13v-1a8 8 0 0 1 16 0v1"/><path d="M4 13h2.5v5H5a1 1 0 0 1-1-1v-4Z"/><path d="M20 13h-2.5v5H19a1 1 0 0 0 1-1v-4Z"/><path d="M17.5 18v.5a3 3 0 0 1-3 3H13"/>',
		'check'     => '<path d="m5 12.5 4.2 4.2L19 7"/>',
		'arrow'     => '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
		'star'      => '<path d="m12 3.5 2.6 5.4 6 .9-4.3 4.2 1 5.9-5.3-2.8-5.3 2.8 1-5.9L3.4 9.8l6-.9L12 3.5Z" fill="currentColor" stroke="none"/>',
		'spark'     => '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/>',
		'globe'     => '<circle cx="12" cy="12" r="9"/><path d="M3.5 12h17"/><path d="M12 3c3.2 3.2 3.2 14.8 0 18-3.2-3.2-3.2-14.8 0-18Z"/>',
		'menu'      => '<path d="M4 7h16M4 12h16M4 17h16"/>',
		'close'     => '<path d="M6 6l12 12M18 6 6 18"/>',
		'cart'      => '<circle cx="9.5" cy="19.5" r="1.4"/><circle cx="17.5" cy="19.5" r="1.4"/><path d="M3 4h2.2l2.4 11h9.9L20 7.5H6"/>',
		'instagram' => '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".9" fill="currentColor" stroke="none"/>',
		'telegram'  => '<path d="M21 4 3 11.5l5.4 2 2.1 5.5 3-4 4.5 3L21 4Z"/><path d="m8.4 13.5 12.6-9.5"/>',
		'mail'      => '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7.5 8 5.5 8-5.5"/>',
		'phone'     => '<path d="M6.5 3.5h3l1.8 4.6-2 1.2a12 12 0 0 0 5.4 5.4l1.2-2 4.6 1.8v3a2 2 0 0 1-2 2A17 17 0 0 1 4.5 5.5a2 2 0 0 1 2-2Z"/>',
		'pin'       => '<path d="M12 21s6.5-5.6 6.5-10.5a6.5 6.5 0 1 0-13 0C5.5 15.4 12 21 12 21Z"/><circle cx="12" cy="10.5" r="2.3"/>',
		'clock'     => '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
		'box'       => '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/>',
		'building'  => '<path d="M4 21V6l4-2 4 2 4-2 4 2v15H4Z"/><path d="M4 11h16M8 11v10M12 11v10M16 11v10"/>',
		'tag'       => '<path d="M20 12 12.5 19.5a2 2 0 0 1-2.8 0L3.5 13a2 2 0 0 1 0-2.8L11 3h9v9Z"/><circle cx="15" cy="8" r="1.6"/>',
	);

	if ( ! isset( $paths[ $name ] ) ) {
		return '';
	}

	$class_attr = '' !== $class ? ' ' . esc_attr( $class ) : '';

	if ( 'arrow' === $name ) {
		$class_attr .= ' ps-icon--arrow';
	}

	return '<svg class="ps-icon' . $class_attr . '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' . $paths[ $name ] . '</svg>';
}
