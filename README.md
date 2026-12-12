# Window Dresser

Walk through the house in 3D, change its finishes, add furniture and fixtures at their real size, and watch the budget.

**Open it: https://kbroadie.github.io/window-dresser/**

- **Rooms** shows one room at a time, from above, like a dollhouse: the walls on the near half of the room are cut down to a dark line at their foot, so they never block the view and the room keeps its outline. Tap a floor, wall, shower, counter, vanity or cabinets and try samples on it. It is where the app opens on a phone.
- **Build** is the house in 3D. Fly around, pick a wall, floor, door or object to change it, and add things from the build menu (Tab).
- **Show** is the same house for looking. Nothing can be changed there, and there are no measurements. A button for every room runs along the bottom: press one to be in that room at once, without the camera flying there. The room you are in is lit and named, and the others give their name when you point at them. On a phone they are icons that scroll sideways.
- **Buy** is the catalog. Add, import, compare and sort products there, make textures for them, and watch the budget. Prices only show here.
- **Drawings** are the interior design drawings: plans, every room with each of its walls measured, and schedules, to print or save. The house also comes out as a 3D model for other design programs.

There is no menu bar. Esc, or the round button in the top corner, brings up **Options**, the way a game pauses. Every option and setting is there and nowhere else, and every tab fits without scrolling. It slides in from the side with the house still showing, so a change to the light or the camera shows as you make it (on a phone it comes up from the bottom). The mode is along the top, then tabs:

- **House**: go to a room, roof off, on foot, framing, doors open, no doors, lights, shading, and the date and time. In Rooms this tab is **Light**: shading and the date and time.
- **Camera**: speed, field of view and eye height.
- **Display**: full screen, dark mode and detail. Until you choose light or dark, the app follows your device.
- **Keys**: every key, and the controller buttons, with a mouse. On a computer they take three columns.
- **Samples**: add a sample with a photo, and every sample you have added, to change (click it) or remove (its x). You try them on in Rooms.
- **Data**: back up and restore.

Build, Buy, looks, the paint mixer and texture making are all on. To open the house only to walk through and draw, set `EDITING` in [`src/config.ts`](src/config.ts) to `false`; anything saved is kept either way.

Everything is saved in your browser. There is no account and no server, and the app never reads a store's website by itself.

## Rooms and samples

Rooms is made for a phone in a store.

