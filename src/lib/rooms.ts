// Room artwork: each room is a list of paintable regions in a 1200 x 800 scene,
// drawn back-to-front like a simple one-point-perspective dollhouse room.
import type { Region, RoomDef, RoomId } from '../types';

export const ROOM_W = 1200;
export const ROOM_H = 800;

const WHITE = '#ffffff';
const WALL_SIDE = '#f8f7fb';
const FLOOR = '#fcfaf6';
const GLASS = '#eaf5ff';

const rect = (x: number, y: number, w: number, h: number) => `M${x} ${y} H${x + w} V${y + h} H${x} Z`;
const roundRect = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} ` +
  `H${x + r} Q${x} ${y + h} ${x} ${y + h - r} V${y + r} Q${x} ${y} ${x + r} ${y} Z`;
const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy} A${r} ${r} 0 1 0 ${cx + r} ${cy} A${r} ${r} 0 1 0 ${cx - r} ${cy} Z`;

/** Ceiling, walls and floor shared by every room. */
function shell(): Region[] {
  return [
    { id: 'ceiling', label: 'Ceiling', d: 'M0 0 H1200 L960 140 H240 Z', base: WHITE },
    { id: 'left-wall', label: 'Left wall', d: 'M0 0 L240 140 V590 L0 800 Z', base: WALL_SIDE },
    { id: 'right-wall', label: 'Right wall', d: 'M1200 0 V800 L960 590 V140 Z', base: WALL_SIDE },
    { id: 'back-wall', label: 'Back wall', d: rect(240, 140, 720, 450), base: WHITE },
    {
      id: 'floor',
      label: 'Floor',
      d: 'M240 590 H960 L1200 800 H0 Z',
      base: FLOOR,
    },
  ];
}

/** A door drawn in perspective on the left or right side wall. */
function door(side: 'left' | 'right'): Region {
  const m = (x: number) => (side === 'left' ? x : 1200 - x);
  return {
    id: 'door',
    label: 'Door',
    d: `M${m(60)} 235 L${m(190)} 257 L${m(190)} 634 L${m(60)} 747 Z`,
    base: WHITE,
    details:
      `M${m(80)} 270 L${m(172)} 286 L${m(172)} 420 L${m(80)} 420 Z ` +
      `M${m(80)} 460 L${m(172)} 460 L${m(172)} 625 L${m(80)} 705 Z ` +
      circle(m(176), 445, 7),
  };
}

/** A window: glass first, then the frame (a ring) on top. */
function windowParts(x: number, y: number, w: number, h: number, bars = true): Region[] {
  const t = 16;
  const ix = x + t;
  const iy = y + t;
  const iw = w - t * 2;
  const ih = h - t * 2;
  return [
    {
      id: 'window-glass',
      label: 'Window glass',
      d: rect(ix, iy, iw, ih),
      base: GLASS,
      details: bars ? `M${x + w / 2} ${iy} V${iy + ih} M${ix} ${y + h / 2} H${ix + iw}` : undefined,
    },
    {
      id: 'window-frame',
      label: 'Window frame',
      d: `${rect(x, y, w, h)} ${rect(ix, iy, iw, ih)} M${x - 12} ${y + h} H${x + w + 12} V${y + h + 14} H${x - 12} Z`,
      base: WHITE,
      evenOdd: true,
    },
  ];
}

function pendantLamp(cx: number): Region {
  return {
    id: 'ceiling-lamp',
    label: 'Ceiling lamp',
    d: `M${cx - 22} 110 H${cx + 22} L${cx + 48} 160 Q${cx} 172 ${cx - 48} 160 Z`,
    base: WHITE,
    details: `M${cx} 40 V110`,
  };
}

