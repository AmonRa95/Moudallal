/**
 * REST API - Form Validation Settings Endpoint
 *
 * Tests GET and POST to /suredonation/v1/settings/validation: defaults are
 * returned, updates persist, and keys outside the allow-list are ignored.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	getValidationSettings,
	updateValidationSettings,
} = require( '../utils/test-data' );

const MESSAGE_KEYS = [
	'suredonation_input_block_required_text',
	'suredonation_email_block_required_text',
	'suredonation_number_block_required_text',
	'suredonation_valid_email',
	'suredonation_valid_number',
	'suredonation_input_max_length',
	'suredonation_input_min_value',
	'suredonation_input_max_value',
];

test.describe( 'REST API - Form Validation Settings', () => {
	let original;

	test.beforeAll( async ( { requestUtils } ) => {
		const response = await getValidationSettings( requestUtils );
		original = response.settings || response;
	} );

	test.afterAll( async ( { requestUtils } ) => {
		// Restore the original messages for the keys we touched.
		const restore = {};
		for ( const key of MESSAGE_KEYS ) {
			if ( original && typeof original[ key ] === 'string' ) {
				restore[ key ] = original[ key ];
			}
		}
		if ( Object.keys( restore ).length ) {
			await updateValidationSettings( requestUtils, restore );
		}
	} );

	test( 'GET returns every default message key as a non-empty string', async ( {
		requestUtils,
	} ) => {
		const response = await getValidationSettings( requestUtils );
		const settings = response.settings || response;

		for ( const key of MESSAGE_KEYS ) {
			expect( settings ).toHaveProperty( key );
			expect( typeof settings[ key ] ).toBe( 'string' );
			expect( settings[ key ].length ).toBeGreaterThan( 0 );
		}
	} );

	test( 'POST updates a message and it persists', async ( {
		requestUtils,
	} ) => {
		const custom = 'E2E custom required message';

		const response = await updateValidationSettings( requestUtils, {
			suredonation_input_block_required_text: custom,
		} );
		expect( response ).toHaveProperty( 'success', true );

		const getResponse = await getValidationSettings( requestUtils );
		const settings = getResponse.settings || getResponse;
		expect( settings.suredonation_input_block_required_text ).toBe( custom );
	} );

	test( 'POST ignores keys outside the allow-list', async ( {
		requestUtils,
	} ) => {
		await updateValidationSettings( requestUtils, {
			suredonation_not_a_real_key: 'should be ignored',
		} );

		const getResponse = await getValidationSettings( requestUtils );
		const settings = getResponse.settings || getResponse;
		expect( settings ).not.toHaveProperty( 'suredonation_not_a_real_key' );
	} );

	test( 'rejects unauthenticated GET and POST (manage_options gated)', async ( {
		playwright,
		requestUtils,
	} ) => {
		// Fresh context with no auth/storage state — a logged-out visitor.
		const anon = await playwright.request.newContext( {
			baseURL: process.env.WP_BASE_URL,
		} );

		try {
			const getResponse = await anon.get(
				'/wp-json/suredonation/v1/settings/validation'
			);
			expect( [ 401, 403 ] ).toContain( getResponse.status() );

			const postResponse = await anon.post(
				'/wp-json/suredonation/v1/settings/validation',
				{ data: { suredonation_valid_email: 'unauthorized write' } }
			);
			expect( [ 401, 403 ] ).toContain( postResponse.status() );
		} finally {
			await anon.dispose();
		}

		// Confirm the unauthorized write did not take effect (read as admin).
		const after = await getValidationSettings( requestUtils );
		const settings = after.settings || after;
		expect( settings.suredonation_valid_email ).not.toBe(
			'unauthorized write'
		);
	} );
} );
