// Äventyrets berättelse: fem kapitel med var sin värld, boss och låga, och ett slut uppe vid Fyren.
// beats visas i bestämda salar (1–10). BANTER delas ut i övriga salar och blandas om för varje resa.
const N = (text) => ({ who: 'nova', text }), A = (text) => ({ who: 'ask', text }), S = (text) => ({ who: 'story', text }), V = (text) => ({ who: 'vault', text });

export const CHAPTERS = [
  {
    name: 'The Drowned Garden', theme: 'garden', flame: 'Green', color: '#8fe36b', boss: 'thorn', bossName: 'Mother Thorn',
    blurb: 'Roots have drunk the light of the first flame.',
    halls: ['The Sunken Orchard', 'Where Moss Remembers', 'The Root Cellar', 'Lily Steps', 'The Gardener’s Gate', 'Under the Willow', 'The Seed Vault', 'A Path of Petals', 'The Rain Well', 'Fern Hollow', 'The Quiet Greenhouse'],
    beats: {
      1: [S('The beacon on the mountain has gone out, and every night the dark comes closer to the village.'), S('Its fire was split into five flames, long ago, and hidden in the Vault below. Something down there has taken them.'), N('Five flames. Five thieves. Two of us.'), A('I have carried worse odds up a steeper hill.'), V('TWO MAY ENTER. ONE ALONE MAY NOT.')],
      2: [S('By the stairs lies an old lantern that still knows its name. Beside it, a pair of stone-mover’s gloves.'), N('Where I shine, shadow turns into floor. Stay close to me.'), A('And nothing made of stone gets to say no to me.')],
      4: [S('A bracelet hangs from a root. When Ask puts it on, a strip of light leaps across the pit.'), A('A bridge! For about six seconds. We should run.')],
      7: [S('In a frozen raindrop, Nova finds a splinter of still time.'), N('I can stop things with this. Sentries, doors. Only for a moment.'), A('A moment is usually all we need.')],
      10: [S('The roots grow thicker here, and they all lead the same way.'), A('Is it me, or is the floor breathing?')],
    },
    bossIntro: [S('The first flame glows inside an enormous thorned heart. Every root in the garden ends here.'), N('She drinks from three wells. Look, the water runs straight to her.'), A('Then let us close the bar.')],
    bossOutro: [S('Mother Thorn folds her branches, and the green flame floats free.'), A('She was only thirsty, I think.'), N('One flame. The air smells like spring already.')],
  },
  {
    name: 'The Frozen Archive', theme: 'frost', flame: 'Blue', color: '#8fd8ff', boss: 'rime', bossName: 'The Rime King',
    blurb: 'A king who would not let anything end has frozen his whole library.',
    halls: ['The Cold Reading Room', 'Index of Winters', 'The Glass Stacks', 'Shelves of Snow', 'The Unturned Page', 'The Frozen Clerk', 'Ink Under Ice', 'The Silent Catalogue', 'Breath on the Window', 'The Last Borrower', 'A Hall of Held Notes'],
    beats: {
      1: [S('The stairs end in snow. Thousands of books stand frozen to their shelves.'), S('On a desk lies a heavy iron ring. Every nail in the room turns to face it.'), A('It pulls metal. I am keeping this one.')],
      4: [S('A librarian’s thimble, still warm. When Nova taps the air, a terminal across the room wakes up.'), N('I can link to them from here. Even through walls.'), A('That is every power the old keepers had. All six.')],
      6: [N('All these books are the same book. The same day, over and over.'), A('What happened on that day?'), N('Nothing. He liked it that way.')],
      10: [S('Beyond the last shelf stands a throne of blue ice. It is empty.'), A('I do not like empty thrones.')],
    },
    bossIntro: [V('THE KING DOES NOT WISH TO BE DISTURBED.'), S('He is fog and frost. The Thread goes straight through him.'), N('We cannot hurt him while he is made of snow. But if he were solid...'), A('Iron against ice. Freeze him, and I will bring the hammer.')],
    bossOutro: [S('The king breaks like a window in spring. Behind him, pages begin to turn.'), N('The blue flame is cold, and it still burns.'), A('Two. And I can feel my ears again.')],
  },
  {
    name: 'The Clockwork Deep', theme: 'clockwork', flame: 'Golden', color: '#ffd35a', boss: 'clock', bossName: 'The Great Hand',
    blurb: 'The machine that counts the days has started to count them down.',
    halls: ['The Second Second', 'Teeth and Springs', 'The Winding Stair', 'A Quarter Past', 'The Escapement', 'The Brass Choir', 'Cogs Without Masters', 'The Long Minute', 'Balance Wheel', 'The Overwound Room', 'Half an Hour Lost'],
    beats: {
      1: [S('Below the ice, everything ticks. The walls turn slowly, and the floor is warm.'), N('A clock this big. What does it count?'), A('Listen. It is counting down.')],
      5: [S('Two sets of footprints in the oil, side by side. They look very old.'), A('Someone came this way before us. Two someones.')],
      6: [V('THEY TOO WERE TWO.'), N('What happened to them?'), V('ASK THEM WHEN YOU MEET.')],
      10: [S('The ticking is so loud now that it feels like a second heart.'), N('After this door we move when it lets us move.')],
    },
    bossIntro: [S('One hand sweeps around the hall, sharp as a scythe. In the middle, a key sits inside a shut casing.'), N('The casing has a colour. If I wake the terminal with the same one, it should open.'), A('And I can bridge to the hub. The hand cannot reach the middle.')],
    bossOutro: [S('The key turns a third time. The hand stops, and for the first time in a hundred years it is quiet.'), A('What time is it?'), N('Ours.')],
  },
  {
    name: 'The Bound Cathedral', theme: 'bound', flame: 'Violet', color: '#c99bff', boss: 'sundered', bossName: 'Sorrow and Scorn',
    blurb: 'Two who came here before you, and let go of each other.',
    halls: ['The Hall of Vows', 'Two Empty Pews', 'The Parted Choir', 'Candles for No One', 'The Broken Promise', 'Stained Silence', 'The Narrow Aisle', 'What the Bell Said', 'The Untied Knot', 'Echoes in Pairs', 'A Prayer for Two'],
    beats: {
      1: [S('A cathedral without a roof. Torn threads hang from every pillar, some amber, some teal.'), N('Those are our colours.'), A('No. Theirs.')],
      4: [S('Two names are carved into a bench, with a deep scratch in between.'), A('They got this far. Three flames, just like us.'), N('And then they let go.')],
      7: [A('If we ever argue down here, we finish the argument on the stairs. Deal?'), N('Deal. And we never let go of the Thread.')],
      10: [V('THEY ARE WAITING. THEY ALWAYS WAIT.')],
    },
    bossIntro: [S('Two masks rise from the floor. One weeps, one sneers. Between them hangs a thread that no longer holds.'), N('Each of them hunts its own. They cannot stand to be near each other.'), A('Then we put one Thread through both. At the same time.')],
    bossOutro: [S('The masks crack. Underneath are two tired faces, and they look at each other for the first time in a century.'), V('TIED AGAIN.'), N('Go home. We will carry it from here.')],
  },
  {
    name: 'The Ember Engine', theme: 'engine', flame: 'Red', color: '#ff7a4a', boss: 'unlit', bossName: 'The Unlit',
    blurb: 'At the bottom of the Vault waits the one who put the beacon out.',
    halls: ['The Furnace Road', 'Ash and Iron', 'The Coal Stair', 'Breath of the Boiler', 'The Red Sluice', 'Slag River', 'The Stoker’s Rest', 'Cinder Bridge', 'The Last Lever', 'Beneath the Beacon', 'The Black Chimney'],
    beats: {
      1: [S('The last stair ends in heat. Under the grates, the fire of the whole mountain is turning.'), A('So this is what the beacon burned on.'), N('And someone is standing between it and the sky.')],
      5: [V('IT WAS NOT STOLEN. IT WAS GIVEN UP.'), N('By whom?'), V('BY THE ONE WHO WATCHED IT ALONE.')],
      8: [N('A keeper, alone up there, year after year. Until they let the dark in for company.'), A('Nobody should have to hold a light by themselves.')],
      10: [S('Four flames burn in Nova’s lantern. The fifth is behind this door.'), A('Ready?'), N('Not at all. You?'), A('Same. Let us go.')],
    },
    bossIntro: [S('The last keeper turns around. There is no face, only a darkness in the shape of a person.'), V('EVERYTHING YOU HAVE LEARNED. NOW.'), N('It changes shape. We have to change with it.'), A('Light, ice, fire. And then we finish it together.')],
    bossOutro: [S('The darkness thins out, and a very old person sits on the altar, blinking at the light.'), N('You do not have to watch it alone any more.'), S('All five flames are free. One long stair leads up.'), A('Up, then. All the way up.')],
  },
];

