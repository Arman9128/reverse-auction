<?php
/**
 * "Page not found". WordPress already answers with HTTP 404 and the title "Page not found"; functions.php passes
 * notFound => true to the widget, which shows its own 404 page with the way back and the auctions running now.
 */
if (!defined('ABSPATH')) {
	exit;
}
?><!doctype html>
<html <?php language_attributes(); ?>>
<head>
	<meta charset="<?php bloginfo('charset'); ?>">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<meta name="robots" content="noindex">
	<?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<div id="auction-root"></div>
<noscript>
	<div class="ra-noscript">
		<p class="ra-noscript__code">404</p>
		<p>Страница не найдена. · Page not found. · Էջը չի գտնվել։</p>
		<p><a href="<?php echo esc_url(home_url('/')); ?>">На главную · Home · Գլխավոր</a></p>
	</div>
</noscript>
<?php wp_footer(); ?>
</body>
</html>