- **Get around:** drag to turn, pinch to zoom, drag two fingers to move, double-tap to fit the room again. Tap a room name along the top to go there, swiping them sideways to see the rest; on a computer, the arrow buttons step through them.
- **Try a sample:** tap a surface. A tray of samples for it comes up; tap one to put it on, or **As it is now** to take it off. On a phone, pull the tray up for all of them; on a computer they all show at once, at the side. A counter shows countertops and cabinets, a vanity shows vanities and its top, and a wall shows paint, backsplash and tile. Floors, paint and countertops change the whole room; cabinets change every cabinet in the room and keep their sizes.
- **Before and after:** hold the eye button to see the room as it is now.
- **Add a sample:** take a photo straight down at the sample in even light, with a tape measure in the picture, and say about how wide the middle square is. That square becomes the texture, at that size. Add a name, the store, the item number, the price and what it is priced by, and the tile or plank size. Start one from the tray, for what you picked, or from **Options > Library**. It goes straight onto whatever you had picked.
- **Library:** **Options > Library** has four libraries, Materials, Appliances (with the bath fixtures), Furniture and Lighting, one kind at a time. Click a product to switch it off, and it isn't offered anywhere, in the tray, on right click or in the build menu, until you click it again; what is already in the house stays. The eye and the dash switch a whole kind on or off. Yours have a pencil, to change them, and an x, to remove them, and the camera or + adds another.
- The three tile panels from your photos (sage sticks, terracotta flutes and the leaf print) are with your products, under **Yours**, rather than among the samples to start with.
- Prices are kept with each sample but only show in Buy.
- **The kitchen is cleared, ready to be designed:** every cabinet, cupboard and appliance is out, and the sink, faucet and hood with them, along with the counter lip and veneer end panel that went with them. The shelves are gone too. What stays is the tile, the counters over the half wall under the old raised bar, a brass globe pendant where the ceiling fan was, and warm cream walls. The drawings note which wall the refrigerator, range, sink and dishwasher stood on, so supply, drain, gas and outlets can be found. The white cabinet from the entry is taken out and kept with your products, to place again later. Hold the eye button to see the kitchen as it is now. A project saved before it gets it too.
- **Everything to buy comes in a real size,** width, depth and height together, never one alone, so the plan can be ordered from. A cabinet always stands on the floor and a cupboard hangs on the wall. Cabinets are what a home center keeps on the shelf: 24 in. deep and 34 1/2 in. tall under the counter, in widths in steps of 3 in., and blind corner cabinets 36 to 48 in. wide. Cupboards are 12 in. deep and 30, 36 or 42 in. tall in every width, 12 to 24 in. tall over a fridge or a hood, and 24 in. along each wall for a corner cupboard. Fridges, ranges, hoods, dishwashers, sinks, faucets, toilets, tubs, vanities, washers and dryers come in the sizes stores list them by, to the nearest inch; check the sheet of the model you pick before ordering, as one can be up to about half an inch off. Shelves are cut to length from a board, so they come any length up to 8 ft. but only 8, 10 or 12 in. deep. There are no fillers: where a run doesn't come out to whole boxes the gap is left open, 2 in. at the corner on the sink side and 1 3/4 in. at the end of the family room side. The sink side is an 18 in. drawer cabinet, a 36 in. sink cabinet and the dishwasher. Nothing can be moved or sized so it runs into something else.
- **The floors are sealed concrete:** every room inside has its carpet and tile taken up and the slab under it ground and sealed. Tap a floor in Rooms to try the slab three ways, first in the tray: **plain**, the light gray slab as it cured, matte and chalky; **polished**, ground until the sand and small stones show and polished to a shine; and **sealed**, the one the house gets: the slab cleaned and sealed under a clear coat with a soft shine, an even warm gray with soft mottling a few inches across, faint trowel marks and almost no stones showing. It is drawn to match a house in the same tract, on the same slab, whose carpet came up: in its listing photos the bare slab is sealed in just this way. The patio stays as it is. A project saved before it gets it too.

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

A new project starts from [`src/data/seed.json`](src/data/seed.json) and the house in [`src/data/house.ts`](src/data/house.ts). Build also has samples from [`src/data/samples.ts`](src/data/samples.ts) to try before you have found the real product. They have no price and never show in Buy.

- **Floors**: the LVP colors people choose most, from white oak and greige to hickory and walnut, plus engineered and strip hardwood, and porcelain that looks like wood, marble or concrete, travertine, slate, Saltillo, checkerboard, terrazzo, zellige and carpet
- **Tile** for backsplashes and walls: subway, long subway, zellige, stacked and large-format
- **Furniture**: IKEA pieces by name, like KIVIK, EKTORP, POÄNG, LACK, KALLAX, BILLY, MALM and HEMNES, and mid-century pieces in the style of the Eames lounge chair, Tulip table and Wishbone chair. Sizes are close to the makers' but worth checking before you buy.
- **Beds**: twin, twin XL, full, queen, king and California king mattresses at their real sizes on a plain black steel platform
- **Doors**: flush, one-, two-, three- and five-panel shaker, six-panel, louvered, 15-lite French, half-glass, plank and mid-century grooved

Changing any of them doesn't affect a project already saved in a browser.

## Get around

| | Mouse and keyboard | Controller | Touch |
| --- | --- | --- | --- |
| Look around | Right-drag | Right stick | On foot, drag |
| Move the way you look | Hold the right button, then W A S D | Left stick | On foot, the stick at the bottom left |
| Down, up, when you are not on foot | Hold the right button, then Q, E | LT, RT | |
| Faster | Hold the right button and Shift | Hold LB | |
| Change how fast you move | Hold the right button and scroll | Options | Options |
| Go around what you are looking at | Middle-drag, or Alt + drag | | Drag, when you are not on foot |
| Slide the view | Shift + middle-drag, or Alt + Shift + drag | | Drag with two fingers |
| Zoom | Scroll, toward what is under the mouse | | Pinch |
| Go to what you point at | | | Double-tap it |
| Frame what is picked, or the room | F | | |
| On foot at eye height, or off | G | Click the left stick | Options |
| From above with the roof off, or back | T | Click the right stick | Options |
| Face north, east, south or west | 1 to 4, in Show | | |
| Sizes of what is picked or under the mouse | Hold Shift | | |
| Tape measure | K, then click two spots | | |
| Full screen, or back | Alt + Enter | | Options |
| Doors, windows, switches and lamps | E, in Show | A, in Show | In Show, tap one |
| Every light on or off | I | Options | Options |
| Go to another room | M, or a room button in Show | Options, or a room button in Show | A room button in Show |

