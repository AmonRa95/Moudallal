/**
 * Field Validation - Message Precedence
 *
 * Verifies the resolution chain: a global default configured under Form
 * Validation propagates to the rendered form, and a per-field Error Message
 * overrides that global default on both the client and the server.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	createValidationFormPage,
	cleanupFormPage,
	getValidationSettings,
	updateValidationSettings,
} = require( '../utils/test-data' );

const REQUIRED_KEY = 'suredonation_input_block_required_text';

test.describe( 'Field Validation - Message Precedence', () => {
	test.describe( 'a global message propagates to the frontend', () => {
		const GLOBAL_MSG = 'E2E GLOBAL name message';
		let ids;
		let original;

		test.beforeAll( async ( { requestUtils } ) => {
			const response = await getValidationSettings( requestUtils );
			original = ( response.settings || response )[ REQUIRED_KEY ];
			await updateValidationSettings( requestUtils, {
				[ REQUIRED_KEY ]: GLOBAL_MSG,
			} );
			ids = await createValidationFormPage( requestUtils, {
				numberField: false,
			} );
		} );

		test.afterAll( async ( { requestUtils } ) => {
			if ( ids ) {
				await cleanupFormPage( requestUtils, ids );
			}
			if ( typeof original === 'string' ) {
				await updateValidationSettings( requestUtils, {
					[ REQUIRED_KEY ]: original,
				} );
			}
		} );

		test( 'the name field renders the configured global message', async ( {
			page,
		} ) => {
			await page.goto( ids.pageUrl, { waitUntil: 'domcontentloaded' } );
			await page.locator( '.sd-form' ).waitFor( { timeout: 15_000 } );
			await expect(
				page.locator( '.sd-slug-donor-name .sd-error' )
			).toHaveText( GLOBAL_MSG );
		} );
	} );

	test.describe( 'a per-field message overrides the global default', () => {
		const GLOBAL_MSG = 'E2E GLOBAL should not appear';
		const FIELD_MSG = 'E2E FIELD name is required';
		let ids;
		let original;

		test.beforeAll( async ( { requestUtils } ) => {
			const response = await getValidationSettings( requestUtils );
			original = ( response.settings || response )[ REQUIRED_KEY ];
			await updateValidationSettings( requestUtils, {
				[ REQUIRED_KEY ]: GLOBAL_MSG,
			} );
			ids = await createValidationFormPage( requestUtils, {
				inputErrorMsg: FIELD_MSG,
				numberField: false,
			} );
		} );

		test.afterAll( async ( { requestUtils } ) => {
			if ( ids ) {
				await cleanupFormPage( requestUtils, ids );
			}
			if ( typeof original === 'string' ) {
				await updateValidationSettings( requestUtils, {
					[ REQUIRED_KEY ]: original,
				} );
			}
		} );

		test( 'the name field renders the per-field message (client)', async ( {
			page,
		} ) => {
			await page.goto( ids.pageUrl, { waitUntil: 'domcontentloaded' } );
			await page.locator( '.sd-form' ).waitFor( { timeout: 15_000 } );
			await expect(
				page.locator( '.sd-slug-donor-name .sd-error' )
			).toHaveText( FIELD_MSG );
		} );

		test( 'the server returns the per-field message for an empty name', async ( {
			page,
		} ) => {
			await page.goto( ids.pageUrl, { waitUntil: 'domcontentloaded' } );
			await page.locator( '.sd-form' ).waitFor( { timeout: 15_000 } );

			const result = await page.evaluate( async () => {
				const pb = document.querySelector( '.sd-payment-block' );
				const formIdInput =
					document.querySelector( 'input[name="form_id"]' );
				const fd = new FormData();
				fd.append( 'action', 'suredonation_create_payment_intent' );
				fd.append( 'nonce', pb?.dataset.nonce || '' );
				fd.append(
					'form_id',
					pb?.dataset.formId || formIdInput?.value || ''
				);
				fd.append( 'block_id', pb?.dataset.blockId || '' );
				fd.append( 'is_standalone', '1' );
				fd.append( 'amount', '25' );
				fd.append( 'base_amount', '25' );
				fd.append( 'donor_email', 'valid@test.local' );
				fd.append( 'donor_name', '' );
				fd.append( 'cover_fees', 'false' );
				fd.append( 'fields[donor-name]', '' );
				fd.append( 'fields[donor-email]', 'valid@test.local' );
				const response = await fetch(
					window.suredonationPayment?.ajaxUrl ||
						'/wp-admin/admin-ajax.php',
					{ method: 'POST', body: fd }
				);
				return response.json();
			} );

			expect( result.data?.fieldErrors?.[ 'donor-name' ] ).toBe(
				FIELD_MSG
			);
		} );
	} );

	test.describe( 'per-field overrides on email and number fields', () => {
		const EMAIL_MSG = 'E2E custom invalid email message';
		const NUMBER_MSG = 'E2E quantity is required';
		let ids;

		test.beforeAll( async ( { requestUtils } ) => {
			ids = await createValidationFormPage( requestUtils, {
				emailInvalidMsg: EMAIL_MSG,
				numberErrorMsg: NUMBER_MSG,
			} );
		} );

		test.afterAll( async ( { requestUtils } ) => {
			if ( ids ) {
				await cleanupFormPage( requestUtils, ids );
			}
		} );

		test( 'the email field uses its per-field invalid message (client)', async ( {
			page,
		} ) => {
			await page.goto( ids.pageUrl, { waitUntil: 'domcontentloaded' } );
			const form = page.locator( '.sd-form' );
			await form.waitFor( { timeout: 15_000 } );

			const email = form.locator( 'input[data-slug="donor-email"]' );
			await email.fill( 'abc' );
			await email.blur();
			await expect(
				form.locator( '.sd-slug-donor-email .sd-error' )
			).toHaveText( EMAIL_MSG );
		} );

		test( 'the number field uses its per-field required message (client)', async ( {
			page,
		} ) => {
			await page.goto( ids.pageUrl, { waitUntil: 'domcontentloaded' } );
			await page.locator( '.sd-form' ).waitFor( { timeout: 15_000 } );
			await expect(
				page.locator( '.sd-slug-quantity .sd-error' )
			).toHaveText( NUMBER_MSG );
		} );

		test( 'the server returns the per-field email and number messages', async ( {
			page,
		} ) => {
			await page.goto( ids.pageUrl, { waitUntil: 'domcontentloaded' } );
			await page.locator( '.sd-form' ).waitFor( { timeout: 15_000 } );

			const result = await page.evaluate( async () => {
				const pb = document.querySelector( '.sd-payment-block' );
				const formIdInput =
					document.querySelector( 'input[name="form_id"]' );
				const fd = new FormData();
				fd.append( 'action', 'suredonation_create_payment_intent' );
				fd.append( 'nonce', pb?.dataset.nonce || '' );
				fd.append(
					'form_id',
					pb?.dataset.formId || formIdInput?.value || ''
				);
				fd.append( 'block_id', pb?.dataset.blockId || '' );
				fd.append( 'is_standalone', '1' );
				fd.append( 'amount', '25' );
				fd.append( 'base_amount', '25' );
				fd.append( 'donor_email', 'valid@test.local' );
				fd.append( 'donor_name', 'Server Test' );
				fd.append( 'cover_fees', 'false' );
				fd.append( 'fields[donor-name]', 'Server Test' );
				fd.append( 'fields[donor-email]', 'notanemail' );
				fd.append( 'fields[quantity]', '' );
				const response = await fetch(
					window.suredonationPayment?.ajaxUrl ||
						'/wp-admin/admin-ajax.php',
					{ method: 'POST', body: fd }
				);
				return response.json();
			} );

			expect( result.data?.fieldErrors?.[ 'donor-email' ] ).toBe(
				EMAIL_MSG
			);
			expect( result.data?.fieldErrors?.quantity ).toBe( NUMBER_MSG );
		} );
	} );
} );
