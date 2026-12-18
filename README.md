# Window Dresser

Walk through the house in 3D, change its finishes, and add furniture and fixtures at their real size.

**Open it: https://kbroadie.github.io/window-dresser/**

There are two houses, and **Options** switches between them:

- **Stripped** is the house down to its slab and walls, ready to be designed. The cabinets, appliances, fixtures, lights, flooring and inside doors are out, and white oak boards go down over the slab in every room of the house. The outside doors, the windows, the hall bath's skylight, both bathtubs, the half walls, and what is let into the walls stay: the air vents, switches, outlets, and the hole for the range hood's duct in kitchen wall E. A 30 in. slide-in gas range with its controls on the front, the Samsung NSG6DG8100SR, stands centered under that hole, 2.5 in. off the wall, with a 9 in. pull-out cabinet between it and the furnace closet wall on its left. The dishwasher that is staying stands where it does now, on the family room's wall, on its own until there is a counter over it. To its left is a 36 in. sink cabinet with a stainless single-bowl undermount sink, 30 1/2 by 16 1/2 and 9 1/2 deep inside with its drain at the back, and a stainless gooseneck faucet with one handle on the right. The sink's 32 1/2 in. outside is too wide for a 33 in. cabinet. An undermount sink hangs under the counter, which is cut to its bowl, and it sits 2 in. behind the cabinet's front to leave room for the faucet. The new cabinets are white oak shaker with no knobs or handles, opening with a push, under white quartz with no veins, and the sink cabinet's false fronts tilt out to trays. The sink's counter runs on over the dishwasher to the half wall past it. The kitchen's cabinets line up on one grid: every box is whole 3 in. steps, with spacers only where the walls leave less than a box, the cupboards hang from 54 to 84 in., under the A/C grille over the corner, and each cupboard's sides are over the sides of the cabinet under it. A 39 in. blind corner cabinet turns the corner from the range to the sink, pulled 6 in. out of the corner so its drawer and door, which start an inch past the front of the range, open all the way, with a spacer behind it to the wall that carries its counter; trays swing out of its blind end with the door. A 6 1/2 in. spacer fills between the range and it. Spacers are plain strips of the cabinets' wood, flush with the doors, cut to whatever is left so doors can open past what is beside them: click one to pick it and hold Shift to measure it. Cupboards 9 in. wide stand on both sides of the range, the right one hinged on its right so its door swings away from the hood. Over the corner is a square L cupboard, 12 in. deep along each wall, 21 in. along the range's wall and 24 along the sink's, whose two doors meet in the corner and fold together to one side, with a lazy Susan inside; a 1/2 in. spacer between it and the 9 in. cupboard lets both doors open, and a 21 in. cupboard carries on to over the sink. Every cabinet's box is 24 in. deep and every cupboard's 12, its doors and drawer fronts 1/2 in. thick on the front of the box, and the counters 1 1/2 in. past the box in front, 25 1/2 in. deep, and never past the side of a cabinet; only over the dishwasher, which has no counter of its own. Counters that run into or along each other at the same height are one surface, the way one slab is cut for them: it is drawn without seams, outlined once on the drawings, picked by clicking it, apart from the cabinets under it, and measured and finished as a whole. Click a cabinet or cupboard, or press E at it, to open its doors and drawers and see the shelves inside; no drawer or door runs into an appliance, another cabinet or a wall. Over the range is a 30 by 15 in. cupboard, 12 in. deep, on the line of the one over the fridge, and under it a stainless hood as wide as the range, 6 in. tall and 20 deep to reach over the front burners, its bottom at 63 in., 26 3/4 in. over the cooktop. The hole in the wall is behind the cupboard, so the duct goes up out of the hood's top, inside the cupboard, and back into the wall. The fridge's wall, 60 in. between the furnace closet's wall and the entry's, is built in as one unit. The fridge stays, in stainless steel (the Frigidaire FFHT2045VS), moved to the furnace closet's end to stand in the middle of its frame there. To its left, against the entry's wall, is a coffee nook: a 27 in. three-drawer cabinet, 27 in. deep, under the counter, an open backsplash for the coffee maker, and a 24 in. cupboard over it with 1 1/2 in. spacers on each side. Between the nook and the fridge, a 3/4 in. white oak end panel, in the same wood as the cabinets, runs from the floor to 84 in., as deep as the nook's counter. It closes off the counter's end and the side of the 30 by 15 in. cupboard over the fridge, which is 27 in. deep, on the line of the one over the range, with spacers to the panel and the wall, so the fridge stands in a frame of the panel and the wall with 1 1/8 in. on each side. Every range stands 2.5 in. off the wall behind it, wherever it is put or nudged. The half wall beside the kitchen's full-height wall is as thick as that wall and flush with it. The app starts here.
- **As it is** is the house the way it is today.

