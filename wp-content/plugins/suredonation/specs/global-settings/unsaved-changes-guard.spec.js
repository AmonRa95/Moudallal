/**
 * Global Settings - Unsaved changes guard
 *
 * Verifies that navigating between settings tabs/subtabs (or away via the top
 * bar) while there are unsaved changes prompts the "Unsaved changes" dialog,
 * that "Keep editing" stays put, and that "Discard & switch" reverts the
 * staged edits before navigating.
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
 * Open the General tab and make an unsaved change (switch to live mode).
 *
 * @param {import('@playwright/test').Page} page Playwright page.
 * @return {Promise<import('@playwright/test').Locator>} App root locator.
 */
async function openGeneralAndMakeDirty( page ) {
	await navigateToAdminPage( page, '/settings?tab=general' );
	await waitForSPANavigation( page );
	const appRoot = page.locator( '#suredonation-admin-root' );

	const liveRadio = appRoot.locator( 'input[type=radio][value="live"]' );
	await liveRadio.waitFor( { timeout: 10_000 } );
	await liveRadio.click( { force: true } );
	await expect( saveButton( appRoot ) ).toBeEnabled();

	return appRoot;
}

test.describe( 'Global Settings - Unsaved changes guard', () => {
	let originalSettings;

	test.beforeAll( async ( { requestUtils } ) => {
		originalSettings = await getPaymentSettings( requestUtils );
	} );

	test.beforeEach( async ( { requestUtils } ) => {
		await setPaymentMode( requestUtils, 'test' );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		if ( originalSettings?.payment_mode ) {
			await setPaymentMode( requestUtils, originalSettings.payment_mode );
		}
	} );

	test( 'switching to another tab with unsaved changes shows the dialog', async ( {
		page,
	} ) => {
		const appRoot = await openGeneralAndMakeDirty( page );

		await appRoot
			.getByRole( 'link', { name: 'Donor Management' } )
			.click();

		await expect(
			page.getByRole( 'heading', { name: 'Unsaved changes' } )
		).toBeVisible( { timeout: 10_000 } );
		await expect(
			page.getByRole( 'button', { name: /Discard & switch/i } )
		).toBeVisible();
		await expect(
			page.getByRole( 'button', { name: /Keep editing/i } )
		).toBeVisible();
	} );

	test( 'switching to another subtab with unsaved changes shows the dialog', async ( {
		page,
	} ) => {
		const appRoot = await openGeneralAndMakeDirty( page );

		await appRoot.getByRole( 'link', { name: 'Fee Recovery' } ).click();

		await expect(
			page.getByRole( 'heading', { name: 'Unsaved changes' } )
		).toBeVisible( { timeout: 10_000 } );
	} );

	test( 'Keep editing dismisses the dialog and keeps the unsaved change', async ( {
		page,
	} ) => {
		const appRoot = await openGeneralAndMakeDirty( page );

		await appRoot
			.getByRole( 'link', { name: 'Donor Management' } )
			.click();
		await page.getByRole( 'button', { name: /Keep editing/i } ).click();

		await expect(
			page.getByRole( 'heading', { name: 'Unsaved changes' } )
		).toBeHidden();
		// Still dirty — Save remains enabled.
		await expect( saveButton( appRoot ) ).toBeEnabled();
	} );

	test( 'Discard & switch reverts the change and navigates away', async ( {
		page,
	} ) => {
		const appRoot = await openGeneralAndMakeDirty( page );

		await appRoot
			.getByRole( 'link', { name: 'Donor Management' } )
			.click();
		await page
			.getByRole( 'button', { name: /Discard & switch/i } )
			.click();

		await expect(
			page.getByRole( 'heading', { name: 'Unsaved changes' } )
		).toBeHidden();

		// Back on General, the staged change is gone: test mode is selected
		// again and Save is disabled.
		await navigateToAdminPage( page, '/settings?tab=general' );
		await waitForSPANavigation( page );
		await expect(
			appRoot.locator( 'input[type=radio][value="test"]' )
		).toBeChecked();
		await expect( saveButton( appRoot ) ).toBeDisabled();
	} );
} );
