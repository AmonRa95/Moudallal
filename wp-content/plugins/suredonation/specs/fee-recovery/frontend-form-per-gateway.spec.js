/**
 * Frontend Donation Form - Fee Recovery (Per Gateway Mode)
 *
 * Tests the cover fees checkbox rendering when fee mode is "per_gateway".
 * Verifies gateway-specific fee rates, visibility toggling, and
 * data attributes for per-gateway configuration.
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
 * @param {number} percentage Fee percentage (e.g., 1.5).
 * @param {number} fixed      Fixed fee (e.g., 0.10).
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
	formEnabledUrl: '',
	formDisabledUrl: '',
	createdFormEnabled: null,
	createdFormDisabled: null,
	originalFeeSettings: null,
};

test.describe( 'Frontend - Fee Recovery (Per Gateway Mode)', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		testEnv.originalFeeSettings =
			await getFeeRecoverySettings( requestUtils );

		await enableOfflineDonations( requestUtils );

		// Form A: per_gateway mode, offline enabled with 1.5% + $0.10.
		testEnv.createdFormEnabled = await createFeeRecoveryFormPage(
			requestUtils,
			{
				useGlobalDefaults: false,
				feeMode: 'per_gateway',
				feePercentage: 2.9,
				feeFixed: 0.3,
				gatewayFees: {
					stripe: {
						fee_percentage: 2.9,
						fee_fixed: 0.3,
						enabled: true,
					},
					offline: {
						fee_percentage: 1.5,
						fee_fixed: 0.1,
						enabled: true,
					},
				},
			}
		);
		testEnv.formEnabledUrl = testEnv.createdFormEnabled.pageUrl;

		// Form B: per_gateway mode, offline disabled.
		testEnv.createdFormDisabled = await createFeeRecoveryFormPage(
			requestUtils,
			{
				useGlobalDefaults: false,
				feeMode: 'per_gateway',
				feePercentage: 2.9,
				feeFixed: 0.3,
				gatewayFees: {
					stripe: {
						fee_percentage: 2.9,
						fee_fixed: 0.3,
						enabled: true,
					},
					offline: {
						fee_percentage: 0,
						fee_fixed: 0,
						enabled: false,
					},
				},
			}
		);
		testEnv.formDisabledUrl = testEnv.createdFormDisabled.pageUrl;
	} );

	test.afterAll( async ( { requestUtils } ) => {
		if ( testEnv.createdFormEnabled ) {
			await cleanupFeeRecoveryFormPage(
				requestUtils,
				testEnv.createdFormEnabled
			);
		}
		if ( testEnv.createdFormDisabled ) {
			await cleanupFeeRecoveryFormPage(
				requestUtils,
				testEnv.createdFormDisabled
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

	test( 'should show cover fees checkbox when gateway has fees enabled', async ( {
		page,
	} ) => {
		await page.goto( testEnv.formEnabledUrl );

		const form = page.locator( '.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		const checkbox = form.locator( '.sd-cover-fees-input' );
		await expect( checkbox ).toBeVisible( { timeout: 10_000 } );
	} );

	test( 'should hide cover fees block when gateway fees are disabled', async ( {
		page,
	} ) => {
		await page.goto( testEnv.formDisabledUrl );

		const form = page.locator( '.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		// Wait for JS to initialize and set display:none.
		await page.waitForTimeout( 2000 );

		// The cover-fees block should be hidden (display: none).
		const coverFeesBlock = form.locator( '.sd-cover-fees-block' );

		if (
			await coverFeesBlock
				.isVisible( { timeout: 3000 } )
				.catch( () => false )
		) {
			// Block exists but should have display:none.
			const display = await coverFeesBlock.evaluate(
				( el ) => window.getComputedStyle( el ).display
			);
			expect( display ).toBe( 'none' );
		}
		// If block isn't found at all, that's also acceptable — fees are hidden.
	} );

	test( 'should show gateway-specific fee rates', async ( { page } ) => {
		await page.goto( testEnv.formEnabledUrl );

		const form = page.locator( '.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		// Select $50.
		await form.getByRole( 'radio', { name: '$50' } ).click();
		await page.waitForTimeout( 500 );

		const feeAmount = form.locator( '.sd-cover-fees-amount' );
		const feeText = await feeAmount.textContent();

		// Extract displayed fee.
		const match = feeText.match( /\$(\d+\.\d{2})/ );
		expect( match ).toBeTruthy();

		const displayedFee = parseFloat( match[ 1 ] );

		// Should match offline gateway rates (1.5% + $0.10), not global (2.9% + $0.30).
		const expected = expectedFee( 50, 1.5, 0.1 );

		expect( Math.abs( displayedFee - expected ) ).toBeLessThanOrEqual(
			0.01
		);
	} );

	test( 'should have per-gateway data attributes on checkbox', async ( {
		page,
	} ) => {
		await page.goto( testEnv.formEnabledUrl );

		const form = page.locator( '.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		const checkbox = form.locator( '.sd-cover-fees-input' );
		await expect( checkbox ).toBeVisible( { timeout: 10_000 } );

		const feeMode =
			await checkbox.getAttribute( 'data-fee-mode' );
		expect( feeMode ).toBe( 'per_gateway' );

		const gatewayFeesAttr =
			await checkbox.getAttribute( 'data-gateway-fees' );
		expect( gatewayFeesAttr ).toBeTruthy();

		// Should be valid JSON.
		const gatewayFees = JSON.parse( gatewayFeesAttr );
		expect( typeof gatewayFees ).toBe( 'object' );

		// Should have offline gateway config.
		expect( gatewayFees.offline ).toBeTruthy();
		expect( gatewayFees.offline.enabled ).not.toBe( false );
	} );

	test( 'should hide checkbox for disabled gateway in multi-gateway form', async ( {
		page,
		requestUtils,
	} ) => {
		// This test uses a form with both stripe+offline, where offline is disabled.
		// Only works if Stripe is connected. Skip otherwise.
		const stripeSettings = await requestUtils
			.rest( {
				method: 'GET',
				path: '/suredonation/v1/payments/stripe/settings',
			} )
			.catch( () => null );

		const settings = stripeSettings?.settings || stripeSettings;
		const stripeConnected = settings?.account_id || settings?.test_publishable_key;

		if ( ! stripeConnected ) {
			test.skip(
				true,
				'Stripe not connected — multi-gateway test requires Stripe'
			);
			return;
		}

		// Create a multi-gateway form with offline fees disabled.
		const multiGatewayForm = await createFeeRecoveryFormPage(
			requestUtils,
			{
				paymentMethods: [ 'stripe', 'offline' ],
				useGlobalDefaults: false,
				feeMode: 'per_gateway',
				gatewayFees: {
					stripe: {
						fee_percentage: 2.9,
						fee_fixed: 0.3,
						enabled: true,
					},
					offline: {
						fee_percentage: 0,
						fee_fixed: 0,
						enabled: false,
					},
				},
			}
		);

		try {
			await page.goto( multiGatewayForm.pageUrl );

			const form = page.locator( '.sd-form' );
			await form.waitFor( { timeout: 15_000 } );

			// Switch to offline gateway.
			const offlineRadio = form.locator(
				'.sd-payment-method-radio[value="offline"]'
			);
			if (
				await offlineRadio
					.isVisible( { timeout: 5000 } )
					.catch( () => false )
			) {
				await offlineRadio.click();
				await page.waitForTimeout( 1000 );

				// Cover fees block should be hidden.
				const coverFeesBlock = form.locator(
					'.sd-cover-fees-block'
				);
				if (
					await coverFeesBlock.count().catch( () => 0 )
				) {
					const display = await coverFeesBlock.evaluate(
						( el ) =>
							window.getComputedStyle( el ).display
					);
					expect( display ).toBe( 'none' );
				}
			}
		} finally {
			await cleanupFeeRecoveryFormPage(
				requestUtils,
				multiGatewayForm
			);
		}
	} );
} );
