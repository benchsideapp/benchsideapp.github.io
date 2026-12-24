/* The joke book: what day it is, and what to say about it. Home, the opening and the notifications all read from here.
   House rules. Short. Kind. About lab life, never about a person, a faith, a failed experiment, contamination or skipping a step.
   In a notification the fact is always the title; these lines only ever go underneath.
   Movable feasts are worked out where they can be (Easter, Eid) and listed where they can't (Diwali, Holi, Onam, Lunar New Year: checked to 2030).
   A list that has run out says nothing. */
(function (G) {
  "use strict";
  const pref = (k, d) => { try { const v = JSON.parse(G.localStorage.getItem("benchside." + k)); return v == null ? d : v; } catch (e) { return d; } };
  const two = n => String(n).padStart(2, "0"), ymd = d => d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate());

  /* Roughly where in the world, from the phone's time zone alone. No location is asked for. Only used so that a monsoon joke stays out of Oslo. */
  let zone = null;
  const zoneNow = () => { if (zone === null) { try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { zone = ""; } } return zone; };
  const region = z => { z = z === undefined ? zoneNow() : z;
    return /^Asia\/(Kolkata|Calcutta)$/.test(z) ? "in" : /^Asia\/(Dubai|Muscat|Qatar|Bahrain|Riyadh|Kuwait)$/.test(z) ? "gulf"
      : /^(Australia\/|Pacific\/Auckland|Africa\/Johannesburg|America\/(Argentina|Santiago|Montevideo|Sao_Paulo))/.test(z) ? "south" : /^America\/(New_York|Chicago|Denver|Los_Angeles|Detroit|Phoenix|Boise|Indiana|Anchorage)/.test(z) ? "us" : /^(Europe\/|America\/(Toronto|Vancouver|Halifax|Winnipeg|Edmonton)|Asia\/(Tokyo|Seoul|Shanghai))/.test(z) ? "north" : ""; };

  const TABLE = {
    diwali: ["2026-11-08", "2027-10-29", "2028-10-17", "2029-11-05", "2030-10-26"],
    holi: ["2026-03-04", "2027-03-22", "2028-03-11", "2029-03-01", "2030-03-20"],
    lunar: ["2026-02-17", "2027-02-06", "2028-01-26", "2029-02-13", "2030-02-03"], // the phone's own tables put 2027 a day late
    onam: ["2026-08-26", "2027-09-12", "2028-09-01", "2029-08-22", "2030-09-09"]
  };
  const inTable = (id, d) => TABLE[id].includes(ymd(d));
  function easter(y) { // Gregorian, the usual church arithmetic
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30,
      l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
    return new Date(y, Math.floor(n / 31) - 1, n % 31 + 1);
  }
  const fmts = {};
  function inCalendar(cal, d) { // month and day in another calendar, from the phone's own tables; null when it has none
    try {
      const f = fmts[cal] || (fmts[cal] = new Intl.DateTimeFormat("en-u-ca-" + cal, { month: "numeric", day: "numeric" }));
      if (f.resolvedOptions().calendar !== cal) return null;
      const p = f.formatToParts(d), g = t => (p.find(x => x.type === t) || {}).value; return { m: g("month"), d: +g("day") };
    } catch (e) { return null; }
  }
  // Eid follows the moon, so it can fall a day later than the tables, and in South Asia usually does. The wish covers both days.
  const eid = (month, day) => (d, r) => { const x = inCalendar("islamic-umalqura", d); if (!x || +x.m !== month) return false; const s = r === "in" ? day + 1 : day; return x.d === s || x.d === s + 1; };
  const nth = (d, dow, n) => d.getDay() === dow && Math.ceil(d.getDate() / 7) === n;
  const on = (m, d) => x => x.getMonth() + 1 === m && x.getDate() === d;

  /* {n} becomes ", name". hello: the opening. home: the headline on Home. notice: under a notification. feast: a holiday, which Settings can turn off. */
  const DAYS = [
    { id: "newyear", feast: 1, when: on(1, 1), hello: "Happy New Year", home: ["Happy New Year{n}. New year, new notebook.", "Happy New Year{n}. Same you, fresh aliquots.", "Year one of replicate {year}{n}. Happy New Year."], notice: ["Happy New Year. First result of the year: on time.", "New year, same incubation times."] },
    { id: "republic", feast: 1, when: (d, r) => r === "in" && on(1, 26)(d), hello: "Happy Republic Day", home: ["Happy Republic Day{n}. Parade first, pellets later."], notice: ["Happy Republic Day. Your sample is standing to attention."] },
    { id: "lunar", feast: 1, when: d => inTable("lunar", d), hello: "Happy Lunar New Year", home: ["Happy Lunar New Year{n}. May your yields double.", "Happy Lunar New Year{n}. Good fortune, sharp bands."], notice: ["Happy Lunar New Year. May your yields double."] },
    { id: "mendeleev", when: on(2, 8), home: ["Mendeleev's birthday{n}. A periodic celebration."], notice: ["It's Mendeleev's birthday. Everything in its place."] },
    { id: "womensci", when: on(2, 11), home: ["Women and Girls in Science Day{n}. Go make history."], notice: ["Women and Girls in Science Day. Science looks good on you."] },
    { id: "darwin", when: on(2, 12), home: ["Happy Darwin Day{n}. Keep evolving."], notice: ["Happy Darwin Day. Survival of the best labelled."] },
    { id: "valentine", feast: 1, when: on(2, 14), home: ["Roses are red{n}, trypan is blue.", "Happy Valentine's{n}. You and the bench have chemistry.", "Happy Valentine's{n}. High affinity, low off-rate."], notice: ["Roses are red, your timer is through.", "Happy Valentine's. Strong binding, low background."] },
    { id: "scienceday", when: on(2, 28), home: ["National Science Day{n}. Scatter some light."], notice: ["National Science Day. Raman would be proud."] },
    { id: "leap", when: on(2, 29), home: ["Leap day{n}. A bonus replicate for the calendar."], notice: ["Leap day. This minute only exists every four years."] },
    { id: "holi", feast: 1, when: d => inTable("holi", d), hello: "Happy Holi", home: ["Happy Holi{n}. Finally, stains on purpose.", "Happy Holi{n}. Full visible spectrum today."], notice: ["Happy Holi. The only day stains are the point."] },
    { id: "women", when: on(3, 8), home: ["Happy Women's Day{n}. Franklin took the photo."], notice: ["Happy Women's Day. Curie has two Nobels. Just saying."] },
    { id: "pi", when: on(3, 14), home: ["Happy Pi Day{n}. 3.14159 reasons to smile.", "Pi Day{n}. Irrational and proud of it."], notice: ["Happy Pi Day. This one was a well-rounded wait."] },
    { id: "eidfitr", feast: 1, when: eid(10, 1), hello: "Eid Mubarak", home: ["Eid Mubarak{n}. The bench can wait, the biryani can't.", "Eid Mubarak{n}. May your day be sweet."], notice: ["Eid Mubarak. Do this, then back to the good food."] },
    { id: "water", when: on(3, 22), home: ["World Water Day{n}. 18.2 megohms of respect."], notice: ["World Water Day. MilliQ sends regards."] },
    { id: "easter", feast: 1, when: d => ymd(d) === ymd(easter(d.getFullYear())), hello: "Happy Easter", home: ["Happy Easter{n}. Hunt eggs, not missing tubes.", "Happy Easter{n}. Best use of an incubator."], notice: ["Happy Easter. All eggs are model organisms today."] },
    { id: "april", when: on(4, 1), home: ["The gel loaded itself today{n}. April fool.", "Reviewer 2 said it's perfect{n}. April fool."], notice: ["This one is real. We checked the date too."] },
    { id: "vishu", feast: 1, when: (d, r) => r === "in" && on(4, 14)(d), hello: "Happy New Year", home: ["A happy spring new year{n}. Vishu, Puthandu, Baisakhi, take your pick."], notice: ["A happy spring new year. Fresh start, fresh tips."] },
    { id: "earth", when: on(4, 22), home: ["Happy Earth Day{n}. Refill the tip boxes."], notice: ["Happy Earth Day. Switch off what you're done with."] },
    { id: "dna", when: on(4, 25), home: ["Happy DNA Day{n}. You're one in 3 billion bases.", "DNA Day{n}. It's a twisted story."], notice: ["Happy DNA Day. Unwind a little, then get back to it."] },
    { id: "fourth", when: on(5, 4), home: ["May the centrifugal force be with you{n}."], notice: ["May the centrifugal force be with you."] },
    { id: "eidadha", feast: 1, when: eid(12, 10), hello: "Eid Mubarak", home: ["Eid Mubarak{n}. Good food, good company, no gels.", "Eid Mubarak{n}. Peace on your bench."], notice: ["Eid Mubarak. A quick check, then back to family."] },
    { id: "metrology", when: on(5, 20), home: ["World Metrology Day{n}. Measure twice, pipette once.", "World Bee Day{n}. Thank your smallest collaborators."], notice: ["World Metrology Day. Timed to the second, obviously."] },
    { id: "environment", when: on(6, 5), home: ["World Environment Day{n}. Turn off that idle hood."], notice: ["World Environment Day. Close the sash behind you."] },
    { id: "ocean", when: on(6, 8), home: ["World Ocean Day{n}. The original buffer system."], notice: ["World Ocean Day. The biggest buffer there is."] },
    { id: "solstice", when: d => d.getMonth() === 5 && d.getDate() === 21, home: ["Solstice{n}. The tilt is doing all the work.", "Yoga Day{n}. Bench posture counts double."], notice: ["Uncurl your back, then see to this."] },
    { id: "piapprox", when: on(7, 22), home: ["22/7 today{n}. Pi, to a lab-notebook approximation."], notice: ["22/7. Close enough for pi. Not for your pipette."] },
    { id: "franklin", when: on(7, 25), home: ["Rosalind Franklin's birthday{n}. X marks the helix."], notice: ["Rosalind Franklin's birthday. Good data outlives everyone."] },
    { id: "independence", feast: 1, when: (d, r) => r === "in" && on(8, 15)(d), hello: "Happy Independence Day", home: ["Happy Independence Day{n}. Liberty, equality, replicates."], notice: ["Happy Independence Day. Your timer is free too."] },
    { id: "onam", feast: 1, when: (d, r) => inTable("onam", d) && (r === "in" || r === "gulf" || r === ""), hello: "Happy Onam", home: ["Happy Onam{n}. Sadya has 26 dishes. None are Petri.", "Happy Onam{n}. A pookalam beats any heat map."], notice: ["Happy Onam. See to this before the payasam runs out."] },
    { id: "teachers", when: on(9, 5), home: ["Teachers' Day{n}. Thank whoever taught you to pipette."], notice: ["Teachers' Day. Someone once showed you how to do this."] },
    { id: "engineers", when: (d, r) => r === "in" && on(9, 15)(d), home: ["Engineers' Day{n}. Genetic engineers included."], notice: ["Engineers' Day. Within tolerance, as ever."] },
    { id: "nobel", when: d => d.getMonth() === 9 && d.getDate() >= 2 && d.getDate() <= 10 && d.getDay() >= 1 && d.getDay() <= 3, home: ["Nobel week{n}. Keep your phone charged.", "Nobel week{n}. Stockholm hasn't called. Yet."], notice: ["Not Stockholm calling. Just your timer.", "It's Nobel week. This is not that call."] },
    { id: "mole", when: on(10, 23), home: ["Happy Mole Day{n}. 6.022 × 10²³ cheers.", "Mole Day{n}. Avogadro's got your number."], notice: ["Happy Mole Day. That took a good number of seconds."] },
    { id: "diwali", feast: 1, when: d => inTable("diwali", d), hello: "Happy Diwali", home: ["Happy Diwali{n}. May your blots glow like diyas.", "Happy Diwali{n}. Today even the dark room is bright.", "Happy Diwali{n}. Brightest signal, zero background."], notice: ["Happy Diwali. Glowing results, on time.", "Happy Diwali. Quick check, then the sweets."] },
    { id: "halloween", feast: 1, when: on(10, 31), home: ["Happy Halloween{n}. Dry ice makes any lab spooky.", "Happy Halloween{n}. Beware the unlabelled tube."], notice: ["Happy Halloween. Your timer rises again.", "Boo. Also, it's time."] },
    { id: "curie", when: on(11, 7), home: ["Marie Curie's birthday{n}. Stay radiant.", "Curie and Raman share a birthday{n}. Glow accordingly."], notice: ["Marie Curie's birthday. Radiant timing."] },
    { id: "xray", when: on(11, 8), home: ["X-rays were found on this day{n}. I see right through it."], notice: ["X-ray day. The answer was inside all along."] },
    { id: "worldsci", when: on(11, 10), home: ["World Science Day{n}. So, a normal day for you."], notice: ["World Science Day. Look at you, doing some."] },
    { id: "thanks", feast: 1, when: (d, r) => r === "us" && d.getMonth() === 10 && nth(d, 4, 4), hello: "Happy Thanksgiving", home: ["Happy Thanksgiving{n}. Grateful for autoclaves."], notice: ["Happy Thanksgiving. Thankful for timers that work."] },
    { id: "uae", feast: 1, when: (d, r) => r === "gulf" && on(12, 2)(d), hello: "Happy National Day", home: ["Happy National Day{n}. Lights on every building but the dark room."], notice: ["Happy National Day. Fireworks after this one."] },
    { id: "soil", when: on(12, 5), home: ["World Soil Day{n}. A billion microbes per gram say hi."], notice: ["World Soil Day. Many an antibiotic was dug up there."] },
    { id: "nobelday", when: on(12, 10), home: ["Nobel Day{n}. The medal can go next to the vortex."], notice: ["Nobel Day. Practise your speech after this step."] },
    { id: "maths", when: on(12, 22), home: ["Ramanujan's birthday{n}. 1729 good reasons to count."], notice: ["Ramanujan's birthday. It all adds up."] },
    { id: "eve", feast: 1, when: on(12, 24), hello: "Merry Christmas Eve", home: ["Festive aliquots{n}. Wrap them in foil.", "Twas the night before Christmas{n}. Not a stir bar was stirring.", "Christmas Eve{n}. Hang the lab coat by the fume hood with care."], notice: ["Not a creature was stirring. Except your stir bar.", "Santa also works one very long night shift.", "All is calm, all is bright-field."] },
    { id: "christmas", feast: 1, when: on(12, 25), hello: "Merry Christmas", home: ["Merry Christmas{n}. The cells can wait.", "Oh chemist tree{n}. Merry Christmas.", "Merry Christmas{n}. Ho ho Holmium."], notice: ["Merry Christmas. One quick check, then back to the pudding.", "Ho ho ho. It's time."] },
    { id: "boxing", feast: 1, when: on(12, 26), home: ["Boxing Day{n}. Mostly tip boxes."], notice: ["Boxing Day. Refill one while you're up."] },
    { id: "pasteur", when: on(12, 27), home: ["Pasteur's birthday{n}. Raise a gently heated glass."], notice: ["Pasteur's birthday. Heat gently, serve on time."] },
    { id: "nye", feast: 1, when: on(12, 31), hello: "Happy New Year's Eve", home: ["Last run of the year{n}. Make it a clean one.", "New Year's Eve{n}. The only countdown not in this app."], notice: ["Last countdowns of the year. This is one of them.", "Three, two, one. Early, but on time."] },
    { id: "friday13", when: d => d.getDate() === 13 && d.getDay() === 5, home: ["Friday the 13th{n}. n = 1 superstition, no controls."], notice: ["Friday the 13th. Correlation is not causation."] }
  ];
  const BIRTHDAY = {
    id: "birthday", hello: "Happy birthday",
    home: ["Happy birthday{n}! You've aged like a good buffer.", "Happy birthday{n}! Another successful passage.", "Happy birthday{n}! Your telomeres look great.", "Happy birthday{n}! One more lap, zero loss of activity.", "Happy birthday{n}! Cake is a valid control.", "Happy birthday{n}! Still in log phase."],
    notice: ["Happy birthday! Now go and see to this.", "Birthday rule: cake first is acceptable. After this one.", "Happy birthday! Even your timer is excited."],
    note: ["Another successful passage. Have a lovely day.", "You've aged like a good buffer. Have a lovely day.", "Still in log phase. Go and find some cake."]
  };

  /* ---- Home, on ordinary days: hour, weekday, season. c: { h, dow, m, d, r }. w: how often, next to the others. ---- */
  const cold = c => c.r === "north" || c.r === "us";
  const late = c => c.h < 5 || c.h >= 23, morning = c => c.h >= 5 && c.h < 12, noon = c => c.h >= 12 && c.h < 14, after = c => c.h >= 14 && c.h < 17, evening = c => c.h >= 17 && c.h < 23;
  const set = (w, when, l) => l.map(t => ({ w, t, when }));
  const HOME = [].concat(
    set(1.2, late, ["The minus eighty is up too{n}.", "Circadian rhythm: not detected{n}.", "Nobody pipettes well at this hour{n}. Prove me wrong.", "Only the shaker is still dancing{n}.", "Tomorrow's you just filed a complaint{n}."]),
    set(1, morning, ["Good morning{n}. Equilibrate to room temperature.", "Morning{n}. Activation energy: one coffee.", "Rise{n}. Shine is optional below 280 nm.", "Today is blank-subtracted{n}. Fresh baseline.", "Morning{n}. The balance is level. Are you?", "Pre-warm yourself to 37 degrees{n}."]),
    set(1, noon, ["Lunch{n}: the only gradient that matters.", "Low glucose alarm{n}. Go eat something.", "Feed the scientist, too{n}.", "Lunch o'clock{n}. Gloves off, please."]),
    set(1, after, ["Afternoon{n}. Steady state achieved.", "Three o'clock{n}. Peak enzyme, low scientist.", "The kettle has better kinetics than you now{n}.", "Afternoon{n}. Resuspend yourself gently."]),
    set(1, evening, ["Evening{n}. Time to reach the stop solution.", "Quench the day{n}. Reaction complete.", "Home is also a valid storage condition{n}.", "Evening{n}. Store yourself in a dark, dry place.", "The hood light is not a sunset{n}."]),
    set(1.5, c => c.dow === 1, ["Monday{n}. Lag phase is normal.", "Monday{n}. Thaw slowly, mix gently."]),
    set(1.5, c => c.dow === 2, ["Tuesday{n}. Entering log phase.", "Tuesday{n}. The replicate of Monday."]),
    set(1.5, c => c.dow === 3, ["Wednesday{n}. The equivalence point.", "Wednesday{n}. The week's half-life."]),
    set(1.5, c => c.dow === 4, ["Thursday{n}. So close you can titrate it.", "Thursday{n}. Set nothing up for 72 hours."]),
    set(1.5, c => c.dow === 5, ["Friday{n}. Stationary phase begins at five.", "Friday{n}. Add stop solution to the week.", "Friday{n}. Lab meeting slides won't make themselves."]),
    set(1.5, c => c.dow === 6, ["Saturday{n}. You, the bench and no queue for the centrifuge.", "Saturday{n}. The shaker booking sheet is all yours."]),
    set(1.5, c => c.dow === 0, ["Sunday{n}. Recovery phase recommended.", "Sunday{n}. Media change, then a real change of scene.", "Sunday{n}. Passage 7 of the week."]),
    set(3, c => c.m === 1 && c.d > 1 && c.d < 12, ["It's {year} now{n}. Check your tube labels.", "New notebook{n}. The first page always looks like this."]),
    set(1.2, c => c.m === 12 && c.d > 10 && c.d < 31, ["Year end{n}. Time to find out what's in the freezer.", "December{n}. The tinsel stays out of the hood.", "December{n}. Snowflakes: nature's best crystallography."]),
    set(1.2, c => c.m === 9, ["September{n}. New students, brave pipettes."]),
    set(1.2, c => c.m === 11, ["November{n}. Conference abstract season."]),
    set(1.4, c => c.r === "in" && c.m >= 6 && c.m <= 9, ["Monsoon{n}. The silica gel is working overtime.", "Humidity is high{n}. Cap your hygroscopic friends.", "Raining again{n}. Free water, wrong resistivity."]),
    set(1.4, c => (c.r === "in" && (c.m === 4 || c.m === 5)) || (c.r === "gulf" && c.m >= 5 && c.m <= 9), ["It's incubator weather out there{n}.", "Room temperature is a strong claim today{n}.", "The cold room is suddenly popular{n}."]),
    set(1.2, c => (cold(c) && (c.m === 12 || c.m <= 2)) || (c.r === "south" && c.m >= 6 && c.m <= 8), ["It's a cold room out there{n}.", "Glycerol up{n}, it's freezing outside."]),
    set(1.2, c => cold(c) && c.m >= 3 && c.m <= 5, ["Spring{n}. Everything is in log phase."]),
    set(1.2, c => cold(c) && c.m >= 9 && c.m <= 11, ["Autumn{n}. Free pigment separation outside."]),
    set(0.5, () => true, ["Correlation walks into a bar{n}. Causation wasn't there.", "Helvetica and Times walk into a figure panel{n}.", "Two tubes, one label{n}. Schrödinger's aliquot.", "Absolute zero stress{n}. 0 K.", "All the good jokes argon{n}.", "Be positive{n}, like a proton.", "Tris a little kindness{n}.", "Ligase{n}: bringing ends together since 1967.", "Restriction enzymes are great{n}. They make the cut.", "Primers{n}: because every start needs direction.", "Ribosomes read the instructions first{n}. Be a ribosome.", "Taq it easy{n}.", "Your work has high signal{n}. Low noise, too.", "You have good resolving power{n}.", "Have you tried turning the vortex off and on again{n}?", "An expert is someone with more labelled mistakes{n}."])
  );

  /* ---- under a notification, on ordinary days. Used now and then between the lines each kind already has. c is the moment it goes off. ---- */
  const NOTICE = [].concat(
    set(1, late, ["The night shift thanks you.", "Do this, then go to sleep. Doctor's orders. PhD kind.", "Even the shaker is yawning.", "Quiet lab, loud timer. Sorry about that."]),
    set(1, morning, ["Good morning. Science starts now.", "First things first. This is first.", "Coffee can wait two minutes. Probably."]),
    set(1, noon, ["Right before lunch. Or right after. Timers don't judge.", "This, then lunch."]),
    set(1, after, ["A fine cure for the afternoon slump.", "Your three o'clock wake-up call, whatever the time."]),
    set(1, evening, ["One more, then home.", "The evening shift begins with this.", "Almost lights-out. Almost."]),
    set(1.2, c => c.dow === 1, ["Monday, and already on schedule.", "Monday's first reproducible result."]),
    set(1.2, c => c.dow === 2, ["Tuesday. Log phase, let's go."]),
    set(1.2, c => c.dow === 3, ["Midweek and right on cue."]),
    set(1.2, c => c.dow === 4, ["Thursday. One wash step from Friday."]),
    set(1.2, c => c.dow === 5, ["One step closer to the weekend.", "Friday you is doing great."]),
    set(1.2, c => c.dow === 6 || c.dow === 0, ["The weekend shift salutes you.", "No queue at the centrifuge today."]),
    set(1, c => c.m === 12 && c.d > 10 && c.d < 24, ["'Tis the season to be on time.", "Jingle timers all the way."]),
    set(1, c => c.m === 1 && c.d > 1 && c.d < 12, ["New year's resolution: 300 dpi. And this."]),
    set(1, c => c.r === "in" && c.m >= 6 && c.m <= 9, ["Rain outside, science inside."]),
    set(1, c => (c.r === "in" && (c.m === 4 || c.m === 5)) || (c.r === "gulf" && c.m >= 5 && c.m <= 9), ["Any excuse to stand near the cold room."])
  );

  const birthday = () => { const b = pref("bday", null); return b && b.m >= 1 && b.m <= 12 && b.d >= 1 && b.d <= 31 ? b : null; };
  const BSQuips = {
    DAYS, HOME, NOTICE, BIRTHDAY, region, easter, ymd, birthday,
    feasts: () => pref("feasts", true) !== false,
    isBirthday(d) { const b = birthday(); if (!b) return false; const m = d.getMonth() + 1, x = d.getDate(); // born on 29 February: the 28th in other years
      return (b.m === m && b.d === x) || (b.m === 2 && b.d === 29 && m === 2 && x === 28 && new Date(d.getFullYear(), 1, 29).getMonth() !== 1); },
    /** What the day is: a birthday first, then holidays, then the science calendar. */
    today(d, r) { d = d || new Date(); r = r === undefined ? region() : r;
      const l = DAYS.filter(x => (!x.feast || this.feasts()) && x.when(d, r)).sort((a, b) => (b.feast || 0) - (a.feast || 0));
      return this.isBirthday(d) ? [BIRTHDAY].concat(l) : l; },
    ctx(d, r) { d = d || new Date(); return { h: d.getHours(), dow: d.getDay(), m: d.getMonth() + 1, d: d.getDate(), r: r === undefined ? region() : r }; },
    fill: (t, d) => String(t).replace("{year}", (d || new Date()).getFullYear()),
    /** The lines that suit the moment a notification goes off: the day's own first, or the ordinary ones. */
    notice(d) { const day = this.today(d).flatMap(x => x.notice || []); return { day, plain: NOTICE.filter(x => x.when(BSQuips.ctx(d))).map(x => x.t) }; },
    hello(d) { const x = this.today(d).find(y => y.hello); return x ? x.hello : ""; },
    /** The next birthday morning, at nine. */
    nextBirthday(now) { if (!birthday()) return 0; const t = new Date(now || Date.now()); for (let i = 0; i < 367; i++) { const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + i, 9); if (d > t && this.isBirthday(d)) return +d; } return 0; }
  };
  G.BSQuips = BSQuips;
  if (typeof module !== "undefined" && module.exports) module.exports = BSQuips;
})(typeof window !== "undefined" ? window : globalThis);
