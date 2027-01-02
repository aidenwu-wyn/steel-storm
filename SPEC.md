# Steelstorm: game spec

A 3D battle game with tanks, planes, and infantry for the web browser, inspired by War Thunder, with simple blocky graphics.

## Status
| Step | What | Status |
|---|---|---|
| 1 | Bot mode | Built, waiting for playtest feedback |
| 2 | Unlocks: coins, prices, saved progress | Built, waiting for playtest feedback |
| 3 | Multiplayer: up to 8 players on the same Wi-Fi | Built, waiting for playtest feedback |
| 4 | Multiplayer over the internet | Built, waiting for playtest feedback |

Each step needs approval before it is built.

## Main decisions
- 3D, with the camera behind the vehicle, or in first person if you pick it in the settings
- Multiplayer with other people, plus a separate bot mode
- Most important features: dogfights (bombs were later replaced by missiles), unlockable vehicles, realistic damage
- **Vehicles are changed through a menu, never with a single key**
- Grass has patches of tall meadow grass with seed heads. It is only for looks: it does not hide anyone from bots or stop shots. Low graphics has no grass.
- Bots can be Easy, Normal, or Hard, picked on the map screen (the host picks in multiplayer). It changes how well they aim, how fast they shoot, and how often they dodge missiles, not their health or damage. Bots on the players' own team stay Normal. With players on both teams, every bot uses the chosen level.

## Battle
- Two teams of 20: 10 infantry, 5 planes (1 is a bomber), and 5 tanks each. In bot mode that is you and 19 bots against 20 bots. Bots switch roles when they respawn, so the team keeps this mix whatever you pick. Normandy, Iwo Jima, Okinawa, and Incheon add 2 Destroyers, 2 Battleships, and an aircraft carrier to the attackers, and 2 Submarines to the defenders (see Attack and defend). Midway, Leyte Gulf, Coral Sea, Marne, and Chosin Reservoir have their own mix (see Maps).
- Three capture points: A, B, and C. Tanks and infantry can capture. Each circle is 100 m across (`pointSize` in `js/config.js` is half of that), and bots spread out over the whole circle.
- Each team starts with 1150 tickets (1700 on Midway, 1900 on Leyte Gulf and Coral Sea). Holding fewer points than the enemy drains them, and each lost vehicle costs 10 and each lost soldier costs 2 (abandoning is free).
- **Last stand:** a team with no tickets doesn't lose right away. Nobody on that team can come back after being destroyed, except that anyone already waiting gets one last go (25 seconds to use it). The team loses when its last fighter is gone, but it wins if it holds all three points. The top of the screen shows how many are left, and the last 5 show on the enemy's map. If you are out, you watch your team: click to watch someone else.
- A battle lasts up to 10 minutes. When the clock runs out, the team holding the most points wins (if both hold the same number, the one with more tickets).
- On ten of the maps, one team attacks and the other defends instead (see Attack and defend).
- Seventeen maps. Bases and airfields are in the same places on all of them, except the two sea maps, which have none.
- Flak guns protect each base and airfield from enemy planes

## Attack and defend
Normandy, Stalingrad, Leningrad, Iwo Jima, Okinawa, The Bulge, Incheon, Kharkiv, Marne, and Chosin Reservoir. Green Hills, Kursk, El Alamein, Midway, Kabul, Leyte Gulf, and Coral Sea stay back and forth, with the rules above. The map page says which kind each map is.
- **Your side:** buttons above the maps let you pick Attack, Defend, or Random. The game remembers it.
- **Points:** the defenders start with all three. The attackers take them in order: A, B, then C. Only the current point can be captured, and a captured point stays captured. The points are in a line, each one farther back behind the last, so A is the closest to the attackers and C is the deepest.
- **Capturing:** needs more attackers than defenders in the circle, and takes longer than on other maps (65 seconds with at least 2 more attackers, 55 in Normandy and Okinawa, 45 on Iwo Jima, 42 in Incheon, 74 on the Marne, or 84 at Chosin; twice that with only 1 more). Defenders push it back, and it also slowly goes back when nobody is there. Pushing back a point that was more than 40% taken gives each defender in the circle 50 score.
- **Last stand:** attackers make one when their tickets run out, and they can still win by taking all three points. Defenders make one when C falls: they lose when nobody is left or the clock runs out, but if they take C back they can come back again.
- **Attackers win** by winning the defenders' last stand, by capturing all three points in their own last stand, or by holding more points than the defenders (2 of the 3) when the clock runs out.
- **Defenders win** if they still hold at least 2 points when the clock runs out, or if they beat the attackers' last stand. Defenders never run out of tickets, and holding points doesn't drain any.
- **Clock and tickets:** the settings are `battle.assault` in `js/config.js`, and a map can have its own.

| Maps | Clock at the start | Added for each captured point | Attackers' tickets | Defending bots come back after |
|---|---|---|---|---|
| Stalingrad, Leningrad, Kharkiv | 7:00 | 1:15 | 1100 | 9 s |
| The Bulge | 7:00 | 1:15 | 1150 | 8 s |
| Marne, Chosin Reservoir | 7:00 | 1:15 | 1150 | 7 s |
| Incheon | 7:00 | 1:15 | 1600 | 7 s |
| Iwo Jima | 7:00 | 1:15 | 1900 | 7 s |
| Normandy, Okinawa | 7:00 | 1:15 | 1900 | 5 s |

You and the attacking bots always come back after 5 seconds.

- **Where the attackers start:** all their tanks and soldiers start from one place: the beach on maps with a sea (the quay in Incheon), or the edge of the map on the others. When they capture a point, that point becomes their new starting place.
- **Where the defenders start:** at the next point behind the one being fought over. For point C, it is their last base behind it.
- There are no separate camps on these maps. The starting place is where tanks and soldiers can change vehicle, and it has a ring in the team's color.
- **Ships:** only the attackers have Destroyers, Battleships, and a carrier. Only the defenders have Submarines.
- The attackers always come from the same side of the map and use the airfield there, whichever team they are.
- **On screen:** the clock takes the place of the defenders' tickets, with a line underneath that says what to do. Points that are not in play are faded.

## Maps
The game opens on the main menu: Play, Play together, Upgrade vehicles, Customize vehicles, Stats, Settings, How to play (the controls), and Credits. "Play" opens the "Fight bots" page with a picture of each map and a Random button, which never picks the same map twice in a row. The minimap shows the map too.

| Map | What it is like | Good for |
|---|---|---|
| Green Hills | Rolling hills, trees, and a village | Everything |
| Normandy | The attackers start on a beach with bunkers, obstacles, and the sea. Behind it are fields split by hedgerows, with a village and a church. | Ambushes |
| Stalingrad | A ruined city: broken walls to fight inside, burnt-out buildings, and two factories. Smoke rises from fires. | Infantry |
| Kursk | Wide open golden fields with zigzag trenches, hay bales, and a few farmhouses | Tanks |
| Leningrad | A snowy city with a frozen river and four bridges. Point B is an island. Tanks can drive on the ice. | City fights |
| Iwo Jima | A volcano island with black sand. Point C is in the crater on top of Mount Suribachi (55 m high), with a road up from each team's side. Point B is an old airstrip with trenches, and point A is just behind the beach. | Climbing and high ground |
| Okinawa | Two steep green ridges with passes to drive through. Point B is a castle on a hill, point C is a village, and point A is just behind the beach. | Infantry and ambushes |
| El Alamein | A hot desert with sand dunes, four rocky ridges, and zigzag trenches. Sandbags surround the points, with palm trees, small huts, and burnt-out tanks in between. | Long tank shots |
| Midway | One island for each team, with the ocean all around. The water between them is shallow enough for tanks and soldiers to cross, and sandbars lead to the three points. Each team has 10 planes (2 are bombers), 4 tanks, 6 infantry, 3 destroyers, and 2 battleships, and starts with 1700 tickets. | Planes and ships |
| The Bulge | A thick snowy forest with roads cut through it, foxholes, and a village with a church at point B | Ambushes |
| Incheon | A 1950 port city. The attackers start on a stone quay with cranes, warehouses, crates, and a sea wall. Point A is just behind it, point B is among low houses, and point C is on top of Observatory Hill (13 m high). | City fights and ships |
| Kharkiv | A big city with tall buildings, wide streets, and a giant square | City fights |
| Kabul | A dusty city between snowy mountains, with steep hills and an old fort in the middle | Hills and ambushes |
| Leyte Gulf | Open sea with green islands. **Only ships and carrier planes.** Each team has 6 Destroyers, 4 Battleships, 2 Submarines, 4 planes, and a carrier. | Big ship battles |
| Coral Sea | Open blue sea with small sandy islands. **Only ships and carrier planes.** Each team has 6 Destroyers, 2 Battleships, 3 Submarines, 5 planes, and a carrier. | Submarines and planes |
| Marne | Trenches, barbed wire, wheat fields, and a river. **Only soldiers and paratroopers**, 20 on each team. | Infantry |
| Chosin Reservoir | Snowy mountains around a frozen lake. **Only soldiers and paratroopers**, 20 on each team. | Infantry |

