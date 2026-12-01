<?php
/**
 * Hero section.
 *
 * @package Pedarsalar
 */

$ps_store = ps_store_url();
?>
<section class="hero" id="home">
	<div class="hero-decor" aria-hidden="true">
		<span class="hero-blob hero-blob--green"></span>
		<span class="hero-blob hero-blob--orange"></span>
		<span class="hero-dots"></span>
	</div>

	<div class="container hero-grid">
		<div class="hero-copy">
			<span class="eyebrow">
				<span class="eyebrow-dot" aria-hidden="true"></span>
				<?php ps_e( 'hero.badge' ); ?>
			</span>

			<h1 class="hero-title">
				<span class="hero-line"><?php ps_e( 'hero.title1' ); ?></span>
				<span class="hero-line hero-line--accent"><?php ps_e( 'hero.title2' ); ?></span>
			</h1>

			<p class="hero-sub"><?php ps_e( 'hero.sub' ); ?></p>

			<div class="hero-actions">
				<a class="btn btn-primary btn-lg" href="<?php echo esc_url( $ps_store ); ?>" target="_blank" rel="noopener">
					<?php ps_e( 'hero.cta' ); ?>
					<?php echo ps_icon( 'arrow' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
				</a>
				<a class="btn btn-outline btn-lg" href="#categories"><?php ps_e( 'hero.cta2' ); ?></a>
			</div>

			<ul class="hero-trust">
				<li><?php echo ps_icon( 'truck' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?><span><?php ps_e( 'hero.trust1' ); ?></span></li>
				<li><?php echo ps_icon( 'shield' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?><span><?php ps_e( 'hero.trust2' ); ?></span></li>
				<li><?php echo ps_icon( 'leaf' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?><span><?php ps_e( 'hero.trust3' ); ?></span></li>
			</ul>

			<p class="hero-note"><?php ps_e( 'hero.note' ); ?></p>
		</div>

		<div class="hero-visual reveal">
			<div class="hero-media">
				<img src="<?php echo esc_url( ps_hero_image_url() ); ?>" alt="<?php echo esc_attr( ps_t( 'hero.imageAlt' ) ); ?>" width="2000" height="740" fetchpriority="high">
			</div>

			<div class="float-card float-card--top">
				<span class="float-icon float-icon--green"><?php echo ps_icon( 'truck' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></span>
				<span><?php ps_e( 'hero.float1' ); ?></span>
			</div>

			<div class="float-card float-card--bottom">
				<span class="float-icon float-icon--orange"><?php echo ps_icon( 'leaf' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></span>
				<span><?php ps_e( 'hero.float2' ); ?></span>
			</div>

			<span class="hero-sticker" aria-hidden="true"><?php echo ps_icon( 'spark' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></span>
		</div>
	</div>
</section>
