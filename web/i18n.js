/* ===================================================================== *
 *  Georgian, and the machinery that puts it on the page.
 *
 *  THE KEY IS THE ENGLISH. index.html carries the prose, and it stays
 *  the source of truth: this file maps the markup as authored there,
 *  with its whitespace collapsed, to the same markup in Georgian. No
 *  `data-t` attributes anywhere, nothing to keep in step by hand, and a
 *  key that stops matching - because somebody edited the English - falls
 *  back to the English, which is the safe way for a translation to fail.
 *
 *  WHOLE ELEMENTS, NOT TEXT NODES. Half the sentences on this page have
 *  a fact in the middle of them: "<project> is a finished residential
 *  building by LP Group in <district>". Translated a fragment at a time
 *  that comes out as Georgian words in English order, because Georgian
 *  does not put the pieces where English does. So the unit is the whole
 *  element - its markup, its `data-v` spans and all - and the Georgian
 *  side is free to move them. `fill()` runs afterwards and drops the
 *  facts into wherever the Georgian put them.
 *
 *  MTAVRULI IS A FONT HERE, NOT A CASE. BPG Nino Mtavruli draws capital
 *  Georgian at the ordinary lower-case code points, so the capitals on
 *  titles are the font and not the text: every string in this file stays
 *  readable, searchable, copyable Mkhedruli. What `applyTitleFont` does
 *  is mark the elements that should be in that face - exactly the ones
 *  whose computed style says `uppercase`, because the design has already
 *  decided there what a title is, and Mtavruli is what Georgian uses
 *  where Latin uses capitals. Fifty-five rules set it; a hand-written
 *  list of them goes stale, the computed style cannot.
 *
 *  Changing the text instead - `toUpperCase()` does map Mkhedruli to the
 *  Mtavruli block - would push every title off this font and back onto
 *  Noto, which is the one thing it must not do.
 * ===================================================================== */

export const LANGS = [ 'ka', 'en' ];
export const DEFAULT_LANG = 'ka';


/* ------------------------------------------------------------ the words
 * Left: index.html's own markup, whitespace collapsed. Right: the same
 * in Georgian. Anything not here stays English. */
