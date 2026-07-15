/**
 * GiveWP migration REST API (Free).
 *
 * Covers the auth + validation contract of every route under
 * /suredonation/v1/import/givewp/* — counts, preview, start, batch, csv.
 *
 * @package SureDonation
 */

const fs = require( 'fs' );
const os = require( 'os' );
const path = require( 'path' );
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

const SD_API = '/suredonation/v1';

test.describe( 'GiveWP migration REST API', () => {
	test( 'GET counts returns the expected envelope', async ( {
		requestUtils,
	} ) => {
		const response = await requestUtils.rest( {
			method: 'GET',
			path: `${ SD_API }/import/givewp/counts`,
		} );

		expect( response ).toHaveProperty( 'has_data' );
		expect( typeof response.has_data ).toBe( 'boolean' );
		expect( response ).toHaveProperty( 'counts' );
		expect( response.counts ).toEqual(
			expect.objectContaining( {
				campaigns: expect.any( Number ),
				donations: expect.any( Number ),
				subscriptions: expect.any( Number ),
				standalone_donors: expect.any( Number ),
			} )
		);
		expect( Array.isArray( response.gateway_breakdown ) ).toBe( true );
	} );

	test( 'GET preview returns campaigns + standalone_donors when data exists', async ( {
		requestUtils,
	} ) => {
		const counts = await requestUtils.rest( {
			method: 'GET',
			path: `${ SD_API }/import/givewp/counts`,
		} );
		test.skip(
			! counts.has_data,
			'No GiveWP source data on this site — preview would error.'
		);

		const response = await requestUtils.rest( {
			method: 'GET',
			path: `${ SD_API }/import/givewp/preview`,
		} );

		expect( response ).toHaveProperty( 'campaigns' );
		expect( Array.isArray( response.campaigns ) ).toBe( true );
		expect( response ).toHaveProperty( 'standalone_donors' );
		expect( typeof response.standalone_donors ).toBe( 'number' );

		if ( response.campaigns.length > 0 ) {
			expect( response.campaigns[ 0 ] ).toEqual(
				expect.objectContaining( {
					form_id: expect.any( Number ),
					title: expect.any( String ),
					donations: expect.any( Number ),
					donors: expect.any( Number ),
					subscriptions: expect.any( Number ),
				} )
			);
		}
	} );

	test( 'GET preview rejects when no GiveWP data exists', async ( {
		requestUtils,
	} ) => {
		const counts = await requestUtils.rest( {
			method: 'GET',
			path: `${ SD_API }/import/givewp/counts`,
		} );
		test.skip(
			!! counts.has_data,
			'GiveWP source data is present; preview would succeed.'
		);

		let rejected = false;
		try {
			await requestUtils.rest( {
				method: 'GET',
				path: `${ SD_API }/import/givewp/preview`,
			} );
		} catch ( e ) {
			rejected = true;
			const status = e?.data?.status ?? e?.response?.status;
			expect( status ).toBe( 400 );
		}
		expect( rejected ).toBe( true );
	} );

	test( 'POST start refuses an empty campaign_ids selection', async ( {
		requestUtils,
	} ) => {
		const counts = await requestUtils.rest( {
			method: 'GET',
			path: `${ SD_API }/import/givewp/counts`,
		} );
		test.skip(
			! counts.has_data,
			'No GiveWP data — the start endpoint short-circuits on a different code path here.'
		);

		let rejected = false;
		try {
			await requestUtils.rest( {
				method: 'POST',
				path: `${ SD_API }/import/givewp/start`,
				data: { campaign_ids: [] },
			} );
		} catch ( e ) {
			rejected = true;
			const status = e?.data?.status ?? e?.response?.status;
			expect( status ).toBe( 400 );
		}
		expect( rejected ).toBe( true );
	} );

	test( 'POST start refuses when no GiveWP data exists', async ( {
		requestUtils,
	} ) => {
		const counts = await requestUtils.rest( {
			method: 'GET',
			path: `${ SD_API }/import/givewp/counts`,
		} );
		test.skip(
			!! counts.has_data,
			'GiveWP source data is present; cannot assert the no-data rejection'
		);

		let rejected = false;
		try {
			await requestUtils.rest( {
				method: 'POST',
				path: `${ SD_API }/import/givewp/start`,
				data: { campaign_ids: [ 1 ] },
			} );
		} catch ( e ) {
			rejected = true;
			expect( e?.code || e?.data?.status ).toBeTruthy();
		}
		expect( rejected ).toBe( true );
	} );

	test( 'POST batch returns 404 for an unknown import_id', async ( {
		requestUtils,
	} ) => {
		let rejected = false;
		try {
			await requestUtils.rest( {
				method: 'POST',
				path: `${ SD_API }/import/givewp/batch`,
				data: { import_id: 'never-existed-00000000' },
			} );
		} catch ( e ) {
			rejected = true;
			const status = e?.data?.status ?? e?.response?.status;
			expect( status ).toBe( 404 );
		}
		expect( rejected ).toBe( true );
	} );

	test( 'POST csv rejects when no file is attached', async ( {
		requestUtils,
	} ) => {
		let rejected = false;
		try {
			await requestUtils.rest( {
				method: 'POST',
				path: `${ SD_API }/import/givewp/csv`,
				data: {},
			} );
		} catch ( e ) {
			rejected = true;
			const status = e?.data?.status ?? e?.response?.status;
			expect( status ).toBe( 400 );
		}
		expect( rejected ).toBe( true );
	} );

	test( 'POST csv rejects a non-csv extension', async ( {
		requestUtils,
	} ) => {
		const tmp = path.join(
			os.tmpdir(),
			`suredonation-csv-${ Date.now() }.txt`
		);
		fs.writeFileSync( tmp, 'not,really,csv\n' );

		let rejected = false;
		try {
			await requestUtils.rest( {
				method: 'POST',
				path: `${ SD_API }/import/givewp/csv`,
				multipart: {
					file: fs.createReadStream( tmp ),
				},
			} );
		} catch ( e ) {
			rejected = true;
			const status = e?.data?.status ?? e?.response?.status;
			expect( status ).toBe( 400 );
		} finally {
			fs.unlinkSync( tmp );
		}
		expect( rejected ).toBe( true );
	} );

	test( 'POST csv accepts a .csv upload and returns a results envelope', async ( {
		requestUtils,
	} ) => {
		const tmp = path.join(
			os.tmpdir(),
			`suredonation-givewp-${ Date.now() }.csv`
		);
		// Header-only CSV — the parser is expected to return zero
		// counts, not error.
		fs.writeFileSync(
			tmp,
			'Donation ID,Donor Email,Donor Name,Total,Currency,Status,Gateway,Date\n'
		);

		try {
			const response = await requestUtils.rest( {
				method: 'POST',
				path: `${ SD_API }/import/givewp/csv`,
				multipart: {
					file: fs.createReadStream( tmp ),
				},
			} );

			expect( response.status ).toBe( 'complete' );
			expect( response.results?.donations ).toEqual(
				expect.objectContaining( {
					imported: expect.any( Number ),
					skipped: expect.any( Number ),
					errors: expect.any( Number ),
				} )
			);
		} finally {
			fs.unlinkSync( tmp );
		}
	} );
} );
