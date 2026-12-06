<?php
/**
 * Live data from the storefront API (ps-mart.ir/api/...).
 *
 * Every request is cached in a WordPress transient and mirrored to an option,
 * so the landing page keeps rendering the last good data when the shop is
 * offline. TTL is configurable in Appearance → Pedarsalar.
 *
 * @package Pedarsalar
 */

defined( 'ABSPATH' ) || exit;

/**
 * Read a theme option with a default.
 *
 * @param string $key     Option key without the theme prefix.
 * @param mixed  $default Value when the option is empty.
 * @return mixed
 */
function ps_option( $key, $default = '' ) {
	$value = get_option( 'pedarsalar_' . $key, null );

	if ( null === $value || false === $value || '' === $value ) {
		return $default;
	}

	return $value;
}

/**
 * Base URL of the shop (API and storefront share one host).
 *
 * @return string
 */
function ps_base_url() {
	return untrailingslashit( (string) ps_option( 'store_url', 'https://ps-mart.ir' ) );
}

/**
 * How long fetched data stays fresh, in seconds.
 *
 * @return int
 */
function ps_cache_ttl() {
	$ttl = (int) ps_option( 'cache_ttl', 600 );

	return max( 60, min( DAY_IN_SECONDS, $ttl ) );
}

/**
 * Cache key for one API call.
 *
 * @param string $path  Endpoint below /api.
 * @param array  $query Query arguments.
 * @return string
 */
function ps_api_cache_key( $path, $query = array() ) {
	return 'ps_api_' . md5( $path . '?' . http_build_query( $query ) );
}

/**
 * Fetch JSON from the shop API with caching and a stale fallback.
 *
 * @param string   $path  Endpoint below /api, e.g. "catalog/products".
 * @param array    $query Query arguments; empty values are dropped.
 * @param int|null $ttl   Override the cache lifetime.
 * @return array|mixed Decoded JSON, or the last good copy, or an empty array.
 */
function ps_api_get( $path, $query = array(), $ttl = null ) {
	$query = array_filter(
		$query,
		static function ( $value ) {
			return null !== $value && '' !== $value;
		}
	);

	$key = ps_api_cache_key( $path, $query );

	$fresh = get_transient( $key );
	if ( false !== $fresh ) {
		return $fresh;
	}

	$url = ps_base_url() . '/api/' . ltrim( $path, '/' );
	if ( $query ) {
		$url .= '?' . http_build_query( $query );
	}

	$response = wp_remote_get(
		$url,
		array(
			'timeout'    => 9,
			'user-agent' => 'PedarsalarLanding/' . PS_THEME_VERSION . '; ' . home_url( '/' ),
			'headers'    => array( 'Accept' => 'application/json' ),
		)
	);

	$data = null;

	if ( ! is_wp_error( $response ) && 200 === (int) wp_remote_retrieve_response_code( $response ) ) {
		$body = wp_remote_retrieve_body( $response );
		$data = json_decode( $body, true );

		if ( JSON_ERROR_NONE !== json_last_error() ) {
			$data = null;
		}
	}

	$cache = get_option( 'pedarsalar_api_cache', array() );
	if ( ! is_array( $cache ) ) {
		$cache = array();
	}

	if ( null !== $data ) {
		set_transient( $key, $data, $ttl ?? ps_cache_ttl() );

		$cache[ $key ] = array(
			'time' => time(),
			'data' => $data,
		);
		// Keep the last 30 responses so the option never grows without bounds.
		$cache = array_slice( $cache, -30, 30, true );
		update_option( 'pedarsalar_api_cache', $cache, false );

		return $data;
	}

	if ( isset( $cache[ $key ]['data'] ) ) {
		// Serve the last good copy and retry the shop shortly, so a slow shop
		// never makes every page view wait for a timeout.
		set_transient( $key, $cache[ $key ]['data'], 2 * MINUTE_IN_SECONDS );

		return $cache[ $key ]['data'];
	}

	// Nothing cached yet: remember the failure briefly instead of hammering the shop.
	set_transient( $key, array(), MINUTE_IN_SECONDS );

	return array();
}

/**
 * When the cached copy of an endpoint was fetched.
 *
 * @param string $path  Endpoint below /api.
 * @param array  $query Query arguments.
 * @return int|null Unix timestamp, or null when nothing is cached.
 */
