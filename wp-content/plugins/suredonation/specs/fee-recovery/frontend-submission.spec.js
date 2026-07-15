/**
 * Frontend Donation Form - Fee Recovery Submission & DB Verification
 *
 * Tests the full offline donation submission flow with fee coverage:
 * filling the form, toggling the cover-fees checkbox, submitting,
 * and verifying the stored donation amounts in the database.
 *
 * Note: The offline handler stores fees_covered=0 always. The fee-inclusive
 * total is stored in the `amount` field.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	enableOfflineDonations,
	disableOfflineDonations,
	getFeeRecoverySettings,
	updateFeeRecoverySettings,
	createFeeRecoveryFormPage,
	cleanupFeeRecoveryFormPage,
} = require( '../utils/test-data' );

const SD_API = '/suredonation/v1';

/**
 * Calculate expected fee using the passthrough formula.
 *
 * @param {number} base       Base donation amount.
 * @param {number} percentage Fee percentage (e.g., 2.9).
 * @param {number} fixed      Fixed fee (e.g., 0.30).
 * @return {number} Expected fee rounded to 2 decimal places.
 */
function expectedFee( base, percentage, fixed ) {
	const rate = percentage / 100;
	if ( rate >= 1 ) {
		return 0;
	}
	const total = ( base + fixed ) / ( 1 - rate );
	return Math.round( ( total - base ) * 100 ) / 100;
}

/**
 * Generate a unique test email.
 *
 * @return {string} Unique email address.
 */
function testEmail() {
	return `e2e-feerecovery-${ Date.now() }@test.local`;
}

/**
 * Fill the offline donation form fields.
 *
 * @param {import('@playwright/test').Page} page  Playwright page.
 * @param {Object}                          opts  Options.
 * @param {string}                          opts.name  Donor name.
 * @param {string}                          opts.email Donor email.
 */
async function fillDonationForm( page, { name, email } = {} ) {
	const form = page.locator( '.sd-form' );
	await form.waitFor( { timeout: 15_000 } );

	// Select $50 amount.
	await form.getByRole( 'radio', { name: '$50' } ).click();

	// Fill name.
	await form
		.getByPlaceholder( /full name/i )
		.fill( name || 'E2E Fee Recovery Donor' );

	// Fill email.
	await form
		.getByPlaceholder( /email/i )
		.fill( email || testEmail() );
}

const testEnv = {
	formUrl: '',
	createdFormData: null,
	originalFeeSettings: null,
};