- **Sea zones (Leyte Gulf and Coral Sea):** the three points are circles of buoys in the water, and ships capture them by sailing inside. A submarine must be on the surface to capture. Losing ships costs tickets too. Planes always start on the carrier.

- Weather (falling snow, smoke, haze) is only for looks
- On The Bulge and Leningrad, tanks and anti-tanks can get stuck in the snow. Every 100 m driven in snow has a 10% chance to stop them for 4 seconds. They can still aim, shoot, and repair, but can't drive or turn. The Bulge's roads and foxholes, Leningrad's ice, and each team's base are safe. Leningrad's snowy streets are not.
- Soldiers can push slowly through hedges, but tanks have to go around. Gaps in ruined walls only fit soldiers.
- The sea can't be crossed on the ground. Ships start at each team's end of it.

## Pillboxes and anti-air guns (Normandy, Iwo Jima, and Okinawa)
Each point has two pillboxes and two anti-air guns just outside its circle. Bot tanks with nobody else to shoot at shell the enemy ones within 330 m, on every map that has them. They belong to whichever team holds the point and show its color. On the small map, squares are pillboxes and triangles are anti-air guns.

| | Pillbox | Anti-air gun |
|---|---|---|
| Good against | Soldiers | Planes |
| With nobody on it | Shoots by itself at enemy soldiers within 120 m, but weakly | Does nothing |
| With a soldier on it | Much stronger, 100 bullets before reloading | Orange circles show where to aim, 80 bullets before reloading |
| The soldier | Is safe inside until it is destroyed | Can be shot |
| To destroy it | 4 hits | 2 hits, right on it or within 3 m |

- Walk up and press E to use one, and E again to get off. If a bot is on it, the bot makes room for you.
- Tank shells and rockets count as 1 hit. Bombs and ship guns count as 2, and only need to land within 7 m. Your own team can't damage them. Destroying one gives 50 points, and the soldier using it is lost too.
- A destroyed one is rebuilt after 90 seconds, once nobody is standing there
- Losing the point makes the soldier get off
- Bot soldiers near an anti-air gun run to it when an enemy plane is around. They leave the pillboxes to shoot by themselves.

## Look

- The menus and the battle display are black and red. In battle, blue still means your team and red the enemy, and green and yellow still mean ready and not ready.
- "Main menu" in the vehicle menu and on the Esc screen ends the battle. It asks first, because you get no coins for a battle you leave. The end screen has the button too.

## Vehicle menu
- Tanks, anti-tank vehicles, planes, helicopters, bombers, infantry, and ships have separate pages (ships only on maps with a sea), with buttons at the top to switch. Each page remembers your last pick.
- The left side of a page is a grid of small cards: a picture, flag, and name, and the price if it is locked. The right side shows the vehicle you picked in 3D, in your own paint (drag to turn it, scroll to zoom). It is always as big as the window allows. Below it are what it does, its bonus, and bars for its stats. Every vehicle on a page has the same bars, and the best one on that page fills the bar. In a small window, the big view is above the grid.
- The battle's points, tickets, and minimap are hidden while this menu is open.
- Opens at the start and after being destroyed
- Also available when stopped in your base circle, landed and stopped at your airfield or on your carrier, or standing still at a camp (on attack and defend maps, in your base circle): press Esc, then click "Change vehicle"
- Not available in the field or in the air
- The battle keeps going while it is open, and a parked vehicle can still be hit
- 5 second wait after being destroyed
- **Abandon tank:** 100 m or more from the middle of your base, press Esc and click "Abandon tank" to give it up and pick a new vehicle. It asks if you are sure first. The screen reminds you while you drive, and closer to base the button is grayed out and says how much farther to go. It costs no tickets, but you still wait for a new vehicle. An enemy who hit you in the last 15 seconds gets the kill.

## Points
Harder targets give more points when you destroy them. Points only count for your score at the end, not for coins.

| Target | Points |
|---|---|
| Soldier or paratrooper | 40 |
| Tank, anti-tank vehicle, or jet | 100 to 175 |
| Bomber | 250 to 325 |
| Transport plane | 300, plus everyone inside |
| Destroyer | 400 |
| Submarine | 500 |
| Battleship | 800 |
| Aircraft carrier | 1500 |

Tanks and planes that cost more coins give more: half their price on top. Capturing a point gives 50, and hits on ships and tanks give a few too.

## Stats
Hold Tab during a battle to see the stats, and let go to hide them. A "Stats" button on the main menu, vehicle menu, Esc screen, and end screen opens them too. The numbers are for one battle only: they start at zero each battle. The main menu shows your last battle until the page is closed or refreshed.

Your own four numbers are big at the top. Below are all 20 fighters on each team, most kills first, with your row lit up.

| Stat | What counts |
|---|---|
| Kills | Enemies you destroyed |
| Deaths | Vehicles you lost, including ones you gave up |
| Assists | You damaged an enemy, and a teammate destroyed it within 60 seconds. Hits stop counting once the enemy is fully repaired or healed |
| Damage | How much harm you did. Destroying a healthy target is worth its points before the price bonus (soldier 40, tank or jet 100, bomber 250, carrier 1500), and partial damage counts for part of that |

The one who gets the kill also gets the damage that was left. Hits that bounce, and hits on buildings, pillboxes, and guns, don't count as damage. Carriers sail by themselves, so they are not on the list.

## Play together
Up to 8 people on the same Wi-Fi, each on their own computer, with bots filling both teams.

1. On one computer, double-click `Play together.command` in the game folder. It needs Node. A window opens and shows an address. Keep it open.
2. On that computer, click "Play together" in the game.
3. On the other computers, open the address in a browser and click "Play together" too.

The page joins nothing until you choose:
- **Quick Join:** puts you in a public game with space, or opens a new one
- **Create public game:** you pick the map first, and then your game is open. You can change the map until the battle starts
- **Open games:** a live list of the public games: the host's name, the map, co-op or versus, how many players, and if the battle has started. "Join" enters that game. Private rooms are never in the list
- **Create private room:** makes a room with a 4-letter code to share. The code is only shown for private rooms
- **Join with code:** enters a friend's room. A wrong code says so, and does not make a new room

Then the room page shows who is there and what it is waiting for. "Leave room" goes back to the choices. If the connection drops, the page gets back into the same room by itself.

- Before each battle, the host chooses "Co-op against bots" or "Versus", picks the map, and starts. It needs at least 2 players. On attack and defend maps, "Attack" and "Defend" mean the team of the player who starts
- Each player sees their own team in blue and the enemy in red, and sees the other player's paint
- If the host leaves, the player who has been there longest becomes the host and gets a message. The "Leave this battle?" page tells the host who that will be. The battle goes on
- **Limits, so nobody can use up the server** (`LIMITS` in `server.js`): 2 battles, 20 rooms, and 200 connections at once. One address can have 10 connections and 1 battle. When something is full, the game says so
- **Walking away:** after 3 minutes without a key or the mouse, the game asks "Are you still there?". After 30 more seconds you leave the room, and a bot takes over. A host waiting alone gets 10 minutes
- Both players earn coins. The host can turn on saved vehicle upgrades in the lobby before battle. They start off by default.
- Someone who leaves or loses the connection is replaced by a bot and can come back while the battle lasts. If both are gone for a minute, the battle ends
- Coins, unlocked vehicles, and paint are saved in each browser, for the address it uses. So the game is shared on its usual address (port 8090, the same as `share/Start server.command`), and only the battle itself uses port 8091. Opening port 8091 sends you on to 8090. If the first part of the address changes, that browser starts fresh
- A copy of the game opened from a folder can join too: type the other computer's address on the "Play together" page
- Only computers on the same network can join, up to 8 in each room, and only the game's own files are shared
- The server runs the whole battle and sends changes 60 times a second (about 200 KB per second for each player). Each computer shows things about 0.03 to 0.05 seconds late, or more on slow Wi-Fi, so movement stays smooth

### Over the internet
On the website, "Play together" works without a server, for free. The rooms and pages are the same as on Wi-Fi. What is different:

- **The host's browser runs the battle** in a background worker (`js/host.js`), so it keeps going when the host looks at another tab. Friends connect straight to it (WebRTC). The room rules are in `js/room.js`, which the Wi-Fi server uses too
- **If the host leaves, the game ends for everyone.** The host is warned before leaving, and the others get a message. Nobody else can take over
- Firebase's Realtime Database keeps the list of open games and introduces players to each other. It never carries the battle. `database.rules.json` says who can write what: one room for each player, and only small, checked values. A closed page takes its game off the list
- Players get a nameless account for each tab. It is not linked to their Google account or profile
- Friends get 30 updates a second, about 1 Mbit/s for each friend. With 8 players the host needs 5 to 10 Mbit/s of upload
- Some networks, like at schools and offices, block direct connections. The game says so
- Players in the same game connect directly, so their computers can see each other's internet address
- Everyone needs the same version of the game. If not, it asks to reload
- The free plan allows 100 database connections at once. Only hosts and players looking at the list use one
- Try it locally with the Firebase emulator (database, auth) and `?online` at the end of the address

