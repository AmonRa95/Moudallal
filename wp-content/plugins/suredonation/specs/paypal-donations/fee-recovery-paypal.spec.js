/**
 * Fee Recovery - PayPal Gateway Settings
 *
 * Tests per-gateway fee recovery settings for PayPal, verifying
 * that PayPal-specific fee configuration can be read, updated,
 * and persists independently of other gateway settings.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	getFeeRecoverySettings,
	updateFeeRecoverySettings,
} = require( '../utils/test-data' );

const testEnv = {
	originalSettings: null,
};

test.describe( 'Fee Recovery - PayPal Gateway', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		// Save original settings for restoration.
		testEnv.originalSettings =
			await getFeeRecoverySettings( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		// Restore original settings.
		if ( testEnv.originalSettings ) {
			await updateFeeRecoverySettings(
				requestUtils,
				testEnv.originalSettings
			);
		}
	} );

	test( 'GET should include gateways.paypal in fee settings', async ( {
		requestUtils,
	} ) => {
		// Set per_gateway mode with PayPal config to ensure it exists.
		await updateFeeRecoverySettings( requestUtils, {
			fee_percentage: 2.9,
			fee_fixed: 0.3,
			fee_mode: 'per_gateway',
			gateways: {
				stripe: {
					fee_percentage: 2.9,
					fee_fixed: 0.3,
					enabled: true,
				},
				paypal: {
					fee_percentage: 3.49,
					fee_fixed: 0.49,
					enabled: true,
				},
			},
		} );

		const feeRecovery =
			await getFeeRecoverySettings( requestUtils );

		expect( feeRecovery.gateways ).toBeTruthy();
		expect( feeRecovery.gateways.paypal ).toBeTruthy();
		expect( feeRecovery.gateways.paypal.fee_percentage ).toBe( 3.49 );
		expect( feeRecovery.gateways.paypal.fee_fixed ).toBe( 0.49 );
		expect( feeRecovery.gateways.paypal.enabled ).toBe( true );
	} );

	test( 'POST should update PayPal-specific fee configuration', async ( {
		requestUtils,
	} ) => {
		await updateFeeRecoverySettings( requestUtils, {
			fee_percentage: 2.9,
			fee_fixed: 0.3,
			fee_mode: 'per_gateway',
			gateways: {
				stripe: {
					fee_percentage: 2.9,
					fee_fixed: 0.3,
					enabled: true,
				},
				paypal: {
					fee_percentage: 4.0,
					fee_fixed: 0.6,
					enabled: true,
				},
			},
		} );

		const updated =
			await getFeeRecoverySettings( requestUtils );

		expect( updated.gateways.paypal.fee_percentage ).toBe( 4.0 );
		expect( updated.gateways.paypal.fee_fixed ).toBe( 0.6 );
	} );

	test( 'PayPal fee settings should persist independently of Stripe', async ( {
		requestUtils,
	} ) => {
		// Set both gateways with distinct values.
		await updateFeeRecoverySettings( requestUtils, {
			fee_percentage: 2.9,
			fee_fixed: 0.3,
			fee_mode: 'per_gateway',
			gateways: {
				stripe: {
					fee_percentage: 2.9,
					fee_fixed: 0.3,
					enabled: true,
				},
				paypal: {
					fee_percentage: 3.49,
					fee_fixed: 0.49,
					enabled: true,
				},
			},
		} );

		// Update only Stripe settings.
		const current =
			await getFeeRecoverySettings( requestUtils );
		await updateFeeRecoverySettings( requestUtils, {
			...current,
			gateways: {
				...current.gateways,
				stripe: {
					...current.gateways.stripe,
					fee_percentage: 5.0,
				},
			},
		} );

		// PayPal settings should remain unchanged.
		const afterUpdate =
			await getFeeRecoverySettings( requestUtils );

		expect( afterUpdate.gateways.stripe.fee_percentage ).toBe( 5.0 );
		expect( afterUpdate.gateways.paypal.fee_percentage ).toBe( 3.49 );
		expect( afterUpdate.gateways.paypal.fee_fixed ).toBe( 0.49 );
	} );

	test( 'POST should toggle PayPal fee enabled flag independently', async ( {
		requestUtils,
	} ) => {
		// Enable PayPal fees.
		await updateFeeRecoverySettings( requestUtils, {
			fee_percentage: 2.9,
			fee_fixed: 0.3,
			fee_mode: 'per_gateway',
			gateways: {
				stripe: {
					fee_percentage: 2.9,
					fee_fixed: 0.3,
					enabled: true,
				},
				paypal: {
					fee_percentage: 3.49,
					fee_fixed: 0.49,
					enabled: true,
				},
			},
		} );

		let updated =
			await getFeeRecoverySettings( requestUtils );
		expect( updated.gateways.paypal.enabled ).toBe( true );

		// Disable PayPal fees only.
		await updateFeeRecoverySettings( requestUtils, {
			...updated,
			gateways: {
				...updated.gateways,
				paypal: {
					...updated.gateways.paypal,
					enabled: false,
				},
			},
		} );

		updated = await getFeeRecoverySettings( requestUtils );
		expect( updated.gateways.paypal.enabled ).toBe( false );
		// Stripe should still be enabled.
		expect( updated.gateways.stripe.enabled ).toBe( true );
	} );
} );