Each keeps its own changes and its own undo. Your products, measurements and room notes are the same in both.

The app opens for looking around, and nothing can be changed by accident. Turn on **Edit** in Options, or press V, to change finishes and to add, move and take out things. Turn it off the same way.

**Drawings**, in Options, are the interior design drawings of the house that is showing: plans, every room with each of its walls measured, and schedules, to print or save. The house also comes out as a 3D model for other design programs.

## Options

There is no menu bar. Esc, or the round button in the top corner, brings up **Options**, the way a game pauses. Everything the app can do beside the house itself is there. It slides in from the side with the house still showing, so a change to the light or the view shows as you make it (on a phone it comes up from the bottom).

- **Stripped** or **As it is**, and **Edit** on or off
- **Rooms** (M) goes straight to a room, **Drawings** opens the drawings, and **Share** copies a link. While you edit, **In this room**, **Undo** and **Redo** are here too.
- **Roof off**, **On foot**, **Framing**, **Doors open**, **No doors** and **Lights**
- The date and time
- **Settings**: dark mode, full screen, shading, detail, speed, field of view and eye height. Until you choose light or dark, the app follows your device.
- **Keys**: every key, and the controller buttons, when there is a mouse
- **Files**: back up, restore and start over

Everything is saved in your browser. There is no account and no server, and the app never reads a store's website.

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
| `npm test` | Checks placing, walls, drawings, saving and share links |
| `npm run build` | Type-checks and builds the site into `dist` |
| `npm run preview` | Serves the built site |

## Deploy

Push to `main`. [The workflow](.github/workflows/deploy.yml) tests, builds and publishes to GitHub Pages in a minute or two.

For a fork, turn it on once under **Settings > Pages > Source > GitHub Actions**. Paths are relative, so any repository name works.

## Get around

| | Mouse and keyboard | Controller | Touch |
| --- | --- | --- | --- |
| Look around | Right-drag | Right stick | On foot, drag |
| Move the way you look | W A S D | Left stick | On foot, the stick at the bottom left |
| Down, up, when you are not on foot | Q, E (while editing, hold the right button too) | LT, RT | |
| Faster | Hold Shift | Hold LB | |
| Change how fast you move | Hold the right button and scroll | Options | Options |
| Go around what you are looking at | Middle-drag, or Alt + drag | | Drag, when you are not on foot |
| Slide the view | Shift + middle-drag, or Alt + Shift + drag | | Drag with two fingers |
| Zoom | Scroll, toward what is under the mouse | | Pinch |
| Go to what you point at | | | Double-tap it |
| Frame what is picked, or the room | F | | |
| On foot at eye height, or off | G | Click the left stick | Options |
| From a corner above with the roof off, or back | T | Click the right stick | Options |
| Face north, east, south or west | 1 to 4, when you aren't editing | | |
| Sizes of what is picked or under the mouse, and the space around it | Hold Shift | | |
| Tape measure | K, then click two spots | | |
| Full screen, or back | Alt + Enter | | Options |
| Doors, windows, cabinets, switches and lamps | Click one, or E, when you aren't editing | A, when you aren't editing | Tap one, when you aren't editing |
| Every light on or off | I | Options | Options |
| Go to another room | M | Options | Options |
| Edit, or stop editing | V | Options | Options |

The left button never moves the camera by itself, except with the roof off, where dragging an empty spot slides the house. It picks, opens, drags and sets down, and everything else that moves the camera is on the keys, the right and middle buttons, the wheel and Alt. While you look around, the browser holds the pointer so you don't run out of room, and gives it back when you let go. While you edit, a right click that doesn't move still brings up the finishes.