// Små samtal mellan salarna: [kapitel, repliker]
export const BANTER = [
  [0, [A('Was that flower looking at us?'), N('Do not wave at it.')]],
  [0, [N('My boots are full of water.'), A('Mine are full of frogs.')]],
  [0, [A('Apples! In the middle of the dark.'), N('Do not eat the glowing one.')]],
  [0, [S('Somewhere under the moss, a music box is still playing.')]],
  [0, [N('Someone planted all of this. In rows.'), A('A garden nobody could see. That is dedication.')]],
  [0, [A('The roots move when we are not looking.'), N('Then keep looking.')]],
  [1, [A('This book is about a man who waits for spring.'), N('How does it end?'), A('It does not.')]],
  [1, [N('You are shivering.'), A('I am dancing. Very slowly.')]],
  [1, [S('A frozen candle stands on the desk. The flame is still on it, perfectly still.')]],
  [1, [A('There is a fine for late returns.'), N('How late?'), A('Ninety-one years.')]],
  [1, [N('Quiet. This is a library.'), A('It is a trap.'), N('It can be both.')]],
  [1, [S('The snow in here has never been stepped on. Until now.')]],
  [2, [N('Do you hear a rhythm?'), A('I have been walking to it for an hour.')]],
  [2, [A('I found a spare cog.'), N('Put it back.'), A('It is probably not important.')]],
  [2, [S('A brass bird opens one eye, counts to two, and closes it again.')]],
  [2, [N('What if we broke it?'), A('Then we are late for ever. Or never again.')]],
  [2, [A('My shadow is a second behind me.'), N('Mine is a second ahead.')]],
  [2, [S('Every cog has a tiny name engraved on it. None of them match.')]],
  [3, [N('Our steps echo twice.'), A('There are two of us.'), N('Twice each.')]],
  [3, [S('One candle is lit. Nobody has been here to light it.')]],
  [3, [A('What do you think they fought about?'), N('Something small. It is always something small.')]],
  [3, [N('Say something. It is too quiet.'), A('Something.')]],
  [3, [S('A thread lies on the floor, cut clean. Nova puts it in a pocket.')]],
  [3, [A('The windows show two people. The faces are scratched out.'), N('Do not look for ours.')]],
  [4, [A('My gloves are smoking.'), N('Then stop touching everything.')]],
  [4, [N('When this is over, I want to sleep for a week.'), A('I want soup.')]],
  [4, [S('The pipes carry a sound from far above. It could be wind. It could be bells.')]],
  [4, [A('If the light goes out, I will still find you.'), N('I know. You are very loud.')]],
  [4, [N('Four flames. They are humming.'), A('In tune?'), N('Almost.')]],
  [4, [S('Someone has scratched lines into the wall, one for each day. The wall is full.')]],
];