**First person:** drawn by `js/cockpit.js`. Your head leans a little with the vehicle, shakes on rough ground, and is pushed back by the cannon. The mouse works the same as in the normal view. Ships, pillboxes, anti-air guns, and riding in the transport plane always use the normal view.
- **Tanks:** you stand in the hatch of your real turret, and turn with it. The game finds a flat spot on the roof of each model with a clear view ahead. Zooming in shows the gunner's sight: triangles for old German tanks, an arrow for old Soviet ones, a cross for old American and British ones, and a green one with range, reload, and turret direction for modern tanks.
- **Planes:** you see your own real nose, wings, and propeller around the cockpit. There are four: screens for jets, round dials for the Zero and Me 262, a wide one with a control wheel for bombers, and flat windows for helicopters. All instruments work: speed, height, horizon, radar, fuel, engine, weapons, and warning lights. The stick and throttle move with you. Jets and helicopters have a green display on the glass, with lines on the real horizon.
- **Soldiers:** you see your own arms and gun.
- The bombsight and the sniper scope are the same in both views.

**Save file:** a guest's progress belongs to one browser at one address, so this is how to move it, for example from a copy on your own computer to the website. The file has coins, unlocked vehicles, upgrades, paint, and totals, but no name or picture. Loading shows what the file has and what it replaces, and asks first. A file that isn't a Steelstorm save changes nothing. It works for signed-in players too; their profile keeps any upgrade that is higher than the one in the file.

## Profiles
Signing in with Google is optional. Guests play the same game, and their progress stays in the browser.

- **What a profile has:** a player name, a logo, coins, unlocked vehicles, upgrades, paint, and totals (battles, wins, destroyed, lost). Other players only see the player name and logo. The Google name, email, and photo are never shown or put in the profile
- **Logos:** 24 pictures of the game's own tanks, planes, ships, guns, and soldiers, on 8 background colors. They show on the main menu, in the profile, in rooms, and in the list of open games. Guests have a gray star
- **Profile picture:** players can add one, when they create the profile or later. It is cut to a square and made small, and hidden details in the file (like the place) are removed. Only its owner sees it. Other players see the logo, so nobody has to check the pictures
- **First time:** you pick a player name and a logo, and can move the progress from this browser into the profile
- **Saving:** first in the browser, then online about 2 seconds later. Without a connection you can keep playing, and it is saved online later
- **Two computers:** coins and stats earned on both are added together, and every unlocked vehicle and upgrade is kept
- **Signing out** goes back to the guest's progress. **Deleting a profile** asks first, and then Google asks you to sign in again. It is gone forever
- **Cheating:** the browser counts the coins, so someone could change their own. Hosts can keep upgrades off so saved levels give no advantage in multiplayer

## Coins and unlocking
You start with one tank and one plane from each nation:

| Nation | Tank | Plane |
|---|---|---|
| USA | Sherman | A-10 |
| Russia | T-34 | MiG-29 |
| Germany | Panzer IV | Me 262 |
| UK | Challenger 1 | Typhoon |
| France | AMX-30 | Mirage 2000 |
| Japan | Type 90 | F-2 |
| South Korea | K1 | FA-50 |
| China | Type 96 | J-10 |

The B-17, He 111, and G4M bombers, soldiers, and ships are free too. Other tanks, anti-tank vehicles, planes, and bombers are unlocked with coins and stay unlocked.

| Earn coins | Coins |
|---|---|
| Finish a battle, win or lose | 5 |
| Win it | 5 more |
| Destroy an enemy, soldiers too | 1 each, up to 10 a battle |
| Attack and defend maps: points your team holds at the end, win or lose | 5 each |

Coins are paid when the battle ends, so leaving early earns nothing.

| Price | Tanks | Planes |
|---|---|---|
| 50 | Hellcat, Jagdpanther, SU-100, Achilles, ASU-85, M56 Scorpion | Zero |
| 60 | Tiger I, IS-2, Type 89, AMX-10 RC | Alpha Jet A |
| 70 | | Tornado |
| 80 | | KF-16 |
| 100 | T-90 | KF-21 |
| 110 | Leclerc, Leopard 2, Challenger 2, Type 99 | Rafale, F-15J |
| 120 | Type 10 | Harrier, F-35 |
| 130 | M1 Abrams, K2 Black Panther, Challenger 3 | Su-57, J-35 |
| 140 | | J-20 |
| 150 | | F-22 |

Helicopters: Z-19 50, Eurocopter Tiger 80, AH-1Z Viper 90, Z-10 90, Mi-28 Havoc 110, Ka-52 Alligator 120, AH-64 Apache 130.

Bombers: LeO 451 80, Lancaster 100, Haneul 110, H-6 130, Tu-95 150.

- Planes cost more the better they are. Tanks are about equally strong, so newer ones cost more just for their look and style.
### Upgrades
You can spend coins to make a vehicle better. Each vehicle you own has 4 stats, with up to 5 levels each. Each level makes that stat 5% better, so 25% at most.

| Level | 1 | 2 | 3 | 4 | 5 | All 5 |
|---|---|---|---|---|---|---|
| Coins | 5 | 10 | 15 | 20 | 25 | 75 |

| Stat | Tanks | Planes | Bombers | Infantry | Ships |
|---|---|---|---|---|---|
| Speed | Driving, reversing, and speeding up | Flying and boosting | Flying and boosting | Walking and sprinting | Sailing and speeding up |
| Armor | Thicker armor, and parts break less easily | Bullets do less damage. Missiles, shells, and cockpit hits still destroy it | Bullets and missiles do less damage | Health, up to 125 | The hull takes less damage |
| Damage | Shells get through more armor and hit more inside, stronger machine gun | Stronger bullets, and missiles hurt ships more | Bigger bomb blasts, stronger automatic guns | Stronger bullets, rockets get through more armor and have bigger blasts | Stronger shells with bigger blasts |
| Reload | Cannon and machine gun | Guns, and the wait between missiles | Automatic guns, and the wait between bombs | Shots, reloading, and rockets | Big guns |

- The page looks like the paint shop: the vehicle in 3D with its 4 stats under it, and flags and a grid of picture cards on the right. It only shows vehicles you own, and each card shows how many levels you bought, like 7/20.
- Buy them with "Upgrade vehicles" on the first screen, or "Upgrade" in the vehicle menu. Upgrades bought during a battle work from the next time you deploy.
- They belong to one vehicle, last forever, and are saved in the browser. The vehicle menu shows how many the picked vehicle has. Locked vehicles must be unlocked first.
- Only you have upgrades. Bots never do.
- The prices and strength are `upgrades` in `js/config.js`.

### Unlocking
- Unlock in the vehicle menu: pick a card, click "Unlock", then confirm. Cards go from cheapest to most expensive. Locked ones are darker and show their price.
- You can paint a vehicle before you unlock it
- Bots can use every vehicle
- Anyone who bought a vehicle that later became a starter got the coins back. The Badger and the Kestrel were taken out of the game, and anyone who had them gets back the coins, with the ones spent on their upgrades
- Coins and unlocks are saved in the browser. Clearing its data, or using another browser, starts over.

## Paint shop
- Open it with "Customize vehicles" on the main menu, or "Customize" in the vehicle menu
- Vehicles are in the same groups as the vehicle menu: Tanks, Anti-tank, Planes, Helicopters, Bombers, Infantry, and Ships. Each group remembers the last one you painted. You can paint vehicles you haven't unlocked yet
- Each vehicle has its own main color, pattern (plain, camo, stripes, or digital), and pattern color
- Every vehicle except the soldiers starts with "Original": the colors its model came with. It stays that way until you pick a pattern
- The picture on each card shows your own paint, here, in the vehicle menu, and in the upgrades. "Reset this vehicle" brings back the original
- 15 ready-made colors, plus a picker for any color, with a spinning 3D preview
- Pick a vehicle the same way as in the vehicle menu: buttons at the top for the kind, flags for the nation, and a grid of picture cards. Patterns and colors are right under the vehicle
- The vehicle is always as big as its window allows. Look closer with the + and − buttons or by scrolling on the picture. Drag the picture to turn it, or press "Stop turning".
- Designs are saved in the browser. Paint only changes looks, not armor or speed.
- Team markings stay blue or red, so friends and enemies are easy to tell apart
- Every vehicle from a real nation has its flag on both sides. The flag never changes with paint or team.

## Vehicles
**Nations:** USA, Russia, Germany, UK, France, Japan, South Korea, and China. Each has at least two tanks, two jets, and one bomber. The Tanks, Anti-tank, Planes, Helicopters, and Bombers pages have a row of nation buttons with flags, to show one nation or all of them. The choice stays when you change pages; a page where that nation has nothing shows everything. Teams are mixed: either team can use any nation.

**Tanks:** nineteen tanks. You start with one from each nation and unlock the rest with coins. They are the same except for what the table shows: 58 km/h, 76 mm cannon, 40 shells, machine gun with 1000 bullets, crew of 4. The gun adjusts for shell drop by itself. Bots get a random tank each time.

