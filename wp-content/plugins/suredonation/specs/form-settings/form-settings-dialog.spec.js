/**
 * Form Settings Dialog - Editor UI
 *
 * Tests the Form Settings button, popover, and dialog modal
 * in the donation form block editor.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	createTestCampaign,
	updateFormMeta,
	enableOfflineDonations,
	disableOfflineDonations,
	createOfflineFormPage,
	cleanupOfflineFormPage,
} = require( '../utils/test-data' );

const FORM_CPT = 'suredonation_form';

const testEnv = {
	campaignId: null,
	formId: null,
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
 * Navigate to the form editor and wait for it to load.
 *
 * @param {Object} page   Playwright page.
 * @param {number} formId Form post ID.
 */
async function openFormEditor( page, formId ) {
	await page.goto(
		`/wp-admin/post.php?post=${ formId }&action=edit`
	);
	await dismissWelcomeModal( page );

	// Wait for the Form Settings button to appear in the header.
	await page
		.locator( '.suredonation-form-settings-button' )
		.waitFor( { timeout: 15_000 } );
}

/**
 * Open the Form Settings dialog via the header button + popover.
 *
 * @param {Object} page Playwright page.
 */
async function openFormSettingsDialog( page ) {
	// Click the Form Settings header button.
	await page.locator( '.suredonation-form-settings-button' ).click();

	// Click "Confirmation Settings" in the popover.
	const popoverItem = page.locator(
		'.suredonation-form-settings-nav-item'
	);
	await popoverItem.first().waitFor( { timeout: 5_000 } );
	await popoverItem.first().click();

	// Wait for dialog to appear.
	await page
		.locator( '#suredonation-dialog-root .suredonation-dialog-panel' )
		.waitFor( { timeout: 5_000 } );
}

