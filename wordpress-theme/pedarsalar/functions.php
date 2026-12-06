<?php
/**
 * Pedarsalar Landing theme bootstrap.
 *
 * @package Pedarsalar
 */

defined( 'ABSPATH' ) || exit;

define( 'PS_THEME_VERSION', '1.1.0' );

require get_template_directory() . '/inc/i18n.php';
require get_template_directory() . '/inc/api.php';
require get_template_directory() . '/inc/helpers.php';
require get_template_directory() . '/inc/settings.php';

/**
 * Theme supports, menus and text domain.
 */
function pedarsalar_setup() {
	load_theme_textdomain( 'pedarsalar', get_template_directory() . '/languages' );

	add_theme_support( 'title-tag' );
	add_theme_support( 'post-thumbnails' );
	add_theme_support( 'responsive-embeds' );
	add_theme_support(
		'custom-logo',
		array(
			'height'      => 80,
			'width'       => 400,
			'flex-height' => true,
			'flex-width'  => true,
		)
	);
	add_theme_support(
		'html5',
		array( 'search-form', 'gallery', 'caption', 'style', 'script' )
	);

	register_nav_menus(
		array(
			'primary' => __( 'Primary menu', 'pedarsalar' ),
			'footer'  => __( 'Footer menu', 'pedarsalar' ),
		)
	);
}
add_action( 'after_setup_theme', 'pedarsalar_setup' );

// Fresh data when the theme is (re)activated.
add_action( 'after_switch_theme', 'ps_cache_flush' );

/**
 * Front-end assets.
 */
function pedarsalar_assets() {
	wp_enqueue_style( 'pedarsalar-style', get_stylesheet_uri(), array(), PS_THEME_VERSION );
	wp_enqueue_style(
		'pedarsalar-main',
		get_template_directory_uri() . '/assets/css/main.css',
		array( 'pedarsalar-style' ),
		PS_THEME_VERSION
	);
	wp_enqueue_script(
		'pedarsalar-main',
		get_template_directory_uri() . '/assets/js/main.js',
		array(),
		PS_THEME_VERSION,
		true
	);
}
add_action( 'wp_enqueue_scripts', 'pedarsalar_assets' );

/**
 * Remember the visitor's language choice in a cookie.
 */
function pedarsalar_store_lang_cookie() {
	if ( headers_sent() || ! isset( $_GET['lang'] ) ) {
		return;
	}

	$lang = sanitize_key( wp_unslash( $_GET['lang'] ) );
	if ( ! array_key_exists( $lang, pedarsalar_languages() ) ) {
		return;
	}

	setcookie(
		'pedarsalar_lang',
		$lang,
		array(
			'expires'  => time() + YEAR_IN_SECONDS,
			'path'     => '/',
			'samesite' => 'Lax',
		)
	);
}
add_action( 'init', 'pedarsalar_store_lang_cookie' );

/**
 * A couple of body classes used by the stylesheet.
 *
 * @param string[] $classes Existing classes.
 * @return string[]
 */
function pedarsalar_body_classes( $classes ) {
	$classes[] = 'ps-lang-' . ps_lang();
	$classes[] = 'ps-dir-' . ps_dir();

	return $classes;
}
add_filter( 'body_class', 'pedarsalar_body_classes' );

/**
 * Give the front page a clean document title.
 *
 * @param string $title Default title.
 * @return string
 */
function pedarsalar_document_title( $title ) {
	if ( is_front_page() ) {
		return ps_t( 'site.name' ) . ' — ' . ps_t( 'site.tagline' );
	}

	return $title;
}
add_filter( 'pre_get_document_title', 'pedarsalar_document_title' );
