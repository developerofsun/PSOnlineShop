<?php
/**
 * "Why Pedarsalar" section with the stats band.
 *
 * @package Pedarsalar
 */

$ps_points = array(
	array( 'icon' => 'basket', 'key' => '1' ),
	array( 'icon' => 'star', 'key' => '2' ),
	array( 'icon' => 'clock', 'key' => '3' ),
	array( 'icon' => 'headset', 'key' => '4' ),
);

$ps_stats = array(
	array( 'v' => 'stats.v1', 'l' => 'stats.l1' ),
	array( 'v' => 'stats.v2', 'l' => 'stats.l2' ),
	array( 'v' => 'stats.v3', 'l' => 'stats.l3' ),
);
?>
<section class="section why" id="why">
	<div class="why-decor" aria-hidden="true"></div>

	<div class="container">
		<div class="section-head section-head--center section-head--dark reveal">
			<span class="eyebrow eyebrow--dark"><?php echo ps_icon( 'spark' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?><?php ps_e( 'nav.why' ); ?></span>
			<h2 class="section-title"><?php ps_e( 'why.title' ); ?></h2>
			<p class="section-sub"><?php ps_e( 'why.sub' ); ?></p>
		</div>

		<div class="why-grid">
			<?php foreach ( $ps_points as $ps_index => $ps_point ) : ?>
				<article class="why-card reveal" style="--i:<?php echo esc_attr( $ps_index ); ?>">
					<span class="why-icon"><?php echo ps_icon( $ps_point['icon'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></span>
					<h3 class="why-title"><?php echo esc_html( ps_t( 'why.' . $ps_point['key'] . '.t' ) ); ?></h3>
					<p class="why-text"><?php echo esc_html( ps_t( 'why.' . $ps_point['key'] . '.d' ) ); ?></p>
				</article>
			<?php endforeach; ?>
		</div>

		<div class="stats reveal">
			<?php foreach ( $ps_stats as $ps_stat ) : ?>
				<div class="stat">
					<span class="stat-value"><?php echo esc_html( ps_t( $ps_stat['v'] ) ); ?></span>
					<span class="stat-label"><?php echo esc_html( ps_t( $ps_stat['l'] ) ); ?></span>
				</div>
			<?php endforeach; ?>
		</div>
	</div>
</section>