export const KA = {

	/* ---------------------------------------------------------- header */
	'LP': 'LP',
	'LP Group<small data-v="projectLine">Todria 11 · Rustavi</small>':
		'ელპი ჯგუფი<small data-v="projectLine"></small>',
	'About': 'შესახებ',
	'Location': 'მდებარეობა',
	'Flats': 'ბინები',
	'Prices': 'ფასები',
	'Gallery': 'გალერეა',
	'Contacts': 'კონტაქტი',
	'Book a viewing': 'დაჯავშნეთ ვიზიტი',

	/* ------------------------------------------------------------ hero */
	'LP Group ·': 'ელპი ჯგუფი ·',
	'Ready to move in': 'შესახლებისთვის მზადაა',
	'The building is ready.<br><em>Your flat is waiting.</em>':
		'შენობა მზადაა.<br><em>თქვენი ბინა გელოდებათ.</em>',
	'No waiting and no construction risk. Choose a flat online, walk through it in 3D, and get the keys right after purchase.':
		'არც ლოდინი და არც სამშენებლო რისკი. აირჩიეთ ბინა ონლაინ, დაათვალიერეთ 3D-ში და მიიღეთ გასაღები შეძენისთანავე.',
	'← Back to the street': '← უკან, ქუჩაზე',
	'← Back to the building': '← უკან, შენობასთან',
	'← The whole floor': '← უკან, სართულზე',
	'The show flat · top floor, corner': 'საჩვენებელი ბინა · ბოლო სართული, კუთხის',
	'Floor<b data-v="tourFloor">12</b>': 'სართული<b data-v="tourFloor"></b>',
	'Area<b data-v="tourArea">77.7 m²</b>': 'ფართი<b data-v="tourArea"></b>',
	'Price<b data-v="tourPrice">$72,200</b>': 'ფასი<b data-v="tourPrice"></b>',
	'Choose flat': 'აირჩიეთ ბინა',
	'Drag to look · <b>W A S D</b> to walk · doors open as you come to them':
		'გადაათრიეთ მიმოსახედად · <b>W A S D</b> სიარულისთვის · კარები თავად იღება',
	'Living room': 'მისაღები',
	'Back to the flat': 'უკან, ბინაში',

	/* ---------------------------------------------------------- filter */
	'Rooms': 'ოთახი',
	'Any': 'ყველა',
	'Studio': 'სტუდია',
	'Floor from': 'სართული, დან',
	'Price up to': 'ფასი, მდე',
	'any': 'ყველა',
	'See them': 'ნახეთ ბინები',

	/* ----------------------------------------------------- the numbers */
	'Floors': 'სართული',
	'Residential floors, over shops and offices': 'საცხოვრებელი სართული, მაღაზიებისა და ოფისების ზემოთ',
	'Flats in two blocks, <span class="hi"><span data-v="available">17</span> still available</span>':
		'ბინა ორ ბლოკში, <span class="hi">მათგან <span data-v="available"></span> თავისუფალი</span>',
	'Flats, <span class="hi"><span data-v="available">17</span> still available</span>':
		'ბინა, <span class="hi">მათგან <span data-v="available"></span> თავისუფალი</span>',
	'Built': 'აშენებულია',
	'Right after<br>purchase': 'შეძენისთანავე',
	'Keys': 'გასაღები',
	'min': 'წთ',
	'To <span data-v="landmark">Tbilisi</span>': '<span data-v="landmark"></span>-მდე',

	/* --------------------------------------------------------- about */
	'About the project': 'პროექტის შესახებ',
	'A home you can see, touch and move into': 'სახლი, რომელსაც ხედავთ, ეხებით და სახლდებით',
	'<span data-v="project">Todria 11</span> is a finished residential building by LP Group in <span data-v="district">Todria</span>. The facade, lobby, lifts, courtyard and parking are complete. You buy exactly what you see — not a render.':
		'<span data-v="project"></span> — ელპი ჯგუფის დასრულებული საცხოვრებელი კორპუსი <span data-v="district"></span>ზე. ფასადი, ჰოლი, ლიფტები, ეზო და პარკინგი მზადაა. ყიდულობთ ზუსტად იმას, რასაც ხედავთ — და არა რენდერს.',
	'See available flats': 'იხილეთ თავისუფალი ბინები',
	'View in 3D': 'ნახეთ 3D-ში',
	'Finished, not promised': 'დასრულებული, და არა დაპირებული',
	'The building is complete. Visit any day and inspect your flat in person.':
		'შენობა დასრულებულია. მობრძანდით ნებისმიერ დღეს და ადგილზე დაათვალიერეთ თქვენი ბინა.',
	'Built to last': 'აშენებული ხანგრძლივად',
	'Energy-efficient facade': 'ენერგოეფექტური ფასადი',
	'The facade is insulated with EPS thermal insulation: high-quality insulation, energy efficiency and a comfortable home in every season of the year.':
		'შენობის ფასადი დათბუნებულია EPS თბოიზოლაციით, რაც უზრუნველყოფს მაღალი ხარისხის თბოიზოლაციას, ენერგოეფექტურობასა და კომფორტულ გარემოს წელიწადის ნებისმიერ სეზონზე.',
	'<span data-v="frame">Monolithic reinforced-concrete frame</span>, <span data-v="insulation">100&nbsp;mm mineral-wool facade insulation</span>, <span data-v="windows">REHAU double-glazed windows</span>. Quality you can check with your own eyes.':
		'<span data-v="frame"></span>, <span data-v="insulation"></span>, <span data-v="windows"></span>. ხარისხი, რომელსაც საკუთარი თვალით შეამოწმებთ.',
	'Smart layouts': 'გააზრებული გეგმარება',
	'Functionally planned spaces that make the most of every square metre.':
		'ფუნქციურად დაგეგმარებული სივრცეები, ფართობის მაქსიმალურად ეფექტური ათვისება.',
	'Offices · second floor': 'ოფისები · მეორე სართული',
	'Open terrace': 'ღია ტერასა',
	/* after a number Georgian keeps the noun singular: 12 ოფისი */
	'offices': 'ოფისი',
	'm²': 'მ²',
	'Modern commercial and office spaces with an open terrace': 'თანამედროვე კომერციული-საოფისე სივრცეები ღია ტერასით',
	'A modern working environment, natural light and a spacious terrace: room for business and for new opportunities.':
		'თანამედროვე სამუშაო გარემო, ბუნებრივი განათება და ვრცელი ტერასა — სივრცე ბიზნესისთვის და ახალი შესაძლებლობებით.',
	'Bright rooms, no wasted corridors, <span data-v="balconyLine">a balcony in every flat</span>.':
		'ნათელი ოთახები, უსარგებლო დერეფნების გარეშე, <span data-v="balconyLine"></span>.',
	'Everything you need, a short walk away': 'ყველაფერი საჭირო — ფეხით სავალ მანძილზე',
	'<span data-v="district">Todria</span> gives you quiet streets for family life and quick routes to the rest of <span data-v="city">Rustavi</span>.':
		'<span data-v="district"></span> გთავაზობთ წყნარ ქუჩებს ოჯახური ცხოვრებისთვის და სწრაფ მისასვლელს <span data-v="city"></span>ის დანარჩენ ნაწილამდე.',
	'Book a site visit': 'დაჯავშნეთ ადგილზე ვიზიტი',
	'Open in Maps': 'გახსენით რუკაზე',

	/* --------------------------------------------------- availability */
	'Availability': 'თავისუფალი ბინები',
	'Choose your flat — live availability': 'აირჩიეთ ბინა — სტატუსი რეალურ დროში',
	'<span data-v="flats">191</span> flats in two blocks with three entrances, on <span data-v="floors">9</span> floors over the shops and offices. Green is available, amber is reserved, grey is sold.':
		'<span data-v="flats"></span> ბინა ორ ბლოკში, სამი სადარბაზოთი, <span data-v="floors"></span> სართულზე, მაღაზიებისა და ოფისების ზემოთ. მწვანე — თავისუფალია, ყვითელი — დაჯავშნილი, ნაცრისფერი — გაყიდული.',
	'Click a floor on the building, then a flat on the plan. Green is available, amber is reserved, grey is sold.':
		'დააჭირეთ სართულს შენობაზე, შემდეგ კი ბინას გეგმაზე. მწვანე — თავისუფალია, ყვითელი — დაჯავშნილი, ნაცრისფერი — გაყიდული.',
	'<i class="dot-available"></i>Available': '<i class="dot-available"></i>თავისუფალი',
	'<i class="dot-reserved"></i>Reserved': '<i class="dot-reserved"></i>დაჯავშნილი',
	'<i class="dot-sold"></i>Sold': '<i class="dot-sold"></i>გაყიდული',
	'Change filters': 'შეცვალეთ ფილტრი',
	'Prices update live · confirm with a manager before purchase':
		'ფასები ახლდება რეალურ დროში · შეძენამდე დაადასტურეთ მენეჯერთან',
	'No flats match these filters. Change the floor or price range — or let a manager find one for you. <br><a class="btn btn--amber" href="#contacts">Ask a manager</a>':
		'ამ ფილტრებს ბინა არ შეესაბამება. შეცვალეთ სართული ან ფასის დიაპაზონი — ან მოძებნინეთ მენეჯერს. <br><a class="btn btn--amber" href="#contacts">ჰკითხეთ მენეჯერს</a>',
	'Ask a manager': 'ჰკითხეთ მენეჯერს',
	'Walk the show flat<b><svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M8 4.4v15.2L19 12z"></path></svg></b>':
		'დაათვალიერეთ საჩვენებელი ბინა<b><svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M8 4.4v15.2L19 12z"></path></svg></b>',
	'Can\'t decide?': 'ვერ წყვეტთ?',
	'Tell a manager what you are after — floor, rooms, budget — and they will come back with the two or three that fit.':
		'უთხარით მენეჯერს, რას ეძებთ — სართული, ოთახები, ბიუჯეტი — და ის შემოგთავაზებთ ორ-სამ შესაფერის ვარიანტს.',

	/* ------------------------------------------------------- amenities */
	'Amenities': 'ინფრასტრუქტურა',
	'Everything around your flat is finished too': 'თქვენი ბინის გარშემო ყველაფერი დასრულებულია',
	'Underground parking': 'მიწისქვეშა პარკინგი',
	'Your car stays dry, safe and close to the lift.':
		'თქვენი ავტომობილი მშრალად, უსაფრთხოდ და ლიფტთან ახლოს დგას.',
	'Secure entrance &amp; CCTV': 'დაცული შესასვლელი და ვიდეოკონტროლი',
	'Only residents and their guests get in.': 'შემოსვლა მხოლოდ მაცხოვრებლებსა და მათ სტუმრებს შეუძლიათ.',
	'Courtyard &amp; playground': 'ეზო და საბავშვო მოედანი',
	'Children play in sight of your windows.': 'ბავშვები თქვენი ფანჯრიდან დანახვად მანძილზე თამაშობენ.',
	'Modern lifts': 'თანამედროვე ლიფტები',
	'<span data-v="lifts">Torch</span>, quiet and fast.': '<span data-v="lifts"></span> — ჩუმი და სწრაფი.',
	'Storage rooms': 'სათავსოები',
	'Space for bikes, tyres and seasonal things.': 'ადგილი ველოსიპედების, საბურავებისა და სეზონური ნივთებისთვის.',
	'Shops downstairs': 'მაღაზიები პირველ სართულზე',
	'<span data-v="shopsLine">Pharmacy and a grocery</span> on the ground floor.':
		'<span data-v="shopsLine"></span> პირველ სართულზე.',
	'Flats are delivered in <b data-v="condition">green frame</b> condition.':
		'ბინები გადაეცემა <b data-v="condition"></b>ს მდგომარეობაში.',

	/* ---------------------------------------------------------- prices */
	'Prices &amp; payment': 'ფასები და გადახდა',
	'Clear prices. Flexible payment.': 'გამჭვირვალე ფასები. მოქნილი გადახდა.',
	'Every flat shows its price online, updated live. No calls needed to find out how much it costs.':
		'თითოეულ ბინას ფასი ონლაინ აწერია და რეალურ დროში ახლდება. ფასის გასაგებად დარეკვა საჭირო არ არის.',
	'Option one': 'პირველი ვარიანტი',
	'Full payment': 'სრული გადახდა',
	'Pay in full at signing and take <b><span data-v="discountFull">5</span>% off</b> the listed price.':
		'გადაიხადეთ სრულად ხელშეკრულების გაფორმებისას და მიიღეთ <b><span data-v="discountFull"></span>% ფასდაკლება</b> მითითებულ ფასზე.',
	'Option two': 'მეორე ვარიანტი',
	'Developer instalment': 'დეველოპერის განვადება',
	'<b><span data-v="downPct">30</span>% down</b>, the rest over <b><span data-v="months">24</span> months</b> at <b>0%</b> interest. Arranged in our own sales office, no bank involved.':
		'<b><span data-v="downPct"></span>% პირველადი შენატანი</b>, დანარჩენი <b><span data-v="months"></span> თვეში</b>, <b>0%</b> პროცენტით. ფორმდება ჩვენსავე გაყიდვების ოფისში, ბანკის გარეშე.',
	'Option three': 'მესამე ვარიანტი',
	'Mortgage': 'იპოთეკა',
	'With our partner banks. We help with the paperwork.':
		'ჩვენს პარტნიორ ბანკებთან. დოკუმენტაციაში დაგეხმარებით.',
	'Calculator': 'კალკულატორი',
	'See your monthly payment': 'გაიგეთ ყოველთვიური გადასახადი',
	'Flat price': 'ბინის ფასი',
	'Down payment': 'პირველადი შენატანი',
	'Term': 'ვადა',
	'Monthly payment': 'ყოველთვიური გადასახადი',
	'Developer instalment at 0% interest.<br> <span id="c-note"></span>':
		'დეველოპერის განვადება 0% პროცენტით.<br> <span id="c-note"></span>',
	'Only <b><span data-v="available">17</span> ready flats</b> left in <span data-v="project">Todria 11</span>':
		'<span data-v="project"></span>ში დარჩა სულ <b><span data-v="available"></span> მზა ბინა</b>',
	'Get the full price list': 'მიიღეთ სრული ფასების სია',

	/* --------------------------------------------------------- gallery */
	'Real photos &amp; video': 'რეალური ფოტო და ვიდეო',
	'Real photos. No renders.': 'რეალური ფოტოები. რენდერების გარეშე.',
	'Every image here was taken on site. Come and compare for yourself.':
		'ყველა ფოტო ადგილზეა გადაღებული. მობრძანდით და თავად შეადარეთ.',
	'Book a viewing — today or this weekend': 'დაჯავშნეთ ვიზიტი — დღესვე ან შაბათ-კვირას',

	/* ------------------------------------------------------- developer */
	'About the developer': 'დეველოპერის შესახებ',
	/* The slogan, the positioning line and the three values are the brand
	 * strategy's own Georgian (docs/brand-strategy.txt), said as "we". */
	'We build quality living space': 'ვაშენებთ ხარისხიან საცხოვრებელ სივრცეს',
	'LP Group is a trusted, responsible developer. We build quality homes for families who want a safe, stable and calm place to live. <span data-v="project">Todria 11</span> is the proof — finished and standing.':
		'ელპი ჯგუფი სანდო და პასუხისმგებლიანი დეველოპერია. ვქმნით ხარისხიან საცხოვრებელ სივრცეს ოჯახებისთვის, რომლებიც ეძებენ უსაფრთხო, სტაბილურ და მშვიდ გარემოს. <span data-v="project"></span> ამის დადასტურებაა — დასრულებული და მდგარი.',
	'Quality': 'ხარისხი',
	'No compromise at the cost of quality. Every material is chosen and tested for durability and stability.':
		'არანაირი კომპრომისი ხარისხის ხარჯზე. ყველა მასალა შერჩეული და დატესტილია გამძლეობასა და სტაბილურობაზე.',
	'Safety': 'უსაფრთხოება',
	'We build what we would live in ourselves. Every technical detail is doubly secured — simply meeting the standard is not enough for us.':
		'ვაშენებთ ისეთს, სადაც თავად ვიცხოვრებდით. ყველა ტექნიკური დეტალი ორმაგი დაზღვევით სრულდება — უბრალოდ სტანდარტის დაკმაყოფილება ჩვენთვის საკმარისი არ არის.',
	'Responsibility': 'პასუხისმგებლობა',
	'We answer for the whole process and for the long-term result — not only for the building, but for the place it stands in.':
		'პასუხს ვაგებთ სრულ პროცესსა და გრძელვადიან შედეგზე — არა მხოლოდ შენობაზე, არამედ გარემოზეც, სადაც ის დგას.',
	'Years in construction': 'წელი მშენებლობაში',
	'Buildings delivered': 'ჩაბარებული კორპუსი',
	'Families moved in': 'შესახლებული ოჯახი',

	/* ------------------------------------------------------------- FAQ */
	'FAQ': 'კითხვები',
	'Questions buyers ask us': 'კითხვები, რომელსაც მყიდველები გვისვამენ',
	'Anything not here, a manager will answer on the phone in a minute.':
		'რაც აქ არ წერია, მენეჯერი ტელეფონით წუთში გიპასუხებთ.',
	'Call us': 'დაგვირეკეთ',
	'Can I move in right away?': 'შემიძლია თუ არა მაშინვე შესახლება?',
	'Yes. The building is finished. After signing and payment you get the keys.':
		'დიახ. შენობა დასრულებულია. ხელშეკრულების გაფორმებისა და გადახდის შემდეგ იღებთ გასაღებს.',
	'What condition are the flats in?': 'რა მდგომარეობაში გადაეცემა ბინები?',
	'White frame.': 'თეთრი კარკასი.',
	'Green frame.': 'მწვანე კარკასი.',
	'Can I pay in instalments?': 'შესაძლებელია თუ არა განვადება?',
	'Yes: <span data-v="downPct">30</span>% down and the rest over <span data-v="months">24</span> months, at 0% interest.':
		'დიახ: <span data-v="downPct"></span>% პირველადი შენატანი და დანარჩენი <span data-v="months"></span> თვეში, 0% პროცენტით.',
	'Can I use a mortgage?': 'შემიძლია თუ არა იპოთეკით შეძენა?',
	'Yes, with <span data-v="banksLine">our partner banks</span>. Our manager helps with the documents.':
		'დიახ, <span data-v="banksLine"></span>-თან. ჩვენი მენეჯერი დოკუმენტაციაში დაგეხმარებათ.',
	'Is there parking?': 'არის თუ არა პარკინგი?',
	'Yes — underground, sold separately.': 'დიახ — მიწისქვეშა, იყიდება ცალკე.',
	'Can foreigners buy?': 'შეუძლიათ თუ არა უცხოელებს შეძენა?',
	'Yes, foreigners can own apartments in Georgia. We guide you through the process.':
		'დიახ, უცხო ქვეყნის მოქალაქეებს საქართველოში ბინის ფლობა შეუძლიათ. პროცესში სრულად გაგიწევთ თანხლებას.',
	'How do I see the flat?': 'როგორ ვნახო ბინა?',
	'Book a viewing and a manager will meet you on site.':
		'დაჯავშნეთ ვიზიტი და მენეჯერი ადგილზე დაგხვდებათ.',

	/* -------------------------------------------------------- contacts */
	'Come see your future home this week': 'მობრძანდით და ნახეთ თქვენი მომავალი სახლი ამ კვირაში',
	'Leave your number. A manager will call within <span data-v="callbackMinutes">15</span> minutes, send the price list and book a time that suits you.':
		'დატოვეთ ნომერი. მენეჯერი დაგირეკავთ <span data-v="callbackMinutes"></span> წუთში, გამოგიგზავნით ფასების სიას და დაჯავშნის თქვენთვის მოსახერხებელ დროს.',
	'Viewings seven days a week, at the hour that suits you.':
		'ვიზიტები კვირაში შვიდივე დღე, თქვენთვის მოსახერხებელ საათზე.',
	'The full price list, with every flat still available.':
		'სრული ფასების სია ყველა თავისუფალი ბინით.',
	'No pressure — walk the building and decide after.':
		'ზეწოლის გარეშე — დაათვალიერეთ კორპუსი და შემდეგ გადაწყვიტეთ.',
	'Name': 'სახელი',
	'Phone': 'ტელეფონი',
	'Flat you liked': 'ბინა, რომელიც მოგეწონათ',
	'Book my viewing': 'დამიჯავშნეთ ვიზიტი',
	'<svg width="15" height="15"><use href="#i-lock"></use></svg>We never share your number.':
		'<svg width="15" height="15"><use href="#i-lock"></use></svg>თქვენს ნომერს არავის გადავცემთ.',
	'Thank you!': 'გმადლობთ!',
	'We\'ll call you within <span data-v="callbackMinutes">15</span> minutes.':
		'დაგირეკავთ <span data-v="callbackMinutes"></span> წუთში.',

	/* ---------------------------------------------------------- footer */
	'LP Group': 'ელპი ჯგუფი',
	'We build quality living space. A finished residential building in <span data-v="district">Todria</span>, <span data-v="city">Rustavi</span>. Keys right after purchase.':
		'ვაშენებთ ხარისხიან საცხოვრებელ სივრცეს. დასრულებული საცხოვრებელი კორპუსი <span data-v="district"></span>ზე, <span data-v="city"></span>. გასაღები შეძენისთანავე.',
	'Sales office': 'გაყიდვების ოფისი',
	'The project': 'პროექტი',
	'Available flats': 'თავისუფალი ბინები',
	'Follow': 'გამოგვყევით',
	'Development by <a data-by="" href="https://systemctl.sh" target="_blank" rel="noopener noreferrer">LTD systemctl</a> · <a href="mailto:hello@systemctl.sh">hello@systemctl.sh</a>':
		'საიტის შემქმნელი: <a data-by="" href="https://systemctl.sh" target="_blank" rel="noopener noreferrer">შპს systemctl</a> · <a href="mailto:hello@systemctl.sh">hello@systemctl.sh</a>',
	'Facebook': 'Facebook',
	'The render, in detail': 'რენდერი დეტალურად',

	/* -------------------------------------------- what the pointer hears */
	'LP Group, home': 'ელპი ჯგუფი, მთავარი',
	'Sections': 'სექციები',
	'Menu': 'მენიუ',
	'The flats to the left': 'ბინები მარცხნივ',
	'The flats to the right': 'ბინები მარჯვნივ',
	'The room before': 'წინა ოთახი',
	'The next room': 'შემდეგი ოთახი',
	'The show flat, opened from above': 'საჩვენებელი ბინა, ზემოდან გახსნილი',
	'Your name': 'თქვენი სახელი',
	'Close': 'დახურვა',

	/* ------------------------------------------ the facts, from content.js
	 * `fill()` puts these on the page, so they are looked up by their own
	 * English rather than by the markup around them. Numbers, prices and
	 * URLs have no entry and fall through unchanged. */
	'Todria 11': 'თოდრია 11',
	'Todria': 'თოდრია',
	'Rustavi': 'რუსთავი',
	'Todria, Rustavi': 'თოდრია, რუსთავი',
	'Tbilisi': 'თბილისი',
	'Todria St. 11, Rustavi': 'თოდრიას ქ. 11, რუსთავი',
	'Mon–Sat, 10:00–19:00': 'ორშ–შაბ, 10:00–19:00',
	'Right after purchase': 'შეძენისთანავე',
	'Monolithic reinforced-concrete frame': 'მონოლითური რკინაბეტონის კარკასი',
	'100 mm mineral-wool facade insulation': 'ფასადის 100 მმ მინერალბამბის თბოიზოლაცია',
	'REHAU double-glazed windows': 'REHAU-ს ორმაგი შემინვის ფანჯრები',
	'a balcony in every flat': 'აივანი ყველა ბინაში',
	'white frame': 'თეთრი კარკასი',
	'green frame': 'მწვანე კარკასი',
	/* One line each side on purpose: an object KEY cannot be built out of
	 * two string literals and a plus, which is how the rest of this file
	 * would have wrapped it. */
	'White frame: plastered walls, screed floors, wiring and plumbing brought to every room, glazed windows and a steel entrance door. Ready for your own finish.':
		'თეთრი კარკასი: შელესილი კედლები, მოჭიმული იატაკი, ყველა ოთახში შეყვანილი ელექტროგაყვანილობა და სანტექნიკა, შემინული ფანჯრები და რკინის კარი. მზადაა თქვენი რემონტისთვის.',
	'Pharmacy and a grocery': 'აფთიაქი და სასურსათო მაღაზია',
	'School': 'სკოლა',
	'Kindergarten': 'საბავშვო ბაღი',
	'Bus stop': 'ავტობუსის გაჩერება',
	'Supermarket': 'სუპერმარკეტი',
	'Park': 'პარკი',
	'Clinic': 'კლინიკა',
	'TBC Bank': 'თიბისი ბანკი',
	'Bank of Georgia': 'საქართველოს ბანკი',
	'Liberty Bank': 'ლიბერთი ბანკი',
	/* BEDROOMS, which is what the English counts. "2-ოთახიანი" - the
	 * Georgian market's "two-room" - counts the living room too, so it
	 * named a 1-bedroom flat as a 2-bedroom one's neighbour; said as
	 * bedrooms the two languages now count the same rooms. */
	'1-bedroom': '1-საძინებლიანი',
	'2-bedroom': '2-საძინებლიანი',
	'3-bedroom': '3-საძინებლიანი',
	/* which way a flat looks: the page joins the plan's compass letters
	 * itself (`aspectText`), so every combination is covered by these five */
	'north': 'ჩრდილოეთი',
	'south': 'სამხრეთი',
	'east': 'აღმოსავლეთი',
	'west': 'დასავლეთი',
	' and ': ' და ',
	'a balcony or loggia in every flat': 'აივანი ან ლოჯია ყველა ბინაში',
	'Yes - {u} underground spaces on level -1, and {o} outdoor spaces around the building.':
		'დიახ — {u} მიწისქვეშა ადგილი -1 დონეზე და {o} ღია ადგილი შენობის გარშემო.',

	/* ------------------------------------------- what the page builds
	 * Templates, not sentences: `{n}` is a number and Georgian is free to
	 * put it wherever it belongs. See `tf`. */
	'Floor {n}': 'სართული {n}',
	'Floor': 'სართული',
	'{free} of {all} free': '{all}-დან {free} თავისუფალი',
	'from': 'დან',
	'{n} on the street line · all taken': '{n} ქუჩის მხარეს · ყველა დაკავებულია',
	'Look inside the ': 'შეიხედეთ — ',
	'{n} flats': '{n} ბინა',
	'Flats up to {n} m²': 'ბინები {n} მ²-მდე',
	'Flats over {n} m²': 'ბინები {n} მ²-ზე მეტი',
	'per square metre': 'კვადრატულ მეტრზე',
	'The rate is the same on every floor. It depends only on the flat\'s total area, balcony included.':
		'ფასი ყველა სართულზე ერთნაირია. ის მხოლოდ ბინის საერთო ფართზეა დამოკიდებული, აივნის ჩათვლით.',
	'{n} floors': '{n} სართული',
	'{n} on this floor': '{n} ამ სართულზე',
	'from {price} · {n} free': '{price}-დან · {n} თავისუფალი',
	'none left on this floor': 'ამ სართულზე აღარ არის',
	'flat {n}': 'ბინა {n}',
	'The show flat · ': 'საჩვენებელი ბინა · ',
	'floor {n}': 'სართული {n}',
	'{label}, {area} m²': '{label}, {area} მ²',
	'Floor ': 'სართული ',
	'{n} room': '{n} ოთახი',
	'Flat {n} · {label} · {area} m² · {price}': 'ბინა {n} · {label} · {area} მ² · {price}',
	'<b>{n}</b> flat matches': 'შეესაბამება <b>{n}</b> ბინა',
	'<b>{n}</b> flats match': 'შეესაბამება <b>{n}</b> ბინა',
	'{n} available now': '{n} ხელმისაწვდომია',
	'None left — ask about the next release': 'აღარ არის — იკითხეთ შემდეგი ეტაპი',
	'Licensed developer': 'ლიცენზირებული დეველოპერი',
	'Notary partner': 'პარტნიორი ნოტარიუსი',
	'Ask what else is free': 'იკითხეთ, რა არის თავისუფალი',
	'Reserve': 'დაჯავშნე',
	'Reserve flat {n}': 'დაჯავშნე ბინა {n}',
	'This flat is sold': 'ეს ბინა გაყიდულია',
	'Send': 'გაგზავნა',
	'{n} months': '{n} თვე',
	'{down} down, {rest} over {n} months.': '{down} პირველადი შენატანი, დანარჩენი {rest} — {n} თვეში.',
	'{n} of {all}': '{all}-დან {n}',
	'Floor {n} of {all}': 'სართული {n} ({all}-დან)',
	'{n} flats · all taken': '{n} ბინა · ყველა დაკავებულია',
	'block {b}': 'ბლოკი {b}',
	'Flat {n}': 'ბინა {n}',
	'Flat': 'ბინა',
	'Block': 'ბლოკი',
	'Entrance': 'სადარბაზო',
	'Block {b} · entrance {e}': 'ბლოკი {b} · სადარბაზო {e}',
	'{b} · entr. {e}': '{b} · სად. {e}',
	'Area': 'ფართი',
	'{inner} + {balcony} m²': '{inner} + {balcony} მ²',
	'flat {n}, floor {f}, block {b}': 'ბინა {n}, სართული {f}, ბლოკი {b}',
	'flat {n}, floor {f}': 'ბინა {n}, სართული {f}',
	'Bedrooms': 'საძინებელი',
	'Show': 'ჩვენება',
	'All': 'ყველა',
	'Type': 'ტიპი',
	'Price': 'ფასი',
	'Status': 'სტატუსი',
	'<b>{n}</b> of {all} flats': '{all}-დან <b>{n}</b> ბინა',
	'Plan of the flat': 'ბინის გეგმა',
	'This layout, furnished': 'ეს გეგმარება, ავეჯით',
	'See it in 3D': 'ნახეთ 3D-ში',
	'Walk the show flat': 'დაათვალიერეთ საჩვენებელი ბინა',
	'Living area': 'საცხოვრებელი ფართი',
	'Loggia': 'ლოჯია',
	'Total': 'სულ',
	'Not decided yet': 'ჯერ არ გადამიწყვეტია',
	'Please tell us your name.': 'გთხოვთ, მიუთითოთ სახელი.',
	'A phone number we can call back on.': 'ტელეფონის ნომერი, რომელზეც დაგირეკავთ.',
	'We could not send this. Please try again, or call {phone}.': 'გაგზავნა ვერ მოხერხდა. გთხოვთ, სცადოთ ხელახლა ან დაგვირეკოთ: {phone}.',

	/* the flat card's own rows, and the three statuses */
	'Available': 'თავისუფალი',
	'Reserved': 'დაჯავშნილი',
	'Sold': 'გაყიდული',
	'Aspect': 'ხედი',
	'Balcony': 'აივანი',
	'Condition': 'მდგომარეობა',
	'Yes': 'დიახ',
	'No': 'არა',

	/* the rooms of the show flat, as app.js names them */
	'Kitchen & dining': 'სამზარეულო და სასადილო',
	'Master bedroom': 'საძინებელი',
	'Bedroom 2': 'მეორე საძინებელი',
	'Bathroom': 'სველი წერტილი',
	'Hall': 'ჰოლი',
	'Living balcony': 'მისაღების აივანი',
	'Bedroom balcony': 'საძინებლის აივანი',

	/* the real building's floor view: offices, and a room the plan left
	 * unnamed (plan_meta has nine), and the rooms' own names where
	 * rooms_lite.json has no Georgian for them */
	'Office': 'ოფისი',
	'Offices': 'ოფისები',
	'Office {n}': 'ოფისი {n}',
	'Office space': 'საოფისე ფართი',
	'Room': 'ოთახი',
	'Living room with kitchen': 'მისაღები სამზარეულოთი',
	'Bedroom': 'საძინებელი',
	'Bedroom 1': 'პირველი საძინებელი',
	'Bedroom 3': 'მესამე საძინებელი',
	'Bathroom 1': 'პირველი სველი წერტილი',
	'Bathroom 2': 'მეორე სველი წერტილი',
	'Studio room': 'სტუდიო',
	'Storage': 'სათავსო',
	'WC': 'ტუალეტი',

	/* on foot (app.js "walking the building") */
	'Walk it': 'გაიარეთ ფეხით',
	'Walk in': 'შედით',
	'Walk in: <a href="#walk-C1" data-walkin="1">Entrance 1</a> <a href="#walk-C2" data-walkin="2">Entrance 2</a> <a href="#walk-C3" data-walkin="3">Entrance 3</a>':
		'შედით შენობაში: <a href="#walk-C1" data-walkin="1">სადარბაზო 1</a> <a href="#walk-C2" data-walkin="2">სადარბაზო 2</a> <a href="#walk-C3" data-walkin="3">სადარბაზო 3</a>',
	'Entrance {k}': 'სადარბაზო {k}',
	'Terrace stairs': 'ტერასის კიბე',
	'Click to walk in': 'დააწკაპუნეთ შესასვლელად',
	'Click to see the floor': 'დააწკაპუნეთ სართულის სანახავად',
	'The 3D view is loading': 'იტვირთება 3D ვიზუალი',
	'Opening floor {n}': 'იხსნება სართული {n}',
	'Opening the floor': 'იხსნება სართული',
	'Loading the plan and the flats': 'იტვირთება სართულის გეგმა და ბინები',
	'Preparing the 3D scene': 'ვამზადებთ 3D სცენას',
	'Starting the graphics engine': 'ვრთავთ გრაფიკულ ძრავას',
	'Painting the sky and the daylight': 'ვხატავთ ცასა და დღის შუქს',
	'Downloading the building': 'იტვირთება შენობის მოდელი',
	'Laying the materials: brick, glass, asphalt': 'ვადებთ მასალებს: აგური, მინა, ასფალტი',
	'Assembling the street and the terrace': 'ვაწყობთ ქუჩასა და ტერასას',
	'Final touches: shadows and reflections': 'ბოლო შტრიხები: ჩრდილები და ანარეკლები',
	'Free: {n}': 'თავისუფალია {n}',
	'Sold: {n}': 'გაყიდულია {n}',
	'Choose a floor:': 'აირჩიეთ სართული:',
	'The floor below': 'ქვედა სართული',
	'The floor above': 'ზედა სართული',
	'Leave': 'გასვლა',
	'Ground floor': 'პირველი სართული',
	'Ground': 'პ',
	'Roof': 'სახურავი',
	'Corridor': 'დერეფანი',
	'Entrance hall': 'შესასვლელი ჰოლი',
	'Stairs': 'კიბე',
	'Stair head': 'კიბის თავი',
	'Lift': 'ლიფტი',
	'Terrace': 'ტერასა',
	'Commercial floor': 'კომერციული ფართი',
	'Street': 'ქუჩა',
	'Doorway': 'კარი',
	'Click, then move the mouse to look (Esc frees the cursor) · <b>W A S D</b> to walk · <b>Shift</b> to hurry · on a phone the left thumb walks':
		'დააწკაპუნეთ და მაუსით მიმოიხედეთ (Esc — კურსორი) · <b>W A S D</b> — სიარული · <b>Shift</b> — აჩქარება · ტელეფონზე მარცხენა თითით დადიხართ',

	'Left stick walks · right stick looks · push to the rim to hurry':
		'მარცხენა ჯოისტიკი — სიარული · მარჯვენა — მიმოხედვა · ბოლომდე მიწევა — აჩქარება',

	'Pick a flat on the left and its plan, aspect and price appear here. Everything green can be seen on site today.':
		'აირჩიეთ ბინა მარცხნივ და აქ გამოჩნდება მისი გეგმა, ხედი და ფასი. ყველა მწვანე ბინის ნახვა დღესვე შეგიძლიათ ადგილზე.',

	/* the gallery's own tabs, which are the keys of SITE.gallery */
	'Facade': 'ფასადი',
	'Lobby': 'ჰოლი',
	'Courtyard': 'ეზო',
	'Flats': 'ბინები',
	'Views': 'ხედები',
	'Video': 'ვიდეო',
};