There are three ways to see the house. **On foot** keeps your eyes at the same height, however far up or down you look, and goes straight through walls. Off your feet, the camera goes anywhere, in or over the house, and the roof and ceilings come off whenever it is above them. **Roof off** (T) looks down at the house from a corner without its roof, with nothing getting smaller in the distance, and T again goes back to where you were. Drag to slide it, right-drag to turn it or tip it up to straight down, and scroll to zoom in on what is under the mouse. With fingers, drag to turn it, drag with two to slide it, and pinch to zoom. The walls nearest you are cut down low, so you see into every room. Everything works there: click things to pick them, drag them, and set down new ones. Double-tapping, scrolling or pressing a key during a glide stops it and takes over.

The camera flies at 13 ft. a second to start with. **Options > Settings** has its speed, the field of view and your eye height, which starts at 53 in. The camera itself is [`src/controls/RoomCameraController.ts`](src/controls/RoomCameraController.ts), which works in any three.js scene.

Holding Shift shows sizes: a thing's width, depth and height, a wall along the floor with the ceiling at its ends (or its own top, for a wall that stops short of the ceiling and is open above it, like the kitchen's beside the entry), or, over a floor or ceiling, every wall of the room and the ceiling height at each corner. For anything else there is the **tape measure**: press K and click two spots. Two walls that face each other are measured straight across from the first spot. A floor or ceiling and anything but a wall, such as the floor and the ceiling or the top of a table and the ceiling, are measured straight up. Anything else is measured from spot to spot. The line and its length stay up until the next measure, and K or Esc puts the tape away.

**Measured**, beside Print in **Drawings**, is where measurements of the real house go, taken with a laser. It shows the floor plan. Click the side of a wall where the laser sits, and the walls it would hit straight across, with nothing in the way at laser height, turn green; doorways let it through and windows don't. Click one and type what the laser reads: inches unless you say, as 168 1/2, 14' 0-1/2", 14.04 ft, 4.28 m, 428 cm or 4280 mm. Click inside a room instead for floor to ceiling there. Each measure is kept with the project, drawn on the plan, and listed beside what the plan says, to the sixteenth of an inch, marked when they are more than 1/2 in. apart. Copy puts all of them on the clipboard, with the walls they were taken from, so the plan can be worked out again from them.

While the house opens, it lists what it is doing: the graphics card, the walls, rooms, doors and windows it built, the things it placed, the pictures for finishes as they come in, the materials being readied, the light being worked out, and the first picture. Every key is listed under **Options > Keys**.

The rest of this section is for while you edit.

The floors show the inches things move in, with a stronger line each foot. Each room's lines start at its walls. While you move something, they start from whatever its place is measured from, and when you hang something, they are on that wall too. The inches fade out from far off and show as you come closer.

While Shift is held, what is picked shows how wide, deep and tall it is, how high it is off the floor when it is off it, and how far it is to the nearest wall or thing on each side where that is 3 in. or more, so the space beside an appliance shows and a cabinet it nearly touches doesn't; with nothing picked, whatever is under the mouse does, and it follows the mouse. A picked or pointed-at side of a wall shows how long it is along the floor, corner to corner, and how high the ceiling is at each end, and a door or window shows its size and where it is in its wall.

A right click brings up the finishes that suit what is under the mouse, and picking one puts it there: tile, concrete and planks on a floor; countertops on a counter; and on walls, patches of wall like the backsplash, and cabinets, paint, wallpaper, veneers and tile. A cabinet takes the veneers and paints made for cabinets, and all of that kind in the room change together. Paint goes on every wall in the room, and wallpaper and tile on the one wall, over the paint. Click the wallpaper or tile to pick it and drag its round handles to cover only part of the wall, an inch at a time; it goes around doors and windows, and the paint shows on the rest. Delete takes it off. Painting the room again leaves it where it is.

A right click on a wall or a floor can also add any piece of a stock line of cabinets, finished like the others of its kind in the house; it follows the mouse, green where it fits, and a click sets it down. Each is drawn in 3D:

- **Cabinets:** door and drawer and three drawers, 24 in. deep or ordered 21, 18 or 15 (three drawers can also be ordered 27 deep), and a 12 in. deep one on a toe kick, plus a sink cabinet whose top panel only tips out, a pull-out trash cabinet, a 9 in. pull-out spice rack, a microwave cabinet with an open shelf over a drawer, and an open end shelf cabinet. For corners, a blind corner cabinet, 33 to 48 in., and a lazy Susan, 33 or 36 in. along each wall, an L with two doors hinged together across the inside corner.
- **Cupboards:** with doors, with glass doors, a short one over a microwave or a hood, a short one 18 to 27 in. deep over a fridge, a wine rack, and an open end shelf cupboard. For corners, a square cupboard 24 in. along each wall, 12 in. deep each way, with two doors that fold into the corner and a lazy Susan, one the same size with its door across the corner, and a blind corner cupboard closed where the cupboard around the corner covers it.
- **Tall cabinets:** a pantry, a utility cabinet 12 to 21 in. deep, and a wall oven cabinet.

