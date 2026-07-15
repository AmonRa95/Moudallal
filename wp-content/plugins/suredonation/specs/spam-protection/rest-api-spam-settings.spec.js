/**
 * REST API - Spam Protection (Honeypot) Settings Endpoints
 *
 * Tests the REST API endpoints for the spam-protection settings:
 * GET and POST to /suredonation/v1/settings/spam-protection, including
 * authorization (the route must gate read + write on manage_options).
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	getSpamProtectionSettings,
	enableHoneypot,
	disableHoneypot,
	unwrapSettings,
} = require( '../utils/test-data' );

const SETTINGS_REST_PATH = '/wp-json/suredonation/v1/settings/spam-protection';

test.describe( 'REST API - Spam Protection Settings Endpoints', () => {
	let originalHoneypot;

	test.beforeAll( async ( { requestUtils } ) => {
		// Remember the original state so we can restore it afterwards.
		originalHoneypot = !! unwrapSettings(
			await getSpamProtectionSettings( requestUtils )
		).honeypot;
	} );

	test.afterAll( async ( { requestUtils } ) => {
		// Restore the original honeypot state (default is off).
		if ( originalHoneypot ) {
			await enableHoneypot( requestUtils );
		} else {
			await disableHoneypot( requestUtils );
		}
	} );

	test( 'GET should return a settings object with a boolean honeypot field', async ( {
		requestUtils,
	} ) => {
		const settings = unwrapSettings(
			await getSpamProtectionSettings( requestUtils )
		);

		expect( settings ).toHaveProperty( 'honeypot' );
		expect( typeof settings.honeypot ).toBe( 'boolean' );
	} );

	test( 'POST should enable the honeypot and persist it', async ( {
		requestUtils,
	} ) => {
		const response = await enableHoneypot( requestUtils );
		expect( response ).toHaveProperty( 'success', true );

		const settings = unwrapSettings(
			await getSpamProtectionSettings( requestUtils )
		);
		expect( settings.honeypot ).toBe( true );
	} );

	test( 'POST should disable the honeypot and persist it', async ( {
		requestUtils,
	} ) => {
		const response = await disableHoneypot( requestUtils );
		expect( response ).toHaveProperty( 'success', true );

		const settings = unwrapSettings(
			await getSpamProtectionSettings( requestUtils )
		);
		expect( settings.honeypot ).toBe( false );
	} );

	test.describe( 'Authorization (manage_options-gated)', () => {
		test( 'rejects unauthenticated GET and POST with 401/403', async ( {
			browser,
			baseURL,
		} ) => {
			// Fresh context with no stored admin session.
			const context = await browser.newContext( {
				baseURL,
				storageState: undefined,
			} );

			try {
				const getResponse = await context.request.get(
					SETTINGS_REST_PATH
				);
				expect( [ 401, 403 ] ).toContain( getResponse.status() );

				const postResponse = await context.request.post(
					SETTINGS_REST_PATH,
					{ data: { honeypot: true } }
				);
				expect( [ 401, 403 ] ).toContain( postResponse.status() );
			} finally {
				await context.close();
			}
		} );

		test( 'rejects a low-privilege (subscriber) user with 401/403', async ( {
			browser,
			baseURL,
			requestUtils,
		} ) => {
			const username = `e2e-sub-${ Date.now() }`;
			const password = 'E2e-Subscriber-Pass-123!';

			// Create a subscriber via the admin REST client.
			const user = await requestUtils.rest( {
				method: 'POST',
				path: '/wp/v2/users',
				data: {
					username,
					email: `${ username }@test.local`,
					password,
					roles: [ 'subscriber' ],
				},
			} );
			const userId = user?.id;

			const context = await browser.newContext( {
				baseURL,
				storageState: undefined,
			} );

			try {
				// Log in as the subscriber and read its REST nonce so the
				// request is authenticated — proving the rejection is by
				// capability, not merely a missing session.
				const page = await context.newPage();
				await page.goto( '/wp-login.php' );
				await page.fill( '#user_login', username );
				await page.fill( '#user_pass', password );
				await Promise.all( [
					page.waitForLoadState( 'load' ),
					page.click( '#wp-submit' ),
				] );
				await page.goto( '/wp-admin/' );
				const nonce = await page.evaluate(
					() =>
						( window.wpApiSettings &&
							window.wpApiSettings.nonce ) ||
						''
				);
				const headers = nonce ? { 'X-WP-Nonce': nonce } : {};

				const getResponse = await context.request.get(
					SETTINGS_REST_PATH,
					{ headers }
				);
				expect( [ 401, 403 ] ).toContain( getResponse.status() );

				const postResponse = await context.request.post(
					SETTINGS_REST_PATH,
					{ headers, data: { honeypot: true } }
				);
				expect( [ 401, 403 ] ).toContain( postResponse.status() );
			} finally {
				await context.close();
				if ( userId ) {
					try {
						await requestUtils.rest( {
							method: 'DELETE',
							path: `/wp/v2/users/${ userId }?force=true&reassign=1`,
						} );
					} catch ( e ) {
						// Ignore cleanup errors.
					}
				}
			}
		} );
	} );
} );
