<?php
/**
 * Fallback template for any page that is not the landing page.
 *
 * @package Pedarsalar
 */

get_header();
?>
<main id="main" class="site-main page-main">
	<div class="container page-content">
		<?php
		if ( have_posts() ) :
			while ( have_posts() ) :
				the_post();
				?>
				<article <?php post_class( 'entry' ); ?>>
					<h1 class="page-title"><?php the_title(); ?></h1>
					<div class="entry-content"><?php the_content(); ?></div>
				</article>
				<?php
			endwhile;
		else :
			?>
			<p><?php ps_e( 'site.description' ); ?></p>
			<?php
		endif;
		?>
	</div>
</main>
<?php
get_footer();