/* ===================================================================== *
 *  Putting it on the page.
 * ===================================================================== */

const SKIP = new Set( [ 'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE' ] );
const ATTRS = [ 'aria-label', 'placeholder', 'alt', 'title' ];
/* (motion.js draws the small glyphs with the scroll and leaves its progress on
 * them, `style="--ip: .."`; that is not the page's markup and must not stop a
 * line being recognised - "We never share your number." stayed English.) */
const norm = ( s ) => s.replace( / style="--ip: ?[\d.]+;?"/g, '' ).replace( /\s+/g, ' ' ).trim();

/* The English, kept on the node the first time it is touched. Switching
 * back is a restore and not a second dictionary - so a round trip through
 * Georgian and out again lands on exactly the markup index.html shipped,
 * including whatever `fill()` had already put in it. */
const ORIG = new WeakMap();
const ORIG_ATTR = new WeakMap();

let LANG = DEFAULT_LANG;
export const lang = () => LANG;

/* Every element with text of its own, which is the unit a translation is
 * written for. Its subtree belongs to it, so nothing is translated twice,
 * and an element whose text is a FACT is left for `fill()`. */
function units( root, out ) {
	if ( root.nodeType !== 1 || SKIP.has( root.tagName ) ) return out;
	if ( root.id === 'boot' || root.namespaceURI !== 'http://www.w3.org/1999/xhtml' ) return out;
	if ( ! root.hasAttribute( 'data-v' ) ) {
		const own = [ ...root.childNodes ].some(
			c => c.nodeType === 3 && /\S/.test( c.textContent ) );
		/* ...or one this has translated before: motion.js wraps the hero's
		 * headline into lines after the first pass, which leaves it no text
		 * of its own - and it stopped following the language switch. */
		if ( own || ORIG.has( root ) ) { out.push( root ); return out; }
	}
	for ( const c of root.children ) units( c, out );
	return out;
}

