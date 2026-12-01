<?php
/**
 * How it works: three steps.
 *
 * @package Pedarsalar
 */

$ps_steps = array(
	array( 'icon' => 'basket', 'key' => '1' ),
	array( 'icon' => 'box', 'key' => '2' ),
	array( 'icon' => 'truck', 'key' => '3' ),
);
?>
<section class="section steps" id="steps">
	<div class="container">
		<div class="section-head section-head--center reveal">
			<span class="eyebrow eyebrow--soft"><?php echo ps_icon( 'box' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?><?php ps_e( 'nav.steps' ); ?></span>
			<h2 class="section-title"><?php ps_e( 'steps.title' ); ?></h2>
			<p class="section-sub"><?php ps_e( 'steps.sub' ); ?></p>
		</div>

		<ol class="steps-grid">
			<?php foreach ( $ps_steps as $ps_index => $ps_step ) : ?>
				<li class="step reveal" style="--i:<?php echo esc_attr( $ps_index ); ?>">
					<span class="step-num"><?php echo esc_html( ps_digits( sprintf( '%02d', $ps_index + 1 ) ) ); ?></span>
					<span class="step-icon"><?php echo ps_icon( $ps_step['icon'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></span>
					<h3 class="step-title"><?php echo esc_html( ps_t( 'steps.' . $ps_step['key'] . '.t' ) ); ?></h3>
					<p class="step-text"><?php echo esc_html( ps_t( 'steps.' . $ps_step['key'] . '.d' ) ); ?></p>
				</li>
			<?php endforeach; ?>
		</ol>
	</div>
</section>
