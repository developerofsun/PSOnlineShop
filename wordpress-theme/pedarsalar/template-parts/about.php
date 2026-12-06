<?php
/**
 * About section with a product collage.
 *
 * @package Pedarsalar
 */

$ps_products = ps_products( 4 );
$ps_store    = ps_store_url();
?>
<section class="section about" id="about">
	<div class="container about-grid">
		<div class="about-visual reveal">
			<span class="about-blob" aria-hidden="true"></span>
			<div class="about-collage">
				<?php if ( $ps_products ) : ?>
					<?php foreach ( $ps_products as $ps_product ) : ?>
						<a class="about-tile" href="<?php echo esc_url( $ps_product['url'] ); ?>" target="_blank" rel="noopener">
							<img src="<?php echo esc_url( $ps_product['image'] ); ?>" alt="<?php echo esc_attr( $ps_product['name'] ); ?>" width="600" height="600" loading="lazy">
						</a>
					<?php endforeach; ?>
				<?php else : ?>
					<?php foreach ( array( 'product-rice.webp', 'product-oil.webp', 'product-sugar.webp', 'product-shampoo.webp' ) as $ps_fallback ) : ?>
						<a class="about-tile" href="<?php echo esc_url( $ps_store ); ?>" target="_blank" rel="noopener">
							<img src="<?php echo esc_url( ps_asset( 'images/' . $ps_fallback ) ); ?>" alt="" width="600" height="600" loading="lazy">
						</a>
					<?php endforeach; ?>
				<?php endif; ?>
			</div>
			<div class="about-badge">
				<img src="<?php echo esc_url( ps_asset( 'images/mark.webp' ) ); ?>" alt="" width="56" height="38" loading="lazy">
				<span><?php ps_e( 'footer.tagline' ); ?></span>
			</div>
		</div>

		<div class="about-copy reveal">
			<span class="eyebrow eyebrow--soft"><?php echo ps_icon( 'leaf' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?><?php ps_e( 'nav.about' ); ?></span>
			<h2 class="section-title"><?php ps_e( 'about.title' ); ?></h2>
			<p class="about-lead"><?php ps_e( 'about.lead' ); ?></p>
			<p class="about-text"><?php ps_e( 'about.text' ); ?></p>

			<ul class="check-list">
				<li><?php echo ps_icon( 'check' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?><span><?php ps_e( 'about.li1' ); ?></span></li>
				<li><?php echo ps_icon( 'check' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?><span><?php ps_e( 'about.li2' ); ?></span></li>
				<li><?php echo ps_icon( 'check' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?><span><?php ps_e( 'about.li3' ); ?></span></li>
			</ul>

			<a class="btn btn-primary" href="<?php echo esc_url( $ps_store ); ?>" target="_blank" rel="noopener">
				<?php ps_e( 'about.cta' ); ?>
				<?php echo ps_icon( 'arrow' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			</a>
		</div>
	</div>
</section>
