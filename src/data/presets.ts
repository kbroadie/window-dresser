import type { Part } from '../model/presets';

/** Whole-house looks to start from. Every pick is a finish sold in most home centers, at a size the house takes. */
export interface BuiltIn { id: string; name: string; note: string; picks: Partial<Record<Part, string>> }

const s = (id: string) => `sample-${id}`;

/** One metal for every faucet, trim, bar and light in the baths and kitchen. */
const METAL = {
  black: { 'Kitchen faucet': 'kitchen-faucet-matte-black-pull-down-faucet', 'Sink faucet': 'sink-faucet-matte-black-faucet', 'Tub/shower trim': 'tub-shower-trim-matte-black-trim', 'Towel bar': 'towel-bar-matte-black-towel-bar', 'Toilet paper holder': 'toilet-paper-holder-matte-black-holder', Sconces: 'sconces-matte-black-globe-sconce' },
  nickel: { 'Kitchen faucet': 'kitchen-faucet-brushed-nickel-pull-down-faucet', 'Sink faucet': 'sink-faucet-brushed-nickel-faucet', 'Tub/shower trim': 'tub-shower-trim-brushed-nickel-trim', 'Towel bar': 'towel-bar-brushed-nickel-towel-bar', 'Toilet paper holder': 'toilet-paper-holder-brushed-nickel-holder', Sconces: 'sconces-brushed-nickel-globe-sconce' },
  gold: { 'Kitchen faucet': 'kitchen-faucet-brass-faucet', 'Sink faucet': 'sink-faucet-brushed-gold-faucet', 'Tub/shower trim': 'tub-shower-trim-brushed-gold-trim', 'Towel bar': 'towel-bar-brass-towel-bar', 'Toilet paper holder': 'toilet-paper-holder-brass-holder', Sconces: 'sconces-globe-sconce' },
} satisfies Record<string, Partial<Record<Part, string>>>;

const preset = (id: string, name: string, note: string, picks: Partial<Record<Part, string>>): BuiltIn =>
  ({ id: `preset-${id}`, name, note, picks: Object.fromEntries(Object.entries(picks).map(([k, v]) => [k, s(v)])) });

