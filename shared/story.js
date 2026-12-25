// Äventyrets berättelse: fem världar med fem kapitel var, en boss efter varje värld och ett slut uppe vid Fyren.
// Varje kapitel har sina egna två krafter, en för Nova och en för Ask. beats visas i kapitlets salar 1–5.
// BANTER delas ut i övriga salar och blandas om för varje resa.
import { PAIRS } from './gifts.js';

const N = (text) => ({ who: 'nova', text }), A = (text) => ({ who: 'ask', text }), S = (text) => ({ who: 'story', text }), V = (text) => ({ who: 'vault', text });

export const WORLDS = [
  {
    name: 'The Drowned Garden', theme: 'garden', flame: 'Green', color: '#8fe36b', boss: 'thorn', bossName: 'Mother Thorn', bossPowers: { nova: ['lantern'], ask: ['push'] },
    bossIntro: [S('The first flame glows inside an enormous thorned heart. Every root in the garden ends here.'), S('On the last pedestal lie two old friends: the lantern and the stone-mover’s gloves.'), N('She drinks from three wells. Look, the water runs straight to her.'), A('Then let us close the bar.')],
    bossOutro: [S('Mother Thorn folds her branches, and the green flame floats free.'), A('She was only thirsty, I think.'), N('One flame. The air smells like spring already.')],
  },
  {
    name: 'The Frozen Archive', theme: 'frost', flame: 'Blue', color: '#8fd8ff', boss: 'rime', bossName: 'The Rime King', bossPowers: { nova: ['freeze'], ask: ['magnet'] },
    bossIntro: [V('THE KING DOES NOT WISH TO BE DISTURBED.'), S('The splinter of still time and the iron ring wait beside his throne. He is fog and frost, and the Thread goes straight through him.'), N('We cannot hurt him while he is made of snow. But if he were solid...'), A('Iron against ice. Freeze him, and I will bring the hammer.')],
    bossOutro: [S('The king breaks like a window in spring. Behind him, pages begin to turn.'), N('The blue flame is cold, and it still burns.'), A('Two. And I can feel my ears again.')],
  },
  {
    name: 'The Clockwork Deep', theme: 'clockwork', flame: 'Golden', color: '#ffd35a', boss: 'clock', bossName: 'The Great Hand', bossPowers: { nova: ['freeze', 'link'], ask: ['bridge'] },
    bossIntro: [S('One hand sweeps around the hall, sharp as a scythe. In the middle, a key sits inside a shut casing.'), S('The Vault has laid out the thimble, the splinter and the bracelet, polished and ticking.'), N('The casing has a colour. If I wake the terminal with the same one, it should open.'), A('And I can bridge to the hub. The hand cannot reach the middle.')],
    bossOutro: [S('The key turns a third time. The hand stops, and for the first time in a hundred years it is quiet.'), A('What time is it?'), N('Ours.')],
  },
  {
    name: 'The Bound Cathedral', theme: 'bound', flame: 'Violet', color: '#c99bff', boss: 'sundered', bossName: 'Sorrow and Scorn', bossPowers: { nova: ['freeze'], ask: ['magnet'] },
    bossIntro: [S('Two masks rise from the floor. One weeps, one sneers. Between them hangs a thread that no longer holds.'), N('Each of them hunts its own. They cannot stand to be near each other.'), A('Then we put one Thread through both. At the same time.')],
    bossOutro: [S('The masks crack. Underneath are two tired faces, and they look at each other for the first time in a century.'), V('TIED AGAIN.'), N('Go home. We will carry it from here.')],
  },
  {
    name: 'The Ember Engine', theme: 'engine', flame: 'Red', color: '#ff7a4a', boss: 'unlit', bossName: 'The Unlit', bossPowers: { nova: ['lantern', 'freeze', 'link'], ask: ['push', 'bridge', 'magnet'] },
    bossIntro: [S('The last keeper turns around. There is no face, only a darkness in the shape of a person.'), V('EVERYTHING YOU HAVE LEARNED. NOW.'), N('It changes shape. We have to change with it.'), A('Light, ice, fire. And then we finish it together.')],
    bossOutro: [S('The darkness thins out, and a very old person sits on the altar, blinking at the light.'), N('You do not have to watch it alone any more.'), S('All five flames are free. One long stair leads up.'), A('Up, then. All the way up.')],
  },
];

