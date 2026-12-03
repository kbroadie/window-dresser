# Window Dresser

Walk through the house in 3D, change its finishes, add furniture and fixtures at their real size, and watch the budget.

**Open it: https://kbroadie.github.io/window-dresser/**

- **Buy** is the catalog. Add, import, compare and sort products there, make textures for them, and watch the budget. Prices only show here.
- **Build** is the house in 3D. Walk around, click a wall, floor or object to change it, and add things from the bar along the bottom.
- **Show** is the same house for looking. Nothing can be changed there, and there are no words or measurements.

The moon and sun button at the top switches between light and dark. Until you use it, the app follows your device.

Everything is saved in your browser. There is no account and no server, and the app never reads a store's website by itself. Free textures and models come from the sites that offer them.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm run dev
```

Open the address it prints, normally http://localhost:5173.

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the app and reloads as you edit |
| `npm test` | Checks placing, walls, quantities, budget, import and share links |
| `npm run build` | Type-checks and builds the site into `dist` |
| `npm run preview` | Serves the built site |

## Deploy

Push to `main`. [The workflow](.github/workflows/deploy.yml) tests, builds and publishes to GitHub Pages in a minute or two.

For a fork, turn it on once under **Settings > Pages > Source > GitHub Actions**. Paths are relative, so any repository name works.

## Add products

Choose **Import** in Buy and paste. The app works out what you pasted and shows what will change before anything is saved.

| Paste | What you get |
| --- | --- |
| Product links, one per line | Store, name, category, and any size or color in the address. Price needs filling in. |
| Pages copied with the bookmark | Name, price, model, size, coverage and photo link |
| CSV or JSON | Whatever is in the file. **CSV template** gives you the columns. |
| A Specifications section | Size, coverage, model and price |
| A backup file | The whole project, replacing what is there |

A product that is already in the catalog is updated, not repeated. Matches are made by id, then model number, then link. Blank fields never erase what you have.

### The bookmark

Store websites don't let other sites read them, so the bookmark runs on the page you are looking at.

1. In **Import**, drag **Copy to Window Dresser** to your bookmarks bar.
2. Open a product page and click the bookmark.
3. Paste into **Import**. You can paste several pages at once.

If a store changes its pages and the bookmark misses something, copy the Specifications section by hand. Paste it into **Import**, or into **Fill in from listing text** while editing a product.

### Starting products

A new project starts from [`src/data/seed.json`](src/data/seed.json) and the house in [`src/data/house.ts`](src/data/house.ts). Build also offers generic samples from [`src/data/samples.ts`](src/data/samples.ts), such as sofas and paint colors, next to your own products. Changing any of them doesn't affect a project already saved in a browser.

## Get around

| | Mouse and keyboard | Touch |
| --- | --- | --- |
| Run | W A S D | The stick at the bottom left |
| Walk, crouch, jump | Shift, Ctrl, Space | |
| Look | Click, then move the mouse. Esc gives it back | Drag |
| Doors | E | They open as you walk up |
| Go to another room | The room name, or M | The room name |
| Take the roof off | The layers button, or V | The layers button |
| From above | Drag to move, right-drag to tilt, scroll to zoom | Drag to move, pinch to zoom, twist to turn |

The mouse and keyboard work as they do in Counter-Strike, with the same speeds and the same sensitivity scale. The keyboard button lists every key and has the sensitivity. Your eyes are 66 in. up.

Browsers close the tab on Ctrl + W, which is also crouching and running forward. In full screen, Chrome and Edge leave those keys to the app. Otherwise the browser asks before closing.

Without a mouse, the arrow keys move and turn, and Page Up and Page Down look up and down.

The compass turns the view from above. Click it for a quarter turn, or drag the needle to where you want north. The starting plan is drawn with south at the top. For a house that faces another way, change `NORTH` in [`src/data/house.ts`](src/data/house.ts).

## Doors and light

Three buttons on the left work in Build and Show, on foot and from above.

- **Doors** (O) holds every door open. Otherwise E opens or shuts the one in front of you. On a phone, each one opens as you walk up to it and shuts behind you.
- **Shading** (H) turns off sun, shadows and dark corners, so everything gets the same light. Use it to compare colors.
- **Sun** (T) sets the date and time in Palm Springs, CA, and puts the sun where it is then. The strip under the time shows night, sunrise and sunset. The clock button uses the date and time there now.

The settings stay on your device. They aren't part of the project, and they don't change what you share. To use another place, change the latitude, longitude and time zone at the top of [`src/model/sun.ts`](src/model/sun.ts).

## Change finishes

Click a wall, floor, ceiling, door, window or object. What it can be made of shows along the bottom, and one click changes it.

- **How much to change**: only this one, the whole room, or the whole house.
- **Tile** can be laid straight, half-bond, diagonal or as a checkerboard, and turned.
- **Paint brush**: choose a finish first, then click everything that should have it.
- **Part of a wall** can have its own finish, such as an accent wall or a backsplash. It is the last button under Surfaces.

## Add and move things

Choose a kind of thing along the bottom, then a product, and point at where it goes. It is outlined in green where it fits and red where it doesn't, with the reason. Click to set it down. On a phone, tap or drag, then press the check mark.

- It snaps to every 6 in., lines up with walls and neighbors, and shows how far away they are.
- Sofas, vanities, toilets, cabinets and appliances turn their back to a wall. Lights go on the ceiling, mirrors on walls and faucets on counters.
- Pick something to move, turn, flip, copy, lock, resize or take it out. With a mouse, look at it and press E. On a phone, or with the roof off, drag it.
- The tub starts out locked, so unlock it to move it.

| Key | What it does |
| --- | --- |
| Left click | Pick something, or set down what you hold |
| Right click | Put it away |
| E | Pick up what you are looking at |
| Enter | The same as a click. Again to pick it up, even a door, window or wall |
| 1 to 7 | The buttons along the bottom. Again for the next kind |
| Scroll, or [ and ] | Change the product |
| Q | What you held before |
| R, Shift + R | Turn right, turn left |
| Shift + scroll | Turn it a little |
| F | Flip it, or lay tile another way |
| C | Copy it, or pick up its finish |
| G | Take it out |
| Tab | Hold to see everything in the room |
| B | Buy, and back again |
| Shift + arrow keys | Move 1 in. |
| Shift + click, Alt + click | Keep another in hand, or set it down even if something is in the way |
| Ctrl + Z, Ctrl + Y | Undo, redo |
| Esc | Give the mouse back, then let go |

The list button shows everything in the room, for finding things you can't see. It also has the room's name, notes and saved looks.

## Change walls, doors and windows

They are under **Doors & windows** in the bar along the bottom.

- **Add** a door, sliding door, closet door, window, open doorway or wall, then point at where it goes.
- **Slide a wall**: click it, then the arrows button. The rooms on both sides change size, and whatever stands against the wall goes with it.
- **Take out a wall** with the red button next to it.

Doors open as you walk up to them.

## Looks

Save how a room looks with the layers button in the list, then try something else. You can compare two looks side by side and go back to either one.

## Textures

Choose **Make a texture** on any product.

- **From a photo**: mark the four corners of one tile or one pattern repeat, and enter its real width. The app straightens it, evens out the light and blends the edges so it repeats.
- **Draw one**: terrazzo, limestone, marble, checker, wood, palm leaves and others, in your colors.

Textures repeat at their real size. A 24 x 12 in. tile is always 24 x 12 in. next to a 60 in. tub.

Drawn textures travel in share links. Photo textures stay on your device and in backup files.

## Free textures and 3D models

**Free library** has about 1,700 textures and 3D models from places that don't ask for an account. Open it three ways:

- **In Build**, it is next to your products along the bottom. Pick something and it is in your hand, or on the wall.
- **In Buy**, the books button adds things to your catalog.
- **While editing a product**, the same button changes how that product looks in 3D. Its price, size and link stay the same.

| Source | What it has here | Where the files come from |
| --- | --- | --- |
| [Poly Haven](https://polyhaven.com) | Textures and realistic models | Its own server, when you pick one |
| [ambientCG](https://ambientcg.com) | Textures | Its own server |
| [3DAssets](https://3dassets.dev) | Simple models, with many cabinets and appliances | Its own server |
| [Grab3D](https://grab3d.com) | Models | Smaller copies in [`public/library`](public/library) |
| [Lazy Textures](https://lazytextures.net) | Textures and models | Smaller copies in [`public/library`](public/library) |

All five give their files away under [CC0](https://creativecommons.org/publicdomain/zero/1.0/), so nothing is owed for using them. The last two are copied because browsers aren't allowed to read them from another site.

Models are fitted to the size of the product they stand for. Some textures don't say how big they are, so their size was judged by eye. Those say "About", and you can correct the width while editing the product.

Anything you have used is kept for later, so it still shows without a connection.

### Files from anywhere else

**Open a file** in the library reads downloads from any other site:

- a 3D model as a GLB file, or a zip with one glTF or GLB model in it
- a picture of a texture
- a zip of texture maps, the way most texture sites give them

FBX, OBJ and Blender files can't be read. More places with no account: [Kenney](https://kenney.nl/assets/furniture-kit), [Quaternius](https://quaternius.com), [Poly Pizza](https://poly.pizza), [cgbookcase](https://www.cgbookcase.com) and [ShareTextures](https://www.sharetextures.com). Check the license of what you take. Files you open stay on your device and in backup files, and share links leave them out.

### Refresh the library

What is in it is chosen in [`scripts/library/picks.mjs`](scripts/library/picks.mjs). After changing that, or to look for new things, run:

```
npm install --no-save sharp @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
node scripts/library/build.mjs --fresh
```

The first run downloads a lot and takes a while. Later ones reuse what they can.

## Quantities and budget

- Flooring is square feet plus 10% for waste, rounded up to whole boxes. The same floor in several rooms is added up first, then rounded once.
- Paint assumes 350 sq ft per gallon and 2 coats.
- Sales tax starts at 9.25%. Tax, waste, coats and budgets are under **Budget** in Buy.

Room sizes are estimates. Measure before you order.

## Backup and sharing

- **Settings > Download backup** saves everything in one file. Clearing your browser's data deletes the project, so do this now and then.
- **Settings > Reset the house** puts the house back to how it is now and keeps your products and saved looks. **Reset everything** starts the whole app over.
- **Share**, in the list in Build, copies a link to the whole house as it is now. Whoever opens it can walk through it, but can't change yours. The house is in the link itself. Prices aren't shown, but they are in the link.
- On an iPhone, use Share > Add to Home Screen. Safari can clear a website's data after a week without a visit, and an app on the Home Screen is exempt.

## How the code is laid out

| Folder | Contents |
| --- | --- |
| `src/model` | The house, products, placing and turning, walls, quantities, budget and fit checks, all in inches |
| `src/world` | The 3D view, made with [three.js](https://threejs.org): the house, furniture, materials, light and camera |
| `src/modes/build` | The tools and buttons around the 3D view |
| `src/io` | Import, backup, share links and the bookmark |
| `src/library` | The free library, and reading files you open |
| `src/textures` | Photo and drawn textures, and tile layouts |
| `src/render` | Small drawings of products |
| `src/modes/buy`, `src/dialogs`, `src/components` | The other screens |
| `public/library/home` | Seamless pictures of the surfaces the house has now, at real size. `src/world/materials.ts` says how big each one is |
| `scripts/library` | Makes the free library's list and smaller copies |

The model knows nothing about 3D. While you point, a tool works out what the house would be if you let go, and the 3D view redraws only what is different.
