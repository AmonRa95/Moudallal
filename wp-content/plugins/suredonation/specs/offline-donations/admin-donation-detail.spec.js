/**
 * Admin Donation Detail - Offline Donations
 *
 * Tests the donation detail view for offline donations,
 * including status badges, Mark as Complete flow, and
 * absence of Stripe-specific UI elements.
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

test.describe( 'Donation Detail - Offline Donations', () => {
	let testData;

	test.beforeAll( async ( { requestUtils } ) => {
		testData = await seedOfflineTestData( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		if ( testData ) {
			await cleanupOfflineTestData( requestUtils, testData );
		}
	} );

	/**
	 * Navigate to the seeded offline pending donation's detail page.
	 */
	async function navigateToOfflinePending( page ) {
		await navigateToAdminPage(
			page,
			`/donations/${ testData.offlinePendingId }`
		);
		await waitForSPANavigation( page );
		return page.locator( '#suredonation-admin-root' );
	}

	test( 'should display donation detail page for offline pending donation', async ( {
		page,
	} ) => {
		test.skip( ! testData?.offlinePendingId, 'No offline pending donation seeded' );

		const appRoot = await navigateToOfflinePending( page );

		// The heading uses Text size={24} — match the larger element.
		await expect(
			appRoot
				.locator( 'p.text-2xl, h1, h2' )
				.filter( {
					hasText: `Donation #${ testData.offlinePendingId }`,
				} )
				.first()
		).toBeVisible( { timeout: 15_000 } );
	} );

	test( 'should show Donation Details heading', async ( { page } ) => {
		test.skip( ! testData?.offlinePendingId, 'No offline pending donation seeded' );

		const appRoot = await navigateToOfflinePending( page );

		await expect(
			appRoot.getByText( 'Donation Details' )
		).toBeVisible( { timeout: 15_000 } );
	} );

	test( 'should show Pending status badge', async ( { page } ) => {
		test.skip( ! testData?.offlinePendingId, 'No offline pending donation seeded' );

		const appRoot = await navigateToOfflinePending( page );
		await appRoot
			.getByText( 'Donation Details' )
			.waitFor( { timeout: 15_000 } );

		await expect(
			appRoot.getByText( 'Pending', { exact: true } ).first()
		).toBeVisible();
	} );

	test( 'should show Mark as Complete button for pending offline donation', async ( {
		page,
	} ) => {
		test.skip( ! testData?.offlinePendingId, 'No offline pending donation seeded' );

		const appRoot = await navigateToOfflinePending( page );
		await appRoot
			.getByText( 'Donation Details' )
			.waitFor( { timeout: 15_000 } );

		await expect(
			appRoot.getByRole( 'button', { name: /Mark as Complete/i } )
		).toBeVisible( { timeout: 5000 } );
	} );

	test( 'should NOT show View In Stripe button for offline donations', async ( {
		page,
	} ) => {
		test.skip( ! testData?.offlinePendingId, 'No offline pending donation seeded' );

		const appRoot = await navigateToOfflinePending( page );
		await appRoot
			.getByText( 'Payment Information' )
			.waitFor( { timeout: 15_000 } );

		await expect(
			appRoot.getByRole( 'button', { name: /View In Stripe/i } )
		).not.toBeVisible( { timeout: 3000 } );
	} );

	test( 'should NOT show Customer ID row for offline donations', async ( {
		page,
	} ) => {
		test.skip( ! testData?.offlinePendingId, 'No offline pending donation seeded' );

		const appRoot = await navigateToOfflinePending( page );
		await appRoot
			.getByText( 'Payment Information' )
			.waitFor( { timeout: 15_000 } );

		await expect(
			appRoot.getByText( 'Customer ID' )
		).not.toBeVisible( { timeout: 3000 } );
	} );

	test( 'should show Payment Method as offline', async ( { page } ) => {
		test.skip( ! testData?.offlinePendingId, 'No offline pending donation seeded' );

		const appRoot = await navigateToOfflinePending( page );
		await appRoot
			.getByText( 'Payment Information' )
			.waitFor( { timeout: 15_000 } );

		// Payment Method row should display "offline".
		const paymentMethodRow = appRoot
			.locator( 'td:has-text("Payment Method")' )
			.locator( '..' );
		await expect(
			paymentMethodRow.getByText( /offline/i )
		).toBeVisible();
	} );

	test( 'Mark as Complete should update status to Completed', async ( {
		page,
	} ) => {
		test.skip( ! testData?.offlinePendingId, 'No offline pending donation seeded' );

		const appRoot = await navigateToOfflinePending( page );
		await appRoot
			.getByText( 'Donation Details' )
			.waitFor( { timeout: 15_000 } );

		// Click Mark as Complete and wait for the status API call.
		const markCompleteButton = appRoot.getByRole( 'button', {
			name: /Mark as Complete/i,
		} );
		await Promise.all( [
			page.waitForResponse(
				( resp ) =>
					resp.url().includes( '/status' ) &&
					resp.request().method() === 'PUT',
				{ timeout: 30_000 }
			),
			markCompleteButton.click(),
		] );

		// Reload to ensure fresh data — React Query cache invalidation
		// may not re-render in slower CI environments.
		await page.reload( { waitUntil: 'domcontentloaded' } );
		await waitForSPANavigation( page );

		const refreshedRoot = page.locator( '#suredonation-admin-root' );
		await refreshedRoot
			.getByText( 'Donation Details' )
			.waitFor( { timeout: 15_000 } );

		// Status should now show "Completed".
		await expect(
			refreshedRoot.getByText( 'Completed', { exact: true } ).first()
		).toBeVisible( { timeout: 10_000 } );

		// Mark as Complete button should no longer be visible.
		await expect(
			refreshedRoot.getByRole( 'button', { name: /Mark as Complete/i } )
		).not.toBeVisible( { timeout: 5000 } );
	} );
} );