A right click on anything else placed offers others of its kind to swap it for, where it is: another piece for a cabinet, cupboard or tall cabinet, at the real size nearest the one it was, or another product for an appliance, fixture, light or piece of furniture, at its own size. A swap that would run into something isn't made, and says what is in the way.

Click a cabinet, cupboard, appliance, fixture or shelf to pick it, and Delete to take it out. Drag it to move it, or drag one of the round handles on it to make it bigger or smaller: the ends for its width, on a cupboard or a hood the bottom for its height, on a pantry or vanity the top, and the front for its depth. The counter on a floor cabinet has a handle of its own on its front edge, which pulls it past the cabinet a half inch at a time for an overhang, up to 48 in., and leaves the cabinet as it is; a counter hangs past its cabinet only in front, away from the wall. A spacer or an end panel has no handles: it is cut to what it fills, and only measured. The same four numbers are under **Size**. A fridge, range, dishwasher or washer comes in one size, so it has no handles. It snaps to the nearest size it really comes in, keeping the other two sizes if it comes that way, and the other side stays where it was; a size that would run into something isn't taken. While you drag one handle the others go away. The end of a run changes the box at that end. Its sizes show while you drag. The numbers under **Size** snap to real sizes too, and a long run is made up of real boxes. Click it again, or press Esc, to let it go. Hold Ctrl and click more cabinets to pick them too, or to take one back out; drag any of them and the rest come along, kept where they were beside it, and if any of them would run into something they all go back. Ctrl + Z undoes, and Ctrl + Y does it again.

Esc shuts what is open first, then puts down what you are holding, then lets go of what is picked, and only then brings up Options.

The app never goes to full screen by itself, and never leaves it by itself. Turn it on and off with Alt + Enter, or in **Options > Settings**. While it is on, Chrome and Edge let the page have Ctrl + W and Esc, so Esc opens Options without leaving full screen. Hold Esc to leave from the keyboard.

Without a mouse, the arrow keys move and turn when you aren't editing, and Page Up and Page Down look up and down.

The compass turns the house with the roof off. Click it to look from the next corner, or drag the needle to where you want north. The starting plan is drawn with south at the top. For a house that faces another way, change `NORTH` in [`src/data/house.ts`](src/data/house.ts).

## Doors and light

These are in **Options** and on keys, whether you are editing or not, on foot and from above.

- **Doors open** (O) holds every door open. With it off, which is how the house starts, doors stay shut until you open one: a click or E opens or shuts the one under the mouse. Cabinets, cupboards and appliances open the same way: a fridge's doors swing open on their hinges onto the shelves and bins inside, an oven's or dishwasher's door folds down onto its racks, drawers slide out, a washer's lid lifts and a dryer's door swings open on its drum. Doors never open by themselves. Windows only open when you ask.
- **No doors** takes every door and closet door out of its opening, to see and walk straight through. Sliding glass doors and windows stay.
- **Lights** (I) turns every lamp in the house on, or every one off. A house with no lamps, like the stripped one, doesn't have this button, and after dark it opens at noon instead of the time it is, so there is light to see it by.
- Furniture on the floor has a soft shadow where it meets the floor, as well as the shadows of the sun and the nearest lamps.
- **Shading** (H, or **Options > Settings**) turned off takes away the sun, lamps, shadows and dark corners, so everything gets nearly the same light and shows its true color. Use it to compare finishes.
- **Date and time** (in Options) puts the sun and moon where they are in the sky over Palm Springs, CA, with the moon's phase. It follows the clock there until you change it, and **Now** goes back to that. The strip under the time shows night, sunrise and sunset.

Lamps come on by themselves when it gets dark. Click, tap or press E on a light switch to turn the lamps in its room on or off. Point at one lamp and press E to turn just that one on or off. While you edit, pick the switch and use the bulb button.

A light shines in the color its product gives, from 2200 K, amber like candlelight, to 4000 K, near white. Strip lights under cupboards and along the tops of bookcases, picture lights and floor uplights shine the way they face, so their light lands on what they light.

