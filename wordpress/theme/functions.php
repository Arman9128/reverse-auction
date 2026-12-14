<?php
/**
 * Reverse — Black Friday auction theme.
 *
 * The whole site is the auction widget (assets/auction.js, a self-contained React app with its styles inside).
 * After activation nothing needs to be set up: data is generated in each visitor's browser.
 *
 * Image addresses are built from ONE setting, reverse_auction_url(): by default the theme's assets/ folder at the
 * site's current address (get_template_directory_uri()), so moving the site to another domain or to https needs no
 * edits. To serve the files from somewhere else (a CDN), add to wp-config.php:
 *     define('REVERSE_AUCTION_URL', 'https://cdn.example.com/auction/');
 * or use the filter 'reverse_auction_url'.
 */

if (!defined('ABSPATH')) {
	exit;
}

add_action('after_setup_theme', function () {
	add_theme_support('title-tag');
	add_theme_support('html5', array('script', 'style'));
});

/** Folder with auction.js and img/, always ending with a slash. */
function reverse_auction_url() {
	$url = defined('REVERSE_AUCTION_URL') ? REVERSE_AUCTION_URL : get_template_directory_uri() . '/assets/';
	return trailingslashit(apply_filters('reverse_auction_url', $url));
}

/**
 * Starting language of the widget (and of the social card): Russian by default, whatever the site language.
 * Visitors can switch it in the header. Another default: define('REVERSE_AUCTION_LANG', 'en'); (or 'hy') in
 * wp-config.php, or the filter 'reverse_auction_lang'.
 */
function reverse_auction_lang() {
	$lang = defined('REVERSE_AUCTION_LANG') ? REVERSE_AUCTION_LANG : 'ru';
	$lang = apply_filters('reverse_auction_lang', $lang);
	return in_array($lang, array('ru', 'en', 'hy'), true) ? $lang : 'ru';
}

/** Version of the widget files: the time auction.js was last updated. */
function reverse_auction_version() {
	$file = get_template_directory() . '/assets/auction.js';
	return file_exists($file) ? (string) filemtime($file) : (string) wp_get_theme()->get('Version');
}

add_action('wp_enqueue_scripts', function () {
	$theme = wp_get_theme();
	// The page styles are a few lines: printed inline, so there is no render-blocking CSS request at all.
	wp_register_style('reverse-auction-page', false, array(), $theme->get('Version'));
	wp_enqueue_style('reverse-auction-page');
	$css = (string) file_get_contents(get_template_directory() . '/style.css');
	$css = preg_replace('~/\*.*?\*/~s', '', $css); // drop comments (and the theme header)
	wp_add_inline_style('reverse-auction-page', trim(preg_replace('~\s+~', ' ', $css)));

	wp_enqueue_script(
		'reverse-auction',
		reverse_auction_url() . 'auction.js',
		array(),
		reverse_auction_version(), // new version after each update → no stale cache
		// defer: downloads in parallel with the page and runs after it is parsed, never blocking rendering.
		array('in_footer' => true, 'strategy' => 'defer')
	);
	// The widget reads its image folder from here, so images keep working even if an optimisation plugin
	// merges or moves the script (then the script's own address says nothing about where img/ is).
	wp_add_inline_script(
		'reverse-auction',
		'window.ReverseAuctionConfig = ' . wp_json_encode(array(
			'assetsUrl' => reverse_auction_url(),
			'lang'      => reverse_auction_lang(),
			// A missing address: the widget shows its own "page not found" page (404.php keeps the 404 status).
			'notFound'  => is_404(),
			'homeUrl'   => home_url('/'),
			// Cache-busting for the language files (i18n/*.json), which have no hash in their names.
			'version'   => reverse_auction_version(),
		)) . ';',
		'before'
	);
});

/** Page title when the theme has no title of its own set: "Site name — Black Friday". */
add_filter('document_title_parts', function ($parts) {
	if (is_front_page() && empty($parts['tagline'])) {
		$parts['tagline'] = 'Black Friday';
	}
	return $parts;
});

/* ---------- Favicon ---------- */

/**
 * Tab icon and home-screen icons (icons/). If a Site Icon is set in Appearance → Customize → Site Identity,
 * WordPress prints that one instead and these are skipped.
 */
add_action('wp_head', function () {
	if (has_site_icon()) {
		return;
	}
	$dir = get_template_directory_uri() . '/icons/';
	printf('<link rel="icon" href="%s" type="image/svg+xml">' . "\n", esc_url($dir . 'favicon.svg'));
	printf('<link rel="icon" href="%s" sizes="32x32" type="image/png">' . "\n", esc_url($dir . 'favicon-32.png'));
	printf('<link rel="icon" href="%s" sizes="192x192" type="image/png">' . "\n", esc_url($dir . 'icon-192.png'));
	printf('<link rel="apple-touch-icon" href="%s">' . "\n", esc_url($dir . 'apple-touch-icon.png'));
}, 2);

/** Browser UI color on phones (address bar), the page background. */
add_action('wp_head', function () {
	echo '<meta name="theme-color" content="#08090c">' . "\n";
}, 2);

/* ---------- Open Graph / Twitter cards ---------- */

