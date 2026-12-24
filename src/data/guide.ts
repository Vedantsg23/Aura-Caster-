/** How to make every sign and combo: short steps, how long to hold, and what usually goes wrong. */
import { COMBOS, POWERS } from './presets';

export interface SignGuide {
  steps: string[];
  mistakes: string[];
}

export const SIGN_GUIDE: Record<string, SignGuide> = {
  eclipse: {
    steps: ['Raise your index and middle fingers.', 'Cross the middle finger over the front of the index finger.', 'Fold the ring and little fingers. Keep the hand upright.'],
    mistakes: ['Fingers only touching side by side. The tips must swap places.', 'Hand tipped over. Sideways turns this into Katon.'],
  },
  bell: {
    steps: ['Reach out with your thumb and middle finger.', 'Press their tips together, as if you were about to snap.', 'Let the other fingers rest where they like.'],
    mistakes: ['A gap between thumb and middle finger. They need to touch.', 'Middle finger curled into the palm. Reach out, or it reads as a fist.'],
  },
  inkbreak: {
    steps: ['Close all four fingers into your palm, thumb across the front.', 'Point your knuckles at the ceiling.', 'Keep the other hand out of view.'],
    mistakes: ['Thumb sticking up. That is Iron Guard.', 'Fist tipped sideways. That is Gum-Gum Pistol.', 'Both fists showing. That is Super Saiyan Aura.'],
  },
  stag: {
    steps: ['Raise your index and little fingers as high as they go.', 'Fold the two middle fingers down.', 'Hold them with your thumb.'],
    mistakes: ['Thumb stretched out to the side. Tuck it in.', 'Middle fingers half open. Press them right down.'],
  },
  lantern: {
    steps: ['Stretch your thumb out to one side.', 'Stretch your little finger out to the other.', 'Fold the three fingers between them.'],
    mistakes: ['Thumb close to the hand. Reach away from the palm.', 'Little finger curled. Straighten it fully.'],
  },
  cranes: {
    steps: ['Face your open palm to the camera.', 'Spread your fingers a little.', 'Keep the hand below the top of your head.'],
    mistakes: ['Hand too high. Above your head it becomes the Spirit Bomb.', 'Fingers curled in like claws. It still works, but takes longer to lock.'],
  },
  needle: {
    steps: ['Raise your index and middle fingers.', 'Hold them apart like a peace sign, or pressed together.', 'Fold the other fingers under your thumb.'],
    mistakes: ['Fingers crossing each other. That is Infinite Void.', 'Ring finger creeping up. Three fingers is Triple Kite.'],
  },
  river: {
    steps: ['Bring both hands together at chest height, wrists close.', 'Curve them as if you were holding a ball, and wait for the charge.', 'Push your hands apart to fire the beam.'],
    mistakes: ['One hand hidden behind the other. Turn a little so both can be seen.', 'Hands too far apart while charging. Bring the wrists closer.', 'Moving away too early. Wait until the sign locks.'],
  },
  spire: {
    steps: ['Point your index finger straight up.', 'Fold the other three fingers.', 'Lay your thumb across them.'],
    mistakes: ['Thumb sticking out. That is Rivet Shot.', 'Pointing at the camera. Point at the ceiling so the finger looks long.'],
  },
  kites: {
    steps: ['Raise your index, middle and ring fingers.', 'Spread them a little.', 'Hold your little finger down with your thumb.'],
    mistakes: ['Little finger popping up. Pin it with the thumb.', 'Ring finger bent. Straighten all three.'],
  },
  koi: {
    steps: ['Cross your middle finger over your index finger.', 'Fold the other fingers.', 'Tip the whole hand sideways, so the fingers point left or right.'],
    mistakes: ['Hand still upright. That is Infinite Void.', 'Fingers uncrossing as the hand turns. Cross first, then turn.'],
  },
  hammer: {
    steps: ['Open your palm to the camera.', 'Lift it higher than the top of your head.', 'Keep it there while the bomb gathers.'],
    mistakes: ['Hand leaving the top of the picture. Lean back a little.', 'Letting go early. This one needs a longer hold.'],
  },
  furnace: {
    steps: ['Close both hands into fists.', 'Hold them up in front of your shoulders.', 'Leave some space between them.'],
    mistakes: ['Fists touching. Move them apart.', 'One fist out of view. Both have to be in the picture.'],
  },
  rivets: {
    steps: ['Point your index finger up, or slightly to one side.', 'Stick your thumb straight out, so the two make an L.', 'Fold the other three fingers.'],
    mistakes: ['Thumb resting on the hand. That is Wind Spire.', 'Pointing straight at the camera. Turn the hand so the L shows.'],
  },
  guard: {
    steps: ['Make a fist.', 'Raise your thumb straight up.', 'Turn the folded fingers to the camera.'],
    mistakes: ['Thumb lying on the fist. Lift it clear.', 'Hand tilted right over. Keep the thumb pointing up.'],
  },
  pistol: {
    steps: ['Make a fist with your thumb folded over your fingers.', 'Turn it so your knuckles point left or right.', 'Hold it there. Your arm shoots out the way the fist points.'],
    mistakes: ['Fist standing upright. That is Black Flash.', 'Punching straight at the camera. Punch across the picture instead.', 'Thumb sticking up. That is Iron Guard.'],
  },
};

