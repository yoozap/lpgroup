#!/usr/bin/env node
/* One flat colour a material, for the phones that have no WebGPU (app.js
 * `PLAIN`): each material's own albedo (its colorNode, procedural as it is)
 * drawn on a 3 m wall and averaged. Writes web/plain_colours.json.
 *   node tools/plain_colours.cjs          (serve.py running)            */
const puppeteer = require( '/Users/wazzap/.npm/_npx/0f94ee7615faf582/node_modules/puppeteer-core' );
const path = require( 'path' ), os = require( 'os' ), fs = require( 'fs' );
( async () => {
	const b = await puppeteer.launch( { headless: 'new', executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
		args: [ '--enable-unsafe-webgpu', '--use-angle=metal', '--no-first-run', '--user-data-dir=' + path.join( os.tmpdir(), 'lp-plain' ) ] } );
	const p = await b.newPage(); p.on( 'pageerror', e => console.log( 'PAGEERR', String( e ).slice( 0, 300 ) ) );
	await p.setViewport( { width: 1200, height: 800, deviceScaleFactor: 1 } );
	await p.goto( 'http://127.0.0.1:8777/lab.html', { waitUntil: 'domcontentloaded' } );
	await p.waitForFunction( "document.getElementById('boot').classList.contains('gone') && window.__mats", { timeout: 180000, polling: 100 } );
	await new Promise( r => setTimeout( r, 4000 ) );
	const out = await p.evaluate( async () => {
		const THREE = await import( 'three' );
		const R = window.__renderer, M = window.__mats, res = {};
		const rt = new THREE.RenderTarget( 32, 32, { type: THREE.FloatType } );
		const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera( - 1.5, 1.5, 1.5, - 1.5, 0.1, 50 );
		cam.position.set( 0, 3, 10 ); cam.lookAt( 0, 3, 0 );
		const quad = new THREE.Mesh( new THREE.PlaneGeometry( 3, 3 ) ); sc.add( quad ); quad.position.set( 0, 3, 0 ); quad.frustumCulled = false;
		for ( const [ name, m ] of Object.entries( M ) ) {
			try {
				const q = new THREE.MeshBasicNodeMaterial(); q.colorNode = m.colorNode || null; if ( ! m.colorNode && m.color ) q.color.copy( m.color );
				q.side = THREE.DoubleSide; quad.material = q;
				/* the page's passes leave their MRT on the renderer, and a plain material has no such outputs */
				const mrt = R.getMRT(); R.setMRT( null );
				R.setRenderTarget( rt ); await R.renderAsync( sc, cam ); R.setRenderTarget( null ); R.setMRT( mrt );
				const px = await R.readRenderTargetPixelsAsync( rt, 0, 0, 32, 32 );
				let r = 0, g = 0, bl = 0, n = 0;
				for ( let i = 0; i < px.length; i += 4 ) { if ( ! ( px[ i ] + px[ i + 1 ] + px[ i + 2 ] > 0 ) ) continue; r += px[ i ]; g += px[ i + 1 ]; bl += px[ i + 2 ]; n ++; }
				const c = new THREE.Color().setRGB( Math.min( 1, r / n ), Math.min( 1, g / n ), Math.min( 1, bl / n ) );
				res[ name ] = n ? '#' + c.getHexString() : null; q.dispose();
			} catch ( e ) { res[ name ] = 'ERR ' + e.message.slice( 0, 60 ); }
		}
		return res;
	} );
	const bad = Object.entries( out ).filter( ( [ , v ] ) => ! v || /^ERR/.test( v ) );
	console.log( Object.keys( out ).length, 'materials,', bad.length, 'failed', bad.slice( 0, 6 ) );
	const good = Object.fromEntries( Object.entries( out ).filter( ( [ , v ] ) => v && ! /^ERR/.test( v ) ) );
	fs.writeFileSync( path.join( __dirname, '..', 'web', 'plain_colours.json' ), JSON.stringify( good, null, 0 ).replace( /","/g, '",\n"' ) + '\n' );
	console.log( JSON.stringify( good ).slice( 0, 1500 ) );
	await b.close();
} )();
