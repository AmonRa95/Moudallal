/**
 * Frontend - Donation Form via Shortcode
 *
 * Tests that the donation form renders correctly on the frontend
 * when embedded via [suredonation_form id="X"] shortcode.
 * Verifies parity with the block embed rendering path.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	createShortcodeFormPage,
	cleanupFormPage,
} = require( '../utils/test-data' );

const testEnv = {
	campaignLinked: null,
	standalone: null,
};

test.describe( 'Frontend - Shortcode Rendering', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		testEnv.campaignLinked = await createShortcodeFormPage(
			requestUtils,
			{ standalone: false }
		);

		testEnv.standalone = await createShortcodeFormPage( requestUtils, {
			standalone: true,
		} );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		if ( testEnv.campaignLinked ) {
			await cleanupFormPage( requestUtils, testEnv.campaignLinked );
		}
		if ( testEnv.standalone ) {
			await cleanupFormPage( requestUtils, testEnv.standalone );
		}
	} );

	test( 'should render form via shortcode with campaign', async ( {
		page,
	} ) => {
		await page.goto( testEnv.campaignLinked.pageUrl );

		const form = page.locator( 'form.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		// Verify hidden fields.
		await expect(
			form.locator( 'input[name="form_id"]' )
		).toHaveValue( String( testEnv.campaignLinked.formId ) );

		await expect(
			form.locator( 'input[name="campaign_id"]' )
		).toHaveValue( String( testEnv.campaignLinked.campaignId ) );

		// Should NOT have is_standalone field.
		await expect(
			form.locator( 'input[name="is_standalone"]' )
		).toHaveCount( 0 );
	} );

	test( 'should render standalone form via shortcode', async ( {
		page,
	} ) => {
		await page.goto( testEnv.standalone.pageUrl );

		const form = page.locator( 'form.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		// Campaign ID should be 0.
		await expect(
			form.locator( 'input[name="campaign_id"]' )
		).toHaveValue( '0' );

		// Should have is_standalone=1.
		await expect(
			form.locator( 'input[name="is_standalone"]' )
		).toHaveValue( '1' );
	} );

	test( 'should render form fields (amount, name, email, payment, submit)', async ( {
		page,
	} ) => {
		await page.goto( testEnv.campaignLinked.pageUrl );

		const form = page.locator( 'form.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		await expect( form.getByRole( 'radio' ).first() ).toBeVisible();
		await expect( form.getByPlaceholder( /name/i ) ).toBeVisible();
		await expect( form.getByPlaceholder( /email/i ) ).toBeVisible();
		await expect(
			form.locator( '.sd-payment-block' )
		).toBeVisible();
		await expect(
			form.locator( '.sd-submit-button' )
		).toBeVisible();
	} );

	test( 'should have suredonationPayment global with expected keys', async ( {
		page,
	} ) => {
		await page.goto( testEnv.campaignLinked.pageUrl );

		const form = page.locator( 'form.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		const paymentConfig = await page.evaluate( () => {
			const config = window.suredonationPayment;
			if ( ! config ) {
				return null;
			}
			return {
				hasAjaxUrl: typeof config.ajaxUrl === 'string',
				hasConfirmationType:
					typeof config.confirmationType === 'string',
				hasSuccessTitle: typeof config.successTitle === 'string',
				hasSuccessMessage:
					typeof config.successMessage === 'string',
				confirmationType: config.confirmationType,
			};
		} );

		expect( paymentConfig ).not.toBeNull();
		expect( paymentConfig.hasAjaxUrl ).toBe( true );
		expect( paymentConfig.hasConfirmationType ).toBe( true );
		expect( paymentConfig.hasSuccessTitle ).toBe( true );
		expect( paymentConfig.hasSuccessMessage ).toBe( true );
		expect( paymentConfig.confirmationType ).toBe( 'message' );
	} );
} );