Seen from inside, window glass shows the lamps in the room but never the sun or the moon.

Light works the way it does for a camera. The sun, the sky and each lamp are about as bright next to each other as they really are, daylight comes in through the windows and bounces from room to room, and the picture brightens or darkens as you walk from one to the next. White balance takes most of the color out of lamplight. The night is brighter than it really is, because a screen can't show what your eyes get used to.

Every room goes further. Its light is worked out in 3D, so corners get darker and each finish colors what is around it. A green floor turns the walls a little green. This happens in the background, the room you are in first. The whole house takes about half a minute after the page loads. After a door or anything in a room moves, only the rooms around it are worked out again. Until a room is done, it has a simpler light worked out on the floor plan.

The sun and moon are drawn about three times their real size, so you can make out the phase.

These settings stay on your device. They aren't part of the project, and they don't change what you share. To use another place, change the latitude, longitude and time zone at the top of [`src/model/sun.ts`](src/model/sun.ts).

## Products

While you edit, every kind of thing has a tray of products: your own first, then samples to try before you have found the real one.

- **Add a product** is at the end of the tray: its name, kind, real size, color, brand, model and notes. Your own have a pencil, to change or delete them.
- **Mix a paint** is at the end of the wall paints and ceilings. Use a hex code like #E8DCC8 or HSL like hsl(38, 40%, 85%), or stir in a second color. It goes with the wall paints, for walls, ceilings and doors.

A new project starts with the products in [`src/data/seed.json`](src/data/seed.json) and the house in [`src/data/house.ts`](src/data/house.ts). The samples are in [`src/data/samples.ts`](src/data/samples.ts):

- **Floors**: the LVP colors people choose most, from white oak and greige to hickory and walnut, plus engineered and strip hardwood, and porcelain that looks like wood, marble or concrete, travertine, slate, Saltillo, checkerboard, terrazzo, zellige and carpet
- **Tile** for backsplashes and walls: subway, long subway, zellige, stacked and large-format
- **Furniture**: IKEA pieces by name, like KIVIK, EKTORP, POÄNG, LACK, KALLAX, BILLY, MALM and HEMNES, and mid-century pieces in the style of the Eames lounge chair, Tulip table and Wishbone chair. Sizes are close to the makers' but worth checking before you buy.
- **Beds**: twin, twin XL, full, queen, king and California king mattresses at their real sizes on a plain black steel platform
- **Doors**: flush, one-, two-, three- and five-panel shaker, six-panel, louvered, 15-lite French, half-glass, plank and mid-century grooved

Changing any of them doesn't affect a project already saved in a browser.

**Everything you place comes in a real size,** width, depth and height together, never one alone, so the plan can be ordered from. A cabinet always stands on the floor and a cupboard hangs on the wall. Cabinets are what a home center sells: a box 24 in. deep and 34 1/2 in. tall under the counter, in widths in steps of 3 in., and blind corner cabinets 33 to 48 in. wide. A spacer is cut to any width up to 9 in., and an end panel is a 3/4 in. board, 24 or 25 1/2 in. deep. Doors and drawer fronts are 1/2 in. thick on the front of the box, the counter reaches 1 1/2 in. past the box, 25 1/2 in., and there is a toe kick 4 in. tall and 3 in. deep. A cabinet and its counter are picked apart: click the counter to pick it, with every counter it makes one surface with, and its note gives the surface's size and Shift measures each of its edges and how far it hangs past each box. Holding Shift over a cabinet measures its box, up to the underside of the counter, and its doors. A cabinet whose drawers or doors would hit something when opened all the way says so: a drawer comes out as far as its box is deep, less 3 in. Widths of 12, 15, 18, 24, 30 and 36 in. are usually on the shelf. Others, like 9, 21 and 27 in., any depth but 12 and 24 in., and cupboards 42 in. tall say **usually ordered**. Cupboards are 12 or 15 in. deep and 30, 36 or 42 in. tall in every width, and 21 or 24 in. along the walls for a corner cupboard. The short ones are 12, 15, 18 or 24 in. tall and 24 to 36 in. wide: 12, 15 or 18 in. deep over a microwave or a hood, and 18, 21, 24 or 27 in. deep over a fridge. Cabinets have no lip standing up at the back of the counter; a backsplash is a patch of tile on the wall. The appliances are the ones in the house that may stay and the ones being considered, at the sizes their makers give and drawn from the makers' photos: a Frigidaire FFHT2045VW and a Samsung RF18A5101SR refrigerator, a Samsung NX60A6511SS gas range with a back panel, a Samsung NSG6DG8100SR slide-in gas range, a Maytag MDB4949SKZ dishwasher, and a GE GUD24ESSMWW washer and dryer in one. Hoods, sinks, faucets, toilets, tubs and vanities come in the sizes stores list them by, to the nearest inch; check the sheet of the model you pick before ordering, as one can be up to about half an inch off. Shelves are cut to length from a board, so they come any length up to 8 ft. but only 8, 10 or 12 in. deep. Nothing can be moved or sized so it runs into something else.

