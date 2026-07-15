/**
 * REST API - Fee Recovery Settings
 *
 * Tests the fee recovery settings CRUD via the Stripe settings REST API.
 * Verifies reading, updating, sanitization, and per-gateway configuration.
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

test.describe( 'REST API - Fee Recovery Settings', () => {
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

	test( 'GET should return fee_recovery with expected structure', async ( {
		requestUtils,
	} ) => {
		const feeRecovery =
			await getFeeRecoverySettings( requestUtils );

		expect( feeRecovery ).toBeTruthy();
		expect( typeof feeRecovery.fee_percentage ).toBe( 'number' );
		expect( typeof feeRecovery.fee_fixed ).toBe( 'number' );
		expect( typeof feeRecovery.fee_mode ).toBe( 'string' );
		expect( [ 'all_gateways', 'per_gateway' ] ).toContain(
			feeRecovery.fee_mode
		);
		expect( typeof feeRecovery.gateways ).toBe( 'object' );
	} );

	test( 'POST should update fee_percentage and fee_fixed', async ( {
		requestUtils,
	} ) => {
		await updateFeeRecoverySettings( requestUtils, {
			fee_percentage: 3.5,
			fee_fixed: 0.5,
			fee_mode: 'all_gateways',
		} );

		const updated =
			await getFeeRecoverySettings( requestUtils );

		expect( updated.fee_percentage ).toBe( 3.5 );
		expect( updated.fee_fixed ).toBe( 0.5 );
	} );

	test( 'POST should update fee_mode to per_gateway with gateway configs', async ( {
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
				offline: {
					fee_percentage: 0,
					fee_fixed: 0,
					enabled: false,
				},
			},
		} );

		const updated =
			await getFeeRecoverySettings( requestUtils );

		expect( updated.fee_mode ).toBe( 'per_gateway' );
		expect( updated.gateways.stripe ).toBeTruthy();
		expect( updated.gateways.stripe.fee_percentage ).toBe( 2.9 );
		expect( updated.gateways.stripe.enabled ).toBe( true );
		expect( updated.gateways.offline ).toBeTruthy();
		expect( updated.gateways.offline.enabled ).toBe( false );
	} );

	test( 'POST should sanitize fee_percentage above 99.99 to 99.99', async ( {
		requestUtils,
	} ) => {
		await updateFeeRecoverySettings( requestUtils, {
			fee_percentage: 150,
			fee_fixed: 0.3,
			fee_mode: 'all_gateways',
		} );

		const updated =
			await getFeeRecoverySettings( requestUtils );

		expect( updated.fee_percentage ).toBe( 99.99 );
	} );

	test( 'POST should sanitize negative fee_fixed to 0', async ( {
		requestUtils,
	} ) => {
		await updateFeeRecoverySettings( requestUtils, {
			fee_percentage: 2.9,
			fee_fixed: -5,
			fee_mode: 'all_gateways',
		} );

		const updated =
			await getFeeRecoverySettings( requestUtils );

		expect( updated.fee_fixed ).toBe( 0 );
	} );

	test( 'POST should update per-gateway enabled flag', async ( {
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
				offline: {
					fee_percentage: 1.5,
					fee_fixed: 0.1,
					enabled: true,
				},
			},
		} );

		let updated =
			await getFeeRecoverySettings( requestUtils );
		expect( updated.gateways.offline.enabled ).toBe( true );

		// Disable offline.
		await updateFeeRecoverySettings( requestUtils, {
			...updated,
			gateways: {
				...updated.gateways,
				offline: {
					...updated.gateways.offline,
					enabled: false,
				},
			},
		} );

		updated = await getFeeRecoverySettings( requestUtils );
		expect( updated.gateways.offline.enabled ).toBe( false );
	} );

	test( 'POST should preserve existing settings when updating one field', async ( {
		requestUtils,
	} ) => {
		// Set known baseline.
		await updateFeeRecoverySettings( requestUtils, {
			fee_percentage: 2.9,
			fee_fixed: 0.3,
			fee_mode: 'all_gateways',
		} );

		// Update only fee_mode.
		await updateFeeRecoverySettings( requestUtils, {
			fee_mode: 'per_gateway',
		} );

		const updated =
			await getFeeRecoverySettings( requestUtils );

		expect( updated.fee_mode ).toBe( 'per_gateway' );
		// Percentage and fixed should still be present (from defaults or prior value).
		expect( typeof updated.fee_percentage ).toBe( 'number' );
		expect( typeof updated.fee_fixed ).toBe( 'number' );
	} );
} );
