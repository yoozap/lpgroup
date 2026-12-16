/* The page's motion: entrances that follow the scroll, the eased wheel, and
 * the drawings that build themselves - the Wine Journal landing's, at the
 * owner's word (2026-12-16). The numbers are that page's: 40 px, a piece's
 * top from 98% to 72% of the screen, a tenth of a second between the pieces
 * of a group, 0.65 s on the clock where the page opens.
 *
 * One thing is not that page's. There a touch screen plays every piece on
 * its own clock; here the owner asked for the scroll itself - "it happens on
 * my real scroll, on up or down, in mobile too" - so a finger scrubs the
 * entrances exactly as a wheel does, both ways. */
( function () {
	const root = document.documentElement;
	const reduce = matchMedia( '(prefers-reduced-motion: reduce)' ).matches;
	const touch = matchMedia( '(pointer: coarse)' ).matches;
	if ( ! ( 'requestAnimationFrame' in window ) ) return;
	root.classList.add( 'mo' );

	/* "Once the page is in its language": i18n.js writes `data-lang` on <html>
	 * when its first pass is done, and that - not DOMContentLoaded, which
	 * waits for every module on the page - is when the first screen may go.
	 * (The page's end is the fallback, for a page with no dictionary.) */
	const whenLang = ( fn ) => {
		let done = false;
		const once = () => { if ( done ) return; done = true; fn(); };
		if ( root.dataset.lang ) return once();
		new MutationObserver( ( _, mo ) => { if ( root.dataset.lang ) { mo.disconnect(); once(); } } ).observe( root, { attributes: true, attributeFilter: [ 'data-lang' ] } );
		addEventListener( 'DOMContentLoaded', () => setTimeout( once, 50 ) );
	};

	/* The headline's lines, each in a mask it can rise from behind: the text
	 * before the <br> and the <em> after it. The page rewrites the headline
	 * when it sets the language, so it is wrapped again whenever it comes
	 * back bare. */
	const h1 = document.querySelector( '#hero h1' );
	if ( h1 && ! reduce ) {
		const wrap = () => {
			if ( h1.querySelector( '.ln' ) ) return;
			const lines = [ [] ];
			[ ...h1.childNodes ].forEach( ( n ) => { if ( n.nodeName === 'BR' ) lines.push( [] ); else lines[ lines.length - 1 ].push( n ); } );
			h1.textContent = '';
			lines.forEach( ( ns ) => {
				const em = ns.length === 1 && ns[ 0 ].nodeName === 'EM' ? ns[ 0 ] : null;
				const ln = em || document.createElement( 'span' ), inner = document.createElement( 'span' );
				ln.classList.add( 'ln' );
				( em ? [ ...em.childNodes ] : ns ).forEach( ( n ) => inner.appendChild( n ) );
				ln.appendChild( inner );
				h1.appendChild( ln );
			} );
		};
		/* Not before the page's own scripts have run: i18n.js knows the
		 * headline by the markup it finds the first time it looks, and a
		 * headline wrapped before that stayed English on the Georgian page.
		 * Until then it is held back (motion.css), not shown and shown again. */
		const lined = () => {
			wrap(); h1.classList.add( 'lined' );
			new MutationObserver( wrap ).observe( h1, { childList: true } );
		};
		whenLang( lined );
	}
	/* The opening starts with the page, straight after the header's drop -
	 * headline, lead, button, entrances, a tenth of a second apart. (For an
	 * hour it waited for the scene to be up, so that the scene's long start
	 * could not swallow it: the headline then came two seconds late, and the
	 * owner said so - "why does the h1 start with a delay, it must start
	 * after the header". These are opacity and transform animations, which
	 * the compositor carries on with while this thread is held.) `go` is on
	 * once the headline has its lines; `entered` when it has all played. */
	{
		const go = () => {
			root.classList.add( 'go' );
			if ( reduce ) { root.classList.add( 'entered' ); return; }
			setTimeout( () => {
				root.classList.add( 'entered' );
				document.querySelectorAll( '#hero .intro' ).forEach( ( n ) => n.classList.remove( 'intro' ) );
			}, 1600 );
		};
		whenLang( () => requestAnimationFrame( go ) );
	}

	/* ------------------------------------------------------ the drawings
	 * 160 x 160 each, drawn in the page's own colours (classes, so a navy
	 * section can turn them over - see motion.css). `a`: how a part arrives
	 * (p pops, r rises, d is drawn), `t`: over which stretch of the drawing's
	 * progress, "start,length". */
	const D = '<circle class="disc" cx="80" cy="80" r="64" a="p" t="0,.3"/>';
	const ILL = {
		check: D + '<rect class="f1" x="46" y="46" width="68" height="68" rx="14" a="p" t=".1,.35"/>'
			+ '<path class="s6" stroke-width="8" d="M63 81l12 12 23-27" a="d" t=".4,.4"/>'
			+ '<circle class="f3" cx="116" cy="46" r="11" a="p" t=".7,.3"/>',
		shield: D + '<path class="f1" d="M80 36l34 12v28c0 24-15 40-34 48-19-8-34-24-34-48V48z" a="p" t=".1,.35"/>'
			+ '<path class="f2" d="M80 36v88c-19-8-34-24-34-48V48z" a="p" t=".2,.35"/>'
			+ '<path class="s3" stroke-width="7" d="M65 79l11 11 20-22" a="d" t=".5,.4"/>',
		cube: D + '<path class="s7" stroke-width="4" d="M26 92c8 30 100 30 108 0" a="d" t=".5,.5"/>'
			+ '<path class="f1" d="M44 58l36 20v42L44 100z" a="p" t=".1,.3"/>'
			+ '<path class="f2" d="M116 58L80 78v42l36-20z" a="p" t=".2,.3"/>'
			+ '<path class="f3" d="M80 38l36 20-36 20-36-20z" a="r" t=".35,.3"/>',
		pin: D + '<ellipse class="f7" cx="80" cy="122" rx="26" ry="6" opacity=".45" a="p" t=".1,.3"/>'
			+ '<path class="s7" stroke-width="4" d="M26 122h20M114 122h20" a="d" t=".6,.4"/>'
			+ '<path class="f1" d="M80 32c-19 0-33 14-33 32 0 25 33 56 33 56s33-31 33-56c0-18-14-32-33-32z" a="r" t=".15,.4"/>'
			+ '<circle class="f3" cx="80" cy="64" r="12" a="p" t=".55,.3"/>',
		car: D + '<path class="s1" stroke-width="7" d="M34 46h92" a="d" t=".1,.3"/>'
			+ '<path class="s7" stroke-width="4" d="M46 46v18M114 46v18" a="d" t=".3,.25"/>'
			+ '<path class="f1" d="M38 100l9-24c2-5 6-8 12-8h42c6 0 10 3 12 8l9 24v14H38z" a="r" t=".2,.4"/>'
			+ '<path class="f5" d="M53 94l5-15h44l5 15z" a="p" t=".5,.3"/>'
			+ '<rect class="f3" x="43" y="99" width="13" height="6" rx="3" a="p" t=".65,.25"/><rect class="f3" x="104" y="99" width="13" height="6" rx="3" a="p" t=".7,.25"/>'
			+ '<circle class="f2" cx="59" cy="115" r="9" a="p" t=".55,.3"/><circle class="f2" cx="101" cy="115" r="9" a="p" t=".6,.3"/>',
		'play-yard': D + '<path class="s7" stroke-width="4" d="M34 120h92" a="d" t=".1,.3"/>'
			+ '<path class="s1" stroke-width="7" d="M48 120L63 48h34l15 72" a="d" t=".15,.5"/>'
			+ '<path class="s7" stroke-width="3" d="M71 48v40M89 48v40" a="d" t=".5,.3"/>'
			+ '<rect class="f3" x="65" y="88" width="30" height="8" rx="4" a="p" t=".7,.3"/>'
			+ '<circle class="f3" cx="120" cy="44" r="10" a="p" t=".6,.3"/>',
		lift: D + '<rect class="f1" x="48" y="32" width="64" height="96" rx="9" a="p" t=".1,.35"/>'
			+ '<rect class="f5" x="55" y="54" width="24" height="68" a="r" t=".35,.3"/><rect class="f5" x="81" y="54" width="24" height="68" a="r" t=".42,.3"/>'
			+ '<path class="f3" d="M67 47l6-8 6 8z" a="p" t=".65,.3"/><path class="f3" d="M81 39l6 8 6-8z" a="p" t=".72,.28"/>',
		box: D + '<path class="f1" d="M44 70h72v44a7 7 0 0 1-7 7H51a7 7 0 0 1-7-7z" a="p" t=".1,.35"/>'
			+ '<rect class="f3" x="37" y="52" width="86" height="20" rx="6" a="r" t=".35,.3"/>'
			+ '<path class="s4" stroke-width="5" d="M80 54v16" a="d" t=".6,.25"/>'
			+ '<rect class="f6" x="66" y="86" width="28" height="11" rx="4" a="p" t=".7,.3"/>',
		shop: D + '<rect class="f1" x="46" y="66" width="68" height="56" a="p" t=".1,.35"/>'
			+ '<rect class="f6" x="54" y="84" width="24" height="20" rx="2" a="p" t=".5,.3"/>'
			+ '<rect class="f5" x="86" y="84" width="20" height="38" rx="2" a="r" t=".55,.3"/>'
			+ '<path class="f3" d="M38 62l9-24h66l9 24z" a="r" t=".3,.3"/>'
			+ '<path class="f4" d="M38 62a10.500 10.500 0 0 0 21 0a10.500 10.500 0 0 0 21 0a10.500 10.500 0 0 0 21 0a10.500 10.500 0 0 0 21 0z" a="p" t=".6,.35"/>',
		school: D + '<rect class="f1" x="46" y="70" width="68" height="52" a="p" t=".1,.35"/>'
			+ '<path class="f3" d="M36 72l44-30 44 30z" a="r" t=".3,.3"/>'
			+ '<path class="s7" stroke-width="3.500" d="M80 44V26" a="d" t=".55,.2"/>'
			+ '<path class="f4" d="M80 26h15l-4 5.500 4 5.500H80z" a="p" t=".7,.3"/>'
			+ '<rect class="f5" x="71" y="94" width="18" height="28" rx="2" a="r" t=".5,.3"/>'
			+ '<rect class="f6" x="53" y="82" width="11" height="11" rx="2" a="p" t=".6,.25"/><rect class="f6" x="96" y="82" width="11" height="11" rx="2" a="p" t=".66,.25"/>',
		kinder: D + '<rect class="f1" x="43" y="84" width="35" height="35" rx="6" a="p" t=".1,.3"/>'
			+ '<rect class="f3" x="82" y="84" width="35" height="35" rx="6" a="p" t=".25,.3"/>'
			+ '<rect class="f2" x="62" y="46" width="35" height="35" rx="6" a="r" t=".4,.3"/>'
			+ '<circle class="f6" cx="60.500" cy="101.500" r="6" a="p" t=".6,.25"/><path class="f1" d="M99.500 92l9 16h-18z" a="p" t=".67,.25"/><rect class="f3" x="73" y="57" width="13" height="13" rx="2" a="p" t=".74,.25"/>',
		bus: D + '<rect class="f1" x="36" y="48" width="88" height="64" rx="13" a="r" t=".1,.4"/>'
			+ '<rect class="f5" x="45" y="58" width="70" height="24" rx="5" a="p" t=".4,.3"/>'
			+ '<path class="s3" stroke-width="6" d="M40 94h80" a="d" t=".5,.35"/>'
			+ '<circle class="f2" cx="57" cy="113" r="10" a="p" t=".6,.3"/><circle class="f2" cx="103" cy="113" r="10" a="p" t=".66,.3"/>'
			+ '<circle class="f6" cx="57" cy="113" r="3.500" a="p" t=".75,.25"/><circle class="f6" cx="103" cy="113" r="3.500" a="p" t=".78,.22"/>',
		cart: D + '<circle class="f3" cx="76" cy="58" r="10" a="r" t=".5,.3"/><rect class="f4" x="90" y="46" width="16" height="20" rx="3" a="r" t=".58,.3"/>'
			+ '<path class="f1" d="M48 62h74l-10 38H58z" a="p" t=".15,.35"/>'
			+ '<path class="s1" stroke-width="6" d="M30 48h11l7 14" a="d" t=".1,.3"/>'
			+ '<path class="s6" stroke-width="3" d="M70 70v22M85 70v22M100 70v22" a="d" t=".6,.3"/>'
			+ '<circle class="f4" cx="66" cy="114" r="7.500" a="p" t=".7,.28"/><circle class="f4" cx="104" cy="114" r="7.500" a="p" t=".74,.26"/>',
		park: D + '<path class="s7" stroke-width="4" d="M38 122h84" a="d" t=".1,.3"/>'
			+ '<rect class="f4" x="75" y="84" width="10" height="38" rx="3" a="r" t=".2,.3"/>'
			+ '<circle class="fg2" cx="61" cy="78" r="17" a="p" t=".4,.3"/><circle class="fg2" cx="99" cy="78" r="17" a="p" t=".48,.3"/>'
			+ '<circle class="fg" cx="80" cy="62" r="27" a="p" t=".55,.35"/>',
		clinic: D + '<rect class="f1" x="42" y="48" width="76" height="74" rx="10" a="p" t=".1,.35"/>'
			+ '<rect class="f3" x="71" y="62" width="18" height="46" rx="4" a="p" t=".45,.3"/><rect class="f3" x="57" y="76" width="46" height="18" rx="4" a="p" t=".55,.3"/>',
		cam: D + '<rect class="f1" x="36" y="56" width="64" height="50" rx="11" a="p" t=".1,.35"/>'
			+ '<path class="f2" d="M100 74l24-13v40l-24-13z" a="r" t=".4,.3"/>'
			+ '<circle class="f3" cx="52" cy="71" r="5.500" a="p" t=".65,.3"/>',
	};
	const illSvg = ( name ) => {
		const body = ILL[ name ].replace( / a="(\w)" t="([\d.]+),([\d.]+)"/g,
			( _, a, s, l ) => ` data-a="${ a }"${ a === 'd' ? ' pathLength="1"' : '' } style="--a:${ s };--b:${ l }"` );
		return `<svg class="ill" viewBox="0 0 160 160" aria-hidden="true">${ body }</svg>`;
	};

	/* --------------------------------------------- scroll-driven entrances
	 * Each item has a trigger element and a range of the screen height: its
	 * progress is 0 while the trigger's top is below `from` and 1 once it is
	 * above `to`, eased, and follows the scroll with a short lag in both
	 * directions. `d` delays an item inside its range, so the pieces of a
	 * group enter in turn. In a section that fits one screen everything is
	 * also complete by the time the section has settled into place. */
	const sp = [];
	const probe = document.createElement( 'div' );    // the screen's height, the toolbar's comings and goings left out
	probe.style.cssText = 'position:fixed;top:0;bottom:0;left:0;width:0;visibility:hidden;pointer-events:none';
	document.body.appendChild( probe );
	function add( el, trig, d, opt ) {
		opt = opt || {};
		const it = { el, trig: trig || el, group: trig || el, d: d || 0, from: opt.from || .98, to: opt.to || .72,
			sec: opt.sec === false ? null : ( trig || el ).closest( 'section' ), prop: opt.prop || '--p', fn: opt.fn,
			lag: opt.lag, linear: opt.linear, piece: ! opt.prop && ! opt.fn, rv: opt.rv || null, cur: - 1, target: 0 };
		sp.push( it );
		return it;
	}
	function piece( el, trig, d, opt ) {
		if ( el.hasAttribute( 'data-sp' ) ) return;
		el.setAttribute( 'data-sp', el.classList.contains( 'btn' ) ? 'scale' : '' );
		add( el, trig, d, opt );
	}
	const CARD_ORDER = [ .3, 0, .45, .15, .6, .25 ];   // a grid's tiles come up out of order, not left to right

	/* A drawing or a glyph: its own progress, slower than the piece it sits
	 * in, so it is still building when the piece has arrived. */
	function drawn( el, trig, d ) {
		if ( el.__ip ) return;
		el.__ip = add( el, trig, d, { from: .95, to: .55, prop: '--ip', sec: false, lag: .1 } );
	}
	function icons( scope, k ) {
		scope.querySelectorAll( '.ico, .pin' ).forEach( ( box ) => {
			const use = box.querySelector( 'use' );
			const name = use && ( use.getAttribute( 'href' ) || '' ).replace( '#i-', '' );
			if ( name && ILL[ name ] ) { box.innerHTML = illSvg( name ); box.classList.add( 'has-ill' ); }
			const ill = box.querySelector( '.ill' );
			if ( ill ) drawn( ill, box, ( k || 0 ) * .06 );
		} );
		// the glyphs that stay glyphs
		scope.querySelectorAll( 'svg > use' ).forEach( ( use ) => {
			const svg = use.parentNode;
			if ( svg.closest( '.btn, button, a, summary, .ico, .pin' ) ) return;   // a control's arrow is not a drawing
			drawn( svg, svg, 0 );
		} );
	}

	/* A block (.rv) stays put and its children enter one after another, all
	 * measured from the block's top. A grid of tiles (.cells) keeps its tiles
	 * where they are - they are the grid's ruled lines - and what is IN each
	 * tile enters, the tiles out of order. */
	function block( el ) {
		if ( el.matches( '.cells' ) ) {
			[ ...el.children ].forEach( ( cell, k ) => {
				const d = CARD_ORDER[ k % CARD_ORDER.length ];
				[ ...cell.children ].forEach( ( c, j ) => piece( c, el, d + j * .05, { to: .45, rv: el } ) );
				icons( cell, k );
			} );
		} else {
			[ ...el.children ].forEach( ( c, i ) => piece( c, el, i * .1, { rv: el } ) );
			icons( el, 0 );
		}
	}
	const blocks = [ ...document.querySelectorAll( '.rv' ) ];
	blocks.forEach( block );
	// the symbols' shapes are drawn by length: give each a length of one
	document.querySelectorAll( 'symbol > *' ).forEach( ( n ) => n.setAttribute( 'pathLength', '1' ) );

	const ease = ( t ) => t < .5 ? 2 * t * t : 1 - Math.pow( - 2 * t + 2, 2 ) / 2;
	function apply( it, v ) {
		const was = it.cur;
		it.cur = v;
		if ( it.fn ) return it.fn( v );
		it.el.style.setProperty( it.prop, v.toFixed( 4 ) );
		/* (No `will-change` put on for the ride and taken off after, as that
		 * page has it: a piece that gains and loses a layer of its own is
		 * rastered at a whole pixel in one and a fraction in the other, and
		 * its text was seen to shift as it arrived.) */
		if ( it.piece ) {
			// the block's figures count up as its first piece comes (site.js listens)
			if ( it.rv && v > 0 && was <= 0 && ! it.rv.__in ) { it.rv.__in = true; it.rv.dispatchEvent( new CustomEvent( 'rvin', { bubbles: true } ) ); }
		}
	}

	/* Positions are measured once (and again when the layout changes), as
	 * distances from the top of the page, so scrolling reads one rect a frame. */
	let H = 0, docH = 0;
	const narrow = matchMedia( '(max-width:1099px)' );
	function cache() {
		const doc = root.getBoundingClientRect();
		H = probe.getBoundingClientRect().height; docH = doc.height;
		/* Stacked to one column a group is often taller than the screen, and a
		 * piece measured from the group's top would have entered long before
		 * it is seen: there every piece enters on its own position. */
		const solo = narrow.matches;
		sp.forEach( ( it ) => {
			if ( it.piece ) { it.solo = solo && it.group !== it.el; it.trig = solo ? it.el : it.group; }
			// a piece that has not finished entering sits up to 40 px low: measure where it will rest
			const shift = it.piece && it.trig === it.el ? ( 1 - Math.max( 0, it.cur ) ) * 40 : 0;
			it.top = it.trig.getBoundingClientRect().top - doc.top - shift;
			if ( it.sec ) { const sr = it.sec.getBoundingClientRect(); it.secTop = sr.top - doc.top; it.secH = sr.height; }
		} );
	}
	function measure() {
		const scrolled = - root.getBoundingClientRect().top;
		// a trigger near the end of the page never climbs to `to`: its range ends where it stops instead
		const left = docH - H - scrolled;
		sp.forEach( ( it ) => {
			const top = it.top - scrolled;
			const d = it.solo ? 0 : it.d;
			const end = Math.max( H * ( it.solo ? .72 : it.to ), top - left );
			const start = Math.max( H * it.from, end + H * .1 );
			let raw = ( start - top ) / ( start - end );
			// one-screen section: its top going from 75% to 25% of the screen completes everything in it
			if ( it.sec && it.secH <= H * 1.15 ) raw = Math.max( raw, ( H * .75 - ( it.secTop - scrolled ) ) / ( H * .5 ) );
			raw = Math.max( 0, Math.min( 1, raw ) );
			const t = Math.max( 0, Math.min( 1, raw * ( 1 + d ) - d ) );
			it.target = it.linear ? t : ease( t );
			// a piece that came in on the clock as the page opened follows the scroll from here on
			if ( it.latched && it.cur === 1 && t < 1 ) it.latched = false;
		} );
	}
	let raf = null;
	/* How fast a piece catches up with the scroll. 1 (no lag) once the
	 * scrolling itself is eased; a finger's scroll is reported a frame late
	 * already, so there the catch-up is quick. */
	let LAG = touch ? .35 : .12;
	function frame() {
		let moving = false;
		const now = performance.now();
		sp.forEach( ( it ) => {
			if ( it.latched ) {
				// played on the clock where the page opened: .65 s, fast at first and settling
				if ( it.cur === 1 ) return;
				const t = ( now - it.at ) / ( it.piece ? 650 : 1100 );
				if ( t > 0 ) apply( it, t >= 1 ? 1 : 1 - Math.pow( 1 - t, 3 ) );
				if ( t < 1 ) moving = true;
				return;
			}
			const diff = it.target - it.cur;
			if ( ! diff ) return;
			const lag = it.lag || LAG;                 // a drawing asks for its own, slower catch-up
			if ( it.cur < 0 || lag === 1 || Math.abs( diff ) < .002 ) apply( it, it.target );
			else { apply( it, it.cur + diff * lag ); moving = true; }
		} );
		raf = moving ? requestAnimationFrame( frame ) : null;
	}
	const update = () => { measure(); if ( ! raf ) raf = requestAnimationFrame( frame ); };
	const relayout = () => { cache(); update(); };

	if ( reduce ) { sp.forEach( ( it ) => apply( it, 1 ) ); return; }

	/* Where the page opens - a refresh half way down as much as the top: what
	 * is already on screen comes in on the clock, piece after piece a tenth
	 * of a second apart, and the drawings in them build; everything else
	 * starts where the scroll has it. */
	cache(); measure();
	{
		let open = performance.now() + 100;
		const openEnd = open + 800, openTop = root.getBoundingClientRect().top;
		sp.forEach( ( it ) => {
			if ( it.top + openTop > - 40 && it.target >= 1 ) {
				it.latched = true; apply( it, 0 );
				if ( it.piece ) { it.at = Math.min( open, openEnd ); open += 100; } else it.at = Math.min( open, openEnd ) + 150;
			} else apply( it, it.target );
		} );
	}
	raf = requestAnimationFrame( frame );
	addEventListener( 'scroll', update, { passive: true } );
	/* A phone's toolbar slides away and back while the page scrolls, and the
	 * window reports a new height each time: re-measuring on that would shift
	 * every piece mid-scroll, so on a touch screen only a new width counts. */
	let width = innerWidth;
	addEventListener( 'resize', () => { if ( touch && innerWidth === width ) return; width = innerWidth; relayout(); } );
	addEventListener( 'load', relayout );
	if ( 'ResizeObserver' in window ) new ResizeObserver( relayout ).observe( document.body );   // late layout shifts: fonts, pictures, prices

	/* Blocks the page fills in later (the price cards, the partners) and
	 * rewrites on a language switch: a block that has not come in yet takes
	 * its new children as pieces; one that has is left as the page wrote it. */
	if ( 'MutationObserver' in window ) {
		let due = false;
		const mo = new MutationObserver( ( list ) => {
			if ( due || ! list.some( ( m ) => m.addedNodes.length ) ) return;
			due = true;
			requestAnimationFrame( () => {
				due = false;
				blocks.forEach( ( el ) => { if ( ! el.__in ) block( el ); } );
				relayout();
			} );
		} );
		blocks.forEach( ( el ) => mo.observe( el, { childList: true, subtree: true } ) );
	}

	/* ------------------------------------------------- where the page is
	 * The header's links follow the scroll: the section under the header is
	 * the one marked, and the address carries its name, so a link copied half
	 * way down the page opens there (owner, 2026-12-16: "when I scroll the
	 * nav must change dynamically - the hash too"). `#flats` is not a place
	 * on the page - it is the popup - and the 3D views keep their own
	 * addresses, so nothing is written while one of them is up. */
	{
		const spots = [ ...document.querySelectorAll( '#nav a[href^="#"]' ) ]
			.map( ( a ) => ( { a, id: a.getAttribute( 'href' ).slice( 1 ), el: document.getElementById( a.getAttribute( 'href' ).slice( 1 ) ) } ) )
			.filter( ( x ) => x.el && x.id !== 'flats' );
		let now = null, due = false;
		const spy = () => {
			due = false;
			if ( document.body.matches( '.avail, .scene2, .floorview, .flatview, .walkview' ) || /^#flat/.test( location.hash ) ) return;
			const line = ( parseFloat( getComputedStyle( root ).scrollPaddingTop ) || 62 ) + innerHeight * .3;
			let cur = null;
			for ( const x of spots ) if ( x.el.getBoundingClientRect().top <= line ) cur = x;
			// past the last of them (the foot) it stays on the last; above the first there is none
			if ( cur === now ) return;
			now = cur;
			spots.forEach( ( x ) => { if ( x === cur ) x.a.setAttribute( 'aria-current', 'true' ); else x.a.removeAttribute( 'aria-current' ); } );
			const hash = cur ? '#' + cur.id : '';
			if ( location.hash !== hash ) { try { history.replaceState( history.state, '', location.pathname + location.search + hash ); } catch ( e ) { /* a file:// page */ } }
		};
		addEventListener( 'scroll', () => { if ( ! due ) { due = true; requestAnimationFrame( spy ); } }, { passive: true } );
		addEventListener( 'load', () => setTimeout( spy, 600 ) );
	}

	/* ------------------------------------------------- a link down the page
	 * It lands on the section's first line, not on its top edge: a section
	 * opens with a hundred pixels of air, and stopping at the edge left that
	 * air under the header with the words a long way down (owner, 2026-12-16:
	 * "scroll further down - and the header's height"). So the stop is where
	 * the section's padding ends, less the header and a little room; never
	 * above the section's own top. The wheel's ease carries it when Lenis is
	 * in, the browser's own smooth scroll when not (a touch screen). */
	let glide = ( y ) => window.scrollTo( { top: y, behavior: reduce ? 'auto' : 'smooth' } );
	const ROOM = 28;
	document.addEventListener( 'click', ( e ) => {
		const a = e.target.closest && e.target.closest( 'a[href^="#"]' );
		const id = a && a.getAttribute( 'href' ).slice( 1 );
		const to = id && id !== 'flats' && document.getElementById( id );
		if ( ! to || e.defaultPrevented || ! to.matches( 'main > section, footer' ) ) return;
		e.preventDefault();
		const head = document.getElementById( 'head' ), hh = head ? head.getBoundingClientRect().height : 0;
		const top = to.getBoundingClientRect().top + scrollY, pad = parseFloat( getComputedStyle( to ).paddingTop ) || 0;
		glide( Math.round( Math.max( top, top + pad - hh - ROOM ) ) );
		history.pushState( null, '', a.getAttribute( 'href' ) );
	} );

	/* ------------------------------------------------- the eased wheel
	 * Lenis, as on that page: every wheel event, mouse or trackpad, eased the
	 * same way; it moves the real scroll position, so everything above keeps
	 * following it. Touch screens scroll natively and do not load it. It
	 * keeps out of whatever scrolls by itself (the flats list, the menu, a
	 * panel) and out of the 3D views, where the wheel is the camera's. */
	if ( touch ) return;
	const idle = ( fn ) => {
		const go = () => ( 'requestIdleCallback' in window ) ? requestIdleCallback( fn, { timeout: 2000 } ) : setTimeout( fn, 300 );
		if ( document.readyState === 'complete' ) go(); else addEventListener( 'load', go );
	};
	const own = ( node ) => {
		if ( document.body.matches( '.floorview, .flatview, .walkview, .scene2, .menu' ) ) return true;
		for ( let n = node; n && n !== document.body && n.nodeType === 1; n = n.parentNode ) {
			const oy = getComputedStyle( n ).overflowY;
			if ( ( oy === 'auto' || oy === 'scroll' ) && n.scrollHeight > n.clientHeight + 1 ) return true;
			if ( getComputedStyle( n ).position === 'fixed' && n.id !== 'head' ) return true;
		}
		return false;
	};
	const lib = document.createElement( 'script' );
	lib.onload = () => {
		if ( ! window.Lenis ) return;
		root.style.scrollBehavior = 'auto';     // Lenis does the easing; the native one would fight it
		const lenis = window.__lenis = new window.Lenis( { autoRaf: true, lerp: .28, wheelMultiplier: 1.25, prevent: own,
			virtualScroll: ( d ) => ! ( d.event && d.event.defaultPrevented ) } );   // a wheel the scene has taken (zoom) is not the page's
		LAG = 1;                                // the scroll is eased already: a second lag makes the page feel heavy
		/* A jump that is not the wheel's - Home, End, a script's scrollTo or
		 * scrollIntoView - made while the wheel's ease was still running was
		 * swallowed: Lenis finished its ease and stayed there, or the page
		 * showed both positions on alternate frames. Each of them first tells
		 * Lenis that where the page is now is where it is going. */
		let busy = false;                       // Lenis's own writes go through window.scrollTo too
		const settle = () => { lenis.stop(); lenis.start(); };
		const raf0 = lenis.raf.bind( lenis );
		lenis.raf = ( t ) => { busy = true; try { raf0( t ); } finally { busy = false; } };
		addEventListener( 'keydown', ( e ) => { if ( /^(Home|End|PageUp|PageDown| |ArrowUp|ArrowDown)$/.test( e.key ) ) settle(); }, true );
		const st = window.scrollTo.bind( window ), siv = Element.prototype.scrollIntoView;
		window.scrollTo = ( ...a ) => { if ( ! busy ) settle(); st( ...a ); };
		Element.prototype.scrollIntoView = function ( ...a ) { settle(); return siv.apply( this, a ); };
		glide = ( y ) => lenis.scrollTo( y );
	};
	idle( () => { lib.src = 'https://cdn.jsdelivr.net/npm/lenis@1.3.4/dist/lenis.min.js'; document.head.appendChild( lib ); } );
} )();
