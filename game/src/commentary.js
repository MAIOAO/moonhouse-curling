// Broadcast commentary ticker.
//
// Lines react to what actually happened — the call, the outcome, the
// scoreboard — and rotate so the same event never reads the same way
// twice in a row. Pure and deterministic given the event sequence, which
// keeps staged screenshots stable.

const LINES = {
  welcome: [
    'Welcome to the Moonhouse — floodlights on, ice keen, crowd in good voice.',
    'A hush over the sheet. Somebody is about to ruin a perfectly good guard.',
  ],
  championship: [
    'Championship night at the Moonhouse. Three rivals stand between you and the trophy.',
    'The bracket is set. Win three, lift the cup — simple to say.',
  ],
  iceFast: ['Word from the ice crew: fast sheet tonight, stones will run long.'],
  iceHeavy: ['Heavy ice reported — expect late curl and short draws.'],
  iceTrue: ['True ice this end. Called weights should run honest.'],
  drawMade: [
    'Drawn in sweetly. The skip barely had to raise a voice.',
    'That is a textbook draw — weight, line, and a little swagger.',
    'In the house and sitting pretty.',
  ],
  button: [
    'ON THE BUTTON! The crowd is on its feet!',
    'Dead centre. You could balance the trophy on that one.',
  ],
  takeout: [
    'TAKE-OUT! Stone gone, house rearranged, point made.',
    'Crunch. That rival stone is history.',
    'Hit and stay — exactly as called.',
  ],
  double: [
    'DOUBLE TAKE-OUT! Two stones cleared in one delivery!',
    'Both of them! The gallery cannot believe it.',
  ],
  guard: [
    'Guard is up. Somebody has to go around that now.',
    'A sentry posted in front of the house.',
  ],
  freeze: [
    'Frozen right onto it — there is no daylight between those stones.',
    'A delicate freeze. Try taking that out without moving both.',
  ],
  raise: [
    'Raised into the house! The guard becomes the shot stone.',
    'Promoted from sentry to scorer. Lovely touch.',
  ],
  hogged: ['Short of the hog line… the stone is removed. Painful.'],
  through: ['Through the house — too much weight on that one.'],
  rivalGood: [
    'The rival answers. This end is far from settled.',
    'A reply in kind from across the sheet.',
  ],
  rivalMiss: ['The rival slides through — an opening, if you want it.'],
  endScore: ['End scored. The hammer changes hands and so does the mood.'],
  blank: ['Blank end. Nobody blinked, hammer stays put.'],
  lastStone: ['Last stone of the end — everything rides on this delivery.'],
  trophy: ['CHAMPIONS OF THE MOONHOUSE! The trophy is lifted under the floodlights!'],
  eliminated: ['The championship run ends here. The crowd applauds them off anyway.'],
};

let cursor = 0;

export function commentaryFor(event, detail = '') {
  const pool = LINES[event] || LINES.welcome;
  cursor += 1;
  const line = pool[cursor % pool.length];
  return detail ? `${line} ${detail}` : line;
}

export function resetCommentary() {
  cursor = 0;
}
