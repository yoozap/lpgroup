#!/usr/bin/env node
/* A walk as a visitor feels it: every drawn frame's interval and the density
 * it was drawn at, phase by phase - stand, walk (8 s), stop, turn (6 s),
 * stop - through the page's own thumb-stick API. This is the rig for "it
 * blurs and lags on foot"; `pr` beside `fps` is the whole story.
 *
 *   node tools/walkride.cjs [w] [h] [dsf] [extra query] [flat]
 *   node tools/walkride.cjs 1512 780 2 'roomshadowpad=0&bworder=0&stillgate=0'
 *   BASE=/path/to/another/app.js node tools/walkride.cjs    # A/B a whole build
 *   TRACE=1 ...   prints the first frames of each move (the lag after a pause)
 *
 * One ride is not a measurement: interleave three of each arm. */
const puppeteer = require( '/Users/wazzap/.npm/_npx/0f94ee7615faf582/node_modules/puppeteer-core' );
const path = require( 'path' ), os = require( 'os' ), fs = require( 'fs' );
const sleep = ( ms ) => new Promise( r => setTimeout( r, ms ) );
const W = + ( process.argv[ 2 ] || 1512 ), H = + ( process.argv[ 3 ] || 780 ), DSF = + ( process.argv[ 4 ] || 2 );
const EXTRA = process.argv[ 5 ] || '';
const FLAT = process.argv[ 6 ] || '41';
const SHOTS = process.env.SHOTS || '';
const med = ( a ) => { const s = a.slice().sort( ( x, y ) => x - y ); return s.length ? s[ s.length >> 1 ] : 0; };
const pct = ( a, q ) => { const s = a.slice().sort( ( x, y ) => x - y ); return s.length ? s[ Math.min( s.length - 1, Math.floor( s.length * q ) ) ] : 0; };
const PROFILE = path.join( os.tmpdir(), 'lp-walkride-' + process.pid );

