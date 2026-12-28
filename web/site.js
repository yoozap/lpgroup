/* ===================================================================== *
 *  The sales page.
 *
 *  index.html carries the prose; this fills in every fact from
 *  content.js, builds the parts that are data rather than copy - the
 *  flat picker, the price cards, the calculator, the gallery - and
 *  wires the hero to the scene app.js is already running behind it.
 *
 *  app.js and this file never import each other. The scene announces
 *  what it is doing on window (`lp:ready`, `lp:scene`, `lp:mode`) and
 *  takes instructions through `window.LP`, so either one can be opened
 *  on its own: lab.html runs the scene with no page around it, and this
 *  page degrades to a plain site if WebGPU is missing.
 * ===================================================================== */

import { SITE, STATS, FLATS, TYPES, SHOW, RATE, ISSUES, flatByN, SHOW_BLOCKS, applyInventory } from './content.js';
import { loadInventory, sendLead } from './api.js';
import { applyLang, applyHead, applyTitleFont, startLang, keepLang, pathLang, lang, t, tf }
	from './i18n.js';

/* A refresh starts at the top. The browser would otherwise put the page
 * back where it was scrolled to - half way down, under a hero whose scene
 * is only then starting to load - or at the section the address names; so
 * a section's name is taken off the address too (a flat's, `#flat-47`, is
 * not a place to scroll to and stays). Once, here, and never again later:
 * a visitor who has already started scrolling is not to be thrown back. */