| Tank | Special | Armor (front / side / rear) |
|---|---|---|
| Panzer IV (Germany) | More armor, on the turret too | 100 / 60 / 45 mm |
| Sherman (USA) | All-round | 80 / 45 / 35 mm |
| T-34 (Russia) | Shells that get through have a 40% chance to damage a third thing inside instead of two | 80 / 45 / 35 mm |
| Tiger I (Germany) | Thick armor on every side. 88 mm cannon gets through 140 mm, and its shells fly 15% faster. 43 km/h, turret turns 35% slower, reload 4.9 s | 95 / 75 / 60 mm |
| IS-2 (Russia) | Cannon gets through 145 mm, 50% chance to damage a third thing inside. 47 km/h, reload 6.5 s, 28 shells | 90 / 55 / 45 mm |

Modern tanks are as strong as the older ones, by choice. In one-on-one bot duels against a tank with the normal numbers, each wins about half the time (47 to 55%). The M1 Abrams and Leopard 2 are at the top of that.

| Modern tank | Better at | Worse at |
|---|---|---|
| M1 Abrams (USA) | Armor 86 mm front, turret 106 mm front and 62 mm side. Cannon gets through 136 mm. 65 km/h, speeds up faster | Nothing, but it costs 130 coins |
| T-90 (Russia) | 50% chance to damage a third thing inside | Reload 4.8 s |
| Leopard 2 (Germany) | 68 km/h, speeds up faster. Cannon gets through 138 mm, shells fly 6% faster, armor 84 mm front, turret 95 mm front | Nothing, but it costs 110 coins |
| Challenger 2 (UK) | Armor 90 / 50 mm | 50 km/h |
| Leclerc (France) | Reload 4 s | Armor 74 / 42 mm |
| Type 10 (Japan) | Turns, speeds up, and reverses faster | Armor 76 / 42 mm |
| K2 Black Panther (South Korea) | Turret turns 40% faster, shells fly 15% faster | 30 shells |
| Type 99 (China) | Cannon gets through 132 mm instead of 122 | Reload 4.9 s |
| Challenger 3 (UK) | Cannon gets through 138 mm, shells fly 12% faster, armor 88 / 50 / 38 mm, turret 100 mm front | 52 km/h, reload 4.8 s |
| Challenger 1 (UK) | Armor 84 / 52 / 42 mm | Turret turns 25% slower |
| AMX-30 (France) | 68 km/h, turns and speeds up faster | Armor 74 / 42 mm |
| Type 90 (Japan) | Reload 4.1 s | Turns 20% slower |
| K1 (South Korea) | Shells fly 30% faster | Reload 4.7 s |
| Type 96 (China) | 25% chance to damage a third thing inside | Sides 40 mm |

**Anti-tank vehicles:** eight vehicles built to destroy tanks, on their own page of the menu. They follow the same rules as tanks: they start at the base, capture points, have a machine gun, and can be abandoned. Bots use them too, as part of their team's tanks.

| Vehicle | Good at | Bad at | Top speed | Armor (front / side / rear) | Cannon gets through | Reload |
|---|---|---|---|---|---|---|
| Hellcat | Speed and quick shots | Almost no armor | 86 km/h | 30 / 20 / 20 mm | 165 mm | 3.8 s |
| Jagdpanther | Its lower front stops normal tank shells, but not stronger ones like the Type 99's from under about 175 m. The upper front (105 mm) lets normal shells through when hit fairly straight from under about 400 m. 40% chance to damage a third thing inside | No turret, weak sides | 50 km/h | 80 / 50 / 40 mm | 185 mm | 5.5 s |
| SU-100 | Always damages three things inside | No turret, slow reload, 30 shells | 54 km/h | 90 / 45 / 40 mm | 220 mm | 7 s |
| Achilles | Strong cannon on a full turret | Thin armor, turret turns 40% slower | 50 km/h | 50 / 30 / 25 mm | 175 mm | 4.5 s |
| Type 89 | Quick, and its shells fly 30% faster | Almost no armor, 25 shells | 61 km/h | 35 / 22 / 20 mm | 195 mm | 5.5 s |
| AMX-10 RC | On six wheels: very fast, and 50 km/h in reverse. Shells fly 18% faster | Almost no armor, 38 shells | 85 km/h | 30 / 20 / 20 mm | 160 mm | 4.5 s |
| ASU-85 | Loads very fast, good front armor, 45 shells | No turret, thin sides, slow | 45 km/h | 75 / 20 / 18 mm | 150 mm | 3.3 s |
| M56 Scorpion | Very strong cannon, turns quickly, 40% chance to damage a third thing inside | No turret, no real armor, slow, 29 shells | 45 km/h | 18 / 16 / 16 mm | 190 mm | 4.6 s |

A normal tank cannon gets through 122 mm. With no turret, the gun only swings about 11 degrees to each side (29 on the M56 Scorpion). When you stop, the whole vehicle turns by itself to where you aim; while driving, you steer it. Broken tracks or a broken engine stop it from turning. Bots without a turret stop and face an enemy tank before shooting.

**Moving tracks:** tank and anti-tank tracks are made of links that roll around the wheels, and the wheels turn with them. In a turn the outer side runs faster, and turning on the spot runs the two sides in opposite directions. Broken tracks stop moving. It is only for looks.

**Tank machine gun:** press 2 for the machine gun and 1 for the cannon. It sits beside the cannon, is good against planes, and can't get through tank armor. It can wear down a tank's tracks from the side: about 5 seconds of steady hits breaks them. An orange "Aim here" circle shows where to aim at a moving plane up to 700 m away. If there are none, the screen says so. The cannon keeps reloading while the machine gun is in use, and the machine gun still works if the cannon breaks. Bullets refill at base. Bot tanks use both: the cannon on tanks, and the machine gun on nearby planes when there is no tank to shoot or the cannon is reloading.

**Planes:** twenty-one planes. You start with one from each nation and unlock the rest with coins. Each has machine guns, 4 lock-on missiles, boost, a dodge roll, and flares on **E**, plus one small bonus that is always on. They can stall and crash. Landing and stopping at the airfield, or on your carrier, repairs and rearms them.

| Plane | Good at | Speed | Bonus, always on |
|---|---|---|---|
| Su-57 | Turning | 300 km/h | The sharpest turns of all |
| J-20 | Stealth | 315 km/h | Enemies need 50% longer to lock on to it |
| F-35 | Sensors | 285 km/h | Locks on in 0.6 seconds instead of 1, and spots enemies from 40% farther |
| A-10 | Hunting tanks | 215 km/h | Its gun goes through the armor of every tank: about 15 good hits destroy one. It is also tough and survives one missile. |
| F-22 | Dogfights | 325 km/h | Shoots 20% faster and turns sharper |
| Typhoon (UK) | Quick starts | 305 km/h | Speeds up 30% faster |
| Rafale (France) | Missiles | 290 km/h | Carries 6 missiles instead of 4 |
| F-2 (Japan) | Hunting ships | 295 km/h | Missiles hurt ships 60% more, and it has 900 bullets instead of 600 |
| KF-21 (South Korea) | Boosting | 300 km/h | Boost lasts 7 seconds instead of 5 |
| Tornado (Germany) | Getting away | 310 km/h | Flares are ready in 9 seconds instead of 15 |
| Harrier (UK) | Hovering | 280 km/h | Stops in mid-air, takes off and lands straight up and down |
| Mirage 2000 (France) | Climbing | 300 km/h | Climbs and dives sharper than any other |
| F-15J (Japan) | Long range | 310 km/h | Locks on from 850 m instead of 650 |
| FA-50 (South Korea) | Quick shots | 285 km/h | Next missile is ready in 1 second instead of 2 |
| J-10 (China) | Dodging | 295 km/h | Dodge roll is ready in 2.5 seconds instead of 4 |
| MiG-29 (Russia) | Close fights | 300 km/h | Locks on with the cursor a bit off target |
| Me 262 (Germany) | Guns | 290 km/h | Bullets hit planes 30% harder |
| Zero (Japan) | Tight circles | 245 km/h | Flies slowly and turns almost as sharply as the Su-57. A World War II plane with a propeller, so its boost has no flames. |
| J-35 (China) | Stealth and boosting | 305 km/h | Boost comes back in 3.5 seconds instead of 7 |
| KF-16 (South Korea) | Fast missiles | 300 km/h | Missiles fly 25% faster |
| Alpha Jet A (Germany) | Helping soldiers | 270 km/h | Cannon hurts soldiers twice as much, and gets through thicker armor |

**Bombers:** eight big, slow planes, one for each nation, on their own page.

| Bomber | Bombs | Speed | Bonus |
|---|---|---|---|
| B-17 (USA) | 8 | 223 km/h | Automatic guns shoot 30% faster |
| He 111 (Germany) | 6 | 216 km/h | Turns the best |
| G4M (Japan) | 5 | 238 km/h | Bombs hurt ships over 50% more |
| LeO 451 (France) | 7 | 245 km/h | Speeds up 30% faster |
| Lancaster (UK) | 10 | 216 km/h | Bigger explosions: tanks within 9 m, soldiers within 20 m |
| Haneul (South Korea) | 8 | 259 km/h | Small radar dot. Made up, because South Korea never built its own bomber. |
| H-6 (China) | 9 | 281 km/h | The fastest |
| Tu-95 (Russia) | 12 | 252 km/h | The most bombs |

