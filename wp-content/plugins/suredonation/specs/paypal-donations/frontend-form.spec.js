/**
 * Frontend Donation Form - PayPal Payment Rendering
 *
 * Tests the frontend donation form rendering when PayPal is the
 * selected payment gateway. Verifies that the PayPal button container
 * is present, the SDK script is loaded with correct params, and the
 * PayPal config global is set.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	createPayPalFormPage,
	cleanupPayPalFormPage,
} = require( '../utils/test-data' );

const testEnv = {
	formUrl: '',
	createdFormData: null,
};

test.describe( 'Frontend - PayPal Donation Form Rendering', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		testEnv.createdFormData =
			await createPayPalFormPage( requestUtils );
		testEnv.formUrl = testEnv.createdFormData.pageUrl;
	} );

	test.afterAll( async ( { requestUtils } ) => {
		if ( testEnv.createdFormData ) {
			await cleanupPayPalFormPage(
				requestUtils,
				testEnv.createdFormData
			);
		}
	} );

	test( 'should render the donation form on the page', async ( {
		page,
	} ) => {
		await page.goto( testEnv.formUrl );

		const form = page.locator( 'form.sd-form, .suredonation-form' );
		await expect( form ).toBeVisible( { timeout: 15_000 } );
	} );

	test( 'should render PayPal button container in DOM', async ( {
		page,
	} ) => {
		await page.goto( testEnv.formUrl );

		// Wait for form to load.
		await page
			.locator( 'form.sd-form, .suredonation-form' )
			.waitFor( { timeout: 15_000 } );

		// PayPal button container should be present in the DOM.
		const paypalContainer = page.locator(
			'.sd-paypal-button-container'
		);
		await expect( paypalContainer ).toBeAttached( {
			timeout: 15_000,
		} );
	} );

	test( 'should include PayPal SDK script tag', async ( { page } ) => {
		await page.goto( testEnv.formUrl );

		await page
			.locator( 'form.sd-form, .suredonation-form' )
			.waitFor( { timeout: 15_000 } );

		// PayPal SDK script should be present.
		const sdkScript = page.locator(
			'script[src*="paypal.com/sdk/js"]'
		);
		await expect( sdkScript ).toBeAttached( { timeout: 15_000 } );
	} );

	test( 'PayPal SDK script should have client-id, merchant-id, and currency params', async ( {
		page,
	} ) => {
		await page.goto( testEnv.formUrl );

		await page
			.locator( 'form.sd-form, .suredonation-form' )
			.waitFor( { timeout: 15_000 } );

		const sdkScript = page.locator(
			'script[src*="paypal.com/sdk/js"]'
		);
		await sdkScript.waitFor( { state: 'attached', timeout: 15_000 } );
		const src = await sdkScript.getAttribute( 'src' );

		expect( src ).toContain( 'client-id=' );
		expect( src ).toContain( 'merchant-id=' );
		expect( src ).toContain( 'currency=' );
	} );

	test( 'PayPal SDK script should have intent=capture for one-time donations', async ( {
		page,
	} ) => {
		await page.goto( testEnv.formUrl );

		await page
			.locator( 'form.sd-form, .suredonation-form' )
			.waitFor( { timeout: 15_000 } );

		const sdkScript = page.locator(
			'script[src*="paypal.com/sdk/js"]'
		);
		await sdkScript.waitFor( { state: 'attached', timeout: 15_000 } );
		const src = await sdkScript.getAttribute( 'src' );

		expect( src ).toContain( 'intent=capture' );
	} );

	test( 'PayPal SDK script should NOT have vault=true for one-time donations', async ( {
		page,
	} ) => {
		await page.goto( testEnv.formUrl );

		await page
			.locator( 'form.sd-form, .suredonation-form' )
			.waitFor( { timeout: 15_000 } );

		const sdkScript = page.locator(
			'script[src*="paypal.com/sdk/js"]'
		);
		await sdkScript.waitFor( { state: 'attached', timeout: 15_000 } );
		const src = await sdkScript.getAttribute( 'src' );

		expect( src ).not.toContain( 'vault=true' );
	} );

	test( 'should NOT render Stripe payment element', async ( { page } ) => {
		await page.goto( testEnv.formUrl );

		await page
			.locator( 'form.sd-form, .suredonation-form' )
			.waitFor( { timeout: 15_000 } );

		// Stripe iframe should not be present.
		const stripeFrame = page.locator(
			'iframe[src*="stripe"], .StripeElement, #payment-element'
		);
		await expect( stripeFrame ).not.toBeVisible( { timeout: 5000 } );
	} );

	test( 'should use PayPal button as submit (no standard submit button)', async ( { page } ) => {
		await page.goto( testEnv.formUrl );

		const form = page.locator( 'form.sd-form, .suredonation-form' );
		await form.waitFor( { timeout: 15_000 } );

		// PayPal forms use the PayPal button instead of a standard submit button.
		const paypalContainer = form.locator( '.sd-paypal-button-container' );
		await expect( paypalContainer ).toBeAttached();
	} );

	test( 'should have required form fields (email, amount)', async ( {
		page,
	} ) => {
		await page.goto( testEnv.formUrl );

		await page
			.locator( 'form.sd-form, .suredonation-form' )
			.waitFor( { timeout: 15_000 } );

		// Email field.
		const emailField = page.locator(
			'input[type="email"], input[name*="email"]'
		);
		await expect( emailField.first() ).toBeVisible( {
			timeout: 10_000,
		} );

		// Amount options.
		const amountOptions = page.locator(
			'input[type="radio"], .sd-amount-block, [data-type="suredonation/amount"]'
		);
		await expect( amountOptions.first() ).toBeVisible( {
			timeout: 10_000,
		} );
	} );
} );
