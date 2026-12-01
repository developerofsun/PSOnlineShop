<?php
/**
 * Final call to action.
 *
 * @package Pedarsalar
 */

$ps_store = ps_store_url();
$ps_base  = ps_base_url();
?>
<section class="cta-band">
	<div class="cta-decor" aria-hidden="true">
		<span class="cta-ring cta-ring--one"></span>
		<span class="cta-ring cta-ring--two"></span>
	</div>

	<div class="container cta-inner">
		<div class="cta-copy reveal">
			<h2 class="cta-title"><?php ps_e( 'cta.title' ); ?></h2>
			<p class="cta-sub"><?php ps_e( 'cta.sub' ); ?></p>
		</div>

		<div class="cta-actions reveal">
			<a class="btn btn-white btn-lg" href="<?php echo esc_url( $ps_store ); ?>" target="_blank" rel="noopener">
				<?php echo ps_icon( 'cart' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
				<?php ps_e( 'cta.btn' ); ?>
			</a>
			<a class="btn btn-ghost-white btn-lg" href="<?php echo esc_url( $ps_base ); ?>" target="_blank" rel="noopener">
				<?php ps_e( 'footer.site' ); ?>
			</a>
		</div>

		<p class="cta-note"><?php ps_e( 'cta.note' ); ?></p>
	</div>
</section>