The left button never moves the camera by itself. It picks, opens, drags and sets down, and everything that moves the camera is on the right and middle buttons, the wheel and Alt. While you look around, the browser holds the pointer so you don't run out of room, and gives it back when you let go. A right click that doesn't move still brings up the finishes.

There are three ways to see the house. **On foot** keeps your eyes at the same height, however far up or down you look, and goes straight through walls. Off your feet, the camera goes anywhere, in or over the house, and the roof and ceilings come off whenever it is above them. **From above** looks straight down with the roof off, and T again goes back to where you were. Double-tapping, scrolling or pressing a key during a glide stops it and takes over.

The camera flies at 13 ft. a second to start with. **Options** has its speed, the field of view and your eye height, which starts at 53 in. The camera itself is [`src/controls/RoomCameraController.ts`](src/controls/RoomCameraController.ts), which works in any three.js scene.

Holding Shift shows sizes: a thing's width, depth and height, a wall along the floor with the ceiling at its ends, or, over a floor or ceiling, every wall of the room and the ceiling height at each corner. For anything else there is the **tape measure**: press K and click two spots. Two walls that face each other are measured straight across from the first spot. A floor or ceiling and anything but a wall, such as the floor and the ceiling or the top of a table and the ceiling, are measured straight up. Anything else is measured from spot to spot. The line and its length stay up until the next measure, and K or Esc puts the tape away.

**Measured**, beside Print in **Drawings**, is where measurements of the real house go, taken with a laser. It shows the floor plan. Click the side of a wall where the laser sits, and the walls it would hit straight across, with nothing in the way at laser height, turn green; doorways let it through and windows don't. Click one and type what the laser reads: inches unless you say, as 168 1/2, 14' 0-1/2", 14.04 ft, 4.28 m, 428 cm or 4280 mm. Click inside a room instead for floor to ceiling there. Each measure is kept with the project, drawn on the plan, and listed beside what the plan says, to the sixteenth of an inch, marked when they are more than 1/2 in. apart. Copy puts all of them on the clipboard, with the walls they were taken from, so the plan can be worked out again from them.

While the house opens, it lists what it is doing: the graphics card, the walls, rooms, doors and windows it built, the things it placed, the pictures for finishes as they come in, the materials being readied, the light being worked out, and the first picture. Every key is listed under **Options > Keys**.

While Shift is held, what is picked shows how wide, deep and tall it is, and how high it is off the floor when it is off it; with nothing picked, whatever is under the mouse does, and it follows the mouse. A picked or pointed-at side of a wall shows how long it is along the floor, corner to corner, and how high the ceiling is at each end, and a door or window shows its size and where it is in its wall.

A right click brings up the finishes that suit what is under the mouse, and picking one puts it there: tile, concrete and planks on a floor; countertops on a counter; and on walls, patches of wall like the backsplash, and cabinets, paint, wallpaper, veneers and tile. A cabinet takes the veneers and paints made for cabinets, and all of that kind in the room change together. Paint goes on every wall in the room, and wallpaper and tile on the one wall, over the paint. Click the wallpaper or tile to pick it and drag its round handles to cover only part of the wall, an inch at a time; it goes around doors and windows, and the paint shows on the rest. Delete takes it off. Painting the room again leaves it where it is.

A right click on a wall or a floor can also add any piece of a stock line of cabinets, finished like the others of its kind in the house; it follows the mouse, green where it fits, and a click sets it down. The pieces are in a library of their own, **Cabinets**, each drawn in 3D, where any can be switched off so it isn't offered:

