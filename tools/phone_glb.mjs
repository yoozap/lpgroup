#!/usr/bin/env node
/* The street and the neighbourhood for a phone: the same files with half the
 * leaves, web/scene-street.glb -> web/scene-street-m.glb (and -hood).
 *
 *     node tools/phone_glb.mjs           (-m, -t and the -p copies of -m)
 *     node tools/phone_glb.mjs plain     (only -p, from the -m files on disk)
 *
 * A leaf is a quad of its own that shares no vertex with the next, which is
 * the one thing Draco cannot make small: the crowns are 1.46 MB of the street
 * file's 3.7 for 105 k triangles, where the whole building is 1.0 MB for
 * 420 k. app.js already drops every other leaf on a phone and grows the rest
 * (`thinLeaves`) - after the phone has downloaded and decoded all of them.
 * Here the same rule is applied to the file, so the phone never fetches them.
 * The head asks for the -m files on a phone and tells app.js the thinning is
 * done (`window.__glbThin`). Everything else - nodes, names, materials, the
 * other meshes' Draco bits - is what weld_glb.sh wrote.
 *
 * Needs the pinned @gltf-transform (the one blender/build.py's weld step
 * fetches with npx); run again whenever the street files are rebuilt.      */
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const HERE = path.dirname( path.dirname( fileURLToPath( import.meta.url ) ) );
const NPX = path.join( os.homedir(), '.npm', '_npx' );
const home = fs.readdirSync( NPX ).map( d => path.join( NPX, d, 'node_modules' ) )
	.find( d => fs.existsSync( path.join( d, '@gltf-transform', 'core' ) ) && fs.existsSync( path.join( d, 'draco3dgltf' ) ) );
if ( ! home ) { console.error( 'no @gltf-transform in the npx cache: run blender/build.py\'s weld step (or npx @gltf-transform/cli@4.5.1) once' ); process.exit( 1 ); }
const require = createRequire( path.join( home, 'x.js' ) );
const { NodeIO, VertexLayout } = require( '@gltf-transform/core' );
const { KHRDracoMeshCompression, KHRMaterialsEmissiveStrength } = require( '@gltf-transform/extensions' );
const { mergeDocuments, simplifyPrimitive, weldPrimitive } = require( '@gltf-transform/functions' );
const { MeshoptSimplifier } = require( 'meshoptimizer' );
const draco3d = require( 'draco3dgltf' );

let KEEP = 0.5;
const IS_LEAF = /^foliage/;
/* A phone's trees, 2026-12-22 (owner, on a real iPhone: "still lags" - and
 * chose the lighter picture): the trees were 654 k of the phone frame's
 * 1.63 M triangles, more than the building. So the phone keeps three leaves
 * in ten instead of five, grown by the same rule, and its trunks and
 * branches are simplified to about a third. The building is not touched. */
const KEEP_M = 0.3, BARK_M = 0.3, IS_BARK = /^bark$/;
const BACK_ROW = /^hood_([04]\d|\d[04])_/;
/* The street trees (not the terrace's planting, which is the building's own)
 * leave the street file for the neighbourhood's, which the page fetches AFTER
 * its first frame: they are shown after the veil anyway (app.js
 * `LATE_STREET`), so in the street file they were 0.6 MB every visitor waited
 * for and did not see. Both files hang everything off one `BuildingRoot`
 * with the same transform, so a tree moved across stands where it stood. */
const STREET_TREE = /^tree\d+_(leaves|trunk)/;
const dropOrphans = ( doc ) => {
	for ( const mesh of doc.getRoot().listMeshes() )
		if ( ! mesh.listParents().some( p => p.propertyType === 'Node' ) ) {
			mesh.listPrimitives().forEach( p => p.dispose() );
			mesh.dispose();
		}
};

/* app.js `thinLeaves`, on a primitive: every other lone quad goes, the ones
 * that stay grow about their own centres by the area that went. */
