# Window Dresser

Choose finishes, fixtures and appliances for a remodel one room at a time, see them drawn to scale, and watch the budget.

**Open it: https://kbroadie.github.io/window-dresser/**

- **Buy** is the catalog. Add, import, compare and sort products there, make textures for them, and watch the budget. Prices only show here.
- **Build** is the house. Pick a room, then click or drag products onto the drawing. The list button opens everything in the room.
- **Showroom** is for looking. Click a room to go in and use the arrows to turn around. Nothing can be changed there, and the drawings have no words or measurements.

The moon and sun button at the top switches between light and dark. Until you use it, the app follows your device.

Everything is saved in your browser. There is no account and no server, and the app never reads a store's website by itself.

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
| `npm test` | Checks the quantities, budget, import and share links |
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

A new project starts from [`src/data/seed.json`](src/data/seed.json) and the rooms in [`src/data/rooms.ts`](src/data/rooms.ts). Changing them doesn't affect a project already saved in a browser.

## Move and turn things

Work from the floor plan or facing a wall. Point at any button to see what it does.

- **Move**: drag it, with a mouse or a finger. It snaps to every 6 in. and to walls and neighbors. Hold Alt to move it freely. A vanity, toilet, tub, cabinet or appliance turns its back to a wall you drag it to.
- **Distances** to whatever is nearest on each side show while you drag and while something is selected.
- **Doors and windows** move the same way, along a wall or onto another one. Add them with the plus button at the top of the list.
- **Wallpaper, surrounds and backsplashes** move when you face their wall. Select one first, then drag it. They don't follow a tub or vanity you move.
- **Turn**: click the round handle for a quarter turn, or drag the handle around. Mirrors, lights and other wall pieces change walls instead.
- **Flip** swaps left and right, such as which end of the tub has the drain.
- **Lock** keeps something where it is. The tub starts out locked, so unlock it to move it.

| Key | What it does |
| --- | --- |
| Arrow keys | Move 1 in. |
| Shift + arrow keys | Move 6 in. |
| R, Shift + R | Turn right, turn left |
| Ctrl + Z, Ctrl + Y | Undo, redo |
| Esc | Let go of the selection |

To face a wall, click N, E, S or W around the floor plan. The arrows above the drawing go to the next wall.

The house button above the drawing shows every room from above. Click a room to open it, or drop a product on one.

## Turn the view

The compass turns every view from above, in Build and in the Showroom: the house, each floor plan and the small map in Buy. Click it for a quarter turn, or drag the needle to where you want north. It only changes how things are drawn, so nothing in the house moves. The app remembers it on this device.

The starting plan is drawn with south at the top. For a house that faces another way, change `NORTH` in [`src/data/rooms.ts`](src/data/rooms.ts).

## Edit the house plan

Choose the house button in Build, then the pencil. **Done** finishes.

- **Move a room**: drag it. It lines up with the walls of other rooms.
- **Move a wall**: pick a room and drag one of its round handles. Rooms that share that wall change too. To change one room only, turn off the button with the two arrows.
- **Type a size**, name, kind of room or ceiling height in the list drawer.
- **Add a room** with the plus in the room chooser, the map button. **Delete** one with the trash button in the list drawer. A new room starts below the house, ready to drag into place.

Whatever stands against a wall goes with it when the wall moves. Everything else stays where it was. Rooms that overlap turn red. Rooms are rectangles, so draw an L-shaped one as two.

Doors and windows move in each room's own floor plan.

## Textures

Choose **Make a texture** on any product.

- **From a photo**: mark the four corners of one tile or one pattern repeat, and enter its real width. The app straightens it, evens out the light and blends the edges so it repeats.
- **Draw one**: terrazzo, limestone, marble, checker, wood, palm leaves and others, in your colors.

Textures repeat at their real size. A 24 x 12 in. tile is always 24 x 12 in. next to a 60 in. tub.

Drawn textures travel in share links. Photo textures stay on your device and in backup files.

## Quantities and budget

- Flooring is square feet plus 10% for waste, rounded up to whole boxes. The same floor in several rooms is added up first, then rounded once.
- Paint assumes 350 sq ft per gallon and 2 coats.
- Sales tax starts at 9.25%. Tax, waste, coats and budgets are under **Budget** in Buy.

Room sizes marked as scaled from the floor plan are estimates. Measure before you order.

## Backup and sharing

- **Settings > Download backup** saves everything in one file. Clearing your browser's data deletes the project, so do this now and then.
- **Share** in Build copies a link to one room. The whole room is in the link itself. Prices aren't shown to whoever opens it, but they are in the link.
- On an iPhone, use Share > Add to Home Screen. Safari can clear a website's data after a week without a visit, and an app on the Home Screen is exempt.

## How the code is laid out

| Folder | Contents |
| --- | --- |
| `src/model` | Rooms, the house plan, products, moving and turning, quantities, budget and fit checks, all in inches |
| `src/io` | Import, backup, share links and the bookmark |
| `src/textures` | Photo and drawn textures, and tile layouts |
| `src/render` | The drawings |
| `src/modes`, `src/dialogs`, `src/components` | The screens |

### Adding a 3D view

Nothing in the model knows how it is drawn. A view is a component that takes the props in [`RoomRenderer.ts`](src/render/RoomRenderer.ts): a room in inches, a way to look up products, and textures. Write one for 3D, add it to `RENDERERS` in [`src/render/index.ts`](src/render/index.ts), and give it a button in [`BuildMode.tsx`](src/modes/build/BuildMode.tsx). Wall heights, ceiling slopes, openings, depths and rotations are already stored. Moving, turning and flipping are in [`arrange.ts`](src/model/arrange.ts), so a 3D view can use the same rules.
