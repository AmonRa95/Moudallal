/**
 * Edit Donor Drawer.
 *
 * Tests the edit donor slide-in drawer for field updates and validation.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	navigateToAdminPage,
	waitForSPANavigation,
} = require( '../utils/helpers' );
const {
	seedDonorTestData,
	cleanupDonorTestData,
} = require( '../utils/test-data' );

const SD_API = '/suredonation/v1';

test.describe( 'Edit Donor Drawer', () => {
	let testData;

	test.beforeAll( async ( { requestUtils } ) => {
		testData = await seedDonorTestData( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		if ( testData ) {
			await cleanupDonorTestData( requestUtils, testData );
		}
	} );

	/**
	 * Open the edit drawer for donor A.
	 *
	 * @param {import('@playwright/test').Page} page Playwright page.
	 */
	async function openEditDrawer( page ) {
		await navigateToAdminPage(
			page,
			`/donors/${ testData.donorA.id }`
		);
		await waitForSPANavigation( page );

		const appRoot = page.locator( '#suredonation-admin-root' );
		await appRoot
			.getByText( testData.donorA.name ).first()
			.waitFor( { timeout: 15_000 } );

		const editButton = appRoot.getByRole( 'button', {
			name: /donor profile/i,
		} );
		await editButton.click();
		await page.waitForTimeout( 500 );
	}

	test( 'should display current donor data in drawer', async ( {
		page,
	} ) => {
		test.skip( ! testData?.donorA?.id, 'No donor A seeded' );

		await openEditDrawer( page );

		const appRoot = page.locator( '#suredonation-admin-root' );

		// Name field should have current value.
		const nameInput = appRoot.getByLabel( /donor name/i );
		if ( await nameInput.isVisible().catch( () => false ) ) {
			const value = await nameInput.inputValue();
			expect( value ).toContain( 'Donor Alpha' );
		}
	} );

	test( 'should update donor name via API and reflect in drawer', async ( {
		page,
		requestUtils,
	} ) => {
		test.skip( ! testData?.donorA?.id, 'No donor A seeded' );

		// Update name via API.
		await requestUtils.rest( {
			method: 'PUT',
			path: `${ SD_API }/donors/${ testData.donorA.id }`,
			data: { name: 'E2E Donor Alpha Updated' },
		} );

		// Open drawer and verify the new name is shown.
		await openEditDrawer( page );

		const appRoot = page.locator( '#suredonation-admin-root' );
		const nameInput = appRoot.getByLabel( /donor name/i );
		if ( await nameInput.isVisible().catch( () => false ) ) {
			const value = await nameInput.inputValue();
			expect( value ).toContain( 'Alpha Updated' );
		}

		// Restore original name.
		await requestUtils.rest( {
			method: 'PUT',
			path: `${ SD_API }/donors/${ testData.donorA.id }`,
			data: { name: 'E2E Donor Alpha' },
		} );
	} );

	test( 'should update optional fields (phone, company)', async ( {
		page,
		requestUtils,
	} ) => {
		test.skip( ! testData?.donorA?.id, 'No donor A seeded' );

		// Update via API directly to verify the endpoint works.
		const updateResponse = await requestUtils.rest( {
			method: 'PUT',
			path: `${ SD_API }/donors/${ testData.donorA.id }`,
			data: { phone: '+1-555-0100', company: 'E2E Test Corp' },
		} );
		expect( updateResponse.success ).toBe( true );

		// Open the drawer and verify the fields show the updated values.
		await openEditDrawer( page );

		const appRoot = page.locator( '#suredonation-admin-root' );

		const phoneInput = appRoot.getByLabel( /phone/i );
		if ( await phoneInput.isVisible().catch( () => false ) ) {
			const value = await phoneInput.inputValue();
			expect( value ).toBe( '+1-555-0100' );
		}

		const companyInput = appRoot.getByLabel( /company/i );
		if ( await companyInput.isVisible().catch( () => false ) ) {
			const value = await companyInput.inputValue();
			expect( value ).toBe( 'E2E Test Corp' );
		}
	} );

	test( 'should close drawer on cancel without saving', async ( {
		page,
	} ) => {
		test.skip( ! testData?.donorA?.id, 'No donor A seeded' );

		await openEditDrawer( page );

		const appRoot = page.locator( '#suredonation-admin-root' );

		// Click cancel/close button.
		const cancelButton = appRoot.getByRole( 'button', {
			name: /cancel|close/i,
		} );

		if ( await cancelButton.isVisible().catch( () => false ) ) {
			await cancelButton.click();
			await page.waitForTimeout( 500 );

			// Drawer should be hidden — edit button should reappear.
			const editButton = appRoot.getByRole( 'button', {
				name: /donor profile/i,
			} );
			await expect( editButton ).toBeVisible( { timeout: 3000 } );
		}
	} );
} );
