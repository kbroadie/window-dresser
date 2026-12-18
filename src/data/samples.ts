import type { GenTexture, Option } from '../model/types';

/** Furniture, fixtures, doors and the floors and tile most people are choosing, to try before you have found a real product. They are always offered while editing, apart from your own products. */

/** Kinds and samples that were called something else when they got their ids, so saved projects still find them. */
const WAS_CALLED: Record<string, string> = { Cabinets: 'Base cabinets', Cupboards: 'Upper cabinets' };
const WAS_NAMED: Record<string, string> = {
  'Walnut cabinets': 'Walnut base cabinets', 'Sage cabinets': 'Sage base cabinets', 'White cabinets': 'White base cabinets',
  'Walnut cupboards': 'Walnut upper cabinets', 'Sage cupboards': 'Sage upper cabinets', 'White cupboards': 'White upper cabinets',
  'Honey veneer slab cupboards, no handles': 'Honey veneer slab upper cabinets, no handles', 'Walnut slab cupboards, no handles': 'Walnut slab upper cabinets, no handles',
};

/** How a built-in sample is known, from its kind and name. */
export const sampleId = (category: string, name: string) => `sample-${WAS_CALLED[category] ?? category}-${WAS_NAMED[name] ?? name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');

const sample = (category: string, name: string, swatch: string, more: Partial<Option> = {}): Option => ({
  id: sampleId(category, name),
  category, name, swatch, ...more,
});

const gen = (kind: GenTexture['kind'], widthIn: number, featureIn: number, ...colors: string[]): GenTexture => ({ kind, colors, widthIn, featureIn, seed: 3 });
/** A real model, at its real width, depth and height, deep to the face of its doors. */
const appliance = (category: string, name: string, brand: string, model: string, swatch: string, w: number, d: number, h: number, form: string) => sample(category, name, swatch, { brand, model, sizeIn: { w, h }, depthIn: d, form });
const sized = (category: string, name: string, swatch: string, w: number, d: number, h: number, more: Partial<Option> = {}) => sample(category, name, swatch, { sizeIn: { w, h }, depthIn: d, ...more });

const WALNUT = 'hsl(24, 38%, 30%)', TEAK = 'hsl(27, 48%, 43%)', OAK = 'hsl(35, 45%, 64%)', WHITE = 'hsl(45, 20%, 94%)', BLACK = 'hsl(220, 6%, 15%)', STEEL = 'hsl(205, 5%, 72%)', BRUSHED = 'hsl(210, 4%, 76%)', BRASS = 'hsl(41, 52%, 56%)';
const wood = (base: string, dark: string) => gen('wood', 24, 8, base, dark);
/** Sliced timber veneer in a warm honey tone, with fine streaks running up the doors. */
const HONEY = 'hsl(28, 42%, 40%)', honey = { gen: gen('veneer', 36, 1.5, 'hsl(30, 40%, 45%)', 'hsl(25, 44%, 30%)') };
const walnut = { gen: wood(WALNUT, 'hsl(20, 42%, 19%)') }, teak = { gen: wood(TEAK, 'hsl(23, 48%, 30%)') }, oak = { gen: wood(OAK, 'hsl(31, 40%, 50%)') };
/** White oak with a clear finish: paler and less yellow than red oak, with a fine straight grain. */
const WHITE_OAK = 'hsl(36, 28%, 66%)', whiteOak = { gen: wood(WHITE_OAK, 'hsl(32, 26%, 50%)') };

export const SAMPLES: Option[] = [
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

  sized('Vanity', 'Walnut vanity', WALNUT, 30, 19, 34, walnut), sized('Vanity', 'White vanity', WHITE, 24, 18, 34),
  sized('Vanity', 'Oak shaker vanity, 30 in.', OAK, 30, 21, 34, oak), sized('Vanity', 'Navy shaker vanity, 30 in.', 'hsl(215, 32%, 26%)', 30, 21, 34), sized('Vanity', 'Sage shaker vanity, 36 in.', 'hsl(108, 13%, 56%)', 36, 21, 34),
  sized('Vanity', 'Black vanity, 24 in.', BLACK, 24, 18, 34), sized('Vanity', 'Teak vanity, 36 in.', TEAK, 36, 21, 34, teak), sized('Toilet', 'White toilet', 'hsl(48, 14%, 97%)', 17, 28, 30), sized('Tub', 'White tub', 'hsl(48, 14%, 97%)', 60, 30, 17),
  sample('Tub surround', 'White tile', 'hsl(45, 12%, 96%)', { sizeIn: undefined, gen: gen('checker', 8, 4, 'hsl(45, 12%, 97%)', 'hsl(45, 10%, 93%)') }), sample('Tub surround', 'Aqua tile', 'hsl(178, 36%, 70%)', { gen: gen('checker', 8, 4, 'hsl(178, 36%, 72%)', 'hsl(180, 34%, 66%)') }),
  sized('Mirror', 'Round mirror', BRASS, 24, 1.5, 24), sized('Mirror', 'Tall mirror', BLACK, 22, 1.5, 32),
  sized('Tub/shower trim', 'Chrome trim', STEEL, 8, 6, 56), sized('Tub door', 'Glass tub door', 'hsl(183, 38%, 90%)', 60, 2, 58), sized('Sink faucet', 'Chrome faucet', STEEL, 6, 6, 7), sized('Kitchen faucet', 'Brass faucet', BRASS, 9, 8, 15),
  sized('Sconces', 'Globe sconce', BRASS, 6, 7, 9), sized('Exhaust fan', 'White fan', 'hsl(0, 0%, 98%)', 13, 13, 2),
  sized('Towel bar', 'Chrome towel bar', STEEL, 18, 3, 2), sized('Towel bar', 'Brass towel bar', BRASS, 24, 3, 2), sized('Toilet paper holder', 'Chrome holder', STEEL, 6.5, 3, 6), sized('Toilet paper holder', 'Brass holder', BRASS, 6.5, 3, 6), sized('Air vent', 'White vent', 'hsl(0, 0%, 97%)', 11.5, 0.6, 8), sized('Light switch', 'White switch', 'hsl(0, 0%, 97%)', 2.75, 0.3, 4.5), sized('Light switch', 'White double switch', 'hsl(0, 0%, 97%)', 4.5, 0.3, 4.5), sized('Power outlet', 'White outlet', 'hsl(0, 0%, 97%)', 2.75, 0.3, 4.5), sized('Evaporative cooler', 'White cooler', 'hsl(0, 0%, 97%)', 22, 2, 15), sized('Heat lamp', 'Chrome heat lamp', STEEL, 8, 8, 2),
  sized('Ceiling light', 'Globe pendant', BRASS, 14, 14, 20), sized('Ceiling light', 'Flush light', WHITE, 14, 14, 5), sized('Ceiling light', 'Saucer pendant', 'hsl(44, 40%, 92%)', 24, 24, 24), sized('Ceiling fan', 'Walnut fan', WALNUT, 52, 52, 14), sized('Ceiling fan', 'White fan', WHITE, 48, 48, 12),
  sized('Cabinets', 'Walnut cabinets', WALNUT, 36, 24, 36, walnut), sized('Cabinets', 'Sage cabinets', 'hsl(108, 13%, 56%)', 36, 24, 36), sized('Cabinets', 'White cabinets', WHITE, 36, 24, 36),
  sized('Cabinets', 'Natural oak cabinets', OAK, 36, 24, 36, oak), sized('Cabinets', 'Navy cabinets', 'hsl(215, 32%, 26%)', 36, 24, 36), sized('Cabinets', 'Black cabinets', BLACK, 36, 24, 36),
  sized('Cabinets', 'Greige cabinets', 'hsl(35, 10%, 66%)', 36, 24, 36), sized('Cabinets', 'Olive cabinets', 'hsl(70, 16%, 36%)', 36, 24, 36), sized('Cabinets', 'Teak cabinets', TEAK, 36, 24, 36, teak),
  // Shaker doors in white oak that open with a push, with nothing on them to hold.
  sized('Cabinets', 'White oak shaker cabinets, no handles', WHITE_OAK, 36, 24, 36, { ...whiteOak, form: 'push' }),
  sized('Cupboards', 'White oak shaker cupboards, no handles', WHITE_OAK, 36, 12, 30, { ...whiteOak, form: 'push' }),
  sized('Tall cabinet', 'White oak shaker tall cabinets, no handles', WHITE_OAK, 24, 24, 84, { ...whiteOak, form: 'push' }),
  // A hood insert built into a box of the same wood as the cabinets, which hides it and its duct: only its steel underside, filters and lights show.
  // Under a cupboard: a stainless hood 6 in. tall, deeper than the cupboard so it reaches over the front burners, its duct up through the cupboard.
  sized('Range hood', 'Stainless under-cabinet hood', BRUSHED, 30, 20, 6, { form: 'under' }),
  sized('Range hood', 'White oak shaker hood cover over a stainless insert', WHITE_OAK, 30, 21, 18, { ...whiteOak, form: 'cover' }),

  // Counters people are choosing most now, as slabs. Stone varies slab to slab, so these are only a start.
  top('White quartz', 'hsl(45, 12%, 95%)', gen('plaster', 48, 6, 'hsl(45, 12%, 96%)', 'hsl(42, 10%, 91%)')),
  // One even white all through, with no veins or flecks.
  top('White quartz, no veins', 'hsl(45, 10%, 96%)'),
  top('Soapstone', 'hsl(200, 6%, 26%)', gen('marble', 60, 18, 'hsl(200, 6%, 25%)', 'hsl(200, 6%, 50%)')),
  top('Black granite, honed', 'hsl(220, 6%, 13%)', gen('plaster', 48, 4, 'hsl(220, 6%, 13%)', 'hsl(220, 6%, 19%)')),
  top('Salt and pepper granite', 'hsl(30, 4%, 70%)', gen('terrazzo', 24, 0.3, 'hsl(30, 4%, 78%)', 'hsl(220, 6%, 18%)', 'hsl(30, 6%, 52%)', 'hsl(20, 10%, 62%)')),
  top('Dark green granite', 'hsl(120, 14%, 16%)', gen('terrazzo', 24, 0.35, 'hsl(120, 14%, 15%)', 'hsl(40, 40%, 46%)', 'hsl(120, 10%, 30%)', 'hsl(0, 0%, 8%)')),
  top('Concrete-look quartz', 'hsl(30, 3%, 66%)', gen('limestone', 72, 8, 'hsl(30, 3%, 67%)', 'hsl(30, 3%, 55%)')),
  top('Honed travertine', 'hsl(38, 32%, 80%)', gen('limestone', 48, 5, 'hsl(38, 32%, 81%)', 'hsl(34, 30%, 66%)')),
  top('Terrazzo, white', 'hsl(40, 14%, 90%)', gen('terrazzo', 24, 0.7, 'hsl(40, 14%, 91%)', 'hsl(30, 8%, 60%)', 'hsl(20, 30%, 70%)', 'hsl(210, 6%, 40%)')),
  top('Oak butcher block', OAK, gen('grain', 96, 1.75, OAK, 'hsl(31, 40%, 50%)')),
  top('Walnut butcher block', WALNUT, gen('grain', 96, 1.75, WALNUT, 'hsl(20, 42%, 19%)')),
  top('White laminate', 'hsl(45, 10%, 93%)'),
  sized('Cupboards', 'Walnut cupboards', WALNUT, 36, 12, 30, walnut), sized('Cupboards', 'Sage cupboards', 'hsl(108, 13%, 56%)', 36, 12, 30), sized('Cupboards', 'White cupboards', WHITE, 36, 12, 30),
  sized('Tall cabinet', 'Walnut tall cabinet', WALNUT, 24, 24, 84, walnut), sized('Tall cabinet', 'Sage tall cabinet', 'hsl(108, 13%, 56%)', 24, 24, 84), sized('Tall cabinet', 'White tall cabinet', WHITE, 24, 24, 84),
  // The only appliances here are the two that are staying and the four being considered, at the sizes on their makers' sheets. Anything else is added as a product of your own.
  appliance('Refrigerator', 'Frigidaire top freezer fridge, white, here now', 'Frigidaire', 'FFHT2045VW', 'hsl(45, 8%, 95%)', 30, 32, 66.375, 'top-freezer'),
  appliance('Refrigerator', 'Frigidaire top freezer fridge, stainless steel', 'Frigidaire', 'FFHT2045VS', BRUSHED, 30, 32, 66.375, 'top-freezer'),
  appliance('Refrigerator', 'Samsung French door fridge, stainless', 'Samsung', 'RF18A5101SR', BRUSHED, 32.125, 28.125, 70, 'french'),
  // To the cooktop at its lowest. Its back guard goes up to 46 5/16 in.
  appliance('Range', 'Samsung gas range, stainless', 'Samsung', 'NX60A6511SS', BRUSHED, 29.9375, 26.4375, 36.125, 'guard'),
  // To the cooktop at its lowest; its feet raise it to 37 in. The handle comes out to 27 7/8 in.
  appliance('Range', 'Samsung slide-in gas range, stainless', 'Samsung', 'NSG6DG8100SR', BRUSHED, 29.9375, 26.4375, 36.25, 'slide-in'),
  appliance('Dishwasher', 'Maytag dishwasher, stainless, here now', 'Maytag', 'MDB4949SKZ', BRUSHED, 23.875, 24.5, 33.625, 'pocket'),
  appliance('Washer', 'GE stacked washer and dryer, white', 'GE', 'GUD24ESSMWW', WHITE, 23.75, 27.375, 74.875, 'stacked'),
  sized('Kitchen sink', 'Steel single-bowl sink', STEEL, 33, 21, 9, { form: 'single' }), sized('Kitchen sink', 'Brushed stainless single-bowl sink', BRUSHED, 33, 21, 9, { form: 'single' }), sized('Kitchen sink', 'Steel sink', STEEL, 30, 21, 9), sized('Kitchen sink', 'White sink', WHITE, 30, 21, 9),
  // The bowl is 30 1/2 by 16 1/2 and 9 1/2 deep inside, with an inch of flange all around under the counter.
  sized('Kitchen sink', 'Stainless single-bowl undermount sink', BRUSHED, 32.5, 18.5, 9.5, { form: 'undermount' }),
  // A tall arc that swings over the sink, with one lever on the right.
  sized('Kitchen faucet', 'Stainless gooseneck faucet, single handle on the right', BRUSHED, 10, 10, 16, { form: 'gooseneck' }),

  sample('Interior door', 'White door', 'hsl(45, 16%, 95%)'), sample('Interior door', 'Walnut door', WALNUT, walnut), sample('Interior door', 'Teal door', 'hsl(184, 38%, 34%)'), sample('Interior door', 'Orange door', 'hsl(18, 66%, 50%)'), sample('Interior door', 'Yellow door', 'hsl(44, 76%, 56%)'),
  sample('Closet door', 'White closet door', 'hsl(45, 16%, 95%)'), sample('Closet door', 'Walnut closet door', WALNUT, walnut), sample('Closet door', 'Cane closet door', OAK, { gen: gen('cane', 4, 1, 'hsl(36, 52%, 68%)', 'hsl(33, 42%, 46%)') }),
  sized('Skylight', 'White skylight', WHITE, 22.5, 4, 22.5), sized('Skylight', 'Bronze skylight', 'hsl(28, 18%, 26%)', 14.5, 4, 22.5),
  sample('Window', 'White frame', 'hsl(0, 0%, 96%)'), sample('Window', 'Black frame', BLACK), sample('Window', 'Wood frame', TEAK), sample('Window', 'Bronze frame', 'hsl(28, 18%, 26%)'),
  sized('Other', 'Box', 'hsl(34, 36%, 62%)', 18, 18, 18),

  // Floors people are choosing most now. Planks are laid with their ends staggered.
  // The slab itself with the carpet and tile taken up, three ways. Plain is the light gray slab as it cured, matte and chalky.
  // Polished is ground with diamonds until the sand and small stones show, then polished to a shine. Sealed is ground the same way and given a clear coat, which darkens it a little.
  slab('Plain concrete slab', 'concrete', 'hsl(40, 5%, 67%)'), slab('Polished concrete slab', 'concrete-polished', 'hsl(37, 10%, 63%)'), slab('Sealed concrete slab', 'slab-sealed', 'hsl(45, 6%, 45%)'),
  plank('White oak LVP', 'hsl(36, 30%, 72%)', 'hsl(32, 28%, 56%)'), plank('Natural oak LVP', 'hsl(34, 42%, 62%)', 'hsl(28, 40%, 45%)'), plank('Blonde Scandinavian oak LVP', 'hsl(40, 30%, 80%)', 'hsl(36, 24%, 66%)'),
  plank('Greige oak LVP', 'hsl(35, 12%, 62%)', 'hsl(30, 10%, 48%)'), plank('Gray wash LVP', 'hsl(30, 5%, 62%)', 'hsl(25, 5%, 46%)'), plank('Whitewashed oak LVP', 'hsl(40, 14%, 84%)', 'hsl(36, 12%, 70%)'),
  plank('Honey oak LVP', 'hsl(32, 55%, 52%)', 'hsl(26, 52%, 36%)'), plank('Rustic hickory LVP', 'hsl(28, 40%, 52%)', 'hsl(22, 46%, 30%)'), plank('Walnut LVP', 'hsl(24, 36%, 34%)', 'hsl(20, 40%, 20%)'), plank('Espresso LVP', 'hsl(20, 24%, 20%)', 'hsl(18, 24%, 12%)'),
  plank('Wide European oak LVP', 'hsl(35, 34%, 66%)', 'hsl(30, 32%, 50%)', 9, 60), plank('White oak engineered hardwood', 'hsl(36, 32%, 70%)', 'hsl(31, 30%, 52%)', 7.5, 72), plank('Red oak hardwood strip', 'hsl(22, 44%, 54%)', 'hsl(18, 44%, 38%)', 3.25, 48),
  plank('Wood-look porcelain tile, warm brown', 'hsl(28, 30%, 46%)', 'hsl(24, 32%, 32%)', 8, 48),
  tile('Concrete-look porcelain, gray, 12 x 24 in.', 'hsl(30, 3%, 62%)', 24, 12, gen('limestone', 48, 6, 'hsl(30, 3%, 64%)', 'hsl(30, 3%, 50%)')),
  tile('Concrete-look porcelain, light, 24 x 48 in.', 'hsl(40, 6%, 77%)', 48, 24, gen('limestone', 96, 10, 'hsl(40, 6%, 78%)', 'hsl(36, 6%, 66%)')),
  tile('Travertine, 18 x 18 in.', 'hsl(38, 32%, 78%)', 18, 18, gen('limestone', 36, 5, 'hsl(38, 32%, 80%)', 'hsl(34, 30%, 64%)')),
  tile('Slate, 12 x 24 in.', 'hsl(200, 6%, 30%)', 24, 12, gen('plaster', 48, 6, 'hsl(200, 6%, 32%)', 'hsl(205, 8%, 22%)')),
  tile('Saltillo terracotta, 12 x 12 in.', 'hsl(18, 50%, 52%)', 12, 12, gen('plaster', 24, 5, 'hsl(18, 50%, 54%)', 'hsl(14, 46%, 40%)')),
  tile('Black and white checkerboard, 12 x 12 in.', 'hsl(0, 0%, 50%)', 24, 24, gen('checker', 24, 12, 'hsl(220, 6%, 12%)', 'hsl(45, 12%, 94%)')),
  tile('Terrazzo tile, white, 24 x 24 in.', 'hsl(40, 14%, 90%)', 24, 24, gen('terrazzo', 24, 0.7, 'hsl(40, 14%, 91%)', 'hsl(30, 8%, 60%)', 'hsl(20, 30%, 70%)', 'hsl(210, 6%, 40%)')),
  tile('Zellige-look tile, white, 4 x 4 in.', 'hsl(45, 18%, 92%)', 4, 4, gen('plaster', 8, 2, 'hsl(45, 18%, 94%)', 'hsl(40, 16%, 80%)')),
  tile('Cement-look tile, sage, 8 x 8 in.', 'hsl(110, 12%, 60%)', 8, 8, gen('plaster', 16, 4, 'hsl(110, 12%, 62%)', 'hsl(110, 10%, 52%)')),
  sample('Floor', 'Berber carpet, oatmeal', 'hsl(38, 22%, 72%)', { gen: gen('carpet', 10, 0.3, 'hsl(38, 22%, 74%)', 'hsl(34, 18%, 58%)') }), sample('Floor', 'Plush carpet, gray', 'hsl(30, 4%, 58%)', { gen: gen('carpet', 10, 0.15, 'hsl(30, 4%, 60%)', 'hsl(30, 4%, 46%)') }),

  tile('White subway tile, 3 x 6 in.', 'hsl(45, 12%, 95%)', 6, 3, undefined, 'Backsplash'), tile('Long subway tile, sage, 3 x 12 in.', 'hsl(110, 14%, 62%)', 12, 3, undefined, 'Backsplash'),
  tile('Zellige tile, white, 4 x 4 in.', 'hsl(45, 18%, 92%)', 4, 4, gen('plaster', 8, 2, 'hsl(45, 18%, 94%)', 'hsl(40, 16%, 80%)'), 'Backsplash'), tile('Zellige tile, green, 4 x 4 in.', 'hsl(155, 30%, 40%)', 4, 4, gen('plaster', 8, 2, 'hsl(155, 30%, 42%)', 'hsl(158, 34%, 28%)'), 'Backsplash'),
  tile('Vertical stack tile, white, 2 x 8 in.', 'hsl(45, 10%, 96%)', 2, 8, undefined, 'Backsplash'),
  tile('White subway tile, 3 x 6 in.', 'hsl(45, 12%, 95%)', 6, 3, undefined, 'Wall tile'), tile('Matte black tile, 4 x 12 in.', 'hsl(220, 6%, 16%)', 12, 4, undefined, 'Wall tile'), tile('Zellige tile, white, 4 x 4 in.', 'hsl(45, 18%, 92%)', 4, 4, gen('plaster', 8, 2, 'hsl(45, 18%, 94%)', 'hsl(40, 16%, 80%)'), 'Wall tile'),
  tile('Pink square tile, 4 x 4 in.', 'hsl(350, 40%, 84%)', 4, 4, undefined, 'Wall tile'),

  // A warm, mid-century kitchen and living room: walnut slab cabinets without handles, a dark speckled counter, small white mosaic tile, golden timber floors and oak shelves hung from the ceiling.
  sized('Cabinets', 'Walnut slab cabinets, no handles', WALNUT, 36, 24, 36, { ...walnut, form: 'slab' }), sized('Cabinets', 'Oak slab cabinets, no handles', OAK, 36, 24, 36, { ...oak, form: 'slab' }),
  sized('Cabinets', 'Honey veneer slab cabinets, no handles', HONEY, 36, 24, 36, { ...honey, form: 'slab' }), sized('Cupboards', 'Honey veneer slab cupboards, no handles', HONEY, 36, 12, 30, { ...honey, form: 'slab' }),
  sized('Tall cabinet', 'Honey veneer slab pantry, no handles', HONEY, 24, 24, 84, { ...honey, form: 'slab' }),
  sized('Cupboards', 'Walnut slab cupboards, no handles', WALNUT, 36, 12, 30, { ...walnut, form: 'slab' }), sized('Tall cabinet', 'Walnut slab pantry, no handles', WALNUT, 24, 24, 84, { ...walnut, form: 'slab' }),
  top('Charcoal speckled quartz', 'hsl(30, 4%, 21%)', gen('terrazzo', 24, 0.12, 'hsl(30, 4%, 20%)', 'hsl(36, 12%, 56%)', 'hsl(30, 5%, 33%)', 'hsl(40, 18%, 74%)')),
  top('Dark terrazzo', 'hsl(25, 6%, 26%)', gen('terrazzo', 24, 0.6, 'hsl(25, 6%, 25%)', 'hsl(30, 14%, 62%)', 'hsl(18, 30%, 42%)', 'hsl(40, 10%, 82%)')),
  top('Charcoal concrete', 'hsl(210, 3%, 34%)', gen('limestone', 48, 6, 'hsl(210, 3%, 35%)', 'hsl(210, 3%, 27%)')),
  tile('White mosaic tile, 1 x 1 in., gray grout', 'hsl(45, 14%, 93%)', 1, 1, undefined, 'Backsplash'), tile('White mosaic tile, 1 x 1 in., gray grout', 'hsl(45, 14%, 93%)', 1, 1, undefined, 'Wall tile'),
  plank('Golden timber boards', 'hsl(33, 52%, 58%)', 'hsl(27, 50%, 42%)', 5.5, 72), plank('Honey pine boards', 'hsl(36, 56%, 66%)', 'hsl(30, 52%, 48%)', 5.5, 72),
  sample('Wall paint', 'Warm cream', 'hsl(40, 42%, 89%)'), sample('Wall paint', 'Ecru', 'hsl(38, 30%, 82%)'), sample('Wall paint', 'Butter yellow', 'hsl(46, 62%, 80%)'),
  sample('Wall paint', 'Soft olive', 'hsl(70, 16%, 58%)'), sample('Wall paint', 'Terracotta', 'hsl(14, 46%, 52%)'),
  sized('Hanging shelf', 'Oak shelves on black rods, 2 tiers', OAK, 48, 12, 46, oak), sized('Hanging shelf', 'Oak shelf on black rods', OAK, 48, 12, 30, { ...oak, form: 'single' }), sized('Hanging shelf', 'Walnut shelves on black rods, 2 tiers', WALNUT, 48, 12, 46, walnut),
  sized('Wall shelf', 'Oak shelf on brass brackets', OAK, 36, 10, 7, oak), sized('Wall shelf', 'Floating oak shelf', OAK, 36, 12, 1.25, { ...oak, form: 'floating' }), sized('Wall shelf', 'Walnut shelf on brass brackets', WALNUT, 36, 10, 7, walnut),
  sized('Chair', 'Walnut counter stool, black steel frame', WALNUT, 15, 15, 26, { ...walnut, form: 'stool' }), sized('Chair', 'Gray upholstered dining chair, walnut frame', 'hsl(210, 6%, 54%)', 19, 21, 31),
  sized('Sofa', 'Rust wool sofa', 'hsl(4, 36%, 46%)', 84, 36, 30), sized('Sofa', 'Curved mustard sofa', 'hsl(44, 56%, 62%)', 70, 34, 30), sized('Armchair', 'Rust wool armchair', 'hsl(4, 36%, 46%)', 32, 33, 30),
  sized('Dining table', 'Vintage walnut dining table', WALNUT, 63, 35, 29.5, walnut), sized('Floor lamp', 'Paper floor lamp', 'hsl(40, 30%, 90%)', 14, 14, 62),
  sized('Kitchen faucet', 'Steel single-lever mixer', STEEL, 9, 8, 14), door('Red panel door', 'panel6', 'hsl(4, 66%, 44%)'),

  // Mid-century and IKEA pieces most homes pick from. Sizes are close to the makers' and worth checking before you buy.
  sized('Sofa', 'IKEA KIVIK sofa, gray', 'hsl(210, 4%, 54%)', 90.5, 37.5, 32.75), sized('Sofa', 'IKEA EKTORP sofa, white', 'hsl(44, 18%, 92%)', 85.5, 34.75, 34.75), sized('Sofa', 'IKEA SÖDERHAMN sofa, beige', 'hsl(38, 22%, 74%)', 78.75, 39, 32.75),
  sized('Sofa', 'IKEA LANDSKRONA sofa, green', 'hsl(150, 22%, 32%)', 80.75, 35, 30.75), sized('Sofa', 'Mid-century tufted sofa, walnut legs', 'hsl(196, 30%, 34%)', 80, 34, 32), sized('Sofa', 'Danish teak-frame sofa', 'hsl(36, 20%, 70%)', 78, 31, 30),
  sized('Sofa', 'Mid-century sofa, cognac leather', 'hsl(24, 54%, 38%)', 84, 35, 31), sized('Sofa', 'Bouclé curved sofa', 'hsl(40, 24%, 90%)', 88, 38, 29),
  sized('Armchair', 'IKEA POÄNG armchair, birch', 'hsl(36, 26%, 76%)', 26.75, 32.25, 39.5, oak), sized('Armchair', 'IKEA STRANDMON wing chair', 'hsl(160, 18%, 36%)', 32.25, 37.75, 39.75), sized('Armchair', 'Eames-style lounge chair', 'hsl(20, 30%, 14%)', 32.75, 32.75, 33.5),
  sized('Armchair', 'Womb-style chair', 'hsl(12, 52%, 46%)', 40, 34, 36), sized('Armchair', 'Barcelona-style chair', 'hsl(30, 8%, 10%)', 29.5, 29.5, 30), sized('Armchair', 'Bouclé accent chair', 'hsl(40, 24%, 90%)', 30, 31, 30), sized('Armchair', 'Cane lounge chair', OAK, 27, 30, 30, { gen: gen('cane', 4, 1, 'hsl(36, 52%, 68%)', 'hsl(33, 42%, 46%)') }),
  sized('Coffee table', 'IKEA LACK coffee table, black', BLACK, 35.5, 21.75, 17.75), sized('Coffee table', 'IKEA LACK side table, white', WHITE, 21.75, 21.75, 17.75), sized('Coffee table', 'IKEA LISABO coffee table, ash', OAK, 46.5, 19.75, 19, oak),
  sized('Coffee table', 'Noguchi-style coffee table', 'hsl(24, 30%, 18%)', 50, 36, 15.75), sized('Coffee table', 'Round walnut coffee table', WALNUT, 36, 36, 16, { ...walnut, form: 'round' }), sized('Coffee table', 'Teak surfboard coffee table', TEAK, 60, 20, 15, teak),
  sized('Dining table', 'Tulip-style round table, white, 54 in.', WHITE, 54, 54, 28.25, { form: 'round' }), sized('Dining table', 'Tulip-style round table, walnut, 42 in.', WALNUT, 42, 42, 28.25, { ...walnut, form: 'round' }),
  sized('Dining table', 'IKEA EKEDALEN table, oak', OAK, 47.25, 31.5, 29.5, oak), sized('Dining table', 'IKEA LISABO table, ash', OAK, 55.25, 30.75, 29.25, oak), sized('Dining table', 'IKEA MELLTORP table, white', WHITE, 49.25, 29.5, 29.5), sized('Dining table', 'Danish teak extending table', TEAK, 63, 35.5, 29, teak),
  sized('Chair', 'Wishbone-style chair, oak', OAK, 21.75, 20, 29.5, oak), sized('Chair', 'Eames-style molded side chair, white', WHITE, 18.5, 21, 31.5), sized('Chair', 'Cesca-style cane chair', BLACK, 18.5, 22, 31.5),
  sized('Chair', 'IKEA TOBIAS chair, clear', 'hsl(190, 10%, 86%)', 21.25, 21.25, 32.25), sized('Chair', 'IKEA INGOLF chair, white', WHITE, 16.5, 20.5, 35.5), sized('Chair', 'IKEA ADDE chair, black', BLACK, 15.25, 18.5, 30.25), sized('Chair', 'IKEA STEFAN chair, brown-black', 'hsl(20, 18%, 16%)', 16.5, 19.75, 35.5),
  sized('Nightstand', 'IKEA MALM nightstand, white', WHITE, 15.75, 18.75, 21.75), sized('Nightstand', 'IKEA HEMNES nightstand, white', WHITE, 18.25, 13.75, 27.5), sized('Nightstand', 'Mid-century walnut nightstand', WALNUT, 22, 16, 24, walnut),
  sized('Dresser', 'IKEA MALM 6-drawer dresser, white', WHITE, 63, 18.5, 30.75), sized('Dresser', 'IKEA MALM 3-drawer chest, oak', OAK, 31.5, 18.5, 30.75, oak), sized('Dresser', 'IKEA HEMNES 8-drawer dresser, white', WHITE, 63, 19.75, 37.75),
  sized('Dresser', 'IKEA HEMNES 6-drawer dresser, black-brown', 'hsl(20, 18%, 16%)', 42.5, 19.75, 51.5), sized('Dresser', 'Mid-century walnut lowboy dresser', WALNUT, 66, 18, 30, walnut), sized('Dresser', 'Teak sideboard', TEAK, 70, 18, 30, teak),
  sized('Bookcase', 'IKEA BILLY bookcase, white', WHITE, 31.5, 11, 79.5), sized('Bookcase', 'IKEA BILLY narrow bookcase, white', WHITE, 15.75, 11, 79.5), sized('Bookcase', 'IKEA KALLAX 4 x 4 shelf, white', WHITE, 57.75, 15.25, 57.75),
  sized('Bookcase', 'IKEA KALLAX 2 x 4 shelf, oak', OAK, 30.25, 15.25, 57.75, oak), sized('Bookcase', 'IKEA KALLAX 2 x 2 shelf, black', BLACK, 30.25, 15.25, 30.25), sized('Bookcase', 'IKEA IVAR shelf, pine', 'hsl(38, 44%, 72%)', 35, 11.75, 70.5),
  sized('Bookcase', 'Mid-century wall unit, teak', TEAK, 80, 16, 72, teak),
  sized('Desk', 'IKEA MICKE desk, white', WHITE, 41.25, 19.75, 29.5), sized('Desk', 'IKEA LINNMON and ALEX desk, white', WHITE, 59, 29.5, 28.75), sized('Desk', 'IKEA MALM desk, oak', OAK, 55.25, 25.5, 28.75, oak), sized('Desk', 'Mid-century walnut writing desk', WALNUT, 50, 22, 30, walnut),
  sized('TV', '75 in. TV', BLACK, 66, 3, 38), sized('TV', '85 in. TV', BLACK, 75, 3, 43),
  sample('Rug', 'IKEA STOCKHOLM rug, 8 x 5 ft', 'hsl(40, 16%, 82%)', { sizeIn: { w: 96, h: 0.5 }, depthIn: 60, gen: gen('checker', 16, 8, 'hsl(40, 16%, 84%)', 'hsl(38, 14%, 74%)') }),
  sample('Rug', 'Moroccan-style rug, 10 x 8 ft', 'hsl(40, 30%, 90%)', { sizeIn: { w: 120, h: 0.6 }, depthIn: 96, gen: gen('diamond', 24, 24, 'hsl(40, 30%, 91%)', 'hsl(20, 12%, 22%)') }),
  sample('Rug', 'Jute rug, 9 x 6 ft', 'hsl(36, 38%, 64%)', { sizeIn: { w: 108, h: 0.5 }, depthIn: 72, gen: gen('grasscloth', 18, 0.3, 'hsl(36, 38%, 66%)', 'hsl(32, 34%, 50%)') }),
  sized('Floor lamp', 'IKEA HEKTAR floor lamp', 'hsl(30, 6%, 24%)', 12, 12, 71), sized('Floor lamp', 'Arc floor lamp', STEEL, 16, 16, 80), sized('Table lamp', 'Mushroom table lamp', 'hsl(40, 30%, 90%)', 12, 12, 13),
  sized('Ceiling light', 'Sputnik chandelier', BRASS, 30, 30, 24), sized('Ceiling light', 'Bubble-style pendant', 'hsl(40, 20%, 96%)', 24, 24, 18), sized('Ceiling light', 'Globe cluster chandelier', BRASS, 28, 28, 26),
  sized('Plant', 'Fiddle leaf fig', 'hsl(118, 34%, 30%)', 26, 26, 72), sized('Plant', 'Bird of paradise', 'hsl(130, 30%, 34%)', 30, 30, 60),

  // Mattresses at their own sizes on a plain black steel platform, the bedding in the color shown.
  bed('Twin', 38, 75), bed('Twin XL', 38, 80), bed('Full', 54, 75), bed('Queen', 60, 80), bed('King', 76, 80), bed('California king', 72, 84),
  bed('Queen', 60, 80, 'oat', 'hsl(38, 24%, 80%)'), bed('King', 76, 80, 'sage', 'hsl(110, 14%, 62%)'), bed('Queen', 60, 80, 'rust', 'hsl(16, 50%, 48%)'),

  // Doors, by how they are made. Any of them takes a wall paint as well.
  door('Flush door', 'flush'), door('One-panel shaker door', 'shaker1'), door('Two-panel shaker door', 'shaker2'), door('Three-panel shaker door', 'shaker3'), door('Five-panel shaker door', 'shaker5'),
  door('Six-panel door', 'panel6'), door('Louvered door', 'louver'), door('French door, 15 lites', 'french'), door('Half-glass door', 'halfglass'),
  door('Plank barn-style door, oak', 'barn', OAK, oak), door('Mid-century grooved door, walnut', 'grooved', WALNUT, walnut), door('Black shaker door', 'shaker1', BLACK), door('Walnut slab door', 'flush', WALNUT, walnut),
  sample('Closet door', 'Louvered closet doors', 'hsl(45, 16%, 95%)', { form: 'louver' }), sample('Closet door', 'Shaker closet doors', 'hsl(45, 16%, 95%)', { form: 'shaker1' }), sample('Closet door', 'Five-panel closet doors', 'hsl(45, 16%, 95%)', { form: 'shaker5' }), sample('Closet door', 'Grooved walnut closet doors', WALNUT, { ...walnut, form: 'grooved' }),

  // More paints, and fixtures in finishes that go together.
  sample('Wall paint', 'BEHR Swiss Coffee', 'hsl(42, 30%, 89%)'), sample('Wall paint', 'BEHR Polar Bear', 'hsl(45, 35%, 92%)'), sample('Wall paint', 'BEHR Ultra Pure White', 'hsl(48, 20%, 96%)'),
  sample('Wall paint', 'BEHR Blank Canvas', 'hsl(42, 34%, 90%)'), sample('Wall paint', 'BEHR Breezeway', 'hsl(150, 18%, 84%)'), sample('Wall paint', 'BEHR Silver Drop', 'hsl(75, 9%, 83%)'),
  sample('Wall paint', 'BEHR Light French Gray', 'hsl(60, 4%, 76%)'),
  sized('Cupboards', 'Natural oak cupboards', OAK, 36, 12, 30, oak), sized('Cupboards', 'Navy cupboards', 'hsl(215, 32%, 26%)', 36, 12, 30), sized('Cupboards', 'Black cupboards', BLACK, 36, 12, 30),
  sized('Cupboards', 'Greige cupboards', 'hsl(35, 10%, 66%)', 36, 12, 30), sized('Cupboards', 'Olive cupboards', 'hsl(70, 16%, 36%)', 36, 12, 30), sized('Cupboards', 'Teak cupboards', TEAK, 36, 12, 30, teak),
  sized('Cupboards', 'Oak slab cupboards, no handles', OAK, 36, 12, 30, { ...oak, form: 'slab' }),
  sized('Tall cabinet', 'Natural oak tall cabinet', OAK, 24, 24, 84, oak), sized('Tall cabinet', 'Navy tall cabinet', 'hsl(215, 32%, 26%)', 24, 24, 84), sized('Tall cabinet', 'Black tall cabinet', BLACK, 24, 24, 84),
  sized('Tall cabinet', 'Greige tall cabinet', 'hsl(35, 10%, 66%)', 24, 24, 84), sized('Tall cabinet', 'Olive tall cabinet', 'hsl(70, 16%, 36%)', 24, 24, 84), sized('Tall cabinet', 'Teak tall cabinet', TEAK, 24, 24, 84, teak),
  sized('Tall cabinet', 'Oak slab pantry, no handles', OAK, 24, 24, 84, { ...oak, form: 'slab' }),
  sized('Vanity', 'White shaker vanity, 30 in.', WHITE, 30, 21, 34), sized('Vanity', 'Greige shaker vanity, 30 in.', 'hsl(35, 10%, 66%)', 30, 21, 34), sized('Vanity', 'Black shaker vanity, 30 in.', BLACK, 30, 21, 34),
  sized('Vanity', 'Sage shaker vanity, 30 in.', 'hsl(108, 13%, 56%)', 30, 21, 34), sized('Vanity', 'Teak vanity, 30 in.', TEAK, 30, 21, 34, teak), sized('Vanity', 'Olive shaker vanity, 30 in.', 'hsl(70, 16%, 36%)', 30, 21, 34),
  sized('Sink faucet', 'Matte black faucet', BLACK, 6, 6, 7), sized('Sink faucet', 'Brushed gold faucet', BRASS, 6, 6, 7), sized('Sink faucet', 'Brushed nickel faucet', BRUSHED, 6, 6, 7),
  sized('Kitchen faucet', 'Matte black pull-down faucet', BLACK, 9, 8, 15), sized('Kitchen faucet', 'Brushed nickel pull-down faucet', BRUSHED, 9, 8, 15),
  sized('Tub/shower trim', 'Matte black trim', BLACK, 8, 6, 56), sized('Tub/shower trim', 'Brushed gold trim', BRASS, 8, 6, 56), sized('Tub/shower trim', 'Brushed nickel trim', BRUSHED, 8, 6, 56),
  sized('Towel bar', 'Matte black towel bar', BLACK, 24, 3, 2), sized('Towel bar', 'Brushed nickel towel bar', BRUSHED, 24, 3, 2),
  sized('Toilet paper holder', 'Matte black holder', BLACK, 6.5, 3, 6), sized('Toilet paper holder', 'Brushed nickel holder', BRUSHED, 6.5, 3, 6),
  sized('Sconces', 'Matte black globe sconce', BLACK, 6, 7, 9), sized('Sconces', 'Brushed nickel globe sconce', BRUSHED, 6, 7, 9),
];

function top(name: string, swatch: string, g?: GenTexture): Option {
  return sample('Countertop', name, swatch, g ? { gen: g } : {});
}
function plank(name: string, base: string, grain: string, wide = 7, long = 48): Option {
  return sample('Floor', `${name}, ${wide} x ${long} in.`, base, { sizeIn: { w: long, h: wide }, gen: gen('grain', Math.max(96, long * 2), wide, base, grain) });
}
function slab(name: string, file: string, swatch: string): Option {
  return sample('Floor', name, swatch, { look: { maps: { color: `surfaces/${file}.webp`, w: 96, h: 96 } } });
}
function tile(name: string, swatch: string, w: number, h: number, g?: GenTexture, category = 'Floor'): Option {
  return sample(category, name, swatch, { sizeIn: { w, h }, ...(g ? { gen: g } : {}) });
}
/** A wall tile from a photo of it. `w` and `h` are the inches one picture covers. As a backsplash it can go on any wall or shower too. */
function shot(name: string, file: string, swatch: string, sizeIn: { w: number; h: number }, w: number, h: number, bumps = false): Option {
  return sample('Backsplash', name, swatch, { sizeIn, look: { maps: { color: `surfaces/${file}.webp`, w, h, ...(bumps && { normal: `surfaces/${file}-bumps.webp` }) } } });
}
/**
 * Tile panels from your own photos, taken in a store and flattened to their real size, for showers, walls and backsplashes.
 * They are yours rather than samples to start with, so they are kept with your products, and keep the ids they had as samples.
 */
export const PHOTO_TILES: Option[] = [
  shot('Sage stick tile, 8 in. wide', 'tile-sage-sticks', 'hsl(42, 7%, 73%)', { w: 8, h: 8 }, 15.88, 23.16, true),
  shot('Terracotta fluted tile, 8 x 24 in.', 'tile-terracotta-flutes', 'hsl(32, 22%, 65%)', { w: 24, h: 8 }, 23.6, 23.64, true),
  shot('Sage leaf print tile, 24 x 48 in.', 'tile-leaf-print', 'hsl(54, 7%, 72%)', { w: 24, h: 48 }, 23.6, 47.25),
// Yours, not samples, so their names don't start like the samples' that are gone.
].map((o) => ({ ...o, id: o.id.replace(/^sample-/, 'mine-'), notes: 'From your photo of a panel in a store.' }));

function bed(size: string, w: number, d: number, bedding = 'white', swatch = 'hsl(44, 18%, 95%)'): Option {
  return sized('Bed', `${size} mattress on a metal platform, ${bedding} bedding`, swatch, w, d, 24, { form: 'platform' });
}
function door(name: string, form: string, swatch = 'hsl(45, 16%, 95%)', more: Partial<Option> = {}): Option {
  return sample('Interior door', name, swatch, { ...more, form });
}