test.describe( 'Form Settings Dialog', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		// Create a campaign which auto-creates a default form.
		testEnv.campaignId = await createTestCampaign( requestUtils );

		// Get the default form created for the campaign.
		const formsResponse = await requestUtils.rest( {
			method: 'GET',
			path: `/suredonation/v1/forms?campaign_id=${ testEnv.campaignId }`,
		} );

		const forms = formsResponse.forms || formsResponse;
		testEnv.formId = forms?.[ 0 ]?.id;
	} );

	test.afterAll( async ( { requestUtils } ) => {
		if ( testEnv.campaignId ) {
			await requestUtils.rest( {
				method: 'DELETE',
				path: `/wp/v2/suredonation_cmpgn/${ testEnv.campaignId }?force=true`,
			} );
		}
	} );

	test( 'should show Form Settings button in editor header', async ( {
		page,
	} ) => {
		await openFormEditor( page, testEnv.formId );

		const button = page.locator( '.suredonation-form-settings-button' );
		await expect( button ).toBeVisible();
		await expect( button ).toHaveText( /Form Settings/ );
	} );

	test( 'should open popover with Confirmation Settings on button click', async ( {
		page,
	} ) => {
		await openFormEditor( page, testEnv.formId );

		await page.locator( '.suredonation-form-settings-button' ).click();

		const popover = page.locator( '.suredonation-form-settings-popover' );
		await expect( popover ).toBeVisible( { timeout: 5_000 } );

		const navItem = popover.locator(
			'.suredonation-form-settings-nav-item'
		);
		await expect( navItem ).toHaveCount( 1 );
		await expect( navItem.first() ).toHaveText( /Confirmation Settings/ );
	} );

	test( 'should open dialog with default confirmation settings', async ( {
		page,
	} ) => {
		await openFormEditor( page, testEnv.formId );
		await openFormSettingsDialog( page );

		const dialog = page.locator( '#suredonation-dialog-root' );

		// Check dialog header.
		await expect( dialog.locator( 'text=Form Settings' ).first() ).toBeVisible();

		// Check sidebar nav has active tab.
		await expect(
			dialog.locator( 'nav button >> text=Confirmation Settings' )
		).toBeVisible();

		// Check content area title.
		await expect(
			dialog.locator( 'text=Form Confirmation' ).first()
		).toBeVisible();

		// Check default confirmation type is "Success Message".
		const successRadio = dialog.locator(
			'text=Success Message'
		).first();
		await expect( successRadio ).toBeVisible();

		// Check Save button is disabled (no changes).
		const saveButton = dialog.getByRole( 'button', { name: 'Save' } );
		await expect( saveButton ).toBeDisabled();
	} );

	test( 'should enable Save button when confirmation type is changed', async ( {
		page,
	} ) => {
		await openFormEditor( page, testEnv.formId );
		await openFormSettingsDialog( page );

		const dialog = page.locator( '#suredonation-dialog-root' );
		const saveButton = dialog.getByRole( 'button', { name: 'Save' } );

		// Save should be disabled initially.
		await expect( saveButton ).toBeDisabled();

		// Click "Redirect" radio button wrapper (Force UI RadioButton).
		await dialog
			.getByText( 'Redirect', { exact: true } )
			.click();

		// Save should now be enabled.
		await expect( saveButton ).toBeEnabled();
	} );

	test( 'should show sub-options when Redirect is selected', async ( {
		page,
	} ) => {
		await openFormEditor( page, testEnv.formId );
		await openFormSettingsDialog( page );

		const dialog = page.locator( '#suredonation-dialog-root' );

		// Select Redirect.
		await dialog
			.getByText( 'Redirect', { exact: true } )
			.click();

		// Should show "Redirect to" label with sub-options.
		await expect(
			dialog.locator( 'text=Redirect to' ).first()
		).toBeVisible();

		// Should show Page and Custom URL sub-options.
		await expect(
			dialog.getByText( 'Page', { exact: true } )
		).toBeVisible();
		await expect(
			dialog.getByText( 'Custom URL', { exact: true } )
		).toBeVisible();
	} );

	test( 'should show page selector when Page redirect option is selected', async ( {
		page,
	} ) => {
		await openFormEditor( page, testEnv.formId );
		await openFormSettingsDialog( page );

		const dialog = page.locator( '#suredonation-dialog-root' );

		// Select Redirect.
		await dialog
			.getByText( 'Redirect', { exact: true } )
			.click();

		// Page should be selected by default (first sub-option).
		await expect(
			dialog.locator( 'text=Select Page to redirect' ).first()
		).toBeVisible();
	} );

	test( 'should show URL input when Custom URL redirect option is selected', async ( {
		page,
	} ) => {
		await openFormEditor( page, testEnv.formId );
		await openFormSettingsDialog( page );

		const dialog = page.locator( '#suredonation-dialog-root' );

		// Select Redirect → Custom URL.
		await dialog
			.getByText( 'Redirect', { exact: true } )
			.click();
		await dialog
			.getByText( 'Custom URL', { exact: true } )
			.click();

		// Should show Custom URL input.
		const urlInput = dialog.locator( '#custom-url-input' );
		await expect( urlInput ).toBeVisible();
	} );

	test( 'should validate Custom URL is required', async ( { page } ) => {
		await openFormEditor( page, testEnv.formId );
		await openFormSettingsDialog( page );

		const dialog = page.locator( '#suredonation-dialog-root' );
		const saveButton = dialog.getByRole( 'button', { name: 'Save' } );

		// Select Redirect → Custom URL.
		await dialog
			.getByText( 'Redirect', { exact: true } )
			.click();
		await dialog
			.getByText( 'Custom URL', { exact: true } )
			.click();

		// Try to save with empty URL.
		await saveButton.click();

		// Should show validation error.
		await expect(
			dialog.locator( 'text=This field is required.' ).first()
		).toBeVisible();
	} );

	test( 'should show After Form Submission options for Success Message type', async ( {
		page,
	} ) => {
		await openFormEditor( page, testEnv.formId );
		await openFormSettingsDialog( page );

		const dialog = page.locator( '#suredonation-dialog-root' );

		// Should show "After Form Submission" section.
		await expect(
			dialog.locator( 'text=After Form Submission' ).first()
		).toBeVisible();

		// Should show Hide Form and Reset Form options.
		await expect(
			dialog.locator( 'text=Hide Form' ).first()
		).toBeVisible();
		await expect(
			dialog.locator( 'text=Reset Form' ).first()
		).toBeVisible();
	} );

	test( 'should show Add Tag dropdown for smart tags', async ( {
		page,
	} ) => {
		await openFormEditor( page, testEnv.formId );
		await openFormSettingsDialog( page );

		const dialog = page.locator( '#suredonation-dialog-root' );

		// Should show "Add Tag" button.
		const addTagButton = dialog.locator( 'text=Add Tag' ).first();
		await expect( addTagButton ).toBeVisible();
	} );

	test( 'should allow typing in TinyMCE editor and switching Visual/HTML tabs', async ( {
		page,
	} ) => {
		await openFormEditor( page, testEnv.formId );
		await openFormSettingsDialog( page );

		const dialog = page.locator( '#suredonation-dialog-root' );

		// Wait for TinyMCE iframe to load.
		const editorIframe = dialog.locator(
			'#suredonation-confirmation-message_ifr'
		);
		await expect( editorIframe ).toBeVisible( { timeout: 10_000 } );

		// Type in the Visual editor via TinyMCE iframe.
		const editorBody = editorIframe.contentFrame().locator( 'body' );
		await editorBody.click();
		await editorBody.pressSequentially( 'Hello from E2E test' );

		// Verify the text was typed.
		await expect( editorBody ).toContainText( 'Hello from E2E test' );

		// Switch to HTML tab.
		const htmlTab = dialog.locator( 'text=HTML' ).first();
		await htmlTab.click();

		// The textarea should be visible in HTML mode and contain the typed text.
		const textarea = dialog.locator(
			'#suredonation-confirmation-message'
		);
		await expect( textarea ).toBeVisible( { timeout: 5_000 } );
		const htmlContent = await textarea.inputValue();
		expect( htmlContent ).toContain( 'Hello from E2E test' );

		// Switch back to Visual tab.
		const visualTab = dialog.locator( 'text=Visual' ).first();
		await visualTab.click();

		// Editor iframe should be visible again.
		await expect( editorIframe ).toBeVisible( { timeout: 5_000 } );
	} );

	test( 'should close dialog on X button click', async ( { page } ) => {
		await openFormEditor( page, testEnv.formId );
		await openFormSettingsDialog( page );

		const dialogPanel = page.locator(
			'#suredonation-dialog-root .suredonation-dialog-panel'
		);
		await expect( dialogPanel ).toBeVisible();

		// Click the X close button in the dialog header (first row, right side).
		// The dialog header has: Title (left) + Close button (right).
		const dialogHeader = dialogPanel.locator(
			'> div > div:first-child'
		);
		const closeButton = dialogHeader.getByRole( 'button' ).last();
		await closeButton.click();

		// Dialog should be hidden.
		await expect( dialogPanel ).not.toBeVisible( { timeout: 5_000 } );
	} );

	test( 'should close dialog on Escape key', async ( { page } ) => {
		await openFormEditor( page, testEnv.formId );
		await openFormSettingsDialog( page );

		const dialogPanel = page.locator(
			'#suredonation-dialog-root .suredonation-dialog-panel'
		);
		await expect( dialogPanel ).toBeVisible();

		// Press Escape.
		await page.keyboard.press( 'Escape' );

		// Dialog should be hidden.
		await expect( dialogPanel ).not.toBeVisible( { timeout: 3_000 } );
	} );

	test( 'should save and persist confirmation settings', async ( {
		page,
		requestUtils,
	} ) => {
		await openFormEditor( page, testEnv.formId );
		await openFormSettingsDialog( page );

		const dialog = page.locator( '#suredonation-dialog-root' );
		const saveButton = dialog.getByRole( 'button', { name: 'Save' } );

		// Select Redirect → Custom URL.
		await dialog
			.getByText( 'Redirect', { exact: true } )
			.click();
		await dialog
			.getByText( 'Custom URL', { exact: true } )
			.click();

		// Enter a URL.
		const urlInput = dialog.locator( '#custom-url-input' );
		await urlInput.fill( 'https://example.com/thank-you' );

		// Save.
		await saveButton.click();

		// Wait for save to complete (button becomes disabled again).
		await expect( saveButton ).toBeDisabled( { timeout: 10_000 } );

		// Verify meta was saved via REST API.
		const form = await requestUtils.rest( {
			method: 'GET',
			path: `/wp/v2/${ FORM_CPT }/${ testEnv.formId }?context=edit`,
		} );

		const confirmationMeta = form.meta?._suredonation_form_confirmation;
		expect( confirmationMeta ).toBeTruthy();

		const settings = JSON.parse( confirmationMeta );
		expect( settings.confirmation_type ).toBe( 'custom url' );
		expect( settings.custom_url ).toBe( 'https://example.com/thank-you' );

		// Reset back to default for other tests.
		await updateFormMeta( requestUtils, testEnv.formId, {
			_suredonation_form_confirmation: '',
		} );
	} );
} );