- **Cabinets:** door and drawer, three drawers, and a 12 in. deep one on a toe kick, plus a sink cabinet whose top panel only tips out, a pull-out trash cabinet, a 9 in. pull-out spice rack, a microwave cabinet with an open shelf over a drawer, and an open end shelf cabinet. For corners, a blind corner cabinet, 36 to 48 in., and a lazy Susan, 33 or 36 in. along each wall, an L with two doors hinged together across the inside corner.
- **Cupboards:** with doors, with glass doors, 24 in. deep over a fridge, a wine rack, and an open end shelf cupboard. For corners, a cupboard 24 in. along each wall with its door across the corner, and a blind corner cupboard closed where the cupboard around the corner covers it.
- **Tall cabinets:** a pantry, a 12 in. deep utility cabinet, and a wall oven cabinet.

A right click on anything else placed offers others of its kind to swap it for, where it is: another piece for a cabinet, cupboard or tall cabinet, at the real size nearest the one it was, or another product for an appliance, fixture, light or piece of furniture, at its own size. A swap that would run into something isn't made, and says what is in the way.

Click a cabinet, cupboard, appliance, fixture or shelf in the walk through to pick it, and Delete to take it out. Drag it to move it, or drag one of the round handles on it to make it bigger or smaller: the ends for its width, on a cupboard or a hood the bottom for its height, on a fridge, range, pantry, vanity or washer the top, and the front for its depth. It snaps to the nearest size it really comes in, keeping the other two sizes if it comes that way, and the other side stays where it was; a size that would run into something isn't taken. While you drag one handle the others go away. The end of a run changes the box at that end. Its sizes show while you drag. The numbers under **Size** snap to real sizes too, and a long run is made up of real boxes. Click it again, or press Esc, to let it go. Hold Ctrl and click more cabinets to pick them too, or to take one back out; drag any of them and the rest come along, kept where they were beside it, and if any of them would run into something they all go back. Ctrl + Z undoes, and Ctrl + Y does it again, in the walk through too.

Esc shuts what is open first, then puts down what you are holding, then lets go of what is picked, and only then brings up Options.

The app never goes to full screen by itself, and never leaves it by itself. Turn it on and off with Alt + Enter, or in **Options**. While it is on, Chrome and Edge let the page have Ctrl + W and Esc, so Esc opens Options without leaving full screen. Hold Esc to leave from the keyboard.

Without a mouse, the arrow keys move and turn in Show, and Page Up and Page Down look up and down.

The compass turns the view from above. Click it for a quarter turn, or drag the needle to where you want north. The starting plan is drawn with south at the top. For a house that faces another way, change `NORTH` in [`src/data/house.ts`](src/data/house.ts).

## Doors and light

These are in **Options** and on keys, in Build and Show, on foot and from above.

- **Doors open** (O) holds every door open. With it off, which is how the house starts, doors stay shut until you open one: E opens or shuts the one under the mouse. Doors never open by themselves. Windows only open when you ask.
- **No doors** takes every door and closet door out of its opening, to see and walk straight through. Sliding glass doors and windows stay.
- **Lights** (I) turns every lamp in the house on, or every one off.
- Furniture on the floor has a soft shadow where it meets the floor, as well as the shadows of the sun and the nearest lamps.
- **Shading** (H) turns off the sun, lamps, shadows and dark corners, so everything gets nearly the same light and shows its true color. Use it to compare finishes.
- **Date and time** (in Options) puts the sun and moon where they are in the sky over Palm Springs, CA, with the moon's phase. It follows the clock there until you change it, and the clock button goes back to that. The strip under the time shows night, sunrise and sunset.

Lamps come on by themselves when it gets dark. Press a light switch with E, or tap it in Show, to turn the lamps in its room on or off. Point at one lamp and press E to turn just that one on or off. In Build, pick the switch and use the bulb button.

A light shines in the color its product gives, from 2200 K, amber like candlelight, to 4000 K, near white. Strip lights under cupboards and along the tops of bookcases, picture lights and floor uplights shine the way they face, so their light lands on what they light.

Seen from inside, window glass shows the lamps in the room but never the sun or the moon.