function ps_api_cached_at( $path, $query = array() ) {
	$cache = get_option( 'pedarsalar_api_cache', array() );
	$key   = ps_api_cache_key( $path, $query );

	return isset( $cache[ $key ]['time'] ) ? (int) $cache[ $key ]['time'] : null;
}

/**
 * Drop every cached API response so the next page view fetches fresh data.
 */
function ps_cache_flush() {
	global $wpdb;

	delete_option( 'pedarsalar_api_cache' );

	if ( isset( $wpdb ) ) {
		$wpdb->query( // phpcs:ignore WordPress.DB.DirectDatabaseQuery
			$wpdb->prepare(
				"DELETE FROM {$wpdb->options} WHERE option_name LIKE %s OR option_name LIKE %s",
				$wpdb->esc_like( '_transient_ps_api_' ) . '%',
				$wpdb->esc_like( '_transient_timeout_ps_api_' ) . '%'
			)
		);
	}
}

/**
 * Site-wide settings published by the shop (name, tagline, description).
 *
 * @return array<string, string>
 */
function ps_shop_settings() {
	static $settings = null;

	if ( null !== $settings ) {
		return $settings;
	}

	$data = ps_api_get( 'settings/public', array(), HOUR_IN_SECONDS );
	$settings = is_array( $data ) ? $data : array();

	return $settings;
}

/**
 * A shop setting for the current language, with a translated fallback.
 *
 * @param string $key     Setting key, e.g. "site.name".
 * @param string $default Fallback when the shop does not publish it.
 * @return string
 */
function ps_shop_setting( $key, $default = '' ) {
	$settings = ps_shop_settings();
	$langs    = 'en' === ps_store_lang() ? array( 'en', 'fa' ) : array( 'fa', 'en' );

	foreach ( $langs as $lang ) {
		$value = $settings[ $key . '.' . $lang ] ?? $settings[ $key ] ?? '';
		if ( is_string( $value ) && '' !== trim( $value ) ) {
			return $value;
		}
	}

	return $default;
}

/**
 * Absolute URL for a shop image path.
 *
 * @param string $path Path from the API, usually "/uploads/...".
 * @return string
 */
function ps_image_url( $path ) {
	$path = trim( (string) $path );

	if ( '' === $path ) {
		return '';
	}

	if ( preg_match( '#^https?://#i', $path ) ) {
		return $path;
	}

	return ps_base_url() . '/' . ltrim( $path, '/' );
}

/**
 * Pick an icon for a live category from its name and slug.
 *
 * @param string $name Category name.
 * @param string $slug Category slug.
 * @return string Icon name understood by ps_icon().
 */
function ps_icon_for_category( $name, $slug ) {
	$lower = static function ( $text ) {
		return function_exists( 'mb_strtolower' ) ? mb_strtolower( (string) $text, 'UTF-8' ) : strtolower( (string) $text );
	};

	$haystack = $lower( $name . ' ' . $slug );

	$rules = array(
		'apple'  => array( 'میوه', 'سبزی', 'fruit', 'vegetable', 'produce' ),
		'candy'  => array( 'قند', 'شکر', 'شیرینی', 'sugar', 'sweet', 'candy' ),
		'spray'  => array( 'شوینده', 'بهداشتی', 'clean', 'detergent', 'hygiene' ),
		'milk'   => array( 'لبنیات', 'تخم', 'شیر', 'dairy', 'milk', 'egg' ),
		'bread'  => array( 'نان', 'غلات', 'برنج', 'bread', 'grain', 'rice', 'bakery' ),
		'fish'   => array( 'پروتئین', 'گوشت', 'مرغ', 'protein', 'meat', 'poultry', 'fish' ),
		'bottle' => array( 'نوشیدنی', 'آبمیوه', 'drink', 'beverage', 'juice', 'water' ),
		'box'    => array( 'کنسرو', 'خشک', 'canned', 'packaged', 'pantry' ),
		'basket' => array( 'خوراکی', 'غذا', 'grocery', 'food', 'snack' ),
	);

	foreach ( $rules as $icon => $needles ) {
		foreach ( $needles as $needle ) {
			if ( false !== strpos( $haystack, $lower( $needle ) ) ) {
				return $icon;
			}
		}
	}

	return 'basket';
}

/**
 * Live categories from the shop, in the visitor's language.
 *
 * @return array<int, array<string, mixed>>
 */