export const PRESETS: BuiltIn[] = [
  preset('honey-charcoal', 'Honey and charcoal', 'Sealed concrete, honey veneer slabs, charcoal quartz and matte black.', {
    Floor: 'floor-sealed-concrete-slab', 'Bath floor': 'floor-sealed-concrete-slab', 'Wall paint': 'wall-paint-warm-cream',
    Cabinets: 'base-cabinets-honey-veneer-slab-cabinets-no-handles', Cupboards: 'upper-cabinets-honey-veneer-slab-upper-cabinets-no-handles', 'Tall cabinet': 'tall-cabinet-honey-veneer-slab-pantry-no-handles',
    Countertop: 'countertop-charcoal-speckled-quartz', Backsplash: 'backsplash-white-mosaic-tile-1-x-1-in-gray-grout', Vanity: 'vanity-black-shaker-vanity-30-in-',
    'Interior door': 'interior-door-flush-door', 'Closet door': 'closet-door-shaker-closet-doors', ...METAL.black,
  }),
  preset('classic-shaker', 'Classic shaker', 'White shaker cabinets, soapstone, white oak and brushed nickel.', {
    Floor: 'floor-white-oak-engineered-hardwood-7-5-x-72-in-', 'Bath floor': 'floor-travertine-18-x-18-in-', 'Wall paint': 'wall-paint-behr-polar-bear',
    Cabinets: 'base-cabinets-white-base-cabinets', Cupboards: 'upper-cabinets-white-upper-cabinets', 'Tall cabinet': 'tall-cabinet-white-tall-cabinet',
    Countertop: 'countertop-soapstone', Backsplash: 'backsplash-white-subway-tile-3-x-6-in-', Vanity: 'vanity-greige-shaker-vanity-30-in-',
    'Interior door': 'interior-door-two-panel-shaker-door', 'Closet door': 'closet-door-shaker-closet-doors', ...METAL.nickel,
  }),
  preset('mid-century', 'Mid-century walnut', 'Walnut slabs, white terrazzo, green zellige and brass.', {
    Floor: 'floor-wide-european-oak-lvp-9-x-60-in-', 'Bath floor': 'floor-terrazzo-tile-white-24-x-24-in-', 'Wall paint': 'wall-paint-behr-blank-canvas',
    Cabinets: 'base-cabinets-walnut-slab-cabinets-no-handles', Cupboards: 'upper-cabinets-walnut-slab-upper-cabinets-no-handles', 'Tall cabinet': 'tall-cabinet-walnut-slab-pantry-no-handles',
    Countertop: 'countertop-terrazzo-white', Backsplash: 'backsplash-zellige-tile-green-4-x-4-in-', Vanity: 'vanity-walnut-vanity',
    'Interior door': 'interior-door-mid-century-grooved-door-walnut', 'Closet door': 'closet-door-grooved-walnut-closet-doors', ...METAL.gold,
  }),
  preset('farmhouse', 'Modern farmhouse', 'Hickory floors, greige cabinets, honed black granite and matte black.', {
    Floor: 'floor-rustic-hickory-lvp-7-x-48-in-', 'Bath floor': 'floor-slate-12-x-24-in-', 'Wall paint': 'wall-paint-behr-ultra-pure-white',
    Cabinets: 'base-cabinets-greige-cabinets', Cupboards: 'upper-cabinets-greige-cupboards', 'Tall cabinet': 'tall-cabinet-greige-tall-cabinet',
    Countertop: 'countertop-black-granite-honed', Backsplash: 'backsplash-white-subway-tile-3-x-6-in-', Vanity: 'vanity-white-shaker-vanity-30-in-',
    'Interior door': 'interior-door-five-panel-shaker-door', 'Closet door': 'closet-door-five-panel-closet-doors', ...METAL.black,
  }),
  preset('coastal', 'Coastal', 'Whitewashed oak, navy below and white above, white zellige and nickel.', {
    Floor: 'floor-whitewashed-oak-lvp-7-x-48-in-', 'Bath floor': 'floor-zellige-look-tile-white-4-x-4-in-', 'Wall paint': 'wall-paint-behr-breezeway',
    Cabinets: 'base-cabinets-navy-cabinets', Cupboards: 'upper-cabinets-white-upper-cabinets', 'Tall cabinet': 'tall-cabinet-white-tall-cabinet',
    Countertop: 'countertop-white-quartz', Backsplash: 'backsplash-zellige-tile-white-4-x-4-in-', Vanity: 'vanity-navy-shaker-vanity-30-in-',
    'Interior door': 'interior-door-one-panel-shaker-door', 'Closet door': 'closet-door-louvered-closet-doors', ...METAL.nickel,
  }),
  preset('japandi', 'Japandi', 'Pale oak slabs, concrete-look quartz, soft gray-green walls and matte black.', {
    Floor: 'floor-blonde-scandinavian-oak-lvp-7-x-48-in-', 'Bath floor': 'floor-concrete-look-porcelain-gray-12-x-24-in-', 'Wall paint': 'wall-paint-behr-silver-drop',
    Cabinets: 'base-cabinets-oak-slab-cabinets-no-handles', Cupboards: 'upper-cabinets-oak-slab-cupboards-no-handles', 'Tall cabinet': 'tall-cabinet-oak-slab-pantry-no-handles',
    Countertop: 'countertop-concrete-look-quartz', Backsplash: 'backsplash-vertical-stack-tile-white-2-x-8-in-', Vanity: 'vanity-oak-shaker-vanity-30-in-',
    'Interior door': 'interior-door-flush-door', 'Closet door': 'closet-door-shaker-closet-doors', ...METAL.black,
  }),
  preset('desert-modern', 'Desert modern', 'Polished concrete, teak, travertine, saltillo baths and brass.', {
    Floor: 'floor-polished-concrete-slab', 'Bath floor': 'floor-saltillo-terracotta-12-x-12-in-', 'Wall paint': 'wall-paint-behr-swiss-coffee',
    Cabinets: 'base-cabinets-teak-cabinets', Cupboards: 'upper-cabinets-teak-cupboards', 'Tall cabinet': 'tall-cabinet-teak-tall-cabinet',
    Countertop: 'countertop-honed-travertine', Backsplash: 'backsplash-zellige-tile-white-4-x-4-in-', Vanity: 'vanity-teak-vanity-30-in-',
    'Interior door': 'interior-door-walnut-slab-door', 'Closet door': 'closet-door-cane-closet-door', ...METAL.gold,
  }),
  preset('black-white', 'Black and white', 'Black cabinets, white quartz, gray-washed floors, checkerboard baths and brass.', {
    Floor: 'floor-gray-wash-lvp-7-x-48-in-', 'Bath floor': 'floor-black-and-white-checkerboard-12-x-12-in-', 'Wall paint': 'wall-paint-behr-ultra-pure-white',
    Cabinets: 'base-cabinets-black-cabinets', Cupboards: 'upper-cabinets-black-cupboards', 'Tall cabinet': 'tall-cabinet-black-tall-cabinet',
    Countertop: 'countertop-white-quartz', Backsplash: 'backsplash-white-subway-tile-3-x-6-in-', Vanity: 'vanity-white-shaker-vanity-30-in-',
    'Interior door': 'interior-door-black-shaker-door', 'Closet door': 'closet-door-shaker-closet-doors', ...METAL.gold,
  }),
  preset('sage-cottage', 'Sage cottage', 'Sage cabinets, oak butcher block, natural oak floors and brass.', {
    Floor: 'floor-natural-oak-lvp-7-x-48-in-', 'Bath floor': 'floor-cement-look-tile-sage-8-x-8-in-', 'Wall paint': 'wall-paint-warm-cream',
    Cabinets: 'base-cabinets-sage-base-cabinets', Cupboards: 'upper-cabinets-sage-upper-cabinets', 'Tall cabinet': 'tall-cabinet-sage-tall-cabinet',
    Countertop: 'countertop-oak-butcher-block', Backsplash: 'backsplash-white-subway-tile-3-x-6-in-', Vanity: 'vanity-sage-shaker-vanity-30-in-',
    'Interior door': 'interior-door-five-panel-shaker-door', 'Closet door': 'closet-door-five-panel-closet-doors', ...METAL.gold,
  }),
  preset('olive-oak', 'Olive and oak', 'Olive below, oak above, honey oak floors, charcoal concrete and brass.', {
    Floor: 'floor-honey-oak-lvp-7-x-48-in-', 'Bath floor': 'floor-concrete-look-porcelain-gray-12-x-24-in-', 'Wall paint': 'wall-paint-behr-light-french-gray',
    Cabinets: 'base-cabinets-olive-cabinets', Cupboards: 'upper-cabinets-natural-oak-cupboards', 'Tall cabinet': 'tall-cabinet-natural-oak-tall-cabinet',
    Countertop: 'countertop-charcoal-concrete', Backsplash: 'backsplash-zellige-tile-white-4-x-4-in-', Vanity: 'vanity-olive-shaker-vanity-30-in-',
    'Interior door': 'interior-door-three-panel-shaker-door', 'Closet door': 'closet-door-shaker-closet-doors', ...METAL.gold,
  }),
];
