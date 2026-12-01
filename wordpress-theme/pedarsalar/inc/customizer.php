<?php
/**
 * Customizer settings: store link, default language, hero image and contact details.
 *
 * @package Pedarsalar
 */

defined( 'ABSPATH' ) || exit;

/**
 * Register the theme options.
 *
 * @param WP_Customize_Manager $wp_customize Customizer instance.
 */
function pedarsalar_customize_register( $wp_customize ) {
	$wp_customize->add_section(
		'ps_theme',
		array(
			'title'       => __( 'Pedarsalar Settings', 'pedarsalar' ),
			'description' => __( 'Links to ps-mart.ir, the default language and the contact details shown in the footer.', 'pedarsalar' ),
			'priority'    => 30,
		)
	);

	// Store URL.
	$wp_customize->add_setting(
		'ps_site_url',
		array(
			'default'           => 'https://ps-mart.ir',
			'sanitize_callback' => 'esc_url_raw',
		)
	);
	$wp_customize->add_control(
		'ps_site_url',
		array(
			'label'       => __( 'Store URL', 'pedarsalar' ),
			'description' => __( 'Every "visit the store" button points here.', 'pedarsalar' ),
			'section'     => 'ps_theme',
			'type'        => 'url',
		)
	);

	// Default language.
	$wp_customize->add_setting(
		'ps_default_lang',
		array(
			'default'           => 'fa',
			'sanitize_callback' => 'sanitize_key',
		)
	);
	$wp_customize->add_control(
		'ps_default_lang',
		array(
			'label'   => __( 'Default language', 'pedarsalar' ),
			'section' => 'ps_theme',
			'type'    => 'select',
			'choices' => array(
				'fa' => 'فارسی (RTL)',
				'en' => 'English (LTR)',
				'ku' => 'کوردی (RTL)',
			),
		)
	);

	// Hero image.
	$wp_customize->add_setting(
		'ps_hero_image',
		array(
			'default'           => '',
			'sanitize_callback' => 'esc_url_raw',
		)
	);
	$wp_customize->add_control(
		new WP_Customize_Image_Control(
			$wp_customize,
			'ps_hero_image',
			array(
				'label'       => __( 'Hero image', 'pedarsalar' ),
				'description' => __( 'Leave empty to use the bundled banner.', 'pedarsalar' ),
				'section'     => 'ps_theme',
			)
		)
	);

	// Contact details.
	$fields = array(
		'ps_phone'     => __( 'Phone number', 'pedarsalar' ),
		'ps_email'     => __( 'Email address', 'pedarsalar' ),
		'ps_address'   => __( 'Street address', 'pedarsalar' ),
		'ps_instagram' => __( 'Instagram URL or @handle', 'pedarsalar' ),
		'ps_telegram'  => __( 'Telegram URL or @handle', 'pedarsalar' ),
	);

	foreach ( $fields as $id => $label ) {
		$wp_customize->add_setting(
			$id,
			array(
				'default'           => '',
				'sanitize_callback' => 'sanitize_text_field',
			)
		);
		$wp_customize->add_control(
			$id,
			array(
				'label'   => $label,
				'section' => 'ps_theme',
				'type'    => 'text',
			)
		);
	}
}
add_action( 'customize_register', 'pedarsalar_customize_register' );
