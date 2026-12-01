<?php
/**
 * Trust strip: delivery, payment, freshness, support.
 *
 * @package Pedarsalar
 */

$ps_items = array(
	array( 'icon' => 'truck', 'key' => 'delivery' ),
	array( 'icon' => 'shield', 'key' => 'payment' ),
	array( 'icon' => 'leaf', 'key' => 'fresh' ),
	array( 'icon' => 'headset', 'key' => 'support' ),
);
?>
<section class="trust" aria-label="<?php echo esc_attr( ps_t( 'hero.badge' ) ); ?>">
	<div class="container">
		<div class="trust-grid">
			<?php foreach ( $ps_items as $ps_item ) : ?>
				<article class="trust-item reveal">
					<span class="trust-icon"><?php echo ps_icon( $ps_item['icon'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></span>
					<div class="trust-copy">
						<h2 class="trust-title"><?php echo esc_html( ps_t( 'trust.' . $ps_item['key'] . '.t' ) ); ?></h2>
						<p class="trust-text"><?php echo esc_html( ps_t( 'trust.' . $ps_item['key'] . '.d' ) ); ?></p>
					</div>
				</article>
			<?php endforeach; ?>
		</div>
	</div>
</section>