Light works the way it does for a camera. The sun, the sky and each lamp are about as bright next to each other as they really are, daylight comes in through the windows and bounces from room to room, and the picture brightens or darkens as you walk from one to the next. White balance takes most of the color out of lamplight. The night is brighter than it really is, because a screen can't show what your eyes get used to.

Every room goes further. Its light is worked out in 3D, so corners get darker and each finish colors what is around it. A green floor turns the walls a little green. This happens in the background, the room you are in first. The whole house takes about half a minute after the page loads. After a door or anything in a room moves, only the rooms around it are worked out again. Until a room is done, it has a simpler light worked out on the floor plan.

The sun and moon are drawn about three times their real size, so you can make out the phase.

These settings stay on your device. They aren't part of the project, and they don't change what you share. To use another place, change the latitude, longitude and time zone at the top of [`src/model/sun.ts`](src/model/sun.ts).

## Change finishes

Point at a wall, floor, ceiling, door, window or object and press E. What it can be made of shows along the bottom, with its size, and the mouse works the menu: press Tab or Esc to put it away. Walls, floors and ceilings also show their area in square feet. One click changes it.

- **How much to change**: only this one, the whole room, or the whole house.
- **Doors take wall paints**: pick a door and choose the paint button next to its own products. The door keeps its design.
- **Mix a paint** in Options from a hex code like #E8DCC8 or HSL like hsl(38, 40%, 85%), or by stirring in a second color. It goes with the wall paints, for walls, ceilings and doors.
- **Tile** can be laid straight, half-bond, diagonal or as a checkerboard, and turned. Floor planks, pieces at least three times as long as they are wide, are laid with a 70/30 offset instead of half-bond: each row's joints step 30% of a plank past the last row's. Every tile, floor tiles included, can go on walls and on the walls of a tub surround.
- **Paint brush**: choose a finish first, then click everything that should have it.
- **Part of a wall** can have its own finish, such as an accent wall or a backsplash. It is the last button under Surfaces.

## Add and move things

Press Tab for the build menu, choose a kind of thing, then a product, and point at where it goes. While the menu is open the mouse works the menu and the view stays still. Picking a product puts the menu away. It is outlined in green where it fits and red where it doesn't, with the reason. Press E or click to set it down. On a phone, tap or drag, then press the check mark.

- It moves a whole inch at a time from the wall or the thing next to it, sits flush or centered when close, and shows how far away they are. On a wall it goes up and down by whole inches too.
- Sofas, vanities, toilets, cabinets and appliances turn their back to a wall. Lights go on the ceiling, mirrors on walls and faucets on counters.
- Point at something and press E to pick it up. On a phone, or with the roof off, drag it.
- The tub starts out locked, so unlock it to move it.

The keys work like a base-building game such as Fallout 4 and Fallout 76: the build menu sits along the bottom when you open it, the arrows go through it, and Shift + scroll turns what you hold. Clicks and E work on what is under the mouse, and the camera moves as it does everywhere else.

| Key | What it does |
| --- | --- |
| E | Pick up what is under the mouse, set down what you hold, or pick the wall, floor or ceiling there |
| Click, right click | Pick what is under the mouse or set down what you hold, or let go. A right click brings up the finishes for what is under the mouse |
| Scroll | Push what you hold away or pull it closer. With nothing in hand, zoom |
| Shift + scroll | Turn what you hold |
| R | Put it away, out of the house |
| Tab | Show or hide the build menu, back out of a group, or let go of what is picked |
| Arrow keys | Left and right for products, up and down for kinds. Alt with up or down for the next group |
| Y | Add the product to favorites, or take it off |
| 1 to 9 | Your favorites, which also sit at the end of the menu |
| V | Build or Show |
| B | Buy, and back again |
| Q | What you held before |
| X | Swap left and right |
| L | Lay tile another way |
| C | Copy it, or pick up its finish |
| P | Looks saved for this room |
| Shift + arrow keys | Move 1 in. |
| Shift + E, E twice | Keep another in hand, or set it down even if something is in the way |
| Ctrl + Z, Ctrl + Y | Undo, redo |

With a controller, A is E, B goes back like Esc, X puts it away, Y is the next product, RB or left and right on the d-pad turn what you hold, the d-pad goes through the menu, View hides it and Menu opens Options.