( async () => {
	const b = await puppeteer.launch( { headless: 'new',
		executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
		args: [ '--enable-unsafe-webgpu', '--use-angle=metal', '--no-first-run',
			'--window-size=' + W + ',' + H, '--user-data-dir=' + PROFILE ] } );
	const p = await b.newPage();
	await p.setViewport( { width: W, height: H, deviceScaleFactor: DSF } );
	if ( process.env.BASE ) {
		await p.setRequestInterception( true );
		p.on( 'request', ( r ) => { if ( /\/app\.js(\?|$)/.test( r.url() ) ) r.respond( { status: 200, contentType: 'text/javascript', body: require( 'fs' ).readFileSync( process.env.BASE ) } ); else r.continue(); } );
	}
	const cons = [];
	p.on( 'pageerror', e => cons.push( 'PAGEERROR ' + String( e ).slice( 0, 200 ) ) );
	await p.goto( 'http://127.0.0.1:8777/index.html?lang=en' + ( EXTRA ? '&' + EXTRA : '' ), { waitUntil: 'domcontentloaded' } );
	await p.waitForFunction( "document.getElementById('boot').classList.contains('gone')", { timeout: 300000, polling: 100 } );
	await sleep( 6000 );
	const until = async ( pred, ms = 90000 ) => { const t0 = Date.now(); while ( Date.now() - t0 < ms ) { if ( await p.evaluate( pred ) ) return true; await sleep( 150 ); } return false; };
	await p.evaluate( ( f ) => window.LP.walk( { flat: f, room: 0 } ), FLAT );
	if ( ! await until( '!!(window.__bw.on && window.__bw.W && !window.__lv().tweens)' ) ) throw new Error( 'never stood in the flat' );
	await sleep( 5000 );

	await p.evaluate( () => {
		window.__ride = []; window.__phase = 'stand';
		let last = performance.now(), seen = window.__perf.rendered || 0;
		const tick = () => {
			const now = performance.now();
			const r = window.__perf.rendered || 0;
			if ( r > seen ) {
				const d = window.__density();
				window.__ride.push( [ + ( now - last ).toFixed( 2 ), d.pr, d.mpx, d.still ? 1 : 0, d.step, window.__phase, r - seen ] );
				seen = r;
			}
			last = now;
			requestAnimationFrame( tick );
		};
		requestAnimationFrame( tick );
	} );
	const phase = async ( name, secs, stick, turn ) => {
		await p.evaluate( ( n, s, t ) => { window.__phase = n; window.LP.walkStick( s[ 0 ], s[ 1 ] ); window.LP.walkTurn( t[ 0 ], t[ 1 ] ); }, name, stick, turn );
		if ( SHOTS ) { await sleep( secs * 500 ); await p.screenshot( { path: path.join( SHOTS, name + '.png' ) } ); await sleep( secs * 500 ); }
		else await sleep( secs * 1000 );
	};
	await phase( 'stand', 3, [ 0, 0 ], [ 0, 0 ] );
	await phase( 'walk', 8, [ 0, 0.8 ], [ 0.25, 0 ] );
	await phase( 'stop1', 3, [ 0, 0 ], [ 0, 0 ] );
	await phase( 'turn', 6, [ 0, 0 ], [ 0.5, 0 ] );
	await phase( 'stop2', 4, [ 0, 0 ], [ 0, 0 ] );
	const ride = await p.evaluate( () => window.__ride );
	const d = await p.evaluate( () => { let sun; window.__scene.traverse( o => { if ( o.isLight && o.castShadow && o.shadow ) sun = o; } ); return Object.assign( window.__density(), { cascR: sun.shadow._cameras.map( c => + c.right.toFixed( 2 ) ), dev: window.__device && window.__device() } ); } );
	console.log( `walk flat ${ FLAT }  ${ EXTRA }  ${ W }x${ H } @${ DSF }  basePR ${ d.basePR }  display ${ d.dev && d.dev.displayMs && d.dev.displayMs.toFixed( 1 ) } ms  tier ${ d.dev && d.dev.tier }` );
	console.log( ' phase   frames   fps   med ms   p95 ms   worst   >20ms   pr(med)  pr(min)  Mpx(med)  step' );
	for ( const ph of [ 'stand', 'walk', 'stop1', 'turn', 'stop2' ] ) {
		const B = ride.filter( x => x[ 5 ] === ph ), ms = B.map( x => x[ 0 ] );
		const secs = { stand: 3, walk: 8, stop1: 3, turn: 6, stop2: 4 }[ ph ];
		if ( ! B.length ) { console.log( ' ' + ph.padEnd( 6 ) + '  0 frames' ); continue; }
		console.log( ' ' + ph.padEnd( 6 ) + String( B.length ).padStart( 8 ) + ( B.length / secs ).toFixed( 1 ).padStart( 7 )
			+ med( ms ).toFixed( 1 ).padStart( 8 ) + pct( ms, 0.95 ).toFixed( 1 ).padStart( 9 ) + Math.max( ...ms ).toFixed( 0 ).padStart( 8 )
			+ ( ( ms.filter( x => x > 20 ).length / ms.length * 100 ).toFixed( 0 ) + '%' ).padStart( 8 )
			+ med( B.map( x => x[ 1 ] ) ).toFixed( 2 ).padStart( 9 ) + Math.min( ...B.map( x => x[ 1 ] ) ).toFixed( 2 ).padStart( 9 )
			+ med( B.map( x => x[ 2 ] ) ).toFixed( 2 ).padStart( 9 ) + String( med( B.map( x => x[ 4 ] ) ) ).padStart( 6 ) );
	}
	// the density second by second through the walk
	let t = 0, line = [];
	const W8 = ride.filter( x => x[ 5 ] === 'walk' || x[ 5 ] === 'turn' );
	let sec = 0, bucket = [];
	for ( const x of W8 ) { t += x[ 0 ]; bucket.push( x ); if ( t > ( sec + 1 ) * 1000 ) { line.push( med( bucket.map( y => y[ 1 ] ) ).toFixed( 2 ) + '/' + bucket.length ); bucket = []; sec ++; } }
	console.log( ' moving, per second pr/frames: ' + line.join( '  ' ) );
	for ( const ph of [ 'walk', 'turn' ] ) { const i0 = ride.findIndex( x => x[ 5 ] === ph );
		if ( process.env.TRACE ) console.log( ' first frames of ' + ph + ' (dt@pr/step): ' + ride.slice( Math.max( 0, i0 - 3 ), i0 + 45 ).map( x => x[ 0 ].toFixed( 0 ) + '@' + x[ 1 ].toFixed( 2 ) + '/' + x[ 4 ] + ( x[ 3 ] ? 's' : '' ) ).join( ' ' ) ); }
	console.log( ' end: ' + JSON.stringify( d ) );
	if ( cons.length ) console.log( ' console: ' + cons.join( ' | ' ) );
	await b.close();
	fs.rmSync( PROFILE, { recursive: true, force: true } );
} )().catch( e => { console.error( e ); process.exit( 1 ); } );
