/**
 * PayPal Webhook Endpoint Validation
 *
 * Tests the PayPal webhook listener endpoint at
 * /wp-json/suredonation/paypal_webhook_test for basic request
 * validation (empty body, missing signature, wrong method).
 *
 * Uses page.request instead of requestUtils.rest() since the webhook
 * endpoint doesn't require WP authentication and has a different
 * base path (/suredonation/ not /suredonation/v1/).
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

const BASE_URL = process.env.WP_BASE_URL || 'http://localhost:10004';
const WEBHOOK_URL = `${ BASE_URL }/wp-json/suredonation/paypal_webhook_test`;

test.describe( 'PayPal Webhook Endpoint', () => {
	test( 'POST with empty body should return 400', async ( { page } ) => {
		const response = await page.request.post( WEBHOOK_URL, {
			data: {},
			headers: { 'Content-Type': 'application/json' },
		} );

		// Expect a client error status (400 range).
		expect( response.status() ).toBeGreaterThanOrEqual( 400 );
		expect( response.status() ).toBeLessThan( 500 );
	} );

	test( 'POST with event_type but no valid signature should return 400', async ( {
		page,
	} ) => {
		const response = await page.request.post( WEBHOOK_URL, {
			data: { event_type: 'test' },
			headers: { 'Content-Type': 'application/json' },
		} );

		// Signature verification should fail — expect 400.
		expect( response.status() ).toBeGreaterThanOrEqual( 400 );
		expect( response.status() ).toBeLessThan( 500 );
	} );

	test( 'GET to webhook URL should return 404 or method not allowed', async ( {
		page,
	} ) => {
		const response = await page.request.get( WEBHOOK_URL );

		// GET is not supported — expect 404 or 405 (Method Not Allowed).
		expect( [ 404, 405 ] ).toContain( response.status() );
	} );

	test( 'POST with malformed JSON should return error status', async ( {
		page,
	} ) => {
		const response = await page.request.post( WEBHOOK_URL, {
			data: 'not-valid-json{{{',
			headers: { 'Content-Type': 'application/json' },
		} );

		// Should return an error for malformed input.
		expect( response.status() ).toBeGreaterThanOrEqual( 400 );
	} );

	test( 'POST with realistic PayPal event structure but invalid signature should reject', async ( {
		page,
	} ) => {
		const fakeEvent = {
			id: 'WH-FAKE-E2E-EVENT-ID',
			event_type: 'CHECKOUT.ORDER.APPROVED',
			resource_type: 'checkout-order',
			resource: {
				id: 'FAKE_ORDER_ID',
				status: 'APPROVED',
			},
			create_time: new Date().toISOString(),
		};

		const response = await page.request.post( WEBHOOK_URL, {
			data: fakeEvent,
			headers: { 'Content-Type': 'application/json' },
		} );

		// Without valid PayPal signature headers, should be rejected.
		expect( response.status() ).toBeGreaterThanOrEqual( 400 );
		expect( response.status() ).toBeLessThan( 500 );
	} );
} );