/* The title face, over whatever the DESIGN already sets in capitals.
 * Marks rather than rewrites - the text is never touched - so it is
 * idempotent and costs nothing to run again over a region the page has
 * just rebuilt. The mark goes on the outermost such element: everything
 * under it inherits both the face and the capitals. */
export function applyTitleFont( root = document.body ) {
	const on = LANG === 'ka';
	const walk = ( n ) => {
		if ( n.nodeType !== 1 || SKIP.has( n.tagName ) ) return;
		if ( getComputedStyle( n ).textTransform === 'uppercase' ) {
			n.classList.toggle( 'mtav', on );
			return;
		}
		n.classList.remove( 'mtav' );
		for ( const c of n.children ) walk( c );
	};
	walk( root );
}

/* One string, for the parts of the page that are built rather than
 * written - the flat cards, the counts, the scene's own room names. */
export const t = ( en ) => ( LANG === 'ka' && KA[ en ] ) || en;

/* Swap the whole document. Returns true if anything changed, so the
 * caller knows whether the facts need dropping in again. */
export function applyLang( next, root = document.body ) {
	const to = LANGS.includes( next ) ? next : DEFAULT_LANG;
	LANG = to;
	document.documentElement.lang = to;
	document.documentElement.dataset.lang = to;

	for ( const n of units( root, [] ) ) {
		if ( ! ORIG.has( n ) ) ORIG.set( n, norm( n.innerHTML ) );
		const en = ORIG.get( n );
		const ka = KA[ en ];
		const want = to === 'ka' && ka ? ka : en;
		if ( norm( n.innerHTML ) !== want ) n.innerHTML = want;
	}
	for ( const n of root.querySelectorAll( '[' + ATTRS.join( '],[' ) + ']' ) ) {
		if ( ! ORIG_ATTR.has( n ) ) {
			const keep = {};
			for ( const a of ATTRS ) if ( n.hasAttribute( a ) ) keep[ a ] = n.getAttribute( a );
			ORIG_ATTR.set( n, keep );
		}
		const keep = ORIG_ATTR.get( n );
		for ( const a of Object.keys( keep ) ) {
			const ka = KA[ keep[ a ] ];
			n.setAttribute( a, to === 'ka' && ka ? ka : keep[ a ] );
		}
	}
	return to;
}