/** SEO plugins print their own social tags; the theme then stays out of the way. */
function reverse_auction_seo_plugin_active() {
	return defined('WPSEO_VERSION') || class_exists('RankMath') || defined('AIOSEO_VERSION') || defined('SEOPRESS_VERSION') || class_exists('The_SEO_Framework\Load');
}

/** Short description of the site in the widget's default language. Change it with the filter 'reverse_auction_og_description'. */
function reverse_auction_description() {
	$texts = array(
		'ru' => 'Чёрная пятница, где цену снижают продавцы: они соревнуются за покупателя в аукционе, а вы забираете товар по самой низкой цене.',
		'en' => 'A Black Friday where sellers lower the price: they compete for the buyer in an auction, and you get the item at the lowest price.',
		'hy' => 'Սև ուրբաթ, որտեղ գինն իջեցնում են վաճառողները՝ նրանք մրցում են գնորդի համար աճուրդում, իսկ դուք ստանում եք ապրանքը ամենացածր գնով։',
	);
	return apply_filters('reverse_auction_og_description', $texts[reverse_auction_lang()]);
}

add_action('wp_head', function () {
	if (reverse_auction_seo_plugin_active() || is_404()) {
		return;
	}
	$site  = get_bloginfo('name');
	$title = is_front_page() ? $site . ' — Black Friday' : wp_get_document_title();
	$desc  = reverse_auction_description();
	global $wp;
	$url   = is_singular() ? get_permalink() : home_url(user_trailingslashit($wp->request ? $wp->request : ''));
	// A post with a featured image shares that image; everything else shares the theme's card (1200×630) in the
	// default language: icons/og-image-ru.jpg, -en.jpg, -hy.jpg.
	$image = is_singular() && has_post_thumbnail() ? get_the_post_thumbnail_url(null, 'large') : get_template_directory_uri() . '/icons/og-image-' . reverse_auction_lang() . '.jpg';
	$image = apply_filters('reverse_auction_og_image', $image);
	$locale = array('ru' => 'ru_RU', 'en' => 'en_US', 'hy' => 'hy_AM');

	$tags = array(
		array('property', 'og:type', is_singular('post') ? 'article' : 'website'),
		array('property', 'og:site_name', $site),
		array('property', 'og:title', $title),
		array('property', 'og:description', $desc),
		array('property', 'og:url', $url),
		array('property', 'og:locale', $locale[reverse_auction_lang()]),
		array('property', 'og:image', $image),
		array('property', 'og:image:alt', $title),
		array('name', 'twitter:card', 'summary_large_image'),
		array('name', 'twitter:title', $title),
		array('name', 'twitter:description', $desc),
		array('name', 'twitter:image', $image),
		array('name', 'description', $desc),
	);
	if (!is_singular() || !has_post_thumbnail()) {
		$tags[] = array('property', 'og:image:width', '1200');
		$tags[] = array('property', 'og:image:height', '630');
		$tags[] = array('property', 'og:image:type', 'image/jpeg');
	}
	foreach ($tags as $t) {
		printf('<meta %s="%s" content="%s">' . "\n", $t[0], esc_attr($t[1]), esc_attr($t[2]));
	}
}, 5);

/* ---------- wp-login.php ---------- */

/** The login, lost-password and reset-password screens in the site's style (login.css). */
add_action('login_enqueue_scripts', function () {
	wp_enqueue_style('reverse-auction-login', get_template_directory_uri() . '/login.css', array('login'), wp_get_theme()->get('Version'));
});

/** The logo above the form links to the site, not to wordpress.org, and shows the site name. */
add_filter('login_headerurl', function () {
	return home_url('/');
});
add_filter('login_headertext', function () {
	return get_bloginfo('name');
});

/** The same tab icon and phone address-bar color as on the site. */
add_action('login_head', function () {
	if (!has_site_icon()) {
		$dir = get_template_directory_uri() . '/icons/';
		printf('<link rel="icon" href="%s" type="image/svg+xml">' . "\n", esc_url($dir . 'favicon.svg'));
		printf('<link rel="icon" href="%s" sizes="32x32" type="image/png">' . "\n", esc_url($dir . 'favicon-32.png'));
	}
	echo '<meta name="theme-color" content="#08090c">' . "\n";
});

/* ---------- Performance hints ---------- */

/**
 * For an English or Armenian site the widget fetches its language file before the first render; preloading it lets
 * the browser download it together with auction.js instead of after it.
 */
add_action('wp_head', function () {
	$lang = reverse_auction_lang();
	if ($lang !== 'ru') {
		printf('<link rel="preload" href="%s" as="fetch" type="application/json" crossorigin>' . "\n", esc_url(reverse_auction_url() . 'i18n/' . $lang . '.json?v=' . reverse_auction_version()));
	}
}, 3);

/** The widget does not use the block editor's front-end styles: skip them (one render-blocking request less). */
add_action('wp_enqueue_scripts', function () {
	wp_dequeue_style('wp-block-library');
	wp_dequeue_style('wp-block-library-theme');
	wp_dequeue_style('global-styles');
	wp_dequeue_style('classic-theme-styles');
}, 100);

/** No emoji script and styles on the front end: the widget uses its own icons. */
remove_action('wp_head', 'print_emoji_detection_script', 7);
remove_action('wp_print_styles', 'print_emoji_styles');
