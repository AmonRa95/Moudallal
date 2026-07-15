/**
 * Block Editor - Cover Fees Block
 *
 * Tests the suredonation/cover-fees block in the Gutenberg editor.
 * Verifies sidebar controls, global defaults toggle,
 * fee mode selection, and per-gateway inputs.
 *
 * The form is pre-created with the cover-fees block via REST API,
 * then opened in the editor to test sidebar controls.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	createFeeRecoveryFormPage,
	cleanupFeeRecoveryFormPage,
} = require( '../utils/test-data' );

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
 * Open an existing form (with cover-fees block) in the block editor,
 * click the cover-fees block, and return the sidebar locator.
 *
 * @param {import('@playwright/test').Page} page   Playwright page.
 * @param {Object}                          admin  Admin utilities.
 * @param {number}                          formId Form post ID.
 * @return {Promise<Object>} { sidebar, canvas }
 */
async function openFormAndSelectCoverFees( page, admin, formId ) {
	await admin.visitAdminPage(
		'post.php',
		`post=${ formId }&action=edit`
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

	const canvas = await getEditorCanvas( page );

	// Click the cover-fees block that was pre-injected.
	const coverFeesBlock = canvas.locator(
		'[data-type="suredonation/cover-fees"]'
	);
	await coverFeesBlock.first().waitFor( { timeout: 30_000 } );
	await coverFeesBlock.first().click();

	const sidebar = page.locator( '.block-editor-block-inspector' );
	await sidebar.waitFor( { timeout: 5000 } );

	return { sidebar, canvas };
}

const testEnv = {
	createdFormData: null,
};

test.describe( 'Block Editor - Cover Fees Block', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		// Pre-create a form with the cover-fees block injected.
		testEnv.createdFormData = await createFeeRecoveryFormPage(
			requestUtils,
			{
				useGlobalDefaults: true,
				feePercentage: 2.9,
				feeFixed: 0.3,
				feeMode: 'all_gateways',
			}
		);
	} );

	test.afterAll( async ( { requestUtils } ) => {
		if ( testEnv.createdFormData ) {
			await cleanupFeeRecoveryFormPage(
				requestUtils,
				testEnv.createdFormData
			);
		}
	} );

	test( 'should render the Cover Fees block in the editor', async ( {
		page,
		admin,
	} ) => {
		const { canvas } = await openFormAndSelectCoverFees(
			page,
			admin,
			testEnv.createdFormData.formId
		);

		const coverFeesBlock = canvas.locator(
			'[data-type="suredonation/cover-fees"]'
		);
		await expect( coverFeesBlock.first() ).toBeVisible( {
			timeout: 10_000,
		} );
	} );

	test( 'should show Use Global Defaults toggle in sidebar (default: on)', async ( {
		page,
		admin,
	} ) => {
		const { sidebar } = await openFormAndSelectCoverFees(
			page,
			admin,
			testEnv.createdFormData.formId
		);

		const globalDefaultsLabel = sidebar.getByText(
			'Use Global Defaults'
		);
		await expect( globalDefaultsLabel ).toBeVisible( {
			timeout: 5000,
		} );

		// The toggle should be checked by default (form was created with useGlobalDefaults: true).
		const toggleInput = sidebar.locator(
			'.components-toggle-control:has-text("Use Global Defaults") input[type="checkbox"]'
		);
		if (
			await toggleInput
				.isVisible( { timeout: 3000 } )
				.catch( () => false )
		) {
			await expect( toggleInput ).toBeChecked();
		}
	} );

	test( 'should show read-only global fee display when global defaults is on', async ( {
		page,
		admin,
	} ) => {
		const { sidebar } = await openFormAndSelectCoverFees(
			page,
			admin,
			testEnv.createdFormData.formId
		);

		// With global defaults on, should show help text about global settings.
		const helpText = sidebar.getByText(
			'Using global fee rates from Settings'
		);
		await expect( helpText ).toBeVisible( { timeout: 5000 } );
	} );

	test( 'should show fee configuration controls when global defaults is off', async ( {
		page,
		admin,
	} ) => {
		const { sidebar } = await openFormAndSelectCoverFees(
			page,
			admin,
			testEnv.createdFormData.formId
		);

		// Turn off Use Global Defaults.
		const toggleInput = sidebar.locator(
			'.components-toggle-control:has-text("Use Global Defaults") input[type="checkbox"]'
		);
		if (
			await toggleInput
				.isVisible( { timeout: 3000 } )
				.catch( () => false )
		) {
			await toggleInput.click();
		} else {
			await sidebar
				.getByText( 'Use Global Defaults' )
				.click();
		}

		// Should now see Fee Configuration radio.
		const feeConfigLabel = sidebar.getByText(
			'Fee Configuration'
		);
		await expect( feeConfigLabel ).toBeVisible( { timeout: 5000 } );

		// Should see All Gateways and Per Gateway radio options.
		await expect(
			sidebar.getByText( 'All Gateways' )
		).toBeVisible( { timeout: 3000 } );
		await expect(
			sidebar.getByText( 'Per Gateway' )
		).toBeVisible( { timeout: 3000 } );

		// Should see fee input fields.
		await expect(
			sidebar.getByText( 'Fee Percentage (%)' )
		).toBeVisible( { timeout: 3000 } );
		await expect(
			sidebar.getByText( 'Fixed Fee' )
		).toBeVisible( { timeout: 3000 } );
	} );

	test( 'should show per-gateway inputs when Per Gateway mode is selected', async ( {
		page,
		admin,
	} ) => {
		const { sidebar } = await openFormAndSelectCoverFees(
			page,
			admin,
			testEnv.createdFormData.formId
		);

		// Turn off global defaults.
		const toggleInput = sidebar.locator(
			'.components-toggle-control:has-text("Use Global Defaults") input[type="checkbox"]'
		);
		if (
			await toggleInput
				.isVisible( { timeout: 3000 } )
				.catch( () => false )
		) {
			await toggleInput.click();
		} else {
			await sidebar
				.getByText( 'Use Global Defaults' )
				.click();
		}

		// Select Per Gateway radio.
		await sidebar
			.locator( 'input[type="radio"][value="per_gateway"]' )
			.click();

		// Should show gateway-specific fee inputs.
		const gatewayGroup = sidebar.locator( '.sd-gateway-fee-group' );
		const groupCount = await gatewayGroup.count();
		expect( groupCount ).toBeGreaterThanOrEqual( 1 );
	} );

	test( 'should allow toggling Checked by Default', async ( {
		page,
		admin,
	} ) => {
		const { sidebar } = await openFormAndSelectCoverFees(
			page,
			admin,
			testEnv.createdFormData.formId
		);

		// Find the Checked by Default toggle.
		const checkedToggle = sidebar.locator(
			'.components-toggle-control:has-text("Checked by Default") input[type="checkbox"]'
		);

		if (
			! ( await checkedToggle
				.isVisible( { timeout: 3000 } )
				.catch( () => false ) )
		) {
			// Verify at least the label exists.
			const checkedLabel = sidebar.getByText(
				'Checked by Default'
			);
			await expect( checkedLabel ).toBeVisible( {
				timeout: 5000,
			} );
			return;
		}

		// Ensure unchecked state first (prior tests may have changed form state).
		if ( await checkedToggle.isChecked() ) {
			await checkedToggle.click();
		}
		await expect( checkedToggle ).not.toBeChecked();

		// Toggle on.
		await checkedToggle.click();
		await expect( checkedToggle ).toBeChecked();

		// Toggle off again.
		await checkedToggle.click();
		await expect( checkedToggle ).not.toBeChecked();
	} );
} );
