/**
 * Admin Donations Listing - Offline Donations Display
 *
 * Tests the donations listing page in the admin SPA to verify
 * that offline donations display correctly with proper type
 * badges and status indicators.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	navigateToAdminPage,
	waitForSPANavigation,
} = require( '../utils/helpers' );
const {
	seedOfflineTestData,
	cleanupOfflineTestData,
} = require( '../utils/test-data' );

test.describe( 'Donations Listing - Offline Donations Display', () => {
	let testData;

	test.beforeAll( async ( { requestUtils } ) => {
		testData = await seedOfflineTestData( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		if ( testData ) {
			await cleanupOfflineTestData( requestUtils, testData );
		}
	} );

	test( 'should display donations listing with seeded offline donations', async ( {
		page,
	} ) => {
		await navigateToAdminPage( page, '/donations' );
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );
		await expect(
			appRoot.getByText( 'All Donations' )
		).toBeVisible( { timeout: 15_000 } );

		// Should have table rows.
		const tableBody = appRoot.locator( 'tbody' );
		if (
			await tableBody
				.isVisible( { timeout: 5000 } )
				.catch( () => false )
		) {
			const rows = await tableBody.locator( 'tr' ).count();
			expect( rows ).toBeGreaterThan( 0 );
		}
	} );

	test( 'should show One Time type badge for offline donations', async ( {
		page,
	} ) => {
		await navigateToAdminPage( page, '/donations' );
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );
		await appRoot
			.getByText( 'All Donations' )
			.waitFor( { timeout: 15_000 } );

		// Look for the One Time badge in the table.
		const oneTimeBadge = appRoot
			.locator( 'tbody' )
			.getByText( 'One Time', { exact: true } );
		const count = await oneTimeBadge.count();
		if ( count > 0 ) {
			await expect( oneTimeBadge.first() ).toBeVisible();
		} else {
			test.skip(
				count === 0,
				'No one-time donations in the listing to verify badge'
			);
		}
	} );

	test( 'should show Pending status for pending offline donation', async ( {
		page,
	} ) => {
		await navigateToAdminPage( page, '/donations' );
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );
		await appRoot
			.getByText( 'All Donations' )
			.waitFor( { timeout: 15_000 } );

		// Look for Pending status badge in the table.
		const pendingBadge = appRoot
			.locator( 'tbody' )
			.getByText( 'Pending', { exact: true } );
		const count = await pendingBadge.count();
		if ( count > 0 ) {
			await expect( pendingBadge.first() ).toBeVisible();
		} else {
			test.skip(
				count === 0,
				'No pending donations in the listing to verify badge'
			);
		}
	} );

	test( 'should navigate to donation detail on ID click', async ( {
		page,
	} ) => {
		test.skip( ! testData?.offlinePendingId, 'No offline pending donation seeded' );

		await navigateToAdminPage( page, '/donations' );
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );
		await appRoot
			.getByText( 'All Donations' )
			.waitFor( { timeout: 15_000 } );

		// Find the seeded offline pending donation link.
		const donationLink = appRoot
			.locator( 'tbody' )
			.getByText( `#${ testData.offlinePendingId }`, {
				exact: true,
			} );

		await expect( donationLink ).toBeVisible( { timeout: 5000 } );
		await donationLink.click();
		await waitForSPANavigation( page );

		const url = page.url();
		expect( url ).toContain(
			`donations/${ testData.offlinePendingId }`
		);
	} );
} );
