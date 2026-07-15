/**
 * Frontend Donation Form - Fee Recovery (All Gateways Mode)
 *
 * Tests the cover fees checkbox rendering and fee calculation on the
 * frontend donation form when fee mode is "all_gateways".
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	enableOfflineDonations,
	disableOfflineDonations,
	getFeeRecoverySettings,
	updateFeeRecoverySettings,
	createFeeRecoveryFormPage,
	cleanupFeeRecoveryFormPage,
} = require( '../utils/test-data' );

/**
 * Calculate expected fee using the passthrough formula.
 *
 * @param {number} base       Base donation amount.
 * @param {number} percentage Fee percentage (e.g., 2.9).
 * @param {number} fixed      Fixed fee (e.g., 0.30).
 * @return {number} Expected fee rounded to 2 decimal places.
 */
function expectedFee( base, percentage, fixed ) {
	const rate = percentage / 100;
	if ( rate >= 1 ) {
		return 0;
	}
	const total = ( base + fixed ) / ( 1 - rate );
	return Math.round( ( total - base ) * 100 ) / 100;
}

const testEnv = {
	formUrl: '',
	createdFormData: null,
	originalFeeSettings: null,
};

test.describe( 'Frontend - Fee Recovery (All Gateways Mode)', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		// Save original settings.
		testEnv.originalFeeSettings =
			await getFeeRecoverySettings( requestUtils );

		// Set known fee recovery settings.
		await updateFeeRecoverySettings( requestUtils, {
			fee_percentage: 2.9,
			fee_fixed: 0.3,
			fee_mode: 'all_gateways',
		} );

		await enableOfflineDonations( requestUtils );

		// Create form page with cover-fees block (custom, not global defaults).
		testEnv.createdFormData = await createFeeRecoveryFormPage(
			requestUtils,
			{
				useGlobalDefaults: false,
				feePercentage: 2.9,
				feeFixed: 0.3,
				feeMode: 'all_gateways',
			}
		);
		testEnv.formUrl = testEnv.createdFormData.pageUrl;
	} );

	test.afterAll( async ( { requestUtils } ) => {
		if ( testEnv.createdFormData ) {
			await cleanupFeeRecoveryFormPage(
				requestUtils,
				testEnv.createdFormData
			);
		}
		if ( testEnv.originalFeeSettings ) {
			await updateFeeRecoverySettings(
				requestUtils,
				testEnv.originalFeeSettings
			);
		}
		await disableOfflineDonations( requestUtils );
	} );

	test( 'should render cover fees checkbox on the form', async ( {
		page,
	} ) => {
		await page.goto( testEnv.formUrl );

		const form = page.locator( '.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		const checkbox = form.locator( '.sd-cover-fees-input' );
		await expect( checkbox ).toBeVisible( { timeout: 10_000 } );
	} );

	test( 'should display fee amount next to checkbox label', async ( {
		page,
	} ) => {
		await page.goto( testEnv.formUrl );

		const form = page.locator( '.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		// Select a preset amount.
		await form.getByRole( 'radio', { name: '$50' } ).click();

		// Wait for fee display to update.
		const feeAmount = form.locator( '.sd-cover-fees-amount' );
		await expect( feeAmount ).toBeVisible( { timeout: 10_000 } );

		const feeText = await feeAmount.textContent();
		expect( feeText.trim().length ).toBeGreaterThan( 0 );
		// Should contain a dollar amount in parentheses.
		expect( feeText ).toMatch( /\(\$[\d.]+\)/ );
	} );

	test( 'should have correct data attributes on checkbox', async ( {
		page,
	} ) => {
		await page.goto( testEnv.formUrl );

		const form = page.locator( '.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		const checkbox = form.locator( '.sd-cover-fees-input' );
		await expect( checkbox ).toBeVisible( { timeout: 10_000 } );

		const feePercentage =
			await checkbox.getAttribute( 'data-fee-percentage' );
		const feeFixed =
			await checkbox.getAttribute( 'data-fee-fixed' );
		const feeMode =
			await checkbox.getAttribute( 'data-fee-mode' );

		expect( parseFloat( feePercentage ) ).toBe( 2.9 );
		expect( parseFloat( feeFixed ) ).toBeCloseTo( 0.3, 1 );
		expect( feeMode ).toBe( 'all_gateways' );
	} );

	test( 'should update amount display with fee breakdown when checkbox is checked', async ( {
		page,
	} ) => {
		await page.goto( testEnv.formUrl );

		const form = page.locator( '.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		// Select $50.
		await form.getByRole( 'radio', { name: '$50' } ).click();

		// Check cover fees.
		const checkbox = form.locator( '.sd-cover-fees-input' );
		await checkbox.check();

		// Wait for display to update.
		await page.waitForTimeout( 500 );

		// Amount display should show fee breakdown.
		const amountDisplay = form.locator( '.sd-payment-value' );
		const displayText = await amountDisplay.textContent();

		// Should contain "processing fee" text.
		expect( displayText.toLowerCase() ).toContain(
			'processing fee'
		);

		// Should show the fee amount.
		const fee = expectedFee( 50, 2.9, 0.3 );
		expect( displayText ).toContain( `$${ fee.toFixed( 2 ) }` );
	} );

	test( 'should remove fee from total when checkbox is unchecked', async ( {
		page,
	} ) => {
		await page.goto( testEnv.formUrl );

		const form = page.locator( '.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		// Select $50.
		await form.getByRole( 'radio', { name: '$50' } ).click();

		const checkbox = form.locator( '.sd-cover-fees-input' );

		// Check then uncheck.
		await checkbox.check();
		await page.waitForTimeout( 300 );
		await checkbox.uncheck();
		await page.waitForTimeout( 300 );

		// Amount display should NOT show fee breakdown.
		const amountDisplay = form.locator( '.sd-payment-value' );
		const displayText = await amountDisplay.textContent();

		expect( displayText.toLowerCase() ).not.toContain(
			'processing fee'
		);
	} );

	test( 'should update fee display when donation amount changes', async ( {
		page,
	} ) => {
		await page.goto( testEnv.formUrl );

		const form = page.locator( '.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		const feeAmount = form.locator( '.sd-cover-fees-amount' );

		// Select $50 and note the fee.
		await form.getByRole( 'radio', { name: '$50' } ).click();
		await page.waitForTimeout( 500 );

		const fee50Text = await feeAmount.textContent();

		// Switch to $100.
		const radio100 = form.getByRole( 'radio', { name: '$100' } );
		if (
			await radio100
				.isVisible( { timeout: 3000 } )
				.catch( () => false )
		) {
			await radio100.click();
			await page.waitForTimeout( 500 );

			const fee100Text = await feeAmount.textContent();

			// Fee should be different (higher) for $100.
			expect( fee100Text ).not.toBe( fee50Text );
		} else {
			// Try $250 if $100 is not available.
			const radio250 = form.getByRole( 'radio', {
				name: '$250',
			} );
			if (
				await radio250
					.isVisible( { timeout: 3000 } )
					.catch( () => false )
			) {
				await radio250.click();
				await page.waitForTimeout( 500 );

				const fee250Text = await feeAmount.textContent();
				expect( fee250Text ).not.toBe( fee50Text );
			}
		}
	} );

	test( 'should match passthrough formula for fee calculation', async ( {
		page,
	} ) => {
		await page.goto( testEnv.formUrl );

		const form = page.locator( '.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		// Select $50.
		await form.getByRole( 'radio', { name: '$50' } ).click();
		await page.waitForTimeout( 500 );

		const feeAmount = form.locator( '.sd-cover-fees-amount' );
		const feeText = await feeAmount.textContent();

		// Extract the fee value from text like "($1.80)".
		const match = feeText.match( /\$(\d+\.\d{2})/ );
		expect( match ).toBeTruthy();

		const displayedFee = parseFloat( match[ 1 ] );
		const expected = expectedFee( 50, 2.9, 0.3 );

		// Should match within 0.01 (rounding tolerance).
		expect( Math.abs( displayedFee - expected ) ).toBeLessThanOrEqual(
			0.01
		);
	} );
} );