## Change finishes

With Edit on, point at a wall, floor, ceiling, door, window or object and press E. What it can be made of shows along the bottom, with its size, and the mouse works the menu: press Tab or Esc to put it away. Walls, floors and ceilings also show their area in square feet. One click changes it.

- **How much to change**: only this one, the whole room, or the whole house. The floor has no choice to make: the rooms inside share **one house floor**, picked as a whole and finished all together. The laundry shares the patio's floor in the same way. The garage and the storage room behind it have floors of their own.
- **Doors take wall paints**: pick a door and choose the paint button next to its own products. The door keeps its design.
- **Tile** can be laid straight, half-bond, diagonal or as a checkerboard, and turned. Floor planks, pieces at least three times as long as they are wide, are laid with a 70/30 offset instead of half-bond: each row's joints step 30% of a plank past the last row's. Every tile, floor tiles included, can go on walls and on the walls of a tub surround.
- **Paint brush**: choose a finish first, then click everything that should have it.
- **Part of a wall** can have its own finish, such as an accent wall or a backsplash. It is the last button under Surfaces.

## Add and move things

With Edit on, a bar along the bottom has everything there is to add. Press Tab to show or hide it, choose a kind of thing, then a product, and point at where it goes. While the menu is open the mouse works the menu and the view stays still. Picking a product puts the menu away. It is outlined in green where it fits and red where it doesn't, with the reason. Press E or click to set it down. On a phone, tap or drag, then press the check mark.

- It moves a whole inch at a time from the wall or the thing next to it, sits flush or centered when close, and shows how far away they are. On a wall it goes up and down by whole inches too.
- Sofas, vanities, toilets, cabinets and appliances turn their back to a wall. Lights go on the ceiling, mirrors on walls and faucets on counters.
- Point at something and press E to pick it up. On a phone, or with the roof off, drag it.
- The tub starts out locked, so unlock it to move it.

The keys work like a base-building game such as Fallout 4 and Fallout 76: the menu sits along the bottom, the arrows go through it, and Shift + scroll turns what you hold. Clicks and E work on what is under the mouse, and the camera moves as it does everywhere else.

| Key | What it does |
| --- | --- |
| E | Pick up what is under the mouse, set down what you hold, or pick the wall, floor or ceiling there |
| Click, right click | Pick what is under the mouse or set down what you hold, or let go. A right click brings up the finishes for what is under the mouse |
| Scroll | Push what you hold away or pull it closer. With nothing in hand, zoom |
| Shift + scroll | Turn what you hold |
| R | Put it away, out of the house |
| Tab | Show or hide the edit menu, back out of a group, or let go of what is picked |
| Arrow keys | Left and right for products, up and down for kinds. Alt with up or down for the next group |
| Y | Add the product to favorites, or take it off |
| 1 to 9 | Your favorites, which also sit at the end of the menu |
| V | Edit, or stop editing |
| Q | What you held before |
| X | Swap left and right |
| L | Lay tile another way |
| C | Copy it, or pick up its finish |
| Shift + arrow keys | Move 1 in. |
| Shift + E, E twice | Keep another in hand, or set it down even if something is in the way |
| Ctrl + Z, Ctrl + Y | Undo, redo |

With a controller, A is E, B goes back like Esc, X puts it away, Y is the next product, RB or left and right on the d-pad turn what you hold, the d-pad goes through the menu, View hides it and Menu opens Options.

The keys follow those games' published control lists. They don't publish everything about how their menus behave, so that part is a close match rather than a copy.

**Options > In this room** lists what is in it, for finding things you can't see. It also has the room's name and notes.

## Change walls, doors and windows

With Edit on, they are under **Doors & windows** in the bar along the bottom.

