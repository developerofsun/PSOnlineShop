<?php
/**
 * Front page: the trilingual landing page.
 *
 * @package Pedarsalar
 */

get_header();
?>
<main id="main" class="site-main">
	<?php
	get_template_part( 'template-parts/hero' );
	get_template_part( 'template-parts/trust' );
	get_template_part( 'template-parts/categories' );
	get_template_part( 'template-parts/products' );
	get_template_part( 'template-parts/company' );
	get_template_part( 'template-parts/why' );
	get_template_part( 'template-parts/steps' );
	get_template_part( 'template-parts/about' );
	get_template_part( 'template-parts/cta' );
	?>
</main>
<?php
get_footer();
