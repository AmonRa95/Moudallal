/**
 * Server-side Field Validation (source of truth)
 *
 * Posts directly to the Stripe payment-intent AJAX action (bypassing the
 * client-side validation) and confirms the server rejects invalid field values
 * with a structured fieldErrors response before any payment intent is created,
 * while valid values pass validation.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	createValidationFormPage,
	cleanupFormPage,
} = require( '../utils/test-data' );

const env = { formUrl: '', ids: null };

/**
 * Read the nonce / form_id / block_id rendered into the form.
 *
 * @param {import('@playwright/test').Page} page Playwright page.
 * @return {Promise<Object>} Form submission context.
 */
async function getFormContext( page ) {
	return page.evaluate( () => {
		const pb = document.querySelector( '.sd-payment-block' );
		const formIdInput = document.querySelector( 'input[name="form_id"]' );
		return {
			nonce: pb?.dataset.nonce || '',
			blockId: pb?.dataset.blockId || '',
			formId: pb?.dataset.formId || formIdInput?.value || '',
			ajaxUrl:
				window.suredonationPayment?.ajaxUrl ||
				'/wp-admin/admin-ajax.php',
		};
	} );
}

/**
 * POST a create-payment-intent request with the given field values.
 *
 * @param {import('@playwright/test').Page} page   Playwright page.
 * @param {Object}                          ctx    Form context from getFormContext().
 * @param {Object}                          fields Map of field slug => value.
 * @return {Promise<Object>} Parsed JSON response.
 */
async function postIntent( page, ctx, fields ) {
	return page.evaluate(
		async ( { context, fieldValues } ) => {
			const fd = new FormData();
			fd.append( 'action', 'suredonation_create_payment_intent' );
			fd.append( 'nonce', context.nonce );
			fd.append( 'form_id', context.formId );
			fd.append( 'block_id', context.blockId );
			fd.append( 'is_standalone', '1' );
			fd.append( 'amount', '25' );
			fd.append( 'base_amount', '25' );
			fd.append( 'donor_email', 'valid@test.local' );
			fd.append( 'donor_name', 'Server Test' );
			fd.append( 'cover_fees', 'false' );
			Object.keys( fieldValues ).forEach( ( slug ) =>
				fd.append( `fields[${ slug }]`, fieldValues[ slug ] )
			);
			const response = await fetch( context.ajaxUrl, {
				method: 'POST',
				body: fd,
			} );
			return response.json();
		},
		{ context: ctx, fieldValues: fields }
	);
}

test.describe( 'Server-side Field Validation', () => {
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

	test( 'rejects an invalid email with a structured fieldErrors response', async ( {
		page,
	} ) => {
		await page.goto( env.formUrl, { waitUntil: 'domcontentloaded' } );
		await page.locator( '.sd-form' ).waitFor( { timeout: 15_000 } );

		const ctx = await getFormContext( page );
		expect( ctx.nonce ).toBeTruthy();
		expect( ctx.blockId ).toBeTruthy();

		const result = await postIntent( page, ctx, {
			'donor-name': 'Server Test',
			'donor-email': 'notanemail',
			quantity: '10',
		} );

		expect( result.success ).toBe( false );
		expect( result.data?.fieldErrors ).toBeTruthy();
		expect( result.data.fieldErrors[ 'donor-email' ] ).toMatch(
			/valid email/i
		);
	} );

	test( 'rejects an out-of-range number server-side', async ( { page } ) => {
		await page.goto( env.formUrl, { waitUntil: 'domcontentloaded' } );
		await page.locator( '.sd-form' ).waitFor( { timeout: 15_000 } );

		const ctx = await getFormContext( page );
		const result = await postIntent( page, ctx, {
			'donor-name': 'Server Test',
			'donor-email': 'valid@test.local',
			quantity: '2',
		} );

		expect( result.success ).toBe( false );
		expect( result.data?.fieldErrors?.quantity ).toMatch(
			/minimum value is 5/i
		);
	} );

	test( 'valid fields pass validation (no fieldErrors)', async ( { page } ) => {
		await page.goto( env.formUrl, { waitUntil: 'domcontentloaded' } );
		await page.locator( '.sd-form' ).waitFor( { timeout: 15_000 } );

		const ctx = await getFormContext( page );
		const result = await postIntent( page, ctx, {
			'donor-name': 'Server Test',
			'donor-email': 'valid@test.local',
			quantity: '10',
		} );

		// No field errors…
		const fieldErrors = result.data?.fieldErrors;
		expect(
			fieldErrors === undefined ||
				Object.keys( fieldErrors ).length === 0
		).toBe( true );

		// …and a positive marker that execution actually reached the gateway
		// stage (rather than passing only because validation silently no-op'd):
		// either the intent succeeded, or it failed at the unconfigured Stripe
		// gateway — never at validation.
		const reachedGateway =
			result.success === true ||
			/stripe/i.test( result.data?.message || '' );
		expect( reachedGateway ).toBe( true );
	} );

	test( 'enforces max length server-side', async ( { page } ) => {
		await page.goto( env.formUrl, { waitUntil: 'domcontentloaded' } );
		await page.locator( '.sd-form' ).waitFor( { timeout: 15_000 } );

		const ctx = await getFormContext( page );
		// donor-name (input) defaults to maxLength 100.
		const result = await postIntent( page, ctx, {
			'donor-name': 'x'.repeat( 101 ),
			'donor-email': 'valid@test.local',
			quantity: '10',
		} );

		expect( result.success ).toBe( false );
		expect( result.data?.fieldErrors?.[ 'donor-name' ] ).toMatch(
			/maximum length/i
		);
	} );

	test( 'an empty required field returns the required message, not a format message', async ( {
		page,
	} ) => {
		await page.goto( env.formUrl, { waitUntil: 'domcontentloaded' } );
		await page.locator( '.sd-form' ).waitFor( { timeout: 15_000 } );

		const ctx = await getFormContext( page );
		const result = await postIntent( page, ctx, {
			'donor-name': 'Server Test',
			'donor-email': '',
			quantity: '10',
		} );

		expect( result.success ).toBe( false );
		expect( result.data?.fieldErrors?.[ 'donor-email' ] ).toMatch(
			/required/i
		);
		expect( result.data?.fieldErrors?.[ 'donor-email' ] ).not.toMatch(
			/valid email/i
		);
	} );

	test( 'rejects a submission that omits form_id/block_id (no silent skip)', async ( {
		page,
	} ) => {
		await page.goto( env.formUrl, { waitUntil: 'domcontentloaded' } );
		await page.locator( '.sd-form' ).waitFor( { timeout: 15_000 } );

		const ctx = await getFormContext( page );

		// Omit form_id + block_id entirely. The handler must fail closed rather
		// than skip validation (which would otherwise accept a tampered amount).
		const result = await page.evaluate(
			async ( { ajaxUrl, nonce } ) => {
				const fd = new FormData();
				fd.append( 'action', 'suredonation_create_payment_intent' );
				fd.append( 'nonce', nonce );
				fd.append( 'is_standalone', '1' );
				fd.append( 'amount', '0.01' );
				fd.append( 'base_amount', '0.01' );
				fd.append( 'donor_email', 'valid@test.local' );
				fd.append( 'donor_name', 'Bypass Test' );
				const response = await fetch( ajaxUrl, {
					method: 'POST',
					body: fd,
				} );
				return response.json();
			},
			{ ajaxUrl: ctx.ajaxUrl, nonce: ctx.nonce }
		);

		expect( result.success ).toBe( false );
		expect( result.data?.message ).toMatch( /invalid form configuration/i );
	} );
} );
