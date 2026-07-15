/**
 * Admin Donation Detail - PayPal Donations
 *
 * Tests the donation detail view for PayPal donations,
 * including payment method display, View In PayPal button,
 * subscription ID label, and absence of Stripe-specific UI.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	navigateToAdminPage,
	waitForSPANavigation,
} = require( '../utils/helpers' );
const {
	seedPayPalTestData,
	cleanupPayPalTestData,
} = require( '../utils/test-data' );

test.describe( 'Donation Detail - PayPal Donations', () => {
	let testData;

	test.beforeAll( async ( { requestUtils } ) => {
		testData = await seedPayPalTestData( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		if ( testData ) {
			await cleanupPayPalTestData( requestUtils, testData );
		}
	} );

	/**
	 * Navigate to the seeded PayPal completed donation's detail page.
	 *
	 * @param {import('@playwright/test').Page} page       Playwright page.
	 * @param {number}                          donationId Donation ID.
	 * @return {Promise<import('@playwright/test').Locator>} App root locator.
	 */
	async function navigateToDonationDetail( page, donationId ) {
		await navigateToAdminPage( page, `/donations/${ donationId }` );
		await waitForSPANavigation( page );
		return page.locator( '#suredonation-admin-root' );
	}

	test( 'should display Payment Information heading', async ( {
		page,
	} ) => {
		test.skip(
			! testData?.completedId,
			'No PayPal completed donation seeded'
		);

		const appRoot = await navigateToDonationDetail(
			page,
			testData.completedId
		);

		await expect(
			appRoot.getByText( 'Payment Information' )
		).toBeVisible( { timeout: 15_000 } );
	} );

	test( 'should show paypal as Payment Method', async ( { page } ) => {
		test.skip(
			! testData?.completedId,
			'No PayPal completed donation seeded'
		);

		const appRoot = await navigateToDonationDetail(
			page,
			testData.completedId
		);
		await appRoot
			.getByText( 'Payment Information' )
			.waitFor( { timeout: 15_000 } );

		// Payment Method row should display "paypal" (may be capitalized in UI).
		const paymentMethodRow = appRoot
			.locator( 'td:has-text("Payment Method")' )
			.locator( '..' );
		await expect(
			paymentMethodRow.getByText( /paypal/i )
		).toBeVisible();
	} );

	test( 'should show View In PayPal button', async ( { page } ) => {
		test.skip(
			! testData?.completedId,
			'No PayPal completed donation seeded'
		);

		const appRoot = await navigateToDonationDetail(
			page,
			testData.completedId
		);
		await appRoot
			.getByText( 'Payment Information' )
			.waitFor( { timeout: 15_000 } );

		await expect(
			appRoot.getByRole( 'button', { name: /View In PayPal/i } ).or(
				appRoot.getByRole( 'link', { name: /View In PayPal/i } )
			)
		).toBeVisible( { timeout: 10_000 } );
	} );

	test( 'should NOT show View In Stripe button', async ( { page } ) => {
		test.skip(
			! testData?.completedId,
			'No PayPal completed donation seeded'
		);

		const appRoot = await navigateToDonationDetail(
			page,
			testData.completedId
		);
		await appRoot
			.getByText( 'Payment Information' )
			.waitFor( { timeout: 15_000 } );

		await expect(
			appRoot.getByRole( 'button', { name: /View In Stripe/i } )
		).not.toBeVisible( { timeout: 3000 } );
	} );

	// Note: "PayPal Subscription ID" label test is in the pro plugin's
	// admin-subscription-detail-paypal.spec.js since subscription fields
	// require the pro plugin's REST API filters to be stored.

	test( 'should display donation amount and currency', async ( {
		page,
	} ) => {
		test.skip(
			! testData?.completedId,
			'No PayPal completed donation seeded'
		);

		const appRoot = await navigateToDonationDetail(
			page,
			testData.completedId
		);
		await appRoot
			.getByText( 'Payment Information' )
			.waitFor( { timeout: 15_000 } );

		// The completed donation is $30. Look for the amount in the detail view.
		// Amount may be formatted as "$30.00" or "30.00".
		await expect(
			appRoot.getByText( /\$?30\.00/ ).first()
		).toBeVisible( { timeout: 10_000 } );
	} );

	test( 'should display pending status for pending PayPal donation', async ( {
		page,
	} ) => {
		test.skip(
			! testData?.pendingId,
			'No PayPal pending donation seeded'
		);

		const appRoot = await navigateToDonationDetail(
			page,
			testData.pendingId
		);
		await appRoot
			.getByText( 'Donation Details' )
			.waitFor( { timeout: 15_000 } );

		await expect(
			appRoot.getByText( 'Pending', { exact: true } ).first()
		).toBeVisible();
	} );
} );
