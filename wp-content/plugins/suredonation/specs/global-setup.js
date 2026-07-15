/**
 * Global setup for Playwright tests.
 *
 * Authenticates as WordPress admin and saves the storage state
 * so all tests run as an authenticated admin user.
 */
const { chromium } = require( '@playwright/test' );
const fs = require( 'fs' );
const path = require( 'path' );

async function globalSetup( config ) {
	const { storageState, baseURL } = config.projects[ 0 ].use;
	const storageStatePath =
		typeof storageState === 'string' ? storageState : undefined;

	if ( ! storageStatePath ) {
		return;
	}

	// Ensure artifacts directory exists.
	const storageDir = path.dirname( storageStatePath );
	if ( ! fs.existsSync( storageDir ) ) {
		fs.mkdirSync( storageDir, { recursive: true } );
	}

	const wpUser = process.env.WP_USERNAME || 'admin';
	const wpPassword = process.env.WP_PASSWORD || 'admin';

	const browser = await chromium.launch();
	const context = await browser.newContext( {
		baseURL,
		ignoreHTTPSErrors: true,
	} );
	const page = await context.newPage();

	// Log in to WordPress admin (retry up to 3 times for slow CI environments).
	const maxAttempts = 3;
	for ( let attempt = 1; attempt <= maxAttempts; attempt++ ) {
		try {
			await page.goto( '/wp-login.php', { timeout: 30_000 } );
			await page.fill( '#user_login', wpUser );
			await page.fill( '#user_pass', wpPassword );
			await page.click( '#wp-submit' );
			await page.waitForURL( '**/wp-admin/**', {
				timeout: 30_000,
			} );
			break;
		} catch ( e ) {
			if ( attempt === maxAttempts ) {
				throw e;
			}
			// eslint-disable-next-line no-console
			console.log(
				`Login attempt ${ attempt } failed, retrying...`
			);
			await page.waitForTimeout( 3000 );
		}
	}

	// Save auth state.
	await context.storageState( { path: storageStatePath } );

	await browser.close();
}

module.exports = globalSetup;
