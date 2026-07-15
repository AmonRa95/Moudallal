/**
 * Frontend - Donation Form via Block Embed
 *
 * Tests that the donation form renders correctly on the frontend
 * when embedded via the suredonation/donation-form Gutenberg block.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	createEmbedBlockFormPage,
	cleanupFormPage,
} = require( '../utils/test-data' );

const testEnv = {
	campaignLinked: null,
	standalone: null,
};

test.describe( 'Frontend - Block Embed Rendering', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		// Create a campaign-linked form page via block embed.
		testEnv.campaignLinked = await createEmbedBlockFormPage(
			requestUtils,
			{ standalone: false }
		);

		// Create a standalone form page via block embed.
		testEnv.standalone = await createEmbedBlockFormPage( requestUtils, {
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

	test( 'should render form via block embed with campaign', async ( {
		page,
	} ) => {
		await page.goto( testEnv.campaignLinked.pageUrl );

		const form = page.locator( 'form.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		// Verify hidden fields.
		const formIdInput = form.locator(
			'input[name="form_id"]'
		);
		await expect( formIdInput ).toHaveValue(
			String( testEnv.campaignLinked.formId )
		);

		const campaignIdInput = form.locator(
			'input[name="campaign_id"]'
		);
		await expect( campaignIdInput ).toHaveValue(
			String( testEnv.campaignLinked.campaignId )
		);

		// Should NOT have is_standalone field when campaign-linked.
		const standaloneInput = form.locator(
			'input[name="is_standalone"]'
		);
		await expect( standaloneInput ).toHaveCount( 0 );

		// Verify nonce field is present.
		const nonceInput = form.locator(
			'input[name="suredonation_nonce"]'
		);
		await expect( nonceInput ).toHaveCount( 1 );
	} );

	test( 'should render standalone form via block embed', async ( {
		page,
	} ) => {
		await page.goto( testEnv.standalone.pageUrl );

		const form = page.locator( 'form.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		// Campaign ID should be 0 for standalone.
		const campaignIdInput = form.locator(
			'input[name="campaign_id"]'
		);
		await expect( campaignIdInput ).toHaveValue( '0' );

		// Should have is_standalone=1 hidden field.
		const standaloneInput = form.locator(
			'input[name="is_standalone"]'
		);
		await expect( standaloneInput ).toHaveValue( '1' );
	} );

	test( 'should render form fields (amount, name, email, payment, submit)', async ( {
		page,
	} ) => {
		await page.goto( testEnv.campaignLinked.pageUrl );

		const form = page.locator( 'form.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		// Donation amount options (multi-choice radio).
		await expect(
			form.getByRole( 'radio' ).first()
		).toBeVisible();

		// Name input.
		await expect(
			form.getByPlaceholder( /name/i )
		).toBeVisible();

		// Email input.
		await expect(
			form.getByPlaceholder( /email/i )
		).toBeVisible();

		// Payment block container.
		await expect(
			form.locator( '.sd-payment-block' )
		).toBeVisible();

		// Submit button.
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

		// Check the global JS object is available with expected keys.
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
				hasFeeIncludesText:
					typeof config.feeIncludesText === 'string',
				confirmationType: config.confirmationType,
			};
		} );

		expect( paymentConfig ).not.toBeNull();
		expect( paymentConfig.hasAjaxUrl ).toBe( true );
		expect( paymentConfig.hasConfirmationType ).toBe( true );
		expect( paymentConfig.hasSuccessTitle ).toBe( true );
		expect( paymentConfig.hasSuccessMessage ).toBe( true );
		expect( paymentConfig.hasFeeIncludesText ).toBe( true );
		expect( paymentConfig.confirmationType ).toBe( 'message' );
	} );

	test( 'should have form container with correct data attributes', async ( {
		page,
	} ) => {
		await page.goto( testEnv.campaignLinked.pageUrl );

		const container = page.locator( '.sd-form-container' );
		await container.waitFor( { timeout: 15_000 } );

		await expect( container ).toHaveAttribute(
			'data-form-id',
			String( testEnv.campaignLinked.formId )
		);
		await expect( container ).toHaveAttribute(
			'data-campaign-id',
			String( testEnv.campaignLinked.campaignId )
		);
	} );

	test( 'should have success message container', async ( { page } ) => {
		await page.goto( testEnv.campaignLinked.pageUrl );

		const container = page.locator( '.sd-form-container' );
		await container.waitFor( { timeout: 15_000 } );

		// Success box should be present but not active.
		const successBox = container.locator( '.sd-success-box' );
		await expect( successBox ).toHaveCount( 1 );
		await expect( successBox ).not.toHaveClass( /sd-active/ );
	} );
} );
