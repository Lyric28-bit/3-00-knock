// Values the handoff left open. Everything it did give is in config.js.
export const TUNE = {
  lattice: { size: 16, reach: 11, hedgeChance: 0.27 },
  traps: { bogRadius: 3.5, bogLight: 0.6, snareRadius: 0.75 },
  piano: { chance: 0.12, value: 2, split: 3.6 },
  flare: { burns: 260, hits: 3.2, throwMin: 3, throwMax: 17 },
  flareGun: { shots: 3, range: 40, aim: 0.14, fleeSeconds: 40 },
  signs: 16,
  scare: { every: [45, 75], threatShare: 1 / 3, jumpsPerNight: 3, jumpEvery: [80, 170], doorJump: 0.16 },
  // The Listener: how long it stands and listens before it comes, how close it sniffs, how often it only pretends to go.
  hunt: { hark: [1.05, 0.55], sniffFor: 3.2, sniffAt: 2.8, lurkChance: 0.55, lurkFor: 14 },
  guestVoice: { every: [28, 55] },
  door: { closesAfter: 5 },
  // The decision at the door, from 1:00 on. See PROGRESS.md.
  knock: { from: 1, decide: 12, unanswered: 25, answerGap: [0.5, 1.3], guestVisits: [70, 120], nearHome: 45 },
  haul: { opens: 2, value: 280, nightsNeeded: 3 },
  // What goes in the bag. `big` things take two spaces and are worth more for it. `odd` ones misbehave (src/sim/bag.js),
  // and are worth more for that. Times in seconds, noise in metres.
  bag: {
    walk: 0.6, giveReach: 2.8,
    big: ['candlestick', 'china dog', 'snow globe', 'china vase'],
    odd: { 'alarm clock': 'clock', 'china vase': 'vase', 'porcelain doll': 'doll', 'black rock': 'rock', 'warm egg': 'egg' },
    prized: ['china vase', 'black rock', 'snow globe', 'china dog', 'candlestick', 'porcelain doll', 'alarm clock'], humble: 'warm egg',      // who gets the better values, best first
    clock: { every: [45, 100], fast: 9, rings: 12, noise: 34 },
    vase: { run: 1.7, noise: 18, left: 0.05 },
    doll: { every: [22, 50], stare: 3.5, noise: 16, near: 30 },
    rock: { fills: 34, settles: 2.5, dark: 3.6 },
    egg: { ripe: 200, best: 4.5, cracks: 0.62, noise: [5, 14], hatch: 40 }
  },
  siege: { deadline: 34, weakDeadline: 20, fenceBonus: 10, steelHold: 0.5 },
  power: { cutAtKnock: 45, switchSeconds: 1 },
  fence: { radius: 12, slow: 0.5 },
  hearing: 45,       // how far a sound event is sent
  sight: 45,         // how far people and bodies are sent, on top of fog
  reconnect: 60,
  sunriseSeconds: 20,
  dog: { barks: 0.8, nothingEvery: [70, 160] },
  panicSeconds: 60,
  beaconColours: ['#ffb347', '#ff5a4a', '#5fd38a', '#6fa8ff', '#d98cff']
};
export const COATS = ['#c9a227', '#a63a2b', '#3f7a4f', '#3d6a94'];
export const COAT_NAMES = ['yellow', 'red', 'green', 'blue'];
export const SYSTEMS = ['beacon', 'radio', 'map', 'cameras', 'fence'];
export const UPGRADES = [
  { k: 'generator', name: 'Bigger generator', text: 'One more thing can be switched on at once.', levels: 2 },
  { k: 'beacon', name: 'Coloured beacon', text: 'Pick its colour each evening. Then you know which light is yours.' },
  { k: 'peephole', name: 'Peephole', text: 'See who is at the door.' },
  { k: 'steelDoor', name: 'Steel door', text: 'Holds twice as well when something wants in.' },
  { k: 'dog', name: 'Guard dog', text: 'Knows what is not a person. Usually.' },
  { k: 'panicRoom', name: 'Panic room', text: 'Nothing gets in for a minute. Once a night.' },
  { k: 'torch', name: 'Better torch', text: 'Reaches further. You can be seen from further, too.' },
  { k: 'rope', name: 'Rope', text: 'Clip yourself to somebody.' },
  { k: 'flareGun', name: 'Flare gun', text: 'Three shots a night. Drives anything off. One to share.' },
  { k: 'wedge', name: 'Door wedge', text: 'A wedged door cannot slam. One each.' },
  { k: 'crowbar', name: 'Crowbar', text: 'Locked doors and blocked ways, in two seconds.' },
  { k: 'mirror', name: 'Hand mirror', text: 'Shows a face as it really is. One to share.' },
  { k: 'decoy', name: 'Wind-up decoy', text: 'Walks off talking in your voice. One to share.' }
];
export const PERKS = {
  nightEyes: { name: 'Night eyes', good: 'You see further into fog.', bad: 'Bright light blinds you for a moment.' },
  lightFeet: { name: 'Light feet', good: 'Your footsteps carry half as far.', bad: 'You carry one thing less.' },
  packMule: { name: 'Pack mule', good: 'You carry twice as much.', bad: 'You breathe loudly under the load.' },
  gutFeeling: { name: 'Gut feeling', good: 'Your heart pounds when it is close.', bad: 'One time in five, it is nerves.' },
  badLiar: { name: 'Bad liar', good: 'Copies of your voice come out wrong.', bad: 'You sound bad on the radio.' },
  quickHands: { name: 'Quick hands', good: 'You get out of traps in half the time.', bad: 'You never notice them first.' }
};
export const TRICKS = [
  { k: 'knock', name: 'Knock, or snap a branch' }, { k: 'flicker', name: 'Flicker a torch' },
  { k: 'clip', name: 'Speak in a stolen voice' }, { k: 'sign', name: 'Turn a signpost, or move a flare' },
  { k: 'slam', name: 'Slam a door, or spring a trap' }, { k: 'dot', name: 'Put a false dot on the map' },
  { k: 'beacon', name: 'Put out the beacon' }, { k: 'call', name: 'Call the nearest monster here' },
  { k: 'wear', name: 'Wear yourself' }
];