function ps_categories() {
	$rows = ps_api_get( 'catalog/categories', array( 'lang' => ps_store_lang() ) );

	if ( ! is_array( $rows ) || ! $rows ) {
		return array();
	}

	$categories = array();

	foreach ( $rows as $row ) {
		if ( ! is_array( $row ) || empty( $row['slug'] ) || empty( $row['name'] ) ) {
			continue;
		}

		$categories[] = array(
			'id'    => (int) ( $row['id'] ?? 0 ),
			'name'  => (string) $row['name'],
			'slug'  => (string) $row['slug'],
			'count' => (int) ( $row['productCount'] ?? 0 ),
			'icon'  => ps_icon_for_category( (string) $row['name'], (string) $row['slug'] ),
			'url'   => ps_category_url( (string) $row['slug'] ),
		);
	}

	return $categories;
}

/**
 * Normalise one API product into what the templates need.
 *
 * @param array  $row Product from the shop API.
 * @param string $tag Optional label shown on the card.
 * @return array<string, mixed>|null
 */
function ps_normalize_product( $row, $tag = '' ) {
	if ( ! is_array( $row ) || empty( $row['slug'] ) || empty( $row['name'] ) ) {
		return null;
	}

	$price   = (int) ( $row['price'] ?? 0 );
	$sale    = null !== ( $row['salePrice'] ?? null ) ? (int) $row['salePrice'] : 0;
	$on_sale = $sale > 0 && $price > 0 && $sale < $price;

	return array(
		'id'       => (int) ( $row['id'] ?? 0 ),
		'name'     => (string) $row['name'],
		'slug'     => (string) $row['slug'],
		'image'    => ps_image_url( (string) ( $row['image'] ?? '' ) ),
		'price'    => $price,
		'sale'     => $on_sale ? $sale : 0,
		'discount' => $on_sale ? (int) round( ( 1 - $sale / $price ) * 100 ) : 0,
		'stock'    => (int) ( $row['stock'] ?? 0 ),
		'tag'      => $tag,
		'url'      => ps_product_url( (string) $row['slug'] ),
	);
}

/**
 * Products for the landing page: the shop's curated home blocks first,
 * then the newest catalogue items.
 *
 * @param int $limit How many products to return.
 * @return array<int, array<string, mixed>>
 */
function ps_products( $limit = 4 ) {
	$lang     = ps_store_lang();
	$products = array();
	$home     = ps_api_get( 'content/home', array( 'lang' => $lang ) );

	if ( is_array( $home ) && ! empty( $home['blocks'] ) ) {
		foreach ( $home['blocks'] as $block ) {
			$type = is_array( $block ) ? ( $block['type'] ?? '' ) : '';
			$items = is_array( $block ) ? ( $block['data']['items'] ?? array() ) : array();

			if ( 'products' !== $type || ! is_array( $items ) ) {
				continue;
			}

			$tag = (string) ( $block['data']['title'] ?? '' );

			foreach ( $items as $item ) {
				$product = ps_normalize_product( $item, $tag );
				if ( $product ) {
					$products[] = $product;
				}
				if ( count( $products ) >= $limit ) {
					break 2;
				}
			}
		}
	}

	if ( ! $products ) {
		$result = ps_api_get( 'catalog/products', array( 'pageSize' => $limit, 'lang' => $lang ) );
		$items  = is_array( $result ) ? ( $result['items'] ?? array() ) : array();

		foreach ( $items as $item ) {
			$product = ps_normalize_product( $item );
			if ( $product ) {
				$products[] = $product;
			}
		}
	}

	return array_slice( $products, 0, $limit );
}

/**
 * Counts used by the figures band.
 *
 * @return array<string, int>
 */
function ps_catalog_stats() {
	$facets = ps_api_get( 'catalog/facets', array( 'lang' => ps_store_lang() ) );
	$output = array(
		'products'   => 0,
		'categories' => 0,
		'on_sale'    => 0,
	);

	if ( is_array( $facets ) ) {
		$output['products']   = (int) ( $facets['total'] ?? 0 );
		$output['categories'] = is_array( $facets['categories'] ?? null ) ? count( $facets['categories'] ) : 0;
		$output['on_sale']    = (int) ( $facets['onSaleCount'] ?? 0 );
	}

	return $output;
}