The keys follow those games' published control lists. They don't publish everything about how their menus behave, so that part is a close match rather than a copy.

**Options > Everything in this room** lists what is in it, for finding things you can't see. It also has the room's name, notes and saved looks.

## Change walls, doors and windows

They are under **Doors & windows** in the bar along the bottom.

- **Add** a door, sliding door, closet door, window, open doorway or wall, then point at where it goes. The sides and top of an open doorway take wall paint, wallpaper or wall tile of their own: right click inside it, or pick it.
- **Slide a wall**: click it, then the arrows button. The rooms on both sides change size, and whatever stands against the wall goes with it.
- **Take out a wall** with the red button next to it.


## How it is built

**Framing** in Options, or J, takes the finishes off and shows the house the way it was put together: the slab and its thickened edge, treated plates, 2x4 studs at 16 in., doubled top plates, headers over every opening with the studs that carry them, posts and a beam along the front windows, concrete block where block was measured, and 2x10 roof joists at 24 in. under the butterfly roof, with the lowered ceilings framed below them. Every piece is at its real size.

None of it has been opened up and checked. It is built the usual way for a house of its time, from the wall thicknesses that were measured, and every guess is listed on sheet S-101 and in [`src/model/framing.ts`](src/model/framing.ts). No roof joist spans more than 16 ft between walls.

Floors are laid the way they would be: up to the face of each wall, and through each doorway to the middle of the wall, where the threshold sits. Ceilings stop at the walls that reach them.

## Drawings

**Drawings** in Options lays the house out on 17 x 11 in. sheets, the way an interior designer hands them over:

- **Floor plan** at 1/8 in. = 1 ft., with the overall size, each room's size and area, and every door and window tagged
- **Furniture and fixture plan**, with each piece numbered
- **Finish plan**, with a code for each floor, wall and ceiling finish in every room
- **Reflected ceiling and electrical plan**, with ceiling heights, lights, fans, switches and outlets
- **Each room** (A-201 and after), made for contractors, interior designers and kitchen designers to work from, in inches to the nearest 1/8:
  - **Its plan**, as large as fits, with every wall lettered and its length, where each door and window is along it, ceiling heights, and how far each light is from the walls. Tables list the walls, the doors and windows with and without their trim, and what is on the ceiling.
  - **Each of its walls** seen straight on, usually at 3/8 or 1/2 in. = 1 ft., with its height at both ends, the heights under and over each door and window, cabinet widths, and a table of everything on it: size, distance from each corner to its middle, and height off the floor. A key plan shows which wall is which.
  - An outlet, switch or vent whose place is a guess has a `*`, with a note to find it on site.
  - **The kitchen** is drawn as its walls alone, since its cabinets and appliances are out. The old refrigerator, range, sink and dishwasher are marked where they stood, in dashed outline on the plan and on each wall, with the wall's letter, so the supply, drain, gas and outlets can be found.
- **Foundation plan** (S-101), with the slab, the thickened edge under the outside walls, and the notes on how the house is assumed to be built
- **Wall framing plan** (S-102), with every stud, post and block wall, the header over each opening, and each wall numbered
- **Roof framing plan** (S-103), with the joists, rims, headers around the skylights, and the lowered ceilings
- **Wall framing** (S-201 and after), each numbered wall with every piece in it
- **Schedules** of finishes with their areas, doors and windows, furniture, and lighting and electrical. Prices are left out.

Above the list, three buttons pick the paper. The print window starts on that size, and what you see is what prints:

- **Letter, 8.5 x 11 in.**: the floor plan alone on one page, turned to suit the house. Each room shows its name, size and area, with the overall dimensions, but no border, title block or door and window tags.
- **17 x 11 in.** (tabloid or ledger): every sheet, as described above.
- **ARCH D, 24 x 36 in.**: every sheet twice the size, with the border, a wider margin on the left for binding, the title block, tags, notes, dimensions and areas. Every scale doubles, so the floor plan is 1/4 in. = 1 ft.

