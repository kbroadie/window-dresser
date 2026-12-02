/**
 * What goes in the free library, out of everything the sources offer: things that suit a house.
 * `id` takes something as it is, `id@90` turns its front to face you, `id[30x20x10]` gives its real
 * width, depth and height in inches when the source doesn't, and `id=Name` names it.
 */

const list = (text) => text.trim().split('\n').flatMap((line) => {
  const at = line.indexOf(':'), key = line.slice(0, at).trim();
  return line.slice(at + 1).split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const [, id, turn, size, name] = /^([^@=[]+)(?:@(-?\d+))?(?:\[([\d.x]+)\])?(?:=(.+))?$/.exec(s);
    return { id: id.trim(), key, ...(turn && { turn: Number(turn) }), ...(size && { size: size.split('x').map(Number) }), ...(name && { name: name.trim() }) };
  });
});

/* ---------- Poly Haven ---------- */

/** Categories of texture, by how they start, and the kind of material each one is here. */
export const polyTextures = [
  [/^Wood\/Boards & Planks\/(Finished|Parquet|Painted|Bamboo|Clapboard|Raw)/, 'wood'],
  [/^Wood\/(Veneer|Engineered)/, 'wood'],
  [/^Ceramic\/(Glazed|Quarry|Terracotta|Terrazzo)/, 'tile'],
  [/^Stone\/Slabs & Tiles\/(Granite|Marble|Mixed|Polished|Slate|Sandstone|Flagstones)/, 'stone'],
  [/^Brick & Block\/(Clay|Concrete Block & Paver\/(Concrete Brick|Herringbone))/, 'brick'],
  [/^Brick & Block\/Concrete Block & Paver\/(Facade|Interlocking)/, 'tile'],
  [/^Concrete\/(Plaster & Stucco\/(Bare|Painted|Decorative|Clay)|Cast Walls & Floors\/(Trowel|Painted|Board))/, 'plaster'],
  [/^Textiles & Leather\/Carpet/, 'carpet'],
  [/^Textiles & Leather\//, 'fabric'],
  [/^Plastic & Rubber\/Vinyl/, 'tile'],
];
export const polySkip = /roof|moss|crack|broken|damaged|decrepit|aerial|climbing|debris|cliff|shutter|peeling|castle|medieval|coral|tatami_mat_borderless|asbestos|chipped|dirty|hacked|rebar|grass|church|fort_|slate_driveway|stone_pathway|scuba|caban|jogging|polar|bi_stretch|terlenka/;

export const polyModels = list(`
Bed: GothicBed_01, vintage_day_bed, old_bed_frame
Armchair: ArmChair_01, mid_century_lounge_chair, modern_arm_chair_01, chinese_armchair[23x22x43]
Chair: dining_chair_02, GreenChair_01, SchoolChair_01, WoodenChair_01[21x20x70], gallinera_chair, painted_wooden_chair_01, painted_wooden_chair_02[20x21x40], plastic_monobloc_chair_01, Rockingchair_01, bar_chair_round_01, chinese_stool, folding_wooden_stool, metal_stool_01, metal_stool_02, metal_stool_03, painted_wooden_stool, wooden_stool_01, wooden_stool_02[24x17x17], Ottoman_01, painted_wooden_bench
Sofa: Sofa_01, sofa_02, sofa_03, chinese_sofa, painted_wooden_sofa
Dresser: chinese_cabinet[33x14x74], chinese_commode[78x20x35], modern_wooden_cabinet, painted_wooden_cabinet, painted_wooden_cabinet_02[29x21x75], vintage_cabinet_01[70x23x77], GothicCabinet_01[56x36x76], GothicCommode_01, drawer_cabinet, vintage_wooden_drawer_01, WoodenTable_03=Wooden Sideboard
Bookcase: Shelf_01, painted_wooden_shelves, steel_frame_shelves_01[43x20x84], steel_frame_shelves_02, steel_frame_shelves_03, wooden_bookshelf_worn, wooden_display_shelves_01@-90[42x14.6x61]
Coffee table: CoffeeTable_01, coffee_table_round_01, modern_coffee_table_01@90[47x23.6x15.4], modern_coffee_table_02, industrial_coffee_table, gothic_coffee_table, chinese_tea_table, WoodenTable_01=Wooden Coffee Table, WoodenTable_02=Wooden Side Table, side_table_01, side_table_tall_01, small_wooden_table_01
Desk: metal_office_desk, SchoolDesk_01, ClassicConsole_01, chinese_console_table
Dining table: dining_table[76x47x30], gallinera_table, painted_wooden_table[79x37x30], round_wooden_table_01[48x48x30], round_wooden_table_02, wooden_table_02, wooden_picnic_table, outdoor_table_chair_set_01
Nightstand: ClassicNightstand_01, painted_wooden_nightstand
Ceiling light: modern_ceiling_lamp_01, Chandelier_01, Chandelier_02, Chandelier_03, chinese_chandelier, lantern_chandelier_01, caged_hanging_light, hanging_industrial_lamp
Ceiling fan: ceiling_fan
Sconces: industrial_wall_lamp, industrial_wall_sconce
Table lamp: desk_lamp_arm_01@90[24x8x35], industrial_pipe_lamp, vintage_oil_lamp, wooden_lantern_01, Lantern_01
Plant: potted_plant_04, potted_plant_02, planter_box_01, planter_box_02, planter_box_03, planter_pot_clay
Mirror: ornate_mirror_01
Wall art: fancy_picture_frame_01, fancy_picture_frame_02, hanging_picture_frame_01, hanging_picture_frame_02, hanging_picture_frame_03, wall_clock, vintage_telephone_wall_clock, dartboard
Range: electric_stove
Decor: ceramic_vase_01, ceramic_vase_02, ceramic_vase_03, ceramic_vase_04, antique_ceramic_vase_01, brass_vase_01, brass_vase_02, brass_vase_03, brass_vase_04, mantel_clock_01[13.5x5x6.3], alarm_clock_01[5.2x2.6x6.9], standing_picture_frame_01@-90[8x4x10], standing_picture_frame_02@90[8.5x4x10.5], marble_bust_01, horse_statue_01, carved_wooden_elephant, lambis_shell, throw_pillows_01, brass_candleholders, wooden_candlestick, wooden_bowl_01, wooden_bowl_02, carved_wooden_plate, tea_set_01, jug_01, brass_goblets, wooden_cutting_board, brass_pan_01, brass_pot_01, pot_enamel_01, ceramic_pot[13x10x7.5], wine_bottles_01, vintage_electric_kettle, vintage_microwave[22x15x11], Television_01, television_02, boombox, classic_laptop[13x9.5x10.5], gaming_console, vintage_suitcase, wicker_basket_01, wicker_basket_02, Ukulele_01, katana_stand_01, book_encyclopedia_set_01
Other: vintage_grandfather_clock_01[24.6x16.8x86], chinese_screen_panels, scandinavian_masonry_heater, barrel_stove, CoffeeCart_01, metal_trash_can, stone_fire_pit, concrete_cat_statue, garden_gnome, wooden_crate_01
`);

/* ---------- ambientCG ---------- */

/** Kind of material, how many of the best liked to take, and how wide a picture is in inches when the source doesn't say. */
export const ambient = {
  'Wood Floor': ['wood', 60, 72], Wood: ['wood', 50, 40], Planks: ['wood', 24, 60], 'Painted Wood': ['wood', 12, 40], 'Wood Siding': ['wood', 8, 60], Bamboo: ['wood', 6, 48], Cork: ['wood', 4, 24], Chipboard: ['wood', 3, 40],
  Tiles: ['tile', 110, 40], Porcelain: ['tile', 3, 40], 'Glazed Terracotta': ['tile', 3, 40], 'Office Ceiling': ['tile', 6, 144],
  Marble: ['stone', 26, 60], Terrazzo: ['stone', 21, 24], Travertine: ['stone', 14, 48], Onyx: ['stone', 15, 60], Granite: ['stone', 14, 40], 'Paving Stones': ['stone', 24, 72],
  Bricks: ['brick', 50, 48], 'Painted Bricks': ['brick', 5, 60],
  'Painted Plaster': ['plaster', 18, 60], Plaster: ['plaster', 7, 60], Concrete: ['plaster', 24, 72],
  Fabric: ['fabric', 60, 12], Leather: ['fabric', 24, 14], Wicker: ['fabric', 12, 14],
  Carpet: ['carpet', 16, 24], Tatami: ['carpet', 6, 98],
  Wallpaper: ['pattern', 6, 30],
};

/** Real widths of one picture in inches, judged from the tiles or boards in it, where the source doesn't say. */
export const ambientWidth = {
  Tiles040: 64, Tiles036: 42, Tiles052: 48, Tiles045: 60, Tiles032: 30, Tiles020: 40, Tiles010: 72, Tiles012: 48, Tiles035: 30, Tiles054: 48, Tiles051: 40, Tiles027: 36, Tiles081: 32, Tiles028: 48, Tiles133A: 24, Tiles079: 24, Tiles008: 48, Tiles029: 36, Tiles049: 60, Tiles053: 36, Tiles132A: 28, Tiles055: 24, Tiles030: 36, Tiles014: 36, Tiles039: 48, Tiles050: 48, Tiles011: 48, Tiles022: 28, Tiles058: 24, Tiles015: 48, Tiles062: 24, Tiles034: 32, Tiles013: 48, Tiles129B: 15, Tiles024: 30, Tiles060: 24, Tiles082: 24, Tiles057: 36, Tiles026: 48, Tiles033: 36, Tiles046: 36, Tiles009: 48, Tiles017: 40, Tiles041: 48, Tiles037: 30, Tiles047: 48, Tiles025: 28, Tiles056: 24, Tiles080: 20, Tiles021: 24, Tiles016: 32, Tiles031: 36, Tiles006: 18, Tiles059: 32, Tiles018: 40, Tiles004: 32, Tiles111: 30, Tiles061: 24, Tiles005: 32, Tiles135A: 36, Tiles115: 60,
  WoodFloor007: 40, WoodFloor064: 60, WoodFloor008: 48, WoodFloor005: 48, WoodFloor014: 48, WoodFloor024: 30, WoodFloor004: 48, WoodFloor010: 48, WoodFloor011: 48, WoodFloor025: 48, WoodFloor016: 48, WoodFloor015: 48, WoodFloor012: 48, WoodFloor003: 60, WoodFloor009: 60, WoodFloor020: 30, WoodFloor023: 48, WoodFloor062: 60, WoodFloor006: 48, WoodFloor018: 48, WoodFloor026: 40, WoodFloor070: 48, WoodFloor022: 48, WoodFloor017: 48, WoodFloor021: 48, WoodFloor019: 48, WoodFloor029: 60,
  Planks008: 44, Planks003: 40, Planks009: 56, Planks004: 48, Planks016: 50, Planks005: 32,
  Bricks097: 38, Bricks084: 54, Bricks019: 48, Bricks023: 27, Bricks022: 33, Bricks005: 35, Bricks101: 48, Bricks034: 72, Bricks042: 40, Bricks037: 43, Bricks030: 64, Bricks025: 38, Bricks036: 60, Bricks031: 60, Bricks050: 36, Bricks091: 50, Bricks026: 33, Bricks024: 48, Bricks012: 40,
  PavingStones081: 36, PavingStones111: 48, PavingStones037: 48, PavingStones136: 48, PavingStones075: 40, PavingStones109: 72, PavingStones029: 48,
  WoodSiding009: 48, WoodSiding005: 50, WoodSiding006: 40, WoodSiding008: 48, WoodSiding007: 48, WoodSiding001: 48, WoodSiding003: 48,
};
export const ambientSkip = /^(Tiles133D|PavingStones(036|053|131|067|069)|OfficeCeiling00[56])$/;

/* ---------- 3DAssets ---------- */

export const packs = ['bedroom-and-living-room-furniture', 'home-appliances-and-utility', 'fitted-kitchen-and-bathroom-builder', 'cozy-home-interiors', 'garden-centre-and-florist', 'downtown-office-interiors'];
export const assets3d = list(`
Bed: 38770, 38771, 38772, 38773, 38775, 38774, 17185=Cozy Double Bed, 17186=Cozy Single Bed, 17199=Cozy Bunk Bed, 17200
Sofa: 38777, 38778, 38779, 38783, 17134=Cozy Sofa Two Seat, 17137=Cozy Sofa Three Seat, 16990, 16989, 16992
Armchair: 38780, 38782, 38787, 17138=Cozy Armchair, 17207, 17225, 16988
Chair: 38784, 38785, 38786, 38788, 38781, 17139, 17173=Cozy Dining Chair, 17175, 17203, 16979, 16981, 16982, 16984, 16986, 16985, 16987, 16991, 16994, 16983, 16995
Coffee table: 38790, 38789, 38793, 38794, 17140=Cozy Coffee Table, 17141=Cozy Side Table
Dining table: 38791, 38792, 17172=Cozy Dining Table, 17012, 17013, 17778, 17783
Desk: 38795, 38800, 38809, 17202, 17213, 16964, 16968, 16967, 16963, 16965, 16970, 17210, 17221
Nightstand: 17187, 16998, 16996
Dresser: 38806, 38807, 38805, 38804, 38811, 17188, 17189, 17145=TV Unit, 16999, 17000, 17001, 17003
Bookcase: 38810, 17004, 17008, 17215, 17223, 17859, 14159, 17156
Floor lamp: 38797, 38796, 17143
Table lamp: 38799, 38798, 17144, 17038
Ceiling light: 38801, 38802
Sconces: 38803
Mirror: 17154, 17889, 17891
Curtains: 38813, 38815, 17155, 17208
Rug: 38814, 38812, 17142, 17205, 17197
Plant: 17149, 17150, 17198, 17220, 17748, 17749
Wall art: 17153, 17019, 17021, 17890, 17231
TV: 17147, 17024
Decor: 38816, 38817, 17151, 17152, 17148, 17157, 17159, 17178, 17179, 17180, 17181, 17182, 17184, 17174, 17211, 17212, 17214, 17219, 17230, 17029, 17031, 17033, 14119, 14120, 14122, 14121, 14124, 14126, 14125, 14127, 14128, 14129, 14130, 14131, 14132, 14135, 14136, 14100, 14048
Refrigerator: 14034, 14036, 14035, 14037, 14038, 14040, 14044, 14046, 14175, 17169=Cozy Fridge
Range: 14064, 14074, 14179, 17165=Cozy Oven
Range hood: 14087, 14089, 14094
Dishwasher: 14103, 14109, 14110
Washer: 14050, 14054, 14058, 14178
Dryer: 14053, 14052, 14055
Kitchen sink: 14111, 14112, 14113, 14114
Kitchen faucet: 14115, 14116, 14117, 14118
Base cabinets: 17803, 17802, 17804, 17808, 17809, 17805, 17807, 17806, 17811, 17813, 17810, 17812, 17814, 17815, 17817, 17928, 17856, 17855, 17857, 17858, 17176=Cozy Kitchen Island, 17161=Cozy Base Cabinet, 17162=Cozy Drawer Base, 17164=Cozy Sink Unit, 14166
Upper cabinets: 17818, 17819, 17822, 17821, 17820, 17823, 17824, 17827, 17826, 17825, 17829, 17830, 17929, 17163=Cozy Wall Cabinet
Tall cabinet: 17831, 17832, 17833, 17834, 17835, 17836, 17837, 17838, 17840, 14165, 17887
Tub: 17865, 17866, 17867, 17868, 17869, 17191=Cozy Bath
Toilet: 17870, 17871, 17873, 17875, 17888, 17194=Cozy Toilet
Vanity: 17883, 17884, 17885, 17886, 17876, 17877, 17930, 17195=Cozy Basin Unit
Sink faucet: 17901, 17902
Tub/shower trim: 17900, 17903, 17904, 17905
Tub door: 17899, 17897, 17898, 17894, 17895, 17896, 17192=Cozy Shower Cubicle
Other: 38808, 17190, 17136, 17108=Fireplace Wall, 17158, 17160, 17183, 17193, 17201, 17209, 17216, 17217, 17218, 17226, 17227, 16993, 17009, 14043, 14049, 14059, 14061, 14062, 14138, 14140, 14141, 17906, 14145, 14147, 14146, 14148, 14149, 14152, 14154, 14155, 14157, 14158, 17796, 17739, 17781=Patio Umbrella, 17757
`);

/* ---------- Grab3D ---------- */

export const grab = list(`
Bed: bed, single-bed, canopy-bed, bunk-bed, murphy-bed, baby-crib
Sofa: sofa, chesterfield-sofa, corner-sofa
Armchair: armchair, wingback-chair, papasan-chair, bean-bag-chair, rocking-chair
Chair: dining-chair, office-chair, gaming-chair, conference-chair, bar-stool, stackable-school-chair, pouf, bench
Coffee table: coffee-table, side-table, round-table
Dining table: dining-table, kitchen-table-set, cafe-table, patio-set, picnic-table, diner-booth
Desk: office-desk, standing-desk, vanity-table, kids-desk-and-chair
Nightstand: nightstand
Dresser: dresser, wardrobe, tv-stand, drawer-unit, changing-table, filing-cabinet
Bookcase: bookshelf, ladder-shelf, shelf-unit, kids-bookshelf, wine-rack
Floor lamp: floor-lamp
Table lamp: table-lamp, desk-lamp, lava-lamp
Ceiling light: ceiling-lamp, chandelier, hanging-light-bulb
Ceiling fan: ceiling-fan
Mirror: bathroom-mirror
Curtains: curtains, blinds, shower-curtain
Rug: rug, bath-mat
Wall art: wall-art, wall-clock, cuckoo-clock, cork-board
Plant: monstera-plant, snake-plant, bonsai-tree, potted-cactus, aloe-vera, orchid, succulent, herb-pot, houseplant-set, flower-planter
Refrigerator: refrigerator
Range: oven
Range hood: range-hood
Washer: washing-machine
Base cabinets: kitchen-island, kitchen-counter, kitchen-sink, bar-counter
Upper cabinets: kitchen-cabinet
Tub: bathtub, clawfoot-bathtub, hot-tub
Toilet: toilet, bidet
Vanity: bathroom-sink
Tub door: shower-cabin
Sink faucet: faucet
Decor: vase, cushion, candle, candlestick, globe, alarm-clock, picture-frame, jewelry-box, hourglass, book-stack, cookie-jar, turntable, retro-radio, rotary-phone, typewriter, smart-speaker, speaker, laptop, computer-monitor, snow-globe, fish-bowl, fish-tank, ship-in-a-bottle, tissue-box, soap-dispenser, toothbrush-holder, electric-fan, coffee-machine, kitchen-blender, microwave, toaster, tea-kettle, electric-kettle, teapot, knife-block, cooking-pot, dutch-oven, pots-and-pans, dish-rack, cutting-board, mixing-bowl, table-setting
Tall cabinet: bathroom-cabinet
Other: full-length-mirror, television=TV on a Stand, retro-tv, medicine-cabinet, coat-rack, grandfather-clock, fireplace, radiator, laundry-basket, towel-rack, umbrella-stand, cat-tree, cat-bed, dog-bed, upright-piano, grand-piano, doll-house, patio-umbrella, porch-swing, sun-lounger, hammock, gas-grill, kettle-grill, fire-pit, bird-bath, pizza-oven, sauna
`);

/* ---------- Lazy Textures ---------- */

/** How wide one picture is, in inches, judged from the planks, tiles or grain in it. The source doesn't say. */
export const lazyMaterials = list(`
tile: FloorTiles, Concrete_Tiles01, Tiles01, Tiles_Black01, Tiles_Black02, Tiles_Black04, Tiles_Blue01, Tiles_Blue03, Tiles_Blue04, Tiles_Green01, Tiles_Green02, Tiles_Green04, Tiles_Red02, Tiles_Yellow02, Tiles_Yellow04, White_tiles01, Tileswall01
wood: Wood01, Wood03, Wood04, WoodTiles09, WoodTiles10, WoodTiles12, Wood_Tiles01, Wood_Tiles02, Wood_Tiles03, Wood_Tiles04, Wood_Tiles07, Wood_Tiles09
stone: Marble02, Marble03, Marble06, Marble08, Marble09, Marble10, Marble11, Black_terrazzo01, Blue_terrazzo01, Gray_terrazzo01, Gray_terrazzo02, Gray_terrazzo03, Green_terrazzo01, Terazzo03=Terrazzo 03, Terazzo04=Terrazzo 04, Terrazzo01, Terrazzo02
brick: Brickwall01, StoneTiles05
fabric: BlueFabric01, Felt01, Fabric01
plaster: Plaster01, WhiteWall, YellowPlaster, concretewall03=Concrete Wall 03, ConcreteWaveWall=Concrete Wave Wall
`);
export const lazyWidth = {
  FloorTiles: 96, Concrete_Tiles01: 48, Tiles01: 72, Tiles_Black01: 24, Tiles_Black02: 24, Tiles_Black04: 24, Tiles_Blue01: 24, Tiles_Blue03: 24, Tiles_Blue04: 24, Tiles_Green01: 24, Tiles_Green02: 24, Tiles_Green04: 30, Tiles_Red02: 24, Tiles_Yellow02: 24, Tiles_Yellow04: 24, White_tiles01: 48, Tileswall01: 28,
  Wood01: 48, Wood03: 48, WoodTiles09: 48, WoodTiles10: 72, WoodTiles12: 48, Wood_Tiles01: 60, Wood_Tiles02: 60, Wood_Tiles03: 60, Wood_Tiles04: 60, Wood_Tiles07: 60, Wood_Tiles09: 48,
  Marble02: 60, Marble03: 60, Marble06: 60, Marble08: 60, Marble09: 60, Marble10: 60, Marble11: 60, Black_terrazzo01: 24, Blue_terrazzo01: 24, Gray_terrazzo01: 24, Gray_terrazzo02: 24, Gray_terrazzo03: 24, Green_terrazzo01: 24, Terazzo03: 24, Terazzo04: 24, Terrazzo01: 24, Terrazzo02: 24,
  Brickwall01: 48, StoneTiles05: 60, BlueFabric01: 12, Felt01: 24, Fabric01: 12, Plaster01: 60, WhiteWall: 60, YellowPlaster: 60, concretewall03: 72,
};

/** Colors for models that come without any. */
export const lazyPlain = {
  basket04: { name: 'Black', color: [0.05, 0.05, 0.05], roughness: 0.5 }, DecorationPot01: { name: 'Clay', color: [0.78, 0.71, 0.62], roughness: 0.85 },
  Pot02: { name: 'Glaze', color: [0.86, 0.87, 0.87], roughness: 0.4 },
};

export const lazyModels = list(`
Sofa: Sofa01@90[126x73x29]
Armchair: Chair01[29x26x28.5]
Coffee table: Table01[47x47x16]=Round Coffee Table, basket04@90[32x24x18]=Wire Side Tables
Dining table: Table02[84x39x29.7]=Industrial Table, Table05[54x38x29]=Wood and Metal Table
Desk: Desk01[79x32x28.6], Desk03[60x40x29.5]
Bookcase: shelf02[26x25x24]=Open Shelf
Table lamp: Lamp03[5.5x5.5x14.5]
Floor lamp: Lamp07[9.5x9.5x59]
Ceiling light: Lamp05[3x3x38]=Tube Pendant, Lamp04[48x4x36]=Linear Pendant
Mirror: Mirror01[30x1x30]
Curtains: curtain01[52x8x84], curtain02[52x8x84]
Wall art: PictureFrame01[40x0.6x24], WallShelf01[24x17x7]
Decor: DecorationPot01[9.3x2.7x10]=Ring Vase, DecorationPot02@90[10x4.3x9.3]=U Vase, Pot02[7x7x10]=Bottle Vase, Pot03[7x7x10]=Terrazzo Vase, Candle01[5x5x2.2], basket02[11x11x16]=Tiered Tray
`);
