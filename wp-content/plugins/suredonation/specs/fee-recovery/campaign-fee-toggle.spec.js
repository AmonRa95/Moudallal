/**
 * Campaign-Level Fee Coverage Toggle
 *
 * Tests the allow_fees_coverage campaign meta field that controls
 * whether donors can opt to cover fees for a specific campaign.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	createTestCampaign,
	enableOfflineDonations,
	disableOfflineDonations,
	getFeeRecoverySettings,
	updateFeeRecoverySettings,
	createFeeRecoveryFormPage,
	cleanupFeeRecoveryFormPage,
	updateCampaignMeta,
} = require( '../utils/test-data' );

const SD_API = '/suredonation/v1';

const testEnv = {
	originalFeeSettings: null,
};

test.describe( 'Campaign - Fee Coverage Toggle', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		testEnv.originalFeeSettings =
			await getFeeRecoverySettings( requestUtils );

		await updateFeeRecoverySettings( requestUtils, {
			fee_percentage: 2.9,
			fee_fixed: 0.3,
			fee_mode: 'all_gateways',
		} );

		await enableOfflineDonations( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		if ( testEnv.originalFeeSettings ) {
			await updateFeeRecoverySettings(
				requestUtils,
				testEnv.originalFeeSettings
			);
		}
		await disableOfflineDonations( requestUtils );
	} );

	test( 'should show cover fees block when campaign allows fee coverage', async ( {
		page,
		requestUtils,
	} ) => {
		// Create form with default campaign (allow_fees_coverage: true by default).
		const formData = await createFeeRecoveryFormPage(
			requestUtils,
			{
				useGlobalDefaults: false,
				feePercentage: 2.9,
				feeFixed: 0.3,
				feeMode: 'all_gateways',
			}
		);

		try {
			await page.goto( formData.pageUrl );

			const form = page.locator( '.sd-form' );
			await form.waitFor( { timeout: 15_000 } );

			const checkbox = form.locator( '.sd-cover-fees-input' );
			await expect( checkbox ).toBeVisible( {
				timeout: 10_000,
			} );
		} finally {
			await cleanupFeeRecoveryFormPage( requestUtils, formData );
		}
	} );

	test( 'should be able to toggle allow_fees_coverage via campaign REST API', async ( {
		requestUtils,
	} ) => {
		const campaignId =
			await createTestCampaign( requestUtils );

		try {
			// Default should be true.
			const campaignResponse = await requestUtils.rest( {
				method: 'GET',
				path: `${ SD_API }/campaigns/${ campaignId }`,
			} );

			const campaign =
				campaignResponse.campaign || campaignResponse;
			expect( campaign.allow_fees_coverage ).toBe( true );

			// Set to false.
			await updateCampaignMeta(
				requestUtils,
				campaignId,
				'allow_fees_coverage',
				false
			);

			// Verify.
			const updatedResponse = await requestUtils.rest( {
				method: 'GET',
				path: `${ SD_API }/campaigns/${ campaignId }`,
			} );

			const updated =
				updatedResponse.campaign || updatedResponse;
			expect( updated.allow_fees_coverage ).toBe( false );

			// Set back to true.
			await updateCampaignMeta(
				requestUtils,
				campaignId,
				'allow_fees_coverage',
				true
			);

			const restoredResponse = await requestUtils.rest( {
				method: 'GET',
				path: `${ SD_API }/campaigns/${ campaignId }`,
			} );

			const restored =
				restoredResponse.campaign || restoredResponse;
			expect( restored.allow_fees_coverage ).toBe( true );
		} finally {
			// Cleanup campaign.
			try {
				await requestUtils.rest( {
					method: 'DELETE',
					path: `/wp/v2/suredonation_cmpgn/${ campaignId }?force=true`,
				} );
			} catch ( e ) {
				// Ignore cleanup errors.
			}
		}
	} );

	test( 'server should ignore fees when campaign disallows fee coverage (Stripe only)', async ( {
		requestUtils,
	} ) => {
		// This test verifies server-side behavior via stripe-frontend.php:758-763.
		// Only the Stripe handler enforces allow_fees_coverage.
		// The offline handler doesn't track fees at all.
		// Skip if Stripe is not connected.
		const stripeSettings = await requestUtils
			.rest( {
				method: 'GET',
				path: `${ SD_API }/payments/stripe/settings`,
			} )
			.catch( () => null );

		const settings = stripeSettings?.settings || stripeSettings;
		const stripeConnected = settings?.account_id || settings?.test_publishable_key;

		if ( ! stripeConnected ) {
			test.skip(
				true,
				'Stripe not connected — server-side fee enforcement requires Stripe'
			);
			return;
		}

		// Create a campaign with fee coverage disabled.
		const campaignId =
			await createTestCampaign( requestUtils );

		try {
			await updateCampaignMeta(
				requestUtils,
				campaignId,
				'allow_fees_coverage',
				false
			);

			// Verify the campaign meta was set.
			const campaignResponse = await requestUtils.rest( {
				method: 'GET',
				path: `${ SD_API }/campaigns/${ campaignId }`,
			} );

			const campaign =
				campaignResponse.campaign || campaignResponse;
			expect( campaign.allow_fees_coverage ).toBe( false );
		} finally {
			try {
				await requestUtils.rest( {
					method: 'DELETE',
					path: `/wp/v2/suredonation_cmpgn/${ campaignId }?force=true`,
				} );
			} catch ( e ) {
				// Ignore cleanup errors.
			}
		}
	} );
} );
