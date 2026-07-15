/**
 * Frontend - Honeypot Spam Protection (Offline gateway)
 *
 * Exercises the full honeypot lifecycle end-to-end on the Offline gateway
 * (no payment keys required). The server check is gateway-agnostic
 * (Helper::is_honeypot_spam runs after the nonce check in every handler),
 * so Offline coverage proves the core behaviour; Stripe / PayPal one-time
 * are covered at the handler level in honeypot-gateway-handlers.spec.js.
 *
 * Scenarios:
 *   Enabled  - hidden field present; empty field → donation accepted;
 *              filled field → rejected as spam; stripped field → rejected as spam.
 *   Disabled - field absent.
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
	uniqueEmail,
} = require( '../utils/test-data' );

const HONEYPOT_SELECTOR = 'input[name="suredonation_honeypot"]';
const SPAM_MESSAGE = /flagged as spam/i;

// Module-level shared state: these specs run serially within the project
// (the global honeypot setting is mutated), so they are not parallel-safe.
const testEnv = {
	formUrl: '',
	createdFormData: null,
};

/**
 * Fill the offline donation form fields (amount, name, email).
 *
 * @param {import('@playwright/test').Page} page Playwright page.
 * @param {Object}                          opts Options.
 * @param {string}                          opts.name  Donor name.
 * @param {string}                          opts.email Donor email.
 */
async function fillOfflineDonationForm( page, { name, email } = {} ) {
	const form = page.locator( '.sd-form' );
	await form.waitFor( { timeout: 15_000 } );

	// Select $50 amount (avoids $25/$250 ambiguity).
	await form.getByRole( 'radio', { name: '$50' } ).click();

	await form
		.getByPlaceholder( /full name/i )
		.fill( name || 'E2E Honeypot Donor' );

	await form.getByPlaceholder( /email/i ).fill( email || uniqueEmail( 'e2e-honeypot' ) );
}

/**
 * Submit the form and return the parsed admin-ajax response body.
 *
 * @param {import('@playwright/test').Page} page Playwright page.
 * @return {Promise<Object>} Parsed JSON response from admin-ajax.php.
 */
async function submitAndReadAjax( page ) {
	const responsePromise = page.waitForResponse(
		( resp ) =>
			resp.url().includes( 'admin-ajax.php' ) &&
			resp.request().method() === 'POST'
	);
	await page.locator( '.sd-form button.sd-submit-button' ).click();
	const response = await responsePromise;
	return response.json();
}

test.describe( 'Frontend - Honeypot spam protection', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await enableOfflineDonations( requestUtils );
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
		await disableOfflineDonations( requestUtils );
		// Final safety net — leave the honeypot setting off (its default).
		await disableHoneypot( requestUtils );
	} );

	test.describe( 'Honeypot enabled', () => {
		// Toggle per-test so the state can't leak between describes if a hook
		// throws mid-suite (each test enables, then restores the default off).
		test.beforeEach( async ( { requestUtils } ) => {
			await enableHoneypot( requestUtils );
		} );

		test.afterEach( async ( { requestUtils } ) => {
			await disableHoneypot( requestUtils );
		} );

		test( 'renders the hidden honeypot field (empty) inside the form', async ( {
			page,
		} ) => {
			await page.goto( testEnv.formUrl, {
				waitUntil: 'domcontentloaded',
			} );

			const honeypot = page.locator( HONEYPOT_SELECTOR );
			await expect( honeypot ).toHaveCount( 1 );
			await expect( honeypot ).toHaveAttribute( 'type', 'hidden' );
			expect( await honeypot.inputValue() ).toBe( '' );
		} );

		test( 'accepts a genuine submission (empty honeypot) — donor is not rejected', async ( {
			page,
		} ) => {
			// Highest-value guard: proves an enabled honeypot does NOT reject a
			// legitimate donation (the false-positive failure mode). Asserts at
			// the AJAX layer (success:true) AND the rendered success state.
			await page.goto( testEnv.formUrl, {
				waitUntil: 'domcontentloaded',
			} );

			await fillOfflineDonationForm( page, {
				name: 'E2E Honeypot Happy',
				email: uniqueEmail( 'e2e-honeypot-happy' ),
			} );

			// The hidden field is present and left empty (genuine visitor).
			expect(
				await page.locator( HONEYPOT_SELECTOR ).inputValue()
			).toBe( '' );

			const body = await submitAndReadAjax( page );
			expect( body.success ).toBe( true );

			await expect(
				page.locator( '.sd-success-box.sd-active' )
			).toBeVisible( { timeout: 30_000 } );
		} );

		test( 'rejects a submission with a FILLED honeypot as spam', async ( {
			page,
		} ) => {
			await page.goto( testEnv.formUrl, {
				waitUntil: 'domcontentloaded',
			} );

			await fillOfflineDonationForm( page, {
				name: 'E2E Honeypot Bot Filled',
				email: uniqueEmail( 'e2e-honeypot-filled' ),
			} );

			// Simulate a bot auto-filling the hidden field.
			await page.evaluate( ( selector ) => {
				const field = document.querySelector( selector );
				if ( field ) {
					field.value = 'bot';
				}
			}, HONEYPOT_SELECTOR );

			const body = await submitAndReadAjax( page );

			expect( body.success ).toBe( false );
			expect( body.data.message ).toMatch( SPAM_MESSAGE );

			await expect(
				page.locator( '.sd-success-box.sd-active' )
			).not.toBeVisible();
		} );

		test( 'rejects a submission with the honeypot field REMOVED as spam', async ( {
			page,
		} ) => {
			// SureDonation mirrors SureForms' honeypot exactly: while enabled, a
			// MISSING field (a bot that stripped it) is treated as spam. This is
			// the confirmed design — SureForms parity, not value-only detection.
			await page.goto( testEnv.formUrl, {
				waitUntil: 'domcontentloaded',
			} );

			await fillOfflineDonationForm( page, {
				name: 'E2E Honeypot Bot Stripped',
				email: uniqueEmail( 'e2e-honeypot-stripped' ),
			} );

			// Simulate a bot stripping the hidden field from the DOM.
			await page.evaluate( ( selector ) => {
				const field = document.querySelector( selector );
				if ( field ) {
					field.remove();
				}
			}, HONEYPOT_SELECTOR );

			const body = await submitAndReadAjax( page );

			expect( body.success ).toBe( false );
			expect( body.data.message ).toMatch( SPAM_MESSAGE );

			await expect(
				page.locator( '.sd-success-box.sd-active' )
			).not.toBeVisible();
		} );
	} );

	test.describe( 'Honeypot disabled', () => {
		test.beforeEach( async ( { requestUtils } ) => {
			await disableHoneypot( requestUtils );
		} );

		test( 'does not render the honeypot field', async ( { page } ) => {
			await page.goto( testEnv.formUrl, {
				waitUntil: 'domcontentloaded',
			} );

			await page.locator( '.sd-form' ).waitFor( { timeout: 15_000 } );
			await expect(
				page.locator( HONEYPOT_SELECTOR )
			).toHaveCount( 0 );
		} );
	} );
} );