- **Bombs:** each left click drops one. A circle on the ground shows where it will land, and turns green when an enemy you can see is inside. Right click opens the bombsight, which looks at that spot and keeps the plane level. A bomb destroys tanks within 7 m, damages them out to 14 m, hurts soldiers within 16 m, and takes 14% off a destroyer.
- **Automatic guns:** shoot at the closest enemy plane within 100 m. Only half of the bullets are aimed at the plane, and the rest fly past it. A normal jet that stays 60 to 90 m away lasts about 6 to 8 seconds, and shooting one down counts as your kill.
- Bombers take 40% of the usual bullet damage and survive one missile. They have boost and flares, but no missiles, forward guns, or dodge roll. They are too big for the carrier.
- Landing and stopping at your airfield loads one bomb every 1.5 seconds
- Each team has one bot bomber, unless you fly one. Bot bombers get a new bomb every 9 seconds in the air. Bot fighters shoot at bombers from farther away and turn off before the guns reach them, but some still get hit.

**Helicopters:** seven attack helicopters on their own page, all unlocked with coins. They count as planes for the team mix, so up to 2 of a team's 5 bot planes are helicopters.

| Helicopter | Missiles | Speed | Bonus |
|---|---|---|---|
| AH-64 Apache (USA) | 8 | 173 km/h | Missiles lock on twice as fast |
| AH-1Z Viper (USA) | 8 | 187 km/h | Missiles turn 60% sharper, so they are good against planes |
| Mi-28 Havoc (Russia) | 8 | 166 km/h | Survives one missile, and bullets do 25% less damage |
| Ka-52 Alligator (Russia) | 8 | 180 km/h | Two rotors and no tail rotor: flies sideways at full speed, and never spins out of control |
| Eurocopter Tiger (Germany) | 8 | 184 km/h | Small radar dot |
| CAIC Z-10 (China) | 10 | 176 km/h | The most missiles, and the next one is ready in 2 seconds instead of 3 |
| Harbin Z-19 (China) | 6 | 202 km/h | The fastest |

- **Flying:** hold Space to go up and left Shift to go down. W, S, A, and D fly forward, back, and sideways. Let go of everything and it stops and hovers. The nose turns to where you look. It can't stall. It climbs over hills by itself unless you hold Shift, and it can fly up to about 260 m high.
- **Weapons:** the gun under the nose follows the crosshair by itself, everywhere except behind. It gets through a tank's top and rear armor, but not the front. Missiles lock on like a plane's, and the helicopter doesn't have to point at the enemy. Right click zooms in. Flares are ready every 10 seconds. There is no boost or dodge roll.
- **Landing:** on any flat land, slowly, or on your own carrier. At the airfield or on the carrier it repairs quickly and loads one missile every second. In a field it only repairs slowly. It can't land on water, and just stays above it.
- **Damage:** the parts are engine, rotor, and tail. With a broken engine it glides down, and can land and repair. A broken tail rotor makes it spin around (not the Ka-52). Going down fast puts out a fire. A slow bump into a building only pushes it back, a fast one destroys it.
- Bot pilots stay low, stop a few hundred meters from an enemy, and move from side to side while they shoot.
- `heli` in `js/config.js` has the numbers for flying. `stepHeli` and `botHeli` in `js/sim.js` do the flying.

**Hovering (Harrier):** hold W and aim up to lift straight off. In the air, hold S to slow to a stop. Then it floats at the same height: aim up to rise, hold S to sink, and hold W to fly off. Aiming down doesn't make it sink, so it can shoot at the ground. It can land gently on flat land anywhere, but not on water, steep slopes, or buildings. Parked away from an airfield, it slowly repairs itself but gets no bullets or missiles, can't change vehicle, can't capture points, and can be attacked by bots. With a broken engine it can't hover.

**Radar (planes):** a round green screen above the minimap. You are in the middle, up is the way you face, and the edge is 1000 m away (1400 m in the F-35). A line sweeps around every 1.5 seconds and lights up the planes it passes: enemies red, friends blue. It doesn't show ships, tanks, soldiers, or planes on the ground. Enemies hiding behind hills or buildings don't show.

**Stealth:** the stealthier a plane is, the smaller its dot and the closer it gets before it shows up.

| Dot | Planes | Enemies find it from |
|---|---|---|
| Tiny | J-20, F-22, J-35, F-35 | 400 to 500 m |
| Small | Su-57, KF-21, Eurocopter Tiger, Z-19 | 600 to 750 m |
| Medium | Zero, Alpha Jet A, KF-16, FA-50, Typhoon, Rafale, J-10, F-2, Mirage 2000, Me 262, AH-1Z Viper, Z-10 | 800 to 900 m |
| Big | Harrier, MiG-29, Tornado, F-15J, A-10, AH-64 Apache, Mi-28 Havoc, Ka-52 Alligator | 1000 m |
| Huge | All bombers except the Haneul, which is Small (700 m) | 1000 m |

An F-35 finds planes from 40% farther than that. The same distances limit missile locks, and minimap marks for Tiny and Small planes. Bot pilots also can't pick a plane as a target until it is that close (Big ones from anywhere).

**Flares (planes):** E drops 8 burning flares. Standard missiles chasing you from 25 to 250 m away go after them instead. That works for 1 second after you drop them, so too early is wasted. They then need 15 seconds, and never run out. Bot pilots use them against about a third of missiles. Radar missiles ignore flares. Roll or turn sharply between 35 and 230 m to break radar lock.

**Missiles (planes):** hold the cursor over an enemy plane or tank for 1 second to lock on (650 m range, with a clear view), then press F. Each missile needs its own lock, and there is a 2 second cooldown between missiles. One hit destroys a plane (the A-10 survives the first); a healthy tank takes two. Bot pilots use them too.

**Dodge roll (planes):** Space does a full barrel roll that slides sideways and shakes off missiles 35 to 230 m away. It then needs 4 seconds. A or D picks the side. A well-timed hard turn can also dodge a missile. Bot pilots roll away from about a third of missiles.

**Boost (planes):** hold left Shift to boost for up to 5 seconds, and release to stop early. If any boost is left, it starts refilling right away (7 seconds from empty to full) and can be used again before it is full. Using it all up starts a 7 second cooldown, and then it comes back full. Top speed goes up by about half. It doesn't work with a broken engine. Bot pilots boost to chase planes and escape missiles.

**Infantry:** four soldiers, all free, playable by you and used by bots. You pick one on the Infantry page. On each team about 40% of the soldiers are Riflemen, 25% are Marksmen, 20% are Paratroopers, and 15% are Snipers. The camera sits behind the right shoulder.
- Starts at one of the team's three camps, about 230 m from the points, picking one without enemies nearby (attack and defend maps have one starting place instead)
- Runs at 23 km/h, sprints at 40 km/h with Shift, and jumps with Space
- 100 health, which heals after 6 seconds without being hit

| | Rifleman | Marksman | Sniper |
|---|---|---|---|
| Gun (1) | Automatic, hold to fire | Semi-auto, one shot per click | Bolt-action, 1.5 seconds between shots |
| Bullets | 30, reloads in 2 seconds | 10, reloads in 2.2 seconds | 5, reloads in 3 seconds |
| Hits to stop a soldier | 5 | 3, or 2 to the head | 2, or 1 to the head |
| Aiming (hold right click) | Small zoom | Medium zoom | Looks through a scope, and shows enemy soldiers up to 500 m away |
| Rockets (2) | 3 | 2 | None |

- Marksmen and Snipers must stand still to shoot straight. The lines in the scope turn orange while moving.
- Bullets never run out, R reloads early, and they barely scratch planes and do nothing to tanks. Hits to the head only count extra for the Marksman and Sniper.
- Bot Snipers shoot from up to 330 m, stand still to do it, and aim for the body.
- **Rockets:** 4 seconds between shots. They get through the sides and rear of tanks but not the front, and destroy a plane with a direct hit. One comes back every 5 seconds at a camp or a point your team holds.
- **Grenades (G) and smoke grenades (Q):** Riflemen and Paratroopers carry 3 grenades and 1 smoke. Marksmen and Snipers carry 1 grenade and 3 smokes. They fly to the spot under the crosshair, up to about 37 m, and bounce. Stand still at a camp or base for 2 seconds to get them all back.
  - A grenade goes off after 2.6 seconds and hurts enemy soldiers within 8 m, so it can also get people behind walls if it lands past them. Right on a tank (within about 1.6 m) it breaks the tracks, hurts the engine, and knocks out crew: a second one usually finishes the tank. Within 4 m it only hurts the tracks. Four destroy a pillbox. A red "!" shows where an enemy grenade is.
  - Smoke makes a cloud 7 m in size for 12 seconds. Nobody can see through it: bots can't aim through it and missiles can't lock on.
  - Bots throw grenades at enemies 11 to 31 m away. They rarely use smoke: at most one every 45 seconds for all the bots together, only when badly hurt, and never within 40 m of a real player.
