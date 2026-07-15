/**
 * Confirmation Settings - Form Meta
 *
 * Tests that form meta settings (confirmationType, successMessage, redirectUrl)
 * are correctly read and passed to the frontend via both block and shortcode paths.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	createEmbedBlockFormPage,
	createShortcodeFormPage,
	cleanupFormPage,
} = require( '../utils/test-data' );

const CUSTOM_MESSAGE = 'Your generous gift makes a difference!';
const REDIRECT_URL = 'https://example.com/thank-you';

const testEnv = {
	blockDefault: null,
	blockCustomMessage: null,
	blockRedirect: null,
	shortcodeDefault: null,
	shortcodeCustomMessage: null,
	shortcodeRedirect: null,
};

test.describe( 'Confirmation Settings - Block Embed', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		testEnv.blockDefault = await createEmbedBlockFormPage(
			requestUtils
		);

		testEnv.blockCustomMessage = await createEmbedBlockFormPage(
			requestUtils,
			{
				confirmationType: 'message',
				successMessage: CUSTOM_MESSAGE,
			}
		);

		testEnv.blockRedirect = await createEmbedBlockFormPage(
			requestUtils,
			{
				confirmationType: 'redirect',
				redirectUrl: REDIRECT_URL,
			}
		);
	} );

	test.afterAll( async ( { requestUtils } ) => {
		for ( const key of [
			'blockDefault',
			'blockCustomMessage',
			'blockRedirect',
		] ) {
			if ( testEnv[ key ] ) {
				await cleanupFormPage( requestUtils, testEnv[ key ] );
			}
		}
	} );

	test( 'should default to message confirmation type', async ( {
		page,
	} ) => {
		await page.goto( testEnv.blockDefault.pageUrl );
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
	} );

	test( 'should use custom success message from form meta', async ( {
		page,
	} ) => {
		await page.goto( testEnv.blockCustomMessage.pageUrl );
		await page
			.locator( 'form.sd-form' )
			.waitFor( { timeout: 15_000 } );

		const config = await page.evaluate(
			() => window.suredonationPayment
		);

		expect( config ).toBeTruthy();
		expect( config.confirmationType ).toBe( 'message' );
		expect( config.successMessage ).toBe( CUSTOM_MESSAGE );
	} );

	test( 'should use redirect confirmation with URL from form meta', async ( {
		page,
	} ) => {
		await page.goto( testEnv.blockRedirect.pageUrl );
		await page
			.locator( 'form.sd-form' )
			.waitFor( { timeout: 15_000 } );

		const config = await page.evaluate(
			() => window.suredonationPayment
		);

		expect( config ).toBeTruthy();
		expect( config.confirmationType ).toBe( 'redirect' );
		expect( config.redirectUrl ).toBe( REDIRECT_URL );
	} );
} );

test.describe( 'Confirmation Settings - Shortcode', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		testEnv.shortcodeDefault = await createShortcodeFormPage(
			requestUtils
		);

		testEnv.shortcodeCustomMessage = await createShortcodeFormPage(
			requestUtils,
			{
				confirmationType: 'message',
				successMessage: CUSTOM_MESSAGE,
			}
		);

		testEnv.shortcodeRedirect = await createShortcodeFormPage(
			requestUtils,
			{
				confirmationType: 'redirect',
				redirectUrl: REDIRECT_URL,
			}
		);
	} );

	test.afterAll( async ( { requestUtils } ) => {
		for ( const key of [
			'shortcodeDefault',
			'shortcodeCustomMessage',
			'shortcodeRedirect',
		] ) {
			if ( testEnv[ key ] ) {
				await cleanupFormPage( requestUtils, testEnv[ key ] );
			}
		}
	} );

	test( 'should default to message confirmation type', async ( {
		page,
	} ) => {
		await page.goto( testEnv.shortcodeDefault.pageUrl );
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
	} );

	test( 'should use custom success message from form meta', async ( {
		page,
	} ) => {
		await page.goto( testEnv.shortcodeCustomMessage.pageUrl );
		await page
			.locator( 'form.sd-form' )
			.waitFor( { timeout: 15_000 } );

		const config = await page.evaluate(
			() => window.suredonationPayment
		);

		expect( config ).toBeTruthy();
		expect( config.confirmationType ).toBe( 'message' );
		expect( config.successMessage ).toBe( CUSTOM_MESSAGE );
	} );

	test( 'should use redirect confirmation with URL from form meta', async ( {
		page,
	} ) => {
		await page.goto( testEnv.shortcodeRedirect.pageUrl );
		await page
			.locator( 'form.sd-form' )
			.waitFor( { timeout: 15_000 } );

		const config = await page.evaluate(
			() => window.suredonationPayment
		);

		expect( config ).toBeTruthy();
		expect( config.confirmationType ).toBe( 'redirect' );
		expect( config.redirectUrl ).toBe( REDIRECT_URL );
	} );
} );