- **Add** a door, sliding door, closet door, window, open doorway or wall, then point at where it goes. The sides and top of an open doorway take wall paint, wallpaper or wall tile of their own: right click inside it, or pick it.
- **Slide a wall**: click it, then the arrows button. The rooms on both sides change size, and whatever stands against the wall goes with it.
- **Take out a wall** with the red button next to it.


## How it is built

**Framing** in Options, or J, takes the finishes off and shows the house the way it was put together: the slab and its thickened edge, treated plates, 2x4 studs at 16 in., doubled top plates, headers over every opening with the studs that carry them, posts and a beam along the front windows, concrete block where block was measured, and 2x10 roof joists at 24 in. under the butterfly roof, with the lowered ceilings framed below them. Every piece is at its real size.

None of it has been opened up and checked. It is built the usual way for a house of its time, from the wall thicknesses that were measured, and every guess is listed on sheet S-101 and in [`src/model/framing.ts`](src/model/framing.ts). No roof joist spans more than 16 ft between walls.

Floors are laid the way they would be: up to the face of each wall, and through each doorway to the middle of the wall, where the threshold sits. Ceilings stop at the walls that reach them.

## Drawings

**Drawings** in Options lays out the house that is showing on 17 x 11 in. sheets, the way an interior designer hands them over:

- **Floor plan** at 1/8 in. = 1 ft., with the overall size, each room's size and area, and every door and window tagged
- **Wall sizes** (A-105 to A-109), five plans that cover the house, with the width of every wall's face, on each side of it
- **Furniture and fixture plan**, with each piece numbered
- **Finish plan**, with a code for each floor, wall and ceiling finish in every room
- **Reflected ceiling and electrical plan**, with ceiling heights, lights, fans, switches and outlets
- **Each room** (A-201 and after), made for contractors, interior designers and kitchen designers to work from, in inches to the nearest 1/8:
  - **Its plan**, as large as fits, with every wall lettered and its length, where each door and window is along it, and how far each light is from the walls. Tables list the walls, the doors and windows with and without their trim, and what is on the ceiling.
  - **Each of its walls** seen straight on, usually at 3/8 or 1/2 in. = 1 ft., with its height at both ends, the width and height of every piece of wall around the doors and windows in red, cabinet widths, and a table of everything on it: size, distance from each corner to its middle, and height off the floor. A key plan shows which wall is which.
  - An outlet, switch or vent whose place is a guess has a `*`, with a note to find it on site.
  - **The kitchen** is drawn as its own walls with the vents, switches and outlets in them, without its cabinets or the closet behind it, which is part of the hall. The notes say which walls the refrigerator, range, sink and dishwasher are on, by letter, so the supply, drain, gas and outlets can be found. In the stripped house they say where the range and the dishwasher, which is being kept, are, where the others stood, and that the refrigerator may be kept.
- **Foundation plan** (S-101), with the slab, the thickened edge under the outside walls, and the notes on how the house is assumed to be built
- **Wall framing plan** (S-102), with every stud, post and block wall, the header over each opening, and each wall numbered
- **Roof framing plan** (S-103), with the joists, rims, headers around the skylights, and the lowered ceilings
- **Wall framing** (S-201 and after), each numbered wall with every piece in it
- **Schedules** of finishes with their areas, doors and windows, furniture, and lighting and electrical

Above the list, three buttons pick the paper. The print window starts on that size, and what you see is what prints:

- **Letter, 8.5 x 11 in.**: two pages, and the one on screen prints.
  - **Floor plan**, turned to suit the house. Each room shows its name, size and area, with the overall dimensions, but no border, title block or door and window tags.
  - **Kitchen**, for a store's kitchen designer: the kitchen alone at 1/2 in. = 1 ft., with the length and height of each wall, the way in, where the water, gas, outlet, vent and the hole for the range hood's duct are, and the sizes of the appliances to fit. It marks what came from photos, so it can be checked on site.
- **17 x 11 in.** (tabloid or ledger): every sheet, as described above.
- **ARCH D, 24 x 36 in.**: every sheet twice the size, with the border, a wider margin on the left for binding, the title block, tags, notes, dimensions and areas. Every scale doubles, so the floor plan is 1/4 in. = 1 ft.

**Print or save as PDF** prints them, one to a page; choose Save as PDF in the print window to keep a file. While one of a room's sheets is showing, **Print** with the room's name prints only that room's. **This sheet as SVG** downloads the one you are looking at, to open in a drawing program.

