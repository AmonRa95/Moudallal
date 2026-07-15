/**
 * Admin Settings - Offline Donations Tab
 *
 * Tests the Offline Donations settings UI within the admin SPA at
 * Settings > Payment Methods > Offline Donations. Offline settings are staged
 * locally and committed by the global header Save button (no per-change
 * auto-save, and no separate "Save Instructions" button).
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	navigateToAdminPage,
	waitForSPANavigation,
} = require( '../utils/helpers' );
const {
	getOfflineSettings,
	enableOfflineDonations,
	disableOfflineDonations,
} = require( '../utils/test-data' );

test.describe( 'Admin Settings - Offline Donations', () => {
	let originalSettings;

	test.beforeAll( async ( { requestUtils } ) => {
		// Save original settings.
		const response = await getOfflineSettings( requestUtils );
		originalSettings = response.settings || response;

		// Start from a clean disabled state.
		await disableOfflineDonations( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		// Restore original settings.
		if ( originalSettings ) {
			if ( originalSettings.enabled ) {
				await enableOfflineDonations(
					requestUtils,
					originalSettings.instructions || ''
				);
			} else {
				await disableOfflineDonations( requestUtils );
			}
		}
	} );

	/**
	 * Navigate directly to the Offline Donations gateway subpage.
	 *
	 * @param {import('@playwright/test').Page} page Playwright page.
	 * @return {Promise<import('@playwright/test').Locator>} App root locator.
	 */
	async function goToOfflineSettings( page ) {
		await navigateToAdminPage(
			page,
			'/settings?tab=payments&subpage=offline'
		);
		await waitForSPANavigation( page );
		return page.locator( '#suredonation-admin-root' );
	}

	/**
	 * Locate the header Save button.
	 *
	 * @param {import('@playwright/test').Locator} appRoot App root locator.
	 * @return {import('@playwright/test').Locator} Save button locator.
	 */
	function saveButton( appRoot ) {
		return appRoot.getByRole( 'button', { name: 'Save', exact: true } );
	}

	test( 'Payment Methods sidebar lists Stripe and Offline Donations', async ( {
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
			appRoot.getByRole( 'link', { name: 'Offline Donations' } )
		).toBeVisible();
	} );

	test( 'should show Offline Donations section with enable toggle', async ( {
		page,
	} ) => {
		const appRoot = await goToOfflineSettings( page );

		await expect(
			appRoot.getByText( 'Enable Offline Donations' )
		).toBeVisible( { timeout: 10_000 } );
	} );

	test( 'should show helper text for offline donations', async ( {
		page,
	} ) => {
		const appRoot = await goToOfflineSettings( page );

		await expect(
			appRoot.getByText(
				/Allow donors to submit donations without online payment/i
			)
		).toBeVisible( { timeout: 10_000 } );
	} );

	test( 'toggling on stages the change (no auto-save) and shows the header Save button', async ( {
		page,
		requestUtils,
	} ) => {
		// Ensure disabled.
		await disableOfflineDonations( requestUtils );

		const appRoot = await goToOfflineSettings( page );

		// Track offline-settings POSTs to confirm the toggle does not auto-save.
		const offlinePosts = [];
		page.on( 'request', ( req ) => {
			if (
				req.method() === 'POST' &&
				req.url().includes( '/payments/offline/settings' )
			) {
				offlinePosts.push( req.url() );
			}
		} );

		// Force UI Switch renders as <input type="checkbox">.
		const toggle = appRoot.locator( 'input[type="checkbox"]' ).first();
		await toggle.waitFor( { timeout: 10_000 } );
		await toggle.click();

		// Instructions editor appears.
		await expect(
			appRoot.getByText( 'Payment Instructions' )
		).toBeVisible( { timeout: 10_000 } );

		// The header Save button is enabled; there is no inline
		// "Save Instructions" button anymore.
		await expect( saveButton( appRoot ) ).toBeEnabled();
		await expect(
			appRoot.getByRole( 'button', { name: /Save Instructions/i } )
		).toHaveCount( 0 );

		// Nothing was persisted on toggle (auto-save removed).
		await page.waitForTimeout( 1500 );
		expect( offlinePosts ).toHaveLength( 0 );
	} );

	test( 'toggle OFF should hide the instructions editor', async ( {
		page,
		requestUtils,
	} ) => {
		// Ensure enabled first.
		await enableOfflineDonations( requestUtils );

		const appRoot = await goToOfflineSettings( page );

		// Instructions should be visible initially.
		await expect(
			appRoot.getByText( 'Payment Instructions' )
		).toBeVisible( { timeout: 10_000 } );

		// Toggle off (staged locally — no network call).
		const toggle = appRoot.locator( 'input[type="checkbox"]' ).first();
		await toggle.click();

		await expect(
			appRoot.getByText( 'Payment Instructions' )
		).toBeHidden( { timeout: 10_000 } );
	} );

	test( 'header Save persists offline settings and shows a success toast', async ( {
		page,
		requestUtils,
	} ) => {
		// Start disabled, then enable in the UI so Save has a change to commit.
		await disableOfflineDonations( requestUtils );

		const appRoot = await goToOfflineSettings( page );

		const toggle = appRoot.locator( 'input[type="checkbox"]' ).first();
		await toggle.waitFor( { timeout: 10_000 } );
		await toggle.click();
		await expect(
			appRoot.getByText( 'Payment Instructions' )
		).toBeVisible( { timeout: 10_000 } );

		const responsePromise = page.waitForResponse(
			( r ) =>
				r.url().includes( '/payments/offline/settings' ) &&
				r.request().method() === 'POST'
		);
		await saveButton( appRoot ).click();
		const response = await responsePromise;
		expect( response.status() ).toBe( 200 );

		await expect( page.getByText( 'Settings saved' ) ).toBeVisible( {
			timeout: 10_000,
		} );

		// Confirm it persisted server-side.
		const settings = ( await getOfflineSettings( requestUtils ) ).settings;
		expect( settings.enabled ).toBe( true );
	} );
} );
