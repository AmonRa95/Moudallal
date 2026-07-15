/**
 * Frontend Donation Form - Offline Payment Rendering
 *
 * Tests the frontend donation form rendering when offline is the
 * selected payment gateway. Verifies that the offline payment
 * instructions are displayed and Stripe elements are absent.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	enableOfflineDonations,
	disableOfflineDonations,
	createOfflineFormPage,
	cleanupOfflineFormPage,
} = require( '../utils/test-data' );

const testEnv = {
	formUrl: '',
	createdFormData: null,
};

test.describe( 'Frontend - Offline Donation Form Rendering', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await enableOfflineDonations(
			requestUtils,
			'<p>To make an offline donation, please send a check to our office.</p>'
		);
		testEnv.createdFormData =
			await createOfflineFormPage( requestUtils );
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
	} );

	test( 'should render the donation form on the page', async ( {
		page,
	} ) => {
		await page.goto( testEnv.formUrl );

		const form = page.locator( 'form.sd-form, .suredonation-form' );
		await expect( form ).toBeVisible( { timeout: 15_000 } );
	} );

	test( 'should NOT render Stripe payment element', async ( { page } ) => {
		await page.goto( testEnv.formUrl );

		// Wait for the form to load.
		await page
			.locator( 'form.sd-form, .suredonation-form' )
			.waitFor( { timeout: 15_000 } );

		// Stripe iframe should not be present.
		const stripeFrame = page.locator(
			'iframe[src*="stripe"], .StripeElement, #payment-element'
		);
		await expect( stripeFrame ).not.toBeVisible( { timeout: 5000 } );
	} );

	test( 'should show offline payment instructions text', async ( {
		page,
	} ) => {
		await page.goto( testEnv.formUrl );

		// Wait for the form to load.
		await page
			.locator( 'form.sd-form, .suredonation-form' )
			.waitFor( { timeout: 15_000 } );

		// The offline instructions are inside an accordion that is hidden
		// by CSS (display:none) until JS adds .sd-payment-active to the
		// parent item. Wait for JS to initialize the payment handler.
		const activeItem = page.locator(
			'.sd-accordion-item.sd-payment-active'
		);
		await activeItem.waitFor( { timeout: 15_000 } );

		// Offline instructions container should be visible.
		const offlineInstructions = page.locator( '.sd-offline-instructions' );
		await offlineInstructions.scrollIntoViewIfNeeded();
		await expect( offlineInstructions ).toBeVisible( {
			timeout: 10_000,
		} );

		// Should have some text content.
		const text = await offlineInstructions.textContent();
		expect( text.trim().length ).toBeGreaterThan( 0 );
	} );

	test( 'should have a submit button', async ( { page } ) => {
		await page.goto( testEnv.formUrl );

		const form = page.locator( 'form.sd-form, .suredonation-form' );
		await form.waitFor( { timeout: 15_000 } );

		const submitButton = form.locator(
			'button[type="submit"], .sd-submit-button'
		);
		await expect( submitButton.first() ).toBeVisible( {
			timeout: 15_000,
		} );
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

		// Amount options — radio buttons with $ labels or amount block container.
		const amountOptions = page.locator(
			'input[type="radio"], .sd-amount-block, [data-type="suredonation/amount"]'
		);
		await expect( amountOptions.first() ).toBeVisible( {
			timeout: 10_000,
		} );
	} );

	test( 'should show validation error when submitting empty form', async ( {
		page,
	} ) => {
		await page.goto( testEnv.formUrl );

		const form = page.locator( 'form.sd-form, .suredonation-form' );
		const submitButton = form
			.locator( 'button[type="submit"], .sd-submit-button' )
			.first();

		if (
			await submitButton
				.isVisible( { timeout: 10_000 } )
				.catch( () => false )
		) {
			await submitButton.click();

			const hasError = await page
				.locator(
					'.sd-error, .sd-error-wrap, [class*="error"], [role="alert"]'
				)
				.first()
				.isVisible( { timeout: 5000 } )
				.catch( () => false );

			const invalidFields = await page.evaluate( () => {
				const formEl = document.querySelector( 'form' );
				return formEl
					? formEl.querySelectorAll( ':invalid' ).length
					: 0;
			} );

			expect( hasError || invalidFields > 0 ).toBe( true );
		}
	} );
} );
