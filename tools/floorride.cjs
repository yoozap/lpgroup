#!/usr/bin/env node
/* Going to a floor as a visitor feels it: pointer on the facade, a real
 * click on the lit storey, then storey to storey through LP.openLevel.
 * Every drawn frame's interval, long tasks, and the page's own console.info.
 *
 *   node floorride.cjs [w] [h] [dsf] [extra query] [wait before click, s]
 *   BASE=/path/app.js ...   A/B a whole build                              */
const puppeteer = require( '/Users/wazzap/.npm/_npx/0f94ee7615faf582/node_modules/puppeteer-core' );
const path = require( 'path' ), os = require( 'os' ), fs = require( 'fs' );
const sleep = ( ms ) => new Promise( r => setTimeout( r, ms ) );
const W = + ( process.argv[ 2 ] || 1512 ), H = + ( process.argv[ 3 ] || 780 ), DSF = + ( process.argv[ 4 ] || 2 );
const EXTRA = process.argv[ 5 ] || '';
const WAIT = + ( process.argv[ 6 ] || 4 );
const SEQ = ( process.env.SEQ || 'L03,L09,L06' ).split( ',' );
const PROFILE = path.join( os.tmpdir(), 'lp-floorride-' + process.pid );
const med = ( a ) => { const s = a.slice().sort( ( x, y ) => x - y ); return s.length ? s[ s.length >> 1 ] : 0; };