/** One piece of advice for each combo, about the change that is hardest to make. */
const COMBO_TIPS: Record<string, string> = {
  'u-night': 'From the fist, let the thumb find the middle finger while the index goes up.',
  'u-paper': 'Pull the thumb and little finger in first, then cross the other two.',
  'u-hunt': 'Close the hand and open it again. The horns come back in the same place.',
  'u-tide': 'Trade the index finger for the thumb. The little finger never moves.',
  'u-toll': 'Swing between pinch and horns. The index finger stays up all the way through.',
  'u-inktide': 'Start closed, reach out wide, then bring the thumb in to pinch.',
  'u-moonfall': 'Hold the crossed fingers, then simply close your hand.',
  'u-screens': 'Out, closed, out. Fold everything for the fist in the middle.',
  'u-cyclone': 'Fold two fingers and the thumb, then open the hand again.',
  'u-festival': 'Three fingers, then one, then the whole hand.',
  'u-loom': 'Just drop your middle finger. This is the quickest chain in the game.',
  'u-typhoon': 'One, three, one. Keep the index finger up throughout.',
  'u-wave': 'Hold the palm first, then bring the second hand in to meet it.',
  'u-comet': 'Lower the ring finger and you are there.',
  'u-stars': 'Two fingers, three fingers, then both hands. Keep the spare hand ready near your chest.',
  'u-feathers': 'One finger, the whole hand, then two fingers.',
  'u-molten': 'Open both fists as you bring them together.',
  'u-ascend': 'Cross, tip, then bring in the other hand and cup.',
  'u-anvils': 'Fold the index finger to go from the L to thumbs up, then lift an open hand high.',
  'u-gears': 'Bring the hand down from above your head and make an L.',
  'u-fortress': 'Fold the thumb in and raise the second fist beside it.',
  'u-serpent': 'Both fists, one crossed hand on its side, both fists again. Hide the spare hand in the middle.',
  'u-eruption': 'Uncross as you lift, so the palm is open by the time it is over your head.',
  'u-fireworks': 'L, crossed and tipped, L. A small turn of the wrist does most of it.',
  'u-colossus': 'High palm, thumbs up, two fists. Give the first sign its full hold.',
  'u-gatling': 'Keep the fist closed the whole time. Sideways, upright, sideways.',
  'u-bazooka': 'Punch sideways, then bring the second fist up beside the first.',
  'u-redhawk': 'Keep the hand on its side and close it into a fist.',
  'u-daynight': 'Keep the fingers crossed and turn your wrist. That is the whole combo.',
  'u-antlers': 'Drop the little finger from the horns, then lift an open hand high.',
  'u-dragon': 'Thumb and little finger, then the three between them, then cross and tip.',
  'u-migration': 'Close the open hand, then raise two fingers and cross them.',
};

export const holdLine = (id: string) => {
  if (id === 'river') return 'Hold the ball for about half a second, then push.';
  return (POWERS.find((p) => p.id === id)?.chargeMs ?? 0) >= 800 ? 'Hold for a full second.' : 'Hold for about half a second.';
};
export const comboTip = (id: string) => COMBO_TIPS[id] ?? '';
export const CHAIN_LINE = 'Lock a sign, let go, and start the next one within four seconds.';
/** Listed combos that use a sign, for jumping from one to the other. */
export const combosWith = (id: string) => COMBOS.filter((c) => !c.secret && c.sequence.includes(id));