const bedroom: RoomDef = {
  id: 'bedroom',
  name: 'Bedroom',
  regions: [
    ...shell(),
    door('left'),
    ...windowParts(290, 200, 180, 170),
    {
      id: 'curtain-left',
      label: 'Left curtain',
      d: 'M262 184 H310 Q300 260 318 330 Q300 370 312 410 H256 Q272 300 262 184 Z',
      base: WHITE,
      details: 'M278 200 Q272 300 276 400 M294 200 Q290 300 298 400',
    },
    {
      id: 'curtain-right',
      label: 'Right curtain',
      d: 'M498 184 H450 Q460 260 442 330 Q460 370 448 410 H504 Q488 300 498 184 Z',
      base: WHITE,
      details: 'M482 200 Q488 300 484 400 M466 200 Q470 300 462 400',
    },
    {
      id: 'shelf',
      label: 'Shelf',
      d: 'M640 250 H880 V266 H640 Z M660 266 L672 266 L666 290 Z M848 266 L860 266 L854 290 Z',
      base: WHITE,
    },
    {
      id: 'headboard',
      label: 'Headboard',
      d: 'M560 652 V390 Q560 350 592 350 Q622 350 622 390 V652 Z',
      base: WHITE,
      details: circle(591, 385, 9),
    },
    {
      id: 'footboard',
      label: 'Footboard',
      d: 'M898 652 V480 Q898 456 918 456 Q938 456 938 480 V652 Z',
      base: WHITE,
    },
    {
      id: 'bed-frame',
      label: 'Bed frame',
      d: 'M612 540 H908 V612 H612 Z M630 612 H650 V650 H630 Z M868 612 H888 V650 H868 Z',
      base: WHITE,
    },
    {
      id: 'mattress',
      label: 'Mattress',
      d: roundRect(612, 498, 296, 46, 12),
      base: WHITE,
    },
    {
      id: 'pillow',
      label: 'Pillow',
      d: 'M628 470 Q660 452 702 466 Q712 488 702 506 Q660 516 628 504 Q618 488 628 470 Z',
      base: WHITE,
    },
    {
      id: 'blanket',
      label: 'Blanket',
      d: 'M716 488 Q810 476 912 488 L912 586 Q880 600 850 586 Q820 600 790 586 Q760 600 730 586 Q716 560 716 488 Z',
      base: WHITE,
      details: 'M716 512 Q810 500 912 512',
    },
    {
      id: 'nightstand',
      label: 'Bedside table',
      d: 'M452 534 H548 V640 H452 Z M460 640 H474 V656 H460 Z M526 640 H540 V656 H526 Z',
      base: WHITE,
      details: `M460 586 H540 ${circle(500, 562, 5)} ${circle(500, 614, 5)}`,
    },
    pendantLamp(600),
  ],
};

const living: RoomDef = {
  id: 'living',
  name: 'Living Room',
  regions: [
    ...shell(),
    door('right'),
    ...windowParts(450, 185, 300, 190),
    {
      id: 'bookshelf',
      label: 'Bookshelf',
      d: rect(258, 250, 112, 400),
      base: WHITE,
      details: 'M268 260 H360 V640 H268 Z M268 350 H360 M268 450 H360 M268 550 H360',
    },
    {
      id: 'books',
      label: 'Books',
      d:
        'M274 300 H288 V350 H274 Z M290 308 H302 V350 H290 Z M304 296 H320 V350 H304 Z ' +
        'M282 404 H296 V450 H282 Z M298 398 H314 V450 H298 Z M330 410 L344 404 L356 448 L342 452 Z ' +
        'M276 506 H292 V550 H276 Z M294 500 H306 V550 H294 Z M310 510 H326 V550 H310 Z',
      base: WHITE,
    },
    {
      id: 'sofa-back',
      label: 'Sofa back',
      d: 'M410 560 V470 Q410 430 450 430 H750 Q790 430 790 470 V560 Z',
      base: WHITE,
      details: 'M600 440 V540',
    },
    {
      id: 'sofa-cushions',
      label: 'Sofa cushions',
      d: roundRect(420, 528, 360, 52, 14),
      base: WHITE,
      details: 'M600 532 V576',
    },
    {
      id: 'sofa-base',
      label: 'Sofa base',
      d: 'M400 578 H800 V632 H400 Z M418 632 H438 V650 H418 Z M762 632 H782 V650 H762 Z',
      base: WHITE,
    },
    {
      id: 'sofa-arm-left',
      label: 'Sofa arm',
      d: 'M372 632 V510 Q372 480 400 480 Q428 480 428 510 V632 Z',
      base: WHITE,
    },
    {
      id: 'sofa-arm-right',
      label: 'Sofa arm',
      d: 'M772 632 V510 Q772 480 800 480 Q828 480 828 510 V632 Z',
      base: WHITE,
    },
    {
      id: 'coffee-table',
      label: 'Coffee table',
      d: 'M470 686 H730 V706 H470 Z M490 706 H506 V770 H490 Z M694 706 H710 V770 H694 Z M506 730 H694 V740 H506 Z',
      base: WHITE,
    },
    {
      id: 'ceiling-lamp',
      label: 'Ceiling lamp',
      d: 'M560 104 Q600 70 640 104 Q640 122 600 124 Q560 122 560 104 Z',
      base: WHITE,
      details: 'M600 30 V82',
    },
  ],
};

