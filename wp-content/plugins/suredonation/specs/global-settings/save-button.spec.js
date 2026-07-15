/**
 * Global Settings - Explicit Save button
 *
 * Verifies the Global Settings screen stages changes locally and only
 * persists them when the Save button is clicked (no per-change auto-save),
 * and that the dirty state is derived from the saved baseline (reverting an
 * edit re-disables Save).
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	navigateToAdminPage,
	waitForSPANavigation,
} = require( '../utils/helpers' );
const { getPaymentSettings, setPaymentMode } = require( '../utils/test-data' );

/**
 * Locate the header Save button within the SPA.
 *
 * @param {import('@playwright/test').Locator} appRoot App root locator.
 * @return {import('@playwright/test').Locator} Save button locator.
 */
function saveButton( appRoot ) {
	return appRoot.getByRole( 'button', { name: 'Save', exact: true } );
}

/**
 * Open the General settings tab and return the app root.
 *
 * @param {import('@playwright/test').Page} page Playwright page.
 * @return {Promise<import('@playwright/test').Locator>} App root locator.
 */
async function goToGeneralSettings( page ) {
	await navigateToAdminPage( page, '/settings?tab=general' );
	await waitForSPANavigation( page );
	return page.locator( '#suredonation-admin-root' );
}

test.describe( 'Global Settings - Save button', () => {
	let originalSettings;

	test.beforeAll( async ( { requestUtils } ) => {
		originalSettings = await getPaymentSettings( requestUtils );
	} );

	test.beforeEach( async ( { requestUtils } ) => {
		// Known baseline: test mode.
		await setPaymentMode( requestUtils, 'test' );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		if ( originalSettings?.payment_mode ) {
			await setPaymentMode( requestUtils, originalSettings.payment_mode );
		}
	} );

	test( 'Save button is disabled when there are no unsaved changes', async ( {
		page,
	} ) => {
		const appRoot = await goToGeneralSettings( page );
		const save = saveButton( appRoot );

		await expect( save ).toBeVisible( { timeout: 15_000 } );
		await expect( save ).toBeDisabled();
	} );

	test( 'editing a setting enables Save and does not auto-save', async ( {
		page,
	} ) => {
		const appRoot = await goToGeneralSettings( page );

		// Collect any settings POSTs that fire while editing.
		const settingsPosts = [];
		page.on( 'request', ( req ) => {
			if (
				req.method() === 'POST' &&
				/\/suredonation\/v1\/(payments|settings)\//.test( req.url() )
			) {
				settingsPosts.push( req.url() );
			}
		} );

		const liveRadio = appRoot.locator(
			'input[type=radio][value="live"]'
		);
		await liveRadio.waitFor( { timeout: 10_000 } );
		await liveRadio.click( { force: true } );

		// Save becomes enabled.
		await expect( saveButton( appRoot ) ).toBeEnabled();

		// Wait past the old 1s debounce window to prove nothing auto-saved.
		await page.waitForTimeout( 1500 );
		expect( settingsPosts ).toHaveLength( 0 );
	} );

	test( 'clicking Save persists the change, shows a toast, and disables Save', async ( {
		page,
		requestUtils,
	} ) => {
		const appRoot = await goToGeneralSettings( page );

		await appRoot
			.locator( 'input[type=radio][value="live"]' )
			.click( { force: true } );
		const save = saveButton( appRoot );
		await expect( save ).toBeEnabled();

		const responsePromise = page.waitForResponse(
			( r ) =>
				r.url().includes( '/payments/stripe/settings' ) &&
				r.request().method() === 'POST'
		);
		await save.click();
		const response = await responsePromise;
		expect( response.status() ).toBe( 200 );

		await expect( page.getByText( 'Settings saved' ) ).toBeVisible( {
			timeout: 10_000,
		} );
		await expect( save ).toBeDisabled();

		// Confirm it actually persisted server-side.
		const settings = await getPaymentSettings( requestUtils );
		expect( settings.payment_mode ).toBe( 'live' );
	} );

	test( 'reverting a change to its original value disables Save again', async ( {
		page,
	} ) => {
		const appRoot = await goToGeneralSettings( page );
		const save = saveButton( appRoot );

		// Change away from the saved baseline → dirty.
		await appRoot
			.locator( 'input[type=radio][value="live"]' )
			.click( { force: true } );
		await expect( save ).toBeEnabled();

		// Revert back to the original value → no longer dirty.
		await appRoot
			.locator( 'input[type=radio][value="test"]' )
			.click( { force: true } );
		await expect( save ).toBeDisabled();
	} );
} );
