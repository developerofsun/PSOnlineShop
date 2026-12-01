<?php
/**
 * Today's picks: four real products from the store.
 *
 * @package Pedarsalar
 */

$ps_products  = ps_products();
$ps_all_url   = ps_products_url();
$ps_deals_url = ps_deals_url();
?>
<section class="section products" id="products">
	<div class="container">
		<div class="section-head reveal">
			<div class="section-head-copy">
				<span class="eyebrow eyebrow--soft"><?php echo ps_icon( 'star' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?><?php ps_e( 'nav.products' ); ?></span>
				<h2 class="section-title"><?php ps_e( 'products.title' ); ?></h2>
				<p class="section-sub"><?php ps_e( 'products.sub' ); ?></p>
			</div>
			<a class="link-arrow" href="<?php echo esc_url( $ps_all_url ); ?>" target="_blank" rel="noopener">
				<?php ps_e( 'products.all' ); ?>
				<?php echo ps_icon( 'arrow' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			</a>
		</div>

		<div class="product-grid">
			<?php foreach ( $ps_products as $ps_index => $ps_product ) : ?>
				<article class="product-card reveal" style="--i:<?php echo esc_attr( $ps_index ); ?>">
					<a class="product-media" href="<?php echo esc_url( $ps_product['url'] ); ?>" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true">
						<img src="<?php echo esc_url( $ps_product['image'] ); ?>" alt="" width="600" height="600" loading="lazy">
					</a>
					<div class="product-body">
						<span class="product-tag"><?php echo esc_html( $ps_product['tag'] ); ?></span>
						<h3 class="product-name">
							<a href="<?php echo esc_url( $ps_product['url'] ); ?>" target="_blank" rel="noopener"><?php echo esc_html( $ps_product['name'] ); ?></a>
						</h3>
						<a class="product-link" href="<?php echo esc_url( $ps_product['url'] ); ?>" target="_blank" rel="noopener">
							<?php ps_e( 'products.view' ); ?>
							<?php echo ps_icon( 'arrow' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
						</a>
					</div>
				</article>
			<?php endforeach; ?>
		</div>
	</div>
</section>