const kitchen: RoomDef = {
  id: 'kitchen',
  name: 'Kitchen',
  regions: [
    ...shell(),
    door('left'),
    ...windowParts(525, 180, 150, 160),
    {
      id: 'fridge',
      label: 'Fridge',
      d: roundRect(252, 210, 108, 440, 14),
      base: WHITE,
      details: 'M252 360 H360 M342 250 V320 M342 390 V470',
    },
    {
      id: 'cupboard-left',
      label: 'Top cupboard',
      d: rect(380, 170, 120, 150),
      base: WHITE,
      details: 'M440 170 V320 M428 280 V300 M452 280 V300',
    },
    {
      id: 'cupboard-right',
      label: 'Top cupboard',
      d: rect(700, 170, 240, 150),
      base: WHITE,
      details: 'M780 170 V320 M860 170 V320 M768 280 V300 M792 280 V300 M872 280 V300',
    },
    {
      id: 'cabinets',
      label: 'Cupboards',
      d: rect(376, 482, 568, 158),
      base: WHITE,
      details: 'M520 482 V640 M660 482 V640 M504 540 V570 M536 540 V570 M644 540 V570 M676 540 V570',
    },
    {
      id: 'oven',
      label: 'Oven',
      d: roundRect(784, 496, 144, 132, 8),
      base: WHITE,
      details: `${roundRect(802, 534, 108, 78, 8)} M806 516 H906`,
    },
    {
      id: 'counter',
      label: 'Worktop',
      d: rect(368, 458, 584, 26),
      base: WHITE,
      details: 'M610 458 V420 Q610 404 626 404 H640 V418',
    },
    {
      id: 'table',
      label: 'Table',
      d: 'M480 662 H740 V682 H480 Z M500 682 H516 V786 H500 Z M704 682 H720 V786 H704 Z',
      base: WHITE,
    },
    {
      id: 'chair-left',
      label: 'Chair',
      d: 'M396 590 H412 V786 H396 Z M412 700 H468 V716 H412 Z M452 716 H466 V786 H452 Z',
      base: WHITE,
    },
    {
      id: 'chair-right',
      label: 'Chair',
      d: 'M788 590 H804 V786 H788 Z M732 700 H788 V716 H732 Z M734 716 H748 V786 H734 Z',
      base: WHITE,
    },
    {
      id: 'fruit-bowl',
      label: 'Fruit bowl',
      d: 'M576 640 H644 Q640 662 610 662 Q580 662 576 640 Z',
      base: WHITE,
    },
    {
      id: 'fruit',
      label: 'Fruit',
      d: `${circle(596, 628, 13)} ${circle(622, 626, 14)} ${circle(610, 614, 11)}`,
      base: WHITE,
    },
    pendantLamp(600),
  ],
};

export const ROOMS: Record<RoomId, RoomDef> = { bedroom, living, kitchen };
export const ROOM_ORDER: RoomId[] = ['bedroom', 'living', 'kitchen'];