function thin( prim, doc ) {
	const ixA = prim.getIndices(), P = prim.getAttribute( 'POSITION' );
	if ( ! ixA || ! P ) return [ 0, 0 ];
	const I = ixA.getArray(), nV = P.getCount(), par = new Int32Array( nV );
	for ( let i = 0; i < nV; i ++ ) par[ i ] = i;
	const find = ( i ) => { while ( par[ i ] !== i ) i = par[ i ] = par[ par[ i ] ]; return i; };
	for ( let t = 0; t < I.length; t += 3 ) {
		const a = find( I[ t ] );
		par[ find( I[ t + 1 ] ) ] = a; par[ find( I[ t + 2 ] ) ] = a;
	}
	const tris = new Int32Array( nV );
	for ( let t = 0; t < I.length; t += 3 ) tris[ find( I[ t ] ) ] ++;
	const fate = new Uint8Array( nV );      // 0: untouched, 1: stays and grows, 2: goes
	let acc = 0;
	for ( let i = 0; i < nV; i ++ ) if ( par[ i ] === i && tris[ i ] === 2 ) {
		acc += KEEP;
		if ( acc >= 1 ) { acc -= 1; fate[ i ] = 1; } else fate[ i ] = 2;
	}
	const A = P.getArray().slice(), grow = Math.sqrt( 1 / KEEP );
	const cx = new Float64Array( nV ), cy = new Float64Array( nV ), cz = new Float64Array( nV ), cn = new Uint32Array( nV );
	for ( let i = 0; i < nV; i ++ ) {
		const r = find( i );
		if ( fate[ r ] !== 1 ) continue;
		cx[ r ] += A[ i * 3 ]; cy[ r ] += A[ i * 3 + 1 ]; cz[ r ] += A[ i * 3 + 2 ]; cn[ r ] ++;
	}
	for ( let i = 0; i < nV; i ++ ) {
		const r = par[ i ];
		if ( fate[ r ] !== 1 ) continue;
		const x = cx[ r ] / cn[ r ], y = cy[ r ] / cn[ r ], z = cz[ r ] / cn[ r ];
		A[ i * 3 ] = x + ( A[ i * 3 ] - x ) * grow;
		A[ i * 3 + 1 ] = y + ( A[ i * 3 + 1 ] - y ) * grow;
		A[ i * 3 + 2 ] = z + ( A[ i * 3 + 2 ] - z ) * grow;
	}
	const to = new Int32Array( nV ).fill( - 1 );
	let n = 0;
	for ( let i = 0; i < nV; i ++ ) if ( fate[ par[ i ] ] !== 2 ) to[ i ] = n ++;
	for ( const sem of prim.listSemantics() ) {
		const at = prim.getAttribute( sem ), k = at.getElementSize();
		const src = sem === 'POSITION' ? A : at.getArray(), dst = new src.constructor( n * k );
		for ( let i = 0; i < nV; i ++ ) if ( to[ i ] >= 0 )
			for ( let j = 0; j < k; j ++ ) dst[ to[ i ] * k + j ] = src[ i * k + j ];
		// a new accessor: the old one may be shared with a primitive that is not a leaf
		prim.setAttribute( sem, doc.createAccessor( at.getName() ).setType( at.getType() )
			.setNormalized( at.getNormalized() ).setArray( dst ) );
	}
	const idx = [];
	for ( let t = 0; t < I.length; t += 3 ) if ( to[ I[ t ] ] >= 0 ) idx.push( to[ I[ t ] ], to[ I[ t + 1 ] ], to[ I[ t + 2 ] ] );
	prim.setIndices( doc.createAccessor().setType( 'SCALAR' ).setArray( n > 65535 ? new Uint32Array( idx ) : new Uint16Array( idx ) ) );
	return [ I.length / 3, idx.length / 3 ];
}

