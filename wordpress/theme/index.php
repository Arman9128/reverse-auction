<?php
/**
 * Every page of the site shows the auction widget. It mounts into #auction-root by itself.
 */
if (!defined('ABSPATH')) {
	exit;
}
?><!doctype html>
<html <?php language_attributes(); ?>>
<head>
	<meta charset="<?php bloginfo('charset'); ?>">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<div id="auction-root"></div>
<noscript><p class="ra-noscript">Включите JavaScript, чтобы открыть аукцион. · Enable JavaScript to open the auction. · Միացրեք JavaScript-ը՝ աճուրդը բացելու համար։</p></noscript>
<?php wp_footer(); ?>
</body>
</html>
