/**
 * Frontend - Client-side Field Validation
 *
 * Renders a donation form (name, email, donation-amount + an injected required
 * number field) via the shortcode and verifies the client-side validation:
 * required, email format and number min/max each surface the right inline error
 * and block submission.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	createValidationFormPage,
	cleanupFormPage,
} = require( '../utils/test-data' );

const env = { formUrl: '', ids: null };

test.describe( 'Frontend - Client-side Field Validation', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		env.ids = await createValidationFormPage( requestUtils, {
			minValue: 5,
			maxValue: 50,
		} );
		env.formUrl = env.ids.pageUrl;
	} );

	test.afterAll( async ( { requestUtils } ) => {
		if ( env.ids ) {
			await cleanupFormPage( requestUtils, env.ids );
		}
	} );

	test( 'submitting empty flags required fields and blocks submission', async ( {
		page,
	} ) => {
		await page.goto( env.formUrl, { waitUntil: 'domcontentloaded' } );
		const form = page.locator( '.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		await form.locator( 'button.sd-submit-button' ).click();

		// The name field shows its required error.
		await expect(
			form.locator( '.sd-slug-donor-name .sd-error' )
		).toBeVisible( { timeout: 5000 } );

		// Submission is blocked — no success state.
		await expect(
			page.locator( '.sd-success-box.sd-active' )
		).not.toBeVisible( { timeout: 2000 } );
	} );

	test( 'an invalid email shows the email format error', async ( {
		page,
	} ) => {
		await page.goto( env.formUrl, { waitUntil: 'domcontentloaded' } );
		const form = page.locator( '.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		await form.getByRole( 'radio', { name: '$50' } ).click();
		await form.getByPlaceholder( /full name/i ).fill( 'E2E Donor' );
		await form.getByPlaceholder( /email/i ).fill( 'notanemail' );
		await form.locator( 'input.sd-input-number' ).fill( '10' );

		await form.locator( 'button.sd-submit-button' ).click();

		const emailError = form.locator( '.sd-slug-donor-email .sd-error' );
		await expect( emailError ).toBeVisible( { timeout: 5000 } );
		await expect( emailError ).toContainText( /valid email/i );
		await expect(
			page.locator( '.sd-success-box.sd-active' )
		).not.toBeVisible( { timeout: 2000 } );
	} );

	test( 'a number below the minimum shows the min-value error', async ( {
		page,
	} ) => {
		await page.goto( env.formUrl, { waitUntil: 'domcontentloaded' } );
		const form = page.locator( '.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		const number = form.locator( 'input.sd-input-number' );
		await number.fill( '2' );
		await number.blur();

		await expect(
			form.locator( '.sd-slug-quantity .sd-error' )
		).toContainText( /minimum value is 5/i );
	} );

	test( 'a number above the maximum shows the max-value error', async ( {
		page,
	} ) => {
		await page.goto( env.formUrl, { waitUntil: 'domcontentloaded' } );
		const form = page.locator( '.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		const number = form.locator( 'input.sd-input-number' );
		await number.fill( '100' );
		await number.blur();

		await expect(
			form.locator( '.sd-slug-quantity .sd-error' )
		).toContainText( /maximum value is 50/i );
	} );

	test( 'a valid number clears the error', async ( { page } ) => {
		await page.goto( env.formUrl, { waitUntil: 'domcontentloaded' } );
		const form = page.locator( '.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		const number = form.locator( 'input.sd-input-number' );
		await number.fill( '2' );
		await number.blur();
		await expect(
			form.locator( '.sd-slug-quantity .sd-error' )
		).toBeVisible();

		await number.fill( '25' );
		await number.blur();
		await expect(
			form.locator( '.sd-slug-quantity .sd-error' )
		).toBeHidden();
	} );

	test( 'a format error does not leak into a later required error on the same field', async ( {
		page,
	} ) => {
		await page.goto( env.formUrl, { waitUntil: 'domcontentloaded' } );
		const form = page.locator( '.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		const email = form.locator( 'input[data-slug="donor-email"]' );
		const emailError = form.locator( '.sd-slug-donor-email .sd-error' );

		// Invalid value → format message.
		await email.fill( 'abc' );
		await email.blur();
		await expect( emailError ).toContainText( /valid email/i );

		// Clearing the field must restore the required message, not keep the
		// stale format message.
		await email.fill( '' );
		await email.blur();
		await expect( emailError ).not.toContainText( /valid email/i );
		await expect( emailError ).toContainText( /required/i );
	} );
} );
