/**
 * Honeypot enforcement at the gateway AJAX handlers (Stripe + PayPal, one-time)
 *
 * The Stripe Payment Element and PayPal button render in cross-origin iframes
 * that browser automation cannot drive, so - exactly like the manual QA - these
 * gateways are verified at the server-response level: load the real form page,
 * read its real `data-nonce` (action `suredonation_donation_form`), then replay
 * each gateway's create-step AJAX action with the honeypot tampered.
 *
 * The honeypot check (Helper::is_honeypot_spam) runs immediately after the nonce
 * check in every handler, before any payment processing - so a filled honeypot is
 * rejected even when no live Stripe/PayPal credentials are configured, and an
 * empty honeypot is let through to the handler's own downstream validation.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	enableOfflineDonations,
	disableOfflineDonations,
	enableHoneypot,
	disableHoneypot,
	createOfflineFormPage,
	cleanupOfflineFormPage,
} = require( '../utils/test-data' );

const SPAM_MESSAGE = /flagged as spam/i;

// Module-level shared state: this suite mutates the global honeypot setting,
// so it runs serially within the project (not parallel-safe).
const testEnv = {
	formUrl: '',
	createdFormData: null,
};

/**
 * Load the form page and return its real donation-form nonce.
 *
 * The nonce is scoped to the donation form (`.sd-form`) and asserted to exist,
 * so a markup change that drops/relocates `data-nonce` fails loudly here rather
 * than silently replaying with a stale or unrelated value.
 *
 * @param {import('@playwright/test').Page} page Playwright page.
 * @return {Promise<string>} The `suredonation_donation_form` nonce.
 */
async function loadFormAndGetNonce( page ) {
	await page.goto( testEnv.formUrl, { waitUntil: 'domcontentloaded' } );

	const form = page.locator( '.sd-form' );
	await form.waitFor( { timeout: 15_000 } );

	const nonceField = form.locator( '[data-nonce]' ).first();
	await expect( nonceField ).toBeAttached();

	const nonce = await nonceField.getAttribute( 'data-nonce' );
	expect( nonce ).toBeTruthy();
	return nonce;
}

/**
 * Replay a gateway create-step AJAX action with a given honeypot value.
 *
 * @param {import('@playwright/test').Page} page          Playwright page.
 * @param {string}                          action        admin-ajax action.
 * @param {string}                          nonce         Donation-form nonce.
 * @param {string}                          honeypotValue Honeypot field value.
 * @return {Promise<{status: number, body: Object}>} HTTP status + parsed JSON.
 */
async function replayGatewayCreate( page, action, nonce, honeypotValue ) {
	const ajaxUrl = new URL( '/wp-admin/admin-ajax.php', testEnv.formUrl ).href;

	// The honeypot is enforced right after the nonce check, so only the action,
	// nonce and honeypot field are needed to exercise it.
	const response = await page.request.post( ajaxUrl, {
		form: {
			action,
			nonce,
			suredonation_honeypot: honeypotValue,
		},
	} );

	return { status: response.status(), body: await response.json() };
}

test.describe( 'Honeypot - gateway AJAX handlers (one-time)', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await enableOfflineDonations( requestUtils );
		await enableHoneypot( requestUtils );
		testEnv.createdFormData = await createOfflineFormPage( requestUtils );
		testEnv.formUrl = testEnv.createdFormData.pageUrl;
	} );

	test.afterAll( async ( { requestUtils } ) => {
		if ( testEnv.createdFormData ) {
			await cleanupOfflineFormPage(
				requestUtils,
				testEnv.createdFormData
			);
		}
		await disableHoneypot( requestUtils );
		await disableOfflineDonations( requestUtils );
	} );

	for ( const gateway of [
		{ name: 'Stripe', action: 'suredonation_create_payment_intent' },
		{ name: 'PayPal', action: 'suredonation_create_paypal_order' },
	] ) {
		test( `${ gateway.name }: a FILLED honeypot is rejected as spam`, async ( {
			page,
		} ) => {
			const nonce = await loadFormAndGetNonce( page );
			const { status, body } = await replayGatewayCreate(
				page,
				gateway.action,
				nonce,
				'bot'
			);

			// admin-ajax returns the standard JSON envelope (not a crash/500).
			expect( status ).toBe( 200 );
			expect( body.success ).toBe( false );
			expect( body.data.message ).toMatch( SPAM_MESSAGE );
		} );

		test( `${ gateway.name }: an empty honeypot passes the spam check into the handler`, async ( {
			page,
		} ) => {
			const nonce = await loadFormAndGetNonce( page );
			const { status, body } = await replayGatewayCreate(
				page,
				gateway.action,
				nonce,
				''
			);

			// Positive markers that prove execution reached PAST the honeypot
			// into the handler's own logic (rules out a 500/crash before the
			// check, and the spam-rejection branch):
			//  - a well-formed admin-ajax JSON envelope (HTTP 200, boolean success)
			//  - a non-empty structured downstream message
			//  - that message is NOT the honeypot spam rejection
			// (The request still fails downstream — minimal payload / no live
			// gateway credentials — which is expected and not a honeypot concern.)
			expect( status ).toBe( 200 );
			expect( typeof body.success ).toBe( 'boolean' );
			const message = body?.data?.message || '';
			expect( typeof message ).toBe( 'string' );
			expect( message.length ).toBeGreaterThan( 0 );
			expect( message ).not.toMatch( SPAM_MESSAGE );
		} );
	}
} );
