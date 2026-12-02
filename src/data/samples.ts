import { categoryDef } from '../model/categories';
import type { GenTexture, Option } from '../model/types';

/** Things to try before you have found a real product. They are always in Build, never in the catalog, and have no price. */

const sample = (category: string, name: string, swatch: string, more: Partial<Option> = {}): Option => ({
  id: `sample-${category}-${name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  category, name, swatch, store: 'Sample', sample: true, price: 0, unit: categoryDef(category).unit, qty: 1, status: 'considering', priceAsOf: '', ...more,
});

const gen = (kind: GenTexture['kind'], widthIn: number, featureIn: number, ...colors: string[]): GenTexture => ({ kind, colors, widthIn, featureIn, seed: 3 });
const floor = (name: string, g: GenTexture, sizeIn?: { w: number; h: number }) => sample('Floor', name, g.colors[0], { gen: g, sizeIn, qty: 'floorBoxes', ...(g.kind === 'checker' ? { checker: true } : {}) });
const tile = (name: string, g: GenTexture | undefined, swatch: string, w: number, h: number) => sample('Wall tile', name, swatch, { gen: g, sizeIn: { w, h }, qty: 'coverage' });
const paper = (name: string, g: GenTexture) => sample('Accent wallpaper', name, g.colors[0], { gen: g, qty: 'coverage' });
const sized = (category: string, name: string, swatch: string, w: number, d: number, h: number, more: Partial<Option> = {}) => sample(category, name, swatch, { sizeIn: { w, h }, depthIn: d, ...more });

const WALNUT = 'hsl(24, 38%, 30%)', TEAK = 'hsl(27, 48%, 43%)', OAK = 'hsl(35, 45%, 64%)', WHITE = 'hsl(45, 20%, 94%)', BLACK = 'hsl(220, 6%, 15%)', STEEL = 'hsl(205, 5%, 72%)', BRASS = 'hsl(41, 52%, 56%)';
const wood = (base: string, dark: string) => gen('wood', 24, 8, base, dark);
const walnut = { gen: wood(WALNUT, 'hsl(20, 42%, 19%)') }, teak = { gen: wood(TEAK, 'hsl(23, 48%, 30%)') }, oak = { gen: wood(OAK, 'hsl(31, 40%, 50%)') };

export const SAMPLES: Option[] = [
  floor('White oak planks', gen('wood', 35, 7, 'hsl(36, 38%, 70%)', 'hsl(30, 32%, 52%)'), undefined),
  floor('Walnut planks', gen('wood', 30, 5, 'hsl(24, 36%, 34%)', 'hsl(19, 40%, 20%)')),
  floor('Cork', gen('terrazzo', 12, 0.35, 'hsl(31, 47%, 56%)', 'hsl(27, 45%, 44%)', 'hsl(35, 52%, 66%)', 'hsl(24, 42%, 36%)'), { w: 12, h: 12 }),
  floor('White terrazzo', gen('terrazzo', 48, 0.9, 'hsl(42, 24%, 91%)', 'hsl(28, 30%, 64%)', 'hsl(150, 9%, 58%)', 'hsl(40, 8%, 40%)')),
  floor('Green terrazzo', gen('terrazzo', 48, 0.9, 'hsl(155, 20%, 68%)', 'hsl(48, 34%, 88%)', 'hsl(160, 28%, 38%)', 'hsl(22, 46%, 56%)')),
  floor('Marble tile', gen('marble', 48, 16, 'hsl(40, 10%, 93%)', 'hsl(220, 5%, 62%)'), { w: 12, h: 12 }),
  floor('Black and white checker', gen('checker', 24, 12, 'hsl(200, 5%, 18%)', 'hsl(44, 24%, 92%)'), { w: 24, h: 24 }),
  floor('Terra cotta', gen('plaster', 36, 8, 'hsl(17, 48%, 52%)', 'hsl(13, 46%, 40%)'), { w: 12, h: 12 }),
  floor('Slate', gen('limestone', 48, 8, 'hsl(205, 8%, 40%)', 'hsl(205, 12%, 28%)'), { w: 24, h: 12 }),
  floor('Oatmeal carpet', gen('carpet', 10, 0.18, 'hsl(38, 24%, 77%)', 'hsl(34, 20%, 64%)')),
  floor('Moss carpet', gen('carpet', 10, 0.18, 'hsl(78, 22%, 46%)', 'hsl(82, 24%, 34%)')),
  floor('Rust carpet', gen('carpet', 10, 0.18, 'hsl(19, 52%, 50%)', 'hsl(15, 52%, 38%)')),

  ...([
    ['Soft white', 'hsl(44, 34%, 94%)'], ['Warm gray', 'hsl(36, 8%, 76%)'], ['Sage', 'hsl(108, 13%, 66%)'], ['Seafoam', 'hsl(160, 30%, 76%)'], ['Teal', 'hsl(184, 38%, 34%)'], ['Deep green', 'hsl(156, 28%, 24%)'],
    ['Mustard', 'hsl(42, 66%, 57%)'], ['Burnt orange', 'hsl(18, 62%, 50%)'], ['Blush', 'hsl(12, 46%, 82%)'], ['Sky', 'hsl(203, 40%, 76%)'], ['Navy', 'hsl(214, 40%, 26%)'], ['Charcoal', 'hsl(210, 6%, 26%)'],
  ] as const).map(([n, c]) => sample('Wall paint', n, c, { qty: 'coverage', sqFtPerUnit: 350 })),

  paper('Palm leaves', gen('palm', 24, 12, 'hsl(48, 34%, 92%)', 'hsl(156, 34%, 36%)', 'hsl(150, 24%, 54%)', 'hsl(92, 26%, 60%)')),
  paper('Night palm', gen('palm', 24, 12, 'hsl(190, 30%, 18%)', 'hsl(164, 32%, 34%)', 'hsl(44, 46%, 58%)', 'hsl(174, 26%, 26%)')),
  paper('Grasscloth', gen('grasscloth', 18, 0.22, 'hsl(44, 36%, 78%)', 'hsl(38, 30%, 60%)')),
  paper('Blue grasscloth', gen('grasscloth', 18, 0.22, 'hsl(205, 28%, 50%)', 'hsl(208, 34%, 32%)')),
  paper('Diamonds', gen('diamond', 10, 10, 'hsl(172, 22%, 82%)', 'hsl(40, 52%, 60%)')),
  paper('Walnut paneling', gen('wood', 24, 6, 'hsl(24, 40%, 36%)', 'hsl(19, 44%, 20%)')),

  tile('White subway tile', undefined, 'hsl(45, 16%, 96%)', 6, 3),
  tile('Aqua square tile', undefined, 'hsl(178, 36%, 70%)', 4, 4),
  tile('Pink square tile', undefined, 'hsl(6, 50%, 82%)', 4, 4),
  tile('Green subway tile', gen('plaster', 24, 5, 'hsl(160, 32%, 36%)', 'hsl(164, 38%, 26%)'), 'hsl(160, 32%, 36%)', 8, 2.5),
  tile('Marble slab', gen('marble', 60, 20, 'hsl(40, 10%, 95%)', 'hsl(220, 6%, 64%)'), 'hsl(40, 10%, 95%)', 24, 24),

  sample('Baseboard & trim', 'White, 4 in.', 'hsl(45, 18%, 96%)', { sizeIn: { w: 96, h: 4 } }), sample('Baseboard & trim', 'Walnut, 3 in.', WALNUT, { sizeIn: { w: 96, h: 3 } }), sample('Baseboard & trim', 'Black, 5 in.', BLACK, { sizeIn: { w: 96, h: 5 } }),

  sized('Sofa', 'Teal sofa', 'hsl(184, 34%, 36%)', 84, 34, 31), sized('Sofa', 'Oatmeal sofa', 'hsl(38, 24%, 78%)', 90, 36, 32), sized('Sofa', 'Rust loveseat', 'hsl(18, 54%, 46%)', 62, 34, 31), sized('Sofa', 'Leather sofa', 'hsl(24, 46%, 36%)', 84, 36, 31),
  sized('Armchair', 'Mustard armchair', 'hsl(42, 62%, 52%)', 30, 31, 32), sized('Armchair', 'Green armchair', 'hsl(150, 26%, 34%)', 30, 31, 32), sized('Armchair', 'Cream armchair', 'hsl(40, 30%, 86%)', 32, 33, 31),
  sized('Coffee table', 'Walnut coffee table', WALNUT, 48, 22, 16, walnut), sized('Coffee table', 'Oak coffee table', OAK, 42, 24, 16, oak), sized('Coffee table', 'Side table', WALNUT, 20, 18, 22, walnut),
  sized('Dining table', 'Walnut dining table', WALNUT, 66, 36, 29.5, walnut), sized('Dining table', 'White dining table', WHITE, 60, 34, 29.5), sized('Dining table', 'Small oak table', OAK, 36, 30, 29.5, oak),
  sized('Chair', 'Walnut chair', WALNUT, 19, 20, 31, walnut), sized('Chair', 'Oak chair', OAK, 19, 20, 31, oak), sized('Chair', 'Counter stool', TEAK, 17, 17, 34, teak),
  sized('Bed', 'Queen bed', WALNUT, 64, 84, 38, walnut), sized('Bed', 'King bed', OAK, 80, 84, 40, oak), sized('Bed', 'Twin bed', WHITE, 42, 79, 36),
  sized('Nightstand', 'Walnut nightstand', WALNUT, 20, 15, 23, walnut), sized('Nightstand', 'White nightstand', WHITE, 18, 15, 24),
  sized('Dresser', 'Walnut dresser', WALNUT, 60, 18, 32, walnut), sized('Dresser', 'Teak credenza', TEAK, 72, 18, 28, teak), sized('Dresser', 'White dresser', WHITE, 48, 18, 34),
  sized('Bookcase', 'Walnut bookcase', WALNUT, 36, 12, 72, walnut), sized('Bookcase', 'Low white bookcase', WHITE, 48, 12, 34),
  sized('Desk', 'Teak desk', TEAK, 48, 24, 29.5, teak), sized('Desk', 'White desk', WHITE, 42, 22, 29.5),
  sized('TV', '55 in. TV', BLACK, 49, 3, 28), sized('TV', '65 in. TV', BLACK, 57, 3, 33), sized('TV', '43 in. TV', BLACK, 38, 3, 22),
  sample('Rug', 'Cream rug, 8 x 5 ft', 'hsl(42, 32%, 86%)', { sizeIn: { w: 96, h: 0.5 }, depthIn: 60, gen: gen('carpet', 10, 0.3, 'hsl(42, 32%, 88%)', 'hsl(36, 22%, 70%)') }),
  sample('Rug', 'Blue rug, 9 x 6 ft', 'hsl(205, 34%, 40%)', { sizeIn: { w: 108, h: 0.5 }, depthIn: 72, gen: gen('carpet', 10, 0.25, 'hsl(205, 34%, 42%)', 'hsl(208, 40%, 28%)') }),
  sample('Rug', 'Rust runner', 'hsl(18, 46%, 48%)', { sizeIn: { w: 84, h: 0.5 }, depthIn: 28, gen: gen('checker', 14, 7, 'hsl(18, 46%, 46%)', 'hsl(40, 42%, 80%)') }),
  sized('Plant', 'Tall leafy plant', 'hsl(128, 30%, 32%)', 28, 28, 66), sized('Plant', 'Snake plant', 'hsl(110, 24%, 36%)', 14, 14, 34), sized('Plant', 'Small plant', 'hsl(98, 32%, 42%)', 12, 12, 16),
  sized('Floor lamp', 'Brass floor lamp', BRASS, 15, 15, 60), sized('Floor lamp', 'Black floor lamp', BLACK, 15, 15, 64), sized('Table lamp', 'Ceramic lamp', 'hsl(160, 28%, 44%)', 13, 13, 22), sized('Table lamp', 'Brass lamp', BRASS, 11, 11, 18),
  sized('Curtains', 'White linen curtains', 'hsl(44, 24%, 92%)', 80, 4, 84), sized('Curtains', 'Green curtains', 'hsl(150, 20%, 40%)', 80, 4, 84), sized('Curtains', 'Mustard curtains', 'hsl(42, 58%, 56%)', 80, 4, 84),
  sized('Wall art', 'Abstract print', 'hsl(18, 60%, 52%)', 24, 1.2, 30), sized('Wall art', 'Wide landscape', 'hsl(196, 36%, 48%)', 40, 1.2, 26), sized('Wall art', 'Small print', 'hsl(44, 64%, 58%)', 14, 1.2, 18),

  sized('Vanity', 'Walnut vanity', WALNUT, 30, 19, 34, walnut), sized('Vanity', 'White vanity', WHITE, 24, 18, 34), sized('Toilet', 'White toilet', 'hsl(48, 14%, 97%)', 17, 28, 30), sized('Tub', 'White tub', 'hsl(48, 14%, 97%)', 60, 30, 17),
  sample('Tub surround', 'White tile', 'hsl(45, 12%, 96%)', { sizeIn: undefined, gen: gen('checker', 8, 4, 'hsl(45, 12%, 97%)', 'hsl(45, 10%, 93%)') }), sample('Tub surround', 'Aqua tile', 'hsl(178, 36%, 70%)', { gen: gen('checker', 8, 4, 'hsl(178, 36%, 72%)', 'hsl(180, 34%, 66%)') }),
  sized('Mirror', 'Round mirror', BRASS, 24, 1.5, 24), sized('Mirror', 'Tall mirror', BLACK, 22, 1.5, 32),
  sized('Tub/shower trim', 'Chrome trim', STEEL, 8, 6, 56), sized('Tub door', 'Glass tub door', 'hsl(183, 38%, 90%)', 60, 2, 58), sized('Sink faucet', 'Chrome faucet', STEEL, 6, 6, 7), sized('Kitchen faucet', 'Brass faucet', BRASS, 9, 8, 15),
  sized('Sconces', 'Globe sconce', BRASS, 6, 7, 9), sized('Exhaust fan', 'White fan', 'hsl(0, 0%, 98%)', 13, 13, 2),
  sized('Towel bar', 'Chrome towel bar', STEEL, 18, 3, 2), sized('Towel bar', 'Brass towel bar', BRASS, 24, 3, 2), sized('Toilet paper holder', 'Chrome holder', STEEL, 6.5, 3, 6), sized('Toilet paper holder', 'Brass holder', BRASS, 6.5, 3, 6), sized('Air vent', 'White vent', 'hsl(0, 0%, 97%)', 11.5, 0.6, 8), sized('Evaporative cooler', 'White cooler', 'hsl(0, 0%, 97%)', 22, 2, 15), sized('Heat lamp', 'Chrome heat lamp', STEEL, 8, 8, 2),
  sized('Ceiling light', 'Globe pendant', BRASS, 14, 14, 20), sized('Ceiling light', 'Flush light', WHITE, 14, 14, 5), sized('Ceiling light', 'Saucer pendant', 'hsl(44, 40%, 92%)', 24, 24, 24), sized('Ceiling fan', 'Walnut fan', WALNUT, 52, 52, 14), sized('Ceiling fan', 'White fan', WHITE, 48, 48, 12),
  sized('Base cabinets', 'Walnut base cabinets', WALNUT, 36, 24, 36, walnut), sized('Base cabinets', 'Sage base cabinets', 'hsl(108, 13%, 56%)', 36, 24, 36), sized('Base cabinets', 'White base cabinets', WHITE, 36, 24, 36),
  sized('Upper cabinets', 'Walnut upper cabinets', WALNUT, 36, 12, 30, walnut), sized('Upper cabinets', 'Sage upper cabinets', 'hsl(108, 13%, 56%)', 36, 12, 30), sized('Upper cabinets', 'White upper cabinets', WHITE, 36, 12, 30),
  sized('Tall cabinet', 'Walnut tall cabinet', WALNUT, 24, 24, 84, walnut), sized('Tall cabinet', 'Sage tall cabinet', 'hsl(108, 13%, 56%)', 24, 24, 84), sized('Tall cabinet', 'White tall cabinet', WHITE, 24, 24, 84),
  sample('Countertop', 'White quartz', 'hsl(40, 10%, 94%)', { gen: gen('marble', 60, 22, 'hsl(40, 10%, 95%)', 'hsl(220, 5%, 74%)') }), sample('Countertop', 'Butcher block', OAK, { gen: gen('wood', 18, 2, 'hsl(33, 48%, 60%)', 'hsl(28, 44%, 46%)') }), sample('Countertop', 'Green terrazzo', 'hsl(155, 20%, 68%)', { gen: gen('terrazzo', 30, 0.7, 'hsl(155, 18%, 72%)', 'hsl(48, 34%, 88%)', 'hsl(160, 28%, 38%)') }), sample('Countertop', 'Black stone', BLACK),
  sized('Refrigerator', 'Steel fridge', STEEL, 33, 30, 67), sized('Refrigerator', 'Mint fridge', 'hsl(160, 30%, 74%)', 30, 28, 66), sized('Range', 'Steel range', STEEL, 30, 26, 36), sized('Range', 'White range', WHITE, 30, 26, 36), sized('Range hood', 'Steel hood', STEEL, 30, 18, 20),
  sized('Dishwasher', 'Steel dishwasher', STEEL, 24, 24, 34), sized('Kitchen sink', 'Steel sink', STEEL, 30, 21, 9), sized('Kitchen sink', 'White sink', WHITE, 30, 21, 9), sized('Washer', 'White washer', WHITE, 27, 30, 39), sized('Dryer', 'White dryer', WHITE, 27, 30, 39),

  sample('Interior door', 'White door', 'hsl(45, 16%, 95%)'), sample('Interior door', 'Walnut door', WALNUT, walnut), sample('Interior door', 'Teal door', 'hsl(184, 38%, 34%)'), sample('Interior door', 'Orange door', 'hsl(18, 66%, 50%)'), sample('Interior door', 'Yellow door', 'hsl(44, 76%, 56%)'),
  sample('Closet door', 'White closet door', 'hsl(45, 16%, 95%)'), sample('Closet door', 'Walnut closet door', WALNUT, walnut), sample('Closet door', 'Cane closet door', OAK, { gen: gen('cane', 4, 1, 'hsl(36, 52%, 68%)', 'hsl(33, 42%, 46%)') }),
  sized('Skylight', 'White skylight', WHITE, 22.5, 4, 22.5), sized('Skylight', 'Bronze skylight', 'hsl(28, 18%, 26%)', 14.5, 4, 22.5),
  sample('Window', 'White frame', 'hsl(0, 0%, 96%)'), sample('Window', 'Black frame', BLACK), sample('Window', 'Wood frame', TEAK), sample('Window', 'Bronze frame', 'hsl(28, 18%, 26%)'),
  sized('Other', 'Box', 'hsl(34, 36%, 62%)', 18, 18, 18),
];
