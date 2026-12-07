#!/usr/bin/env node
/* What a scroll of the page costs: the wheel turned down through the page
 * from the hero and back up to it, with every interval of the page's own
 * rAF taken while it moves. This is the rig for "the scroll lags".
 *
 *   node tools/scrollcost.cjs [wait s] [w] [h] [dsf] [extra query]
 *   node tools/scrollcost.cjs 1      # scrolled a second after the page opens
 *   node tools/scrollcost.cjs 15     # scrolled once the opening has settled
 *
 * The wheel is the browser's own input (not `scrollTo`), with the pointer
 * on the hero - so a listener that holds the wheel on the main thread is
 * in the measurement, which is the point.                                  */
const puppeteer = require( '/Users/wazzap/.npm/_npx/0f94ee7615faf582/node_modules/puppeteer-core' );
const path = require( 'path' ), os = require( 'os' );
const sleep = ( ms ) => new Promise( r => setTimeout( r, ms ) );
const WAIT = + ( process.argv[ 2 ] || 15 );
const W = + ( process.argv[ 3 ] || 1600 ), H = + ( process.argv[ 4 ] || 900 );
const DSF = + ( process.argv[ 5 ] || 2 );
const EXTRA = process.argv[ 6 ] || '';
const TICKS = 45, STEP = 100, EVERY = 40;
const med = ( a ) => { const s = a.slice().sort( ( x, y ) => x - y ); return s.length ? s[ s.length >> 1 ] : 0; };
const pct = ( a, q ) => { const s = a.slice().sort( ( x, y ) => x - y ); return s.length ? s[ Math.min( s.length - 1, Math.floor( s.length * q ) ) ] : 0; };

const PROFILE = path.join( os.tmpdir(), 'lp-scroll' );
require( 'fs' ).rmSync( PROFILE, { recursive: true, force: true } );

( async () => {
	const b = await puppeteer.launch( { headless: 'new',
		executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
		args: [ '--enable-unsafe-webgpu', '--use-angle=metal', '--no-first-run',
			'--window-size=' + W + ',' + H,
			'--user-data-dir=' + PROFILE ] } );
	const p = await b.newPage();
	await p.setViewport( { width: W, height: H, deviceScaleFactor: DSF } );
	await p.goto( 'http://127.0.0.1:8777/index.html' + ( EXTRA ? '?' + EXTRA : '' ), { waitUntil: 'domcontentloaded' } );
	await p.waitForFunction( "document.getElementById('boot').classList.contains('gone')",
		{ timeout: 180000, polling: 120 } );
	// a visitor's pointer is on the picture, and has moved: that is what
	// starts the interior's warm (see `lvPrewarm`)
	await p.mouse.move( W * 0.6, H * 0.5 );
	await p.mouse.move( W * 0.62, H * 0.52, { steps: 4 } );
	await sleep( WAIT * 1000 );

	await p.evaluate( () => {
		window.__sc = { f: [], long: [], on: true };
		new PerformanceObserver( ( l ) => { for ( const e of l.getEntries() )
			window.__sc.long.push( [ Math.round( e.startTime ), Math.round( e.duration ) ] ); } )
			.observe( { entryTypes: [ 'longtask' ] } );
		let last = performance.now();
		const tick = () => {
			const now = performance.now();
			window.__sc.f.push( [ now, now - last, scrollY, window.__perf.rendered || 0 ] );
			last = now;
			if ( window.__sc.on ) requestAnimationFrame( tick );
		};
		requestAnimationFrame( tick );
	} );

	// CSS='...': a rule tried on the page before the wheel turns
	if ( process.env.CSS ) await p.addStyleTag( { content: process.env.CSS } );
	// PARK=1: the scene stopped half a second before the wheel turns, to tell
	// what the scene's own frames cost the scroll from what the page costs it
	if ( process.env.PARK ) { await p.evaluate( () => { window.LP.active = false; } ); await sleep( 500 ); }

	const leg = async ( dir ) => {
		const from = await p.evaluate( () => performance.now() );
		for ( let i = 0; i < TICKS; i ++ ) { await p.mouse.wheel( { deltaY: dir * STEP } ); await sleep( EVERY ); }
		await sleep( 500 );
		return [ from, await p.evaluate( () => performance.now() ) ];
	};
	const down = await leg( 1 );
	const up = await leg( - 1 );
	const sc = await p.evaluate( () => { window.__sc.on = false; return window.__sc; } );

	console.log( `index.html${ EXTRA ? '?' + EXTRA : '' }   ${ W }x${ H } @${ DSF }   scrolled ${ WAIT } s after the page opened\n` );
	console.log( '  leg     to px   rAF   med ms   p95 ms   worst   over 20 ms   scene frames   long tasks' );
	for ( const [ name, [ a, z ] ] of [ [ 'down', down ], [ 'up  ', up ] ] ) {
		const fr = sc.f.filter( x => x[ 0 ] >= a && x[ 0 ] <= z );
		const ms = fr.map( x => x[ 1 ] );
		const lt = sc.long.filter( x => x[ 0 ] >= a && x[ 0 ] <= z );
		console.log( `  ${ name }   ${ String( Math.round( fr[ fr.length - 1 ][ 2 ] ) ).padStart( 6 ) }` +
			`   ${ String( fr.length ).padStart( 3 ) }   ${ med( ms ).toFixed( 1 ).padStart( 6 ) }` +
			`   ${ pct( ms, 0.95 ).toFixed( 1 ).padStart( 6 ) }   ${ Math.max( ...ms ).toFixed( 0 ).padStart( 5 ) }` +
			`   ${ String( ms.filter( x => x > 20 ).length ).padStart( 10 ) }` +
			`   ${ String( fr[ fr.length - 1 ][ 3 ] - fr[ 0 ][ 3 ] ).padStart( 12 ) }` +
			`   ${ lt.length } (${ lt.reduce( ( s, x ) => s + x[ 1 ], 0 ) } ms)` );
		// each hitch: when in the leg, how long, where the page was, and
		// how many frames the scene drew inside it
		const hit = fr.map( ( x, i ) => [ x, i ] ).filter( ( [ x ] ) => x[ 1 ] > 25 )
			.map( ( [ x, i ] ) => `${ Math.round( x[ 0 ] - a ) }:${ Math.round( x[ 1 ] ) }ms@${ Math.round( x[ 2 ] ) }px` +
				`/${ i ? x[ 3 ] - fr[ i - 1 ][ 3 ] : 0 }` );
		if ( hit.length ) console.log( '         hitches (ms into leg:length@scroll/scene frames): ' + hit.join( '  ' ) );
	}
	await b.close();
} )().catch( e => { console.error( e ); process.exit( 1 ); } );
