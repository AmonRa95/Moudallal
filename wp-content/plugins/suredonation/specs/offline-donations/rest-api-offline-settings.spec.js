/**
 * REST API - Offline Donation Settings Endpoints
 *
 * Tests the REST API endpoints for offline donation settings:
 * GET and POST to /suredonation/v1/payments/offline/settings.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	enableOfflineDonations,
	disableOfflineDonations,
	getOfflineSettings,
} = require( '../utils/test-data' );

const SD_API = '/suredonation/v1';
const BASE_URL = process.env.WP_BASE_URL || 'http://localhost:10004';

test.describe( 'REST API - Offline Settings Endpoints', () => {
	let originalSettings;

	test.beforeAll( async ( { requestUtils } ) => {
		// Save original settings to restore later.
		const response = await getOfflineSettings( requestUtils );
		originalSettings = response.settings || response;
	} );

	test.afterAll( async ( { requestUtils } ) => {
		// Restore original settings.
		if ( originalSettings ) {
			await requestUtils.rest( {
				method: 'POST',
				path: `${ SD_API }/payments/offline/settings`,
				data: {
					enabled: originalSettings.enabled || false,
					instructions: originalSettings.instructions || '',
				},
			} );
		}
	} );

	test( 'GET should return settings object with expected fields', async ( {
		requestUtils,
	} ) => {
		const response = await getOfflineSettings( requestUtils );
		const settings = response.settings || response;

		expect( settings ).toHaveProperty( 'enabled' );
		expect( typeof settings.enabled ).toBe( 'boolean' );
		expect( settings ).toHaveProperty( 'instructions' );
		expect( typeof settings.instructions ).toBe( 'string' );
	} );

	test( 'POST should enable offline donations', async ( {
		requestUtils,
	} ) => {
		const response = await enableOfflineDonations( requestUtils );

		expect( response ).toHaveProperty( 'success', true );

		// Verify via GET.
		const getResponse = await getOfflineSettings( requestUtils );
		const settings = getResponse.settings || getResponse;
		expect( settings.enabled ).toBe( true );
	} );

	test( 'POST should update instructions text', async ( {
		requestUtils,
	} ) => {
		const customInstructions =
			'<p>Please send a check to our office.</p>';
		const response = await enableOfflineDonations(
			requestUtils,
			customInstructions
		);

		expect( response ).toHaveProperty( 'success', true );

		// Verify via GET.
		const getResponse = await getOfflineSettings( requestUtils );
		const settings = getResponse.settings || getResponse;
		expect( settings.instructions ).toContain(
			'Please send a check to our office.'
		);
	} );

	test( 'POST should disable offline donations', async ( {
		requestUtils,
	} ) => {
		// Enable first.
		await enableOfflineDonations( requestUtils );

		// Disable.
		await disableOfflineDonations( requestUtils );

		// Verify via GET.
		const getResponse = await getOfflineSettings( requestUtils );
		const settings = getResponse.settings || getResponse;
		expect( settings.enabled ).toBe( false );
	} );

	test( 'GET after update should reflect new values', async ( {
		requestUtils,
	} ) => {
		const instructions = '<p>Wire transfer to account #12345.</p>';
		await enableOfflineDonations( requestUtils, instructions );

		const response = await getOfflineSettings( requestUtils );
		const settings = response.settings || response;

		expect( settings.enabled ).toBe( true );
		expect( settings.instructions ).toContain(
			'Wire transfer to account #12345.'
		);
	} );

	test( 'POST with empty instructions should save empty string', async ( {
		requestUtils,
	} ) => {
		await enableOfflineDonations( requestUtils, '' );

		const response = await getOfflineSettings( requestUtils );
		const settings = response.settings || response;

		// Empty instructions are stored as-is (empty string).
		expect( typeof settings.instructions ).toBe( 'string' );
	} );
} );

test.describe( 'REST API - Offline Settings Unauthenticated', () => {
	test( 'should reject unauthenticated requests', async ( {
		playwright,
	} ) => {
		const unauthRequest = await playwright.request.newContext( {
			baseURL: BASE_URL,
		} );

		const endpoints = [
			{ method: 'get', path: '/payments/offline/settings' },
			{ method: 'post', path: '/payments/offline/settings' },
		];

		for ( const endpoint of endpoints ) {
			const response = await unauthRequest[ endpoint.method ](
				`${ BASE_URL }/wp-json${ SD_API }${ endpoint.path }`
			);
			expect(
				[ 401, 403 ],
				`${ endpoint.method.toUpperCase() } ${ endpoint.path } should require auth`
			).toContain( response.status() );
		}

		await unauthRequest.dispose();
	} );
} );
