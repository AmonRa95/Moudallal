/**
 * Admin Dashboard - PayPal Gateway Column
 *
 * Tests that PayPal donations display correctly on the admin
 * dashboard/donations listing with the PayPal gateway indicator.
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

test.describe( 'Admin Dashboard - PayPal Gateway Display', () => {
	let testData;

	test.beforeAll( async ( { requestUtils } ) => {
		testData = await seedPayPalTestData( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		if ( testData ) {
			await cleanupPayPalTestData( requestUtils, testData );
		}
	} );

	test( 'should display donations listing with seeded PayPal donations', async ( {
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

	test( 'PayPal donation should show PayPal gateway indicator', async ( {
		page,
	} ) => {
		test.skip(
			! testData?.completedId,
			'No PayPal completed donation seeded'
		);

		await navigateToAdminPage( page, '/donations' );
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );
		await appRoot
			.getByText( 'All Donations' )
			.waitFor( { timeout: 15_000 } );

		// Look for PayPal logo or text in the table.
		// The gateway column may show an img with alt="PayPal" or text "PayPal".
		const paypalIndicator = appRoot
			.locator( 'tbody' )
			.locator(
				'img[alt="PayPal"], img[alt="paypal"], :text("PayPal"), :text("paypal")'
			);

		const count = await paypalIndicator.count();
		if ( count > 0 ) {
			await expect( paypalIndicator.first() ).toBeVisible();
		} else {
			// Fallback: check for PayPal text anywhere in the table body.
			const bodyText = await appRoot
				.locator( 'tbody' )
				.textContent();
			expect( bodyText.toLowerCase() ).toContain( 'paypal' );
		}
	} );

	test( 'should navigate to PayPal donation detail on ID click', async ( {
		page,
	} ) => {
		test.skip(
			! testData?.completedId,
			'No PayPal completed donation seeded'
		);

		await navigateToAdminPage( page, '/donations' );
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );
		await appRoot
			.getByText( 'All Donations' )
			.waitFor( { timeout: 15_000 } );

		// Find the seeded PayPal completed donation link.
		const donationLink = appRoot
			.locator( 'tbody' )
			.getByText( `#${ testData.completedId }`, { exact: true } );

		await expect( donationLink ).toBeVisible( { timeout: 5000 } );
		await donationLink.click();
		await waitForSPANavigation( page );

		const url = page.url();
		expect( url ).toContain(
			`donations/${ testData.completedId }`
		);
	} );

	test( 'PayPal donation detail should show PayPal as payment method', async ( {
		page,
	} ) => {
		test.skip(
			! testData?.completedId,
			'No PayPal completed donation seeded'
		);

		await navigateToAdminPage(
			page,
			`/donations/${ testData.completedId }`
		);
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );
		await appRoot
			.getByText( 'Payment Information' )
			.waitFor( { timeout: 15_000 } );

		// Payment Method row should display "paypal".
		const paymentMethodRow = appRoot
			.locator( 'td:has-text("Payment Method")' )
			.locator( '..' );
		await expect(
			paymentMethodRow.getByText( /paypal/i )
		).toBeVisible();
	} );
} );
