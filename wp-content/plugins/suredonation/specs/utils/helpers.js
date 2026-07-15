/**
 * Shared test helpers for SureDonation E2E tests.
 *
 * SPA-specific utilities that complement @wordpress/e2e-test-utils-playwright.
 *
 * @package SureDonation
 */

/**
 * Plugin admin page URL (React SPA root).
 */
const ADMIN_PAGE_URL = '/wp-admin/admin.php?page=suredonation';

/**
 * Navigate to the SureDonation admin SPA and wait for the React app to mount.
 *
 * @param {import('@playwright/test').Page} page Playwright page.
 * @param {string}                          hash Hash route (e.g., '/donations').
 * @return {Promise<void>}
 */
async function navigateToAdminPage( page, hash = '' ) {
	const url = hash ? `${ ADMIN_PAGE_URL }#${ hash }` : ADMIN_PAGE_URL;
	await page.goto( url, { waitUntil: 'domcontentloaded' } );
	await page.waitForSelector( '#suredonation-admin-root', {
		state: 'attached',
		timeout: 15_000,
	} );
}

/**
 * Wait for SPA navigation to settle after a route change.
 *
 * @param {import('@playwright/test').Page} page Playwright page.
 * @param {number}                          ms   Max time to wait.
 * @return {Promise<void>}
 */
async function waitForSPANavigation( page, ms = 5000 ) {
	await page
		.waitForLoadState( 'networkidle', { timeout: ms } )
		.catch( () => {} );
}

module.exports = {
	ADMIN_PAGE_URL,
	navigateToAdminPage,
	waitForSPANavigation,
};