const io = new NodeIO()
	.registerExtensions( [ KHRDracoMeshCompression, KHRMaterialsEmissiveStrength ] )
	.registerDependencies( {
		'draco3d.decoder': await draco3d.createDecoderModule(),
		'draco3d.encoder': await draco3d.createEncoderModule(),
	} );

/* -p: a phone's two files (-m) as the Draco decoder hands them back - read
 * back from the -m file itself, so every number is the decoder's own, and
 * written with nothing to decode and each attribute in an array of its own
 * (interleaved, the weld would not take them: app.js `fastWeld`). For a phone
 * without WebAssembly, whose Draco is the JavaScript fallback (index.html,
 * `__glbPlain`). `node tools/phone_glb.mjs plain` writes only these, from the
 * -m files as they stand. */
const ioPlain = new NodeIO().setVertexLayout( VertexLayout.SEPARATE )
	.registerExtensions( [ KHRDracoMeshCompression, KHRMaterialsEmissiveStrength ] )
	.registerDependencies( { 'draco3d.decoder': await draco3d.createDecoderModule() } );
async function writePlain( name ) {
	const src = path.join( HERE, 'web', name + '-m.glb' ), out = path.join( HERE, 'web', name + '-p.glb' );
	const doc = await ioPlain.read( src );
	for ( const e of doc.getRoot().listExtensionsUsed() ) if ( e.extensionName === 'KHR_draco_mesh_compression' ) e.dispose();
	await ioPlain.write( out, doc );
	console.log( `${ name }-p: ${ ( fs.statSync( src ).size / 1024 ).toFixed( 0 ) } KB of Draco -> ${ ( fs.statSync( out ).size / 1024 ).toFixed( 0 ) } KB plain` );
}
if ( process.argv[ 2 ] === 'plain' ) {
	for ( const name of [ 'scene-street', 'scene-hood' ] ) await writePlain( name );
	process.exit( 0 );
}

/* -m is what a phone is sent; scene-hood-t is the neighbourhood for a desk,
 * which since 2026-12-16 takes the thinned street too (owner: "send desktop
 * the lighter model") but keeps the whole city: leaves thinned, no block
 * taken away. */