// Kapitlen i ordning, fem per värld. theme = kapitlets eget utseende i themes.js.
export const CHAPTERS = [
  // ---------- Trädgården ----------
  {
    name: 'The First Stair', theme: 'garden', blurb: 'Light for the shadows, gloves for the stones.',
    halls: ['Where Moss Remembers', 'The Root Cellar', 'The Gardener’s Gate', 'Under the Willow', 'The Rain Well'],
    beats: {
      1: [S('The beacon on the mountain has gone out, and every night the dark comes closer to the village.'), S('Its fire was split into five flames, long ago, and hidden in the Vault below. Something down there has taken them.'), N('Five flames. Five thieves. Two of us.'), A('I have carried worse odds up a steeper hill.'), V('TWO MAY ENTER. ONE ALONE MAY NOT.')],
      2: [S('On two pedestals lie an old lantern and a pair of stone-mover’s gloves.'), N('Where I shine, shadow turns into floor. Stay close to me.'), A('And nothing made of stone gets to say no to me.'), V('I LEND. I DO NOT GIVE.')],
    },
  },
  {
    name: 'The Double Orchard', theme: 'orchard', blurb: 'One echo that stays, one bridge that does not.',
    halls: ['The Sunken Orchard', 'Every Apple Twice', 'The Patient Shadow', 'The Six-Second Bridge', 'A Row Too Many'],
    beats: {
      1: [S('The lantern and the gloves sink back into the stone. Two new things rise: a silver bell, and a bracelet of woven roots.'), N('When I ring it, a copy of me stays behind. It can hold a plate for eight seconds!'), A('And mine throws a bridge over the pit. For about six. We should both learn to run.')],
      4: [N('Is it strange to miss myself?'), A('I miss you too, and you are right here.')],
    },
  },
  {
    name: 'The Firefly Beds', theme: 'lily', blurb: 'A spark that flies, and arms that carry.',
    halls: ['Lily Steps', 'The Cold Braziers', 'A Path of Petals', 'The Gardener’s Shoulders', 'The Lit Pond'],
    beats: {
      1: [S('A glass jar of fireflies. A leather belt, worn soft by someone very strong.'), N('They fly wherever I point. Right across the water!'), A('I can lift the stones now, and put them where I like. Goodbye, corners.')],
      4: [S('Between the lilies stands a small stone figure, holding up a much larger one.'), A('I like that one.')],
    },
  },
  {
    name: 'The Glasshouse', theme: 'glasshouse', blurb: 'Glass is only a suggestion. Walls, too.',
    halls: ['The Quiet Greenhouse', 'Panes and Pains', 'The Seed Vault', 'Mind the Shards', 'The Potting Shed'],
    beats: {
      1: [S('A veil thinner than mist, and a hammer that is heavier than it looks.'), N('I just walked through a window. It tickles.'), A('I walk through walls as well. Mine are louder.')],
      4: [V('PLEASE DO NOT TOUCH THE EXHIBITS.'), A('Too late.')],
    },
  },
  {
    name: 'The Masked Hedge', theme: 'hedge', blurb: 'Borrow a colour. Then learn to fly.',
    halls: ['Fern Hollow', 'The Garden Party', 'The Long Throw', 'A Face in the Leaves', 'The Last Hedge'],
    beats: {
      1: [S('A mask in Ask’s own teal hangs in the hedge. Beside it lies a sling.'), N('How do I look?'), A('Handsome. The doors think so too, for three seconds.'), A('Now stand next to me. Do you trust me?'), N('That depends entirely on what the sling is for.')],
      5: [S('The roots grow thicker here, and they all lead the same way.'), A('Is it me, or is the floor breathing?')],
    },
  },
  // ---------- Arkivet ----------
  {
    name: 'The Cold Stacks', theme: 'frost', blurb: 'Hold time still, and call the iron.',
    halls: ['The Cold Reading Room', 'Index of Winters', 'The Frozen Clerk', 'The Held Breath of Books', 'Shelves of Snow'],
    beats: {
      1: [S('The stairs end in snow. Thousands of books stand frozen to their shelves.'), S('On the desk lie a splinter of still time and a heavy iron ring. Every nail in the room turns to face it.'), N('I can stop things with this. Sentries, doors. Only for a moment.'), A('A moment is all I need to pull a crate.')],
      3: [N('All these books are the same book. The same day, over and over.'), A('What happened on that day?'), N('Nothing. The king liked it that way.')],
    },
  },
  {
    name: 'The Overdue Wing', theme: 'ledger', blurb: 'Leave a bookmark. Then run.',
    halls: ['The Last Borrower', 'Back to Page One', 'The Unturned Page', 'No Running in the Library', 'The Long Margin'],
    beats: {
      1: [S('A bookmark with a golden tassel, and a pair of very quick shoes.'), N('I leave it here, walk away, and one touch takes me back. Like turning to a page.'), A('And I get to run in the library. I have waited my whole life for this.')],
      4: [A('Four steps in one leap! Did you see?'), N('I saw you land on a chair.')],
    },
  },
  {
    name: 'The Prism Rooms', theme: 'crystal', blurb: 'Bend the light. Shake the floor.',
    halls: ['The Glass Stacks', 'A Beam of One’s Own', 'The Seven Colours', 'The Loud Department', 'Ink Under Ice'],
    beats: {
      1: [S('A crystal on a chain, cold as the moon. A pair of boots with iron soles.'), N('The laser goes right into the crystal, and out the way I look. It does not even burn.'), A('When I stamp, the pillars that are up go down, and the ones that are down go up.'), N('In a library.'), A('In a very loud library.')],
      4: [V('SILENCE.'), A('Sorry!')],
    },
  },
  {
    name: 'The Exchange Desk', theme: 'blizzard', blurb: 'Your place is mine, and mine is yours.',
    halls: ['The Silent Catalogue', 'You Were Here', 'Mind My Seat', 'Return to Sender', 'The Heavy Volumes'],
    beats: {
      1: [S('Two coins that are really the same coin. And the soft leather belt is back.'), N('One, two... and now I stand where you stood. As long as the Thread is whole.'), A('My ears are cold over here. Swap back.')],
      4: [N('Which of us is which, right now?'), A('I am the one carrying the rock.')],
    },
  },
  {
    name: 'The Candle Index', theme: 'ink', blurb: 'Light it from afar. Then hold on tight.',
    halls: ['Breath on the Window', 'The Reading Lamps', 'A Hall of Held Notes', 'The Long Line', 'The Last Shelf'],
    beats: {
      1: [S('The jar of fireflies hums on its pedestal. Next to it lies a fishing reel with no line.'), A('It fits the Thread. If you are stuck out there, I just reel you in.'), N('Like a fish.'), A('Like a very dear fish.')],
      5: [S('Beyond the last shelf stands a throne of blue ice. It is empty.'), A('I do not like empty thrones.')],
    },
  },
  // ---------- Urverket ----------
  {
    name: 'The Winding Stair', theme: 'clockwork', blurb: 'A touch from across the room, and a way over.',
    halls: ['The Second Second', 'Teeth and Springs', 'The Far Switch', 'A Quarter Past', 'The Escapement'],
    beats: {
      1: [S('Below the ice, everything ticks. The walls turn slowly, and the floor is warm.'), S('A brass thimble, still warm. When Nova taps the air, a terminal across the room wakes up. The bracelet of roots is waiting for Ask.'), N('I can link to them from here. Even through walls.'), A('And I still remember how to run over a bridge.')],
      4: [N('A clock this big. What does it count?'), A('Listen. It is counting down.')],
    },
  },
  {
    name: 'The Brass Theatre', theme: 'brass', blurb: 'One of you is an echo. One of you is a wall.',
    halls: ['The Brass Choir', 'The Understudy', 'Behind Broad Shoulders', 'Standing Ovation', 'The Stage Lights'],
    beats: {
      1: [S('The silver bell rings by itself. A round shield leans against the stage.'), A('Lasers stop at me. Walk behind my back and you will not feel a thing.'), N('And I leave an echo in the front row.')],
      3: [S('Two sets of footprints in the oil, side by side. They look very old.'), A('Someone came this way before us. Two someones.')],
    },
  },
  {
    name: 'The Loose Springs', theme: 'spring', blurb: 'Through the glass or over it.',
    halls: ['The Coil Garden', 'Up, Over, Through', 'The Overwound Room', 'The Jumping Clerk', 'Half an Hour Lost'],
    beats: {
      1: [S('The veil and the sling, side by side on two bouncing pedestals.'), A('So I throw you over, or you walk through?'), N('Let us see who gets there first.')],
      4: [V('THEY TOO WERE TWO.'), N('What happened to them?'), V('ASK THEM WHEN YOU MEET.')],
    },
  },
  {
    name: 'The False Faces', theme: 'pendulum', blurb: 'A clock has a face. So do you, for three seconds.',
    halls: ['Cogs Without Masters', 'The Borrowed Face', 'The Long Minute', 'Hammer Time', 'The Pendulum Room'],
    beats: {
      1: [S('The teal mask ticks when Nova puts it on. The hammer has been polished.'), N('Who am I?'), A('Someone with excellent taste.'), A('Stand back. That wall has a crack in it.')],
      4: [N('What if we broke the whole clock?'), A('Then we are late for ever. Or never again.')],
    },
  },
  {
    name: 'The Quick Hands', theme: 'foundry', blurb: 'Here, there, gone.',
    halls: ['Balance Wheel', 'Hour for Hour', 'The Racing Hands', 'Change Partners', 'The Final Tick'],
    beats: {
      1: [S('The two coins spin on their edges and never fall. The quick shoes are already tapping.'), A('I dash over there. You swap with me. Now you are over there.'), N('And you are back here.'), A('...I will dash again.')],
      5: [S('The ticking is so loud now that it feels like a second heart.'), N('After this door we move when it lets us move.')],
    },
  },
  // ---------- Katedralen ----------
  {
    name: 'The Hall of Vows', theme: 'bound', blurb: 'An old light, and iron that remembers.',
    halls: ['Two Empty Pews', 'The Shadow Aisle', 'Nails of the Old Door', 'Stained Silence', 'The First Promise'],
    beats: {
      1: [S('A cathedral without a roof. Torn threads hang from every pillar, some amber, some teal.'), N('Those are our colours.'), A('No. Theirs.'), S('On the altar lie the lantern and the iron ring.')],
      4: [S('Two names are carved into a bench, with a deep scratch in between.'), A('They got this far. Three flames, just like us.'), N('And then they let go.')],
    },
  },
  {
    name: 'The Rose Window', theme: 'rosewindow', blurb: 'She turns the light. They hold it back.',
    halls: ['The Window Without Glass', 'The Turned Light', 'Shield of the Choir', 'Between Two Beams', 'Colours on the Floor'],
    beats: {
      1: [S('The crystal and the shield hang on the same hook, as if they had always belonged together.'), N('I bend the light, you stop it.'), A('Between us, no beam stands a chance.')],
      4: [A('What do you think they fought about?'), N('Something small. It is always something small.')],
    },
  },
  {
    name: 'The Long Way Back', theme: 'crypt', blurb: 'Two ways home: a mark on the floor, a pull on the Thread.',
    halls: ['What the Bell Said', 'The Kept Place', 'The Untied Knot', 'Come Back to Me', 'The Narrow Crypt'],
    beats: {
      1: [S('The golden bookmark, and the reel. Someone has wound a few turns of teal thread around both.'), N('However far I go, I can come back.'), A('And if you forget, I will pull.')],
      4: [A('If we ever argue down here, we finish the argument on the stairs. Deal?'), N('Deal. And we never let go of the Thread.')],
    },
  },
  {
    name: 'The Hidden Choir', theme: 'choir', blurb: 'Call it from far away: her through walls, them through iron.',
    halls: ['The Parted Choir', 'A Voice Through the Wall', 'The Iron Hymn', 'Echoes in Pairs', 'The Answering Song'],
    beats: {
      1: [S('The thimble and the iron ring. Behind the walls, something answers with a low hum.'), N('There are terminals inside the stone. I can hear them.'), A('And there is iron under the floor. It is all listening to us.')],
      3: [S('A thread lies on the floor, cut clean. Nova puts it in a pocket.')],
    },
  },
  {
    name: 'The Kneeling Pillars', theme: 'candle', blurb: 'One stands still. One makes the pillars kneel.',
    halls: ['Candles for No One', 'The Second Kneeler', 'The Broken Promise', 'The Rising Floor', 'A Prayer for Two'],
    beats: {
      1: [S('The silver bell and the iron boots. The pillars seem to lean closer.'), N('My echo prays, you stamp.'), A('That is the strangest church I have ever been to.')],
      5: [V('THEY ARE WAITING. THEY ALWAYS WAIT.')],
    },
  },
  // ---------- Glödmaskinen ----------
  {
    name: 'The Furnace Road', theme: 'engine', blurb: 'Stop the machine for a breath, and lean on it.',
    halls: ['Ash and Iron', 'The Stopped Piston', 'The Heavy Door', 'The Stoker’s Rest', 'The Red Sluice'],
    beats: {
      1: [S('The last stair ends in heat. Under the grates, the fire of the whole mountain is turning.'), S('The splinter of still time is ice cold. The stone-mover’s gloves are already smoking.'), A('So this is what the beacon burned on.'), N('And someone is standing between it and the sky.')],
      4: [N('When this is over, I want to sleep for a week.'), A('I want soup.')],
    },
  },
  {
    name: 'The Ash Halls', theme: 'ash', blurb: 'She drifts like smoke. They haul like an ox.',
    halls: ['The Grey Windows', 'Smoke Through Glass', 'The Coal Stair', 'The Carrier’s Path', 'Snow That Is Not Snow'],
    beats: {
      1: [S('The veil hangs perfectly still in the hot wind. The leather belt creaks when Ask puts it on.'), N('Ready when you are.'), A('Point me at something heavy.')],
      3: [V('IT WAS NOT STOLEN. IT WAS GIVEN UP.'), N('By whom?'), V('BY THE ONE WHO WATCHED IT ALONE.')],
    },
  },
  {
    name: 'The Slag River', theme: 'slag', blurb: 'Wear the right face, and do not stop running.',
    halls: ['Slag River', 'A Mask of Soot', 'Cinder Jump', 'The Hot Floor', 'The Far Bank'],
    beats: {
      1: [S('The mask is warm, as if someone just took it off. The quick shoes leave small black prints.'), A('The floor is lava.'), N('That is a game.'), A('Look down.')],
      4: [N('An old keeper, alone up there, year after year. Until they let the dark in for company.'), A('Nobody should have to hold a light by themselves.')],
    },
  },
  {
    name: 'The White Heat', theme: 'whiteheat', blurb: 'Aim the light. Break what is left.',
    halls: ['Breath of the Boiler', 'The Bent Fire', 'The Cracked Kiln', 'The Black Chimney', 'The Last Lever'],
    beats: {
      1: [S('The crystal glows white, and the hammer is too hot to hold by the head.'), N('I point.'), A('I hit.')],
      4: [N('Four flames. They are humming.'), A('In tune?'), N('Almost.')],
    },
  },
  {
    name: 'Everything You Learned', theme: 'cinder', blurb: 'All six of the first powers. All at once.',
    halls: ['Beneath the Beacon', 'All Hands', 'The Six Pedestals', 'The Old Masters', 'The Door to the Dark'],
    beats: {
      1: [S('Six pedestals stand in a ring. The lantern, the splinter, the thimble. The gloves, the bracelet, the iron ring.'), V('TAKE THEM. ALL OF THEM.'), A('It has never been this generous.'), N('I do not think that is a good sign.')],
      5: [S('Four flames burn in Nova’s lantern. The fifth is behind this door.'), A('Ready?'), N('Not at all. You?'), A('Same. Let us go.')],
    },
  },
].map((c, i) => ({ ...c, world: Math.floor(i / 5), color: WORLDS[Math.floor(i / 5)].color, powers: PAIRS[i] ? { nova: [PAIRS[i][0]], ask: [PAIRS[i][1]] } : WORLDS[4].bossPowers }));