/* The tab and the search result, which are not in the body. */
const HEAD_KA = {
	title: 'ელპი ჯგუფი — ვაშენებთ ხარისხიან საცხოვრებელ სივრცეს',
	description: 'ელპი ჯგუფი — სანდო და პასუხისმგებლიანი დეველოპერი. დასრულებული საცხოვრებელი კორპუსი რუსთავში: '
		+ 'აირჩიეთ ბინა ონლაინ, დაათვალიერეთ 3D-ში და მიიღეთ გასაღები შეძენისთანავე.',
};
let HEAD_EN = null;
export function applyHead( to ) {
	const meta = document.querySelector( 'meta[name="description"]' );
	if ( ! HEAD_EN ) HEAD_EN = { title: document.title,
		description: meta ? meta.content : '' };
	const src = to === 'ka' ? HEAD_KA : HEAD_EN;
	document.title = src.title;
	if ( meta ) meta.content = src.description;
}

/* The language the ADDRESS names: `/ka`, `/en`, and the popup's `/ka/flats`.
 * An address somebody was sent says which language it is to be read in,
 * so it wins over what this browser chose last time. */
export const pathLang = () => {
	const m = /\/(\w\w)(?:\/flats)?$/.exec( location.pathname );
	return m && LANGS.includes( m[ 1 ] ) ? m[ 1 ] : null;
};

/* What the visitor last chose, or Georgian - this is a building in
 * Rustavi and its buyers are local. The address comes before both, and
 * `?lang=en` before everything, which is what the shot rigs use. */
export function startLang() {
	const q = new URLSearchParams( location.search ).get( 'lang' );
	if ( LANGS.includes( q ) ) return q;
	if ( pathLang() ) return pathLang();
	try {
		const kept = localStorage.getItem( 'lp:lang' );
		if ( LANGS.includes( kept ) ) return kept;
	} catch ( e ) { /* private window: the default is fine */ }
	return DEFAULT_LANG;
}

export function keepLang( to ) {
	try { localStorage.setItem( 'lp:lang', to ); } catch ( e ) { /* nothing to do */ }
}

/* A template with slots, for the strings the page BUILDS: "Floor {n}",
 * "{free} of {all} free". The words cannot be translated one at a time
 * and left in English order, and the numbers are not translatable at
 * all, so the whole template is the key and Georgian moves the slots
 * wherever it needs them. */
export const tf = ( en, vars ) =>
	t( en ).replace( /\{(\w+)\}/g, ( _, k ) => vars[ k ] != null ? vars[ k ] : '' );