for ( const [ name, tag ] of [ [ 'scene-street', 'm' ], [ 'scene-hood', 'm' ], [ 'scene-hood', 't' ] ] ) {
	const src = path.join( HERE, 'web', name + '.glb' ), out = path.join( HERE, 'web', name + '-' + tag + '.glb' );
	const doc = await io.read( src );
	let moved = 0;
	if ( name === 'scene-street' ) {
		for ( const node of doc.getRoot().listNodes() ) if ( STREET_TREE.test( node.getName() ) ) { node.dispose(); moved ++; }
		dropOrphans( doc );
	} else {
		const trees = await io.read( path.join( HERE, 'web', 'scene-street.glb' ) );
		for ( const node of trees.getRoot().listNodes() )
			if ( node.getName() !== 'BuildingRoot' && ! STREET_TREE.test( node.getName() ) ) node.dispose();
		dropOrphans( trees );
		for ( const m of trees.getRoot().listMaterials() ) if ( ! m.listParents().some( p => p.propertyType === 'Primitive' ) ) m.dispose();
		const root = doc.getRoot().listNodes().find( n => n.getName() === 'BuildingRoot' );
		mergeDocuments( doc, trees );
		// a .glb holds one buffer
		const buf0 = doc.getRoot().listBuffers()[ 0 ];
		for ( const acc of doc.getRoot().listAccessors() ) acc.setBuffer( buf0 );
		for ( const bf of doc.getRoot().listBuffers() ) if ( bf !== buf0 ) bf.dispose();
		const other = doc.getRoot().listNodes().find( n => n.getName() === 'BuildingRoot' && n !== root );
		for ( const n of other.listChildren() ) { root.addChild( n ); moved ++; }
		for ( const sc of doc.getRoot().listScenes() ) if ( sc.listChildren().includes( other ) ) sc.dispose();
		other.dispose();
		// one material a name: the trees came with their own `foliage`, `bark`
		const byName = new Map();
		for ( const m of doc.getRoot().listMaterials() ) {
			const first = byName.get( m.getName() );
			if ( ! first ) { byName.set( m.getName(), m ); continue; }
			for ( const p of m.listParents() ) if ( p.propertyType === 'Primitive' ) p.setMaterial( first );
			m.dispose();
		}
	}
	KEEP = tag === 'm' ? KEEP_M : 0.5;
	let barkWas = 0, barkNow = 0;
	if ( tag === 'm' ) {
		await MeshoptSimplifier.ready;
		const done = new Set();
		for ( const mesh of doc.getRoot().listMeshes() ) for ( const prim of mesh.listPrimitives() ) {
			const m = prim.getMaterial();
			if ( ! m || ! IS_BARK.test( m.getName() ) || done.has( prim ) || ! prim.getIndices() ) continue;
			done.add( prim );
			barkWas += prim.getIndices().getCount() / 3;
			weldPrimitive( prim, {} );
			simplifyPrimitive( prim, { simplifier: MeshoptSimplifier, ratio: BARK_M, error: 0.02 } );
			barkNow += prim.getIndices().getCount() / 3;
		}
	}
	let was = 0, now = 0;
	const seen = new Set();
	for ( const mesh of doc.getRoot().listMeshes() ) for ( const prim of mesh.listPrimitives() ) {
		const m = prim.getMaterial();
		if ( ! m || ! IS_LEAF.test( m.getName() ) || seen.has( prim ) ) continue;
		seen.add( prim );
		const [ a, b ] = thin( prim, doc );
		was += a; now += b;
	}
	/* ...and the neighbourhood without its back row (owner, 2026-12-16: "load
	 * fewer houses on the phone - take the back strip of the city away"). The
	 * city is a 5 x 5 grid of blocks round the site, `hood_<i><j>_...`
	 * (blender/lib_hood.py); the outer ring is 16 of its 24 blocks and two
	 * thirds of the file's nodes, all of it behind the row that faces the
	 * building. The phone keeps the eight that face it. */
	let gone = 0;
	if ( name === 'scene-hood' && tag === 'm' ) {
		for ( const node of doc.getRoot().listNodes() )
			if ( BACK_ROW.test( node.getName() ) ) { node.dispose(); gone ++; }
		for ( const mesh of doc.getRoot().listMeshes() )
			if ( ! mesh.listParents().some( p => p.propertyType === 'Node' ) ) {
				mesh.listPrimitives().forEach( p => p.dispose() );
				mesh.dispose();
			}
	}
	// the accessors nothing points at any more
	for ( const a of doc.getRoot().listAccessors() ) if ( a.listParents().length <= 1 ) a.dispose();
	// the same bits weld_glb.sh encodes with
	doc.createExtension( KHRDracoMeshCompression ).setRequired( true ).setEncoderOptions( {
		method: KHRDracoMeshCompression.EncoderMethod.EDGEBREAKER, encodeSpeed: 3, decodeSpeed: 3,
		quantizationBits: { POSITION: 14, NORMAL: 10, COLOR: 8, TEX_COORD: 12, GENERIC: 12 } } );
	await io.write( out, doc );
	const kb = ( f ) => ( fs.statSync( f ).size / 1024 ).toFixed( 0 );
	if ( tag === 'm' ) await writePlain( name );
	console.log( `${ name }-${ tag }: ${ moved } street-tree nodes ${ name === 'scene-street' ? 'out' : 'in' }, leaves ${ was } -> ${ now } triangles${ barkWas ? `, bark ${ barkWas } -> ${ barkNow }` : '' }${ gone ? ', ' + gone + ' back-row pieces gone' : '' }, ${ kb( src ) } KB -> ${ kb( out ) } KB` );
}
