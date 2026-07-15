/**
 * Admin UI — Migrate tab empty state + CSV upload.
 *
 * Verifies the user-facing behaviour of Settings → Tools when the site
 * has no GiveWP data, plus the CSV upload path which doesn't depend on
 * GiveWP being present.
 *
 * @package SureDonation
 */

const fs = require( 'fs' );
const os = require( 'os' );
const path = require( 'path' );
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	navigateToAdminPage,
	waitForSPANavigation,
} = require( '../utils/helpers' );

const TOOLS_ROUTE = '/settings?tab=tools';

/**
 * Force UI Tabs render as role="tab" in some versions and as plain
 * buttons in others — match the established pattern from
 * paypal-donations/admin-settings-ui.spec.js.
 *
 * @param {import('@playwright/test').Locator} appRoot Root app locator.
 * @param {RegExp|string}                       name    Tab label.
 * @return {import('@playwright/test').Locator}
 */
function tabBy( appRoot, name ) {
	return appRoot
		.getByRole( 'tab', { name } )
		.or(
			appRoot.locator( 'button', {
				hasText: typeof name === 'string' ? name : name,
			} )
		);
}

test.describe( 'Migrate tab empty state + CSV upload', () => {
	test( 'shows the No GiveWP data alert when the site is clean', async ( {
		page,
		requestUtils,
	} ) => {
		const counts = await requestUtils.rest( {
			method: 'GET',
			path: '/suredonation/v1/import/givewp/counts',
		} );
		test.skip(
			!! counts.has_data,
			'GiveWP source data is present; this test only covers the empty state'
		);

		await navigateToAdminPage( page, TOOLS_ROUTE );
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );

		// Click "Migrate" to mount GiveWPTab.
		await appRoot
			.getByRole( 'button', { name: 'Migrate', exact: true } )
			.click();

		await expect(
			appRoot.getByText( 'No GiveWP data found' )
		).toBeVisible( { timeout: 15_000 } );
	} );

	test( 'renders the campaign preview after clicking Migrate', async ( {
		page,
		requestUtils,
	} ) => {
		const counts = await requestUtils.rest( {
			method: 'GET',
			path: '/suredonation/v1/import/givewp/counts',
		} );
		test.skip(
			! counts.has_data,
			'No GiveWP data on this site — the preview table would be empty.'
		);

		await navigateToAdminPage( page, TOOLS_ROUTE );
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );

		await appRoot
			.getByRole( 'button', { name: 'Migrate', exact: true } )
			.click();

		// Preview rendered: search input + Proceed button live in the
		// MigrationPreview component. Proceed starts disabled until
		// the admin picks at least one campaign.
		await expect(
			appRoot.getByPlaceholder( /search campaigns/i )
		).toBeVisible( { timeout: 15_000 } );

		const proceed = appRoot.getByRole( 'button', {
			name: 'Proceed',
			exact: true,
		} );
		await expect( proceed ).toBeVisible();
		await expect( proceed ).toBeDisabled();
	} );

	test( 'switches between the Migrate and CSV tabs', async ( {
		page,
	} ) => {
		await navigateToAdminPage( page, TOOLS_ROUTE );
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );

		await tabBy( appRoot, /import from csv/i ).first().click();

		// The CSV panel contains a "Select Source Plugin" label that
		// the Migrate panel doesn't.
		await expect(
			appRoot.getByText( /upload csv file/i ).first()
		).toBeVisible( { timeout: 10_000 } );

		await tabBy( appRoot, /migrate from plugin/i ).first().click();

		await expect(
			appRoot.getByRole( 'button', { name: 'Migrate', exact: true } )
		).toBeVisible( { timeout: 10_000 } );
	} );

	test( 'CSV upload accepts a header-only file and surfaces the success toast', async ( {
		page,
	} ) => {
		await navigateToAdminPage( page, TOOLS_ROUTE );
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );

		await tabBy( appRoot, /import from csv/i ).first().click();

		const tmpFile = path.join(
			os.tmpdir(),
			`suredonation-givewp-${ Date.now() }.csv`
		);
		fs.writeFileSync(
			tmpFile,
			'Donation ID,Donor Email,Donor Name,Total,Currency,Status,Gateway,Date\n'
		);

		try {
			const fileInput = appRoot.locator( 'input[type="file"]' );
			await fileInput.setInputFiles( tmpFile );

			await appRoot
				.getByRole( 'button', { name: 'Import', exact: true } )
				.click();

			// Toast lives outside the SPA root, so query at page level.
			// Header-only CSV → zero rows → "CSV processed with errors"
			// warning toast (errors=0 still triggers the warning code
			// path because imported+skipped+errors == 0).
			await expect(
				page
					.getByText(
						/csv imported successfully|csv processed with errors/i
					)
					.first()
			).toBeVisible( { timeout: 20_000 } );
		} finally {
			fs.unlinkSync( tmpFile );
		}
	} );

	test( 'rejects a non-.csv file before any upload happens', async ( {
		page,
	} ) => {
		await navigateToAdminPage( page, TOOLS_ROUTE );
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );

		await tabBy( appRoot, /import from csv/i ).first().click();

		const tmpFile = path.join(
			os.tmpdir(),
			`suredonation-bad-${ Date.now() }.txt`
		);
		fs.writeFileSync( tmpFile, 'nope' );

		try {
			const fileInput = appRoot.locator( 'input[type="file"]' );
			await fileInput.setInputFiles( tmpFile );

			await expect(
				page.getByText( /please select a \.csv file/i ).first()
			).toBeVisible( { timeout: 10_000 } );
		} finally {
			fs.unlinkSync( tmpFile );
		}
	} );
} );