if ( 'scrollRestoration' in history ) history.scrollRestoration = 'manual';
{
	const nav = performance.getEntriesByType( 'navigation' )[ 0 ];
	if ( nav && nav.type === 'reload' ) {
		if ( location.hash && ! /^#flat-/.test( location.hash ) )
			history.replaceState( history.state, '', location.pathname + location.search );
		scrollTo( { top: 0, behavior: 'instant' } );
	}
}

const $ = ( s, r = document ) => r.querySelector( s );
const $$ = ( s, r = document ) => [ ...r.querySelectorAll( s ) ];
const el = ( tag, cls, html ) => {
	const n = document.createElement( tag );
	if ( cls ) n.className = cls;
	if ( html != null ) n.innerHTML = html;
	return n;
};
/* content.js wraps anything still a guess as { ph:true, v }. */
const isPh = ( x ) => !! ( x && typeof x === 'object' && x.ph );
const val = ( x ) => isPh( x ) ? x.v : x;
const money = ( n ) => SITE.currency + Math.round( n ).toLocaleString( 'en-US' );
const num = ( n ) => Number( n ).toLocaleString( 'en-US' );
/* an area as the plans print it: always one decimal (55.0, not 55) */
const m2 = ( v ) => Number( v ).toFixed( 1 );

/* ======================================================= the scene seams
 * Every question this page asks the 3D scene, one function each. The scene
 * is being rebuilt from the architect's plans; these are the only places
 * that know what it can answer, so a scene that offers none of the new
 * calls - or no scene at all - leaves a page that still works. See the
 * seam paragraph in blender/plans/CONTRACT.md.
 *
 *   SCENE.floorOf( detail )   which residential floor (1..9) an event is about
 *   SCENE.flatOf( detail )    which flat an event is about (by `n` / `poly`)
 *   SCENE.showFlat()          which flat the 3D tour is standing in
 *   SCENE.canOpenFlat()       can the scene open ANY flat by its number?
 *   SCENE.openFlat( f )       open flat f in 3D (true if it did)
 *   SCENE.openFloor( floor )  the floor view of floor 1..9
 *   SCENE.walkIn( k )         walk in at entrance k (1..3, 'podium')
 *   SCENE.walkFlat( f )       walk into flat f from its front door */
const LP = () => window.LP || null;
const FLOORS = SITE.floors;
/* The scene is not on the page from the start any more (index.html's loader
 * adds it on the first movement, or a few seconds in), and on a slow machine
 * it is a long while coming. Anything asked of it before it is up used to be
 * dropped without a word - an entrance clicked, a flat's "walk it", a storey
 * - which is "it does not click at all". So the last thing asked is kept,
 * the scene is woken, and the asking is done again the moment it says it is
 * ready; the pointer shows that something is on its way. */
let sceneUp = false, sceneAsk = null;
addEventListener( 'lp:ready', () => {
	sceneUp = true;
	document.documentElement.classList.remove( 'scene-wait' );
	const ask = sceneAsk; sceneAsk = null;
	if ( ask ) setTimeout( ask, 200 );
}, { once: true } );
/* ...unless the scene has said it cannot start at all (app.js `phoneNo3d`, a
 * phone on WebGL 2 only): then nothing is kept and nothing waits - whoever
 * asked gets "no scene" at once and falls back to the page, as before the
 * scene existed. */
let sceneDead = false;
addEventListener( 'lp:failed', () => {
	sceneDead = true; sceneAsk = null;
	document.documentElement.classList.remove( 'scene-wait' );
}, { once: true } );
/* (`__no3dShown`: index.html's loader found, before this module ran, that
 * this browser cannot run the scene at all - its `lp:failed` came first. And
 * waking the scene can be what finds that out, so it is asked again after.) */
const sceneLater = ( ask ) => {
	if ( sceneUp || sceneDead || window.__no3dShown ) return false;
	sceneAsk = ask;
	document.documentElement.classList.add( 'scene-wait' );
	if ( typeof window.__sceneGo === 'function' ) window.__sceneGo();
	return ! sceneDead;
};
const SCENE = {
	floorOf( d ) {
		if ( ! d ) return 0;
		const lv = /^L(\d\d)$/.exec( d.level || '' );
		if ( lv ) return clampFloor( + lv[ 1 ] - 1 );            // L02 is floor 1
		/* The old scene numbers its STOREYS, the podium terrace being 1, so
		 * its storey n is the inventory's floor n - 1. Kept only while that
		 * scene is the one on the page. */
		if ( d.floor ) return clampFloor( ( d.floor | 0 ) - 1 );
		return 0;
	},
	flatOf( d ) {
		if ( ! d ) return null;
		if ( d.n != null ) return flatByN( d.n );
		const m = /^L\d\d-u(.+)$/.exec( d.poly || '' );
		if ( m ) return flatByN( m[ 1 ] );
		/* The old scene says only "unit 0..7 of the modelled row", which is
		 * no flat in the real building: nothing is named rather than the
		 * wrong flat. */
		return null;
	},
	showFlat() {
		const lp = LP();
		const n = lp && lp.showFlat;
		return ( n != null && flatByN( n ) ) || flatByN( val( SHOW ) ) || FLATS[ FLATS.length - 1 ];
	},
	canOpenFlat() { const lp = LP(); return !! ( lp && typeof lp.openFlat === 'function' ); },
	openFlat( f ) {
		const lp = LP();
		if ( f && sceneLater( () => SCENE.openFlat( f ) ) ) return true;
		if ( ! f || ! lp || typeof lp.openFlat !== 'function' ) return false;
		try { return !! lp.openFlat( f.n ); } catch ( e ) { console.warn( 'openFlat', e ); return false; }
	},
	/* On foot: from a street door (`k` 1..3, or 'podium' for the terrace
	 * stair), or into flat f from its own front door. */
	canWalk() { const lp = LP(); return !! ( lp && typeof lp.walk === 'function' ); },
	walkIn( k ) {
		const lp = LP();
		if ( sceneLater( () => SCENE.walkIn( k ) ) ) return true;
		if ( ! lp || typeof lp.entrance !== 'function' ) return false;
		try { lp.entrance( k ); return true; } catch ( e ) { console.warn( 'entrance', e ); return false; }
	},
	walkFlat( f ) {
		const lp = LP();
		if ( f && sceneLater( () => SCENE.walkFlat( f ) ) ) return true;
		if ( ! f || ! lp || typeof lp.walk !== 'function' ) return false;
		try { lp.walk( { flat: f.n } ); return true; } catch ( e ) { console.warn( 'walk', e ); return false; }
	},
	openFloor( fl ) {
		const lp = LP();
		if ( sceneLater( () => SCENE.openFloor( fl ) ) ) return true;
		if ( ! lp ) return false;
		const level = 'L' + String( fl + 1 ).padStart( 2, '0' );
		if ( typeof lp.openLevel === 'function' ) return !! lp.openLevel( level );
		// the old scene: its storey is the floor + 1, and it has fewer of them
		if ( typeof lp.setScene === 'function' ) {
			lp.setScene( 2, Math.min( fl + 1, lp.topFloor || fl + 1 ), 'plan' );
			return true;
		}
		return false;
	},
};
function clampFloor( n ) { return n >= 1 && n <= FLOORS ? n : 0; }
window.LPpage = { SCENE, flatByN };        // for the rigs and the console
/* Which flats are sold, for the scene (app.js `lvSold`): it does not open a
 * sold flat. Taken again whenever the sales office's list changes a status. */
const heroAt = () => { const r = $( '#hero' ).getBoundingClientRect(); return { left: Math.round( r.left ), top: Math.round( r.top ) }; };
const tellSold = () => {
	window.LPsold = new Set( FLATS.filter( f => f.status === 'sold' ).map( f => f.n ) );
	// ...and the ones on hold, which the plan's drawing leaves amber between the green and the grey
	window.LPheld = new Set( FLATS.filter( f => f.status === 'reserved' ).map( f => f.n ) );
	if ( window.LP && window.LP.statusChanged ) window.LP.statusChanged();
};
tellSold();

/* ------------------------------------------------------------- the facts
 * Every `data-v="key"` in the markup is filled from here, so a phone
 * number is written once and appears six times. ?ph=1 rings whatever is
 * still a guess. */
const FACTS = {
	...SITE,
	projectLine: `${ val( SITE.project ) } · ${ SITE.city }`,
	place: `${ val( SITE.district ) }, ${ SITE.city }`,
	floors: SITE.floors,
	flats: STATS.flats,
	// availability is not in the plans: a placeholder until the sales office's list
	// has arrived (`inventory()`), the live count from then on
	get available() { return LIVE ? STATS.available : { ph: true, v: STATS.available }; },
	parkingUnder: num( SITE.parkingUnder ),
	parkingOut: num( SITE.parkingOut ),
	commercialArea: num( Math.round( SITE.commercialArea ) ),
	officeArea: num( Math.round( SITE.officeArea ) ),
	terraceArea: num( Math.round( SITE.terraceArea ) ),
	get parkingLine() { return tf( 'Yes - {u} underground spaces on level -1, and {o} outdoor spaces around the building.',
		{ u: SITE.parkingUnder, o: SITE.parkingOut } ); },
	get banksLine() { return val( SITE.banks ).map( t ).join( ', ' ); },
	families: num( val( SITE.families ) ),
	get tourBadge() { const f = SCENE.showFlat(); return t( 'The show flat · ' ) + ( SHOW_BLOCKS ? tf( 'flat {n}, floor {f}, block {b}', { n: f.n, f: f.floor, b: f.block } ) : tf( 'flat {n}, floor {f}', { n: f.n, f: f.floor } ) ); },
	get tourTitle() { const f = SCENE.showFlat(); return tf( '{label}, {area} m²', { label: t( f.label ), area: f.areaTotal } ); },
	get tourFloor() { return SCENE.showFlat().floor; },
	get tourArea() { return SCENE.showFlat().areaTotal + ' m²'; },
	get tourPrice() { return { ph: true, v: money( SCENE.showFlat().price ) }; },
};

let LIVE = false;                          // prices and statuses are the sales office's own

function fill() {
	if ( new URLSearchParams( location.search ).has( 'ph' ) ) document.body.classList.add( 'ph' );
	/* (not the picker's chips: `data-v` on one of those is the value it
	 * filters by, and the one called `available` was written over with the
	 * count of that name - a filter that read "45") */
	for ( const n of $$( '[data-v]:not(.chip)' ) ) {
		const raw = FACTS[ n.dataset.v ];
		if ( raw === undefined ) continue;
		const v = val( raw );
		const how = n.dataset.href;
		if ( how === 'tel' ) n.href = 'tel:' + SITE.phoneHref;
		else if ( how === 'mailto' ) n.href = 'mailto:' + v;
		else if ( how === 'href' ) n.href = v;
		if ( ! how || how === 'tel' || how === 'mailto' ) n.textContent = t( v );
		if ( isPh( raw ) ) n.dataset.ph = '1'; else delete n.dataset.ph;
	}
	$( '#year' ).textContent = new Date().getFullYear();
}

/* ---------------------------------------------------------------- header */
function header() {
	const head = $( '#head' ), hero = $( '#hero' ), foot = $( '#foot' );
	/* The bar is solid under an open menu wherever the page is: at the top of
	 * the page the cream panel otherwise hung under a clear bar with a white
	 * logo on it, a slab let go of by the thing it dropped out of. */
	const onScroll = () => {
		head.classList.toggle( 'solid', scrollY > 24 || document.body.classList.contains( 'menu' ) );
		head.classList.toggle( 'onhero', scrollY < hero.offsetHeight - 120 );
		// either navy end of the page in the window: the root is navy behind it (site.css)
		document.documentElement.classList.toggle( 'ends',
			scrollY < hero.offsetHeight || scrollY + innerHeight > foot.offsetTop );
	};
	addEventListener( 'scroll', onScroll, { passive: true } );
	onScroll();

	/* The menu of the narrow layout. Open, the page under it is held still
	 * (`html.menulock`, site.css) and it shuts on a link, on the burger, on
	 * Escape, on a tap anywhere off the bar and the panel - and by itself
	 * if the window grows wide enough to have no burger to shut it with. */
	const burger = $( '.burger' ), nav = $( '#nav' );
	const menu = ( open ) => {
		document.body.classList.toggle( 'menu', open );
		document.documentElement.classList.toggle( 'menulock', open );
		burger.setAttribute( 'aria-expanded', String( open ) );
		onScroll();
	};
	const isOpen = () => document.body.classList.contains( 'menu' );
	burger.addEventListener( 'click', () => menu( ! isOpen() ) );
	nav.addEventListener( 'click', ( e ) => { if ( e.target.closest( 'a' ) ) menu( false ); } );
	/* ...on the CLICK, taken before the page hears it: shut on the touch's
	 * first contact, the tap that put the menu away went on to press
	 * whatever lay under the finger - and under the foot of the panel that
	 * is a street door, which walks the visitor into the building. */
	addEventListener( 'click', ( e ) => {
		if ( ! isOpen() || e.target.closest( '#head' ) ) return;
		e.preventDefault(); e.stopPropagation();
		menu( false );
	}, true );
	addEventListener( 'keydown', ( e ) => { if ( e.key === 'Escape' && isOpen() ) menu( false ); } );
	const burgered = matchMedia( '(max-width:1040px)' );
	burgered.addEventListener( 'change', () => { if ( ! burgered.matches && isOpen() ) menu( false ); } );

	/* The booking button has no room in the bar once the burger is in it, and
	 * on a phone neither has the number - the two things a buyer on a phone
	 * most wants to tap. They are not written twice: the same two nodes are
	 * moved to the foot of the menu while the window is that narrow and put
	 * back where they stood when it is not (the widths are site.css's, where
	 * each is hidden in the bar). Above 1040 px nothing is moved at all. */
	const park = ( node, mq, home, moved ) => {
		const put = () => {
			if ( mq.matches ) nav.append( node );
			else if ( node.nextElementSibling !== home ) home.before( node );
			if ( moved ) moved( mq.matches );
		};
		mq.addEventListener( 'change', put );
		put();
	};
	park( $( '#head .tel' ), matchMedia( '(max-width:620px)' ), $( '#lang' ) );
	/* ...and in the menu the button goes to the FORM: stacked to one column,
	 * the section opens on its heading and its list, and the form the button
	 * promises is a whole window further down. */
	const cta = $( '#head .cta' );
	park( cta, burgered, burger, ( inMenu ) => cta.setAttribute( 'href', inMenu ? '#leadform' : '#contacts' ) );
}

/* ------------------------------------------------------- availability
 * The picker is a FULL-SCREEN POPUP over the page, opened from the hero.
 * While it is open the scene is off - the canvas hidden, the rail, the
 * keys and the hover all stopped (`LP.active`), and since the scene only
 * draws when something moves it, nothing is drawn - and the page under it
 * is held where it was, so closing puts the visitor back where they were.
 * Everything on the page that used to scroll down to the picker opens it
 * here instead.
 *
 * IT HAS A ROUTE: `/flats`. Opening pushes it, so the browser's Back
 * closes the popup and the address can be sent to somebody; the server
 * answers `/flats` with this same document (nginx.conf, serve.py).
 *
 * AND SO HAS THE LANGUAGE: `/ka` and `/en`, and the popup under each,
 * `/ka/flats`. The page writes its language into the address as soon as it
 * knows it, so what is copied out of the address bar opens in the language
 * it was read in. Every asset is asked for relative to the document, so
 * the server answers the site's files under `/ka/` and `/en/` as well. */
let availOn = false, heroSeen = true;
const RAIL_PLANS = [];
const ROOT = location.pathname.replace( /(?:(?:ka|en)(?:\/flats)?|flats|index\.html)$/, '' );
const atFlats = () => /\/flats$/.test( location.pathname );
const routeOf = ( flats = atFlats() ) => ROOT + lang() + ( flats ? '/flats' : '' );
/* `index.html` by name is the rigs' address and is left as it was typed. */
const routed = () => ! /index\.html$/.test( location.pathname );
function sceneLive() {
	const on = heroSeen && ! availOn;
	$( '#stage' ).classList.toggle( 'away', ! on );
	// past the hero the page owns the keyboard and the scene draws
	// nothing; coming back, it is owed a frame
	if ( window.LP ) {
		window.LP.active = on;
		if ( on ) window.LP.invalidate( 24 );
	}
}
function showFlats( on = true, route = true ) {
	if ( on === availOn ) return;
	availOn = on;
	const box = $( '#flats' );
	document.body.classList.toggle( 'avail', on );
	document.documentElement.classList.toggle( 'availlock', on );
	box.hidden = ! on;
	if ( on ) box.scrollTop = 0;
	sceneLive();
	const to = $( on ? '#availclose' : '#availopen' );
	if ( to ) to.focus( { preventScroll: true } );
	if ( ! route ) return;                           // the address led here
	if ( on && ! atFlats() )
		history.pushState( { avail: 1 }, '', ( routed() ? routeOf( true ) : ROOT + 'flats' ) + location.search + location.hash );
	else if ( ! on && atFlats() ) {
		// opened from the page: Back is the way out. Arrived on the route:
		// there is nothing behind it, so the address is put right in place
		if ( history.state && history.state.avail ) history.back();
		else history.replaceState( null, '', ( routed() ? routeOf( false ) : ROOT ) + location.search );
	}
}

/* ------------------------------------------------------------- the scene
 * The hero is the only stretch of page the canvas shows through. Past it
 * the scene is stood down (`away` - a switch and no longer a style: hiding
 * the canvas with it left the hero on flat navy for the frame it took this
 * observer to answer a quick way back up), and the scene - which only draws
 * when something changes it - is asked for a frame on the way back. */
function heroScene() {
	const stage = $( '#stage' ), hero = $( '#hero' );
	if ( 'IntersectionObserver' in window ) {
		new IntersectionObserver( ( es ) => {
			heroSeen = es[ 0 ].isIntersecting;
			sceneLive();
		}, { rootMargin: '10% 0px' } ).observe( hero );
	}

	/* Anything that points at `#flats` opens it - the hero's button, the
	 * header's link, the footer's. Delegated: the language switch rewrites
	 * the elements these stand in. */
	document.addEventListener( 'click', ( e ) => {
		const a = e.target.closest && e.target.closest( 'a[href="#flats"], [data-availclose]' );
		if ( ! a ) return;
		e.preventDefault();
		showFlats( ! a.hasAttribute( 'data-availclose' ) );
	} );
	addEventListener( 'popstate', () => {
		// Back over a change of language is a change of language
		const pl = pathLang();
		if ( pl && pl !== lang() ) setLang( pl, true, false );
		showFlats( atFlats(), false );
	} );
	/* A link out of the popup to somewhere else on the page - "ask a
	 * manager", a flat's "book a viewing" - closes it on the way. */
	$( '#flats' ).addEventListener( 'click', ( e ) => {
		const a = e.target.closest( 'a[href^="#"]:not([data-availclose])' );
		if ( a && a.getAttribute( 'href' ).length > 1 && ! /^#flat-/.test( a.getAttribute( 'href' ) ) ) showFlats( false );
	} );
	addEventListener( 'keydown', ( e ) => { if ( e.key === 'Escape' && availOn ) showFlats( false ); } );

	// the filter band's own button: the controls are in the hero, the grid
	// they drive is further down
	$( '#seethem' ).addEventListener( 'click', ( e ) => {
		e.preventDefault();
		showFlats();
	} );

	// (back to the scene: the availability, if it is open, gives the hero back)
	const toHero = () => { showFlats( false ); scrollTo( { top: 0, behavior: 'smooth' } ); };
	const openTour = ( flat ) => {
		if ( ! window.LP ) return;
		toHero();
		/* Scene 2 is TWO views - the storey from above and the flat itself -
		 * and testing only the scene number left a visitor who was already
		 * in the floor view exactly where they were, with the card under
		 * the hero quietly renamed. The floor view has to be asked to
		 * leave, and on the storey it is already standing on. */
		/* The real building: the tour opens THE flat, by its number. */
		if ( flat && SCENE.openFlat( flat ) ) { showTourFlat( flat ); return; }
		const plan = document.body.classList.contains( 'floorview' );
		if ( window.LP.scene !== 2 || plan )
			window.LP.setScene( 2, plan ? window.LP.floor : undefined );
		if ( flat ) showTourFlat( flat );
	};
	/* A link, so it is the type's own underline rather than a box - but the
	 * href is only there to make it one: the scene is switched here. */
	$( '#heroback' ).addEventListener( 'click', ( e ) => {
		e.preventDefault();
		if ( window.LP ) window.LP.setScene( 1 );
	} );
	window.openTour = openTour;

	addEventListener( 'lp:scene', ( e ) => {
		const two = e.detail.scene === 2;
		const plan = two && e.detail.view === 'plan';
		document.body.classList.toggle( 'scene2', two );
		document.body.classList.toggle( 'walkview', two && e.detail.view === 'walk' );
		document.body.classList.toggle( 'floorview', plan );
		if ( two ) showTourFlat( SCENE.flatOf( e.detail ) || SCENE.showFlat() );
		if ( plan ) fillTypeRail( SCENE.floorOf( e.detail ) );
		/* Told BEFORE the flight begins - `lp:scene` is announced at the top
		 * of setScene, the crane is aimed at the bottom of it - so the shot
		 * flies straight to the framing it will keep. */
		tellInset( plan );
	} );
	addEventListener( 'resize', () => tellInset( document.body.classList.contains( 'floorview' ) ) );

	/* ------------------------------------------- walking along the storey
	 * The floor view holds the plan at a scale it can be read at, so the
	 * far end of the row is off the right of the window. These two walk it
	 * along a flat at a time; the scene owns where the stops are and says
	 * which one it is on, and all the page does is push and grey out.
	 *
	 * The disabled state is driven by `lp:plan` rather than worked out
	 * here: how many stops there are depends on how much of the window the
	 * cards are covering, which is the scene's arithmetic, not ours. */
	const pager = $( '#planpager' );
	const pgPrev = $( '#plan-prev' ), pgNext = $( '#plan-next' );
	const stepBy = ( d ) => { if ( window.LP ) window.LP.planStepBy( d ); };
	pgPrev.addEventListener( 'click', () => stepBy( - 1 ) );
	pgNext.addEventListener( 'click', () => stepBy( 1 ) );
	addEventListener( 'lp:plan', ( e ) => {
		const { steps, atStart, atEnd } = e.detail;
		// one stop is no row to walk: the whole storey is already in frame
		pager.hidden = steps < 2;
		/* Placed here as well as from the frame: the arrows can be unhidden
		 * at any point in the view's life - how many stops there are
		 * depends on how much of the window the cards are covering - and
		 * one that is off the screen cannot be measured, so this is the
		 * first moment there is anything to place. */
		placePager( $( '#typerail' ) );
		/* On the ENDS rather than on the step index. The plan is dragged
		 * freely, so it comes to rest between two flats as often as on
		 * one, and an index cannot say whether there is any row left. */
		pgPrev.disabled = !! atStart;
		pgNext.disabled = !! atEnd;
	} );
	/* No keyboard shortcut for these. The obvious one is the arrow keys and
	 * they are taken: the fly controls strafe the camera on left and right
	 * everywhere the canvas is live, the floor view included, so binding
	 * them here would walk the camera and page the storey on one press. */

	// no WebGPU, no scene: the veil says so and the page carries on
	addEventListener( 'lp:ready', () => {
		$( '#hero' ).classList.add( 'live' );
		sceneLive();
		/* The rail's plan drawings, fetched and decoded before the first floor
		 * view asks for them (and kept: the rail is rebuilt at every step and
		 * its cards came up a frame ahead of their pictures). */
		if ( ! RAIL_PLANS.length ) for ( const ty of TYPES ) {
			const im = new Image();
			im.src = val( ty.plan );
			if ( im.decode ) im.decode().catch( () => {} );
			RAIL_PLANS.push( im );
		}
		// the open flat's card can offer the 3D now that there is a scene to ask
		if ( openN ) openFlatCard( flatByN( openN ) );
	} );

	/* The scene lights the storey under the pointer and says which one it
	 * is; the page answers with what is for sale on it - the whole floor,
	 * both blocks, since the scene no longer has one street line to light. */
	const tag = $( '#floortag' );
	const onFloor = ( fl ) => FLATS.filter( f => f.floor === fl );

	/* The card rides the pointer. `lp:floor` only fires when the storey
	 * CHANGES - the scene has nothing to say while the pointer wanders
	 * across one floor - so the moving is this listener's job and the event
	 * only decides what the card says and whether it is there at all.
	 *
	 * Its size is measured once per change of text, not per move: reading
	 * offsetWidth on every pointermove is a forced layout on a frame that
	 * is already raycasting the facade. */
	const GAP = 18, EDGE = 12;
	let px = innerWidth / 2, py = innerHeight / 2, tw = 0, th = 0, on = false;

	function place() {
		if ( ! on ) return;
		// right and below the pointer, and flipped to the other side of it
		// when that would run the card off the window
		let x = px + GAP, y = py + GAP;
		if ( x + tw > innerWidth - EDGE ) x = px - GAP - tw;
		if ( y + th > innerHeight - EDGE ) y = py - GAP - th;
		x = Math.min( Math.max( EDGE, x ), Math.max( EDGE, innerWidth - EDGE - tw ) );
		y = Math.min( Math.max( EDGE, y ), Math.max( EDGE, innerHeight - EDGE - th ) );
		tag.style.transform = `translate3d(${ Math.round( x ) }px, ${ Math.round( y ) }px, 0)`;
	}

	function hide() { on = false; tag.hidden = true; }

	/* On the frame, not on the window: the pointer is only over a storey
	 * while it is over the canvas, and the canvas's own leave takes the
	 * card away with it. */
	$( '#frame' ).addEventListener( 'pointermove', ( e ) => {
		px = e.clientX; py = e.clientY;
		place();
	}, { passive: true } );
	$( '#frame' ).addEventListener( 'pointerleave', hide );

	/* A street door under the pointer: the card says which entrance, and
	 * that a click walks in. */
	let doorHot = null;
	addEventListener( 'lp:door', ( e ) => {
		doorHot = e.detail && e.detail.portal;
		if ( ! doorHot ) return hide();
		tag.innerHTML = `<b>${ e.detail.deck ? t( 'Terrace' ) : e.detail.terrace ? t( 'Terrace stairs' ) : tf( 'Entrance {k}', { k: e.detail.k } ) }</b><span>${ t( 'Click to walk in' ) }</span>`;
		tag.hidden = false; on = true;
		tw = tag.offsetWidth; th = tag.offsetHeight;
		place();
	} );
	addEventListener( 'lp:floor', ( e ) => {
		if ( doorHot ) return;
		const n = SCENE.floorOf( e.detail );
		/* The office storey (L01) is a level of the real building too. */
		if ( ! n && e.detail && e.detail.level === 'L01' ) {
			tag.innerHTML = `<b>${ t( 'Offices' ) }</b><span>${ e.detail.offices || '' } · ${ num( Math.round( SITE.officeArea ) ) } m²</span>`;
			tag.hidden = false; on = true;
			tw = tag.offsetWidth; th = tag.offsetHeight;
			return place();
		}
		if ( ! n ) return hide();
		floorTag( n );
		if ( pickAt ) pickPlace(); else place();
	} );
	/* What a floor's card says: its name, what is free on it, and - because
	 * a lit band alone did not tell a visitor it could be clicked - what a
	 * click does. */
	function floorTag( n ) {
		const sel = onFloor( n ), free = sel.filter( f => f.status === 'available' );
		/* Two counts in two colours (owner, 2026-12-28): what is free in the
		 * green the plan draws a free flat in, what is gone in its grey. */
		tag.innerHTML = `<b>${ tf( 'Floor {n} of {all}', { n, all: FLOORS } ) }</b>`
			+ `<span class="cnt"><em class="free">${ tf( 'Free: {n}', { n: free.length } ) }</em>`
			+ `<em class="gone">${ tf( 'Sold: {n}', { n: sel.length - free.length } ) }</em></span>`
			+ ( free.length ? `<span>${ t( 'from' ) } ${ money( Math.min( ...free.map( f => f.price ) ) ) }</span>` : '' )
			+ `<i>${ t( 'Click to see the floor' ) }</i>`;
		/* Shown, then measured, then placed - all in this one task, so the
		 * browser paints it once, already under the pointer. Measuring it
		 * while it is still `hidden` reads 0 off a `display:none` box and
		 * the card would flash in the top-left corner. */
		tag.hidden = false;
		on = true;
		tw = tag.offsetWidth; th = tag.offsetHeight;
	}

	/* ------------------------------------------- the floors, as buttons
	 * A storey is a thin band in perspective and a finger is wider than it
	 * (owner, 2026-12-28: "it is hard to pick a floor, on a phone harder").
	 * So every floor is also a button under the hero's type: the pointer on
	 * one lights that storey on the building and brings its card up over the
	 * button, a click or a tap opens it. */
	const pick = $( '#floorpick' );
	const levelOf = ( n ) => 'L' + String( n + 1 ).padStart( 2, '0' );
	let pickAt = null;
	function pickPlace() {
		if ( ! pickAt || ! on ) return;
		const r = pickAt.getBoundingClientRect();
		// over the button, its left edge on the button's
		px = r.left - GAP; py = r.top - 10 - th - GAP;
		place();
	}
	const pickLight = ( b ) => {
		pickAt = b;
		const lp = LP();
		if ( lp && lp.lightLevel ) lp.lightLevel( b ? levelOf( + b.dataset.floor ) : null );
		if ( ! b ) return hide();
		floorTag( + b.dataset.floor );
		pickPlace();
	};
	drawFloorPick = () => {
		if ( ! pick ) return;
		pick.innerHTML = `<span>${ t( 'Choose a floor:' ) }</span>` + Array.from( { length: FLOORS }, ( _, i ) => {
			const n = i + 1, none = ! onFloor( n ).some( f => f.status === 'available' );
			return `<button type="button" data-floor="${ n }"${ none ? ' data-none' : '' } aria-label="${ tf( 'Floor {n} of {all}', { n, all: FLOORS } ) }">${ n }</button>`;
		} ).join( '' );
		pick.hidden = false;
	};
	drawFloorPick();
	if ( pick ) {
		const btn = ( e ) => e.target.closest && e.target.closest( 'button[data-floor]' );
		pick.addEventListener( 'pointerover', ( e ) => { const b = btn( e ); if ( b && e.pointerType === 'mouse' && b !== pickAt ) pickLight( b ); } );
		pick.addEventListener( 'pointerleave', () => { if ( pickAt ) pickLight( null ); } );
		pick.addEventListener( 'focusin', ( e ) => { const b = btn( e ); if ( b && b.matches( ':focus-visible' ) ) pickLight( b ); } );
		pick.addEventListener( 'focusout', () => { if ( pickAt ) pickLight( null ); } );
		pick.addEventListener( 'click', ( e ) => {
			const b = btn( e );
			if ( ! b ) return;
			pickLight( null );
			SCENE.openFloor( + b.dataset.floor );
		} );
	}

	/* ------------------------------------------- the flats' own areas
	 * One badge per flat in the floor view, standing on the middle of its
	 * own plan. The scene owns WHERE: it projects the centre of each unit
	 * and says how far that flat has been furnished, and only speaks when
	 * one of the two has changed - a drag moves the plan sixty times a
	 * second and this is eight DOM writes every time it does.
	 *
	 * A badge names its flat's own total area when the scene says which flat
	 * it stands on (`n` / `poly`); the old scene does not, and every unit in
	 * its row is the modelled one, so there the badge is the show flat's. */
	const badgeBox = $( '#planbadges' );
	const badges = [];
	/* ...and the real building's: a whole level is up to 23 flats on one
	 * plate, so each badge carries the flat's own NUMBER beside its area and
	 * is drawn compact (`data-lv`). An office carries its number and the
	 * area the scene read off the plan; a flat the inventory does not know
	 * shows the scene's area rather than the show flat's. */
	const entBox = $( '#planents' );
	const ents = [];
	/* Below the desk the plate is 330 px across and its flats 24 px apart,
	 * and a badge is wider than that as soon as its number has three figures
	 * or an "-a" on it: 110-a lay on 110, 152-a under 152. The scene says
	 * where each flat's middle is; here the badges ON ONE LINE are slid along
	 * it until they stand side by side - into the stair cores, which carry no
	 * badge - and never more than `REACH` px from the flat they name. Pushed
	 * by exactly as much as they overlap, so nothing jumps as the plan moves.
	 * The desk's layout is not touched: this runs under 1100 px only. */
	const tightMq = matchMedia( '(max-width:1099px)' );
	const REACH = 15;
	const spread = ( its ) => {
		const lo = 16, hi = innerWidth - 16;
		for ( const a of its ) a.x0 = a.x;
		for ( let pass = 0; pass < 8; pass ++ ) {
			let moved = false;
			for ( let i = 0; i < its.length; i ++ ) for ( let j = i + 1; j < its.length; j ++ ) {
				const a = its[ i ], b = its[ j ];
				if ( Math.abs( a.y - b.y ) > ( a.h + b.h ) / 2 - 5 ) continue;      // not on one line
				const need = ( a.w + b.w ) / 2 + 1 - Math.abs( a.x - b.x );
				if ( need <= 0.25 ) continue;
				const s = a.x0 <= b.x0 ? 1 : - 1;
				a.x -= s * need / 2; b.x += s * need / 2;
				moved = true;
			}
			for ( const a of its ) {
				a.x = Math.max( a.x0 - REACH, Math.min( a.x0 + REACH, a.x ) );
				// ...and not into the gutter, if the flat itself is on the glass
				if ( a.x0 > lo && a.x0 < hi && a.w < hi - lo ) a.x = Math.max( lo + a.w / 2, Math.min( hi - a.w / 2, a.x ) );
			}
			if ( ! moved ) break;
		}
	};
	addEventListener( 'lp:planbadge', ( e ) => {
		const list = e.detail.badges || [];
		const lv = !! e.detail.level;
		/* The scene speaks in the window's pixels and these boxes are laid
		 * over the hero, which scrolls: the same point, from the hero's corner. */
		const O = heroAt();
		while ( badges.length < list.length ) {
			const b = el( 'div', 'pbadge' );
			b.innerHTML = `<span class="pb"><em></em><b></b><i>m<sup>2</sup></i></span>`;
			badgeBox.append( b );
			badges.push( b );
		}
		const tight = lv && tightMq.matches, row = [];
		for ( let i = 0; i < badges.length; i ++ ) {
			const p = list[ i ];
			const b = badges[ i ];
			if ( p ) {
				const f = SCENE.flatOf( p );
				/* A sold flat's badge says so in place of its area: it is the
				 * answer to a click that opens nothing. */
				const gone = !! f && f.status === 'sold';
				const v = gone ? t( 'Sold' ) : f ? m2( f.areaTotal ) : p.area != null ? m2( p.area ) : String( SCENE.showFlat().areaTotal );
				b.toggleAttribute( 'data-sold', gone );
				b.toggleAttribute( 'data-free', !! f && f.status === 'available' );
				const bb = b.querySelector( 'b' );
				if ( bb.textContent !== v ) bb.textContent = v;
				const no = p.n != null ? String( p.n ) : p.office != null ? t( 'Office' ) + ' ' + p.office : '';
				const em = b.querySelector( 'em' );
				if ( em.textContent !== no ) em.textContent = no;
				b.toggleAttribute( 'data-lv', lv );
			}
			/* Off the floor view altogether: taken out of the layout, not
			 * faded - there is no plan left under them to step off. */
			if ( ! p ) { b.hidden = true; continue; }
			b.hidden = false;
			/* The position is written here and the fade is CSS's, which is
			 * why they sit on two elements: this one is rewritten on every
			 * frame of a drag and must not be eased. */
			b.toggleAttribute( 'data-off', ! p.on );
			if ( tight ) {
				/* a badge's size is read once for each thing it says, not on
				 * every frame of a drag */
				const key = b.textContent + ( b.hasAttribute( 'data-sold' ) ? '|s' : '|f' );
				if ( b._key !== key || ! b._w ) { const pb = b.firstChild; b._key = key; b._w = pb.offsetWidth; b._h = pb.offsetHeight; }
				row.push( { b, x: p.x - O.left, y: p.y - O.top, w: b._w || 26, h: b._h || 20 } );
				continue;
			}
			b.style.transform = `translate3d(${ p.x - O.left }px, ${ p.y - O.top }px, 0) translate(-50%, -50%)`;
		}
		if ( tight ) {
			spread( row );
			for ( const a of row ) a.b.style.transform = `translate3d(${ a.x }px, ${ a.y }px, 0) translate(-50%, -50%)`;
		}
		/* The three entrances, named at their cores: C1 is entrance 1. */
		const el2 = e.detail.entrances || [];
		if ( entBox ) {
			while ( ents.length < el2.length ) {
				const b = el( 'button', 'pent' );
				b.type = 'button';
				/* ...and each one is a way in: the visitor is walked up to
				 * that entrance's street door. */
				b.addEventListener( 'click', () => { if ( b.dataset.k ) SCENE.walkIn( b.dataset.k ); } );
				entBox.append( b );
				ents.push( b );
			}
			ents.forEach( ( b, i ) => {
				const p = el2[ i ];
				if ( ! p ) { b.hidden = true; return; }
				b.hidden = false;
				const txt = t( 'Entrance' ) + ' ' + p.k;
				if ( b.textContent !== txt ) b.textContent = txt;
				b.dataset.k = p.k;
				b.title = t( 'Walk in' );
				b.style.transform = `translate3d(${ p.x - O.left }px, ${ p.y - O.top }px, 0) translate(-50%, -50%)`;
				b.toggleAttribute( 'data-off', ! p.on );
			} );
		}
	} );

	/* ------------------------------------------------ the rooms in it
	 * The fourth step. Every room of the open flat carries a dot; the dot
	 * names its room under the pointer and walks the camera into it when
	 * it is clicked. The scene projects them and says what they are
	 * called - it owns the plan - and this draws them, which is what lets
	 * them be hovered, tabbed to and clicked like anything else on the
	 * page. They are REUSED, not rebuilt: a drag of the plan rewrites
	 * eight transforms a frame and a rebuild would throw away the hover
	 * the pointer is sitting on.
	 *
	 * The name is a plain string from the scene and goes in as text, not
	 * as markup: the room table lives in app.js and nothing on this side
	 * should be able to turn it into HTML. */
	/* A TAP ON THE DRAWING IS THE DRAWING'S. The scene listens for pointer
	 * events, which a phone's browser does not count as something to tap -
	 * so a finger that came down on a flat a few pixels from a door chip or
	 * a room dot was handed to that button instead (the browser snaps a touch
	 * to the nearest thing that takes a click), and the visitor was walked in
	 * at an entrance. With a click listener of its own the canvas's box is a
	 * target like any other, and a touch that lands on it stays on it. The
	 * listener does nothing; it only has to be there. */
	const frame = $( '#frame' );
	if ( frame ) frame.addEventListener( 'click', () => {} );
	/* ...and the click that FOLLOWS a touch on the drawing is the drawing's
	 * too. The scene acts on the finger's lift - opens the flat - and the page
	 * lays the flat's card, its way back and its room dots out at once; the
	 * browser's click for that same touch comes a moment later, at the same
	 * point, and pressed whatever had just been put there. A click that lands
	 * OFF the canvas, on the spot and within moments of a touch that ended ON
	 * it, belongs to nothing the visitor saw, and goes no further. */
	let upAt = 0, upX = 0, upY = 0;
	if ( frame ) {
		addEventListener( 'pointerup', ( e ) => {
			if ( e.pointerType !== 'touch' || ! frame.contains( e.target ) ) return;
			upAt = performance.now(); upX = e.clientX; upY = e.clientY;
		}, true );
		addEventListener( 'click', ( e ) => {
			if ( ! upAt || performance.now() - upAt > 700 ) return;
			if ( frame.contains( e.target ) || Math.hypot( e.clientX - upX, e.clientY - upY ) > 30 ) return;
			upAt = 0;
			e.preventDefault(); e.stopPropagation();
		}, true );
	}

	const dotBox = $( '#roomdots' );
	const dots = [];
	/* A touch opens the flat on its `pointerup`, the dots are placed at once,
	 * and the browser's `click` for that same touch arrives 70-80 ms later on
	 * the same point - which by then may be a dot. The visitor was walked into
	 * a room past the flat's card, its price and its Reserve. So a dot takes
	 * no click for the first moments it is up. */
	let dotsSince = 0;
	addEventListener( 'lp:roomdot', ( e ) => {
		const list = e.detail.dots || [];
		if ( dotBox.hidden && list.length ) {
			dotsSince = performance.now();
			dotBox.dataset.fresh = '1';                 // site.css: no dot under a finger yet
			setTimeout( () => { if ( performance.now() - dotsSince >= 590 ) delete dotBox.dataset.fresh; }, 600 );
		}
		dotBox.hidden = ! list.length;
		while ( dots.length < list.length ) {
			const i = dots.length;
			const b = el( 'button', 'rdot' );
			b.type = 'button';
			b.append( el( 'i' ), el( 'span' ) );
			b.addEventListener( 'click', () => {
				if ( performance.now() - dotsSince < 600 ) return;
				if ( window.LP && window.LP.roomTo ) window.LP.roomTo( i );
			} );
			dotBox.append( b );
			dots.push( b );
		}
		const O = heroAt();
		for ( let i = 0; i < dots.length; i ++ ) {
			const p = list[ i ], b = dots[ i ];
			if ( ! p ) { b.hidden = true; continue; }
			b.hidden = false;
			const lab = b.lastChild;
			const nm = ( lang() === 'ka' && p.ka ) ? p.ka : t( p.name );
			if ( lab.textContent !== nm ) {
				lab.textContent = nm;
				b.setAttribute( 'aria-label', t( 'Look inside the ' ) + nm.toLowerCase() );
			}
			/* Written straight on, never eased: this is rewritten on every
			 * frame of a drag and a transition here would lag the plan by
			 * a fifth of a second. The fade is on `opacity`, which is the
			 * only thing that changes in steps. */
			/* No -50% here: the button is a point and the dot and the name
			 * are hung off it, so a name opening does not shift the dot it
			 * belongs to. */
			b.style.transform = `translate3d(${ p.x - O.left }px, ${ p.y - O.top }px, 0)`;
			b.toggleAttribute( 'data-off', ! p.on );
			/* A name opens to the right of its dot, and off the right-hand
			 * third of the window it opens to the left instead - a flat is
			 * framed against the card on the left, so its party end is
			 * always near the edge of the glass and "Bedroom balcony" is
			 * wider than what is left of it. */
			b.toggleAttribute( 'data-flip', p.x > innerWidth * 0.62 );
		}
	} );

	/* ...and the bar that takes the plan's place once the camera is inside
	 * one of them: which room this is, the two either side of it, and the
	 * way back out to the flat. */
	const roomBar = $( '#roombar' );
	/* The keys, over the bar, the FIRST time a visitor is stood in a room
	 * and not again. Walking is the one thing about being in there that
	 * nothing on the screen can show, so it has to be said; saying it over
	 * every room would be a caption on a photograph of a living room. It
	 * fades itself out and is then taken out of the layout, so a dragged
	 * look never catches it. */
	const roomHint = $( '#roomhint' );
	let hintSaid = false, hintTimers = [];
	const hintOff = () => {
		hintTimers.forEach( clearTimeout );
		hintTimers = [];
		roomHint.hidden = true;
		roomHint.classList.remove( 'gone' );
	};
	/* Neither comes up until the dive in has landed and the visitor is still
	 * in the room view. A room is walked now: the scene hands over to the
	 * walk as the camera arrives (1.4 s) and both are put away for its HUD -
	 * shown at once, they came up over the flight and blinked out at the end
	 * of it, every time. They are for the room that is NOT walked yet (its
	 * furniture still on the way), and that one is still there after BAR_WAIT. */
	const BAR_WAIT = 2000;
	let barTimer = 0;
	const barUp = () => {
		barTimer = 0;
		if ( document.body.classList.contains( 'walkview' ) ) return;
		roomBar.hidden = false;
		if ( hintSaid ) return;
		hintSaid = true;
		roomHint.hidden = false;
		roomHint.classList.remove( 'gone' );
		hintTimers.push( setTimeout( () => roomHint.classList.add( 'gone' ), 6500 ) );
		hintTimers.push( setTimeout( hintOff, 7600 ) );
	};
	addEventListener( 'lp:room', ( e ) => {
		const { room, name } = e.detail;
		const on = room >= 0;
		document.body.classList.toggle( 'roomview', on );
		if ( on ) $( '#room-name' ).textContent = ( lang() === 'ka' && e.detail.ka ) ? e.detail.ka : t( name || '' );
		if ( on ) { if ( roomBar.hidden && ! barTimer ) barTimer = setTimeout( barUp, BAR_WAIT ); return; }
		clearTimeout( barTimer );
		barTimer = 0;
		roomBar.hidden = true;
		hintOff();
	} );
	$( '#room-prev' ).addEventListener( 'click',
		() => window.LP && window.LP.roomBy && window.LP.roomBy( - 1 ) );
	$( '#room-next' ).addEventListener( 'click',
		() => window.LP && window.LP.roomBy && window.LP.roomBy( 1 ) );
	$( '#room-out' ).addEventListener( 'click',
		() => window.LP && window.LP.roomTo && window.LP.roomTo( null ) );

	/* ------------------------------------------------- on foot
	 * The scene says where the visitor is standing (`lp:walk`): the storey,
	 * the flat or office, the room - in Georgian off the plan's own room
	 * table - and, in a lift, the stops it offers. The page writes it, draws
	 * the stops as buttons, and hands the scene a canvas for the minimap. */
	/* A phone or a tablet (an iPad says it is a Mac, but a Mac has no touch
	 * points): no keys and no mouse, so the walk gets two thumb sticks and
	 * its hint says so. */
	const HANDHELD = /Android|iPhone|iPad|iPod/i.test( navigator.userAgent )
		|| ( /Macintosh/.test( navigator.userAgent ) && navigator.maxTouchPoints > 1 )
		|| new URLSearchParams( location.search ).get( 'pads' ) === '1';
	document.documentElement.classList.toggle( 'touch', HANDHELD );
	if ( HANDHELD ) { $( '#walkhint' ).remove(); $( '#walkhint-touch' ).id = 'walkhint'; }
	const wh = $( '#walkhud' ), whHint = $( '#walkhint' );
	const pads = $( '#walkpads' );
	/* One stick: the knob follows the thumb to the rim and no further, the
	 * scene is told where it is (-1..1, right and up positive), and a thumb
	 * lifted - or lost: a call coming in, the page hidden - is a stick let
	 * go, so the walk never carries on by itself. */
	function stick( pad, say ) {
		const knob = $( 'i', pad );
		let id = null;
		const put = ( x, y ) => { knob.style.transform = `translate(${ x * R() }px,${ - y * R() }px)`; say( x, y ); };
		const R = () => ( pad.clientWidth - knob.offsetWidth ) / 2 + 8;
		const at = ( e ) => {
			const b = pad.getBoundingClientRect();
			let x = ( e.clientX - b.left - b.width / 2 ) / R(), y = - ( e.clientY - b.top - b.height / 2 ) / R();
			const m = Math.hypot( x, y );
			if ( m > 1 ) { x /= m; y /= m; }
			put( x, y );
		};
		const drop = ( e ) => {
			if ( e && e.pointerId !== id ) return;
			id = null;
			pad.classList.remove( 'held' );
			put( 0, 0 );
		};
		pad.addEventListener( 'pointerdown', ( e ) => {
			/* A ring is one thumb wide, so a new touch on it is THE touch:
			 * if the last one's lift never arrived (a phone drops it now
			 * and then) the stick used to stay taken and ignore this one. */
			id = e.pointerId;
			try { pad.setPointerCapture( id ); } catch ( err ) { /* the pointer is already gone */ }
			pad.classList.add( 'held' );
			e.preventDefault();
			at( e );
		} );
		pad.addEventListener( 'pointermove', ( e ) => { if ( e.pointerId === id ) at( e ); } );
		pad.addEventListener( 'pointerup', drop );
		pad.addEventListener( 'pointercancel', drop );
		pad.addEventListener( 'lostpointercapture', drop );
		/* ...and the touch events say for certain when no thumb is left on
		 * the ring, whatever became of the pointer's own lift. */
		const gone = ( e ) => { if ( id !== null && ! e.targetTouches.length ) drop(); };
		pad.addEventListener( 'touchend', gone );
		pad.addEventListener( 'touchcancel', gone );
		pad.addEventListener( 'contextmenu', ( e ) => e.preventDefault() );
		return () => { if ( id !== null ) drop(); };
	}
	const lpCall = ( f, x, y ) => { const lp = window.LP; if ( lp && typeof lp[ f ] === 'function' ) lp[ f ]( x, y ); };
	const padDrops = HANDHELD ? [ stick( $( '#wpad-move' ), ( x, y ) => lpCall( 'walkStick', x, y ) ),
		stick( $( '#wpad-look' ), ( x, y ) => lpCall( 'walkTurn', x, y ) ) ] : [];
	/* ...and the hero's, on a phone: it slides the picture and lets go back
	 * to the middle (app.js `heroNudge`). */
	if ( $( '#heropad' ) ) padDrops.push( stick( $( '#heropad' ), ( x, y ) => lpCall( 'heroNudge', x, y ) ) );
	const padsDrop = () => { for ( const d of padDrops ) d(); };
	addEventListener( 'blur', padsDrop );
	document.addEventListener( 'visibilitychange', () => { if ( document.hidden ) padsDrop(); } );
	const whStops = $( '#wh-stops' ), whLift = $( '#wh-lift' );
	let whHinted = false, whStopsKey = '';
	const levelName = ( d ) => d.level === 'L00' ? t( 'Ground floor' )
		: d.level === 'L01' ? t( 'Offices' )
		: d.level === 'ROOF' ? t( 'Roof' )
		: d.floor ? tf( 'Floor {n} of {all}', { n: d.floor, all: d.floors || FLOORS } ) : d.level;
	const stopName = ( lv ) => lv === 'L00' ? t( 'Ground' ) : lv === 'L01' ? t( 'Offices' )
		: /^L\d\d$/.test( lv ) ? String( + lv.slice( 1 ) - 1 ) : lv;
	const SURF = { corridor: 'Corridor', hall: 'Entrance hall', stair: 'Stairs', half_landing: 'Stairs',
		lift: 'Lift', sill: 'Lift', terrace: 'Terrace', commercial: 'Commercial floor', street: 'Street',
		head: 'Stair head', door: 'Doorway', flat: 'Flat', loggia: 'Loggia' };
	let walkSaid = null;
	function walkHud( d ) {
		walkSaid = d;
		document.body.classList.toggle( 'walking', !! d.on );
		wh.hidden = ! d.on;
		if ( HANDHELD ) {
			if ( pads.hidden === !! d.on ) { pads.hidden = ! d.on; padsDrop(); }
			if ( window.LP && 'walkPads' in window.LP ) window.LP.walkPads = true;
		}
		if ( ! d.on ) { whHint.hidden = true; return; }
		$( '#wh-level' ).textContent = levelName( d );
		$( '#wh-flat' ).textContent = d.flat != null ? tf( 'Flat {n}', { n: d.flat } )
			: d.office != null ? tf( 'Office {n}', { n: d.office } ) : '';
		const r = d.room;
		$( '#wh-room' ).textContent = r ? ( ( lang() === 'ka' && r.ka ) ? r.ka : t( r.name || 'Room' ) )
			: t( SURF[ d.surface ] || '' );
		wh.toggleAttribute( 'data-wait', !! d.waiting );
		// a car: its stops, the one it is at greyed, and where it is going
		const L = d.lift;
		whLift.hidden = ! L;
		if ( L ) {
			const key = L.id + '|' + L.stops.join( ',' ) + '|' + L.at + '|' + L.to + '|' + L.riding + '|' + lang();
			if ( key !== whStopsKey ) {
				whStopsKey = key;
				whStops.innerHTML = '';
				for ( const lv of L.stops.slice().reverse() ) {
					const b = el( 'button', 'wstop' );
					b.type = 'button';
					b.textContent = stopName( lv );
					b.setAttribute( 'aria-label', lv === 'L00' ? t( 'Ground floor' ) : lv === 'L01' ? t( 'Offices' )
						: tf( 'Floor {n}', { n: + lv.slice( 1 ) - 1 } ) );
					b.disabled = L.riding || lv === L.at;
					if ( lv === L.to && L.riding ) b.setAttribute( 'data-to', '' );
					if ( lv === L.at && ! L.riding ) b.setAttribute( 'data-at', '' );
					b.addEventListener( 'click', () => { if ( window.LP && window.LP.liftGo ) window.LP.liftGo( lv ); } );
					whStops.append( b );
				}
			}
		} else whStopsKey = '';
		if ( ! whHinted ) {
			whHinted = true;
			whHint.hidden = false;
			setTimeout( () => whHint.classList.add( 'gone' ), 7000 );
			setTimeout( () => { whHint.hidden = true; whHint.classList.remove( 'gone' ); }, 8100 );
		}
	}
	addEventListener( 'lp:walk', ( e ) => walkHud( e.detail || { on: false } ) );
	// the language can change under a walk: say it again in the new one
	addEventListener( 'lp:lang', () => { if ( walkSaid ) { whStopsKey = ''; walkHud( walkSaid ); } } );
	$( '#wh-out' ).addEventListener( 'click', () => window.LP && window.LP.walkExit && window.LP.walkExit() );
	addEventListener( 'lp:ready', () => { if ( window.LP && 'walkMap' in window.LP ) window.LP.walkMap = $( '#wh-map' ); } );
	addEventListener( 'keydown', ( e ) => {
		if ( e.key !== 'Escape' || ! document.body.classList.contains( 'walking' ) || ! window.LP || ! window.LP.walkExit ) return;
		/* One step out - to the flat the visitor was standing in - and no
		 * further: the open flat's own Escape (below) must not also take it. */
		e.stopImmediatePropagation();
		window.LP.walkExit();
	} );
	/* The three entrances (and the terrace stair) on the hero. Delegated: the
	 * language switch rewrites the line they stand in (i18n works on whole
	 * elements), and listeners on the old links would go with them. */
	document.addEventListener( 'click', ( e ) => {
		const b = e.target.closest && e.target.closest( '[data-walkin]' );
		if ( ! b ) return;
		e.preventDefault();
		toHero();
		SCENE.walkIn( b.dataset.walkin );
	} );

	/* ------------------------------------------------- the open flat
	 * The third step. A click on the floor view opens the flat it lands
	 * on: the scene comes down onto that one unit with its furniture
	 * pinned up, and the left column stops offering the storey's four
	 * types and starts answering for the one flat that was chosen. The
	 * two are the same column on purpose - the plate fills the display
	 * here, and a panel beside the cards would be two panels over flats
	 * somebody might be looking at.
	 *
	 * The scene says only WHICH of the eight drawn units it is; which
	 * flat in the inventory that is, and everything printed about it, is
	 * the page's (`SCENE.flatOf`). It is answered synchronously, before the
	 * dolly is built, so the shot flies to the window the new card will
	 * leave rather than to the one the cards were leaving. */
	addEventListener( 'lp:planfocus', ( e ) => {
		const floor = SCENE.floorOf( e.detail );
		const f = SCENE.flatOf( e.detail );
		document.body.classList.toggle( 'flatview', !! f );
		if ( f ) fillFlatPanel( f );
		else if ( document.body.classList.contains( 'floorview' ) ) fillTypeRail( floor );
		/* The name on the building's corner is the FLOOR VIEW's and only
		 * that view's. It used to be rewritten to `Flat 62` here; inside
		 * the flat it was a title over the picture saying what the card
		 * beside it already says twice, so `tellInset` takes it off
		 * instead and the text never changes. */
		/* The column has changed width and the line its contents start on
		 * has moved, and both are numbers the shot is framed to. */
		tellInset( document.body.classList.contains( 'floorview' ) );
	} );

	/* The way out that needs no aim. Clicking off the plan closes the flat
	 * too - that is the scene's own click - but a visitor reading the card
	 * has their hand nowhere near the drawing. */
	addEventListener( 'keydown', ( e ) => {
		if ( e.key !== 'Escape' || ! document.body.classList.contains( 'flatview' ) ) return;
		if ( ! window.LP ) return;
		/* One step at a time, outermost last: from inside a room Escape
		 * means "out of this room", and only from the flat itself does it
		 * mean "out of this flat". */
		if ( window.LP.room >= 0 ) return window.LP.roomTo( null );
		if ( window.LP.planFocusTo ) window.LP.planFocusTo( null );
	} );

	/* Entering the flat shuts every storey at once without announcing it
	 * (`floorReset` in app.js), so the card has to be told by the scene
	 * switch instead - otherwise it hangs over the tour naming a floor
	 * nobody is hovering. */
	addEventListener( 'lp:scene', hide );
	addEventListener( 'blur', hide );
}

/* How much of the window's left edge the page is standing on, so the scene can
 * frame the storey in what is left: the block then starts where the cards end
 * instead of lying under them. Measured off the rail itself rather than
 * computed from the CSS, so one number cannot drift from the other.
 *
 * Zero below the rail's breakpoint - there the cards are a full-width block
 * over the top of the plate, not a column beside it, and insetting the camera
 * would leave the storey a sliver down one side. */
const RAIL_BP = 760;             // matches the media query in site.css
function tellInset( on ) {
	if ( ! window.LP || ! window.LP.setInset ) return;
	const rail = $( '#typerail' );
	const wide = innerWidth > RAIL_BP;
	const shut = document.body.classList.contains( 'flatview' );
	/* The gutter between the cards and the block. 18 px put the building
	 * right up against the cards - "its to near to cards now" - so it is a
	 * share of the window now rather than a hairline, and grows with it.
	 *
	 * A THIRD of it with one flat open. That gutter is there to keep the
	 * storey off four cards it would otherwise crowd; with one flat in the
	 * window it is just glass nobody is using, and the whole point of the
	 * third step is to be close. */
	let gutter = Math.round( Math.min( 130, Math.max( 48, innerWidth * 0.06 ) ) );
	if ( shut ) gutter = Math.max( 26, Math.round( gutter / 3 ) );
	const left = rail ? Math.round( rail.getBoundingClientRect().right ) + gutter : 0;
	window.LP.setInset( on && wide ? left : 0 );
	/* Every line below is measured from the CANVAS's top, not the window's:
	 * the canvas scrolls with the page, so the two only agree at the top. */
	const stage = $( '#stage' ).getBoundingClientRect();
	/* ...and the line the cards start on, which the scene lays the top edge
	 * of the storey against. The FIRST CARD, not the rail: the rail's own
	 * line of counts is type over the clear strip above the plan, and lining
	 * the plate up with it would put the plate back under the type.
	 * Measured, again, rather than added up from the CSS. */
	const card = rail && rail.querySelector( '.tcard, .fpanel' );
	if ( window.LP.setTop ) {
		let top = 0;
		if ( on && card && wide ) top = Math.round( card.getBoundingClientRect().top - stage.top );
		/* Narrow, with a flat open, the line is the panel's BOTTOM instead.
		 * Here the panel lies across the window rather than beside it, and
		 * one flat's card is tall enough to cover the whole of a shot that
		 * has nowhere else to go - so the flat opens UNDER it. The storey's
		 * own view still gives 0 on this layout: its cards are short, the
		 * plate is the size of the window, and standing the plate under
		 * them would leave a sliver. */
		window.LP.setTop( top );
	}
	/* ...and how much of the FOOT, which only the open flat is framed
	 * against. On the narrow layout its card is docked to the bottom of
	 * the window - a column beside the flat is not a layout a phone has -
	 * so what the scene needs there is where the page BEGINS coming up
	 * from the foot. Zero on every wide layout: there the card is a column
	 * and the foot is clear. */
	if ( window.LP.setFoot ) {
		const head = rail && rail.querySelector( '.thead' );
		window.LP.setFoot( on && shut && ! wide && head
			? Math.max( 0, Math.round( stage.bottom - head.getBoundingClientRect().top ) + 10 )
			: 0 );
	}
	/* ...and on the narrow layout, the storey: the strip left clear between
	 * the header and the cards at the foot, which the plate is centred in. */
	if ( window.LP.setBand ) {
		const head = rail && rail.querySelector( '.thead' ), bar = $( '#head' );
		if ( on && ! wide && ! shut && head )
			window.LP.setBand( Math.max( 0, Math.round( bar.getBoundingClientRect().bottom - stage.top ) ),
				Math.max( 0, Math.round( stage.bottom - head.getBoundingClientRect().top ) ) );
		else window.LP.setBand( 0, 0 );
	}
	// ...and not with a flat open: see `lp:planfocus`
	placeFloorLabel( on && wide && card && ! shut, left, rail );
	// after the label: the arrows go on the line it was just put on
	placePager( rail );
}

/* The view's name, written on the TOP CORNER OF THE BUILDING.
 *
 * `left` is the plate's own left edge - the same number the scene is framed
 * to, so the label cannot drift off the corner it names - and the line is
 * the one the storey's counts are on, over the cards. One line of small
 * caps across the two: the counts over the cards they count, the view's name
 * over the building. Hidden on the narrow layout, where the cards lie across
 * the top of the plate and there is no corner to write on - and hidden with
 * a flat open, where the picture is one flat and the card names it. */
function placeFloorLabel( show, left, rail ) {
	const lab = $( '#floorlabel' );
	if ( ! lab ) return;
	lab.hidden = ! show;
	if ( ! show ) return;
	const head = rail.querySelector( '.thead' );
	lab.style.left = left + 'px';
	lab.style.top = Math.round( head.getBoundingClientRect().top - $( '#hero' ).getBoundingClientRect().top ) + 'px';
}

/* ...and the two arrows on the OTHER END of that same line, hard against the
 * page's right gutter - which is the header's gutter too, so they come down
 * directly under its button. The line is the counts' line again, read off
 * the rail rather than added up from the CSS, and the buttons are CENTRED on
 * it: they are twice the height of the small caps, and hung off the top of
 * the line they read as a second row rather than the end of this one.
 *
 * Off the screen there is nothing to measure and nothing to place - the view
 * may have gone, or the storey may fit the window whole and the arrows be
 * hidden - and `lp:plan` places them again the moment they come back. The
 * narrow layout has no rail line to use and keeps the CSS fallback, under
 * the header. */
function placePager( rail ) {
	const pg = $( '#planpager' );
	if ( ! pg || ! pg.offsetHeight ) return;
	const head = rail && rail.querySelector( '.thead' );
	if ( ! head || ! $( '#floorlabel' ) || $( '#floorlabel' ).hidden ) {
		pg.style.top = '';
		return;
	}
	const r = head.getBoundingClientRect();
	pg.style.top = Math.round( r.top - $( '#hero' ).getBoundingClientRect().top + r.height / 2 - pg.offsetHeight / 2 ) + 'px';
}

/* ------------------------------------------------------------ the type rail
 * The four plans, down the left of the floor view. The scene has just put the
 * camera over one storey; this says what is standing on it, type by type, and
 * a card jumps to that type in the flat picker below.
 *
 * The counts are the STOREY's, not the building's: a card over floor 6 that
 * quotes how many of a type are left in the whole block is answering a
 * question nobody asked. The price is that storey's cheapest, for the same
 * reason - prices climb with the floor. A type with nothing left on this
 * storey still shows, greyed, or the rail would change shape floor to floor
 * and stop reading as the building's four plans. */
/* A flat card's block line - or, with the owner's switch off (content.js
 * SHOW_BLOCKS), its entrance alone. */
const blockRow = ( f ) => SHOW_BLOCKS
	? `<dt>${ t( 'Block' ) }</dt><dd>${ tf( 'Block {b} · entrance {e}', { b: f.block, e: f.entrance } ) }</dd>`
	: `<dt>${ t( 'Entrance' ) }</dt><dd>${ String( f.entrance ) }</dd>`;

function fillTypeRail( floor ) {
	const rail = $( '#typerail' );
	const on = floor ? FLATS.filter( f => f.floor === floor ) : [];
	/* The storey's counts, on the cards they count. The view's own name is
	 * not here: it is written on the top corner of the building instead
	 * (`#floorlabel`, placed in `tellInset`), on the same line as this one.
	 * The rail's top margin is what stands the cards down off the header, so
	 * the two labels share a line a good way down the window rather than
	 * both crowding the header. */
	const head = el( 'div', 'thead',
		`<a class="stepback" href="#top">${ t( '← Back to the street' ) }</a>`
		+ `<span><b>${ floor ? tf( 'Floor {n} of {all}', { n: floor, all: FLOORS } ) : t( 'Floor' ) }</b> · ${ tf( '{n} flats', { n: on.length } ) }</span>`
		/* what the plan's colours mean, said once, beside its counts */
		+ ( floor ? `<span class="plegend"><i class="free"></i>${ tf( 'Free: {n}', { n: on.filter( f => f.status === 'available' ).length } ) }`
			+ `<i class="gone"></i>${ tf( 'Sold: {n}', { n: on.filter( f => f.status !== 'available' ).length } ) }</span>` : '' )
		/* ...and the storeys over and under this one, a click away: going
		 * back to the street to aim at the next band was the only way. */
		+ ( floor ? `<span class="fstep">`
			+ `<button type="button" data-to="${ floor - 1 }"${ floor > 1 ? '' : ' disabled' } aria-label="${ t( 'The floor below' ) }"><svg width="13" height="13" aria-hidden="true"><use href="#i-chev"/></svg>${ floor > 1 ? t( 'Floor' ) + ' ' + ( floor - 1 ) : '' }</button>`
			+ `<button type="button" data-to="${ floor + 1 }"${ floor < FLOORS ? '' : ' disabled' } aria-label="${ t( 'The floor above' ) }"><svg width="13" height="13" aria-hidden="true"><use href="#i-chev"/></svg>${ floor < FLOORS ? t( 'Floor' ) + ' ' + ( floor + 1 ) : '' }</button>`
			+ `</span>` : '' ) );
	$( '.stepback', head ).addEventListener( 'click', ( e ) => {
		e.preventDefault();
		if ( window.LP ) window.LP.setScene( 1 );
	} );
	for ( const b of head.querySelectorAll( '.fstep button' ) ) b.addEventListener( 'click', () => {
		if ( b.disabled || b.hasAttribute( 'data-busy' ) ) return;
		// the storey is a download the first time: the button says it is coming
		b.setAttribute( 'data-busy', '' );
		setTimeout( () => b.removeAttribute( 'data-busy' ), 8000 );
		SCENE.openFloor( + b.dataset.to );
	} );
	rail.replaceChildren( head );
	for ( const ty of TYPES ) {
		const mine = on.filter( f => f.type === ty.key );
		if ( ! mine.length ) continue;
		const free = mine.filter( f => f.status === 'available' );
		const lo = Math.min( ...mine.map( f => f.areaTotal ) ), hi = Math.max( ...mine.map( f => f.areaTotal ) );
		const area = lo !== hi ? `${ lo }–${ hi } m²` : `${ lo } m²`;
		const card = el( 'button', 'tcard',
			`<img alt="" decoding="sync" src="${ val( ty.plan ) }"${ isPh( ty.plan ) ? ' data-ph="1"' : '' }>`
			+ `<span><span class="n">${ t( ty.label ) }</span>`
			+ `<span class="m">${ area } · ${ tf( '{n} on this floor', { n: mine.length } ) }</span>`
			+ `<span class="p" data-ph="1">${ free.length
				? tf( 'from {price} · {n} free', { price: money( Math.min( ...free.map( f => f.price ) ) ), n: free.length } )
				: `<span class="gone">${ t( 'none left on this floor' ) }</span>` }</span></span>` );
		card.type = 'button';
		card.addEventListener( 'click', () => showType( ty, floor ) );
		rail.append( card );
	}
}

/* --------------------------------------------------------- the open flat
 * Which flat the scene has opened is `SCENE.flatOf` - by the flat's own
 * number, which the old "unit 0..7 of the modelled row" never was. */

/* The chosen flat's own card, in the column the four type cards were in.
 *
 * Everything a storey's card could not say: the number, the status, the
 * price for this flat rather than its type's cheapest, and the two things
 * to do about it. The head line above it keeps the shape the storey's
 * counts had - the scene lays the plate's top edge on the line below it,
 * so a different head would move the building. */
function fillFlatPanel( f ) {
	const rail = $( '#typerail' );
	const st = t( { available: 'Available', reserved: 'Reserved', sold: 'Sold' }[ f.status ] );
	/* The flat's own number - the architect's - not its place in a count. */
	const on = FLATS.filter( x => x.floor === f.floor ).length;
	const head = el( 'div', 'thead',
		`<a class="stepback" href="#top">${ t( '← The whole floor' ) }</a>`
		+ `<span><b>${ tf( 'Floor {n} of {all}', { n: f.floor, all: FLOORS } ) }</b> · ${ tf( 'flat {n}', { n: f.n } ) } · ${ tf( '{n} on this floor', { n: on } ) }</span>` );
	$( '.stepback', head ).addEventListener( 'click', ( e ) => {
		e.preventDefault();
		if ( window.LP && window.LP.planFocusTo ) window.LP.planFocusTo( null );
	} );
	rail.replaceChildren( head );
	const panel = el( 'div', 'fpanel',
		`<div class="fphead">
			<img alt="" decoding="sync" src="${ val( f.plan ) }"${ isPh( f.plan ) ? ' data-ph="1"' : '' }>
			<div>
				<span class="st st-${ f.status }" data-ph="1">${ st }</span>
				<span class="n">${ tf( 'Flat {n}', { n: f.n } ) } · ${ t( f.label ) }</span>
				<span class="sub">${ aspectText( f ) }</span>
				<span class="ar">${ m2( f.areaTotal ) }<i>m²</i></span>
			</div>
		</div>
		<dl>
			<dt>${ t( 'Floor' ) }</dt><dd>${ tf( '{n} of {all}', { n: f.floor, all: FLOORS } ) }</dd>
			${ blockRow( f ) }
			<dt>${ t( 'Area' ) }</dt><dd>${ tf( '{inner} + {balcony} m²', { inner: m2( f.area.inner ), balcony: m2( f.area.balcony ) } ) }</dd>
			<dt>${ t( 'Aspect' ) }</dt><dd>${ aspectText( f ) }</dd>
			<dt>${ t( 'Condition' ) }</dt><dd${ isPh( SITE.condition ) ? ' data-ph="1"' : '' }>${ t( val( SITE.condition ) ) }</dd>
		</dl>
		<div class="fpprice" data-ph="1"><b>${ money( f.price ) }</b><span>${ money( f.price / f.areaTotal ) } / m²</span></div>
		<div class="fpact">
			<button class="btn btn--amber btn--sm" type="button" data-go="book">${ bookLabel( f ) }</button>
			${ SCENE.canWalk() ? `<button class="btn btn--ghost btn--sm" type="button" data-go="walk">${ t( 'Walk it' ) }</button>` : '' }
		</div>` );
	rail.append( panel );

	$( '[data-go="book"]', panel ).addEventListener( 'click', () => {
		bookFlat( f );
	} );
	// on foot, in at the flat's own front door
	const w = $( '[data-go="walk"]', panel );
	if ( w ) w.addEventListener( 'click', () => SCENE.walkFlat( f ) );
}

/* What a flat's own button offers: a free flat is reserved, a held one can
 * still be seen, and a sold one is a question about what is left. */
const bookLabel = ( f ) => t( f.status === 'sold' ? 'Ask what else is free'
	: f.status === 'available' ? 'Reserve' : 'Book a viewing' );

/* The request for THIS flat, asked for where the flat is: a dialog over
 * whatever the visitor was looking at, with the flat already written in it,
 * so all that is left to give is a name and a number. It goes where the
 * page's own form goes - the sales office's panel (api.js) - and thanks
 * nobody until it has been taken.
 *
 * A native <dialog>: the browser keeps the focus inside it and closes it on
 * Escape. While it is open no key reaches the page under it, which listens
 * for Escape (the flats popup) and for the walk's keys - stopped at the
 * window, because once the form has gone the focus is no longer inside. */
let RESERVE = null;
function bookFlat( f ) {
	if ( ! RESERVE ) {
		RESERVE = el( 'dialog' );
		RESERVE.id = 'reserve';
		/* ...where there is one. <dialog> is Safari 15.4: on iOS 15.0-15.3 the
		 * element is an unknown one with no `showModal`, and "Reserve" threw
		 * and opened nothing. There it is opened and closed by hand, laid over
		 * the page by site.css (`#reserve.nodlg`), and Escape closes it. */
		if ( typeof RESERVE.showModal !== 'function' ) {
			const d = RESERVE;
			d.classList.add( 'nodlg' );
			d.open = false;
			d.showModal = () => { d.open = true; d.setAttribute( 'open', '' ); };
			d.close = () => { d.open = false; d.removeAttribute( 'open' ); };
			// (and the key goes no further, as a real dialog's Escape does not)
			addEventListener( 'keydown', ( e ) => { if ( d.open && e.key === 'Escape' ) { d.close(); e.stopImmediatePropagation(); } }, true );
		}
		addEventListener( 'keydown', ( e ) => { if ( RESERVE.open ) e.stopImmediatePropagation(); }, true );
		RESERVE.addEventListener( 'click', ( e ) => {
			if ( e.target === RESERVE || e.target.closest( '.x' ) ) RESERVE.close();
		} );
		document.body.append( RESERVE );
	}
	const d = RESERVE, sold = f.status === 'sold';
	const line = tf( 'Flat {n} · {label} · {area} m² · {price}',
		{ n: f.n, label: t( f.label ), area: f.areaTotal, price: money( f.price ) } );
	d.innerHTML = `<button class="x" type="button" aria-label="${ t( 'Close' ) }">✕</button>
		<form class="lead-form" novalidate>
			<h3>${ sold ? t( 'Ask what else is free' ) : tf( 'Reserve flat {n}', { n: f.n } ) }</h3>
			<div class="f">
				<label>${ t( sold ? 'This flat is sold' : 'Flat' ) }</label>
				<div class="rflat${ sold ? ' gone' : '' }" data-ph="1">${ line }</div>
			</div>
			<div class="f">
				<label for="r-name">${ t( 'Name' ) }</label>
				<input id="r-name" name="name" autocomplete="name" placeholder="${ t( 'Your name' ) }" required>
				<div class="err" data-for="r-name"></div>
			</div>
			<div class="f">
				<label for="r-phone">${ t( 'Phone' ) }</label>
				<input id="r-phone" name="phone" type="tel" autocomplete="tel" placeholder="+995 5__ __ __ __" required>
				<div class="err" data-for="r-phone"></div>
			</div>
			<button class="btn btn--amber" type="submit">${ t( sold ? 'Send' : 'Reserve' ) }</button>
			<div class="err" data-for="r-send" role="alert"></div>
		</form>
		<div class="done">
			<div class="ok"><svg width="30" height="30"><use href="#i-check"/></svg></div>
			<h3>${ t( 'Thank you!' ) }</h3>
			<p>${ t( 'We\'ll call you within <span data-v="callbackMinutes">15</span> minutes.' ) }</p>
		</div>`;
	fill();
	const form = $( 'form', d ), send = $( 'button[type="submit"]', d );
	let busy = false;
	const bad = ( id, msg ) => {
		$( '#' + id ).setAttribute( 'aria-invalid', String( !! msg ) );
		$( `.err[data-for="${ id }"]`, d ).textContent = msg || '';
		return ! msg;
	};
	form.addEventListener( 'submit', ( e ) => {
		e.preventDefault();
		const name = $( '#r-name' ).value.trim();
		const phone = $( '#r-phone' ).value.trim();
		const okName = bad( 'r-name', name.length < 2 ? t( 'Please tell us your name.' ) : '' );
		const okPhone = bad( 'r-phone',
			phone.replace( /\D/g, '' ).length < 9 ? t( 'A phone number we can call back on.' ) : '' );
		if ( ! okName || ! okPhone || busy ) return;
		busy = true; send.disabled = true;
		$( '.err[data-for="r-send"]', d ).textContent = '';
		// a sold flat cannot be asked for, but the office should know which one was liked
		sendLead( { name, phone, lang: lang(), flat: sold ? null : f.n,
			note: 'Asked what is free; liked sold flat ' + f.n } ).then( () => {
			form.classList.add( 'off' );
			$( '.done', d ).classList.add( 'on' );
		} ).catch( () => {
			$( '.err[data-for="r-send"]', d ).textContent =
				tf( 'We could not send this. Please try again, or call {phone}.', { phone: val( SITE.phone ) } );
		} ).finally( () => { busy = false; send.disabled = false; } );
	} );
	[ 'r-name', 'r-phone' ].forEach( id =>
		$( '#' + id ).addEventListener( 'input', () => bad( id, '' ) ) );
	if ( ! d.open ) d.showModal();
	$( '#r-name' ).focus();
}

/* Which way a flat looks, in the page's language: the plan's compass
 * letters, joined the way each language joins a list. */
const SIDE_EN = { N: 'north', S: 'south', E: 'east', W: 'west' };
function aspectText( f ) {
	const w = [ ...( f.aspect || '' ) ].map( c => t( SIDE_EN[ c ] ) );
	if ( ! w.length ) return '–';
	const s = w.length === 1 ? w[ 0 ]
		: w.slice( 0, - 1 ).join( ', ' ) + t( ' and ' ) + w[ w.length - 1 ];
	return s.charAt( 0 ).toUpperCase() + s.slice( 1 );
}

/* A card is a way into the picker, not a dead tile: it sets the picker to
 * that type on this storey and scrolls to it, which is where a flat is
 * actually chosen.
 *
 * It drives the picker's OWN controls rather than its state. The filter and
 * its `apply` live inside the picker's builder, and a second copy of "what
 * the chips mean" out here is a copy that goes stale the first time the
 * picker changes. */
function showType( ty, floor ) {
	setFilter( { floor: floor ? String( floor ) : 'any', rooms: String( ty.rooms ) } );
	showFlats();
}

/* The card the hero shows once the camera is inside a flat: the flat the
 * scene says it is in (`SCENE.flatOf` on the event, else `SCENE.showFlat`). */
function showTourFlat( f ) {
	if ( ! f ) return;
	$( '[data-v="tourBadge"]' ).textContent = t( 'The show flat · ' )
		+ ( SHOW_BLOCKS ? tf( 'flat {n}, floor {f}, block {b}', { n: f.n, f: f.floor, b: f.block } ) : tf( 'flat {n}, floor {f}', { n: f.n, f: f.floor } ) );
	$( '[data-v="tourTitle"]' ).textContent = tf( '{label}, {area} m²', { label: t( f.label ), area: f.areaTotal } );
	$( '[data-v="tourFloor"]' ).textContent = f.floor;
	$( '[data-v="tourArea"]' ).textContent = f.areaTotal + ' m²';
	$( '[data-v="tourPrice"]' ).textContent = money( f.price );
}

/* -------------------------------------------------------------- location */
function walks() {
	const box = $( '#walks' );
	for ( const w of SITE.walks ) {
		const m = val( w.min );
		const n = el( 'div', 'cell walk',
			`<svg><use href="#i-${ w.icon }"/></svg><span class="n">${ t( w.label ) }</span>`
			+ `<span class="m"${ isPh( w.min ) ? ' data-ph="1"' : '' }>${ m } ${ t( 'min' ) }</span>` );
		box.append( n );
	}
}

/* -------------------------------------------------------- the flat picker
 * One filter, two sets of controls. The band across the foot of the hero
 * (hidden for now, at the owner's word, but kept: "we will show it later")
 * has the bedroom chips, "floor from" and "price up to"; the #flats section
 * has block, entrance, floor, bedrooms and availability. Both write the
 * same `filter`, and `apply` redraws both - a chip pressed in one is
 * pressed in the other. */
const filter = { block: 'any', entrance: 'any', floor: 'any', rooms: 'any', status: 'any',
	floorFrom: 1, price: Infinity };

/* the section's chip rows, built from the data so they can never offer a
 * block, an entrance or a floor that does not exist */
function pickerChips() {
	const box = $( '#pickfilters' );
	if ( ! box ) return;
	const uniq = ( k ) => [ ...new Set( FLATS.map( f => f[ k ] ) ) ].sort( ( a, b ) => a > b ? 1 : - 1 );
	const row = ( key, label, opts ) => {
		const fld = el( 'div', 'fld' );
		fld.append( el( 'span', null, t( label ) ) );
		const chips = el( 'div', 'chips' );
		chips.setAttribute( 'role', 'group' );
		chips.setAttribute( 'aria-label', t( label ) );
		for ( const [ v, txt ] of opts ) {
			const c = el( 'button', 'chip', txt );
			c.type = 'button';
			c.dataset.f = key; c.dataset.v = String( v );
			chips.append( c );
		}
		fld.append( chips );
		box.append( fld );
	};
	box.replaceChildren();
	if ( SHOW_BLOCKS ) row( 'block', 'Block', [ [ 'any', t( 'Any' ) ], ...uniq( 'block' ).map( b => [ b, b ] ) ] );
	row( 'entrance', 'Entrance', [ [ 'any', t( 'Any' ) ], ...uniq( 'entrance' ).map( e => [ e, String( e ) ] ) ] );
	row( 'floor', 'Floor', [ [ 'any', t( 'Any' ) ], ...uniq( 'floor' ).map( n => [ n, String( n ) ] ) ] );
	row( 'rooms', 'Bedrooms', [ [ 'any', t( 'Any' ) ], ...TYPES.map( ty => [ ty.rooms, ty.rooms ? String( ty.rooms ) : t( 'Studio' ) ] ) ] );
	row( 'status', 'Show', [ [ 'any', t( 'All' ) ], [ 'available', t( 'Available' ) ] ] );
	applyTitleFont( box );
}

function setFilter( patch ) {
	Object.assign( filter, patch );
	apply();
}

function picker() {
	$$( '#f-rooms .chip' ).forEach( c => c.addEventListener( 'click', () => setFilter( { rooms: c.dataset.rooms } ) ) );

	const fFloor = $( '#f-floor' ), fPrice = $( '#f-price' );
	fFloor.min = '1';
	fFloor.max = String( FLOORS );
	fFloor.addEventListener( 'input', () => {
		$( '#o-floor' ).textContent = fFloor.value;
		setFilter( { floorFrom: + fFloor.value } );
	} );
	// the price slider spans the inventory's own prices (placeholders, like them)
	const lo = Math.floor( Math.min( ...FLATS.map( f => f.price ) ) / 5000 ) * 5000;
	const hi = Math.ceil( Math.max( ...FLATS.map( f => f.price ) ) / 5000 ) * 5000;
	fPrice.min = String( lo ); fPrice.max = String( hi ); fPrice.step = '1000'; fPrice.value = String( hi );
	fPrice.addEventListener( 'input', () => {
		const v = + fPrice.value;
		$( '#o-price' ).textContent = v >= + fPrice.max ? t( 'any' ) : money( v );
		setFilter( { price: v >= + fPrice.max ? Infinity : v } );
	} );

	pickerChips();
	const fbox = $( '#pickfilters' );
	if ( fbox ) fbox.addEventListener( 'click', ( e ) => {
		const c = e.target.closest( '.chip[data-f]' );
		if ( c ) setFilter( { [ c.dataset.f ]: c.dataset.v } );
	} );
	const list = $( '#flist' );
	if ( list ) list.addEventListener( 'click', ( e ) => {
		const r = e.target.closest( '[data-n]' );
		if ( r ) openFlatCard( flatByN( r.dataset.n ), true );
	} );
	apply();
}

/* The section's own rule. Availability is a chip here, where every status is
 * drawn in its colour; the hero band's count keeps the rule it always had -
 * only a flat that can actually be bought is counted. */
function passes( f, band = false ) {
	if ( filter.rooms !== 'any' && f.rooms !== + filter.rooms ) return false;
	if ( SHOW_BLOCKS && filter.block !== 'any' && f.block !== filter.block ) return false;
	if ( filter.entrance !== 'any' && f.entrance !== + filter.entrance ) return false;
	if ( filter.floor !== 'any' && f.floor !== + filter.floor ) return false;
	if ( f.floor < filter.floorFrom ) return false;
	if ( f.price > filter.price ) return false;
	if ( ( band || filter.status === 'available' ) && f.status !== 'available' ) return false;
	return true;
}

function apply() {
	const n = FLATS.filter( f => passes( f, true ) ).length;
	$( '#count' ).innerHTML = tf( n === 1 ? '<b>{n}</b> flat matches' : '<b>{n}</b> flats match', { n } );
	// both sets of chips show the one filter
	$$( '#f-rooms .chip' ).forEach( c => c.setAttribute( 'aria-pressed', String( c.dataset.rooms === String( filter.rooms ) ) ) );
	$$( '#pickfilters .chip[data-f]' ).forEach( c =>
		c.setAttribute( 'aria-pressed', String( String( filter[ c.dataset.f ] ) === c.dataset.v ) ) );
	drawList();
}

/* ------------------------------------------------------------ the list
 * Every flat that passes, in the architect's numbering, one hairline row
 * each: number, block and entrance, floor, type, total area, price, status.
 * The price and the status are placeholders (`data-ph`) - the plans do not
 * have them. */
const ST = { available: 'Available', reserved: 'Reserved', sold: 'Sold' };
let openN = null;
function drawList() {
	const list = $( '#flist' );
	if ( ! list ) return;
	const sel = FLATS.filter( f => passes( f ) );
	const out = [ `<div class="frow fhd" aria-hidden="true"><span>${ t( 'Flat' ) }</span><span>${ t( SHOW_BLOCKS ? 'Block' : 'Entrance' ) }</span>`
		+ `<span>${ t( 'Floor' ) }</span><span>${ t( 'Type' ) }</span><span>${ t( 'Area' ) }</span>`
		+ `<span>${ t( 'Price' ) }</span><span>${ t( 'Status' ) }</span></div>` ];
	for ( const f of sel ) {
		out.push( `<button type="button" class="frow st-${ f.status }${ f.n === openN ? ' on' : '' }" data-n="${ f.n }"`
			+ ` aria-label="${ tf( 'Flat {n}', { n: f.n } ) }">`
			+ `<b>${ f.n }</b>`
			+ `<span>${ SHOW_BLOCKS ? tf( '{b} · entr. {e}', { b: f.block, e: f.entrance } ) : String( f.entrance ) }</span>`
			+ `<span>${ f.floor }</span>`
			+ `<span>${ t( f.label ) }</span>`
			+ `<span class="ar">${ m2( f.areaTotal ) } m²</span>`
			+ `<span class="pr" data-ph="1">${ money( f.price ) }</span>`
			+ `<span class="st" data-ph="1"><i></i>${ t( ST[ f.status ] ) }</span></button>` );
	}
	if ( ! sel.length ) out.push( `<div class="fempty">${ t( 'No flats match these filters. Change the floor or price range — or let a manager find one for you. <br><a class="btn btn--amber" href="#contacts">Ask a manager</a>' ) }</div>` );
	list.innerHTML = out.join( '' );
	applyTitleFont( list );
	const c = $( '#pickcount' );
	if ( c ) c.innerHTML = tf( '<b>{n}</b> of {all} flats', { n: sel.length, all: FLATS.length } );
}

/* ------------------------------------------------------- one flat, in full
 * The aside beside the list. Its plan is drawn from the architect's own
 * drawing of THIS flat (web/flatplans.json, fetched the first time a flat
 * is opened), so it is true for every one of them; the furnished render of
 * the layout is added only where the flat IS that layout. */
let PLANS = null;
const plans = () => PLANS || ( PLANS = fetch( './flatplans.json' ).then( r => r.ok ? r.json() : {} ).catch( () => ( {} ) ) );

function planSvg( p ) {
	if ( ! p || ! p.o ) return '';
	const all = [ p.o, ...( p.b || [] ) ].flat();
	const xs = all.map( q => q[ 0 ] ), ys = all.map( q => q[ 1 ] );
	const x0 = Math.min( ...xs ) - 0.4, y0 = Math.min( ...ys ) - 0.4;
	const w = Math.max( ...xs ) + 0.4 - x0, h = Math.max( ...ys ) + 0.4 - y0;
	const d = ( pts ) => 'M' + pts.map( q => q[ 0 ].toFixed( 2 ) + ' ' + q[ 1 ].toFixed( 2 ) ).join( 'L' ) + 'Z';
	/* Drawn in the plan's own frame and turned so the street (+y, south) is at
	 * the foot - the way the architect's sheets read. */
	return `<svg class="fdplan" viewBox="${ x0.toFixed( 2 ) } ${ y0.toFixed( 2 ) } ${ w.toFixed( 2 ) } ${ h.toFixed( 2 ) }" role="img" aria-label="${ t( 'Plan of the flat' ) }">`
		+ `<path class="o" d="${ d( p.o ) }"/>`
		+ ( p.b || [] ).map( b => `<path class="b" d="${ d( b ) }"/>` ).join( '' )
		+ ( p.r || [] ).map( r => `<path class="r" d="${ d( r ) }"/>` ).join( '' )
		+ ( p.w || [] ).map( w => `<path class="w" d="M${ w[ 0 ][ 0 ] } ${ w[ 0 ][ 1 ] }L${ w[ 1 ][ 0 ] } ${ w[ 1 ][ 1 ] }"/>` ).join( '' )
		+ ( p.d ? `<path class="d" d="M${ p.d[ 0 ][ 0 ] } ${ p.d[ 0 ][ 1 ] }L${ p.d[ 1 ][ 0 ] } ${ p.d[ 1 ][ 1 ] }"/>` : '' )
		+ `</svg>`;
}

function openFlatCard( f, user = false ) {
	const box = $( '#fside' );
	if ( ! box || ! f ) return;
	openN = f.n;
	$$( '#flist .frow.on' ).forEach( r => r.classList.remove( 'on' ) );
	const row = $( `#flist .frow[data-n="${ CSS.escape( f.n ) }"]` );
	if ( row ) row.classList.add( 'on' );
	// a link to this flat is its own number
	if ( user ) history.replaceState( null, '', '#flat-' + f.n );
	const notes = ISSUES.filter( i => i.n === f.n );
	const img = isPh( f.plan ) ? '' : `<figure class="fdimg"><img alt="" loading="lazy" src="${ f.plan }">`
		+ `<figcaption>${ t( 'This layout, furnished' ) }</figcaption></figure>`;
	const in3d = f.status === 'sold' ? ''          // a sold flat is not shown round
		: SCENE.canOpenFlat()
		? `<button class="btn btn--ghost btn--sm" type="button" data-go="3d">${ t( 'See it in 3D' ) }</button>`
			+ ( SCENE.canWalk() ? `<button class="btn btn--ghost btn--sm" type="button" data-go="walk">${ t( 'Walk it' ) }</button>` : '' )
		: ( LP() ? `<button class="btn btn--ghost btn--sm" type="button" data-go="tour">${ t( 'Walk the show flat' ) }</button>` : '' );
	box.innerHTML = `<div class="fdetail" data-n="${ f.n }">
		<div class="fdtop"><span class="st st-${ f.status }" data-ph="1"><i></i>${ t( ST[ f.status ] ) }</span>
			<span class="fdno">${ tf( 'Flat {n}', { n: f.n } ) }</span></div>
		<h3>${ t( f.label ) }<span>${ aspectText( f ) }</span></h3>
		<div class="fdar">${ m2( f.areaTotal ) }<i>m²</i></div>
		<div class="fdplanbox" aria-busy="true"></div>
		<dl>
			${ blockRow( f ) }
			<dt>${ t( 'Floor' ) }</dt><dd>${ tf( '{n} of {all}', { n: f.floor, all: FLOORS } ) }</dd>
			<dt>${ t( 'Living area' ) }</dt><dd>${ m2( f.area.inner ) } m²</dd>
			<dt>${ t( f.outdoor.includes( 'loggia' ) && ! f.outdoor.includes( 'balcony' ) ? 'Loggia' : 'Balcony' ) }</dt><dd>${ m2( f.area.balcony ) } m²</dd>
			<dt>${ t( 'Total' ) }</dt><dd>${ m2( f.area.total ) } m²</dd>
			<dt>${ t( 'Bedrooms' ) }</dt><dd${ f.typeFrom === 'size' ? ' data-ph="1"' : '' }>${ f.rooms ? f.rooms : t( 'Studio' ) }</dd>
			<dt>${ t( 'Condition' ) }</dt><dd${ isPh( SITE.condition ) ? ' data-ph="1"' : '' }>${ t( val( SITE.condition ) ) }</dd>
		</dl>
		<div class="fdprice" data-ph="1"><b>${ money( f.price ) }</b><span>${ money( f.price / f.areaTotal ) } / m²</span></div>
		<div class="fdact">
			<button class="btn btn--amber btn--sm" type="button" data-go="book">${ bookLabel( f ) }</button>
			${ in3d }
		</div>
		${ img }
		${ notes.length ? `<ul class="fdnotes">${ notes.map( i => `<li>${ i.note || i.kind }</li>` ).join( '' ) }</ul>` : '' }
	</div>`;
	$( '[data-go="book"]', box ).addEventListener( 'click', () => bookFlat( f ) );
	const go3 = $( '[data-go="3d"]', box );
	if ( go3 ) go3.addEventListener( 'click', () => { if ( SCENE.openFlat( f ) ) showFlats( false ); } );
	/* ...and on foot: the level opens and the visitor walks in at the flat's
	 * own front door. */
	const goW = $( '[data-go="walk"]', box );
	if ( goW ) goW.addEventListener( 'click', () => { if ( SCENE.walkFlat( f ) ) showFlats( false ); } );
	const tour = $( '[data-go="tour"]', box );
	if ( tour ) tour.addEventListener( 'click', () => window.openTour && window.openTour( SCENE.showFlat() ) );
	plans().then( ( P ) => {
		const slot = $( `#fside .fdetail[data-n="${ CSS.escape( f.n ) }"] .fdplanbox` );
		if ( ! slot ) return;
		slot.removeAttribute( 'aria-busy' );
		slot.innerHTML = planSvg( P[ f.n ] );
	} );
	applyTitleFont( box );
	if ( user && innerWidth <= 900 ) box.scrollIntoView( { behavior: 'smooth', block: 'start' } );
}

/* `#flat-47-a` opens flat 47-a, on arrival and whenever the hash changes. */
function deepLink() {
	const go = ( scroll ) => {
		const m = /^#flat-(.+)$/.exec( decodeURIComponent( location.hash ) );
		const f = m && flatByN( m[ 1 ] );
		if ( ! f ) return;
		// a flat the current filter hides is still opened: the filter is cleared
		if ( ! passes( f ) ) setFilter( { block: 'any', entrance: 'any', floor: 'any', rooms: 'any', status: 'any', floorFrom: 1, price: Infinity } );
		openFlatCard( f );
		if ( scroll ) showFlats();
	};
	addEventListener( 'hashchange', () => go( true ) );
	go( true );
	if ( ! openN ) {
		// otherwise the aside starts on the flat the show flat stands for
		const f = SCENE.showFlat();
		if ( f ) openFlatCard( f );
	}
}

/* ------------------------------------------------------------ price cards */
function prices() {
	const box = $( '#pricecards' );
	// ...and again, every time the language changes: these are built, not
	// translated, so a switch rebuilds them and must not leave the old set
	// standing beside the new one
	box.replaceChildren();
	/* The rate in words, above the cards: two figures and the one rule that
	 * picks between them. The owner's, 2026-12-23; built here because the
	 * numbers are content.js's (RATE), not the markup's. */
	const R = val( RATE ), band = ( lb, v, n ) =>
		`<div><span class="tag">${ lb }</span>
		 <div class="rv-pr" data-ph="1">${ money( v ) }<em>${ t( 'per square metre' ) }</em></div>
		 <div class="ar">${ tf( '{n} flats', { n } ) }</div></div>`;
	$( '#rates' ).innerHTML = `<div class="cells cells-2">${
		band( tf( 'Flats up to {n} m²', { n: R.upTo } ), R.small, STATS.bands.small )
		+ band( tf( 'Flats over {n} m²', { n: R.upTo } ), R.large, STATS.bands.large ) }</div>
		<p class="rates-note">${ t( 'The rate is the same on every floor. It depends only on the flat\'s total area, balcony included.' ) }</p>`;
	for ( const ty of STATS.from ) {
		const card = el( 'button', 'pcard',
			`<div class="ty">${ t( ty.label ) }</div>
			 <div class="pr" data-ph="1"><em>${ t( 'from' ) }</em>${ money( ty.from ) }</div>
			 <div class="ar">${ ty.area[ 0 ] }–${ ty.area[ 1 ] } m² · ${ tf( '{n} flats', { n: ty.count } ) }</div>
			 <div class="ar" data-ph="1">${ ty.rates.map( money ).join( ' – ' ) } ${ t( 'per square metre' ) }</div>
			 <div class="lf${ ty.left ? '' : ' none' }" data-ph="1">${ ty.left
				? tf( '{n} available now', { n: ty.left } )
				: t( 'None left — ask about the next release' ) }</div>` );
		card.type = 'button';
		card.addEventListener( 'click', () => {
			// the price card is a filter: pick the type and jump to the grid
			setFilter( { rooms: String( ty.rooms ) } );
			showFlats();
		} );
		box.append( card );
	}
	$( '#banklist' ).innerHTML = val( SITE.banks ).map( b => `<li>${ t( b ) }</li>` ).join( '' );
	$( '#partners' ).innerHTML = [ ...val( SITE.banks ).map( b => t( b ) ), t( 'Licensed developer' ),
		t( 'Notary partner' ) ].map( b => `<span>${ b }</span>` ).join( '' );
}

/* ------------------------------------------------------------- calculator */
function calc() {
	const p = + $( '#c-price' ).value, d = + $( '#c-down' ).value, m = + $( '#c-term' ).value;
	const deposit = p * d / 100;
	const rest = p - deposit;
	$( '#c-price-v' ).textContent = money( p );
	$( '#c-down-v' ).textContent = `${ d }% · ${ money( deposit ) }`;
	$( '#c-term-v' ).textContent = tf( '{n} months', { n: m } );
	$( '#c-out' ).textContent = money( rest / m );
	$( '#c-note' ).textContent = tf( '{down} down, {rest} over {n} months.', { down: money( deposit ), rest: money( rest ), n: m } );
}
function calculator() {
	const c = $( '#c-price' );
	c.min = String( Math.floor( Math.min( ...FLATS.map( f => f.price ) ) / 1000 ) * 1000 );
	c.max = String( Math.ceil( Math.max( ...FLATS.map( f => f.price ) ) / 1000 ) * 1000 );
	c.value = String( SCENE.showFlat().price );
	$( '#c-down' ).value = String( val( SITE.downPct ) );
	$( '#c-term' ).value = String( val( SITE.months ) );
	[ '#c-price', '#c-down', '#c-term' ].forEach( s =>
		$( s ).addEventListener( 'input', calc ) );
	calc();
}

/* ---------------------------------------------------------------- gallery
 * Tiles start as captioned plates and become photographs the moment a
 * file of that name turns up in web/photos/, so the grid is never a row
 * of broken images while the photographer is still out. */
function gallery() {
	const tabs = $( '#gtabs' ), grid = $( '#ggrid' );
	if ( ! tabs || ! grid ) return;         // the page has no gallery section now
	tabs.replaceChildren();                 // same reason as `prices`
	const names = Object.keys( SITE.gallery );
	const draw = ( name ) => {
		grid.innerHTML = '';
		for ( const file of SITE.gallery[ name ] ) {
			const tile = el( 'div', 'shot plate',
				`<div><svg width="30" height="30"><use href="#i-cam"/></svg>
				 <div class="cap">${ t( name ) }</div><div class="nm">photos/${ file }</div></div>` );
			grid.append( tile );
			const img = new Image();
			img.alt = t( name ) + ' — ' + val( SITE.project );
			img.src = './photos/' + file;
			img.onload = () => {
				tile.className = 'shot';
				tile.innerHTML = '';
				tile.append( img );
				tile.addEventListener( 'click', () => {
					$( '#lightbox img' ).src = img.src;
					$( '#lightbox' ).classList.add( 'on' );
				} );
			};
		}
	};
	names.forEach( ( n, i ) => {
		const b = el( 'button', 'chip', t( n ) );
		b.type = 'button';
		b.setAttribute( 'aria-pressed', String( i === 0 ) );
		b.addEventListener( 'click', () => {
			$$( '#gtabs .chip' ).forEach( o => o.setAttribute( 'aria-pressed', String( o === b ) ) );
			draw( n );
		} );
		tabs.append( b );
	} );
	draw( names[ 0 ] );

	const lb = $( '#lightbox' );
	const close = () => lb.classList.remove( 'on' );
	lb.addEventListener( 'click', ( e ) => { if ( e.target !== $( '#lightbox img' ) ) close(); } );
	addEventListener( 'keydown', ( e ) => { if ( e.key === 'Escape' ) close(); } );
}

/* ----------------------------------------------------------------- form */
function formOptions() {
	const sel = $( '#l-flat' );
	const was = sel.value;
	sel.innerHTML = `<option value="">${ t( 'Not decided yet' ) }</option>`
		+ FLATS.filter( f => f.status !== 'sold' ).map( f =>
			`<option value="${ f.n }">${ tf( 'Flat {n} · {label} · {area} m² · {price}', { n: f.n, label: t( f.label ), area: f.areaTotal, price: money( f.price ) } ) }</option>`
		).join( '' );
	sel.value = was;
}

function form() {
	formOptions();
	const sel = $( '#l-flat' );
	const f = $( '#leadform' );
	const send = $( 'button[type="submit"]', f );
	let busy = false;
	const bad = ( id, msg ) => {
		$( '#' + id ).setAttribute( 'aria-invalid', String( !! msg ) );
		$( `.err[data-for="${ id }"]` ).textContent = msg || '';
		return ! msg;
	};
	f.addEventListener( 'submit', ( e ) => {
		e.preventDefault();
		const name = $( '#l-name' ).value.trim();
		const phone = $( '#l-phone' ).value.trim();
		const okName = bad( 'l-name', name.length < 2 ? t( 'Please tell us your name.' ) : '' );
		const okPhone = bad( 'l-phone',
			phone.replace( /\D/g, '' ).length < 9 ? t( 'A phone number we can call back on.' ) : '' );
		if ( ! okName || ! okPhone || busy ) return;
		// The enquiry goes to the sales office's panel (api.js). The thanks
		// are shown only once it has been taken: a visitor who is told "we
		// will call you" must be in somebody's list.
		busy = true; send.disabled = true;
		$( '.err[data-for="l-send"]' ).textContent = '';
		sendLead( { name, phone, flat: sel.value || null, lang: lang() } ).then( () => {
			f.classList.add( 'off' );
			$( '#done' ).classList.add( 'on' );
		} ).catch( () => {
			$( '.err[data-for="l-send"]' ).textContent =
				tf( 'We could not send this. Please try again, or call {phone}.', { phone: val( SITE.phone ) } );
		} ).finally( () => { busy = false; send.disabled = false; } );
	} );
	[ 'l-name', 'l-phone' ].forEach( id =>
		$( '#' + id ).addEventListener( 'input', () => bad( id, '' ) ) );
}

/* ------------------------------------------------------- reveal on scroll */
function reveal() {
	const still = matchMedia( '(prefers-reduced-motion: reduce)' ).matches;
	// the hero's entrance has played: see `.intro` in site.css
	// (with motion.js the opening waits for the page to be free to draw it, and motion.js takes the class off)
	if ( ! document.documentElement.classList.contains( 'mo' ) )
		setTimeout( () => $$( '#hero .intro' ).forEach( n => n.classList.remove( 'intro' ) ), 1900 );
	/* motion.js has the entrances now (they follow the scroll, both ways);
	 * what is left here is the figures, which count up as their block's
	 * first piece comes. Without it - an old browser - the timed reveal below. */
	if ( document.documentElement.classList.contains( 'mo' ) ) {
		addEventListener( 'rvin', ( e ) => $$( '.k', e.target ).forEach( countUp ) );
		return;
	}
	if ( ! ( 'IntersectionObserver' in window ) || still ) {
		$$( '.rv' ).forEach( n => n.classList.add( 'in' ) );
		return;
	}
	/* A block is in once a fifth of it is on the screen - or, for one too
	 * tall for a fifth of it ever to fit, a third of the window's height.
	 * Blocks that arrive in the same moment follow one another by a tenth
	 * of a second, and the figures in one count up as it comes.
	 *
	 * Below the desk the blocks are stacked to one column and run to a
	 * thousand pixels and more: a third of a phone's window stood empty under
	 * a section's intro until the block had been scrolled that far in. There
	 * a strip of 96 px is enough - of the WINDOW, so less the 40 px the
	 * observer's own margin keeps back - and the observer is asked at every
	 * hundredth of the block, or one 1900 px tall was next heard of 190 px in. */
	const small = matchMedia( '(max-width:1099px)' );
	const MARGIN = 40;
	const need = () => small.matches ? Math.min( innerHeight * 0.33, 96 ) - MARGIN : innerHeight * 0.33;
	const steps = small.matches ? [ ...Array.from( { length: 21 }, ( _, i ) => i / 100 ), 0.35 ] : [ 0, 0.1, 0.2, 0.35 ];
	const io = new IntersectionObserver( ( es ) => {
		let k = 0;
		for ( const e of es ) {
			if ( ! e.isIntersecting ) continue;
			if ( e.intersectionRatio < 0.2 && e.intersectionRect.height < need() ) continue;
			e.target.style.setProperty( '--d', Math.min( k ++, 3 ) * 0.1 + 's' );
			e.target.classList.add( 'in' );
			$$( '.k', e.target ).forEach( countUp );
			io.unobserve( e.target );
		}
	}, { rootMargin: `0px 0px -${ MARGIN }px 0px`, threshold: steps } );
	$$( '.rv' ).forEach( n => io.observe( n ) );
}

/* A figure counts up to itself, once, as its block arrives. The number is
 * a text node somewhere in the cell (`191`, or the `100` beside its `%`),
 * and `fill()` may write it again while it is counting - the language, the
 * sales office's list - so it is looked for afresh on every frame, and a
 * figure somebody else has changed becomes the one counted to. */
function countUp( cell ) {
	const node = () => {
		const w = document.createTreeWalker( cell, NodeFilter.SHOW_TEXT );
		for ( let n = w.nextNode(); n; n = w.nextNode() ) if ( /^\s*\d[\d,]*\s*$/.test( n.nodeValue ) ) return n;
		return null;
	};
	const read = ( n ) => + n.nodeValue.replace( /[^\d]/g, '' );
	let n = node();
	if ( ! n ) return;
	let to = read( n ), said = null, t0 = 0;
	const tick = ( t ) => {
		n = node();
		if ( ! n ) return;
		if ( said != null && n.nodeValue !== said ) to = read( n );      // written over: count to that
		if ( ! t0 ) t0 = t;
		const p = Math.min( 1, ( t - t0 ) / 1400 ), e = 1 - Math.pow( 1 - p, 3 );
		n.nodeValue = said = Math.round( to * e ).toLocaleString( 'en-US' );
		if ( p < 1 ) requestAnimationFrame( tick );
	};
	requestAnimationFrame( tick );
}

/* The faint six-column rule the page is set against. It is drawn rather
 * than written into the markup, so a section opts in with `data-rules`. */
function rules() {
	for ( const sec of $$( '[data-rules]' ) ) {
		const w = $( '.wrap', sec );
		if ( ! w ) continue;
		const r = el( 'div', 'rules', '<i></i>'.repeat( 12 ) );
		w.prepend( r );
	}
}

/* ------------------------------------------------------------ language
 * The page is written in English and translated into Georgian, which is
 * what it opens in: this is a building in Rustavi and its buyers are
 * local. The order matters and is the whole of it - swap the prose, drop
 * the facts into wherever the Georgian put them, then take the capitals
 * up to Mtavruli, which only JavaScript can do.
 *
 * Everything the page builds for itself afterwards - the flat cards, the
 * counts, the price rows - goes through `t()` and is capped as it is
 * built, so there is no second pass over the document. */
function setLang( to, keep = true, route = true ) {
	const was = document.documentElement.dataset.lang;
	applyLang( to );
	/* The address says the language. A visitor's own switch is a step Back
	 * can undo; the page settling on a language as it opens is not one. */
	if ( route && routed() && pathLang() !== lang() ) {
		const url = routeOf() + location.search + location.hash;
		if ( was && keep ) history.pushState( history.state, '', url );
		else history.replaceState( history.state, '', url );
	}
	applyHead( to );
	fill();
	applyTitleFont();
	$$( '#lang button' ).forEach( b =>
		b.setAttribute( 'aria-current', String( b.dataset.lang === to ) ) );
	// the maker's own site is opened in the language this page is read in
	$$( 'a[data-by]' ).forEach( a => { a.href = 'https://systemctl.sh/' + ( to === 'ka' ? 'ka' : 'en' ); } );
	if ( keep ) keepLang( to );
	// whatever the page drew for itself is in the other language now
	if ( was && was !== to ) { redraw(); applyTitleFont(); }
	// ...and the scene's own words the page writes (the walk's HUD)
	if ( was && was !== to ) dispatchEvent( new CustomEvent( 'lp:lang', { detail: { lang: to } } ) );
}

/* The parts that are data rather than copy. They are rebuilt rather than
 * translated in place: every one of them is a template with a number in
 * it, and a template is not a sentence you can look up. */
let drawFloorPick = () => {};
/* --------------------------------------------------- the opening, in words
 * The still used to carry a bare ring while the scene was on its way (owner,
 * 2026-12-28: "show the building with a caption - the 3D view is loading -
 * and say WHAT is loading, not a dry loader"). The scene says which phase it
 * is in (`lp:boot`, app.js `step`); this card says it in the visitor's words
 * and fills a bar. It goes with the veil, when the scene is ready. */
const BOOT_SAYS = {
	'starting webgpu': 'Starting the graphics engine',
	'building sky': 'Painting the sky and the daylight',
	'loading geometry': 'Downloading the building',
	'shading surfaces': 'Laying the materials: brick, glass, asphalt',
	'batching draw calls': 'Assembling the street and the terrace',
	'compiling shaders': 'Final touches: shadows and reflections',
};
let bootPhase = null;
function bootCard() {
	const ti = $( '#boottitle' ), what = $( '#bootwhat' );
	if ( ! ti || ! what ) return;
	ti.textContent = t( 'The 3D view is loading' );
	what.textContent = t( BOOT_SAYS[ bootPhase ] || 'Preparing the 3D scene' );
}
addEventListener( 'lp:boot', ( e ) => {
	const { p, m } = e.detail || {};
	if ( m && BOOT_SAYS[ m ] ) { bootPhase = m; bootCard(); }
	const fill = $( '#bootfill' );
	if ( ! fill ) return;
	fill.style.transition = 'width .3s';
	fill.style.width = Math.min( 100, p || 0 ) + '%';
	/* The last phase is one long frame with this thread held, so the bar is
	 * handed to the compositor for it, as the veil's own was. */
	if ( m === 'compiling shaders' ) requestAnimationFrame( () => { fill.style.transition = 'width 7s cubic-bezier(.2,.6,.3,1)'; fill.style.width = '98%'; } );
} );
/* A floor on its way. The scene says when it starts to wait for a storey
 * and when that storey's plan is on the screen (`lp:wait`); a wait shorter
 * than a blink is not announced at all. */
let waitT = 0, waitFloor = null;
function waitCard() {
	const ti = $( '#fwtitle' ), what = $( '#fwwhat' );
	if ( ! ti || ! what ) return;
	ti.textContent = waitFloor ? tf( 'Opening floor {n}', { n: waitFloor } ) : t( 'Opening the floor' );
	what.textContent = t( 'Loading the plan and the flats' );
}
addEventListener( 'lp:wait', ( e ) => {
	const box = $( '#floorwait' ), d = e.detail || {};
	if ( ! box ) return;
	clearTimeout( waitT );
	if ( d.on ) {
		waitFloor = d.floor || null;
		waitCard();
		waitT = setTimeout( () => { box.hidden = false; requestAnimationFrame( () => box.classList.add( 'on' ) ); }, 220 );
	} else {
		box.classList.remove( 'on' );
		waitT = setTimeout( () => { box.hidden = true; }, 280 );
	}
} );
function redraw() {
	waitCard();
	pickerChips();
	drawFloorPick();
	bootCard();
	apply();
	if ( openN ) openFlatCard( flatByN( openN ) );
	formOptions();
	prices();
	calculator();
	gallery();
	if ( window.LP ) window.LP.invalidate( 8 );
}

function language() {
	$( '#lang' ).addEventListener( 'click', ( e ) => {
		const b = e.target.closest( 'button[data-lang]' );
		if ( b && b.dataset.lang !== document.documentElement.dataset.lang )
			setLang( b.dataset.lang );
	} );
	setLang( startLang(), false );
}

/* The sales office's prices and statuses, laid over the placeholders the
 * page was drawn with. The page never waits for them: it is whole without
 * them, and takes them the moment they come. */
function inventory() {
	const lay = ( rows ) => {
		LIVE = true;
		if ( ! applyInventory( rows ) ) return fill();
		tellSold();
		fill();
		redraw();
		applyTitleFont();
	};
	/* The last list this browser was given is laid at once, so a visitor who
	 * comes back opens on real prices and statuses instead of the page's own
	 * placeholders for the second or two the panel takes; the fresh list then
	 * goes over it only where it differs. A week old at most. */
	let kept = null;
	try {
		const k = JSON.parse( localStorage.getItem( 'lp:inv:1' ) || 'null' );
		if ( k && Array.isArray( k.rows ) && Date.now() - k.at < 7 * 864e5 ) kept = k.rows;
	} catch ( e ) { /* no storage, or not ours */ }
	if ( kept ) lay( kept );
	loadInventory().then( ( rows ) => {
		if ( ! rows ) return;
		const same = kept && JSON.stringify( kept ) === JSON.stringify( rows );
		try { localStorage.setItem( 'lp:inv:1', JSON.stringify( { at: Date.now(), rows } ) ); } catch ( e ) { /* full, or private */ }
		if ( ! same ) lay( rows );
	} );
}

/* FIRST, before anything has written to the document. The dictionary is
 * keyed on index.html's own markup, and `fill()` stamps `data-ph="1"`
 * onto every fact that is still a guess - which changes that markup, so a
 * key captured afterwards would never match again. The English is taken
 * pristine here and kept, and everything below is free to rewrite it. */
language();
fill();
rules();
header();
heroScene();
walks();
picker();
prices();
calculator();
gallery();
form();
inventory();
deepLink();
if ( atFlats() ) showFlats( true, false );
reveal();
// ...and the capitals over the parts the page has just built for itself
applyTitleFont();