### For other design programs

Two buttons save the house as DXF, which 2020 Design, SketchUp Pro, AutoCAD, Chief Architect and others open. Kitchen designers in stores often work in 2020 Design, but ask which program yours uses and which files it can take.

- **3D house as DXF** is the whole house: walls with their openings, floors, ceilings, roof, doors, windows, and the cabinets, appliances, plumbing, outlets and lights as plain blocks at their real size. Furniture is left out. Each floor is one object, a single flat plane that runs under the walls between rooms like the slab does, so take flooring amounts from the printed finish schedule and not from its area. There are four: the house, the patio with the laundry, the garage and the storage room.
- **Floor plan as DXF** is flat, with dimensions and room names, to trace walls over.

**One unit is one inch.** The files say so, but not every program looks. If it asks, choose inches, and measure the whole house against the floor plan before drawing anything: about 25 times too small means it was read as millimeters. In 2020 Design, use **File > Import > From Local Storage**. Each kind of thing is on its own layer, so turn off `ROOF` and `CEILINGS` to look in from above, or `CABINETS` and `APPLIANCES` to start a kitchen empty. The stripped house comes out with its kitchen as planned: the range, the dishwasher, the fridge and the sink, and the cabinets around them on one grid. The walls come in as a model to look at and measure from, so a designer may still need to draw their own over them. Bring the kitchen's printed sheets along too.

[Innerscene's free DXF viewer](https://www.innerscene.com/tools/dxf-viewer) always starts in millimeters. Choose **Tools > Source units > in (inches)** each time you open a file there.

## Textures

Choose the texture button on any product of yours.

- **From a photo**: mark the four corners of one tile or one pattern repeat, and enter its real width. The app straightens it, evens out the light and blends the edges so it repeats.
- **Draw one**: terrazzo, limestone, marble, checker, wood, palm leaves, a painted sky and others, in your colors. Ones with depth, like paneling, planks, cane and carpet, also get a height map, so light and shadow fall across their relief instead of being painted on. Tile and planks stand up from their joints the same way.

Textures repeat at their real size. A 24 x 12 in. tile is always 24 x 12 in. next to a 60 in. tub.

Drawn textures travel in share links. Photo textures stay on your device and in backup files.

### Files from the maker

If a product's maker offers a 3D model or textures, open them with the folder button while editing the product. Its size stays the same.

- a 3D model as a GLB file, or a zip with one glTF or GLB model in it, fitted to the size of the product
- a picture of a texture, or a zip of texture maps. Set its real width with the texture button

FBX, OBJ and Blender files can't be read. Files you open stay on your device and in backup files, and share links leave them out.

## Backup and sharing

- **Options > Files > Back up** saves both houses, your products and your photos in one file, and **Restore** opens one. Clearing your browser's data deletes the project, so do this now and then.
- **Start over** puts back **This house** alone, keeping your products and the other house, or **Everything**.
- **Share**, in Options, copies a link to the house that is showing. Whoever opens it can walk through it, but can't change yours. The house is in the link itself.
- A project, backup or link from before there were two houses still opens. A saved project keeps its products, measurements and room notes, and Undo brings the rest back until you close the app.
- On an iPhone, use Share > Add to Home Screen. Safari can clear a website's data after a week without a visit, and an app on the Home Screen is exempt.

## How the code is laid out

| Folder | Contents |
| --- | --- |
| `src/model` | The house, products, placing and turning, walls, framing and fit checks, all in inches |
| `src/world` | The 3D view, made with [three.js](https://threejs.org): the house, furniture, materials, light and camera |
| `src/modes/build` | The tools and buttons around the 3D view |
| `src/modes/docs` | The interior design drawings, drawn as SVG |
| `src/data` | The house, the products it starts with, the samples, and the house as older saves knew it |
| `src/io` | Backup, share links, DXF files, older saves, and reading files you open |
| `src/textures` | Photo and drawn textures, and tile layouts |
| `src/render` | Small drawings of products |
| `src/dialogs`, `src/components` | Options and the other windows |
| `public/surfaces` | Seamless pictures of the surfaces the house has now, at real size. `src/world/materials.ts` says how big each one is |

The model knows nothing about 3D. While you point, a tool works out what the house would be if you let go, and the 3D view redraws only what is different.
