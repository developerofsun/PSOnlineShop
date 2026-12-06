<?php
/**
 * Site footer.
 *
 * @package Pedarsalar
 */

$ps_languages    = pedarsalar_languages();
$ps_current      = ps_lang();
$ps_socials      = ps_social_links();
$ps_contact      = ps_contact_items();
$ps_categories   = array_slice( ps_categories(), 0, 4 );
$ps_store_url    = ps_store_url();
$ps_products_url = ps_products_url();
?>
<footer class="site-footer" id="contact">
	<div class="container footer-top">
		<div class="footer-brand">
			<a class="footer-logo" href="<?php echo esc_url( home_url( '/' ) ); ?>" aria-label="<?php echo esc_attr( ps_t( 'site.name' ) ); ?>">
				<img src="<?php echo esc_url( ps_asset( 'images/logo.webp' ) ); ?>" alt="<?php echo esc_attr( ps_t( 'site.name' ) ); ?>" width="200" height="40" loading="lazy">
			</a>
			<p class="footer-about"><?php ps_e( 'footer.about' ); ?></p>
			<p class="footer-tagline"><?php ps_e( 'footer.tagline' ); ?></p>

			<?php if ( $ps_socials ) : ?>
				<ul class="social-list">
					<?php foreach ( $ps_socials as $ps_social ) : ?>
						<li>
							<a href="<?php echo esc_url( $ps_social['url'] ); ?>" target="_blank" rel="noopener" aria-label="<?php echo esc_attr( $ps_social['label'] ); ?>">
								<?php echo ps_icon( $ps_social['icon'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
							</a>
						</li>
					<?php endforeach; ?>
				</ul>
			<?php endif; ?>
		</div>

		<nav class="footer-col" aria-label="<?php echo esc_attr( ps_t( 'footer.quick' ) ); ?>">
			<h2 class="footer-title"><?php ps_e( 'footer.quick' ); ?></h2>
			<ul class="footer-links">
				<li><a href="<?php echo esc_url( home_url( '/' ) ); ?>#home"><?php ps_e( 'nav.home' ); ?></a></li>
				<li><a href="<?php echo esc_url( home_url( '/' ) ); ?>#categories"><?php ps_e( 'nav.categories' ); ?></a></li>
				<li><a href="<?php echo esc_url( home_url( '/' ) ); ?>#products"><?php ps_e( 'nav.products' ); ?></a></li>
				<li><a href="<?php echo esc_url( home_url( '/' ) ); ?>#company"><?php ps_e( 'nav.company' ); ?></a></li>
				<li><a href="<?php echo esc_url( home_url( '/' ) ); ?>#about"><?php ps_e( 'nav.about' ); ?></a></li>
				<li><a href="<?php echo esc_url( $ps_store_url ); ?>" target="_blank" rel="noopener"><?php ps_e( 'nav.shop' ); ?></a></li>
			</ul>
		</nav>

		<nav class="footer-col" aria-label="<?php echo esc_attr( ps_t( 'footer.cats' ) ); ?>">
			<h2 class="footer-title"><?php ps_e( 'footer.cats' ); ?></h2>
			<ul class="footer-links">
				<?php foreach ( $ps_categories as $ps_category ) : ?>
					<li>
						<a href="<?php echo esc_url( $ps_category['url'] ); ?>" target="_blank" rel="noopener"><?php echo esc_html( $ps_category['name'] ); ?></a>
					</li>
				<?php endforeach; ?>
				<li><a href="<?php echo esc_url( $ps_products_url ); ?>" target="_blank" rel="noopener"><?php ps_e( 'products.all' ); ?></a></li>
			</ul>
		</nav>

		<div class="footer-col">
			<?php if ( $ps_contact ) : ?>
				<h2 class="footer-title"><?php ps_e( 'footer.contact' ); ?></h2>
				<ul class="footer-contact">
					<?php foreach ( $ps_contact as $ps_item ) : ?>
						<li>
							<?php echo ps_icon( $ps_item['icon'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
							<span>
								<span class="footer-contact-label"><?php echo esc_html( $ps_item['label'] ); ?></span>
								<?php if ( $ps_item['url'] ) : ?>
									<a href="<?php echo esc_url( $ps_item['url'] ); ?>"><?php echo esc_html( $ps_item['value'] ); ?></a>
								<?php else : ?>
									<?php echo esc_html( $ps_item['value'] ); ?>
								<?php endif; ?>
							</span>
						</li>
					<?php endforeach; ?>
				</ul>
			<?php endif; ?>

			<h2 class="footer-title<?php echo $ps_contact ? ' footer-title-lang' : ''; ?>"><?php ps_e( 'footer.lang' ); ?></h2>
			<ul class="footer-langs">
				<?php foreach ( $ps_languages as $ps_code => $ps_language ) : ?>
					<li>
						<a href="<?php echo esc_url( ps_lang_url( $ps_code ) ); ?>" lang="<?php echo esc_attr( $ps_code ); ?>" hreflang="<?php echo esc_attr( $ps_code ); ?>"<?php echo $ps_code === $ps_current ? ' class="is-current" aria-current="true"' : ''; ?>>
							<?php echo esc_html( $ps_language['label'] ); ?>
						</a>
					</li>
				<?php endforeach; ?>
			</ul>
		</div>
	</div>

	<div class="footer-bottom">
		<div class="container footer-bottom-inner">
			<p class="footer-copy"><?php printf( esc_html( ps_t( 'footer.rights' ) ), esc_html( ps_year() ) ); ?></p>
			<div class="footer-meta">
				<a class="footer-enamad" href="<?php echo esc_url( ps_enamad_url() ); ?>" target="_blank" rel="noopener">
					<?php echo ps_icon( 'shield' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
					<span><?php ps_e( 'footer.enamad' ); ?></span>
				</a>
				<a class="footer-site" href="<?php echo esc_url( ps_base_url() ); ?>" target="_blank" rel="noopener"><?php ps_e( 'footer.site' ); ?></a>
			</div>
		</div>
	</div>
</footer>

<?php wp_footer(); ?>
</body>
</html>
