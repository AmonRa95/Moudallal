/**
 * Block Editor - Donation Form Embed Block
 *
 * Tests that the donation form embed block works correctly in the
 * WordPress block editor on regular pages (not just the form CPT editor).
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const { createTestCampaign } = require( '../utils/test-data' );

const testEnv = {
	campaignId: null,
};

/**
 * Dismiss the welcome modal if present.
 *
 * @param {Object} page Playwright page.
 */
async function dismissWelcomeModal( page ) {
	const welcomeModal = page.locator(
		'.components-modal__frame:has-text("Welcome")'
	);
	if (
		await welcomeModal
			.isVisible( { timeout: 3000 } )
			.catch( () => false )
	) {
		await page
			.locator(
				'.components-modal__header button[aria-label="Close"]'
			)
			.click();
	}
}

/**
 * Insert the SureDonation Donation Form block using the block inserter.
 * Searches for "suredonation" to uniquely identify our block among
 * multiple "Donation Form" blocks from different plugins.
 *
 * @param {Object} page Playwright page.
 */
async function insertDonationFormBlock( page ) {
	// Open block inserter via the toolbar button (exact match avoids "Close Block Inserter").
	const inserterButton = page.getByRole( 'button', {
		name: 'Block Inserter',
		exact: true,
	} );
	const isExpanded =
		( await inserterButton.getAttribute( 'aria-expanded' ) ) === 'true';
	if ( ! isExpanded ) {
		await inserterButton.click();
	}

	// Search "suredonation" to uniquely match our block (avoids WooCommerce/GiveWP blocks).
	const searchBox = page.getByRole( 'searchbox', { name: 'Search' } );
	await searchBox.waitFor( { timeout: 10_000 } );
	await searchBox.fill( 'suredonation' );

	// Wait for filtered results — the listbox appears after search narrows results.
	const blockList = page.getByRole( 'listbox', { name: 'Blocks' } );
	await blockList.waitFor( { timeout: 10_000 } );

	// Click the first Donation Form option.
	const option = blockList.getByRole( 'option' ).first();
	await option.click();

	// Wait for the block sidebar to show our block description.
	const sidebar = page.locator( '.block-editor-block-inspector' );
	await sidebar.waitFor( { timeout: 10_000 } );
	await expect(
		sidebar.getByText( 'linked to a campaign' )
	).toBeVisible( { timeout: 5000 } );
}

test.describe( 'Block Editor - Donation Form Embed Block', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		testEnv.campaignId = await createTestCampaign( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		if ( testEnv.campaignId ) {
			try {
				await requestUtils.rest( {
					method: 'DELETE',
					path: `/wp/v2/suredonation_cmpgn/${ testEnv.campaignId }?force=true`,
				} );
			} catch ( e ) {
				// Ignore cleanup errors.
			}
		}
	} );

	test( 'should insert embed block on a regular page with working inspector panel', async ( {
		admin,
		page,
	} ) => {
		await admin.createNewPost( { postType: 'page' } );
		await page
			.locator( '.block-editor-writing-flow' )
			.or( page.locator( 'iframe[name="editor-canvas"]' ) )
			.first()
			.waitFor( { timeout: 60_000 } );

		await dismissWelcomeModal( page );
		await insertDonationFormBlock( page );

		const sidebar = page.locator( '.block-editor-block-inspector' );

		await expect(
			sidebar.getByText( 'Form Selection' )
		).toBeVisible();

		// Wait for campaign select to load (API call must complete).
		await expect( sidebar.locator( 'label:text-is("Campaign")' ) ).toBeVisible( { timeout: 15_000 } );
		await expect( sidebar.locator( 'label:text-is("Form")' ) ).toBeVisible( { timeout: 10_000 } );
	} );

	test( 'should auto-select a campaign and show linked help text', async ( {
		admin,
		page,
	} ) => {
		await admin.createNewPost( { postType: 'page' } );
		await page
			.locator( '.block-editor-writing-flow' )
			.or( page.locator( 'iframe[name="editor-canvas"]' ) )
			.first()
			.waitFor( { timeout: 60_000 } );

		await dismissWelcomeModal( page );
		await insertDonationFormBlock( page );

		const sidebar = page.locator( '.block-editor-block-inspector' );

		// Wait for Campaign select to load (API call), then verify help text.
		await expect(
			sidebar.locator( 'label:text-is("Campaign")' )
		).toBeVisible( { timeout: 15_000 } );
		await expect(
			sidebar.getByText( 'Donations will be linked to this campaign' )
		).toBeVisible( { timeout: 5_000 } );
	} );

	test( 'should not show suredonation/* field blocks in the inserter on regular pages', async ( {
		admin,
		page,
	} ) => {
		await admin.createNewPost( { postType: 'page' } );
		await page
			.locator( '.block-editor-writing-flow' )
			.or( page.locator( 'iframe[name="editor-canvas"]' ) )
			.first()
			.waitFor( { timeout: 60_000 } );

		await dismissWelcomeModal( page );

		// Open block inserter and search for a field block.
		await page
			.getByRole( 'button', { name: 'Block Inserter', exact: true } )
			.click();

		const searchBox = page.getByRole( 'searchbox', { name: 'Search' } );
		await searchBox.waitFor( { timeout: 10_000 } );
		await searchBox.fill( 'suredonation/input' );

		await expect(
			page.getByText( 'No results found.' )
		).toBeVisible( { timeout: 5000 } );
	} );
} );