( async () => {
	const b = await puppeteer.launch( { headless: 'new',
		executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
		args: [ '--enable-unsafe-webgpu', '--use-angle=metal', '--no-first-run',
			'--window-size=' + W + ',' + H, '--user-data-dir=' + PROFILE ] } );
	const p = await b.newPage();
	await p.setViewport( { width: W, height: H, deviceScaleFactor: DSF } );
	if ( process.env.BASE ) {
		await p.setRequestInterception( true );
		p.on( 'request', ( r ) => {
			if ( /\/app\.js(\?|$)/.test( r.url() ) ) r.respond( { status: 200, contentType: 'text/javascript', body: fs.readFileSync( process.env.BASE ) } );
			else r.continue();
		} );
	}
	const logs = [];
	p.on( 'console', ( m ) => { if ( /interior|furniture|warn|error/i.test( m.text() ) || m.type() === 'error' ) logs.push( m.text().slice( 0, 230 ) ); } );
	await p.evaluateOnNewDocument( () => {
		window.__long = [];
		try { new PerformanceObserver( ( l ) => { for ( const e of l.getEntries() ) window.__long.push( [ Math.round( e.startTime ), Math.round( e.duration ) ] ); } ).observe( { entryTypes: [ 'longtask' ] } ); } catch ( e ) {}
	} );
	await p.goto( 'http://127.0.0.1:8777/index.html' + ( EXTRA ? '?' + EXTRA : '' ), { waitUntil: 'domcontentloaded' } );
	await p.waitForFunction( "document.getElementById('boot').classList.contains('gone')", { timeout: 180000, polling: 120 } );
	await p.evaluate( () => {
		window.__ride = [];
		window.__raf = [];
		window.__st = [];
		setInterval( () => { const l = window.__lv ? window.__lv() : {}; window.__st.push( [ Math.round( performance.now() ), window.LP.level, JSON.stringify( l ).slice( 0, 300 ) ] ); }, 1000 );
		let last = performance.now(), seen = window.__perf.rendered || 0;
		const tick = () => {
			const now = performance.now(), r = window.__perf.rendered || 0;
			window.__raf.push( Math.round( now ) );
			if ( r > seen ) {
				const d = window.__density ? window.__density() : {};
				window.__ride.push( [ Math.round( now ), + ( now - last ).toFixed( 1 ), d.pr || 0, d.mpx || 0 ] );
				seen = r; last = now;
			}
			requestAnimationFrame( tick );
		};
		requestAnimationFrame( tick );
	} );
	let hot = null, at = null;
	for ( const fx of [ 0.62, 0.70, 0.54, 0.78, 0.46, 0.86, 0.38, 0.3 ] ) {
		for ( const fy of [ 0.52, 0.44, 0.60, 0.36, 0.68, 0.28 ] ) {
			await p.mouse.move( Math.round( W * fx ), Math.round( H * fy ) );
			await sleep( 220 );
			hot = await p.evaluate( () => window.__lv().hotLevel );
			if ( hot ) { at = [ Math.round( W * fx ), Math.round( H * fy ) ]; break; }
		}
		if ( hot ) break;
	}
	console.log( hot ? `pointer on ${ hot }` : 'pointer found no storey' );
	await sleep( WAIT * 1000 );
	const now = () => p.evaluate( () => Math.round( performance.now() ) );
	const cdp = await p.target().createCDPSession();
	if ( process.env.CPU ) { await cdp.send( 'Profiler.enable' ); await cdp.send( 'Profiler.setSamplingInterval', { interval: 200 } ); await cdp.send( 'Profiler.start' ); }
	const marks = [];
	// still for 3 s, then the pointer drifts over the plate without a pause
	const dwell = async () => {
		await sleep( 3000 );
		marks.push( [ '  ...pointer drifting', await now() ] );
		const t0 = Date.now();
		while ( Date.now() - t0 < 4000 ) {
			const u = ( Date.now() - t0 ) / 4000;
			await p.mouse.move( W * ( 0.30 + 0.5 * u ), H * ( 0.5 + 0.12 * Math.sin( u * 9 ) ) );
			await sleep( 12 );
		}
	};
	marks.push( [ 'click on ' + hot, await now() ] );
	if ( at ) await p.mouse.click( at[ 0 ], at[ 1 ] );
	await dwell();
	for ( const id of SEQ ) {
		marks.push( [ 'open ' + id, await now() ] );
		await p.evaluate( ( id ) => window.LP.openLevel( id ), id );
		await dwell();
	}
	marks.push( [ 'end', await now() ] );
	let profile = null;
	if ( process.env.CPU ) profile = ( await cdp.send( 'Profiler.stop' ) ).profile;
	const ride = await p.evaluate( () => window.__ride ), long = await p.evaluate( () => window.__long );
	const lv = await p.evaluate( () => ( { level: window.LP.level, d: window.__density() } ) );
	console.log( `${ W }x${ H } @${ DSF }  ${ EXTRA }  ended on ${ lv.level } pr ${ lv.d.pr } ${ lv.d.mpx } Mpx` );
	for ( let i = 0; i < marks.length - 1; i ++ ) {
		const [ name, t0 ] = marks[ i ], t1 = marks[ i + 1 ][ 1 ];
		const fr = ride.filter( x => x[ 0 ] > t0 && x[ 0 ] <= t1 );
		const ms = fr.map( x => x[ 1 ] );
		const lt = long.filter( x => x[ 0 ] >= t0 && x[ 0 ] < t1 );
		console.log( `\n${ name }   ${ fr.length } frames in ${ ( ( t1 - t0 ) / 1000 ).toFixed( 1 ) } s   median ${ med( ms ).toFixed( 1 ) } ms   worst ${ Math.max( 0, ...ms ).toFixed( 0 ) } ms   over 25 ms: ${ ms.filter( x => x > 25 ).length }   over 50: ${ ms.filter( x => x > 50 ).length } (${ ms.filter( x => x > 50 ).reduce( ( a, x ) => a + x, 0 ).toFixed( 0 ) } ms)` );
		let row = '   per 0.5 s  frames/worst/pr: ';
		for ( let t = t0; t < t1; t += 500 ) {
			const bk = fr.filter( x => x[ 0 ] > t && x[ 0 ] <= t + 500 );
			row += bk.length + '/' + Math.round( Math.max( 0, ...bk.map( x => x[ 1 ] ) ) ) + '/' + ( bk.length ? med( bk.map( x => x[ 2 ] ) ).toFixed( 2 ) : '-' ) + '  ';
		}
		console.log( row );
		console.log( `   long tasks: ${ lt.length }, ${ lt.reduce( ( a, x ) => a + x[ 1 ], 0 ) } ms   ${ lt.map( x => ( x[ 0 ] - t0 ) + ':' + x[ 1 ] ).join( '  ' ) }` );
	}
	if ( profile ) {
		const byId = new Map(); for ( const n of profile.nodes ) byId.set( n.id, n );
		const self = new Map(); const deltas = profile.timeDeltas || [];
		for ( let i = 0; i < profile.samples.length; i ++ ) { const n = byId.get( profile.samples[ i ] ); if ( ! n ) continue;
			const f = n.callFrame, k = ( f.functionName || '(anonymous)' ) + '  ' + ( f.url || '' ).split( '/' ).pop().split( '?' )[ 0 ] + ':' + f.lineNumber;
			self.set( k, ( self.get( k ) || 0 ) + ( deltas[ i ] || 0 ) / 1000 ); }
		const rows = [ ...self.entries() ].sort( ( a, b ) => b[ 1 ] - a[ 1 ] );
		console.log( '\nmain thread self time over the whole ride, ms:' );
		for ( const r of rows.slice( 0, 28 ) ) console.log( r[ 1 ].toFixed( 0 ).padStart( 7 ) + '  ' + r[ 0 ] );
	}
	const raf = await p.evaluate( () => window.__raf ), st = await p.evaluate( () => window.__st );
	const t00 = marks[ 0 ][ 1 ];
	console.log( '\nrAF ticks per second from the click: ' + Array.from( { length: Math.ceil( ( marks[ marks.length - 1 ][ 1 ] - t00 ) / 1000 ) }, ( _, i ) => raf.filter( t => t >= t00 + i * 1000 && t < t00 + ( i + 1 ) * 1000 ).length ).join( ' ' ) );
	if ( process.env.STATE ) for ( const x of st ) console.log( ( x[ 0 ] - t00 ) + '  ' + x[ 1 ] + '  ' + x[ 2 ] );
	console.log( '\n' + logs.join( '\n' ) );
	await b.close();
	fs.rmSync( PROFILE, { recursive: true, force: true } );
} )().catch( e => { console.error( e ); process.exit( 1 ); } );