// Små samtal mellan salarna: [värld, repliker]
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
  [2, [A('My shadow is a second behind me.'), N('Mine is a second ahead.')]],
  [2, [S('Every cog has a tiny name engraved on it. None of them match.')]],
  [3, [N('Our steps echo twice.'), A('There are two of us.'), N('Twice each.')]],
  [3, [S('One candle is lit. Nobody has been here to light it.')]],
  [3, [N('Say something. It is too quiet.'), A('Something.')]],
  [3, [A('The windows show two people. The faces are scratched out.'), N('Do not look for ours.')]],
  [4, [A('My gloves are smoking.'), N('Then stop touching everything.')]],
  [4, [S('The pipes carry a sound from far above. It could be wind. It could be bells.')]],
  [4, [A('If the light goes out, I will still find you.'), N('I know. You are very loud.')]],
  [4, [S('Someone has scratched lines into the wall, one for each day. The wall is full.')]],
  [0, [A('I think that snail is following us.'), N('It is winning.')]],
  [0, [S('A scarecrow points down a path. The next one points back.')]],
  [0, [N('Do you smell rain?'), A('Down here? That is just me.')]],
  [1, [A('This shelf is labelled “Things You Forgot”.'), N('Is there anything on it?'), A('I forgot to look.')]],
  [1, [S('An icicle has grown around a teacup. The tea is still warm.')]],
  [1, [N('The index says our names.'), A('What page?'), N('The last one.')]],
  [2, [A('Do not touch anything.'), N('I am not touching anything.'), A('I was talking to myself.')]],
  [2, [S('A tiny brass man waters a tiny brass flower. It grows one notch.')]],
  [2, [N('I counted the cogs.'), A('And?'), N('One of them is looking at us.')]],
  [2, [A('How long have we been down here?'), N('The clock says yesterday.')]],
  [3, [S('The bell above them has no rope and no clapper. It hums anyway.')]],
  [3, [N('You are humming.'), A('I thought that was you.')]],
  [3, [A('Someone left flowers.'), N('They are fresh.')]],
  [3, [S('On the wall two handprints overlap. The paint has never dried.')]],
  [4, [A('Hot. Hot. Hot. Warm. Hot.'), N('Stop testing the floor.')]],
  [4, [S('A shovel leans against the wall, its handle worn into the shape of one lonely hand.')]],
  [4, [N('I keep thinking about the keeper.'), A('Me too. We should have come sooner.')]],
  [4, [A('If I melt, you can have my shoes.'), N('They are borrowed.')]],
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
  moths: 'One plate each, on either side of the path. Nova’s light must reach both of you, so do not wander off.',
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
  // Krafterna längre ner
  vigil: 'Stand on the plate, leave an echo there, and run through the door together before it fades.',
  trio: 'Three plates and two of you. An echo makes three. Echo first, then hurry to the last plate.',
  triad: 'Nova’s echo holds the plate while the Thread runs through both crystals.',
  trade: 'One of you walks through your own veil. Then Swap, and the other is through as well.',
  exchange: 'The lamp that needs Ask is behind Nova’s veil, and the other way around. Walk in, Swap, touch the lamp, Swap back.',
  tollgates: 'Whoever has the right colour goes first. Then Swap, and go through once more.',
  pane: 'Phase lets Nova walk straight through the glass. The lever on the other side opens Ask’s door.',
  vitrine: 'Phase into the glass boxes one by one. Each plate holds a door open for Ask. Ask’s lever lets Nova out.',
  glasshouse: 'Walk in through the glass, pull the lever, walk out again. Ask opens the next room for you.',
  curtain: 'With Prism on, step into the laser and face forward. The beam turns away, and Ask can pass.',
  refract: 'Ask powers the laser from the plate. Nova stands in the beam, in line with a receiver, and faces it.',
  doublebend: 'The laser runs straight down. Step in at the right row and face right. One receiver sits around the corner.',
  anchor: 'Ask holds the plate. Nova leaves a mark behind the door, comes back to hold the plate, and then jumps to the mark.',
  errand: 'Leave a mark inside the first room. Hold the plate for Ask, then jump back.',
  sprinter: 'The door closes again almost at once. Leave a mark by the door before you step on the plate.',
  ember: 'Stand in the same row as the brazier, face it and let the spark fly across the pit.',
  ricochet: 'The spark bounces off the mirror. Ask turns the mirror, and Nova shoots again before the first brazier goes out.',
  volley: 'The braziers burn for five seconds. Light all three quickly, one after another.',
  masquerade: 'With the Mask on, a teal veil lets Nova through. Hurry, it lasts three seconds.',
  disguise: 'Touch the teal lamp with the Mask on and the amber lamp without it. Some veils only let you through with the right face.',
  understudy: 'Ask holds the door. Nova puts on the Mask to touch the teal lamp, and touches the amber one without it.',
  leap: 'Stand next to each other at the edge. Ask faces the pit and tosses Nova across. She opens the way for Ask.',
  catapult: 'Ask can toss Nova over the glass wall. The lever inside lets her out again.',
  overfire: 'Ask tosses Nova over the lasers. The lever on the far side turns them off.',
  march: 'Ask goes first with the Shield up. Nova stays right behind.',
  eclipse: 'Ask raises the Shield and stands in the beam. Behind Ask it is safe for Nova to stand on the other plate.',
  bodyguard: 'Ask steps into the beam with the Shield up. Nova passes on the side the laser no longer reaches.',
  porter: 'Lift the stone block and put it down in the hole. Then it is floor.',
  mason: 'One block holds the heavy plate. Carry the other one into the laser to stop it.',
  scales: 'Fill the hole with the first block. Then fetch the second one and put it on the heavy plate.',
  pillars: 'Every Stomp lifts the sunken pillars and sinks the raised ones. Stand between them when you do it.',
  colonnade: 'Ask stomps, Nova takes one step past a pillar, Ask stomps again.',
  twinspires: 'The Thread cannot pass a raised pillar. Light one crystal, Stomp, and then the other.',
  tether: 'Ask walks through the teal veil. Then Reel pulls Nova straight across.',
  lifeline: 'The lever shuts Nova in. Ask can Reel her out through the glass.',
  angler: 'Each of you takes your own way. Nova opens Ask’s door, and Ask reels her across the pit.',
  breach: 'Stand right in front of a cracked wall and Smash it.',
  quarry: 'The laser must reach the receiver. Smash the cracked walls that are in its way.',
  tunnel: 'Smash your way to the other side of the crystal, and hold the Thread through it.',
  sprint: 'Dash carries Ask four tiles, straight across the pit. The lever opens the way for Nova.',
  gauntlet: 'Dash lands on the farthest tile it can reach. Go from island to island.',
  spikerun: 'These spikes never sink on their own. Dash over them and pull the lever.',
  relay: 'Each of you has a lane and an obstacle made for your power. The lever at the end of one lane opens the other.',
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