- **Drones (F):** every soldier can fly one. You look out of its camera, and it blows up when it rams something, or on a left click. W flies where you look (97 km/h), S back, A and D sideways, Space up, Shift down. It has 25 seconds of battery and reaches 400 m. The next one is ready 15 seconds after the last one is gone.
  - Your soldier stands still meanwhile and can be shot. If they go down, so does the drone. No drones from a gun, a parachute, or the transport plane.
  - Ramming a tank breaks its engine and tracks and hurts the crew: usually two finish a tank. A direct hit destroys most planes and helicopters (tough ones survive some) and any soldier. It counts as one hit on a building or pillbox, and barely hurts a ship. Enemy soldiers within 9 m get hurt too.
  - Any bullet or shell that hits a drone knocks it down. Enemy drones within 150 m have a red circle, and you hear about one that comes within 60 m.
  - Bots send at most one every 25 seconds for each team, mostly at tanks, and fly slower.
- **Paratrooper:** a submachine gun with 40 bullets (6 hits to stop a soldier, but very fast), 2 rockets, and a slightly faster sprint. Only they can parachute. On the Infantry page, "Start" has the transport plane for them.
- **Transport plane:** each team has one, with 6 seats. A bot flies it across the map. Press Space to jump, then Space again to open the parachute (it also opens by itself near the ground). Steer while you float, and you can shoot. You can't capture until you land. Enemies can shoot the plane down, and everyone still inside is lost. A new one comes after 45 seconds.
- Explosions hurt soldiers nearby, and tanks can run over enemy soldiers. Planes can't lock missiles onto them.
- Outside a camp, Esc then "Leave this soldier" gives them up for free, with the normal wait
- Bot tanks use the machine gun on soldiers. Only your own team has names above it (far soldiers show a small arrow instead). Enemies have no name, distance, or arrow.

**Ships (maps with a sea: Normandy, Iwo Jima, Okinawa, Midway, Incheon, Leyte Gulf, and Coral Sea):** Destroyers and Battleships (Submarines are below), playable by you and used by bots. Each team has 2 of each, but on attack and defend maps only the attackers have ships. If you take one, a bot captain moves to another job.

| | Destroyer | Battleship |
|---|---|---|
| Speed | 50 km/h | 32 km/h, and turns half as fast |
| Guns | 2 turrets with 2 guns, 7 second reload | 3 turrets with 3 guns, 15 second reload |
| Damage to a ship, per shell | 7 of 100 | 10 of 100 |
| Explosion | Hurts soldiers within 9 m and tanks within 7 m | Hurts soldiers within 14 m and tanks within 12 m |
| Armor | Normal | Takes only 40% of the usual damage |
| Anti-air guns | None | Automatic, within 250 m, weaker than a carrier's |
| Tickets lost when sunk | 20 | 30 |
| New one comes after | 75 seconds | 2 minutes |

- Ships stay in deep water and push apart instead of sailing through each other. The left and right edges of the minimap show ships that are farther out.
- A turret only fires when it points at the target, so turning sideways lets all of them fire.
- Shells reach over 1 km in a high arc and take a few seconds to land. The screen shows the distance and time, and an orange circle shows where to aim at a moving ship.
- Shells hurt soldiers, can break the tracks and engine of tanks, and knock down buildings. Players near the landing spot get a whistle and a warning about 2 seconds before.
- Out of 100 hull, other weapons do this to a Destroyer: a plane missile 15, a tank shell 5, and a rocket 4. Bullets do almost nothing. The hull repairs when stopped at the harbor.
- Leaving a ship away from the harbor is free.
- Bot ships patrol their half of the sea (more of it on attack and defend maps), fight enemy ships, and shell enemies near the coast, but not at their camps. Destroyers sail in front, and Battleships behind them.

**Submarine (Midway, Leyte Gulf, Coral Sea, and the defenders on the other sea maps):** free, on the Ships page.
- **Torpedoes:** 4 tubes at the front, 14 seconds to reload each. Very strong against ships but slow (32 m a second), so aim ahead: a circle shows where. Islands stop them, and they pass over submarines that are deep.
- **Diving (Space):** takes about 3 seconds. Under water nobody can see you and guns can't hurt you. The air lasts 50 seconds and then you come up by yourself. It fills up again in about 18 seconds on the surface.
- **Under water:** you only see what is down there with you: your submarine, the bottom of the sea, rocks, weeds, islands, torpedoes, depth charges, and other submarines close by. Ships, planes, land, names, and marks on the minimap are hidden, except the points on the minimap. You can still fire torpedoes, but without seeing the target.
- **Periscope (right click):** look around above the water while you are under it. You only see what is inside the round view, and the minimap shows only that too.
- **Destroyers hunt them:** sonar shows submarines within 280 m, even deep ones. Space drops 3 depth charges, every 6 seconds. They hurt submarines within 24 m, so sail over it first. Bot destroyers also search where a torpedo came from.

**Aircraft carriers (maps with a sea):** one for each team (only the attackers on attack and defend maps), at the back of its side of the sea. They sail by themselves, slowly forward and back, so the deck always points at the battle.
- The Planes page has a "Take off from" choice: the airfield runway or the aircraft carrier. It remembers your choice. Planes start facing the front of the deck, ready to launch. About half of the bot planes start on the carrier.
- Taking off: hold W and the catapult launches you.
- Landing: come in from behind, below 220 km/h. A green circle shows where to touch down, and the screen says if you are too fast, too high, or too low. A cable stops you, and the deck crew lines you up with the front again. You get repairs, bullets, and missiles, and can change vehicle.
- Hitting the side or the tower, landing too fast, or landing on the enemy's carrier is a crash.
- Anti-air guns shoot at enemy planes within 330 m, like at the airfields.
- Four small guns shoot back at enemy ships by themselves, within 700 m, or within 1 km if that ship just hit the carrier. They are weak: each shell does 0.7 of 100 to a Destroyer and about 0.3 to a Battleship.
- Carriers take only 35% of the damage a Destroyer takes, so sinking one needs about 20 missiles or 41 ship shells. It costs 60 tickets. Planes on the deck go down with it, but cost no tickets.
- A new carrier sails in after 2 minutes. Until then, planes use the airfield.

## Damage
- Steeper hits face thicker armor, and very steep hits (over 70 degrees) bounce
- Tank parts: engine, tracks, gun, and crew. A hit on the ammo can destroy the tank.
- When your shell damages three things inside a tank, it says "Triple hit!" under the other messages.
- A tank is destroyed when only one crew member is left
- **Wrecks:** one in five destroyed tanks and anti-tanks stays where it was as a rusty wreck. It burns and smokes the whole time. Wrecks block tanks, and stop shells, so you can hide behind them. A wreck is gone after 45 seconds, and there are never more than 10. Tanks destroyed near a base or camp, or given up, leave no wreck.
- Plane parts: engine, wings, and tail
- **Fuel leaks:** when the engine of a plane or tank drops under 75%, it leaks fuel, with a yellow trail behind it. The more damaged the engine is, the faster it leaks: from about 80 seconds to empty at first, to 25 for a wrecked engine. Less fuel means less engine power, down to 40% for planes and 45% for tanks, but an empty tank never stops you completely. Repairing to 75% stops the leak, and repairing also fills the tank: tanks stop and hold F, and planes land at the airfield or on the carrier. The Fuel bar is under the other parts. Bot tanks stop to fix a leak when no enemy is around.
- **Fire (planes):** a hit that leaves the engine under 25% sets a plane on fire. The fire burns 5% of the wings each second, so a plane with healthy wings lasts about 20 seconds, and whoever started the fire gets the kill. Diving steeply for 1.5 seconds puts it out, and so does landing. After that it can't catch fire again for 6 seconds. About half of the bot pilots remember to dive.
- **Fire (tanks):** a hit that leaves the engine under 25% sets a tank or anti-tank vehicle on fire. It loses a crew member every 6 seconds, so a full crew of 4 lasts about 18 seconds, and whoever started the fire gets the kill. Stopping and holding F for 2 seconds puts it out, and no crew is lost while holding it. Then it can't catch fire again for 6 seconds. Bot tanks stop and put it out.
- **Cockpit:** a bullet through the glass over the pilot destroys a plane at once, whoever fires it: planes, tank machine guns, and soldiers. The spot matches the glass on each plane, so aim from the front, the side, or above. From straight behind or below, the plane itself protects the pilot. It works on bombers and on your own plane too, but automatic guns (bombers, bases, and ships) can't do it.
- Tanks repair by stopping and holding F. Crew only recover at base.

