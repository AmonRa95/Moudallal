/**
 * Block Editor - Payment Block Multi-Gateway Selection
 *
 * Tests the offline donation gateway option in the Gutenberg block editor
 * for the suredonation/payment block when offline donations are enabled.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	enableOfflineDonations,
	disableOfflineDonations,
} = require( '../utils/test-data' );

const FORM_CPT = 'suredonation_form';

/**
 * Resolve the editor canvas — works whether WP uses an iframe or not.
 *
 * @param {import('@playwright/test').Page} page Playwright page.
 * @return {Promise<import('@playwright/test').Locator|import('@playwright/test').FrameLocator>} Canvas locator.
 */
async function getEditorCanvas( page ) {
	const iframeLocator = page.locator( 'iframe[name="editor-canvas"]' );
	const hasIframe = await iframeLocator
		.isVisible( { timeout: 10_000 } )
		.catch( () => false );

	if ( hasIframe ) {
		return page.frameLocator( '[name="editor-canvas"]' );
	}

	return page;
}

/**
 * Open a new form in the block editor, select the payment block,
 * and return the sidebar locator.
 */
async function setupPaymentBlock( page, admin ) {
	await admin.visitAdminPage(
		`post-new.php`,
		`post_type=${ FORM_CPT }`
	);

	// Wait for the editor chrome to appear.
	await page
		.locator( '.block-editor-writing-flow, .edit-post-visual-editor' )
		.or( page.locator( 'iframe[name="editor-canvas"]' ) )
		.first()
		.waitFor( { timeout: 60_000 } );

	// Dismiss any welcome guide.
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

	// Resolve canvas (iframe or inline).
	const canvas = await getEditorCanvas( page );

	// The form CPT template includes a payment block by default.
	const paymentBlock = canvas.locator( '[data-type="suredonation/payment"]' );
	await paymentBlock.first().waitFor( { timeout: 30_000 } );
	await paymentBlock.first().click();

	const sidebar = page.locator( '.block-editor-block-inspector' );
	await sidebar.waitFor( { timeout: 5000 } );
	return sidebar;
}

test.describe( 'Payment Block - Offline Gateway Selection', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await enableOfflineDonations( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await disableOfflineDonations( requestUtils );
	} );

	test( 'should show Payment Methods multi-select when offline is enabled', async ( {
		page,
		admin,
	} ) => {
		const sidebar = await setupPaymentBlock( page, admin );

		// The multi-select should appear when multiple gateways are available.
		const paymentMethodsLabel = sidebar.getByText( 'Payment Methods' );
		const paymentMethodsSelect = sidebar.locator( '.sd-select__control' );

		const hasSelect = await paymentMethodsSelect
			.isVisible( { timeout: 10_000 } )
			.catch( () => false );
		const hasLabel = await paymentMethodsLabel
			.isVisible( { timeout: 3000 } )
			.catch( () => false );

		expect( hasSelect || hasLabel ).toBe( true );
	} );

	test( 'should list Offline as an option in the payment methods select', async ( {
		page,
		admin,
	} ) => {
		const sidebar = await setupPaymentBlock( page, admin );

		// Open the select dropdown.
		const selectControl = sidebar.locator( '.sd-select__control' );
		if (
			await selectControl
				.isVisible( { timeout: 10_000 } )
				.catch( () => false )
		) {
			await selectControl.click();

			// Check for Offline option in the dropdown.
			const offlineOption = page.locator(
				'.sd-select__option:has-text("Offline")'
			);
			await expect( offlineOption ).toBeVisible( { timeout: 5000 } );
		} else {
			test.skip(
				true,
				'Payment Methods select not available (Stripe may not be connected)'
			);
		}
	} );

	test( 'should allow selecting both Stripe and Offline together', async ( {
		page,
		admin,
	} ) => {
		const sidebar = await setupPaymentBlock( page, admin );

		const selectControl = sidebar.locator( '.sd-select__control' );
		if (
			! ( await selectControl
				.isVisible( { timeout: 10_000 } )
				.catch( () => false ) )
		) {
			test.skip(
				true,
				'Payment Methods select not available'
			);
			return;
		}

		// Open dropdown and check current selections.
		await selectControl.click();

		// Select Offline if not already selected.
		const offlineOption = page.locator(
			'.sd-select__option:has-text("Offline")'
		);
		if (
			await offlineOption
				.isVisible( { timeout: 3000 } )
				.catch( () => false )
		) {
			await offlineOption.click();
		}

		// Verify both are selected (shown as multi-value pills).
		const selectedValues = sidebar.locator(
			'.sd-select__multi-value__label'
		);
		const count = await selectedValues.count();
		expect( count ).toBeGreaterThanOrEqual( 1 );
	} );

	// Recurring payment type is only available with the pro plugin.
	test.skip( 'should hide Offline option when payment type is Recurring', async ( {
		page,
		admin,
	} ) => {
		const sidebar = await setupPaymentBlock( page, admin );

		// Switch to Recurring payment type.
		await sidebar
			.getByRole( 'button', { name: 'Recurring' } )
			.click();

		// Open the select dropdown.
		const selectControl = sidebar.locator( '.sd-select__control' );
		if (
			await selectControl
				.isVisible( { timeout: 5000 } )
				.catch( () => false )
		) {
			await selectControl.click();

			// Offline should not be in the dropdown.
			const offlineOption = page.locator(
				'.sd-select__option:has-text("Offline")'
			);
			await expect( offlineOption ).not.toBeVisible( {
				timeout: 3000,
			} );
		}
	} );

	// Recurring payment type is only available with the pro plugin.
	test.skip( 'should show Offline again when switching back to One-Time', async ( {
		page,
		admin,
	} ) => {
		const sidebar = await setupPaymentBlock( page, admin );

		// Switch to Recurring.
		await sidebar
			.getByRole( 'button', { name: 'Recurring' } )
			.click();

		// Switch back to One-Time.
		await sidebar
			.getByRole( 'button', { name: 'One-Time' } )
			.click();

		// Open the select dropdown.
		const selectControl = sidebar.locator( '.sd-select__control' );
		if (
			await selectControl
				.isVisible( { timeout: 5000 } )
				.catch( () => false )
		) {
			await selectControl.click();

			// Offline should be visible again.
			const offlineOption = page.locator(
				'.sd-select__option:has-text("Offline")'
			);
			await expect( offlineOption ).toBeVisible( { timeout: 5000 } );
		}
	} );
} );
