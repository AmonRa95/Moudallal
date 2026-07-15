/**
 * Admin Donors Listing Page.
 *
 * Tests the donors listing page including stat cards,
 * search, filters, export, and navigation.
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

test.describe( 'Donors Listing Page', () => {
	let testData;

	test.beforeAll( async ( { requestUtils } ) => {
		testData = await seedDonorTestData( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		if ( testData ) {
			await cleanupDonorTestData( requestUtils, testData );
		}
	} );

	test( 'should display donors listing with stat cards', async ( {
		page,
	} ) => {
		await navigateToAdminPage( page, '/donors' );
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );

		// Stat cards should be visible.
		await expect(
			appRoot.getByText( 'Total Donors' )
		).toBeVisible( { timeout: 15_000 } );
		await expect(
			appRoot.getByText( 'Total Donated' )
		).toBeVisible();
		await expect(
			appRoot.getByText( 'Average Donation' )
		).toBeVisible();
	} );

	test( 'should display donors in the table', async ( {
		page,
	} ) => {
		await navigateToAdminPage( page, '/donors' );
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );
		await appRoot
			.getByText( 'Total Donors' )
			.waitFor( { timeout: 15_000 } );

		// Table should have donor rows.
		const tableBody = appRoot.locator( 'tbody' );
		await expect( tableBody ).toBeVisible( { timeout: 5000 } );

		const rows = await tableBody.locator( 'tr' ).count();
		expect( rows ).toBeGreaterThanOrEqual( 1 );
	} );

	test( 'should search donors by name', async ( { page } ) => {
		test.skip( ! testData?.donorA?.id, 'No donor A seeded' );

		await navigateToAdminPage( page, '/donors' );
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );
		await appRoot
			.getByText( 'Total Donors' )
			.waitFor( { timeout: 15_000 } );

		// Type in search box and press Enter to trigger search.
		const searchInput = appRoot.getByPlaceholder( /search/i );
		await searchInput.fill( 'Donor Alpha' );
		await searchInput.press( 'Enter' );
		await waitForSPANavigation( page );

		// Should show matching donor.
		await expect(
			appRoot.getByText( testData.donorA.name )
		).toBeVisible( { timeout: 10_000 } );
	} );

	test( 'should search donors by email', async ( { page } ) => {
		test.skip( ! testData?.donorB?.id, 'No donor B seeded' );

		await navigateToAdminPage( page, '/donors' );
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );
		await appRoot
			.getByText( 'Total Donors' )
			.waitFor( { timeout: 15_000 } );

		const searchInput = appRoot.getByPlaceholder( /search/i );
		await searchInput.fill( testData.donorB.email );
		await searchInput.press( 'Enter' );
		await waitForSPANavigation( page );

		await expect(
			appRoot.getByText( testData.donorB.name )
		).toBeVisible( { timeout: 10_000 } );
	} );

	test( 'should navigate to donor detail on row click', async ( {
		page,
	} ) => {
		test.skip( ! testData?.donorA?.id, 'No donor A seeded' );

		await navigateToAdminPage( page, '/donors' );
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );
		await appRoot
			.getByText( 'Total Donors' )
			.waitFor( { timeout: 15_000 } );

		// Click on donor name.
		const donorLink = appRoot
			.locator( 'tbody' )
			.getByText( testData.donorA.name )
			.first();
		await donorLink.click();
		await waitForSPANavigation( page );

		const url = page.url();
		expect( url ).toContain( `donors/${ testData.donorA.id }` );
	} );

	test( 'should export donors CSV', async ( { page } ) => {
		await navigateToAdminPage( page, '/donors' );
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );
		await appRoot
			.getByText( 'Total Donors' )
			.waitFor( { timeout: 15_000 } );

		// Click export button and verify download starts.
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

	test( 'should filter donors when searching', async ( {
		page,
	} ) => {
		await navigateToAdminPage( page, '/donors' );
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );
		await appRoot
			.getByText( 'Total Donors' )
			.waitFor( { timeout: 15_000 } );

		// Count initial rows.
		const tableBody = appRoot.locator( 'tbody' );
		await expect( tableBody ).toBeVisible( { timeout: 5000 } );
		const initialRows = await tableBody.locator( 'tr' ).count();

		// Search for a non-existent term.
		const searchInput = appRoot.getByPlaceholder( /search/i );
		await searchInput.fill( 'nonexistent-donor-xyz-12345' );
		await searchInput.press( 'Enter' );
		await page.waitForTimeout( 2000 );

		// After search, rows should be fewer or an empty message should appear.
		const afterRows = await tableBody.locator( 'tr' ).count().catch( () => 0 );
		const hasEmptyMsg = await appRoot.getByText( /no donors|no results/i ).isVisible( { timeout: 2000 } ).catch( () => false );

		expect( afterRows < initialRows || hasEmptyMsg ).toBeTruthy();
	} );
} );