export const EPILOGUE = {
  name: 'The Beacon', theme: 'beacon',
  hint: 'Stretch the Thread through each of the five crystals to give the fire back to the beacon.',
  intro: [S('Up through fire, brass, ice and roots, and out into the cold night air.'), S('The great lamp stands dark in the middle of the tower. Around it wait five empty crystals.'), N('Five flames. One Thread.'), A('Together, then. One last time.')],
  outro: [
    S('The beacon takes a breath, and the whole sky turns gold.'), S('Far below, doors open in the village. Someone starts to sing.'), A('So. That was that.'), N('Someone has to keep it burning.'), A('Not alone, though.'), N('No. Never alone.'),
    V('THANK YOU. BOTH OF YOU.'), S('The end. But they say the Vault moves its halls around every night, for whoever comes next.'),
  ],
};

// Tips som visas med hjälpknappen, ett för varje sorts rum
export const HINTS = {
  gloom: 'Nova walks on her side of the glass and lights the shadow path for Ask. Ask’s lever opens Nova’s door.',
  gate: 'The door closes faster than you can run. One of you opens it from the plate. Nova slips through and freezes it open.',
  airlock: 'Link always wakes the nearest terminal. Match the colours: Nova opens the airlocks one by one for Ask. One of them opens when its colour goes dark.',
  stepping: 'Ask bridges from island to island. The lever is on the island to the side.',
  beams: 'Stand behind the beam, face the metal crate and pull. It stops right in the beam.',
  shadow: 'Shadow floor only holds in Nova’s light. Walk close together.',
  chasm: 'Find the row where the pit is narrow enough for a bridge.',
  rubble: 'Ask can push the stone block into the hole behind it.',
  haul: 'Ask’s Magnet can pull the metal crate into the hole.',
  sentinel: 'Freeze the sentry when it is out of the way, then run.',
  lock: 'Link wakes the nearest terminal. Match the colour of the dots on the door.',
  constellation: 'Find the places where one straight Thread goes through every crystal at once.',
  gaps: 'Light for the shadow floor, then a bridge over the pit.',
  spinner: 'Ask gives the laser power. Nova freezes the mirror when it points at the receiver.',
  weights: 'One block fills the pit, the next one holds the plate. Nova’s Link reaches the terminal in the wall.',
  magnets: 'Pull one crate into the pit and the next one onto the plate.',
  nest: 'Shades can only be cut with the Thread. Keep them between you.',
  lanes: 'You open the way for each other on both sides of the glass.',
  patrol: 'Freeze the sentries one at a time, then stand on one plate each.',
  severed: 'The laser cuts the Thread. Put something in its way.',
  ice: 'On ice a block slides until something stops it. Nova can stand in the way. The bell puts the block back.',
  twins: 'Your statue mirrors your steps on the mosaic, in the opposite direction.',
  melody: 'Step on the stones in the order the signs show. Amber is Nova, teal is Ask.',
  cipher: 'One of you stands on the plate to show the signs. The other turns the dials to match the dots.',
  lamps: 'Touching a lamp also switches its neighbours. Each lamp needs at most one touch.',
  veils: 'You can walk through your own colour. Levers swap the colours.',
  breath: 'Each stone breaks when you leave it. Cross every stone exactly once.',
  mist: 'While someone stands on the plate, the real stones can be seen.',
  portals: 'Rings with the same letter are connected. Find one plate each.',
  spikes: 'The spikes follow a beat. Go right after they sink.',
};
// Det man får veta när bossen vaknar. Resten får man lista ut, eller läsa under Show hint.
export const BOSS_TIPS = {
  thorn: 'Three wells feed the roots. Cover them.',
  rime: 'The Thread goes right through snow. Ice would be another matter, and there is iron in this hall.',
  clock: 'Only the right colour opens the casing. The key sits in the middle, where the hand cannot reach.',
  sundered: 'One Thread through both of them, at the same time.',
  unlit: 'It hides from light, then turns to ice, then to fire. Use what you have learned.',
};
export const BOSS_HINTS = {
  thorn: 'Her roots drink from three wells. Ask: push a stone block onto each well. Nova: light the shadow floor on the way. When the floor cracks, step off the cracks. Once she has wilted, pull the Thread through her heart. The bell puts stuck blocks back.',
  rime: 'The Thread goes right through him. Lure him onto the mosaic lines. Nova freezes him there, and Ask stands on the far side and pulls an iron crate straight through him.',
  clock: 'Keep walking ahead of the hand. Nova: Link the terminal with the same colour as the casing. Ask: bridge to the hub while it is open and stand by the key. Freeze stops the hand for a short moment.',
  sundered: 'Each half hunts one of you, and they block each other’s way. Get both of them between you, so that the Thread goes through both at the same time. Nova can freeze one, Ask can drag one with the Magnet.',
  unlit: 'It changes shape. Shadow: the Thread only burns it inside Nova’s lantern light. Ice: freeze it and pull a crate through it. Fire: lure it into a laser that Nova wakes with Link. Altar: bridge the moat, bring the lantern, and end it with the Thread.',
};
