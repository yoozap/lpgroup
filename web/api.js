/* ===================================================================== *
 *  The sales office's side of the page.
 *
 *  The building is the architect's and lives in flats.js. What changes
 *  every day - a flat's price, whether it is still for sale - and where an
 *  enquiry goes belong to the sales office, which keeps them in the Flats
 *  Control Panel. This file is the only one that talks to it.
 *
 *  The address is index.html's <meta name="lp-api">: the organization's
 *  public API, as the panel shows it under Settings -> Site connection.
 *  Opened from this machine the page talks to the panel running here.
 *  With no address the page still works off content.js's placeholders,
 *  and the form says it could not send rather than pretend it did.
 * ===================================================================== */

const LOCAL = 'http://localhost:8090/api/v1/sites/lpgroup';
const local = [ 'localhost', '127.0.0.1', '[::1]' ].includes( location.hostname );
const meta = document.querySelector( 'meta[name="lp-api"]' );

export const API = ( ( meta && meta.content.trim() ) || ( local ? LOCAL : '' ) ).replace( /\/+$/, '' );

/* the panel's name for the building; its flats carry the plans' own numbers */
const COMPLEX = 'lp-group-todria-11';
const STATUS = { free: 'available', reserved: 'reserved', sold: 'sold' };

/* number -> the panel's ids, kept so an enquiry can name the flat it is about */
const IDS = new Map();
let COMPLEX_ID = null;

/* The live list: [{ n, price, status }], or null when the panel cannot be
 * reached - a visitor must never wait on it, so it gets a few seconds and
 * no more. A flat the panel has no price for keeps the page's own. */
export async function loadInventory() {
	if ( ! API ) return null;
	try {
		const r = await fetch( `${ API }/en/complexes/${ COMPLEX }/apartments`,
			{ signal: AbortSignal.timeout( 6000 ), cache: 'no-cache' } );
		if ( ! r.ok ) return null;
		const rows = await r.json();
		if ( ! Array.isArray( rows ) ) return null;
		return rows.map( ( a ) => {
			IDS.set( String( a.number ), a.id );
			COMPLEX_ID = a.complex_id;
			return { n: String( a.number ), price: a.price, status: STATUS[ a.status ] || null };
		} );
	} catch ( e ) {
		return null;
	}
}

const UTM = [ 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content' ];

/* Hand an enquiry to the sales office. Resolves with the request's number
 * (LD-XXXXXX) and throws when it was not taken, so the page never thanks a
 * visitor for a message nobody received. */
export async function sendLead( { name, phone, flat, lang, note } ) {
	if ( ! API ) throw new Error( 'no api' );
	const q = new URLSearchParams( location.search );
	const body = {
		kind: flat ? 'reserve' : 'consultation',
		name, phone, lang,
		page_url: location.href.slice( 0, 2000 ),
	};
	if ( flat ) {
		body.message = 'Flat ' + flat;
		if ( IDS.has( String( flat ) ) ) body.apartment_id = IDS.get( String( flat ) );
	}
	else if ( note ) body.message = note;
	if ( COMPLEX_ID ) body.complex_id = COMPLEX_ID;
	for ( const k of UTM ) if ( q.get( k ) ) body[ k ] = q.get( k ).slice( 0, 300 );
	if ( document.referrer ) body.referrer = document.referrer.slice( 0, 2000 );
	const r = await fetch( `${ API }/leads`, {
		method: 'POST', headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify( body ), signal: AbortSignal.timeout( 15000 ),
	} );
	if ( ! r.ok ) throw new Error( 'lead ' + r.status );
	return ( await r.json() ).public_id;
}