**Buildings:** tank cannons can knock them down; rockets, missiles, and bullets can't. A piece of broken wall, a hedge, sandbags, or a crate takes 1 shell, a house, hut, chimney, crane, or piece of sea wall 2, a church, city building, warehouse, castle wall, or castle hall 3, and a bunker 4. The screen says how many more it needs. Each shell before the last one leaves cracks where it hit, and from half of the shells on, the other walls crack too. A destroyed building leaves flat rubble that everyone can drive, shoot, and see over. Shells from either team count, bot tanks included, but bots don't aim at buildings on purpose. Every building is back at the start of the next battle.

**When you hit an enemy:** an X pops up at the crosshair, and there is a short sound. Yellow means damage, small gray means the armor stopped it, and big red means destroyed.

**When you are hit:** a small curved mark near the crosshair points to where the shot came from, then fades in about a second. Red means damage, white means your armor stopped it.

## Controls
| | Tank | Plane | Soldier | Ship |
|---|---|---|---|---|
| Move | WASD | Mouse steers, W/S changes power | WASD, Shift to sprint, Space to jump | WASD |
| Shoot | Left click, right click to zoom in or out | Left click for guns, F for a locked missile | Left click, hold right click to aim or use the scope | Left click, right click to zoom in or out |
| Switch weapon | 1 for cannon, 2 for machine gun | | 1 for rifle, 2 for rockets |
| Dodge | | Space to roll (helicopter: go up) | |
| Boost | | Hold left Shift (helicopter: go down) | |
| Flares | | E | |
| Use a pillbox or anti-air gun | | | E |
| Grenade, smoke grenade | | | G, Q |
| Fly a drone | | | F |
| Jump out, open the parachute | | | Space |
| Special | | | | Space: dive or come up (Submarine), depth charges (Destroyer) |
| Repair | Stop and hold F | Land at your airfield or carrier and stop | Heals by itself, R reloads |

Esc frees the mouse. Hold Tab to see the stats. M turns the sound off and on, and the screen says when it is off.

**Pausing:** against bots, the Esc screen stops the whole battle, and so do Settings, Stats, and "Leave this battle?" when opened from it. Choosing a vehicle does not stop it. When you play together, the battle always keeps going.

## Settings
Opens from the main menu and the Esc screen. Everything is saved in the browser, and "Reset this page" puts one page back to normal.
| Page | Settings |
|---|---|
| Sound | Main volume, music, guns and explosions, engines, beeps and alerts. Music changes as you move its slider. The other sliders play a sample when you let go. |
| Controls | Mouse speed, mouse speed when zoomed in (both 20% to 300%), and a key for every action |
| Screen | Graphics, first person or behind (separate for tanks, planes, and soldiers), crosshair color (6) and size (4), show FPS |
| Save file | Save your progress to a `.json` file, or load one |

**Keys:** click a key, then press a new key or mouse button. Esc cancels. Tanks, planes, and soldiers can use the same key for different things. If a key is taken, the two actions swap, so nothing is left without a key. Hints on the screen and "How to play" show your own keys. The keys above are the normal ones. Arrow keys also drive, unless you use them for something else.

## Soundtrack

Music starts with the first click or key press. Music volume defaults to 60% and follows main volume and mute. The main menu plays Solemn Majesty. The workshop plays War Machine. The lobby, map picker and first deployment screen play Orders Received.

| Map setting | Battle tracks |
|---|---|
| `open` | Rolling Thunder, Iron Horizon |
| `winter` | Frozen Front II, Whiteout |
| `urban` | City of Ashes, Broken Streets |
| `coastal` | Storm the Shores, Undertow |

Each player picks a random opening track automatically, skipping the previous opening for that category during the same session. Tracks crossfade and rotate during the match. Music softens while respawning, spectating or using the in-battle menus. Either team's last stand switches to Last Stand. Victory Drive and Power Down play once for a win or loss. A draw returns to the menu theme.

For a new map, set `soundtrack: "winter"` or another category in `js/config.js`. A missing setting uses `open`. To add a track, put its MP3 in `music/` and add its filename without the extension to the category in `CONFIG.soundtracks`. Use letters, digits, hyphens or underscores. For a special map, give it its own list, for example `soundtrack: ["Whiteout"]`. Run `node tools/test-music.js` to check the map playlists.

## Graphics
Realistic style: a sky with moving clouds and a sun that fit each map, reflections on metal, glass, and water, waves with foam on the beach, textured ground and walls, grass and wheat that move in the wind, leafy trees, panel lines and rivets on vehicles, rounded soldiers, soft smoke and fire, sparks, and burn marks.

A choice in the settings, remembered for next time. It works in the middle of a battle:
| | Sharpness (at most) | Shadows | Grass around you | Smoke |
|---|---|---|---|---|
| Low | 1x | Simple | None | Less |
| Medium (normal) | 1.5x | Good | About 30 m | Normal |
| High | 2x | Finest | About 45 m | Most |

It is only for looks. Grass and smoke from fires don't change what bots can see, but smoke grenades do.

## Next steps
**Internet play:** a paid server could replace the host's browser later. Then a battle would go on when the host leaves. See `MULTIPLAYER-DEPLOY.md`.

### Loading models

The game waits for scenery, infantry and the two ships. Tanks and planes use built-in shapes until their detailed models arrive. The title screen preloads up to three recent or starter vehicles, one at a time. On the map screen the list expands to five, with planes first on aircraft-heavy maps. Hidden tabs and browsers reporting Data Saver skip background preloads. The player’s selected vehicle takes priority over bot vehicles. Run `node tools/test-model-loader.js` to check this queue.

