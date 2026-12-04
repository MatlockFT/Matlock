(() => {
    const page = document.querySelector('[data-event-map]');
    if (!page) return;

    const svgNode = page.querySelector('[data-map-svg]');
    const loading = page.querySelector('[data-map-loading]');
    const eventCount = page.querySelector('[data-event-count]');
    const stateFilter = page.querySelector('[data-state-filter]');
    const statePicker = page.querySelector('[data-us-state-picker]');
    const promotionFilter = page.querySelector('[data-promotion-filter]');
    const searchInput = page.querySelector('[data-event-search]');
    const rangeButtons = [...page.querySelectorAll('[data-range]')];
    const listScopeButtons = [...page.querySelectorAll('[data-event-list-scope]')];
    const nearButton = page.querySelector('[data-near-me]');
    const radiusFilter = page.querySelector('[data-radius-filter]');
    const nearControls = page.querySelector('[data-near-controls]');
    const nearRadius = page.querySelector('[data-near-radius]');
    const nearStatus = page.querySelector('[data-near-status]');
    const zoomInButton = page.querySelector('[data-map-zoom-in]');
    const zoomOutButton = page.querySelector('[data-map-zoom-out]');
    const closeDetailButton = page.querySelector('[data-map-close-detail]');
    const detailPanel = page.querySelector('[data-event-detail]');
    const detailEmpty = page.querySelector('[data-event-detail-empty]');
    const detailCard = page.querySelector('[data-event-detail-card]');
    const detailPromotion = page.querySelector('[data-detail-promotion]');
    const detailDate = page.querySelector('[data-detail-date]');
    const detailStartTimes = page.querySelector('[data-detail-start-times]');
    const detailTitle = page.querySelector('[data-detail-title]');
    const detailFighters = page.querySelector('[data-detail-fighters]');
    const detailWeight = page.querySelector('[data-detail-weight]');
    const detailPosterWrap = page.querySelector('[data-detail-poster-wrap]');
    const detailPoster = page.querySelector('[data-detail-poster]');
    const detailLocation = page.querySelector('[data-detail-location]');
    const detailDistance = page.querySelector('[data-detail-distance]');
    const detailVenue = page.querySelector('[data-detail-venue]');
    const detailSource = page.querySelector('[data-detail-source]');
    const detailWatch = page.querySelector('[data-detail-watch]');
    const detailPrelims = page.querySelector('[data-detail-prelims]');
    const detailMatchup = page.querySelector('.event-map-detail-matchup');
    const detailCalendar = page.querySelector('[data-detail-calendar]');
    const clusterCard = page.querySelector('[data-cluster-card]');
    const clusterCount = page.querySelector('[data-cluster-count]');
    const clusterTitle = page.querySelector('[data-cluster-title]');
    const clusterList = page.querySelector('[data-cluster-list]');
    const resultsCount = page.querySelector('[data-results-count]');
    const mobileCount = page.querySelector('[data-mobile-count]');
    const projectionControl = page.querySelector('[data-map-projection]');
    const projectionButtons = [...projectionControl.querySelectorAll('button')];
    const regionPicker = page.querySelector('[data-map-region-picker]');
    const mobile = window.matchMedia('(max-width: 820px)');
    const eventList = page.querySelector('[data-event-list]');
    const eventListEmpty = page.querySelector('[data-event-list-empty]');

    const WIDTH = 960;
    const HEIGHT = 600;
    const WORLD_OVERVIEW_HEIGHT = 480;
    const ANTARCTICA_ISO = 10;
    const INITIAL_GLOBE_ROTATION = [100, -23];
    const DAY_MS = 86400000;
    const DEFAULT_RADIUS = 250;
    const eventsUrl = page.dataset.eventsUrl;
    const regionButtons = [...page.querySelectorAll('[data-region]')];
    const asiaSubregionNav = page.querySelector('[data-asia-subregions]');
    const asiaSubregionButtons = [...page.querySelectorAll('[data-asia-subregion]')];
    const northAmericaSubregionNav = page.querySelector('[data-north-america-subregions]');
    const northAmericaSubregionButtons = [...page.querySelectorAll('[data-north-america-subregion]')];
    const countryFilter = page.querySelector('[data-country-filter]');
    const mapViewButtons = [...page.querySelectorAll('[data-map-view]')];
    const regionSummary = page.querySelector('[data-map-region-summary]');
    const locationPath = page.querySelector('[data-map-location-path]');
    const australiaNavigation = page.querySelector('[data-australia-states]');
    const australiaBoundaryCredit = page.querySelector('[data-australia-boundary-credit]');
    const northAmericaCountryButtons = [...page.querySelectorAll('[data-north-america-country]')];
    const dateNote = page.querySelector('[data-detail-date-note]');

    const STATES = {
        AL: ['Alabama', '01'], AK: ['Alaska', '02'], AZ: ['Arizona', '04'], AR: ['Arkansas', '05'],
        CA: ['California', '06'], CO: ['Colorado', '08'], CT: ['Connecticut', '09'], DE: ['Delaware', '10'],
        DC: ['District of Columbia', '11'], FL: ['Florida', '12'], GA: ['Georgia', '13'], HI: ['Hawaii', '15'],
        ID: ['Idaho', '16'], IL: ['Illinois', '17'], IN: ['Indiana', '18'], IA: ['Iowa', '19'],
        KS: ['Kansas', '20'], KY: ['Kentucky', '21'], LA: ['Louisiana', '22'], ME: ['Maine', '23'],
        MD: ['Maryland', '24'], MA: ['Massachusetts', '25'], MI: ['Michigan', '26'], MN: ['Minnesota', '27'],
        MS: ['Mississippi', '28'], MO: ['Missouri', '29'], MT: ['Montana', '30'], NE: ['Nebraska', '31'],
        NV: ['Nevada', '32'], NH: ['New Hampshire', '33'], NJ: ['New Jersey', '34'], NM: ['New Mexico', '35'],
        NY: ['New York', '36'], NC: ['North Carolina', '37'], ND: ['North Dakota', '38'], OH: ['Ohio', '39'],
        OK: ['Oklahoma', '40'], OR: ['Oregon', '41'], PA: ['Pennsylvania', '42'], RI: ['Rhode Island', '44'],
        SC: ['South Carolina', '45'], SD: ['South Dakota', '46'], TN: ['Tennessee', '47'], TX: ['Texas', '48'],
        UT: ['Utah', '49'], VT: ['Vermont', '50'], VA: ['Virginia', '51'], WA: ['Washington', '53'],
        WV: ['West Virginia', '54'], WI: ['Wisconsin', '55'], WY: ['Wyoming', '56']
    };

    const COUNTRIES = {
        'united-states': { name: 'United States', iso: '840', region: 'north-america', aliases: ['us','usa','united states','united states of america'] },
        mexico: { name: 'Mexico', iso: '484', region: 'north-america', aliases: ['mx','mexico','méxico'] },
        canada: { name: 'Canada', iso: '124', region: 'north-america', aliases: ['ca','canada'] },
        'belize': { name: "Belize", iso: '084', region: 'north-america', aliases: ["bz"] },
        'guatemala': { name: "Guatemala", iso: '320', region: 'north-america', aliases: ["gt"] },
        'el-salvador': { name: "El Salvador", iso: '222', region: 'north-america', aliases: ["sv"] },
        'honduras': { name: "Honduras", iso: '340', region: 'north-america', aliases: ["hn"] },
        'nicaragua': { name: "Nicaragua", iso: '558', region: 'north-america', aliases: ["ni"] },
        'costa-rica': { name: "Costa Rica", iso: '188', region: 'north-america', aliases: ["cr"] },
        'panama': { name: "Panama", iso: '591', region: 'north-america', aliases: ["pa"] },
        'cuba': { name: "Cuba", iso: '192', region: 'north-america', aliases: ["cu"] },
        'jamaica': { name: "Jamaica", iso: '388', region: 'north-america', aliases: ["jm"] },
        'haiti': { name: "Haiti", iso: '332', region: 'north-america', aliases: ["ht"] },
        'dominican-republic': { name: "Dominican Republic", iso: '214', region: 'north-america', aliases: ["do","republica dominicana"] },
        'bahamas': { name: "Bahamas", iso: '044', region: 'north-america', aliases: ["bs","the bahamas"] },
        'trinidad-and-tobago': { name: "Trinidad and Tobago", iso: '780', region: 'north-america', aliases: ["tt","trinidad & tobago"] },
        'barbados': { name: "Barbados", iso: '052', region: 'north-america', aliases: ["bb"] },
        'antigua-and-barbuda': { name: "Antigua and Barbuda", iso: '028', region: 'north-america', aliases: ["ag"] },
        'saint-kitts-and-nevis': { name: "Saint Kitts and Nevis", iso: '659', region: 'north-america', aliases: ["kn","st kitts and nevis"] },
        'dominica': { name: "Dominica", iso: '212', region: 'north-america', aliases: ["dm"] },
        'saint-lucia': { name: "Saint Lucia", iso: '662', region: 'north-america', aliases: ["lc","st lucia"] },
        'saint-vincent-and-the-grenadines': { name: "Saint Vincent and the Grenadines", iso: '670', region: 'north-america', aliases: ["vc","st vincent and the grenadines"] },
        'grenada': { name: "Grenada", iso: '308', region: 'north-america', aliases: ["gd"] },
        'aruba': { name: "Aruba", iso: '533', region: 'north-america', aliases: ["aw"] },
        'curacao': { name: "Curaçao", iso: '531', region: 'north-america', aliases: ["cw","curacao"] },
        'sint-maarten': { name: "Sint Maarten", iso: '534', region: 'north-america', aliases: ["sx","st maarten","sint maarten (dutch part)"] },
        'saint-martin': { name: "Saint Martin", iso: '663', region: 'north-america', aliases: ["mf","saint martin (french part)"] },
        'puerto-rico': { name: "Puerto Rico (US)", iso: '630', region: 'north-america', aliases: ["pr","puerto rico"] },
        'guadeloupe': { name: "Guadeloupe", iso: '312', region: 'north-america', aliases: ["gp"] },
        'martinique': { name: "Martinique", iso: '474', region: 'north-america', aliases: ["mq"] },
        'cayman-islands': { name: "Cayman Islands", iso: '136', region: 'north-america', aliases: ["ky"] },
        'turks-and-caicos': { name: "Turks and Caicos Islands", iso: '796', region: 'north-america', aliases: ["tc","turks and caicos"] },
        'us-virgin-islands': { name: "US Virgin Islands", iso: '850', region: 'north-america', aliases: ["vi","u.s. virgin islands"] },
        'british-virgin-islands': { name: "British Virgin Islands", iso: '092', region: 'north-america', aliases: ["vg"] },
        'bonaire': { name: "Bonaire, Sint Eustatius and Saba", iso: '535', region: 'north-america', aliases: ["bq","caribbean netherlands"] },
        brazil: { name: 'Brazil', iso: '076', region: 'south-america', aliases: ['br','brazil','brasil'] },
        argentina: { name: 'Argentina', iso: '032', region: 'south-america', aliases: ['ar','argentina'] },
        chile: { name: 'Chile', iso: '152', region: 'south-america', aliases: ['cl','chile'] },
        colombia: { name: 'Colombia', iso: '170', region: 'south-america', aliases: ['co','colombia'] },
        peru: { name: 'Peru', iso: '604', region: 'south-america', aliases: ['pe','peru','perú'] },
        ecuador: { name: 'Ecuador', iso: '218', region: 'south-america', aliases: ['ec','ecuador'] },
        bolivia: { name: 'Bolivia', iso: '068', region: 'south-america', aliases: ['bo','bolivia'] },
        uruguay: { name: 'Uruguay', iso: '858', region: 'south-america', aliases: ['uy','uruguay'] },
        paraguay: { name: 'Paraguay', iso: '600', region: 'south-america', aliases: ['py','paraguay'] },
        venezuela: { name: 'Venezuela', iso: '862', region: 'south-america', aliases: ['ve','venezuela'] },
        guyana: { name: 'Guyana', iso: '328', region: 'south-america', aliases: ['gy','guyana'] },
        suriname: { name: 'Suriname', iso: '740', region: 'south-america', aliases: ['sr','suriname'] },
        japan: { name: 'Japan', iso: '392', region: 'asia', aliases: ['jp','japan'] },
        'south-korea': { name: 'South Korea', iso: '410', region: 'asia', aliases: ['kr','south korea','republic of korea'] },
        china: { name: 'China', iso: '156', region: 'asia', aliases: ['cn','china'] },
        'taiwan': { name: 'Taiwan', iso: '158', region: 'asia', aliases: ['tw'] },
        'mongolia': { name: 'Mongolia', iso: '496', region: 'asia', aliases: ['mn'] },
        'north-korea': { name: 'North Korea', iso: '408', region: 'asia', aliases: ['kp'] },
        'thailand': { name: 'Thailand', iso: '764', region: 'asia', aliases: ['th'] },
        'vietnam': { name: 'Vietnam', iso: '704', region: 'asia', aliases: ['vn'] },
        'indonesia': { name: 'Indonesia', iso: '360', region: 'asia', aliases: ['id'] },
        'philippines': { name: 'Philippines', iso: '608', region: 'asia', aliases: ['ph'] },
        'singapore': { name: 'Singapore', iso: '702', region: 'asia', aliases: ['sg'] },
        'malaysia': { name: 'Malaysia', iso: '458', region: 'asia', aliases: ['my'] },
        'cambodia': { name: 'Cambodia', iso: '116', region: 'asia', aliases: ['kh'] },
        'myanmar': { name: 'Myanmar', iso: '104', region: 'asia', aliases: ['mm'] },
        'laos': { name: 'Laos', iso: '418', region: 'asia', aliases: ['la'] },
        'brunei': { name: 'Brunei', iso: '096', region: 'asia', aliases: ['bn'] },
        'timor-leste': { name: 'Timor-Leste', iso: '626', region: 'asia', aliases: ['tl'] },
        'india': { name: 'India', iso: '356', region: 'asia', aliases: ['in'] },
        'pakistan': { name: 'Pakistan', iso: '586', region: 'asia', aliases: ['pk'] },
        'bangladesh': { name: 'Bangladesh', iso: '050', region: 'asia', aliases: ['bd'] },
        'nepal': { name: 'Nepal', iso: '524', region: 'asia', aliases: ['np'] },
        'sri-lanka': { name: 'Sri Lanka', iso: '144', region: 'asia', aliases: ['lk'] },
        'bhutan': { name: 'Bhutan', iso: '064', region: 'asia', aliases: ['bt'] },
        'maldives': { name: 'Maldives', iso: '462', region: 'asia', aliases: ['mv'] },
        'afghanistan': { name: 'Afghanistan', iso: '004', region: 'asia', aliases: ['af'] },
        'kazakhstan': { name: 'Kazakhstan', iso: '398', region: 'asia', aliases: ['kz'] },
        'uzbekistan': { name: 'Uzbekistan', iso: '860', region: 'asia', aliases: ['uz'] },
        'kyrgyzstan': { name: 'Kyrgyzstan', iso: '417', region: 'asia', aliases: ['kg'] },
        'tajikistan': { name: 'Tajikistan', iso: '762', region: 'asia', aliases: ['tj'] },
        'turkmenistan': { name: 'Turkmenistan', iso: '795', region: 'asia', aliases: ['tm'] },
        'united-arab-emirates': { name: 'United Arab Emirates', iso: '784', region: 'asia', aliases: ['ae'] },
        'bahrain': { name: 'Bahrain', iso: '048', region: 'asia', aliases: ['bh'] },
        'saudi-arabia': { name: 'Saudi Arabia', iso: '682', region: 'asia', aliases: ['sa'] },
        'qatar': { name: 'Qatar', iso: '634', region: 'asia', aliases: ['qa'] },
        'kuwait': { name: 'Kuwait', iso: '414', region: 'asia', aliases: ['kw'] },
        'oman': { name: 'Oman', iso: '512', region: 'asia', aliases: ['om'] },
        'jordan': { name: 'Jordan', iso: '400', region: 'asia', aliases: ['jo'] },
        'iran': { name: 'Iran', iso: '364', region: 'asia', aliases: ['ir'] },
        'iraq': { name: 'Iraq', iso: '368', region: 'asia', aliases: ['iq'] },
        'lebanon': { name: 'Lebanon', iso: '422', region: 'asia', aliases: ['lb'] },
        'israel': { name: 'Israel', iso: '376', region: 'asia', aliases: ['il'] },
        'yemen': { name: 'Yemen', iso: '887', region: 'asia', aliases: ['ye'] },
        'syria': { name: 'Syria', iso: '760', region: 'asia', aliases: ['sy'] },
        'armenia': { name: 'Armenia', iso: '051', region: 'asia', aliases: ['am'] },
        'azerbaijan': { name: 'Azerbaijan', iso: '031', region: 'asia', aliases: ['az'] },
        'georgia': { name: 'Georgia', iso: '268', region: 'asia', aliases: ['ge'] },
        'united-kingdom': { name: 'United Kingdom', iso: '826', region: 'europe', aliases: ['gb','uk','united kingdom'] },
        poland: { name: 'Poland', iso: '616', region: 'europe', aliases: ['pl','poland'] },
        france: { name: 'France', iso: '250', region: 'europe', aliases: ['fr','france'] },
        germany: { name: 'Germany', iso: '276', region: 'europe', aliases: ['de','germany'] },
        'czechia': { name: 'Czechia', iso: '203', region: 'europe', aliases: ["cz","czech republic"] },
        'slovakia': { name: 'Slovakia', iso: '703', region: 'europe', aliases: ["sk"] },
        'austria': { name: 'Austria', iso: '040', region: 'europe', aliases: ["at"] },
        'netherlands': { name: 'Netherlands', iso: '528', region: 'europe', aliases: ["nl"] },
        'belgium': { name: 'Belgium', iso: '056', region: 'europe', aliases: ["be"] },
        'sweden': { name: 'Sweden', iso: '752', region: 'europe', aliases: ["se"] },
        'finland': { name: 'Finland', iso: '246', region: 'europe', aliases: ["fi"] },
        'norway': { name: 'Norway', iso: '578', region: 'europe', aliases: ["no"] },
        'denmark': { name: 'Denmark', iso: '208', region: 'europe', aliases: ["dk"] },
        'ireland': { name: 'Ireland', iso: '372', region: 'europe', aliases: ["ie"] },
        'spain': { name: 'Spain', iso: '724', region: 'europe', aliases: ["es"] },
        'portugal': { name: 'Portugal', iso: '620', region: 'europe', aliases: ["pt"] },
        'italy': { name: 'Italy', iso: '380', region: 'europe', aliases: ["it"] },
        'switzerland': { name: 'Switzerland', iso: '756', region: 'europe', aliases: ["ch"] },
        'croatia': { name: 'Croatia', iso: '191', region: 'europe', aliases: ["hr"] },
        'serbia': { name: 'Serbia', iso: '688', region: 'europe', aliases: ["rs"] },
        'slovenia': { name: 'Slovenia', iso: '705', region: 'europe', aliases: ["si"] },
        'bosnia': { name: 'Bosnia and Herzegovina', iso: '070', region: 'europe', aliases: ["ba","bosnia"] },
        'montenegro': { name: 'Montenegro', iso: '499', region: 'europe', aliases: ["me"] },
        'albania': { name: 'Albania', iso: '008', region: 'europe', aliases: ["al"] },
        'north-macedonia': { name: 'North Macedonia', iso: '807', region: 'europe', aliases: ["mk","macedonia"] },
        'greece': { name: 'Greece', iso: '300', region: 'europe', aliases: ["gr"] },
        'bulgaria': { name: 'Bulgaria', iso: '100', region: 'europe', aliases: ["bg"] },
        'romania': { name: 'Romania', iso: '642', region: 'europe', aliases: ["ro"] },
        'hungary': { name: 'Hungary', iso: '348', region: 'europe', aliases: ["hu"] },
        'estonia': { name: 'Estonia', iso: '233', region: 'europe', aliases: ["ee"] },
        'latvia': { name: 'Latvia', iso: '428', region: 'europe', aliases: ["lv"] },
        'lithuania': { name: 'Lithuania', iso: '440', region: 'europe', aliases: ["lt"] },
        'ukraine': { name: 'Ukraine', iso: '804', region: 'europe', aliases: ["ua"] },
        'belarus': { name: 'Belarus', iso: '112', region: 'europe', aliases: ["by"] },
        'moldova': { name: 'Moldova', iso: '498', region: 'europe', aliases: ["md"] },
        'iceland': { name: 'Iceland', iso: '352', region: 'europe', aliases: ["is"] },
        'cyprus': { name: 'Cyprus', iso: '196', region: 'europe', aliases: ["cy"] },
        'turkey': { name: 'Turkey', iso: '792', region: 'europe', aliases: ["tr","türkiye"] },
        'russia': { name: 'Russia', iso: '643', region: 'europe', aliases: ["ru"] },
        'luxembourg': { name: 'Luxembourg', iso: '442', region: 'europe', aliases: ["lu"] },
        'malta': { name: 'Malta', iso: '470', region: 'europe', aliases: ["mt"] },
        'andorra': { name: 'Andorra', iso: '020', region: 'europe', aliases: ["ad"] },
        'monaco': { name: 'Monaco', iso: '492', region: 'europe', aliases: ["mc"] },
        'liechtenstein': { name: 'Liechtenstein', iso: '438', region: 'europe', aliases: ["li"] },
        'san-marino': { name: 'San Marino', iso: '674', region: 'europe', aliases: ["sm"] },
        'kosovo': { name: 'Kosovo', iso: '383', region: 'europe', aliases: ["xk"] },
        australia: { name: 'Australia', iso: '036', region: 'oceania', aliases: ['au','australia'] },
        'new-zealand': { name: 'New Zealand', iso: '554', region: 'oceania', aliases: ['nz','new zealand'] },
        'papua-new-guinea': { name: 'Papua New Guinea', iso: '598', region: 'oceania', aliases: ['pg','png','papua new guinea'] },
        'south-africa': { name: 'South Africa', iso: '710', region: 'africa', aliases: ['za','south africa'] },
        kenya: { name: 'Kenya', iso: '404', region: 'africa', aliases: ['ke','kenya'] },
        rwanda: { name: 'Rwanda', iso: '646', region: 'africa', aliases: ['rw','rwanda'] },
        nigeria: { name: 'Nigeria', iso: '566', region: 'africa', aliases: ['ng','nigeria'] },
        uganda: { name: 'Uganda', iso: '800', region: 'africa', aliases: ['ug','uganda'] },
        ghana: { name: 'Ghana', iso: '288', region: 'africa', aliases: ['gh','ghana'] },
        egypt: { name: 'Egypt', iso: '818', region: 'africa', aliases: ['eg','egypt'] },
        morocco: { name: 'Morocco', iso: '504', region: 'africa', aliases: ['ma','morocco'] },
        'dr-congo': { name: 'DR Congo', iso: '180', region: 'africa', aliases: ['cd','dr congo','democratic republic of the congo'] },
        senegal: { name: 'Senegal', iso: '686', region: 'africa', aliases: ['sn','senegal'] },
        'ivory-coast': { name: 'Ivory Coast', iso: '384', region: 'africa', aliases: ['ci','ivory coast','côte d’ivoire','cote d ivoire'] }
    };
    // North America stays one SVG map; subregional tabs change its geographic focus.
    const NORTH_AMERICA_SUBREGIONS = {
        mainland: { name: 'North America', countries: ['united-states', 'canada', 'mexico'], bounds: [[-133, 14], [-50, 60]] },
        'central-america': { name: 'Central America', countries: ["belize","guatemala","el-salvador","honduras","nicaragua","costa-rica","panama"], bounds: [[-93, 6], [-77, 19]] },
        caribbean: { name: 'Caribbean', countries: ["cuba","jamaica","haiti","dominican-republic","bahamas","trinidad-and-tobago","barbados","antigua-and-barbuda","saint-kitts-and-nevis","dominica","saint-lucia","saint-vincent-and-the-grenadines","grenada","aruba","curacao","sint-maarten","saint-martin","puerto-rico","guadeloupe","martinique","cayman-islands","turks-and-caicos","us-virgin-islands","british-virgin-islands","bonaire"], bounds: [[-87, 9], [-58, 29]] }
    };
    const SOUTHERN_CANADA_BOUNDS = [[-133, 41], [-51, 61]];
    const AUSTRALIAN_STATES = {
        nsw: 'New South Wales', vic: 'Victoria', qld: 'Queensland', sa: 'South Australia',
        wa: 'Western Australia', tas: 'Tasmania', nt: 'Northern Territory', act: 'Australian Capital Territory'
    };
    const AUSTRALIAN_ABS_CODES = ['', 'nsw', 'vic', 'qld', 'sa', 'wa', 'tas', 'nt', 'act'];
    const AUSTRALIAN_STATE_NAMES = new Map(Object.entries(AUSTRALIAN_STATES).map(([code, name]) => [name.toLowerCase(), code]));
    // Coordinates frame small islands absent from low-resolution atlas geometry, never event pins.
    const NORTH_AMERICA_SMALL_COUNTRY_FOCUS = {
        'belize': [-88.5, 17.19],
        'guatemala': [-90.5, 15.7],
        'el-salvador': [-88.89, 13.79],
        'honduras': [-86.55, 14.9],
        'nicaragua': [-85.2, 12.85],
        'costa-rica': [-84.1, 9.7],
        'panama': [-80.1, 8.55],
        'cuba': [-79.5, 22],
        'jamaica': [-77.3, 18.1],
        'haiti': [-72.3, 19],
        'dominican-republic': [-70.2, 19],
        'bahamas': [-77.4, 24.2],
        'trinidad-and-tobago': [-61.25, 10.55],
        'barbados': [-59.55, 13.19],
        'antigua-and-barbuda': [-61.8, 17.07],
        'saint-kitts-and-nevis': [-62.73, 17.34],
        'dominica': [-61.37, 15.4],
        'saint-lucia': [-60.99, 13.91],
        'saint-vincent-and-the-grenadines': [-61.2, 13.2],
        'grenada': [-61.68, 12.1],
        'aruba': [-69.97, 12.51],
        'curacao': [-68.99, 12.17],
        'sint-maarten': [-63.05, 18.04],
        'saint-martin': [-63.07, 18.09],
        'puerto-rico': [-66.1, 18.2],
        'guadeloupe': [-61.55, 16.24],
        'martinique': [-61.03, 14.64],
        'cayman-islands': [-81.25, 19.32],
        'turks-and-caicos': [-71.75, 21.75],
        'us-virgin-islands': [-64.8, 18.34],
        'british-virgin-islands': [-64.56, 18.43],
        'bonaire': [-68.28, 12.18],
    };
    // Asia is one map with five geographic navigation levels.
    const ASIA_SUBREGIONS = {
        'east-asia': { name: 'East Asia', countries: ['japan', 'south-korea', 'china', 'taiwan', 'mongolia', 'north-korea'], bounds: [[73,17],[151,56]] },
        'southeast-asia': { name: 'Southeast Asia', countries: ['thailand', 'vietnam', 'indonesia', 'philippines', 'singapore', 'malaysia', 'cambodia', 'myanmar', 'laos', 'brunei', 'timor-leste'], bounds: [[90,-12],[143,24]] },
        'south-asia': { name: 'South Asia', countries: ['india', 'pakistan', 'bangladesh', 'nepal', 'sri-lanka', 'bhutan', 'maldives', 'afghanistan'], bounds: [[60,-2],[100,40]] },
        'central-asia': { name: 'Central Asia', countries: ['kazakhstan', 'uzbekistan', 'kyrgyzstan', 'tajikistan', 'turkmenistan'], bounds: [[45,34],[90,57]] },
        'west-asia': { name: 'West Asia', countries: ['united-arab-emirates', 'bahrain', 'saudi-arabia', 'qatar', 'kuwait', 'oman', 'jordan', 'iran', 'iraq', 'lebanon', 'israel', 'yemen', 'syria', 'armenia', 'azerbaijan', 'georgia'], bounds: [[32,10],[64,46]] }
    };
    // Fallback focus points for small countries omitted from coarse world-atlas outlines.
    // These are geographic orientation points, not event/venue pins.
    const ASIA_SMALL_COUNTRY_FOCUS = {
        taiwan: [121, 24], singapore: [103.82, 1.35], brunei: [114.7, 4.53],
        'timor-leste': [125.73, -8.87], maldives: [73.22, 3.2],
        bahrain: [50.55, 26.05], qatar: [51.18, 25.32], kuwait: [47.5, 29.3],
        lebanon: [35.85, 33.8], bhutan: [90.44, 27.5],
        nepal: [84.1, 28.39], 'sri-lanka': [80.77, 7.9],
        armenia: [44.5, 40.2], georgia: [43.5, 42.1],
        israel: [35.0, 31.5], 'united-arab-emirates': [54.37, 24.45]
    };

    const REGIONS = {
        world: { name: 'World', countries: Object.keys(COUNTRIES) },
        'north-america': { name: 'North America', countries: Object.values(NORTH_AMERICA_SUBREGIONS).flatMap(group => group.countries) },
        'south-america': { name: 'South America', countries: [
            'brazil','peru','argentina','chile','colombia','ecuador','bolivia','uruguay',
            'paraguay','venezuela','guyana','suriname'
        ] },
        asia: { name: 'Asia', countries: Object.values(ASIA_SUBREGIONS).flatMap(group => group.countries) },
        europe: { name: 'Europe', countries: [
            'united-kingdom','poland','france','germany','czechia','slovakia','austria','netherlands','belgium',
            'sweden','finland','norway','denmark','ireland','spain','portugal','italy','switzerland','croatia',
            'serbia','slovenia','bosnia','montenegro','albania','north-macedonia','greece','bulgaria','romania',
            'hungary','estonia','latvia','lithuania','ukraine','belarus','moldova','iceland','cyprus','turkey',
            'russia','luxembourg','malta','andorra','monaco','liechtenstein','san-marino','kosovo'
        ] },
        oceania: { name: 'Oceania', countries: ['australia','new-zealand','papua-new-guinea'] },
        africa: { name: 'Africa', countries: [
            'south-africa','kenya','rwanda','nigeria','uganda','ghana',
            'egypt','morocco','dr-congo','senegal','ivory-coast'
        ] }
    };
    const CONTINENT_GEO_IDS = {
        'north-america': Object.values(NORTH_AMERICA_SUBREGIONS).flatMap(group => group.countries.map(slug => COUNTRIES[slug].iso)),
        'south-america': ['076','032','152','170','604','218','068','600','858','862','328','740'],
        asia: Object.values(ASIA_SUBREGIONS).flatMap(group => group.countries.map(slug => COUNTRIES[slug].iso)),
        // Include the European mainland, Nordics, Baltics, Balkans, and eastern countries.
        // Project using a fixed Europe viewport (below) so Iceland, Svalbard,
        // overseas territories, and transcontinental Russia do not dictate the zoom.
        europe: [
            '826','616','250','276','203','703','040','528',
            '056','752','246','578','208','372','724','620',
            '380','756','191','688','705','070','499','008',
            '807','300','100','642','348','233','428','440',
            '804','112','498','352','196','792','643','442',
            '470','020','492','438','674','383'
        ],
        // Keep the editorial Oceania view focused on Australia, New Zealand
        // and Papua New Guinea. Fiji straddles the antimeridian and makes
        // Mercator.fitExtent stretch across the entire Pacific, shrinking the map.
        // Omit remote island chains from this overview rather than fitting to them.
        oceania: ['036','554','598'],
        // Complete African land geography. Include all 54 sovereign states plus
        // Western Sahara (732), which world-atlas draws as a separate area.
        // A region must not omit countries simply because no events are listed there.
        africa: [
            // North Africa
            '012','818','434','504','729','728','788','732',
            // West Africa
            '204','854','132','384','270','288','324','624',
            '430','466','478','562','566','686','694','768',
            // Central Africa
            '024','120','140','148','178','180','226','266','678',
            // East Africa
            '108','174','262','232','231','404','450','454',
            '480','508','646','690','706','834','800',
            // Southern Africa
            '072','748','426','516','710','894','716'
        ]
    };
    const COUNTRY_ALIASES = new Map(Object.entries(COUNTRIES).flatMap(([slug, item]) =>
        [...new Set([...item.aliases, item.name])].map(alias =>
            [alias.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), slug])
    ));

    const STATE_BY_FIPS = new Map();
    Object.entries(STATES).forEach(([code, [, fips]]) => {
        STATE_BY_FIPS.set(String(Number(fips)), code);
        STATE_BY_FIPS.set(fips, code);
    });

    const CITY_COORDS = {
        'las vegas|NV': [-115.1398, 36.1699], 'los angeles|CA': [-118.2437, 34.0522],
        'anaheim|CA': [-117.9143, 33.8366], 'inglewood|CA': [-118.3531, 33.9617],
        'san diego|CA': [-117.1611, 32.7157], 'san jose|CA': [-121.8863, 37.3382],
        'sacramento|CA': [-121.4944, 38.5816], 'fresno|CA': [-119.7871, 36.7378],
        'porterville|CA': [-119.0168, 36.0652], 'pleasanton|CA': [-121.8747, 37.6624],
        'twentynine palms|CA': [-116.0542, 34.1356], 'commerce|CA': [-118.1598, 34.0006],
        'san francisco|CA': [-122.4194, 37.7749], 'oakland|CA': [-122.2711, 37.8044],
        'new york|NY': [-74.0060, 40.7128], 'brooklyn|NY': [-73.9442, 40.6782],
        'long island city|NY': [-73.9485, 40.7447], 'buffalo|NY': [-78.8784, 42.8864],
        'rochester|NY': [-77.6109, 43.1566], 'albany|NY': [-73.7562, 42.6526],
        'newark|NJ': [-74.1724, 40.7357], 'atlantic city|NJ': [-74.4229, 39.3643],
        'philadelphia|PA': [-75.1652, 39.9526], 'pittsburgh|PA': [-79.9959, 40.4406],
        'chicago|IL': [-87.6298, 41.8781], 'rosemont|IL': [-87.8556, 41.9953],
        'rockford|IL': [-89.0940, 42.2711], 'aurora|IL': [-88.3201, 41.7606],
        'austin|TX': [-97.7431, 30.2672], 'dallas|TX': [-96.7970, 32.7767],
        'fort worth|TX': [-97.3308, 32.7555], 'arlington|TX': [-97.1081, 32.7357],
        'houston|TX': [-95.3698, 29.7604], 'san antonio|TX': [-98.4936, 29.4241],
        'el paso|TX': [-106.4850, 31.7619], 'laredo|TX': [-99.5075, 27.5306],
        'corpus christi|TX': [-97.3964, 27.8006], 'wichita falls|TX': [-98.4934, 33.9137],
        'midland|TX': [-102.0779, 31.9973], 'denver|CO': [-104.9903, 39.7392],
        'broomfield|CO': [-105.0867, 39.9205], 'pueblo|CO': [-104.6091, 38.2544],
        'phoenix|AZ': [-112.0740, 33.4484], 'glendale|AZ': [-112.1860, 33.5387],
        'scottsdale|AZ': [-111.9261, 33.4942], 'tucson|AZ': [-110.9747, 32.2226],
        'miami|FL': [-80.1918, 25.7617], 'sunrise|FL': [-80.2566, 26.1669],
        'tampa|FL': [-82.4572, 27.9506], 'orlando|FL': [-81.3792, 28.5383],
        'jacksonville|FL': [-81.6557, 30.3322], 'fort lauderdale|FL': [-80.1373, 26.1224],
        'hollywood|FL': [-80.1495, 26.0112], 'valrico|FL': [-82.2529, 27.9378],
        'atlanta|GA': [-84.3880, 33.7490], 'duluth|GA': [-84.1446, 34.0029],
        'nashville|TN': [-86.7816, 36.1627], 'memphis|TN': [-90.0490, 35.1495],
        'louisville|KY': [-85.7585, 38.2527], 'newport|KY': [-84.4958, 39.0914],
        'indianapolis|IN': [-86.1581, 39.7684], 'hobart|IN': [-87.2525, 41.5323],
        'milwaukee|WI': [-87.9065, 43.0389], 'onalaska|WI': [-91.2352, 43.8844],
        'minneapolis|MN': [-93.2650, 44.9778], 'st paul|MN': [-93.0900, 44.9537],
        'prior lake|MN': [-93.4227, 44.7133], 'kansas city|MO': [-94.5786, 39.0997],
        'st louis|MO': [-90.1994, 38.6270], 'springfield|MO': [-93.2923, 37.2090],
        'lake ozark|MO': [-92.6388, 38.1986], 'st charles|MO': [-90.4812, 38.7881],
        'oklahoma city|OK': [-97.5164, 35.4676], 'tulsa|OK': [-95.9928, 36.1540],
        'new orleans|LA': [-90.0715, 29.9511], 'bossier city|LA': [-93.7321, 32.5160],
        'albuquerque|NM': [-106.6504, 35.0844], 'alamogordo|NM': [-105.9603, 32.8995],
        'salt lake city|UT': [-111.8910, 40.7608], 'sandy|UT': [-111.8841, 40.5650],
        'park city|UT': [-111.4979, 40.6461], 'seattle|WA': [-122.3321, 47.6062],
        'tacoma|WA': [-122.4443, 47.2529], 'portland|OR': [-122.6765, 45.5231],
        'boston|MA': [-71.0589, 42.3601], 'worcester|MA': [-71.8023, 42.2626],
        'plymouth|MA': [-70.6673, 41.9584], 'uncasville|CT': [-72.1098, 41.4334],
        'hartford|CT': [-72.6851, 41.7637], 'mashantucket|CT': [-71.9737, 41.4643],
        'washington|DC': [-77.0369, 38.9072], 'baltimore|MD': [-76.6122, 39.2904],
        'parkville|MD': [-76.5397, 39.3773], 'gaithersburg|MD': [-77.2014, 39.1434],
        'norfolk|VA': [-76.2859, 36.8508], 'richmond|VA': [-77.4360, 37.5407],
        'virginia beach|VA': [-75.9780, 36.8529], 'raleigh|NC': [-78.6382, 35.7796],
        'charlotte|NC': [-80.8431, 35.2271], 'greensboro|NC': [-79.7920, 36.0726],
        'fayetteville|NC': [-78.8784, 35.0527], 'charleston|SC': [-79.9311, 32.7765],
        'myrtle beach|SC': [-78.8867, 33.6891], 'omaha|NE': [-95.9345, 41.2565],
        'ralston|NE': [-96.0422, 41.2053], 'lincoln|NE': [-96.7026, 40.8136],
        'sioux falls|SD': [-96.7311, 43.5446], 'boise|ID': [-116.2023, 43.6150],
        'honolulu|HI': [-157.8583, 21.3069], 'anchorage|AK': [-149.9003, 61.2181],
        'minot|ND': [-101.2963, 48.2330], 'detroit|MI': [-83.0458, 42.3314],
        'grand rapids|MI': [-85.6681, 42.9634], 'cleveland|OH': [-81.6944, 41.4993],
        'columbus|OH': [-82.9988, 39.9612], 'cincinnati|OH': [-84.5120, 39.1031],
        'youngstown|OH': [-80.6495, 41.0998], 'akron|OH': [-81.5190, 41.0814],
        'birmingham|AL': [-86.8025, 33.5207], 'mobile|AL': [-88.0399, 30.6954],
        'biloxi|MS': [-88.8853, 30.3960], 'jackson|MS': [-90.1848, 32.2988],
        'little rock|AR': [-92.2896, 34.7465], 'fayetteville|AR': [-94.1574, 36.0626],
        'wichita|KS': [-97.3301, 37.6872], 'topeka|KS': [-95.6770, 39.0473],
        'kansas city|KS': [-94.6275, 39.1142], 'laughlin|NV': [-114.5730, 35.1678],
        'waterloo|IA': [-92.3426, 42.4928], 'ankeny|IA': [-93.6001, 41.7318],
        'rumford|ME': [-70.5509, 44.5537], 'airway heights|WA': [-117.5933, 47.6446]
    };

    let d3;
    let topojson;
    let projection;
    let geoPath;
    let root;
    let stateLayer;
    let markerLayer;
    let zoomBehavior;
    let mapHeight = HEIGHT;
    let globeRotation = [...INITIAL_GLOBE_ROTATION];
    let globeLayer;
    let graticuleLayer;
    let placeName;
    let afterCamera = null;
    let cameraTarget = null;
    let dragFrame = 0;
    let touchClickBlockedUntil = 0;
    let currentTransform;
    let stateFeatures = [];
    let stateFeatureByCode = new Map();
    let stateCenters = new Map();
    let australiaFeatures = [];
    let australiaCenters = new Map();
    let worldFeatures = [];
    let usFeatures = [];
    let rawEvents = [];
    let listedEvents = [];
    let listEvents = [];
    let currentListScope = 'all';
    let currentRegion = 'world';
    let currentCountry = 'all';
    let currentAustraliaState = '';
    let currentUsState = '';
    let currentAsiaSubregion = 'east-asia';
    let currentNorthAmericaSubregion = 'mainland';
    let filteredEvents = [];
    const eventAliases = new Map();
    let worldProjection = 'globe';
    let detailOrigin = null;
    let mapFailed = false;
    let currentRange = 'all';
    let selectedEventId = '';
    let selectedClusterKey = '';
    let userLocation = null;
    let nearMeActive = false;
    let currentRadius = DEFAULT_RADIUS;
    let calendarObjectUrl = '';
    let initialEventId = '';
    let posterRequest = 0;

    const coarsePointer = window.matchMedia('(pointer: coarse)');
    const normalizeText = value => String(value || '').replace(/\s+/g, ' ').trim();
    const clamp = (min, value, max) => Math.min(max, Math.max(min, value));

    function canonicalCountry(value) {
        const key = normalizeText(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        return COUNTRY_ALIASES.get(key) || '';
    }
    function knownJapanVenue(event) {
        const venue = normalizeText(event.venue);
        if (/バンテリン|Vantelin|Nagoya Dome/i.test(venue)) return { city: 'Nagoya', latitude: 35.1815, longitude: 136.9066 };
        if (/LaLa arena TOKYO.BAY|ららアリーナ/i.test(venue)) return { city: 'Funabashi', latitude: 35.6947, longitude: 139.9826 };
        if (/さいたまスーパーアリーナ|Saitama Super Arena/i.test(venue)) return { city: 'Saitama', latitude: 35.8617, longitude: 139.6455 };
        return null;
    }
    function countryOf(event) {
        const explicit = canonicalCountry(event.country || event.country_code || event.countryCode);
        if (explicit) return explicit;
        if (normalizeText(event.promotion_key).toLowerCase() === 'rizin' && knownJapanVenue(event)) return 'japan';
        return '';
    }

    function australiaStateCode(value, coordinates) {
        const text = normalizeText(value).toLowerCase().replace(/^au-/, '').replace(/\./g, '');
        if (Object.hasOwn(AUSTRALIAN_STATES, text)) return text;
        const named = AUSTRALIAN_STATE_NAMES.get(text);
        return named || (coordinates && australiaFeatures.find(feature => d3.geoContains(feature, coordinates))?.id) || '';
    }
    function placeLabel(event) {
        if (event.countrySlug === 'canada') {
            return [event.city, event.stateName, 'Canada'].filter(Boolean).join(', ');
        }
        if (COUNTRIES[event.countrySlug]?.region === 'oceania') {
            const city = String(event.city || '').trim();
            const division = String(event.stateName || '').trim();
            const distinctDivision = division && division.toLocaleLowerCase() !== city.toLocaleLowerCase();
            return [city, distinctDivision ? division : '', COUNTRIES[event.countrySlug].name]
                .filter(Boolean).join(', ');
        }
        if (COUNTRIES[event.countrySlug]?.region === 'europe') {
            const city = String(event.city || '').trim();
            const division = String(event.stateName || '').trim();
            const distinctDivision = division && division.toLocaleLowerCase() !== city.toLocaleLowerCase();
            return [city, distinctDivision ? division : '', COUNTRIES[event.countrySlug].name]
                .filter(Boolean).join(', ');
        }
        if (COUNTRIES[event.countrySlug]?.region === 'africa') {
            const city = String(event.city || '').trim();
            const division = String(event.stateName || '').trim();
            const distinctDivision = division && division.toLocaleLowerCase() !== city.toLocaleLowerCase();
            return [city, distinctDivision ? division : '', COUNTRIES[event.countrySlug].name]
                .filter(Boolean).join(', ');
        }
        if (COUNTRIES[event.countrySlug]?.region === 'south-america') {
            const place = String(event.city || '').trim();
            const division = String(event.stateName || '').trim();
            const distinctDivision = division && division.toLocaleLowerCase() !== place.toLocaleLowerCase();
            return [place, distinctDivision ? division : '', COUNTRIES[event.countrySlug].name]
                .filter(Boolean).join(', ');
        }
        const suffix = event.countrySlug === 'united-states' ? event.stateCode
            : event.countrySlug === 'mexico' ? (event.stateName || 'Mexico')
            : COUNTRIES[event.countrySlug]?.name || event.stateName;
        return [event.city, suffix].filter(Boolean).join(', ');
    }
    function eventToday(event) {
        const zones = {
            japan: 'Asia/Tokyo', mexico: 'America/Mexico_City',
            brazil: 'America/Sao_Paulo', argentina: 'America/Argentina/Buenos_Aires',
            chile: 'America/Santiago', colombia: 'America/Bogota', peru: 'America/Lima',
            ecuador: 'America/Guayaquil', bolivia: 'America/La_Paz',
            uruguay: 'America/Montevideo', paraguay: 'America/Asuncion',
            venezuela: 'America/Caracas', guyana: 'America/Guyana',
            suriname: 'America/Paramaribo',
            'belize': 'America/Belize', guatemala: 'America/Guatemala',
            'el-salvador': 'America/El_Salvador', honduras: 'America/Tegucigalpa',
            nicaragua: 'America/Managua', 'costa-rica': 'America/Costa_Rica', panama: 'America/Panama',
            cuba: 'America/Havana', jamaica: 'America/Jamaica', haiti: 'America/Port-au-Prince',
            'dominican-republic': 'America/Santo_Domingo', bahamas: 'America/Nassau',
            'trinidad-and-tobago': 'America/Port_of_Spain', barbados: 'America/Barbados',
            'antigua-and-barbuda': 'America/Antigua', 'saint-kitts-and-nevis': 'America/St_Kitts',
            dominica: 'America/Dominica', 'saint-lucia': 'America/St_Lucia',
            'saint-vincent-and-the-grenadines': 'America/St_Vincent', grenada: 'America/Grenada',
            aruba: 'America/Aruba', curacao: 'America/Curacao',
            'sint-maarten': 'America/Lower_Princes', 'saint-martin': 'America/Marigot',
            'puerto-rico': 'America/Puerto_Rico', guadeloupe: 'America/Guadeloupe',
            martinique: 'America/Martinique', 'cayman-islands': 'America/Cayman',
            'turks-and-caicos': 'America/Grand_Turk', 'us-virgin-islands': 'America/St_Thomas',
            'british-virgin-islands': 'America/Tortola', bonaire: 'America/Kralendijk',
            canada: 'America/Toronto', 'united-states': 'America/Chicago',
            'south-korea': 'Asia/Seoul', china: 'Asia/Shanghai',
            'taiwan': 'Asia/Taipei',
            'mongolia': 'Asia/Ulaanbaatar',
            'north-korea': 'Asia/Pyongyang',
            'thailand': 'Asia/Bangkok',
            'vietnam': 'Asia/Ho_Chi_Minh',
            'indonesia': 'Asia/Jakarta',
            'philippines': 'Asia/Manila',
            'singapore': 'Asia/Singapore',
            'malaysia': 'Asia/Kuala_Lumpur',
            'cambodia': 'Asia/Phnom_Penh',
            'myanmar': 'Asia/Yangon',
            'laos': 'Asia/Vientiane',
            'brunei': 'Asia/Brunei',
            'timor-leste': 'Asia/Dili',
            'india': 'Asia/Kolkata',
            'pakistan': 'Asia/Karachi',
            'bangladesh': 'Asia/Dhaka',
            'nepal': 'Asia/Kathmandu',
            'sri-lanka': 'Asia/Colombo',
            'bhutan': 'Asia/Thimphu',
            'maldives': 'Indian/Maldives',
            'afghanistan': 'Asia/Kabul',
            'kazakhstan': 'Asia/Almaty',
            'uzbekistan': 'Asia/Tashkent',
            'kyrgyzstan': 'Asia/Bishkek',
            'tajikistan': 'Asia/Dushanbe',
            'turkmenistan': 'Asia/Ashgabat',
            'united-arab-emirates': 'Asia/Dubai',
            'bahrain': 'Asia/Bahrain',
            'saudi-arabia': 'Asia/Riyadh',
            'qatar': 'Asia/Qatar',
            'kuwait': 'Asia/Kuwait',
            'oman': 'Asia/Muscat',
            'jordan': 'Asia/Amman',
            'iran': 'Asia/Tehran',
            'iraq': 'Asia/Baghdad',
            'lebanon': 'Asia/Beirut',
            'israel': 'Asia/Jerusalem',
            'yemen': 'Asia/Aden',
            'syria': 'Asia/Damascus',
            'armenia': 'Asia/Yerevan',
            'azerbaijan': 'Asia/Baku',
            'georgia': 'Asia/Tbilisi',
            'united-kingdom': 'Europe/London', poland: 'Europe/Warsaw',
            france: 'Europe/Paris', germany: 'Europe/Berlin',
            'czechia': 'Europe/Prague',
            'slovakia': 'Europe/Bratislava',
            'austria': 'Europe/Vienna',
            'netherlands': 'Europe/Amsterdam',
            'belgium': 'Europe/Brussels',
            'sweden': 'Europe/Stockholm',
            'finland': 'Europe/Helsinki',
            'norway': 'Europe/Oslo',
            'denmark': 'Europe/Copenhagen',
            'ireland': 'Europe/Dublin',
            'spain': 'Europe/Madrid',
            'portugal': 'Europe/Lisbon',
            'italy': 'Europe/Rome',
            'switzerland': 'Europe/Zurich',
            'croatia': 'Europe/Zagreb',
            'serbia': 'Europe/Belgrade',
            'slovenia': 'Europe/Ljubljana',
            'bosnia': 'Europe/Sarajevo',
            'montenegro': 'Europe/Podgorica',
            'albania': 'Europe/Tirane',
            'north-macedonia': 'Europe/Skopje',
            'greece': 'Europe/Athens',
            'bulgaria': 'Europe/Sofia',
            'romania': 'Europe/Bucharest',
            'hungary': 'Europe/Budapest',
            'estonia': 'Europe/Tallinn',
            'latvia': 'Europe/Riga',
            'lithuania': 'Europe/Vilnius',
            'ukraine': 'Europe/Kyiv',
            'belarus': 'Europe/Minsk',
            'moldova': 'Europe/Chisinau',
            'iceland': 'Atlantic/Reykjavik',
            'cyprus': 'Asia/Nicosia',
            'turkey': 'Europe/Istanbul',
            'russia': 'Europe/Moscow',
            'luxembourg': 'Europe/Luxembourg',
            'malta': 'Europe/Malta',
            'andorra': 'Europe/Andorra',
            'monaco': 'Europe/Monaco',
            'liechtenstein': 'Europe/Vaduz',
            'san-marino': 'Europe/San_Marino',
            'kosovo': 'Europe/Belgrade',
            australia: 'Australia/Sydney', 'new-zealand': 'Pacific/Auckland',
            'papua-new-guinea': 'Pacific/Port_Moresby',
            'south-africa': 'Africa/Johannesburg',
            kenya: 'Africa/Nairobi', rwanda: 'Africa/Kigali',
            nigeria: 'Africa/Lagos', uganda: 'Africa/Kampala',
            ghana: 'Africa/Accra', egypt: 'Africa/Cairo',
            morocco: 'Africa/Casablanca', 'dr-congo': 'Africa/Kinshasa',
            senegal: 'Africa/Dakar', 'ivory-coast': 'Africa/Abidjan'
        };
        // Events follow the date of their own province, not Toronto's clock.
        const canadaZones = {
            'British Columbia': 'America/Vancouver',
            Alberta: 'America/Edmonton',
            Saskatchewan: 'America/Regina',
            Manitoba: 'America/Winnipeg',
            Ontario: 'America/Toronto',
            Quebec: 'America/Toronto',
            'New Brunswick': 'America/Moncton',
            'Nova Scotia': 'America/Halifax',
            'Prince Edward Island': 'America/Halifax',
            'Newfoundland and Labrador': 'America/St_Johns',
            Yukon: 'America/Whitehorse',
            'Northwest Territories': 'America/Yellowknife',
            Nunavut: 'America/Iqaluit'
        };
        // Australian states span multiple local calendar dates; do not apply Sydney time to Perth.
        const australiaZones = {
            'Western Australia': 'Australia/Perth',
            'South Australia': 'Australia/Adelaide',
            'Queensland': 'Australia/Brisbane',
            'New South Wales': 'Australia/Sydney',
            Victoria: 'Australia/Melbourne',
            Tasmania: 'Australia/Hobart',
            'Northern Territory': 'Australia/Darwin',
            'Australian Capital Territory': 'Australia/Sydney'
        };
        const zone = (event.countrySlug === 'canada'
            ? canadaZones[event.stateName] || zones.canada
            : event.countrySlug === 'australia'
                ? australiaZones[event.stateName] || zones.australia
                : zones[event.countrySlug]) || 'UTC';
        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit'
        }).formatToParts(new Date());
        const p = type => parts.find(part => part.type === type)?.value || '';
        return p('year') + '-' + p('month') + '-' + p('day');
    }
    function dateOffset(iso, days) {
        const day = new Date(iso + 'T12:00:00Z');
        day.setUTCDate(day.getUTCDate() + days);
        return day.toISOString().slice(0, 10);
    }

    function localDay(date = new Date()) {
        return new Date(date.getFullYear(), date.getMonth(), date.getDate());
    }

    function addCalendarDays(date, amount) {
        const next = new Date(date);
        next.setDate(next.getDate() + amount);
        return next;
    }

    function eventDate(event) {
        if (event.starts_at) {
            const precise = new Date(event.starts_at);
            if (!Number.isNaN(precise.getTime())) return precise;
        }
        if (!event.date) return null;
        const date = new Date(`${event.date}T12:00:00`);
        return Number.isNaN(date.getTime()) ? null : date;
    }

    function eventCalendarDay(event) {
        if (event.date && /^20\d{2}-\d{2}-\d{2}$/.test(event.date)) {
            const [year, month, day] = event.date.split('-').map(Number);
            return new Date(year, month - 1, day);
        }
        const date = eventDate(event);
        return date ? localDay(date) : null;
    }

    function parseLocation(event) {
        const explicitState = normalizeText(event.state || event.state_code).toUpperCase();
        if (STATES[explicitState] && event.city) {
            return { city: normalizeText(event.city), stateCode: explicitState, stateName: STATES[explicitState][0] };
        }

        const source = [event.location, event.venue, event.title].filter(Boolean).join(' · ');
        let stateCode = '';
        let stateName = '';
        for (const [code, [name]] of Object.entries(STATES)) {
            const namePattern = new RegExp(`(?:,|·|\\s)\\s*${name.replace(/ /g, '\\s+')}\\b`, 'i');
            const codePattern = new RegExp(`(?:,|·|\\s)\\s*${code}\\b`, 'i');
            if (namePattern.test(source) || codePattern.test(source)) {
                stateCode = code;
                stateName = name;
                break;
            }
        }
        if (!stateCode) return null;

        const pieces = source.split('·').map(part => part.trim()).filter(Boolean);
        const locationPiece = pieces.find(part => {
            const lower = part.toLowerCase();
            return lower.includes(stateName.toLowerCase()) || new RegExp(`\\b${stateCode.toLowerCase()}\\b`).test(lower);
        }) || source;
        let city = normalizeText(locationPiece.split(',')[0]);
        if (!city || city.toLowerCase() === stateName.toLowerCase()) city = '';
        city = city.replace(/\b(?:usa|united states)\b/ig, '').trim();
        return { city, stateCode, stateName };
    }

    function locateEvent(event, index) {
        const countrySlug = countryOf(event);
        if (!countrySlug) return null;
        const isUs = countrySlug === 'united-states';
        const known = countrySlug === 'japan' ? knownJapanVenue(event) : null;
        const location = isUs ? parseLocation(event) : {
            city: normalizeText(event.city) || known?.city || '',
            stateCode: '',
            stateName: normalizeText(event.state)
        };
        if (!location) return null;
        const longitude = Number(event.longitude ?? event.lng ?? known?.longitude);
        const latitude = Number(event.latitude ?? event.lat ?? known?.latitude);
        const hasSourceCoordinates = Number.isFinite(longitude) && Math.abs(longitude) <= 180
            && Number.isFinite(latitude) && Math.abs(latitude) <= 90;
        const sourceCoordinates = hasSourceCoordinates ? [longitude, latitude] : null;
        const isAustralia = countrySlug === 'australia';
        if (isAustralia) {
            location.stateCode = australiaStateCode(event.state_code) || australiaStateCode(event.state, sourceCoordinates);
            location.stateName = AUSTRALIAN_STATES[location.stateCode] || location.stateName;
        }
        if (!isUs && !location.city && !location.stateCode) return null;
        const cityKey = location.city.toLowerCase() + '|' + location.stateCode;
        const cityCoordinates = isUs ? CITY_COORDS[cityKey] : null;
        const coordinates = sourceCoordinates || cityCoordinates;
        const mapCoordinates = coordinates || (isAustralia ? australiaCenters : stateCenters).get(location.stateCode);
        const point = mapCoordinates && projection ? projection(mapCoordinates) : null;
        const precision = coordinates ? (hasSourceCoordinates ? event.location_precision || 'source' : 'city') : 'state';
        const isProjected = point?.every(Number.isFinite);
        return {
            ...event,
            mapId: event.id || ('event-' + index),
            dateObject: eventDate(event),
            calendarDay: eventCalendarDay(event),
            countrySlug,
            city: location.city,
            stateCode: location.stateCode,
            stateName: location.stateName,
            locationPrecision: precision,
            mapCoordinates,
            geoLongitude: coordinates ? coordinates[0] : null,
            geoLatitude: coordinates ? coordinates[1] : null,
            distanceMiles: null,
            x: isProjected ? point[0] : null, y: isProjected ? point[1] : null
        };
    }

    function canonicalEventKey(event) {
        const url = externalEventUrl(event.official_url);
        if (!url) return '';
        const { hostname, pathname } = new URL(url);
        const path = pathname.replace(/\/+$/, '');
        if (!/\/(?:events?|tournamentnext)\/[^/]+$/i.test(path) || /\/(?:upcoming|schedule|tickets|calendar|results)$/i.test(path)) return '';
        return hostname.replace(/^www\./, '').toLowerCase() + path;
    }

    function reconcileEvents(data) {
        const overrides = data?.event_overrides || {};
        const viewing = data?.viewing || {};
        const records = new Map();
        const byId = new Map((Array.isArray(data?.events) ? data.events : [])
            .filter(event => event?.id).map(event => [String(event.id), event]));
        for (const [id, source] of byId) {
            const event = { ...source, ...(overrides[id] || {}), id };
            const key = canonicalEventKey(source) || canonicalEventKey(event) || id;
            const group = records.get(key) || [];
            group.push(event);
            records.set(key, group);
        }
        return [...records.values()].map(events => {
            // The structured card supplies current participants. A regional
            // listing can supply the pin and venue for the same event.
            const preferred = events.findLast(event => event.sections?.some(section => section.bouts?.length)) || events[0];
            const merged = { ...preferred };
            const location = events.find(event => countryOf(event) && event.city && Number.isFinite(event.latitude)
                && Number.isFinite(event.longitude)) || events.find(event => countryOf(event) && event.city) || preferred;
            for (const field of ['city', 'state', 'state_code', 'country', 'location', 'latitude', 'longitude',
                'location_precision', 'location_source', 'map_location_precision']) {
                if (location[field] != null && location[field] !== '') merged[field] = location[field];
            }
            if (!merged.venue || /\b(?:venue )?tba\b/i.test(merged.venue)) merged.venue = location.venue || '';
            merged.date_note ??= location.date_note;
            merged.poster_url ||= location.poster_url;
            merged.starts_at ||= location.starts_at;
            for (const event of events) eventAliases.set(event.id, preferred.id);
            const candidates = [preferred, ...events.filter(event => event !== preferred)];
            const verified = candidates.flatMap(event => [viewing[event.id], event.viewing])
                .filter(entry => entry?.date === merged.date);
            merged.viewing = verified.find(entry => entry.url) || verified[0];
            return merged;
        });
    }

    function titleMatchup(title) {
        const text = normalizeText(title)
  .replace(/\s+-\s+\d{1,2}\/\d{1,2}\s*$/i, '')
  .replace(/\s+\|.*$/, '');
        const afterColon = text.includes(':') ? text.split(':').slice(1).join(':').trim() : text;
        const match = afterColon.match(/^(.{2,70}?)\s+(?:vs\.?|v\.)\s+(.{2,70}?)(?:\s+[–—-]\s+.*)?$/i);
        return match ? [normalizeText(match[1]), normalizeText(match[2])] : [];
    }

    function weightFromText(value) {
        const text = normalizeText(value);
        const match = text.match(/\b(Women'?s\s+(?:Strawweight|Flyweight|Bantamweight|Featherweight)|Light Heavyweight|Heavyweight|Middleweight|Welterweight|Lightweight|Featherweight|Bantamweight|Flyweight|Strawweight|Catchweight)\b/i);
        if (!match) return '';
        let weight = match[1].replace(/women'?s/i, "Women's");
        if (/\b(?:title|championship|champion|world title)\b/i.test(text) && !/title|championship/i.test(weight)) {
  weight += ' Championship';
        }
        return weight;
    }

    function mainInfo(event) {
        const sections = Array.isArray(event?.sections) ? event.sections : [];
        const bouts = sections.flatMap(section => Array.isArray(section?.bouts) ? section.bouts : []);
        if (bouts.length) {
  const bout = bouts.find(item => /main event/i.test(normalizeText(item?.label)))
      || [...bouts].sort((a, b) => Number(a?.order || 999) - Number(b?.order || 999))[0];
  return {
      fighters: (bout?.fighters || []).map(item => normalizeText(item?.name || item)).filter(Boolean).slice(0, 2),
      weight: normalizeText(bout?.weight_class || bout?.weight || bout?.division) || weightFromText(bout?.label)
  };
        }
        const stored = event?.main_event;
        if (stored && typeof stored === 'object') {
  return {
      fighters: (stored.fighters || []).map(item => normalizeText(item?.name || item)).filter(Boolean).slice(0, 2),
      weight: normalizeText(stored.weight_class || stored.weight || stored.division) || weightFromText(event?.title)
  };
        }
        return {
  fighters: titleMatchup(event?.title),
  weight: normalizeText(event?.weight_class || event?.division) || weightFromText(event?.title)
        };
    }

    function usablePoster(url) {
        const value = normalizeText(url);
        if (!/^https?:\/\//i.test(value)) return '';
        if (/(?:tribe[-_]?loading|loading(?:[-_.]|$)|spinner|preloader|placeholder|blank\.gif|transparent\.gif|favicon|logo(?:[-_.]|$))/i.test(value)) return '';
        return value;
    }

    function hidePoster() {
        posterRequest += 1;
        if (!detailPosterWrap || !detailPoster) return;
        detailPosterWrap.hidden = true;
        detailPosterWrap.dataset.posterReady = 'false';
        detailPoster.removeAttribute('src');
        detailPoster.alt = '';
    }

    function renderPoster(event) {
        if (!detailPosterWrap || !detailPoster) return;
        const requestId = ++posterRequest;
        detailPosterWrap.hidden = true;
        detailPosterWrap.dataset.posterReady = 'false';
        detailPoster.removeAttribute('src');
        detailPoster.alt = '';

        const url = usablePoster(event?.poster || event?.poster_url || event?.image || event?.image_url);
        if (!url) return;

        const probe = new Image();
        probe.decoding = 'async';
        probe.referrerPolicy = 'no-referrer';
        probe.onload = () => {
  if (requestId !== posterRequest) return;
  if (probe.naturalWidth < 180 || probe.naturalHeight < 120) return;
  detailPoster.src = url;
  detailPoster.alt = `${normalizeText(event.promotion) || 'MMA'} ${normalizeText(event.title) || 'event'} poster`;
  detailPosterWrap.dataset.posterReady = 'true';
  detailPosterWrap.hidden = false;
        };
        probe.onerror = () => {
  if (requestId === posterRequest) hidePoster();
        };
        probe.src = url;
    }

    function dateLabel(event) {
        const date = event.calendarDay || event.dateObject;
        if (!date) return 'Date TBA';
        return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
    }

    function shortDateLabel(event) {
        const date = event.calendarDay || event.dateObject;
        if (!date) return 'TBA';
        return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
    }

    function dateHeading(event) {
        const date = event.calendarDay || event.dateObject;
        if (!date) return 'DATE TBA';
        return date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase();
    }

    function dateKey(event) {
        if (event.date) return event.date;
        const date = event.calendarDay || event.dateObject;
        if (!date) return '9999-TBA';
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    }

    function isFuture(event) {
        if (event.date && /^20\d{2}-\d{2}-\d{2}$/.test(event.date)) return event.date >= eventToday(event);
        if (!event.calendarDay) return true;
        return event.calendarDay >= localDay();
    }
    function weekStart(iso) {
        const day = new Date(iso + 'T12:00:00Z');
        day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
        return day.toISOString().slice(0, 10);
    }
    function matchesRange(event) {
        if (currentRange === 'all') return true;
        if (!event.date || !/^20\d{2}-\d{2}-\d{2}$/.test(event.date)) return false;
        const today = eventToday(event);
        if (currentRange === 'today') return event.date === today;
        if (currentRange === '30') return event.date >= today && event.date < dateOffset(today, 30);
        const startOfWeek = weekStart(today);
        if (currentRange === 'week') return event.date >= today && event.date < dateOffset(startOfWeek, 7);
        if (currentRange === 'next-week')
            return event.date >= dateOffset(startOfWeek, 7) && event.date < dateOffset(startOfWeek, 14);
        return true;
    }

    function haversineMiles(lat1, lon1, lat2, lon2) {
        const toRad = value => value * Math.PI / 180;
        const earthRadiusMiles = 3958.7613;
        const dLat = toRad(lat2 - lat1);
        const dLon = toRad(lon2 - lon1);
        const a = Math.sin(dLat / 2) ** 2
            + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
        return 2 * earthRadiusMiles * Math.asin(Math.sqrt(a));
    }

    function computeDistances() {
        if (!userLocation) return;
        listedEvents.forEach(event => {
            if (!Number.isFinite(event.geoLatitude) || !Number.isFinite(event.geoLongitude)) {
                event.distanceMiles = null;
                return;
            }
            event.distanceMiles = haversineMiles(
                userLocation.latitude,
                userLocation.longitude,
                event.geoLatitude,
                event.geoLongitude
            );
        });
    }

    function populateCompatibilityFilters() {
        const previousPromotion = promotionFilter?.value || '';
        const promotions = [...new Set(listedEvents.map(event => normalizeText(event.promotion)).filter(Boolean))]
            .sort((a, b) => a.localeCompare(b));
        promotionFilter?.replaceChildren(new Option('All promotions', ''));
        promotions.forEach(name => promotionFilter?.append(new Option(name, name)));
        if (promotionFilter && promotions.includes(previousPromotion)) promotionFilter.value = previousPromotion;
    }

    function normalizedRange(value) {
        if (value === 'weekend') return 'week';
        return ['today', 'week', 'next-week', '30', 'all'].includes(value) ? value : 'all';
    }

    function applyUrlState() {
        const params = new URLSearchParams(window.location.search);
        currentRange = normalizedRange(params.get('range') || (params.has('event') ? 'all' : 'week'));
        const requestedEvent = params.get('event') || '';
        initialEventId = eventAliases.get(requestedEvent) || requestedEvent;
        worldProjection = params.get('view') === 'flat' ? 'flat' : 'globe';
        const requestedRegion = params.get('region');
        currentRegion = Object.hasOwn(REGIONS, requestedRegion) ? requestedRegion : (COUNTRIES[params.get('country')]?.region || 'world');
        currentAsiaSubregion = Object.hasOwn(ASIA_SUBREGIONS, params.get('subregion'))
            ? params.get('subregion') : 'east-asia';
        currentNorthAmericaSubregion = Object.hasOwn(NORTH_AMERICA_SUBREGIONS, params.get('subregion'))
            ? params.get('subregion') : 'mainland';
        currentCountry = params.get('country') || 'all';

        if (currentCountry !== 'all' && !REGIONS[currentRegion].countries.includes(currentCountry))
            currentCountry = 'all';

        if (!params.has('region') && !params.has('country') && initialEventId) {
            const raw = rawEvents.find(event => String(event.id) === initialEventId);
            const country = raw && countryOf(raw);
            if (country) currentCountry = country;
        }
        if (currentCountry !== 'all') setCountryScope(currentCountry);
        else if (currentRegion === 'north-america') {
            if (initialEventId && !params.has('subregion')) {
                const raw = rawEvents.find(event => String(event.id) === initialEventId);
                const country = raw && countryOf(raw);
                const matchedGroup = Object.keys(NORTH_AMERICA_SUBREGIONS).find(id =>
                    NORTH_AMERICA_SUBREGIONS[id].countries.includes(country));
                if (matchedGroup) currentNorthAmericaSubregion = matchedGroup;
            }
        }
        if (currentRegion === 'asia') {
            if (initialEventId && !params.has('subregion')) {
                const raw = rawEvents.find(event => String(event.id) === initialEventId);
                const country = raw && countryOf(raw);
                const matchedGroup = Object.keys(ASIA_SUBREGIONS).find(id =>
                    ASIA_SUBREGIONS[id].countries.includes(country));
                if (matchedGroup) currentAsiaSubregion = matchedGroup;
            }
        }
        currentListScope = params.get('list') === 'all' ? 'all'
            : params.get('list') === 'map' || !isWorldOverview() ? 'map' : 'all';
        const requestedState = australiaStateCode(params.get('state'));
        currentAustraliaState = currentCountry === 'australia' ? requestedState : '';
        const usState = normalizeText(params.get('state')).toUpperCase();
        currentUsState = currentCountry === 'united-states' && Object.hasOwn(STATES, usState) ? usState : '';
        if (searchInput) searchInput.value = params.get('q') || '';
        rangeButtons.forEach(button =>
            button.setAttribute('aria-pressed', String(button.dataset.range === currentRange)));
        listScopeButtons.forEach(button =>
            button.setAttribute('aria-pressed', String(button.dataset.eventListScope === currentListScope)));
    }

    function eventMapHistoryState() {
        return {
  ...(window.history.state || {}),
  eventMap: {
      range: currentRange,
      event: selectedEventId,
      cluster: selectedClusterKey,
      region: currentRegion,
      country: currentCountry,
      state: currentAustraliaState || currentUsState,
      subregion: currentRegion === 'asia' ? currentAsiaSubregion
          : currentRegion === 'north-america' ? currentNorthAmericaSubregion : ''
  }
        };
    }

    function syncUrl({ mode = 'replace' } = {}) {
        const url = new URL(window.location.href);
        const params = url.searchParams;
        ['range', 'list', 'state', 'promotion', 'level', 'q', 'radius', 'event', 'region', 'country', 'subregion', 'view'].forEach(key => params.delete(key));
        // The URL's implicit range is 'week'; preserve explicit All Upcoming on reload.
        if (currentRange !== 'week') params.set('range', currentRange);
        if (currentListScope !== (isWorldOverview() ? 'all' : 'map')) params.set('list', currentListScope);
        if (!isWorldOverview() || selectedEventId || selectedClusterKey) params.set('region', currentRegion);
        if (worldProjection === 'flat') params.set('view', 'flat');
        if (currentRegion === 'asia') params.set('subregion', currentAsiaSubregion);
        if (currentRegion === 'north-america' && currentNorthAmericaSubregion !== 'mainland')
            params.set('subregion', currentNorthAmericaSubregion);
        if (currentCountry !== 'all') params.set('country', currentCountry);
        if (currentAustraliaState || currentUsState) params.set('state', currentAustraliaState || currentUsState);
        if (searchInput?.value.trim()) params.set('q', searchInput.value.trim());
        if (promotionFilter?.value) params.set('promotion', promotionFilter.value);
        if (selectedEventId) params.set('event', selectedEventId);
        const target = `${url.pathname}${params.toString() ? `?${params}` : ''}${url.hash}`;
        const previous = window.history.state?.eventMap || {};
        const selectionChanged = previous.event !== selectedEventId
  || previous.cluster !== selectedClusterKey
  || previous.range !== currentRange
  || previous.region !== currentRegion
  || previous.country !== currentCountry
  || previous.state !== (currentAustraliaState || currentUsState)
  || previous.subregion !== (currentRegion === 'asia' ? currentAsiaSubregion
      : currentRegion === 'north-america' ? currentNorthAmericaSubregion : '');
        const state = eventMapHistoryState();
        if (mode === 'push' && selectionChanged) window.history.pushState(state, '', target);
        else window.history.replaceState(state, '', target);
    }

    function clusterFromKey(key) {
        const ids = new Set(String(key || '').split('|').filter(Boolean));
        if (ids.size < 2) return null;
        const events = filteredEvents.filter(event => ids.has(event.mapId));
        if (events.length < 2) return null;
        return {
  events,
  x: events.reduce((sum, event) => sum + event.x, 0) / events.length,
  y: events.reduce((sum, event) => sum + event.y, 0) / events.length
        };
    }

    function restoreHistorySelection() {
        if (nearMeActive) setNearMode(false);
        applyUrlState();
        selectedEventId = initialEventId;
        selectedClusterKey = selectedEventId ? '' : String(window.history.state?.eventMap?.cluster || '');
        rebuildMap({ resetZoom: true });
        if (promotionFilter) promotionFilter.value = new URLSearchParams(window.location.search).get('promotion') || '';
        applyFilters({ sync: false });

        const event = selectedEventId
  ? filteredEvents.find(item => item.mapId === selectedEventId)
      || listEvents.find(item => item.mapId === selectedEventId)
  : null;
        if (event) {
            if (root && isGlobe() && event.mapCoordinates) {
                globeRotation = event.mapCoordinates.map(value => -value);
                paintGlobe();
            }
            renderEventDetail(event);
        } else if (selectedClusterKey) {
  const cluster = clusterFromKey(selectedClusterKey);
  if (cluster) renderClusterDetail(cluster);
  else {
      selectedClusterKey = '';
      showEmptyDetail();
  }
        } else if (currentAustraliaState) {
            renderAustraliaStateEvents();
        } else if (currentUsState && root) {
            zoomToState(currentUsState);
        } else {
            showEmptyDetail();
        }
        renderSelectedState();
        renderResultSelectedState();
    }

    function renderStateActivity() {
        if (!stateLayer) return;
        const activeStates = new Set(filteredEvents.map(event => event.stateCode));
        const activeCountries = new Set(filteredEvents.map(event => String(Number(COUNTRIES[event.countrySlug]?.iso))));
        stateLayer.selectAll('.event-map-state')
            .attr('data-has-events', feature => String(
                currentCountry === 'united-states'
                    ? activeStates.has(STATE_BY_FIPS.get(String(feature.id)))
                    : currentCountry === 'australia' && australiaFeatures.length
                        ? activeStates.has(feature.id)
                        : activeCountries.has(String(Number(feature.id)))
            ));
    }

    function displayOrder(events) {
        return [...events].sort((a, b) => {
            const aTime = a.calendarDay?.getTime() ?? Infinity;
            const bTime = b.calendarDay?.getTime() ?? Infinity;
            if (aTime !== bTime) return aTime - bTime;
            if (nearMeActive) {
                const aDistance = Number.isFinite(a.distanceMiles) ? a.distanceMiles : Infinity;
                const bDistance = Number.isFinite(b.distanceMiles) ? b.distanceMiles : Infinity;
                if (aDistance !== bDistance) return aDistance - bDistance;
            }
            return normalizeText(a.title).localeCompare(normalizeText(b.title));
        });
    }

    function updateNearStatus() {
        if (!nearMeActive) return;
        const nearest = Math.min(...listEvents.map(event => event.distanceMiles));
        const radius = currentRadius.toLocaleString();
        const count = listEvents.length;
        nearStatus.textContent = count
            ? count + (count === 1 ? ' event' : ' events') + ' within ' + radius + ' mi · nearest ' + Math.round(nearest) + ' mi'
            : 'No events within ' + radius + ' mi for these filters';
    }

    function matchesEventFacets(event, queryTerms) {
        if (!matchesRange(event)) return false;
        if (promotionFilter?.value && event.promotion !== promotionFilter.value) return false;
        if (queryTerms.length) {
            const searchable = [event.title, event.promotion, event.city, event.venue, event.stateName,
                COUNTRIES[event.countrySlug]?.name].join(' ').toLowerCase();
            if (!queryTerms.every(term => searchable.includes(term))) return false;
        }
        return true;
    }

    function withinMapSelection(event) {
        if (currentRegion !== 'world' && COUNTRIES[event.countrySlug]?.region !== currentRegion) return false;
        if (currentRegion === 'asia'
            && !ASIA_SUBREGIONS[currentAsiaSubregion].countries.includes(event.countrySlug)) return false;
        if (currentRegion === 'north-america'
            && !NORTH_AMERICA_SUBREGIONS[currentNorthAmericaSubregion].countries.includes(event.countrySlug)) return false;
        if (currentCountry !== 'all' && event.countrySlug !== currentCountry) return false;
        const state = currentAustraliaState || currentUsState;
        if (state && event.stateCode !== state) return false;
        return !nearMeActive || (Number.isFinite(event.distanceMiles) && event.distanceMiles <= currentRadius);
    }

    function applyFilters({ sync = true } = {}) {
        currentRadius = Number(radiusFilter?.value) || DEFAULT_RADIUS;
        const queryTerms = normalizeText(searchInput?.value).toLowerCase().split(/\s+/).filter(Boolean);
        const matching = listedEvents.filter(event => matchesEventFacets(event, queryTerms));
        const scoped = matching.filter(withinMapSelection);
        filteredEvents = scoped.filter(event => Number.isFinite(event.x) && Number.isFinite(event.y));
        listEvents = currentListScope === 'map' || nearMeActive ? scoped : matching;
        listScopeButtons.forEach(button => button.setAttribute('aria-pressed',
            String(button.dataset.eventListScope === currentListScope)));
        if (eventCount) eventCount.textContent = String(filteredEvents.length);
        if (regionSummary) regionSummary.textContent = scoped.length + (scoped.length === 1 ? ' event' : ' events');
        if (selectedEventId && !listEvents.some(event => event.mapId === selectedEventId)) {
            cancelCamera();
            selectedEventId = '';
            selectedClusterKey = '';
            showEmptyDetail();
        }
        if (root) {
            renderStateActivity();
            renderMarkers();
        }
        renderResults();
        if (currentAustraliaState && !selectedEventId && !selectedClusterKey && !clusterCard.hidden) renderAustraliaStateEvents();
        updateNearStatus();
        if (sync) syncUrl();
    }

    function clusterEvents(events) {
        const scale = currentTransform?.k || 1;
        const threshold = (isGlobe() ? 22 : 26) / scale;
        const cellSize = Math.max(threshold, 1);
        const cells = new Map();
        const clusters = [];

        const cellKey = (x, y) => `${x}|${y}`;
        events.forEach(event => {
            const cx = Math.floor(event.x / cellSize);
            const cy = Math.floor(event.y / cellSize);
            let cluster = null;
            for (let dx = -1; dx <= 1 && !cluster; dx += 1) {
                for (let dy = -1; dy <= 1 && !cluster; dy += 1) {
                    const candidates = cells.get(cellKey(cx + dx, cy + dy)) || [];
                    cluster = candidates.find(candidate => candidate.events[0].countrySlug === event.countrySlug
                        && Math.hypot(event.x - candidate.x, event.y - candidate.y) <= threshold) || null;
                }
            }
            if (!cluster) {
                cluster = { x: event.x, y: event.y, events: [] };
                clusters.push(cluster);
                const key = cellKey(cx, cy);
                const bucket = cells.get(key) || [];
                bucket.push(cluster);
                cells.set(key, bucket);
            }
            cluster.events.push(event);
            const count = cluster.events.length;
            cluster.x += (event.x - cluster.x) / count;
            cluster.y += (event.y - cluster.y) / count;
        });
        return clusters;
    }

    function clusterKey(cluster) {
        return cluster.events.map(event => event.mapId).sort().join('|');
    }

    function showEmptyDetail() {
        detailCard.hidden = true;
        clusterCard.hidden = true;
        detailEmpty.hidden = false;
        hidePoster();
    }

    function escapeIcs(value) {
        return String(value || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
    }

    const scheduleZones = {
        ET: 'America/New_York', CT: 'America/Chicago', MT: 'America/Denver', PT: 'America/Los_Angeles'
    };

    function scheduledTime(date, text) {
        const match = normalizeText(text).match(/^(\d{1,2}):([0-5]\d)\s*(AM|PM)\s*(ET|CT|MT|PT)$/i);
        if (!date || !match) return null;
        const [, hour, minute, period, zone] = match;
        if (+hour < 1 || +hour > 12) return null;
        const hours = (+hour % 12) + (period.toUpperCase() === 'PM' ? 12 : 0);
        const wallTime = Date.parse(date + 'T' + String(hours).padStart(2, '0') + ':' + minute + ':00Z');
        if (!Number.isFinite(wallTime)) return null;
        const zoneName = new Intl.DateTimeFormat('en-US', {
            timeZone: scheduleZones[zone.toUpperCase()], timeZoneName: 'longOffset'
        }).formatToParts(wallTime).find(part => part.type === 'timeZoneName')?.value;
        const offset = zoneName?.match(/^GMT([+-])(\d{2}):(\d{2})$/);
        if (!offset) return null;
        const minutes = (Number(offset[2]) * 60 + Number(offset[3])) * (offset[1] === '-' ? -1 : 1);
        return new Date(wallTime - minutes * 60_000);
    }

    function verifiedTimes(event) {
        const parts = event.viewing?.schedule || event.sections || [];
        const times = parts.map(part => ({ label: normalizeText(part.title), start: scheduledTime(event.date, part.time) }))
            .filter(part => part.start)
            .sort((a, b) => a.start - b.start);
        if (times.length) return times;
        const raw = event.starts_at || '';
        const exact = /T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw) ? new Date(raw) : null;
        return exact && Number.isFinite(exact.getTime()) ? [{ label: 'Start', start: exact }] : [];
    }

    const icsTimestamp = date => date.toISOString().replace(/[-:]|\.\d{3}/g, '');

    function calendarHref(event, times) {
        if (calendarObjectUrl) URL.revokeObjectURL(calendarObjectUrl);
        calendarObjectUrl = null;
        const day = event.calendarDay;
        if (!day) return '';
        const start = `${day.getFullYear()}${String(day.getMonth() + 1).padStart(2, '0')}${String(day.getDate()).padStart(2, '0')}`;
        const endDay = addCalendarDays(day, 1);
        const end = `${endDay.getFullYear()}${String(endDay.getMonth() + 1).padStart(2, '0')}${String(endDay.getDate()).padStart(2, '0')}`;
        const summary = normalizeText(event.title) || normalizeText(event.promotion) || 'MMA event';
        const location = [normalizeText(event.venue), placeLabel(event)].filter(value => value && !/\bTBA\b/i.test(value)).join(', ');
        const lines = [
            'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MMA Matlock//Event Map//EN', 'BEGIN:VEVENT',
            `UID:${escapeIcs(event.mapId)}@mmamatlock.com`, `DTSTAMP:${icsTimestamp(new Date())}`,
            times.length ? `DTSTART:${icsTimestamp(times[0].start)}` : `DTSTART;VALUE=DATE:${start}`,
            times.length ? '' : `DTEND;VALUE=DATE:${end}`,
            `SUMMARY:${escapeIcs(summary)}`, `LOCATION:${escapeIcs(location)}`,
            times.length ? `DESCRIPTION:${escapeIcs(times.map(part => part.label + ' · ' + part.start.toISOString()).join('\n'))}` : '',
            event.official_url ? `URL:${event.official_url}` : '', 'END:VEVENT', 'END:VCALENDAR'
        ].filter(Boolean).join('\r\n');
        calendarObjectUrl = URL.createObjectURL(new Blob([lines], { type: 'text/calendar;charset=utf-8' }));
        return calendarObjectUrl;
    }

    function externalEventUrl(value) {
        try {
            const url = new URL(value);
            if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return '';
            if (/(^|\.)mmamatlock\.com$/i.test(url.hostname)) return '';
            return url.href;
        } catch {
            return '';
        }
    }

    function setDetailLink(link, url) {
        link.hidden = !url;
        if (url) link.href = url;
        else link.removeAttribute('href');
    }

    function renderEventDetail(event) {
        if (!event) return;
        detailEmpty.hidden = true;
        clusterCard.hidden = true;
        detailCard.hidden = false;
        detailPromotion.textContent = normalizeText(event.promotion) || 'MMA';
        detailDate.textContent = dateLabel(event);
        detailDate.dateTime = event.date || event.dateObject?.toISOString() || '';
        detailTitle.textContent = normalizeText(event.title) || normalizeText(event.promotion) || 'MMA event';
        const times = verifiedTimes(event);
        detailStartTimes.hidden = !times.length;
        const timeFormat = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
        detailStartTimes.textContent = times.map(part => part.label + ' ' + timeFormat.format(part.start)).join(' · ');

        const info = mainInfo(event);
        detailMatchup.hidden = info.fighters.length < 2;
        detailFighters.textContent = info.fighters.join(' vs. ');
        detailWeight.textContent = info.weight || '';
        detailWeight.hidden = !info.weight;
        renderPoster(event);

        detailLocation.textContent = [placeLabel(event), event.locationPrecision === 'state' ? 'State-level pin' : '']
            .filter(Boolean).join(' · ');
        detailLocation.hidden = !detailLocation.textContent;
        if (dateNote) { dateNote.textContent = normalizeText(event.date_note); dateNote.hidden = !dateNote.textContent; }
        if (Number.isFinite(event.distanceMiles)) {
  detailDistance.hidden = false;
  detailDistance.textContent = `${Math.round(event.distanceMiles)} mi away`;
        } else {
  detailDistance.hidden = true;
  detailDistance.textContent = '';
        }
        const venue = normalizeText(event.venue);
        detailVenue.textContent = venue && venue !== detailTitle.textContent ? venue : '';
        detailVenue.hidden = !detailVenue.textContent;

        const sourceUrl = [event.official_url, event.source_url, event.ticket_url].map(externalEventUrl).find(Boolean);
        setDetailLink(detailSource, sourceUrl);
        const viewing = event.viewing;
        const watchUrl = externalEventUrl(viewing?.url);
        setDetailLink(detailWatch, watchUrl);
        detailWatch.textContent = watchUrl ? ['Where to watch', viewing.provider, viewing.market].filter(Boolean).join(' · ') : 'Where to watch';
        setDetailLink(detailPrelims, externalEventUrl(viewing?.prelims?.url));
        detailPrelims.textContent = viewing?.prelims ? 'Prelims · ' + viewing.prelims.provider : '';

        const calendarUrl = calendarHref(event, times);
        setDetailLink(detailCalendar, calendarUrl);
        detailCalendar.download = `${normalizeText(event.title || event.promotion || 'mma-event').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mma-event'}.ics`;

    }

    function renderClusterDetail(cluster, areaName) {
        detailEmpty.hidden = true;
        detailCard.hidden = true;
        clusterCard.hidden = false;
        const ordered = displayOrder(cluster.events);
        const first = ordered[0];
        clusterCount.textContent = `${ordered.length} events`;
        clusterTitle.textContent = areaName || `Events near ${first.city || first.stateName}`;
        clusterList.replaceChildren();
        ordered.forEach(event => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'event-map-cluster-event';
  const title = document.createElement('strong');
  title.textContent = normalizeText(event.title) || normalizeText(event.promotion) || 'MMA event';
  const meta = document.createElement('span');
  const distance = Number.isFinite(event.distanceMiles) ? ` · ${Math.round(event.distanceMiles)} mi` : '';
  meta.textContent = `${shortDateLabel(event)} · ${normalizeText(event.promotion) || 'MMA'}${distance}`;
  button.append(title, meta);

  const info = mainInfo(event);
  if (info.fighters.length >= 2) {
      const matchup = document.createElement('span');
      matchup.className = 'event-map-cluster-matchup';
      const fighters = info.fighters.join(' vs. ');
      matchup.textContent = `${fighters}${info.weight ? ` · ${info.weight}` : ''}`;
      button.append(matchup);
  }

  button.addEventListener('click', () => selectEvent(event, { zoom: true, scroll: false }));
  clusterList.append(button);
        });
        hidePoster();
    }

    function scrollDetailOnMobile({ smooth = true } = {}) {
        if (!mobile.matches || page.dataset.mobileView === 'events' || mapFailed) return;
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        detailPanel.scrollIntoView({
            behavior: smooth && !reduceMotion ? 'smooth' : 'auto',
            block: 'start'
        });
    }

    function selectEvent(event, { zoom = false, scroll = true, history = 'push' } = {}) {
        const changed = selectedEventId !== event.mapId || Boolean(selectedClusterKey);
        selectedEventId = event.mapId;
        selectedClusterKey = '';
        renderSelectedState();
        renderResultSelectedState();
        syncUrl({ mode: changed ? history : 'replace' });
        const reveal = () => {
            renderEventDetail(event);
            if (scroll) scrollDetailOnMobile();
        };
        if (zoom && root && Number.isFinite(event.x) && !(mobile.matches && page.dataset.mobileView === 'events')) {
            focusCamera([event.x, event.y], 2.35, event.mapCoordinates, reveal, { drawer: true });
        } else {
            cancelCamera();
            reveal();
        }
    }

    function selectCluster(cluster, { scroll = true, history = 'push' } = {}) {
        detailOrigin = null;
        const nextKey = clusterKey(cluster);
        const changed = selectedClusterKey !== nextKey || Boolean(selectedEventId);
        selectedEventId = '';
        selectedClusterKey = nextKey;
        renderSelectedState();
        renderResultSelectedState();
        syncUrl({ mode: changed ? history : 'replace' });
        const point = [cluster.x, cluster.y];
        focusCamera(point, 1.85, isGlobe() ? projection.invert(point) : null, () => {
            renderClusterDetail(cluster);
            if (scroll) scrollDetailOnMobile({ smooth: false });
        }, { drawer: true });
    }

    function renderSelectedState() {
        const clusterIds = selectedClusterKey
  ? new Set(selectedClusterKey.split('|').filter(Boolean))
  : null;
        markerLayer?.selectAll('.event-map-pin-group')
  .attr('data-selected', cluster => String(
      cluster.events.some(event => event.mapId === selectedEventId)
      || Boolean(clusterIds && cluster.events.some(event => clusterIds.has(event.mapId)))
  ));
    }

    function renderResultSelectedState() {
        eventList.querySelectorAll('.event-map-result').forEach(button => {
            button.dataset.selected = String(button.dataset.eventId === selectedEventId);
        });
    }

    function isWorldOverview() {
        return currentRegion === 'world' && currentCountry === 'all';
    }

    function isGlobe() {
        return isWorldOverview() && worldProjection === 'globe';
    }

    function globeCenter() {
        return [-globeRotation[0], -globeRotation[1]];
    }

    function globeMarker(event, center) {
        const coordinates = event.mapCoordinates;
        if (!coordinates) return null;
        if (d3.geoDistance(center, coordinates) >= Math.PI / 2 - .016) return null;
        const [x, y] = projection(coordinates);
        return { ...event, x, y };
    }

    function paintGlobe() {
        if (!isGlobe()) return;
        projection.rotate(globeRotation);
        globeLayer.selectAll('path').attr('d', geoPath);
        graticuleLayer.attr('d', geoPath);
        stateLayer.selectAll('path').attr('d', geoPath);
        renderMarkers();
    }

    function cancelCamera() {
        afterCamera = null;
        cameraTarget?.removeAttribute('data-place-selected');
        cameraTarget = null;
        page.removeAttribute('data-map-focusing');
        if (d3) d3.select(svgNode).interrupt();
    }

    function cameraTransform(point, scale, drawer) {
        const docked = drawer && window.matchMedia('(min-width: 821px)').matches;
        return d3.zoomIdentity.translate(WIDTH * (docked ? .40 : .5), mapHeight / 2)
            .scale(scale).translate(-point[0], -point[1]);
    }

    function focusCamera(point, targetScale, coordinates, reveal, { featurePath, drawer = false } = {}) {
        cancelCamera();
        clearPlaceLabel();
        const turnsGlobe = isGlobe() && coordinates?.every(Number.isFinite);
        const svg = d3.select(svgNode);
        const scale = clamp(1, Math.max(targetScale, currentTransform?.k || 1), 8);
        const target = cameraTransform(turnsGlobe ? [WIDTH / 2, mapHeight / 2] : point, scale, drawer);
        const prefersLessMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (prefersLessMotion) {
            if (turnsGlobe) {
                globeRotation = coordinates.map(value => -value);
                paintGlobe();
            }
            svg.call(zoomBehavior.transform, target);
            reveal();
            return;
        }
        afterCamera = reveal;
        cameraTarget = featurePath;
        cameraTarget?.setAttribute('data-place-selected', 'true');
        page.dataset.mapFocusing = 'true';
        const camera = svg.transition().duration(turnsGlobe ? 320 : 240).ease(d3.easeCubicOut);
        if (turnsGlobe) {
            const route = d3.geoInterpolate(globeCenter(), coordinates);
            camera.tween('globe', () => progress => {
                globeRotation = route(progress).map(value => -value);
                paintGlobe();
            });
        }
        camera.call(zoomBehavior.transform, target)
            .on('end.details interrupt.details cancel.details', () => {
                if (afterCamera !== reveal) return;
                afterCamera = null;
                cameraTarget?.removeAttribute('data-place-selected');
                cameraTarget = null;
                page.removeAttribute('data-map-focusing');
                reveal();
            });
    }

    function zoomToPoint(x, y, targetScale = 3.2) {
        const point = [x, y];
        focusCamera(point, targetScale, isGlobe() ? projection.invert(point) : null, () => {});
    }

    function clearPlaceLabel() {
        placeName?.attr('visibility', 'hidden');
        stateLayer?.selectAll('[data-place-target]').attr('data-place-target', null);
    }

    function showPlaceLabel(event, feature) {
        if (event.pointerType === 'touch' || event.buttons || dragFrame || afterCamera) return;
        const path = event.currentTarget;
        const name = path.dataset.placeName;
        if (!name) return;
        placeName.text(name);
        const halfWidth = placeName.node().getComputedTextLength() / 2;
        const pinPositions = markerLayer.selectAll('.event-map-pin-group').data().map(pin => currentTransform.apply([pin.x, pin.y]));
        let [x, y] = geoPath.centroid(feature);
        const screenMatrix = root.node().getScreenCTM();
        const validPosition = (px, py) => {
            if (!Number.isFinite(px) || !Number.isFinite(py)) return false;
            const [mapX, mapY] = currentTransform.apply([px, py]);
            const point = new DOMPoint(px, py);
            const screen = point.matrixTransform(screenMatrix);
            return mapX > halfWidth + 6 && mapX < WIDTH - halfWidth - 6 && mapY > 12 && mapY < mapHeight - 12
                && screen.y > 24 && screen.y < window.innerHeight - 18 && path.isPointInFill(point)
                && !pinPositions.some(([pinX, pinY]) => Math.abs(pinX - mapX) < halfWidth + 17 && Math.abs(pinY - mapY) < 20);
        };
        if (!validPosition(x, y)) {
            const [[left, top], [right, bottom]] = geoPath.bounds(feature);
            const points = [];
            if (Number.isFinite(left) && Number.isFinite(top)) {
                for (const a of [.5, .35, .65, .2, .8]) {
                    for (const b of [.55, .7, .35, .85, .2]) {
                        points.push([left + a * (right - left), top + b * (bottom - top)]);
                    }
                }
            }
            const candidate = points.find(([px, py]) => validPosition(px, py));
            const pointer = d3.pointer(event, root.node());
            if (!candidate && !validPosition(...pointer)) return;
            [x, y] = candidate || pointer;
        }
        path.dataset.placeTarget = 'true';
        const scale = currentTransform?.k || 1;
        placeName.attr('transform', `translate(${x},${y}) scale(${1 / scale})`)
            .attr('visibility', 'visible');
    }

    function zoomToEvents(events) {
        if (!root) return;
        if (isGlobe() && userLocation) {
            const coordinates = [userLocation.longitude, userLocation.latitude];
            return focusCamera(projection(coordinates), 3.2, coordinates, () => {});
        }
        if (!events.length) return;
        if (events.length === 1) return zoomToPoint(events[0].x, events[0].y, 4);
        const xs = events.map(event => event.x);
        const ys = events.map(event => event.y);
        const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
        const dx = Math.max(maxX - minX, 40), dy = Math.max(maxY - minY, 40);
        const x = (minX + maxX) / 2, y = (minY + maxY) / 2;
        const scale = clamp(1, 0.72 / Math.max(dx / WIDTH, dy / mapHeight), 6);
        const transform = d3.zoomIdentity.translate(WIDTH / 2, mapHeight / 2).scale(scale).translate(-x, -y);
        d3.select(svgNode).transition().duration(280).call(zoomBehavior.transform, transform);
    }

    function zoomToState(code, path) {
        const feature = stateFeatureByCode.get(code);
        if (!feature) return;
        const bounds = geoPath.bounds(feature);
        const dx = bounds[1][0] - bounds[0][0], dy = bounds[1][1] - bounds[0][1];
        const x = (bounds[0][0] + bounds[1][0]) / 2, y = (bounds[0][1] + bounds[1][1]) / 2;
        const scale = clamp(1, 0.78 / Math.max(dx / WIDTH, dy / HEIGHT), 8);
        const events = filteredEvents.filter(event => event.stateCode === code);
        focusCamera([x, y], scale, null, () => {
            if (events.length) renderClusterDetail({ events }, STATES[code][0]);
            else showEmptyDetail();
        }, { featurePath: path, drawer: events.length > 0 });
    }

    function renderMarkers() {
        const center = isGlobe() ? globeCenter() : null;
        const clusters = clusterEvents(center
            ? filteredEvents.map(event => globeMarker(event, center)).filter(Boolean)
            : filteredEvents);
        const scale = currentTransform?.k || 1;
        const groups = markerLayer.selectAll('g.event-map-pin-group')
            .data(clusters, clusterKey)
            .join(enter => {
                const pins = enter.append('g');
                pins.append('circle').attr('class', 'event-map-pin-halo');
                pins.append('circle').attr('class', 'event-map-pin');
                pins.append('text').attr('class', 'event-map-pin-count');
                return pins;
            })
            .attr('class', cluster => `event-map-pin-group${cluster.events.length > 1 ? ' event-map-cluster' : ''}`)
            .attr('data-location-approximate', cluster => cluster.events.length === 1 && cluster.events[0].locationPrecision === 'state' ? 'true' : null)
            .attr('tabindex', 0)
            .attr('role', 'button')
            .attr('aria-label', cluster => {
                if (cluster.events.length > 1) return `${cluster.events.length} upcoming MMA events. Activate to choose an event.`;
                const event = cluster.events[0];
                const precision = event.locationPrecision === 'state' ? ', state-level location' : '';
                return `${normalizeText(event.promotion)} ${normalizeText(event.title)}, ${dateLabel(event)}${precision}`;
            })
            .attr('data-selected', cluster => {
      const clusterIds = selectedClusterKey
          ? new Set(selectedClusterKey.split('|').filter(Boolean))
          : null;
      return String(
          cluster.events.some(event => event.mapId === selectedEventId)
          || Boolean(clusterIds && cluster.events.some(event => clusterIds.has(event.mapId)))
      );
  })
  .attr('transform', cluster => `translate(${cluster.x},${cluster.y}) scale(${1 / scale})`);

        groups.select('.event-map-pin-halo').attr('r', cluster => {
            if (coarsePointer.matches) return cluster.events.length > 1 ? 22 : 18;
            return cluster.events.length > 1 ? 15 : 11;
        });
        groups.select('.event-map-pin').attr('r', cluster => cluster.events.length > 1 ? 10 : 6.5);
        groups.select('.event-map-pin-count').text(cluster =>
            cluster.events.length > 99 ? '99+' : cluster.events.length > 1 ? cluster.events.length : '');
        groups
  .on('click', (event, cluster) => {
      event.stopPropagation();
      if (event.defaultPrevented || performance.now() < touchClickBlockedUntil) return;
      cluster.events.length > 1
          ? selectCluster(cluster, { scroll: false })
          : selectEvent(cluster.events[0], { zoom: true, scroll: false });
  })
  .on('keydown', (event, cluster) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      event.stopPropagation();
      cluster.events.length > 1
          ? selectCluster(cluster, { scroll: false })
          : selectEvent(cluster.events[0], { zoom: true, scroll: false });
  });
    }

    function selectResultEvent(event, trigger = null) {
        detailOrigin = trigger;
        if (mobile.matches && page.dataset.mobileView === 'events') {
            selectEvent(event, { scroll: false });
            if (trigger) closeDetailButton.focus({ preventScroll: true });
            return;
        }
        const visible = filteredEvents.find(item => item.mapId === event.mapId);
        if (visible) return selectEvent(visible, { zoom: true });

        // A worldwide result can be outside the map's current continent/country.
        // Navigate to its country, then select the reprojected map point.
        if (COUNTRIES[event.countrySlug]) {
            setCountryScope(event.countrySlug);
            useGeographicScope();
            rebuildMap({ resetZoom: true });
            applyFilters({ sync: false });
            const located = filteredEvents.find(item => item.mapId === event.mapId);
            if (located) return selectEvent(located, { zoom: true });
        }

        // A legitimate event with no confirmed location still has useful details.
        return selectEvent(event, { zoom: false });
    }

    function makeResultButton(event) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'event-map-result';
        button.dataset.eventId = event.mapId;
        button.dataset.selected = String(event.mapId === selectedEventId);

        const date = document.createElement('span');
        date.className = 'event-map-result-date';
        date.textContent = shortDateLabel(event);
        const copy = document.createElement('span');
        copy.className = 'event-map-result-copy';
        const title = document.createElement('strong');
        title.textContent = normalizeText(event.title) || normalizeText(event.promotion) || 'MMA event';
        const meta = document.createElement('span');
        meta.className = 'event-map-result-meta';
        meta.textContent = `${normalizeText(event.promotion) || 'MMA'} · ${placeLabel(event) || 'Location TBA'}`;
        copy.append(title, meta);
        button.append(date, copy);
        if (Number.isFinite(event.distanceMiles)) {
            const distance = document.createElement('span');
            distance.className = 'event-map-result-distance';
            distance.textContent = `${Math.round(event.distanceMiles)} mi`;
            button.append(distance);
        }
        button.addEventListener('click', () => selectResultEvent(event, button));
        return button;
    }

    function renderResults() {
        const ordered = displayOrder(listEvents);
        if (resultsCount) resultsCount.textContent = `(${ordered.length})`;
        mobileCount.textContent = `(${ordered.length})`;
        eventListEmpty.textContent = nearMeActive
            ? 'Try a wider radius or another date range.'
            : 'No scheduled events match. Try a wider date range or clear a filter.';
        eventList.replaceChildren();
        eventListEmpty.hidden = ordered.length !== 0;
        if (!ordered.length) return;

        const groups = new Map();
        ordered.forEach(event => {
            const key = dateKey(event);
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(event);
        });

        const fragment = document.createDocumentFragment();
        [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).forEach(([, events]) => {
            const section = document.createElement('section');
            section.className = 'event-map-date-group';
            const heading = document.createElement('h3');
            heading.className = 'event-map-date-heading';
            heading.textContent = dateHeading(events[0]);
            const rows = document.createElement('div');
            rows.className = 'event-map-date-rows';
            events.forEach(event => rows.append(makeResultButton(event)));
            section.append(heading, rows);
            fragment.append(section);
        });
        eventList.append(fragment);
    }

    function setNearMode(enabled) {
        nearMeActive = enabled;
        nearButton.setAttribute('aria-pressed', String(enabled));
        nearRadius.hidden = !enabled;
        nearControls.hidden = !enabled;
        if (!enabled) nearStatus.textContent = '';
    }

    function startNearSearch() {
        currentRegion = 'world';
        setCountryScope('all');
        currentListScope = 'map';
        selectedEventId = '';
        selectedClusterKey = '';
        showEmptyDetail();
        setNearMode(true);
        rebuildMap({ resetZoom: true });
        if (mobile.matches) setMobileView('events');
        applyFilters();
        zoomToEvents(filteredEvents);
    }

    function activateNearMe() {
        if (nearMeActive) {
            setNearMode(false);
            currentListScope = isWorldOverview() ? 'all' : 'map';
            rebuildMap({ resetZoom: true });
            applyFilters();
            return;
        }
        if (userLocation) return startNearSearch();
        nearControls.hidden = false;
        if (!navigator.geolocation) {
            nearStatus.textContent = 'Location is unavailable in this browser';
            return;
        }
        nearStatus.textContent = 'Finding nearby events…';
        nearButton.disabled = true;
        nearButton.setAttribute('aria-busy', 'true');
        function completeRequest() {
            nearButton.disabled = false;
            nearButton.removeAttribute('aria-busy');
        }
        navigator.geolocation.getCurrentPosition(
            position => {
                completeRequest();
                userLocation = { latitude: position.coords.latitude, longitude: position.coords.longitude };
                startNearSearch();
            },
            error => {
                completeRequest();
                nearStatus.textContent = error.code === 1
                    ? 'Location permission blocked. You can still search by city.'
                    : 'Could not find your location. Tap Near me to retry.';
            },
            { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
        );
    }

    function activeCountrySlugs() {
        return currentRegion === 'asia'
            ? ASIA_SUBREGIONS[currentAsiaSubregion].countries
            : currentRegion === 'north-america'
                ? NORTH_AMERICA_SUBREGIONS[currentNorthAmericaSubregion].countries
                : REGIONS[currentRegion].countries;
    }

    function setCountryScope(country) {
        currentCountry = country;
        currentAustraliaState = '';
        currentUsState = '';
        if (country === 'all') return;
        currentRegion = COUNTRIES[country].region;
        if (currentRegion === 'north-america') {
            currentNorthAmericaSubregion = Object.keys(NORTH_AMERICA_SUBREGIONS).find(group =>
                NORTH_AMERICA_SUBREGIONS[group].countries.includes(country)) || 'mainland';
        } else if (currentRegion === 'asia') {
            currentAsiaSubregion = Object.keys(ASIA_SUBREGIONS).find(group =>
                ASIA_SUBREGIONS[group].countries.includes(country)) || 'east-asia';
        }
    }

    function renderLocationPath() {
        locationPath.hidden = isWorldOverview();
        if (locationPath.hidden) {
            locationPath.replaceChildren();
            return;
        }
        const region = currentRegion;
        const steps = [
            { label: 'World', select: () => chooseRegion('world') },
            { label: REGIONS[region].name, select: () => chooseRegion(region) }
        ];
        const northGroup = currentNorthAmericaSubregion;
        if (region === 'north-america' && northGroup !== 'mainland') {
            steps.push({ label: NORTH_AMERICA_SUBREGIONS[northGroup].name, select: () => chooseNorthAmericaSubregion(northGroup) });
        }
        const asiaGroup = currentAsiaSubregion;
        if (region === 'asia') {
            steps.push({ label: ASIA_SUBREGIONS[asiaGroup].name, select: () => chooseAsiaSubregion(asiaGroup) });
        }
        if (currentCountry !== 'all') {
            steps.push({ label: COUNTRIES[currentCountry].name,
                select: () => currentUsState ? chooseUsState('') : chooseAustraliaState('') });
        }
        if (currentAustraliaState) steps.push({ label: AUSTRALIAN_STATES[currentAustraliaState] });
        if (currentUsState) steps.push({ label: STATES[currentUsState][0] });
        locationPath.replaceChildren(...steps.map((step, index) => {
            const current = index === steps.length - 1;
            const item = document.createElement(current ? 'span' : 'button');
            item.textContent = step.label;
            if (current) item.setAttribute('aria-current', 'location');
            else {
                item.type = 'button';
                item.addEventListener('click', () => {
                    step.select();
                    const target = locationPath.querySelector('[aria-current]') || regionButtons.find(button => button.dataset.region === 'world');
                    if (target?.tagName === 'SPAN') target.tabIndex = -1;
                    target?.focus({ preventScroll: true });
                });
            }
            return item;
        }));
    }

    function updateRegionNavigation() {
        regionPicker.value = currentRegion;
        projectionControl.hidden = !isWorldOverview() || mapFailed;
        projectionButtons.forEach(button => button.setAttribute('aria-pressed',
            String(button.dataset.projection === worldProjection)));
        regionButtons.forEach(button =>
            button.setAttribute('aria-pressed', String(button.dataset.region === currentRegion)));
        if (asiaSubregionNav) asiaSubregionNav.hidden = currentRegion !== 'asia';
        if (northAmericaSubregionNav) northAmericaSubregionNav.hidden = currentRegion !== 'north-america';
        northAmericaSubregionButtons.forEach(button =>
            button.setAttribute('aria-pressed', String(
                currentRegion === 'north-america' && button.dataset.northAmericaSubregion === currentNorthAmericaSubregion
                && (currentNorthAmericaSubregion !== 'mainland' || currentCountry === 'all'))));
        northAmericaCountryButtons.forEach(button =>
            button.setAttribute('aria-pressed', String(button.dataset.northAmericaCountry === currentCountry)));
        asiaSubregionButtons.forEach(button =>
            button.setAttribute('aria-pressed', String(
                currentRegion === 'asia' && button.dataset.asiaSubregion === currentAsiaSubregion)));
        const countries = activeCountrySlugs();
        const options = [new Option('All countries', 'all')];
        countries.forEach(slug => options.push(new Option(COUNTRIES[slug].name, slug)));
        countryFilter.replaceChildren(...options);
        if (currentCountry !== 'all' && !countries.includes(currentCountry)) currentCountry = 'all';
        countryFilter.value = currentCountry;
        page.dataset.mexicoSelected = String(currentCountry === 'mexico');
        const showAustraliaStates = currentCountry === 'australia';
        australiaNavigation.hidden = !showAustraliaStates;
        australiaBoundaryCredit.hidden = !showAustraliaStates || !australiaFeatures.length;
        australiaNavigation.querySelectorAll('button').forEach(button =>
            button.setAttribute('aria-pressed', String(button.dataset.australiaState === currentAustraliaState)));
        renderLocationPath();
        statePicker.hidden = currentCountry !== 'united-states';
        stateFilter.value = currentUsState;
        const label = currentUsState ? STATES[currentUsState][0]
            : currentAustraliaState ? AUSTRALIAN_STATES[currentAustraliaState]
            : currentCountry !== 'all' ? COUNTRIES[currentCountry].name
            : currentRegion === 'asia' ? ASIA_SUBREGIONS[currentAsiaSubregion].name
            : currentRegion === 'north-america' ? NORTH_AMERICA_SUBREGIONS[currentNorthAmericaSubregion].name
            : REGIONS[currentRegion].name;
        svgNode.setAttribute('aria-label', 'Map of ' + label + ' showing upcoming MMA events');
    }

    function useGeographicScope() {
        if (nearMeActive) setNearMode(false);
        currentListScope = isWorldOverview() ? 'all' : 'map';
    }

    function chooseCountry(next, { history = 'push' } = {}) {
        if (next !== 'all' && !Object.hasOwn(COUNTRIES, next)) return;
        if (currentCountry === next) return;
        setCountryScope(next);
        useGeographicScope();
        selectedEventId = '';
        selectedClusterKey = '';
        rebuildMap({ resetZoom: true });
        showEmptyDetail();
        applyFilters({ sync: false });
        syncUrl({ mode: history });
    }

    function renderAustraliaStateEvents() {
        if (filteredEvents.length) renderClusterDetail({ events: filteredEvents }, AUSTRALIAN_STATES[currentAustraliaState]);
        else showEmptyDetail();
    }

    function chooseAustraliaState(next) {
        if (currentCountry !== 'australia' || (next && !Object.hasOwn(AUSTRALIAN_STATES, next))) return;
        if (currentAustraliaState === next && !selectedEventId && !selectedClusterKey) {
            if (next) renderAustraliaStateEvents();
            return;
        }
        const changed = currentAustraliaState !== next;
        currentAustraliaState = next;
        useGeographicScope();
        selectedEventId = '';
        selectedClusterKey = '';
        rebuildMap({ resetZoom: true });
        showEmptyDetail();
        applyFilters({ sync: false });
        if (next) renderAustraliaStateEvents();
        syncUrl({ mode: 'push' });
        if (changed && root && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            root.node().animate([{ opacity: .5 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
        }
    }

    function chooseUsState(next, path) {
        if (currentCountry !== 'united-states' || (next && !Object.hasOwn(STATES, next))) return;
        currentUsState = next;
        useGeographicScope();
        selectedEventId = '';
        selectedClusterKey = '';
        showEmptyDetail();
        rebuildMap({ resetZoom: true });
        applyFilters({ sync: false });
        syncUrl({ mode: 'push' });
        if (next && root) zoomToState(next, path);
    }

    function chooseNorthAmericaSubregion(next) {
        if (currentRegion !== 'north-america' || !Object.hasOwn(NORTH_AMERICA_SUBREGIONS, next)
            || (currentNorthAmericaSubregion === next && currentCountry === 'all')) return;
        currentNorthAmericaSubregion = next;
        setCountryScope('all');
        useGeographicScope();
        selectedEventId = '';
        selectedClusterKey = '';
        rebuildMap({ resetZoom: true });
        showEmptyDetail();
        applyFilters({ sync: false });
        syncUrl({ mode: 'push' });
    }

    function chooseAsiaSubregion(next) {
        if (currentRegion !== 'asia' || !Object.hasOwn(ASIA_SUBREGIONS, next)
            || (currentAsiaSubregion === next && currentCountry === 'all')) return;
        currentAsiaSubregion = next;
        setCountryScope('all');
        useGeographicScope();
        selectedEventId = '';
        selectedClusterKey = '';
        rebuildMap({ resetZoom: true });
        showEmptyDetail();
        applyFilters({ sync: false });
        syncUrl({ mode: 'push' });
    }

    function chooseRegion(next) {
        const atRegionHome = currentCountry === 'all'
            && (next !== 'north-america' || currentNorthAmericaSubregion === 'mainland')
            && (next !== 'asia' || currentAsiaSubregion === 'east-asia');
        if (!REGIONS[next] || (next === currentRegion && atRegionHome)) return;
        currentRegion = next;
        if (next === 'asia') currentAsiaSubregion = 'east-asia';
        if (next === 'north-america') currentNorthAmericaSubregion = 'mainland';
        setCountryScope('all');
        useGeographicScope();
        selectedEventId = '';
        selectedClusterKey = '';
        rebuildMap({ resetZoom: true });
        showEmptyDetail();
        applyFilters({ sync: false });
        syncUrl({ mode: 'push' });
    }

    function setMobileView(next) {
        if (next !== 'map' && next !== 'events') return;
        if (mapFailed && next === 'map') return;
        page.dataset.mobileView = next;
        mapViewButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mapView === next)));
    }

    function updateMapAspect() {
        svgNode.setAttribute('preserveAspectRatio', mobile.matches && isGlobe() ? 'xMidYMid slice' : 'xMidYMid meet');
    }

    function rebuildMap({ resetZoom = false } = {}) {
        updateRegionNavigation();
        if (!root) {
            rebuildEvents();
            return;
        }
        cancelCamera();
        clearPlaceLabel();
        const worldOverview = isWorldOverview();
        const globe = isGlobe();
        page.querySelectorAll('[data-globe-controls]').forEach(control => { control.hidden = !globe; });
        globeLayer.attr('display', globe ? null : 'none');
        graticuleLayer.attr('display', worldOverview ? null : 'none');
        mapHeight = worldOverview ? WORLD_OVERVIEW_HEIGHT : HEIGHT;
        page.dataset.worldOverview = String(worldOverview);
        page.dataset.projection = globe ? 'globe' : 'flat';
        updateMapAspect();
        svgNode.setAttribute('viewBox', `0 0 ${WIDTH} ${mapHeight}`);
        zoomBehavior.translateExtent([[-80, -80], [WIDTH + 80, mapHeight + 80]]);
        const selectedUs = currentCountry === 'united-states';
        const selectedAustralia = currentCountry === 'australia' && australiaFeatures.length > 0;
        if (selectedUs) {
            stateFeatures = usFeatures;
            projection = d3.geoAlbersUsa().fitExtent([[24, 24], [WIDTH - 24, HEIGHT - 24]], {
                type: 'FeatureCollection', features: usFeatures
            });
        } else if (selectedAustralia) {
            stateFeatures = australiaFeatures;
            const selected = australiaFeatures.find(feature => feature.id === currentAustraliaState);
            const frame = selected || { type: 'FeatureCollection', features: stateFeatures };
            projection = d3.geoMercator().fitExtent([[28, 24], [WIDTH - 28, HEIGHT - 24]], frame);
        } else if (currentRegion === 'north-america' && currentNorthAmericaSubregion !== 'mainland') {
            const subregion = NORTH_AMERICA_SUBREGIONS[currentNorthAmericaSubregion];
            const ids = new Set(subregion.countries.map(slug => String(Number(COUNTRIES[slug].iso))));
            stateFeatures = worldFeatures.filter(feature => ids.has(String(Number(feature.id))));
            const selectedIso = currentCountry === 'all' ? '' : String(Number(COUNTRIES[currentCountry].iso));
            const selectedFeatures = selectedIso
                ? stateFeatures.filter(feature => String(Number(feature.id)) === selectedIso) : [];
            const [southwest, northeast] = subregion.bounds;
            const focus = NORTH_AMERICA_SMALL_COUNTRY_FOCUS[currentCountry];
            const fallbackWindow = focus
                ? [[focus[0] - 3, focus[1] - 3], [focus[0] + 3, focus[1] + 3]]
                : [southwest, northeast];
            const frame = currentCountry === 'all'
                ? { type: 'MultiPoint', coordinates: [southwest, northeast] }
                : selectedFeatures.length
                    ? { type: 'FeatureCollection', features: selectedFeatures }
                    : { type: 'MultiPoint', coordinates: fallbackWindow };
            projection = d3.geoMercator()
                .fitExtent([[24, 24], [WIDTH - 24, HEIGHT - 24]], frame)
                .clipExtent([[0, 0], [WIDTH, HEIGHT]]);
        } else if (currentRegion === 'asia') {
            const subregion = ASIA_SUBREGIONS[currentAsiaSubregion];
            const ids = new Set(subregion.countries.map(slug => String(Number(COUNTRIES[slug].iso))));
            // Always render geographic context for the active subregion,
            // even if a selected tiny island is absent from the 110m atlas.
            stateFeatures = worldFeatures.filter(feature => ids.has(String(Number(feature.id))));
            const selectedIso = currentCountry === 'all' ? ''
                : String(Number(COUNTRIES[currentCountry].iso));
            const selectedFeatures = selectedIso
                ? stateFeatures.filter(feature => String(Number(feature.id)) === selectedIso) : [];
            const [southwest, northeast] = subregion.bounds;
            const focus = ASIA_SMALL_COUNTRY_FOCUS[currentCountry];
            const fallbackWindow = focus
                ? [[focus[0] - 5, focus[1] - 4], [focus[0] + 5, focus[1] + 4]]
                : [southwest, northeast];
            const frame = currentCountry === 'all'
                ? { type: 'MultiPoint', coordinates: [southwest, northeast] }
                : selectedFeatures.length
                    ? { type: 'FeatureCollection', features: selectedFeatures }
                    : { type: 'MultiPoint', coordinates: fallbackWindow };
            projection = d3.geoMercator()
                .fitExtent([[24, 24], [WIDTH - 24, HEIGHT - 24]], frame)
                .clipExtent([[0, 0], [WIDTH, HEIGHT]]);
        } else {
            stateFeatures = worldOverview
                ? worldFeatures
                : worldFeatures.filter(feature => {
                    const iso = String(Number(feature.id));
                    if (currentCountry !== 'all') return iso === String(Number(COUNTRIES[currentCountry].iso));
                    const ids = currentRegion === 'north-america'
                        ? NORTH_AMERICA_SUBREGIONS[currentNorthAmericaSubregion].countries.map(slug => COUNTRIES[slug].iso)
                        : CONTINENT_GEO_IDS[currentRegion];
                    return ids?.some(id => String(Number(id)) === iso);
                });
            const geo = { type: 'FeatureCollection', features: stateFeatures };
            if (currentRegion === 'europe' && ['all', 'russia', 'turkey'].includes(currentCountry)) {
                // Fixed editorial viewport: Iceland to western Russia, Mediterranean to Scandinavia.
                // Never size the Europe map to Russia's Asian territory or remote islands.
                const europeWindow = { type: 'MultiPoint', coordinates: [[-25, 34], [45, 72]] };
                projection = d3.geoMercator()
                    .fitExtent([[24, 24], [WIDTH - 24, HEIGHT - 24]], europeWindow)
                    .clipExtent([[0, 0], [WIDTH, HEIGHT]]);
            } else if (currentRegion === 'north-america' && ['all', 'canada'].includes(currentCountry)) {
                const bounds = currentCountry === 'canada' ? SOUTHERN_CANADA_BOUNDS : NORTH_AMERICA_SUBREGIONS.mainland.bounds;
                // Start around the southern population centres. The full geography stays available when panning.
                projection = d3.geoMercator().fitExtent([[20, 22], [WIDTH - 20, HEIGHT - 22]], {
                    type: 'MultiPoint', coordinates: bounds
                });
            } else {
                const frame = [[24, 24], [WIDTH - 24, mapHeight - 24]];
                if (globe) {
                    projection = d3.geoOrthographic().translate([WIDTH / 2, mapHeight / 2])
                        .scale(mapHeight / 2 - 15).clipAngle(90).rotate(globeRotation);
                } else if (worldOverview) {
                    projection = d3.geoNaturalEarth1().fitExtent(frame, geo);
                } else {
                    projection = d3.geoMercator().fitExtent(frame, geo);
                }
            }
        }
        geoPath = d3.geoPath(projection);
        if (globe) globeLayer.select('.event-map-globe-sphere').attr('d', geoPath);
        if (worldOverview) {
            graticuleLayer.datum(globe ? d3.geoGraticule10() : d3.geoGraticule().extent([[-180, -59], [180, 86]])())
                .attr('d', geoPath);
        }
        stateLayer.selectAll('path')
            .data(stateFeatures, feature => String(feature.id))
            .join('path')
            .attr('class', 'event-map-state')
            .attr('d', geoPath)
            .attr('data-place-name', feature => normalizeText(feature.properties?.name) ||
                (selectedUs ? STATES[STATE_BY_FIPS.get(String(feature.id))]?.[0] : '') || '')
            .attr('data-state', feature => selectedUs ? STATE_BY_FIPS.get(String(feature.id)) || '' : selectedAustralia ? feature.id : '')
            .attr('data-state-selected', feature =>
                ((selectedAustralia && feature.id === currentAustraliaState) ||
                    (selectedUs && STATE_BY_FIPS.get(String(feature.id)) === currentUsState)) ? 'true' : null)
            .on('pointerenter', showPlaceLabel)
            .on('pointerleave', clearPlaceLabel)
            .on('click', (event, feature) => {
                event.stopPropagation();
                if (event.defaultPrevented || performance.now() < touchClickBlockedUntil) return;
                if (selectedAustralia) return chooseAustraliaState(feature.id);
                const code = selectedUs ? STATE_BY_FIPS.get(String(feature.id)) : null;
                const country = selectedUs ? null : activeCountrySlugs().find(slug =>
                    Number(COUNTRIES[slug].iso) === Number(feature.id)
                );
                if (code) return chooseUsState(code, event.currentTarget);
                if (!country) return;
                const hadSelection = Boolean(selectedEventId || selectedClusterKey);
                selectedEventId = '';
                selectedClusterKey = '';
                renderSelectedState();
                renderResultSelectedState();
                const point = d3.pointer(event, root.node());
                const coordinates = isGlobe() ? projection.invert(point) : null;
                focusCamera(point, 1.25, coordinates, () => {
                    if (currentCountry === country) {
                        if (hadSelection) syncUrl({ mode: 'push' });
                    } else {
                        chooseCountry(country);
                        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                            root.node().animate([{ opacity: .45 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
                        }
                    }
                    const events = filteredEvents.filter(item => item.countrySlug === country);
                    if (events.length) renderClusterDetail({ events }, COUNTRIES[country].name);
                }, { featurePath: event.currentTarget });
            });

        rebuildEvents();
        if (resetZoom) d3.select(svgNode).interrupt().call(zoomBehavior.transform, d3.zoomIdentity);
    }

    function rebuildEvents() {
        listedEvents = rawEvents.map((resolved, index) => {
            return locateEvent(resolved, index) || {
                ...resolved,
                mapId: resolved.id || ('event-' + index),
                dateObject: eventDate(resolved),
                calendarDay: eventCalendarDay(resolved),
                countrySlug: countryOf(resolved),
                city: normalizeText(resolved.city),
                stateCode: normalizeText(resolved.state_code || resolved.state),
                stateName: normalizeText(resolved.state),
                distanceMiles: null,
                x: null, y: null
            };
        }).filter(isFuture)
            .sort((a, b) => (a.calendarDay?.getTime() ?? Infinity) - (b.calendarDay?.getTime() ?? Infinity));
        computeDistances();
        populateCompatibilityFilters();
    }

    function bindControls() {
        nearButton.addEventListener('click', activateNearMe);
        const filterMenu = page.querySelector('.event-map-filter-menu');
        page.addEventListener('pointerdown', event => {
            if (filterMenu.open && !filterMenu.contains(event.target)) filterMenu.open = false;
        });
        filterMenu.addEventListener('keydown', event => {
            if (event.key !== 'Escape' || !filterMenu.open) return;
            event.preventDefault();
            filterMenu.open = false;
            filterMenu.querySelector('summary').focus();
        });
        function closeDetail() {
            const pin = markerLayer?.select('[data-selected="true"]').node();
            const result = eventList.querySelector('[data-selected="true"]');
            const origin = detailOrigin?.isConnected ? detailOrigin : null;
            detailOrigin = null;
            cancelCamera();
            selectedEventId = '';
            selectedClusterKey = '';
            showEmptyDetail();
            renderSelectedState();
            renderResultSelectedState();
            syncUrl({ mode: 'push' });
            const inList = mapFailed || (mobile.matches && page.dataset.mobileView === 'events');
            (origin || (inList ? result : pin) || searchInput).focus({ preventScroll: true });
        }
        closeDetailButton.addEventListener('click', closeDetail);
        page.addEventListener('keydown', event => {
            if (event.key === 'Escape' && !event.defaultPrevented && (!detailCard.hidden || !clusterCard.hidden)) closeDetail();
        });
        regionPicker.addEventListener('change', () => chooseRegion(regionPicker.value));
        mobile.addEventListener('change', updateMapAspect);
        projectionButtons.forEach(button => button.addEventListener('click', () => {
            const mode = button.dataset.projection;
            if (worldProjection === mode || !root) return;
            worldProjection = mode;
            const selected = filteredEvents.find(event => event.mapId === selectedEventId);
            if (isGlobe() && selected?.mapCoordinates) globeRotation = selected.mapCoordinates.map(value => -value);
            rebuildMap({ resetZoom: true });
            applyFilters();
            if (nearMeActive) zoomToEvents(filteredEvents);
        }));
        radiusFilter.addEventListener('change', () => {
            applyFilters();
            zoomToEvents(filteredEvents);
        });
        regionButtons.forEach(button => button.addEventListener('click', () => chooseRegion(button.dataset.region)));
        asiaSubregionButtons.forEach(button =>
            button.addEventListener('click', () => chooseAsiaSubregion(button.dataset.asiaSubregion)));
        northAmericaSubregionButtons.forEach(button =>
            button.addEventListener('click', () => chooseNorthAmericaSubregion(button.dataset.northAmericaSubregion)));
        northAmericaCountryButtons.forEach(button =>
            button.addEventListener('click', () => chooseCountry(button.dataset.northAmericaCountry)));
        countryFilter.addEventListener('change', () => chooseCountry(countryFilter.value));
        stateFilter.addEventListener('change', () => chooseUsState(stateFilter.value));
        mapViewButtons.forEach(button => button.addEventListener('click', () => setMobileView(button.dataset.mapView)));
        searchInput?.addEventListener('input', () => {
            if (mobile.matches) setMobileView('events');
            applyFilters();
        });
        promotionFilter?.addEventListener('change', () => applyFilters());
        rangeButtons.forEach(button => {
            button.addEventListener('click', () => {
                currentRange = button.dataset.range;
                rangeButtons.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
                applyFilters();
                if (nearMeActive) zoomToEvents(filteredEvents);
            });
        });
        listScopeButtons.forEach(button => button.addEventListener('click', () => {
            currentListScope = button.dataset.eventListScope === 'map' ? 'map' : 'all';
            if (nearMeActive && currentListScope === 'all') {
                setNearMode(false);
                rebuildMap({ resetZoom: true });
            }
            applyFilters();
        }));
        page.querySelectorAll('[data-map-rotate]').forEach(button => {
            button.addEventListener('click', () => {
                d3.select(svgNode).interrupt();
                clearPlaceLabel();
                globeRotation[0] += 30 * Number(button.dataset.mapRotate);
                paintGlobe();
            });
        });
        const zoomBy = factor => {
            if (!root) return;
            const svg = d3.select(svgNode).interrupt();
            clearPlaceLabel();
            const target = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? svg : svg.transition().duration(180);
            target.call(zoomBehavior.scaleBy, factor);
        };
        zoomInButton.addEventListener('click', () => zoomBy(1.5));
        zoomOutButton.addEventListener('click', () => zoomBy(1 / 1.5));
        page.querySelector('[data-map-zoom-reset]').addEventListener('click', () => {
            if (!root) return;
            d3.select(svgNode).interrupt();
            clearPlaceLabel();
            globeRotation = [...INITIAL_GLOBE_ROTATION];
            paintGlobe();
            d3.select(svgNode).call(zoomBehavior.transform, d3.zoomIdentity);
        });
    }

    async function fetchJson(url, options) {
        const response = await fetch(url, { signal: AbortSignal.timeout(9000), ...options });
        if (!response.ok) throw new Error('Could not load ' + url);
        return response.json();
    }

    async function loadGeography() {
        const [d3Module, topoModule, us, world, australia] = await Promise.all([
            import('https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm'),
            import('https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/+esm'),
            fetchJson('https://cdn.jsdelivr.net/npm/us-atlas@3.0.1/states-10m.json'),
            fetchJson('https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json'),
            fetchJson(page.dataset.australiaStatesUrl).catch(() => null)
        ]);
        d3 = d3Module;
        topojson = topoModule;
        usFeatures = topojson.feature(us, us.objects.states).features;
        stateFeatureByCode = new Map(
            usFeatures.map(feature => [STATE_BY_FIPS.get(String(feature.id)), feature]).filter(([code]) => code)
        );
        stateCenters = new Map([...stateFeatureByCode].map(([code, feature]) => [code, d3.geoCentroid(feature)]));
        if (australia?.objects?.states && Array.isArray(australia.arcs)) {
            australiaFeatures = topojson.feature(australia, australia.objects.states).features.map(feature => ({
                ...feature,
                id: AUSTRALIAN_ABS_CODES[Number(feature.properties.STE_CODE26)],
                properties: { name: feature.properties.STE_NAME26 }
            })).filter(feature => feature.id);
            australiaCenters = new Map(australiaFeatures.map(feature => [feature.id, d3.geoCentroid(feature)]));
        }
        worldFeatures = topojson.feature(world, world.objects.countries).features
            .filter(feature => Number(feature.id) !== ANTARCTICA_ISO);
    }

    function showMapFailure() {
        mapFailed = true;
        root = null;
        projection = null;
        page.dataset.mapFailed = 'true';
        loading.textContent = 'Map unavailable. You can still browse upcoming events.';
        rebuildMap();
        setMobileView('events');
        applyFilters({ sync: false });
    }

    async function init() {
        const geography = loadGeography().then(() => true, error => {
            console.warn('Event Map boundaries could not load', error);
            return false;
        });
        try {
            const eventData = await fetchJson(eventsUrl, { cache: 'no-store' });
            rawEvents = reconcileEvents(eventData);
            const controls = [['', 'All Australia'], ...Object.entries(AUSTRALIAN_STATES)];
            australiaNavigation.replaceChildren(...controls.map(([code, name]) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.dataset.australiaState = code;
                button.textContent = name;
                button.addEventListener('click', () => chooseAustraliaState(code));
                return button;
            }));
            stateFilter.append(...Object.entries(STATES).sort((a, b) => a[1][0].localeCompare(b[1][0]))
                .map(([code, [name]]) => new Option(name, code)));
            applyUrlState();
            rebuildMap();
            if (promotionFilter) promotionFilter.value = new URLSearchParams(window.location.search).get('promotion') || '';
            bindControls();
            setMobileView(searchInput.value ? 'events' : 'map');
            applyFilters({ sync: false });
            let initialEvent = listEvents.find(event => event.mapId === initialEventId);
            if (!initialEvent && initialEventId) {
                initialEvent = listedEvents.find(event => event.mapId === initialEventId);
                if (initialEvent) {
                    searchInput.value = '';
                    promotionFilter.value = '';
                    currentRange = matchesRange(initialEvent) ? currentRange : 'all';
                    rangeButtons.forEach(button => button.setAttribute('aria-pressed',
                        String(button.dataset.range === currentRange)));
                    if (!withinMapSelection(initialEvent)) currentListScope = 'all';
                    applyFilters({ sync: false });
                }
            }
            if (initialEvent) {
                if (mobile.matches) setMobileView('events');
                selectEvent(initialEvent, { scroll: false, history: 'replace' });
            } else syncUrl({ mode: 'replace' });
        } catch (error) {
            loading.textContent = 'Upcoming events could not load. Refresh to try again.';
            console.error('Event Map feed failed', error);
            return;
        }
        if (!await geography) {
            showMapFailure();
            return;
        }
        try {
            const svg = d3.select(svgNode);
            root = svg.append('g').attr('class', 'event-map-root');
            globeLayer = root.append('g').attr('class', 'event-map-globe');
            globeLayer.append('path').attr('class', 'event-map-globe-sphere').datum({ type: 'Sphere' });
            stateLayer = root.append('g').attr('class', 'event-map-states');
            graticuleLayer = root.append('path').attr('class', 'event-map-globe-graticule').datum(d3.geoGraticule10());
            placeName = root.append('text').attr('class', 'event-map-place-label').attr('visibility', 'hidden').attr('aria-hidden', 'true');
            markerLayer = root.append('g').attr('class', 'event-map-markers');
            zoomBehavior = d3.zoom()
                .scaleExtent([1, 8])
                .interpolate(d3.interpolate)
                .clickDistance(8)
                .tapDistance(12)
                .filter(event => (!event.ctrlKey || event.type === 'wheel') && !event.button && (!isGlobe() || event.type === 'wheel'))
                .on('start', event => { if (event.sourceEvent) clearPlaceLabel(); })
                .on('zoom', event => {
                    currentTransform = event.transform;
                    root.attr('transform', currentTransform);
                    markerLayer.selectAll('.event-map-pin-group')
                        .attr('transform', cluster => 'translate(' + cluster.x + ',' + cluster.y + ') scale(' + (1 / currentTransform.k) + ')');
                })
                .on('end', event => {
                    if (event.sourceEvent) setTimeout(renderMarkers, 0);
                    else renderMarkers();
                });
            svg.call(zoomBehavior).on('dblclick.zoom', null).call(d3.drag()
                .clickDistance(8)
                .filter(event => isGlobe() && !event.ctrlKey && !event.button && (!event.touches || event.touches.length === 1))
                .subject(() => ({ x: 0, y: 0 }))
                .on('drag', event => {
                    if (event.sourceEvent.type === 'touchmove' && Math.hypot(event.x, event.y) > 18) {
                        touchClickBlockedUntil = performance.now() + 350;
                    }
                    if (afterCamera) svg.interrupt();
                    clearPlaceLabel();
                    const degreesPerPixel = .28 / (currentTransform?.k || 1);
                    globeRotation[0] += event.dx * degreesPerPixel;
                    globeRotation[1] = clamp(-85, globeRotation[1] - event.dy * degreesPerPixel, 85);
                    if (!dragFrame) dragFrame = requestAnimationFrame(() => {
                        dragFrame = 0;
                        paintGlobe();
                    });
                }));
            currentTransform = d3.zoomIdentity;

            rebuildMap();
            applyFilters({ sync: false });
            const selected = filteredEvents.find(event => event.mapId === selectedEventId);
            if (selected && isGlobe() && selected.mapCoordinates) {
                globeRotation = selected.mapCoordinates.map(value => -value);
                paintGlobe();
            } else if (currentAustraliaState && !selectedEventId) {
                renderAustraliaStateEvents();
            } else if (currentUsState && !selectedEventId) {
                zoomToState(currentUsState);
            }
            if (nearMeActive) zoomToEvents(filteredEvents);
            loading.hidden = true;
        } catch (error) {
            showMapFailure();
            console.error('Event Map could not render', error);
        }
    }

    window.addEventListener('popstate', restoreHistorySelection);

    window.addEventListener('beforeunload', () => {
        if (calendarObjectUrl) URL.revokeObjectURL(calendarObjectUrl);
    });

    init();
})();
