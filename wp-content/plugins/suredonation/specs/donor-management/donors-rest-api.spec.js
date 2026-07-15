/**
 * Donors REST API.
 *
 * Tests the donors REST API endpoints for CRUD operations,
 * stats, activity, and export.
 *
 * @package SureDonation
 */

const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	seedDonorTestData,
	cleanupDonorTestData,
} = require( '../utils/test-data' );

const SD_API = '/suredonation/v1';

test.describe( 'Donors REST API', () => {
	let testData;

	test.beforeAll( async ( { requestUtils } ) => {
		testData = await seedDonorTestData( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		if ( testData ) {
			await cleanupDonorTestData( requestUtils, testData );
		}
	} );

	test( 'should list donors with pagination', async ( {
		requestUtils,
	} ) => {
		const response = await requestUtils.rest( {
			method: 'GET',
			path: `${ SD_API }/donors?per_page=2&page=1`,
		} );

		expect( response.donors ).toBeDefined();
		expect( response.donors.length ).toBeLessThanOrEqual( 2 );
		expect( response.pagination ).toBeDefined();
		expect( response.pagination.total ).toBeGreaterThanOrEqual( 2 );
	} );

	test( 'should return aggregate stats', async ( { requestUtils } ) => {
		const response = await requestUtils.rest( {
			method: 'GET',
			path: `${ SD_API }/donors/stats`,
		} );

		expect( response.success ).toBe( true );
		expect( response.stats ).toBeDefined();
		expect( Number( response.stats.total_donors ) ).toBeGreaterThanOrEqual( 2 );
		expect( response.stats.total_donated ).toBeDefined();
	} );

	test( 'should get single donor by ID', async ( { requestUtils } ) => {
		test.skip( ! testData?.donorA?.id, 'No donor A seeded' );

		const response = await requestUtils.rest( {
			method: 'GET',
			path: `${ SD_API }/donors/${ testData.donorA.id }`,
		} );

		expect( response.success ).toBe( true );
		const donor = response.donor;
		expect( donor.id ).toBe( testData.donorA.id );
		expect( donor.email ).toBe( testData.donorA.email );
	} );

	test( 'should update donor fields via PUT', async ( {
		requestUtils,
	} ) => {
		test.skip( ! testData?.donorC?.id, 'No donor C seeded' );

		const response = await requestUtils.rest( {
			method: 'PUT',
			path: `${ SD_API }/donors/${ testData.donorC.id }`,
			data: {
				name: 'E2E Donor Gamma Updated',
				phone: '555-9999',
			},
		} );

		expect( response.success ).toBe( true );

		// Verify the update.
		const getResponse = await requestUtils.rest( {
			method: 'GET',
			path: `${ SD_API }/donors/${ testData.donorC.id }`,
		} );

		expect( getResponse.donor.name ).toBe( 'E2E Donor Gamma Updated' );
		expect( getResponse.donor.phone ).toBe( '555-9999' );

		// Restore.
		await requestUtils.rest( {
			method: 'PUT',
			path: `${ SD_API }/donors/${ testData.donorC.id }`,
			data: { name: 'E2E Donor Gamma' },
		} );
	} );

	test( 'should return donor donations list', async ( {
		requestUtils,
	} ) => {
		test.skip( ! testData?.donorA?.id, 'No donor A seeded' );

		const response = await requestUtils.rest( {
			method: 'GET',
			path: `${ SD_API }/donors/${ testData.donorA.id }/donations`,
		} );

		expect( response.success ).toBe( true );
		expect( response.donations ).toBeDefined();
		// Donor A has 2 donations.
		expect( response.donations.length ).toBeGreaterThanOrEqual( 2 );
	} );

	test( 'should return donor activity data', async ( {
		requestUtils,
	} ) => {
		test.skip( ! testData?.donorA?.id, 'No donor A seeded' );

		const response = await requestUtils.rest( {
			method: 'GET',
			path: `${ SD_API }/donors/${ testData.donorA.id }/activity`,
		} );

		expect( response.success ).toBe( true );
		expect( response.chart_data ).toBeDefined();
		expect( response.stats ).toBeDefined();
	} );

	test( 'should export donors as CSV', async ( { requestUtils } ) => {
		const response = await requestUtils.rest( {
			method: 'GET',
			path: `${ SD_API }/donors/export`,
		} );

		expect( response.success ).toBe( true );
		expect( response.csv ).toBeDefined();
		expect( response.csv ).toContain( 'Email' );
	} );

	test( 'should return 404 for non-existent donor', async ( {
		requestUtils,
	} ) => {
		try {
			await requestUtils.rest( {
				method: 'GET',
				path: `${ SD_API }/donors/999999`,
			} );
			// If we reach here, the API didn't error.
			expect( true ).toBe( false );
		} catch ( error ) {
			expect( error.code || error.data?.status ).toBeDefined();
		}
	} );

	test( 'should search donors by email', async ( { requestUtils } ) => {
		test.skip( ! testData?.donorB?.id, 'No donor B seeded' );

		const response = await requestUtils.rest( {
			method: 'GET',
			path: `${ SD_API }/donors?search=${ encodeURIComponent( testData.donorB.email ) }`,
		} );

		expect( response.donors ).toBeDefined();
		expect( response.donors.length ).toBeGreaterThanOrEqual( 1 );

		const found = response.donors.find(
			( d ) => d.email === testData.donorB.email
		);
		expect( found ).toBeDefined();
	} );
} );
