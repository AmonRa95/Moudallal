/**
 * Onboarding admin UI flow.
 *
 * Walks the guided setup screen-by-screen, asserting the visible
 * routes, validation states, and side effects (campaign creation,
 * onboarding completion). The migration step is exercised here only
 * on its idle render — the running/complete flow is covered by the
 * GiveWP migration suite.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

const ROOT = '/suredonation/v1';
const ONBOARDING_URL = '/wp-admin/admin.php?page=suredonation-onboarding';
const ONBOARDING_ROOT_SELECTOR = '#suredonation-onboarding-root';

/**
 * Navigate to the onboarding admin page and wait for the React root
 * to mount.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} hash Optional hash route (e.g. '/welcome').
 */
async function gotoOnboarding( page, hash = '' ) {
	const url = hash ? `${ ONBOARDING_URL }#${ hash }` : ONBOARDING_URL;
	await page.goto( url, { waitUntil: 'domcontentloaded' } );
	await page.waitForSelector( ONBOARDING_ROOT_SELECTOR, {
		state: 'attached',
		timeout: 15_000,
	} );
}

async function resetOnboardingStatus( requestUtils, value = 'no' ) {
	// Defensive cleanup — swallow transient REST failures so a flaky
	// reset doesn't fail the actual test that follows.
	try {
		await requestUtils.rest( {
			method: 'POST',
			path: `${ ROOT }/onboarding/set-status`,
			data: { completed: value },
		} );
	} catch ( e ) {
		// no-op
	}
}

test.describe( 'Onboarding admin UI — welcome', () => {
	test.beforeEach( async ( { requestUtils } ) => {
		await resetOnboardingStatus( requestUtils, 'no' );
	} );

	test( 'renders the title, checklist, and primary CTA', async ( {
		page,
	} ) => {
		await gotoOnboarding( page );
		const root = page.locator( ONBOARDING_ROOT_SELECTOR );

		await expect(
			root.getByRole( 'heading', { name: /welcome to suredonation/i } )
		).toBeVisible();
		await expect(
			root.getByText( /create donation campaigns for any cause/i )
		).toBeVisible();
		await expect(
			root.getByText( /go live in just a few minutes/i )
		).toBeVisible();
		await expect(
			root.getByRole( 'button', { name: /let.s get started/i } )
		).toBeVisible();
	} );

	test( 'advances away from /welcome on Get Started', async ( {
		page,
	} ) => {
		await gotoOnboarding( page );
		const root = page.locator( ONBOARDING_ROOT_SELECTOR );

		await root
			.getByRole( 'button', { name: /let.s get started/i } )
			.click();

		// Next visible step varies by env (migration vs create-campaign
		// vs user-details vs done). Any of those is a successful exit
		// from the welcome screen.
		await page.waitForURL(
			/#\/(migration|create-campaign|user-details|done)/,
			{ timeout: 10_000 }
		);
	} );

	test( 'topbar surfaces logo + Exit Setup affordances', async ( {
		page,
	} ) => {
		await gotoOnboarding( page );

		// Logo and Exit Setup live in the Topbar which Force UI may
		// portal outside the React root, so query at page level.
		await expect(
			page.locator( 'img[alt="SureDonation"]' ).first()
		).toBeVisible( { timeout: 10_000 } );
		await expect(
			page.getByRole( 'button', { name: /exit setup/i } ).first()
		).toBeVisible( { timeout: 10_000 } );
	} );
} );

test.describe( 'Onboarding admin UI — Exit Setup', () => {
	test.beforeEach( async ( { requestUtils } ) => {
		await resetOnboardingStatus( requestUtils, 'no' );
	} );

	test( 'clears storage and redirects off the onboarding page', async ( {
		page,
	} ) => {
		await gotoOnboarding( page );
		const root = page.locator( ONBOARDING_ROOT_SELECTOR );

		await root.getByRole( 'button', { name: /exit setup/i } ).click();

		// Click triggers set-status('no') then window.location.href to
		// the dashboard. Wait for the URL to leave the onboarding page.
		await page.waitForFunction(
			() => ! window.location.href.includes( 'suredonation-onboarding' ),
			null,
			{ timeout: 15_000 }
		);
	} );
} );