test.describe( 'Confirmation Settings - Frontend Integration', () => {
	const frontendEnv = {
		campaignId: null,
		formId: null,
		pageId: null,
	};

	test.beforeAll( async ( { requestUtils } ) => {
		frontendEnv.campaignId = await createTestCampaign( requestUtils );

		const formsResponse = await requestUtils.rest( {
			method: 'GET',
			path: `/suredonation/v1/forms?campaign_id=${ frontendEnv.campaignId }`,
		} );
		const forms = formsResponse.forms || formsResponse;
		frontendEnv.formId = forms?.[ 0 ]?.id;
	} );

	test.afterAll( async ( { requestUtils } ) => {
		if ( frontendEnv.pageId ) {
			await requestUtils.rest( {
				method: 'DELETE',
				path: `/wp/v2/pages/${ frontendEnv.pageId }?force=true`,
			} );
		}
		if ( frontendEnv.campaignId ) {
			await requestUtils.rest( {
				method: 'DELETE',
				path: `/wp/v2/suredonation_cmpgn/${ frontendEnv.campaignId }?force=true`,
			} );
		}
	} );

	test( 'should pass custom url redirect settings to frontend config', async ( {
		page,
		requestUtils,
	} ) => {
		// Set confirmation to custom URL redirect.
		await updateFormMeta( requestUtils, frontendEnv.formId, {
			_suredonation_form_confirmation: JSON.stringify( {
				confirmation_type: 'custom url',
				message: '',
				submission_action: 'hide form',
				custom_url: 'https://example.com/donated',
				page_url: '',
			} ),
		} );

		// Create a page with the embed block.
		const blockAttrs = {
			formId: frontendEnv.formId,
			campaignId: frontendEnv.campaignId,
		};
		const embedPage = await requestUtils.rest( {
			method: 'POST',
			path: '/wp/v2/pages',
			data: {
				title: `E2E Confirm Custom URL ${ Date.now() }`,
				status: 'publish',
				content: `<!-- wp:suredonation/donation-form ${ JSON.stringify( blockAttrs ) } /-->`,
			},
		} );
		frontendEnv.pageId = embedPage.id;

		await page.goto( embedPage.link );
		await page
			.locator( 'form.sd-form' )
			.waitFor( { timeout: 15_000 } );

		const config = await page.evaluate(
			() => window.suredonationPayment
		);

		expect( config ).toBeTruthy();
		expect( config.confirmationType ).toBe( 'redirect' );
		expect( config.redirectUrl ).toBe( 'https://example.com/donated' );
	} );

	test( 'should pass success message settings to frontend config', async ( {
		page,
		requestUtils,
	} ) => {
		const customMessage = '<p>Thank you for your generosity!</p>';

		// Set confirmation to success message.
		await updateFormMeta( requestUtils, frontendEnv.formId, {
			_suredonation_form_confirmation: JSON.stringify( {
				confirmation_type: 'same page',
				message: customMessage,
				submission_action: 'reset form',
				custom_url: '',
				page_url: '',
			} ),
		} );

		// Clean up old page if it exists.
		if ( frontendEnv.pageId ) {
			await requestUtils.rest( {
				method: 'DELETE',
				path: `/wp/v2/pages/${ frontendEnv.pageId }?force=true`,
			} );
		}

		const blockAttrs = {
			formId: frontendEnv.formId,
			campaignId: frontendEnv.campaignId,
		};
		const embedPage = await requestUtils.rest( {
			method: 'POST',
			path: '/wp/v2/pages',
			data: {
				title: `E2E Confirm Message ${ Date.now() }`,
				status: 'publish',
				content: `<!-- wp:suredonation/donation-form ${ JSON.stringify( blockAttrs ) } /-->`,
			},
		} );
		frontendEnv.pageId = embedPage.id;

		await page.goto( embedPage.link );
		await page
			.locator( 'form.sd-form' )
			.waitFor( { timeout: 15_000 } );

		const config = await page.evaluate(
			() => window.suredonationPayment
		);

		expect( config ).toBeTruthy();
		expect( config.confirmationType ).toBe( 'message' );
		expect( config.successMessage ).toContain(
			'Thank you for your generosity!'
		);
		expect( config.submissionAction ).toBe( 'reset form' );
	} );

	test( 'should use default settings when no meta is saved', async ( {
		page,
		requestUtils,
	} ) => {
		// Clear confirmation meta.
		await updateFormMeta( requestUtils, frontendEnv.formId, {
			_suredonation_form_confirmation: '',
		} );

		if ( frontendEnv.pageId ) {
			await requestUtils.rest( {
				method: 'DELETE',
				path: `/wp/v2/pages/${ frontendEnv.pageId }?force=true`,
			} );
		}

		const blockAttrs = {
			formId: frontendEnv.formId,
			campaignId: frontendEnv.campaignId,
		};
		const embedPage = await requestUtils.rest( {
			method: 'POST',
			path: '/wp/v2/pages',
			data: {
				title: `E2E Confirm Default ${ Date.now() }`,
				status: 'publish',
				content: `<!-- wp:suredonation/donation-form ${ JSON.stringify( blockAttrs ) } /-->`,
			},
		} );
		frontendEnv.pageId = embedPage.id;

		await page.goto( embedPage.link );
		await page
			.locator( 'form.sd-form' )
			.waitFor( { timeout: 15_000 } );

		const config = await page.evaluate(
			() => window.suredonationPayment
		);

		expect( config ).toBeTruthy();
		expect( config.confirmationType ).toBe( 'message' );
		expect( config.successMessage ).toBeTruthy();
		expect( config.redirectUrl ).toBe( '' );
		expect( config.submissionAction ).toBe( 'hide form' );
	} );
} );

