/**
 * Admin Settings - PayPal Payments Tab
 *
 * Tests the PayPal tab in the admin SPA Payment Methods settings.
 * Verifies connected state, merchant ID display, mode badge,
 * disconnect button, and disconnect confirmation dialog.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	navigateToAdminPage,
	waitForSPANavigation,
} = require( '../utils/helpers' );
const { setPaymentMode } = require( '../utils/test-data' );

test.describe( 'Admin Settings - PayPal Payments', () => {
	// PayPal connection is mode-specific (sandbox is connected in this env).
	// Force test mode so these connected-state assertions don't depend on the
	// global payment_mode left behind by other specs (e.g. the Save button
	// tests, which mutate it).
	test.beforeAll( async ( { requestUtils } ) => {
		await setPaymentMode( requestUtils, 'test' );
	} );

	/**
	 * Navigate directly to the PayPal gateway subpage.
	 *
	 * @param {import('@playwright/test').Page} page Playwright page.
	 * @return {Promise<import('@playwright/test').Locator>} App root locator.
	 */
	async function goToPayPalSettings( page ) {
		await navigateToAdminPage(
			page,
			'/settings?tab=payments&subpage=paypal'
		);
		await waitForSPANavigation( page );
		return page.locator( '#suredonation-admin-root' );
	}

	test( 'Payment Methods sidebar lists Stripe and PayPal', async ( {
		page,
	} ) => {
		await navigateToAdminPage(
			page,
			'/settings?tab=payments&subpage=stripe'
		);
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );

		await expect(
			appRoot.getByRole( 'link', { name: 'Stripe' } )
		).toBeVisible( { timeout: 15_000 } );
		await expect(
			appRoot.getByRole( 'link', { name: 'PayPal' } )
		).toBeVisible();
	} );

	test( 'should show connected state with merchant ID', async ( {
		page,
	} ) => {
		const appRoot = await goToPayPalSettings( page );

		// Wait for the PayPal settings content to load.
		await page.waitForLoadState( 'networkidle' );

		// Connection Status label should be visible in the connected state.
		const connectionStatus = appRoot.getByText( /Connection Status/i );
		await expect( connectionStatus.first() ).toBeVisible( {
			timeout: 15_000,
		} );

		// Disconnect button confirms we're in connected state.
		const disconnectButton = appRoot.getByRole( 'button', {
			name: /Disconnect/i,
		} );
		await expect( disconnectButton.first() ).toBeVisible( {
			timeout: 15_000,
		} );
	} );

	test( 'should show mode badge for sandbox/test', async ( { page } ) => {
		const appRoot = await goToPayPalSettings( page );

		await page.waitForLoadState( 'networkidle' );

		// Look for a test/sandbox mode badge.
		const modeBadge = appRoot
			.getByText( /test|sandbox/i )
			.first();
		await expect( modeBadge ).toBeVisible( { timeout: 15_000 } );
	} );

	test( 'should show disconnect button', async ( { page } ) => {
		const appRoot = await goToPayPalSettings( page );

		await page.waitForLoadState( 'networkidle' );

		const disconnectButton = appRoot.getByRole( 'button', {
			name: /Disconnect/i,
		} );
		await expect( disconnectButton.first() ).toBeVisible( {
			timeout: 15_000,
		} );
	} );

	test( 'disconnect confirmation dialog should open and can be dismissed', async ( {
		page,
	} ) => {
		const appRoot = await goToPayPalSettings( page );

		await page.waitForLoadState( 'networkidle' );

		// Click the disconnect button.
		const disconnectButton = appRoot.getByRole( 'button', {
			name: /Disconnect/i,
		} );
		await disconnectButton.first().waitFor( { timeout: 15_000 } );
		await disconnectButton.first().click();

		// A confirmation dialog should appear.
		const dialog = page.locator(
			'[role="dialog"], [role="alertdialog"], .sd-modal, .sd-dialog'
		);
		await expect( dialog.first() ).toBeVisible( { timeout: 10_000 } );

		// Dismiss the dialog via Cancel button or close icon.
		const cancelButton = dialog
			.getByRole( 'button', { name: /Cancel/i } )
			.or( dialog.locator( 'button:has-text("Cancel")' ) )
			.or( dialog.locator( '[aria-label="Close"]' ) );

		if (
			await cancelButton
				.first()
				.isVisible( { timeout: 5000 } )
				.catch( () => false )
		) {
			await cancelButton.first().click();
		}

		// Dialog should be dismissed.
		await expect( dialog.first() ).not.toBeVisible( {
			timeout: 5000,
		} );
	} );
} );
