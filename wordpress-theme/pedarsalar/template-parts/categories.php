<?php
/**
 * Categories grid: read live from the shop API.
 *
 * @package Pedarsalar
 */

$ps_categories = ps_categories();
$ps_all_url    = ps_products_url();
?>
<section class="section categories" id="categories">
	<div class="container">
		<div class="section-head reveal">
			<div class="section-head-copy">
				<span class="eyebrow eyebrow--soft"><?php echo ps_icon( 'basket' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?><?php ps_e( 'nav.categories' ); ?></span>
				<h2 class="section-title"><?php ps_e( 'cat.title' ); ?></h2>
				<p class="section-sub"><?php ps_e( 'cat.sub' ); ?></p>
			</div>
			<a class="link-arrow" href="<?php echo esc_url( $ps_all_url ); ?>" target="_blank" rel="noopener">
				<?php ps_e( 'cat.all' ); ?>
				<?php echo ps_icon( 'arrow' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			</a>
		</div>

		<?php if ( ! $ps_categories ) : ?>
			<p class="empty-state reveal"><?php ps_e( 'cat.sub' ); ?></p>
		<?php else : ?>
			<div class="cat-grid">
				<?php foreach ( $ps_categories as $ps_index => $ps_category ) : ?>
					<a class="cat-card reveal" href="<?php echo esc_url( $ps_category['url'] ); ?>" target="_blank" rel="noopener" style="--i:<?php echo esc_attr( $ps_index ); ?>">
						<span class="cat-icon cat-icon--<?php echo esc_attr( 0 === $ps_index % 2 ? 'green' : 'orange' ); ?>">
							<?php echo ps_icon( $ps_category['icon'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
						</span>
						<span class="cat-body">
							<span class="cat-name"><?php echo esc_html( $ps_category['name'] ); ?></span>
							<?php if ( $ps_category['count'] > 0 ) : ?>
								<span class="cat-meta"><?php echo esc_html( sprintf( ps_t( 'cat.count' ), ps_digits( $ps_category['count'] ) ) ); ?></span>
							<?php else : ?>
								<span class="cat-meta"><?php ps_e( 'cat.browse' ); ?></span>
							<?php endif; ?>
						</span>
						<span class="cat-arrow"><?php echo ps_icon( 'arrow' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></span>
					</a>
				<?php endforeach; ?>
			</div>
		<?php endif; ?>
	</div>
</section>