test.describe( 'Confirmation Settings - Form Submission Behavior', () => {
	const submissionEnv = {
		formData: null,
	};

	let testCounter = 0;
	function testEmail() {
		return `e2e-confirm-${ ++testCounter }-${ Date.now() }@test.local`;
	}

	async function fillAndSubmitForm( page ) {
		const form = page.locator( '.sd-form' );
		await form.waitFor( { timeout: 15_000 } );

		// Select $50 amount.
		await form.getByRole( 'radio', { name: '$50' } ).click();

		// Fill name and email.
		await form
			.getByPlaceholder( /full name/i )
			.fill( 'E2E Confirm Test' );
		await form.getByPlaceholder( /email/i ).fill( testEmail() );

		// Submit.
		await form.locator( 'button.sd-submit-button' ).click();
	}

	test.beforeAll( async ( { requestUtils } ) => {
		await enableOfflineDonations( requestUtils );
		submissionEnv.formData = await createOfflineFormPage( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		if ( submissionEnv.formData ) {
			await cleanupOfflineFormPage(
				requestUtils,
				submissionEnv.formData
			);
		}
		await disableOfflineDonations( requestUtils );
	} );

	test( 'should show success message after submission with default settings', async ( {
		page,
	} ) => {
		await page.goto( submissionEnv.formData.pageUrl, {
			waitUntil: 'domcontentloaded',
		} );
		await fillAndSubmitForm( page );

		// Success box should appear.
		const successBox = page.locator( '.sd-success-box.sd-active' );
		await expect( successBox ).toBeVisible( { timeout: 30_000 } );

		// Should show "Thank You" in the confirmation message.
		await expect(
			successBox.locator( '.sd-success-box-description' )
		).toContainText( /thank you/i );

		// Form should be hidden.
		const form = page.locator( '.sd-form' );
		await expect( form ).toBeHidden();
	} );

	test( 'should show custom success message after submission', async ( {
		page,
		requestUtils,
	} ) => {
		const customMessage = 'We appreciate your generous support!';

		// Set custom success message.
		await updateFormMeta(
			requestUtils,
			submissionEnv.formData.formId,
			{
				_suredonation_form_confirmation: JSON.stringify( {
					confirmation_type: 'same page',
					message: `<p>${ customMessage }</p>`,
					submission_action: 'hide form',
					custom_url: '',
					page_url: '',
				} ),
			}
		);

		await page.goto( submissionEnv.formData.pageUrl, {
			waitUntil: 'domcontentloaded',
		} );
		await fillAndSubmitForm( page );

		// Success box should appear with custom message.
		const successBox = page.locator( '.sd-success-box.sd-active' );
		await expect( successBox ).toBeVisible( { timeout: 30_000 } );

		await expect(
			successBox.locator( '.sd-success-box-description' )
		).toContainText( customMessage );

		// Reset meta.
		await updateFormMeta(
			requestUtils,
			submissionEnv.formData.formId,
			{ _suredonation_form_confirmation: '' }
		);
	} );

	test( 'should redirect after submission with redirect confirmation type', async ( {
		page,
		requestUtils,
	} ) => {
		const redirectTarget = '/wp-admin/';

		// Set redirect confirmation.
		await updateFormMeta(
			requestUtils,
			submissionEnv.formData.formId,
			{
				_suredonation_form_confirmation: JSON.stringify( {
					confirmation_type: 'custom url',
					message: '',
					submission_action: 'hide form',
					custom_url: redirectTarget,
					page_url: '',
				} ),
			}
		);

		await page.goto( submissionEnv.formData.pageUrl, {
			waitUntil: 'domcontentloaded',
		} );
		await fillAndSubmitForm( page );

		// Should navigate to redirect URL.
		await page.waitForURL( `**${ redirectTarget }*`, {
			timeout: 30_000,
		} );

		expect( page.url() ).toContain( redirectTarget );

		// Reset meta.
		await updateFormMeta(
			requestUtils,
			submissionEnv.formData.formId,
			{ _suredonation_form_confirmation: '' }
		);
	} );
} );