## Files
- `js/model-loader.js`: queues detailed vehicle downloads
- `js/music.js` and `music/`: music selection, playback and streaming MP3 files
- `index.html`: the page, menus, and styles. Double-click to play.
- `js/config.js`: vehicle stats and battle settings, the easiest place to change things
- `js/sim.js`: all game rules and bots, with no graphics, so a multiplayer server can reuse it
- `js/settings.js`: the player's own settings and keys
- `js/net.js`: playing together: packs the battle to send it, and shows it on the other side
- `js/room.js`: rooms and battles for playing together, for both `server.js` and `js/host.js`
- `js/online.js`: playing over the internet: finds games and connects the players
- `js/host.js`: runs the battle in the host's browser
- `database.rules.json`: who can read and change the list of open games
- `js/logos.js`: the player logos
- `js/logo-pictures.js`: their pictures, made from the 3D models by `tools/make-logos.js`
- `js/account.js`: signing in, and saving profiles online
- `js/saves.js`: progress in a file
- `firestore.rules`: who can read and change profiles
- `server.js`: runs the battle for two computers. `Play together.command` starts it
- `pictures/`: the vehicle pictures on the cards, in their original look, made from the 3D models by `tools/make-pictures.js`. Run it again when you add a vehicle or change how one looks
- `js/looks.js`: textures, sky, water, grass, trees, smoke, and the graphics levels. These pictures are made by code; the ones for ready-made models are inside `js/models/`.
- `js/render.js`: 3D graphics
- `js/credits.js`: who made each 3D model, for the Credits menu. `tools/make-credits.js` makes it from the notes at the top of the files in `js/models/`
- `js/flags.js`: the nation flags, for the menus and the 3D vehicles
- `js/models/`: ready-made 3D models, one script each. The M1 Abrams is ["Low Poly Abrams Free Model"](https://sketchfab.com/3d-models/low-poly-abrams-free-model-ee925340fd0249bfac6f766c7eb81abd) by Lasha-Georgy Bajadze, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The T-90 is ["T90 (low poly)"](https://sketchfab.com/3d-models/t90-low-poly-408ef69bd74042c08d4d1923ff57ad75) by lm9241221, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The Sherman is ["M4 sherman tank (low poly)"](https://sketchfab.com/3d-models/m4-sherman-tank-low-poly-b6077e73ab0049e9aa2e14696c5e6784) by idk63230, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The MiG-29 is ["Low poly Mig 29"](https://sketchfab.com/3d-models/low-poly-mig-29-c0f08d656dae4214b82b8647614f3ec4) by SIpriv, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The battleship is ["Dunkerque Fast Battleship"](https://sketchfab.com/3d-models/dunkerque-fast-battleship-aa5630f12ffc493bbb6fe29024b30e06) by adrielcz, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The soldier is ["low poly soldier"](https://sketchfab.com/3d-models/low-poly-soldier-daf5de38902e458aa57ff5ba9460ca02) by Kolos Studios, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and given a new pose. The T-34 is a CC0 model by Lotnik. The B-17 is a CC0 model from Mint. The Su-57 is ["Low poly SU-57"](https://sketchfab.com/3d-models/low-poly-su-57-b9031bc2e94947b18812ce0eca6b8345) by SIpriv, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The F-15J is ["McDonnell Douglas F-15 Eagle"](https://sketchfab.com/3d-models/mcdonnell-douglas-f-15-eagle-5ff2d6beb2124266848ea957197ab107) by PolyDucky, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The H-6 is ["Xian H-6 Strategic Bomber"](https://sketchfab.com/3d-models/xian-h-6-strategic-bomber-07b448a2e9924f48a5fc1c91529f2280) by Muhamad Mirza Arrafi, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The Panzer IV is ["Panzer IV Medium Tank - Toshueyi"](https://sketchfab.com/3d-models/panzer-iv-medium-tank-toshueyi-14c74d148326448c8edb5fee81be3894) by Joanthan To, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The Challenger 2 is ["Challenger 2 (low-poly)"](https://sketchfab.com/3d-models/challenger-2-low-poly-34dc550c4e024649bdf96b8a6a8f4810) by ScurvyWoof, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The SU-100 is ["SU-100"](https://sketchfab.com/3d-models/su-100-29fd624d0cfe42779dc4a0a5880ea905) by XxRxX, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The Type 99 is ["Type 99 MBT"](https://sketchfab.com/3d-models/type-99-mbt-7075c92c5ef1408497f1530703ff2942) by philano, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The Me 262 is ["Me262"](https://sketchfab.com/3d-models/me262-8bb0a00e65b741fe83aefe12cfe733f3) by manilov.ap. The Tornado is ["Tornado"](https://sketchfab.com/3d-models/tornado-9fd925dabddc4c1998b7c3df5ac47bf8) by manilov.ap. The Mirage 2000 is ["Mirage2000"](https://sketchfab.com/3d-models/mirage2000-3efefc5b6230418eb5d39a4afcb95657) by manilov.ap. The J-20 is ["J-20 Stealth Fighter Aircraft"](https://sketchfab.com/3d-models/j-20-stealth-fighter-aircraft-74e1222399f94dc28416fd02edd98938) by Void. The Harrier is ["Low poly AV-8B Harrier II"](https://sketchfab.com/3d-models/low-poly-av-8b-harrier-ii-de581a7b541c4ae29e73557e054d4b68) by SIpriv. The G4M is ["Mitsubishi G4M"](https://sketchfab.com/3d-models/mitsubishi-g4m-f326a41bfa5f4a34a471e95c663c2368) by Jec. The Lancaster is ["Avro Lancaster 12"](https://sketchfab.com/3d-models/avro-lancaster-12-01eda7cee75541999960894331df6851) by mudroljub. The He 111 is ["Heinkel-He-111"](https://sketchfab.com/3d-models/heinkel-he-111-a173584ff087441098322ce242b7e9a1) by helijah. The Tu-95 is ["Tupolev Tu-95 'Bear'"](https://sketchfab.com/3d-models/tupolev-tu-95-bear-c0f87ce4c461451a96e9d0a0990831b3) by helijah. The Destroyer is ["Fletcher"](https://sketchfab.com/3d-models/fletcher-5cddc3309139413e8c08462c8741b884) by JZHU. These ten are CC BY 4.0. The Leclerc is ["AMX-56 Low Poly"](https://sketchfab.com/3d-models/amx-56-low-poly-ee60c5f42e0847d79143b38f5faced57) by Waroxed, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The Type 90 is ["Low Poly Type-90 Kyū-maru"](https://sketchfab.com/3d-models/low-poly-type-90-kyu-maru-5cb92778364e4a4296a9ae4af17aa84a) by PolyDucky, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The Hellcat is ["Low Poly M18 Hellcat"](https://sketchfab.com/3d-models/low-poly-m18-hellcat-a5c663f8130d4eb094a043ad50497d1e) by SIpriv, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The Challenger 3 is ["Challenger 3 MBT – British Army (WARNO mod)"](https://sketchfab.com/3d-models/challenger-3-mbt-british-army-warno-mod-bcd3676f9e874df4b6aeae85d564db23) by rran81, [Sketchfab Free Standard](https://sketchfab.com/licenses), changed: resized, simplified, brightened, and some parts removed. The Tiger I is ["Tiger I"](https://sketchfab.com/3d-models/tiger-i-de3a27a251404a39a7f7ff62c3c11742) by JUST GAME, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, simplified, recolored, and some parts removed. The Leopard 2 is ["Tank Low-Poly # 2"](https://sketchfab.com/3d-models/tank-low-poly-2-e4cd6f2c524c45419d939174de58978b) by Sidra, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The Challenger 1 is ["Challenger 1 Main Battle Tank"](https://sketchfab.com/3d-models/challenger-1-main-battle-tank-a2270041fd6348a1a394d562e62ae9da) by Muhamad Mirza Arrafi, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The KF-16 is ["Lockheed Martin F-16e/f 'Fighting Falcon'"](https://sketchfab.com/3d-models/lockheed-martin-f-16ef-fighting-falcon-d54c72e055a647ad9173e01548e50db3) by andertan, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The J-10 is ["Chengdu J10 'Vigorous Dragon'"](https://sketchfab.com/3d-models/chengdu-j10-vigorous-dragon-3a1a1863e9ba44e88d35da0d5f23caeb) by andertan, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The J-35 is ["Shenyang J31 'Gyrfalcon'"](https://sketchfab.com/3d-models/shenyang-j31-gyrfalcon-23dbff530e21491299ac67bbab42b553) by andertan, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The Zero is ["Mitsubishi Zero"](https://sketchfab.com/3d-models/mitsubishi-zero-a91b661d3bd1416480492787a5597514) by Blue3D, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The Alpha Jet is ["Alpha-jet"](https://sketchfab.com/3d-models/alpha-jet-e626b052fbb44694878a435f4e440d6b) by perceval-66, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The LeO 451 is ["Lioré et Olivier LeO 451"](https://sketchfab.com/3d-models/liore-et-olivier-leo-451-e9189fa42df8428085b37ba5d19a1aef) by RedC130, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The K1, K2, Type 96, AMX-30, Jagdpanther, IS-2, Achilles, Type 89, AMX-10 RC, ASU-85, M56 Scorpion, Centurion, KF-21, and Haneul were made for this game. The A-10 is ["A-10 Thunderbolt II"](https://sketchfab.com/3d-models/a-10-thunderbolt-ii-77279c96a905437e8e8163c83cfbd2aa) by Pan_Ar4ik, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The F-2 is ["Low-poly mitsubishi F2"](https://sketchfab.com/3d-models/low-poly-mitsubishi-f2-647399ebed4e48f8846356ed09be31c5) by SiTitan, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The F-35 is ["Low poly F-35 Lightning II"](https://sketchfab.com/3d-models/low-poly-f-35-lightning-ii-561b5c56fbf94636a465f998e9af1224) by SIpriv, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The Type 10 is ["Low poly Type 10"](https://sketchfab.com/3d-models/low-poly-type-10-8cad53399940429488b582ed4bc62a99) by SIpriv, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The Typhoon is ["Lowpoly Eurofighter Typhoon F2"](https://sketchfab.com/3d-models/lowpoly-eurofighter-typhoon-f2-e870911a25f84f67a65201ae5de9cea1) by SIpriv, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The FA-50 is ["T 50 Golden Eagle"](https://sketchfab.com/3d-models/t-50-golden-eagle-b74aaaa205b540ec9a28e66ab8616d4a) by sakigakefuruzawa, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: resized, recolored, and some parts removed. The F-22 was made for this game with `f22own()` in `tools/make-planes.py`. The Rafale is ["Low poly Dassault Rafale" by SIpriv](https://sketchfab.com/3d-models/low-poly-dassault-rafale-1a4be5c0ebaa4e99b1ba2d7ea213818b), [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed, so keep this credit too. The `READY` list in `js/render.js` picks which vehicles use these.
- `tools/blend-to-glb.py`: saves a Blender file as `.glb`, ready for the next tool (needs Blender)
- `js/models/scenery.js`: ready-made trees, bushes, rocks, houses, brick buildings, warehouses, and tents, with their pictures. All are from Sketchfab, CC BY 4.0; the makers are listed at the top of the file and in `assets/models/README.md`. `js/render.js` stretches each building to fill the box that stops shells and tanks.
- `tools/make-scenery.py`: makes `js/models/scenery.js` from the downloads (needs Blender)
- `weathered()` in `tools/make-planes.py`: paints a picture (camo, shadows, dirt, scratches) for models that were made for this game, so they get an "Original" paint too. The K1, K2, Type 96, AMX-30, Jagdpanther, IS-2, Achilles, Type 89, AMX-10 RC, ASU-85, M56 Scorpion, KF-21, F-22, Haneul, and all helicopters have one. `repainted()` does the same for downloaded models that came without a picture, and keeps their shape: the Sherman, T-34, and B-17. Every vehicle now has an "Original" paint, except the soldiers. `dress()` adds bolts, tow cables, tools, and bags to the tanks.
- `tools/make-planes.py`: makes the smooth planes, the Sherman, T-90, Abrams, Leclerc, Type 10, Type 90, Type 99, Challenger 2, Hellcat, SU-100, and Panzer IV tanks, the ones that were made for this game, and the battleship (needs Blender)
- `tools/convert-model.js`: turns a tank or plane `.glb` file into one of those scripts, because browsers can't load `.glb` files when the page is double-clicked
- `assets/models/`: downloaded `.glb` files with their sources and licenses. The game does not load these directly.
- `js/main.js`: controls, menus, on-screen display, and sound
- `lib/three.min.js`: Three.js 0.160.0, the 3D library
- `soldier-game.html`: the earlier top-down soldier game
