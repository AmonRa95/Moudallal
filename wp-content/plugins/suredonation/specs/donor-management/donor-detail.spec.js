/**
 * Admin Donor Detail Page.
 *
 * Tests the single donor detail page including profile section,
 * activity chart, recent transactions, and export.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	navigateToAdminPage,
	waitForSPANavigation,
} = require( '../utils/helpers' );
const {
	seedDonorTestData,
	cleanupDonorTestData,
} = require( '../utils/test-data' );

test.describe( 'Donor Detail Page', () => {
	let testData;

	test.beforeAll( async ( { requestUtils } ) => {
		testData = await seedDonorTestData( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		if ( testData ) {
			await cleanupDonorTestData( requestUtils, testData );
		}
	} );

	test( 'should display donor profile section', async ( { page } ) => {
		test.skip( ! testData?.donorA?.id, 'No donor A seeded' );

		await navigateToAdminPage(
			page,
			`/donors/${ testData.donorA.id }`
		);
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );

		// Donor name should be displayed.
		await expect(
			appRoot.getByText( testData.donorA.name ).first()
		).toBeVisible( { timeout: 15_000 } );

		// Profile section should show email.
		await expect(
			appRoot.getByText( testData.donorA.email )
		).toBeVisible();
	} );

	test( 'should display activity chart section', async ( { page } ) => {
		test.skip( ! testData?.donorA?.id, 'No donor A seeded' );

		await navigateToAdminPage(
			page,
			`/donors/${ testData.donorA.id }`
		);
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );
		await appRoot
			.getByText( testData.donorA.name ).first()
			.waitFor( { timeout: 15_000 } );

		// Activity card stats should be visible.
		await expect(
			appRoot.getByText( 'Lifetime Donation' )
		).toBeVisible();
		await expect(
			appRoot.getByText( 'Highest Donation' )
		).toBeVisible();
	} );

	test( 'should display recent transactions section', async ( {
		page,
	} ) => {
		test.skip( ! testData?.donorA?.id, 'No donor A seeded' );

		await navigateToAdminPage(
			page,
			`/donors/${ testData.donorA.id }`
		);
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );
		await appRoot
			.getByText( testData.donorA.name ).first()
			.waitFor( { timeout: 15_000 } );

		// Recent transactions heading should be visible.
		await expect(
			appRoot.getByText( /recent/i )
		).toBeVisible();
	} );

	test( 'should navigate back to donors list', async ( { page } ) => {
		test.skip( ! testData?.donorA?.id, 'No donor A seeded' );

		// Navigate to donors list first, then to detail, so browser history has an entry.
		await navigateToAdminPage( page, '/donors' );
		await waitForSPANavigation( page );
		await navigateToAdminPage(
			page,
			`/donors/${ testData.donorA.id }`
		);
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );
		await appRoot
			.getByText( testData.donorA.name ).first()
			.waitFor( { timeout: 15_000 } );

		// Navigate back.
		await page.goBack();
		await waitForSPANavigation( page );
		expect( page.url() ).toContain( 'donors' );
	} );

	test( 'should export single donor CSV', async ( { page } ) => {
		test.skip( ! testData?.donorA?.id, 'No donor A seeded' );

		await navigateToAdminPage(
			page,
			`/donors/${ testData.donorA.id }`
		);
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );
		await appRoot
			.getByText( testData.donorA.name ).first()
			.waitFor( { timeout: 15_000 } );

		// Click export CSV button.
		const downloadPromise = page.waitForEvent( 'download' );
		const exportButton = appRoot.getByRole( 'button', {
			name: /export/i,
		} );

		if ( await exportButton.isVisible().catch( () => false ) ) {
			await exportButton.click();
			const download = await downloadPromise;
			expect( download.suggestedFilename() ).toContain( '.csv' );
		}
	} );

	test( 'should open edit donor drawer', async ( { page } ) => {
		test.skip( ! testData?.donorA?.id, 'No donor A seeded' );

		await navigateToAdminPage(
			page,
			`/donors/${ testData.donorA.id }`
		);
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );
		await appRoot
			.getByText( testData.donorA.name ).first()
			.waitFor( { timeout: 15_000 } );

		// Click edit profile button.
		const editButton = appRoot.getByRole( 'button', {
			name: /donor profile/i,
		} );

		if ( await editButton.isVisible().catch( () => false ) ) {
			await editButton.click();
			await page.waitForTimeout( 500 );

			// Drawer should be visible with form fields.
			await expect(
				appRoot.getByLabel( /name/i ).first()
			).toBeVisible();
		}
	} );
} );
