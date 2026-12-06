<?php
/**
 * The company behind the shop: شرکت پدرسالار آریایی.
 *
 * Details come from Appearance → Pedarsalar → اطلاعات شرکت; the copy from
 * the text editor. Empty fields are simply not printed.
 *
 * @package Pedarsalar
 */

$ps_company  = ps_company();
$ps_facts    = ps_company_facts();
$ps_contacts = ps_contact_items();
$ps_socials  = ps_social_links();
$ps_store    = ps_store_url();

// Until the registration details are filled in, show where to find the company instead of an empty card.
if ( ! $ps_facts ) {
	$ps_facts = array(
		array(
			'key'   => 'website',
			'label' => ps_t( 'company.k.website' ),
			'value' => preg_replace( '#^https?://#i', '', ps_base_url() ),
		),
		array(
			'key'   => 'store',
			'label' => ps_t( 'company.k.store' ),
			'value' => preg_replace( '#^https?://#i', '', $ps_store ),
		),
	);
}
?>
<section class="section company" id="company">
	<div class="company-decor" aria-hidden="true"></div>

	<div class="container company-grid">
		<div class="company-copy reveal">
			<span class="eyebrow eyebrow--soft"><?php echo ps_icon( 'building' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?><?php ps_e( 'company.eyebrow' ); ?></span>
			<h2 class="section-title"><?php echo esc_html( $ps_company['legal_name'] ); ?></h2>
			<p class="company-lead"><?php ps_e( 'company.lead' ); ?></p>
			<p class="company-text"><?php ps_e( 'company.text' ); ?></p>

			<ul class="check-list">
				<li><?php echo ps_icon( 'check' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?><span><?php ps_e( 'company.li1' ); ?></span></li>
				<li><?php echo ps_icon( 'check' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?><span><?php ps_e( 'company.li2' ); ?></span></li>
				<li><?php echo ps_icon( 'check' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?><span><?php ps_e( 'company.li3' ); ?></span></li>
			</ul>

			<a class="btn btn-primary" href="<?php echo esc_url( $ps_store ); ?>" target="_blank" rel="noopener">
				<?php ps_e( 'company.cta' ); ?>
				<?php echo ps_icon( 'arrow' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			</a>
		</div>

		<aside class="company-card reveal">
			<div class="company-card-head">
				<img class="company-card-logo" src="<?php echo esc_url( ps_asset( 'images/logo.webp' ) ); ?>" alt="<?php echo esc_attr( ps_t( 'site.name' ) ); ?>" width="220" height="44" loading="lazy">
				<p class="company-card-tagline"><?php ps_e( 'footer.tagline' ); ?></p>
			</div>

			<?php if ( $ps_facts ) : ?>
				<dl class="company-facts">
					<?php foreach ( $ps_facts as $ps_fact ) : ?>
						<div class="company-fact">
							<dt><?php echo esc_html( $ps_fact['label'] ); ?></dt>
							<dd><?php echo esc_html( $ps_fact['value'] ); ?></dd>
						</div>
					<?php endforeach; ?>
				</dl>
			<?php endif; ?>

			<?php if ( $ps_contacts ) : ?>
				<ul class="company-contacts">
					<?php foreach ( $ps_contacts as $ps_item ) : ?>
						<li>
							<span class="company-contact-icon"><?php echo ps_icon( $ps_item['icon'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></span>
							<span class="company-contact-body">
								<span class="company-contact-label"><?php echo esc_html( $ps_item['label'] ); ?></span>
								<?php if ( $ps_item['url'] ) : ?>
									<a href="<?php echo esc_url( $ps_item['url'] ); ?>"<?php echo 0 === strpos( $ps_item['url'], 'http' ) ? ' target="_blank" rel="noopener"' : ''; ?>><?php echo esc_html( $ps_item['value'] ); ?></a>
								<?php else : ?>
									<span><?php echo esc_html( $ps_item['value'] ); ?></span>
								<?php endif; ?>
							</span>
						</li>
					<?php endforeach; ?>
				</ul>
			<?php endif; ?>

			<?php if ( $ps_socials ) : ?>
				<ul class="social-list social-list--company">
					<?php foreach ( $ps_socials as $ps_social ) : ?>
						<li>
							<a href="<?php echo esc_url( $ps_social['url'] ); ?>" target="_blank" rel="noopener" aria-label="<?php echo esc_attr( $ps_social['label'] ); ?>">
								<?php echo ps_icon( $ps_social['icon'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
							</a>
						</li>
					<?php endforeach; ?>
				</ul>
			<?php endif; ?>

			<a class="company-enamad" href="<?php echo esc_url( ps_enamad_url() ); ?>" target="_blank" rel="noopener">
				<?php echo ps_icon( 'shield' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
				<span><?php ps_e( 'footer.enamad' ); ?></span>
			</a>
		</aside>
	</div>
</section>