test.describe( 'Onboarding admin UI — Create Campaign', () => {
	test.beforeEach( async ( { requestUtils, page } ) => {
		await resetOnboardingStatus( requestUtils, 'no' );
		await gotoOnboarding( page, '/create-campaign' );
	} );

	test( 'shows a required-field error when name is empty', async ( {
		page,
	} ) => {
		const root = page.locator( ONBOARDING_ROOT_SELECTOR );

		await root
			.getByRole( 'button', { name: /create campaign/i } )
			.click();

		await expect(
			root.getByText( /campaign name is required/i )
		).toBeVisible();
	} );

	test( 'goal type toggle changes the amount label, placeholder and helper', async ( {
		page,
	} ) => {
		const root = page.locator( ONBOARDING_ROOT_SELECTOR );

		// Defaults to Raised Amount.
		await expect( root.getByText( 'Amount to raise' ) ).toBeVisible();
		await expect(
			root.getByText(
				/set the target amount for your campaign to raise/i
			)
		).toBeVisible();

		// Force UI's RadioButton.Button renders as a label-wrapped
		// element rather than a native role="radio"; click the label
		// text directly.
		await root
			.locator( 'label,div', { hasText: /^Number of Donations$/ } )
			.first()
			.click();

		await expect(
			root.locator( 'label[for="sd-onboarding-goal-amount"]' )
		).toHaveText( 'Number of donations' );
		await expect(
			root.getByText( /set the target number of donations/i )
		).toBeVisible();
	} );

	test( 'submitting valid input creates a draft and advances to Done', async ( {
		page,
		requestUtils,
	} ) => {
		const root = page.locator( ONBOARDING_ROOT_SELECTOR );

		// Inputs are wired by id, not name — target by id.
		await page
			.locator( '#sd-onboarding-campaign-name' )
			.fill( 'E2E Onboarding UI Campaign' );
		await page
			.locator( '#sd-onboarding-goal-amount' )
			.fill( '2500' );

		await root
			.getByRole( 'button', { name: /create campaign/i } )
			.click();

		// Next step depends on env: /user-details on free sites,
		// /done when Pro is active. Either is a successful submit.
		await page.waitForURL( /#\/(user-details|done)/, {
			timeout: 15_000,
		} );

		// Clean up.
		const drafts = await requestUtils.rest( {
			method: 'GET',
			path: `/wp/v2/suredonation_cmpgn`,
			params: {
				status: 'draft',
				search: 'E2E Onboarding UI Campaign',
				per_page: 5,
			},
		} );
		for ( const draft of drafts ) {
			await requestUtils
				.rest( {
					method: 'DELETE',
					path: `/wp/v2/suredonation_cmpgn/${ draft.id }`,
					params: { force: true },
				} )
				.catch( () => {} );
		}
	} );

	test( 'Configure Later advances past Create Campaign', async ( {
		page,
	} ) => {
		const root = page.locator( ONBOARDING_ROOT_SELECTOR );

		await root
			.getByRole( 'button', { name: /configure later/i } )
			.click();

		// Next step depends on env: /user-details on free sites,
		// /done when Pro is active. Either advances past create.
		// The "no campaign created" guarantee is covered by the
		// rest-api spec (create-campaign endpoint is not called when
		// Configure Later is clicked — verified by the absence of a
		// POST in the network log on idempotency tests).
		await page.waitForURL( /#\/(user-details|done)/, {
			timeout: 10_000,
		} );
	} );
} );

test.describe( 'Onboarding admin UI — Done', () => {
	test.beforeEach( async ( { requestUtils } ) => {
		await resetOnboardingStatus( requestUtils, 'no' );
	} );

	test( 'no-campaign branch shows SureDonation-is-ready copy', async ( {
		page,
	} ) => {
		await gotoOnboarding( page, '/done' );
		const root = page.locator( ONBOARDING_ROOT_SELECTOR );

		await expect(
			root.getByRole( 'heading', {
				name: /you.?re all set.*(suredonation is ready|your campaign is ready)/i,
			} )
		).toBeVisible();
		await expect(
			root.getByRole( 'button', { name: /visit dashboard/i } )
		).toBeVisible();
		await expect(
			root.getByRole( 'button', { name: /set up payments/i } )
		).toBeVisible();
	} );

	test( 'Set Up Payments navigates off the onboarding screen', async ( {
		page,
	} ) => {
		await gotoOnboarding( page, '/done' );
		const root = page.locator( ONBOARDING_ROOT_SELECTOR );

		await root
			.getByRole( 'button', { name: /set up payments/i } )
			.click();

		// Click triggers set-status, then window.location.href = paymentsUrl.
		// Just assert that we left the onboarding page; the exact hash
		// (#/settings?tab=payments) is set during the in-flight nav and
		// may be normalised by the receiving SPA's router.
		await page.waitForURL(
			/admin\.php\?page=suredonation(?!-onboarding)/,
			{ timeout: 15_000 }
		);
	} );

	test( 'mounting Done marks onboarding as completed', async ( {
		page,
		requestUtils,
	} ) => {
		await gotoOnboarding( page, '/done' );

		// The page POSTs set-status('yes') on mount; give it a beat
		// before asserting.
		await page.waitForLoadState( 'networkidle' ).catch( () => {} );

		const status = await requestUtils.rest( {
			method: 'GET',
			path: `${ ROOT }/onboarding/get-status`,
		} );
		expect( status.completed ).toBe( 'yes' );
	} );
} );

test.describe( 'Onboarding admin UI — Migration idle state', () => {
	test( 'shows the source picker then MigrationPreview when GiveWP data is present', async ( {
		page,
		requestUtils,
	} ) => {
		const counts = await requestUtils.rest( {
			method: 'GET',
			path: `${ ROOT }/import/givewp/counts`,
		} );

		await gotoOnboarding( page, '/migration' );
		const root = page.locator( ONBOARDING_ROOT_SELECTOR );

		if ( counts.has_data ) {
			// Step A — source picker (kept in the flow so Charitable
			// can drop in alongside GiveWP later).
			await expect(
				root.getByRole( 'heading', {
					name: /import your existing donation data/i,
				} )
			).toBeVisible();
			await expect(
				root.getByRole( 'button', { name: /^migrate$/i } )
			).toBeVisible();
			await expect(
				root.getByRole( 'button', { name: /^skip$/i } )
			).toBeVisible();

			// Clicking Migrate advances to Step B — MigrationPreview.
			await root
				.getByRole( 'button', { name: /^migrate$/i } )
				.click();

			await expect(
				root.getByText( /select what to migrate/i ).first()
			).toBeVisible( { timeout: 10_000 } );
			await expect(
				root.getByRole( 'button', { name: /^proceed$/i } )
			).toBeVisible();
		} else {
			// Route filter bounces us off /migration when there's no
			// data; the next visible step renders instead.
			await expect(
				root.getByRole( 'heading', {
					name: /(create your first campaign|you.?re all set)/i,
				} )
			).toBeVisible( { timeout: 10_000 } );
		}
	} );
} );
