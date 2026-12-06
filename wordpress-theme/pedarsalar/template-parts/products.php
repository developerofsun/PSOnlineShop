<?php
/**
 * Today's picks: live products from the shop, with prices and discounts.
 *
 * @package Pedarsalar
 */

$ps_products = ps_products( 4 );
$ps_all_url  = ps_products_url();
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

		<?php if ( ! $ps_products ) : ?>
			<p class="empty-state reveal"><?php ps_e( 'products.empty' ); ?></p>
		<?php else : ?>
			<div class="product-grid">
				<?php foreach ( $ps_products as $ps_index => $ps_product ) : ?>
					<article class="product-card reveal" style="--i:<?php echo esc_attr( $ps_index ); ?>">
						<a class="product-media" href="<?php echo esc_url( $ps_product['url'] ); ?>" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true">
							<?php if ( $ps_product['image'] ) : ?>
								<img src="<?php echo esc_url( $ps_product['image'] ); ?>" alt="" width="600" height="600" loading="lazy">
							<?php else : ?>
								<img src="<?php echo esc_url( ps_asset( 'images/mark.webp' ) ); ?>" alt="" width="240" height="160" loading="lazy" class="product-placeholder">
							<?php endif; ?>

							<?php if ( $ps_product['discount'] > 0 ) : ?>
								<span class="product-badge product-badge--sale" aria-label="<?php echo esc_attr( ps_t( 'products.discount' ) ); ?>">
									<?php echo esc_html( ps_digits( $ps_product['discount'] ) . '٪' ); ?>
								</span>
							<?php endif; ?>

							<?php if ( $ps_product['stock'] <= 0 ) : ?>
								<span class="product-badge product-badge--out"><?php ps_e( 'products.outOfStock' ); ?></span>
							<?php endif; ?>
						</a>

						<div class="product-body">
							<?php if ( '' !== $ps_product['tag'] ) : ?>
								<span class="product-tag"><?php echo esc_html( $ps_product['tag'] ); ?></span>
							<?php endif; ?>

							<h3 class="product-name">
								<a href="<?php echo esc_url( $ps_product['url'] ); ?>" target="_blank" rel="noopener"><?php echo esc_html( $ps_product['name'] ); ?></a>
							</h3>

							<p class="product-price">
								<?php if ( $ps_product['sale'] > 0 ) : ?>
									<span class="price"><?php echo esc_html( ps_price( $ps_product['sale'] ) ); ?></span>
									<span class="price-old"><?php echo esc_html( ps_price( $ps_product['price'] ) ); ?></span>
								<?php elseif ( $ps_product['price'] > 0 ) : ?>
									<span class="price"><?php echo esc_html( ps_price( $ps_product['price'] ) ); ?></span>
								<?php endif; ?>
							</p>

							<a class="product-link" href="<?php echo esc_url( $ps_product['url'] ); ?>" target="_blank" rel="noopener">
								<?php ps_e( 'products.view' ); ?>
								<?php echo ps_icon( 'arrow' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
							</a>
						</div>
					</article>
				<?php endforeach; ?>
			</div>
		<?php endif; ?>
	</div>
</section>