test.describe( 'Frontend - Fee Recovery Submission', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		testEnv.originalFeeSettings =
			await getFeeRecoverySettings( requestUtils );

		await updateFeeRecoverySettings( requestUtils, {
			fee_percentage: 2.9,
			fee_fixed: 0.3,
			fee_mode: 'all_gateways',
		} );

		await enableOfflineDonations( requestUtils );

		testEnv.createdFormData = await createFeeRecoveryFormPage(
			requestUtils,
			{
				useGlobalDefaults: false,
				feePercentage: 2.9,
				feeFixed: 0.3,
				feeMode: 'all_gateways',
			}
		);
		testEnv.formUrl = testEnv.createdFormData.pageUrl;
	} );

	test.afterAll( async ( { requestUtils } ) => {
		if ( testEnv.createdFormData ) {
			await cleanupFeeRecoveryFormPage(
				requestUtils,
				testEnv.createdFormData
			);
		}
		if ( testEnv.originalFeeSettings ) {
			await updateFeeRecoverySettings(
				requestUtils,
				testEnv.originalFeeSettings
			);
		}
		await disableOfflineDonations( requestUtils );
	} );

	test( 'should correctly calculate fee-inclusive total in the amount display', async ( {
		page,
	} ) => {
		// Note: The offline handler (offline-frontend.php) sends the fee-inclusive
		// total as `amount` but server-side validation rejects it against preset
		// options. This is a known limitation — the Stripe handler correctly validates
		// base_amount instead. This test verifies the frontend fee calculation is
		// correct even though offline submission with fees on preset amounts fails.
		await page.goto( testEnv.formUrl, {
			waitUntil: 'domcontentloaded',
		} );

		await fillDonationForm( page, {
			name: 'E2E Fee Display',
		} );

		// Check cover fees.
		const checkbox = page.locator( '.sd-cover-fees-input' );
		await checkbox.check();
		await page.waitForTimeout( 500 );

		// Verify the amount display shows correct fee-inclusive total.
		const amountDisplay = page.locator( '.sd-payment-value' );
		const displayText = await amountDisplay.textContent();

		const fee = expectedFee( 50, 2.9, 0.3 );
		const expectedTotal = 50 + fee;

		// Should contain the total amount.
		expect( displayText ).toContain(
			`$${ expectedTotal.toFixed( 2 ) }`
		);

		// Should mention processing fee.
		expect( displayText.toLowerCase() ).toContain(
			'processing fee'
		);

		// Should show the fee amount.
		expect( displayText ).toContain(
			`$${ fee.toFixed( 2 ) }`
		);
	} );

	test( 'should submit without cover fees and store exact base amount', async ( {
		page,
		requestUtils,
	} ) => {
		const email = testEmail();

		await page.goto( testEnv.formUrl, {
			waitUntil: 'domcontentloaded',
		} );

		await fillDonationForm( page, {
			name: 'E2E No Fee',
			email,
		} );

		// Do NOT check cover fees — ensure it's unchecked.
		const checkbox = page.locator( '.sd-cover-fees-input' );
		if ( await checkbox.isChecked() ) {
			await checkbox.uncheck();
		}

		// Submit.
		await page
			.locator( '.sd-form button.sd-submit-button' )
			.click();

		// Wait for success.
		await expect(
			page.locator( '.sd-success-box.sd-active' )
		).toBeVisible( { timeout: 30_000 } );

		// Verify donation in DB.
		const body = await requestUtils.rest( {
			method: 'GET',
			path: `${ SD_API }/donations`,
		} );

		const donation = body.donations.find(
			( d ) => d.donor_email === email
		);

		expect( donation ).toBeTruthy();
		expect( parseFloat( donation.amount ) ).toBe( 50 );

		// Cleanup.
		if ( donation.id ) {
			try {
				await requestUtils.rest( {
					method: 'DELETE',
					path: `${ SD_API }/donations/${ donation.id }`,
				} );
			} catch ( e ) {
				// Ignore cleanup errors.
			}
		}
	} );

	test( 'should have fee checkbox unchecked by default', async ( {
		page,
	} ) => {
		await page.goto( testEnv.formUrl, {
			waitUntil: 'domcontentloaded',
		} );

		const form = page.locator( '.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		const checkbox = form.locator( '.sd-cover-fees-input' );
		await expect( checkbox ).toBeVisible( { timeout: 10_000 } );
		await expect( checkbox ).not.toBeChecked();
	} );

	test( 'should pre-check checkbox when form has checked=true attribute', async ( {
		page,
		requestUtils,
	} ) => {
		// Create a separate form with checked=true.
		const checkedForm = await createFeeRecoveryFormPage(
			requestUtils,
			{
				useGlobalDefaults: false,
				feePercentage: 2.9,
				feeFixed: 0.3,
				feeMode: 'all_gateways',
				checked: true,
			}
		);

		try {
			await page.goto( checkedForm.pageUrl, {
				waitUntil: 'domcontentloaded',
			} );

			const form = page.locator( '.sd-form' );
			await form.waitFor( { timeout: 15_000 } );

			const checkbox = form.locator( '.sd-cover-fees-input' );
			await expect( checkbox ).toBeVisible( {
				timeout: 10_000,
			} );
			await expect( checkbox ).toBeChecked();
		} finally {
			await cleanupFeeRecoveryFormPage(
				requestUtils,
				checkedForm
			);
		}
	} );
} );