**Print or save as PDF** prints them, one to a page; choose Save as PDF in the print window to keep a file. While one of a room's sheets is showing, **Print** with the room's name prints only that room's. **This sheet as SVG** downloads the one you are looking at, to open in a drawing program.

### For other design programs

Two buttons save the house as DXF, which 2020 Design, SketchUp Pro, AutoCAD, Chief Architect and others open. Kitchen designers in stores often work in 2020 Design, but ask which program yours uses and which files it can take.

- **3D house as DXF** is the whole house: walls with their openings, floors, ceilings, roof, doors, windows, and the cabinets, appliances, plumbing, outlets and lights as plain blocks at their real size. Furniture is left out.
- **Floor plan as DXF** is flat, with dimensions and room names, to trace walls over.

**One unit is one inch.** The files say so, but not every program looks. If it asks, choose inches, and measure the whole house against the floor plan before drawing anything: about 25 times too small means it was read as millimeters. In 2020 Design, use **File > Import > From Local Storage**. Each kind of thing is on its own layer, so turn off `ROOF` and `CEILINGS` to look in from above, or `CABINETS` and `APPLIANCES` to start a kitchen empty. The walls come in as a model to look at and measure from, so a designer may still need to draw their own over them. Bring the kitchen's printed sheets along too.

[Innerscene's free DXF viewer](https://www.innerscene.com/tools/dxf-viewer) always starts in millimeters. Choose **Tools > Source units > in (inches)** each time you open a file there.

## Presets

**Presets** in Options styles everything inside the house at once and furnishes it, without moving a wall. A preset holds each room's floor, walls, ceiling, baseboards, and any paper, paneling or tile on part of a wall; the product of every fixture already in the house, with the counters and vanity tops; the doors inside the house; and its own furniture, rugs, lamps, art, curtains and plants, which take the place of the ones there before. A preset can also bring its own kitchen: its cabinets, counters, shelves, tile and appliances take the place of the ones there. The one the house has now is marked In use.

The first is **Dark academia**. Light comes first from what it falls on: strips washing up the bookcases and under the kitchen cupboards and shelves, brass picture lights over the paintings, floor uplights in the corners and lamps, at 2700 K where people sit and 3000 K where they work. The bedrooms have no ceiling lights. The furniture is slim and up on legs, so the floor shows under it. Every room keeps a path 3 ft. wide or more, nothing stands in front of a window or a door, and what stands between you and the view is low. Height comes from bookcases, art hung high, a tall chest and hanging plants. Every room but the baths has baseboards with crown molding to match.

- **Living room**, for conversation first: a slim oxblood leather sofa faces a 55 in. TV standing on a walnut easel, across a low walnut table on a Persian rug. Two cognac club chairs sit at the ends of the table. The sofa's back is to the path from the door to the hall, with a console and two lamps behind it. Two lit bookcases frame a landscape over one chair, and a green wingback by the window makes a reading corner. Green walls over raised-panel wainscoting.
- **Kitchen**, taken back to the walls and built again. Library green shaker cabinets sit under honed soapstone, with drawers beside the range and a blind corner. A parchment plaster hood over the range has walnut shelves either side. Cupboards and a pantry reach 96 in., and cream tile runs behind the counters. The sink, dishwasher and fridge stay where their pipes are. The range moves 12 in. so it has counter on both sides. Over the sink the half wall stays open to the dining room, with a ledge on that side.
- **Family room**, for dining: a walnut table and a sideboard with a decanter under a lit landscape, a brass bar cart, oxblood damask over tobacco paneling.
- **Primary bedroom**, a study and listening room: a record console between floor-standing speakers under a lit landscape, a club chair and ottoman facing them, a writing desk under the window and two lit bookcases, in ink navy with a botanical paper.
- **Bedroom 3**, a walk-in closet: ivory units with rails, shoe shelves and shelves for bags, each lit under its top, a dressing table with an oval mirror, an island, a full-length mirror and a blush rug, in blush limewash.
- **Hall bath**, a skyspace: the skylight is cut into a plain white ceiling with no frame and flat glass, so the sky looks set into the ceiling. A cove around the top of the walls washes the ceiling violet. Blush limewash and zellige, a terrazzo floor and a sheer linen curtain at the tub.
- **Ensuite**, classically masculine: bottle green glazed tile to 48 in. and around the tub, a charcoal slate floor, a walnut vanity under soapstone and an aged brass framed glass door.
- A guest room in forest damask with a tall chest, an entry and hall in ochre limewash, and a terracotta laundry floor. There is no marble anywhere.

Its paints, papers, paneling, tile, stone and baseboards are new swatches made for it, and the papers, paneling, limewash, stone and Persian rugs are drawn in code, so they repeat without seams. Each Persian rug is drawn at its own size, with borders and motifs sized in inches, in one of five designs: a medallion, flowers all over, a herati lattice, garden panels, or a row of guls on a runner. More presets will be built one at a time.

Change anything after using one, then **Save the house as it is now** to keep it as a preset of your own, named after the one you started from. Your own can be renamed, deleted, or saved over with what the house has now. Presets saved before they styled the whole interior are left out when the house opens. A fixture that would run into a wall or another thing at its new size keeps what it had, and the message says which. Every size the app shows is in inches.

## Looks

Save how a room looks with P, or **Looks saved for this room** in Options, then try something else. You can compare two looks side by side and go back to either one.

## Textures

Choose **Make a texture** on any product.

- **From a photo**: mark the four corners of one tile or one pattern repeat, and enter its real width. The app straightens it, evens out the light and blends the edges so it repeats.
- **Draw one**: terrazzo, limestone, marble, checker, wood, palm leaves, a painted sky and others, in your colors. Ones with depth, like paneling, planks, cane and carpet, also get a height map, so light and shadow fall across their relief instead of being painted on. Tile and planks stand up from their joints the same way.

Textures repeat at their real size. A 24 x 12 in. tile is always 24 x 12 in. next to a 60 in. tub.

Drawn textures travel in share links. Photo textures stay on your device and in backup files.

### Files from the maker

If a product's maker offers a 3D model or textures, open them with the folder button while editing the product. Its price, size and link stay the same.

- a 3D model as a GLB file, or a zip with one glTF or GLB model in it, fitted to the size of the product
- a picture of a texture, or a zip of texture maps. Set its real width with the texture button

FBX, OBJ and Blender files can't be read. Files you open stay on your device and in backup files, and share links leave them out.

## Quantities and budget

- Flooring is square feet plus 10% for waste, rounded up to whole boxes. The same floor in several rooms is added up first, then rounded once.
- Paint assumes 350 sq ft per gallon and 2 coats.
- Sales tax starts at 9.25%. Tax, waste, coats and budgets are under **Budget** in Buy.

Room sizes are estimates. Measure before you order.

## Backup and sharing

- **Options > Data > Back up** saves everything in one file, and **Restore** opens one. Clearing your browser's data deletes the project, so do this now and then.
- **Data > Reset the house** puts the house back to how it is now and keeps your products and saved looks. **Reset all** starts the whole app over.
- **Share**, in Options, copies a link to the whole house as it is now. Whoever opens it can walk through it, but can't change yours. The house is in the link itself. Prices aren't shown, but they are in the link.
- On an iPhone, use Share > Add to Home Screen. Safari can clear a website's data after a week without a visit, and an app on the Home Screen is exempt.

## How the code is laid out

| Folder | Contents |
| --- | --- |
| `src/model` | The house, products, placing and turning, walls, framing, quantities, budget and fit checks, all in inches |
| `src/world` | The 3D view, made with [three.js](https://threejs.org): the house, furniture, materials, light and camera |
| `src/modes/rooms` | One room at a time, made for a phone: trying samples and adding them with the camera |
| `src/modes/build` | The tools and buttons around the 3D view |
| `src/modes/docs` | The interior design drawings, drawn as SVG |
| `src/io` | Import, backup, share links, the bookmark, and reading files you open |
| `src/textures` | Photo and drawn textures, and tile layouts |
| `src/render` | Small drawings of products |
| `src/modes/buy`, `src/dialogs`, `src/components` | The other screens |
| `public/surfaces` | Seamless pictures of the surfaces the house has now, at real size. `src/world/materials.ts` says how big each one is |

The model knows nothing about 3D. While you point, a tool works out what the house would be if you let go, and the 3D view redraws only what is different.
