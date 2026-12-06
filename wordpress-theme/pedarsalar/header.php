<?php
/**
 * Site header.
 *
 * @package Pedarsalar
 */

$ps_languages = pedarsalar_languages();
$ps_current   = ps_lang();
?>
<!doctype html>
<html lang="<?php echo esc_attr( ps_html_lang() ); ?>" dir="<?php echo esc_attr( ps_dir() ); ?>" class="no-js">
<head>
	<meta charset="<?php bloginfo( 'charset' ); ?>">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<meta name="description" content="<?php echo esc_attr( ps_t( 'site.description' ) ); ?>">
	<meta name="theme-color" content="#7cbf43">
	<link rel="profile" href="https://gmpg.org/xfn/11">
	<link rel="preload" href="<?php echo esc_url( ps_asset( 'fonts/vazirmatn-arabic.woff2' ) ); ?>" as="font" type="font/woff2" crossorigin>
	<link rel="preload" href="<?php echo esc_url( ps_asset( 'fonts/vazirmatn-latin.woff2' ) ); ?>" as="font" type="font/woff2" crossorigin>
	<?php foreach ( $ps_languages as $ps_code => $ps_language ) : ?>
		<link rel="alternate" hreflang="<?php echo esc_attr( $ps_code ); ?>" href="<?php echo esc_url( ps_lang_url( $ps_code ) ); ?>">
	<?php endforeach; ?>
	<script>document.documentElement.classList.remove('no-js');document.documentElement.classList.add('js');</script>
	<?php wp_head(); ?>
</head>

<body <?php body_class(); ?>>
<?php wp_body_open(); ?>

<a class="skip-link" href="#main"><?php ps_e( 'a11y.skip' ); ?></a>

<header class="site-header" id="site-header">
	<div class="container header-inner">
		<div class="brand">
			<?php if ( has_custom_logo() ) : ?>
				<?php the_custom_logo(); ?>
			<?php else : ?>
				<a class="brand-link" href="<?php echo esc_url( home_url( '/' ) ); ?>" aria-label="<?php echo esc_attr( ps_t( 'site.name' ) ); ?>">
					<img class="brand-logo" src="<?php echo esc_url( ps_asset( 'images/logo.webp' ) ); ?>" alt="<?php echo esc_attr( ps_t( 'site.name' ) ); ?>" width="200" height="40">
				</a>
			<?php endif; ?>
		</div>

		<nav class="site-nav" id="site-nav" aria-label="<?php echo esc_attr( ps_t( 'nav.menu' ) ); ?>">
			<?php if ( has_nav_menu( 'primary' ) ) : ?>
				<?php
				wp_nav_menu(
					array(
						'theme_location' => 'primary',
						'container'      => false,
						'menu_class'     => 'nav-list',
						'depth'          => 1,
						'fallback_cb'    => false,
					)
				);
				?>
			<?php else : ?>
				<ul class="nav-list">
					<li><a href="<?php echo esc_url( home_url( '/' ) ); ?>#home"><?php ps_e( 'nav.home' ); ?></a></li>
					<li><a href="<?php echo esc_url( home_url( '/' ) ); ?>#categories"><?php ps_e( 'nav.categories' ); ?></a></li>
					<li><a href="<?php echo esc_url( home_url( '/' ) ); ?>#products"><?php ps_e( 'nav.products' ); ?></a></li>
					<li><a href="<?php echo esc_url( home_url( '/' ) ); ?>#company"><?php ps_e( 'nav.company' ); ?></a></li>
					<li><a href="<?php echo esc_url( home_url( '/' ) ); ?>#why"><?php ps_e( 'nav.why' ); ?></a></li>
					<li><a href="<?php echo esc_url( home_url( '/' ) ); ?>#steps"><?php ps_e( 'nav.steps' ); ?></a></li>
					<li><a href="<?php echo esc_url( home_url( '/' ) ); ?>#about"><?php ps_e( 'nav.about' ); ?></a></li>
				</ul>
			<?php endif; ?>
		</nav>

		<div class="header-actions">
			<details class="lang-switch">
				<summary aria-label="<?php echo esc_attr( ps_t( 'a11y.lang' ) ); ?>">
					<?php echo ps_icon( 'globe' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
					<span class="lang-current"><?php echo esc_html( $ps_languages[ $ps_current ]['label'] ); ?></span>
				</summary>
				<ul class="lang-menu">
					<?php foreach ( $ps_languages as $ps_code => $ps_language ) : ?>
						<li>
							<a href="<?php echo esc_url( ps_lang_url( $ps_code ) ); ?>" lang="<?php echo esc_attr( $ps_code ); ?>" hreflang="<?php echo esc_attr( $ps_code ); ?>"<?php echo $ps_code === $ps_current ? ' class="is-current" aria-current="true"' : ''; ?>>
								<span class="lang-code"><?php echo esc_html( $ps_language['short'] ); ?></span>
								<span class="lang-name"><?php echo esc_html( $ps_language['label'] ); ?></span>
							</a>
						</li>
					<?php endforeach; ?>
				</ul>
			</details>

			<a class="btn btn-primary header-cta" href="<?php echo esc_url( ps_store_url() ); ?>" target="_blank" rel="noopener" aria-label="<?php echo esc_attr( ps_t( 'nav.shop' ) ); ?>">
				<?php echo ps_icon( 'cart' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
				<span><?php ps_e( 'nav.shop' ); ?></span>
			</a>

			<button class="nav-toggle" type="button" aria-controls="site-nav" aria-expanded="false" aria-label="<?php echo esc_attr( ps_t( 'a11y.menuOpen' ) ); ?>" data-open-label="<?php echo esc_attr( ps_t( 'a11y.menuOpen' ) ); ?>" data-close-label="<?php echo esc_attr( ps_t( 'a11y.menuClose' ) ); ?>">
				<span class="nav-toggle-open"><?php echo ps_icon( 'menu' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></span>
				<span class="nav-toggle-close"><?php echo ps_icon( 'close' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></span>
			</button>
		</div>
	</div>
</header>
