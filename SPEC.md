# Steel and Sky: game spec

A 3D battle game with tanks, planes, and infantry for the web browser, inspired by War Thunder, with simple blocky graphics.

## Status
| Step | What | Status |
|---|---|---|
| 1 | Bot mode | Built, waiting for playtest feedback |
| 2 | Unlocks: coins, prices, saved progress | Built, waiting for playtest feedback |
| 3 | Multiplayer: same Wi-Fi first, then internet | Not started |

Each step needs approval before it is built.

## Main decisions
- 3D, with the camera behind the vehicle
- Multiplayer with other people, plus a separate bot mode
- Most important features: dogfights (bombs were later replaced by missiles), unlockable vehicles, realistic damage
- **Vehicles are changed through a menu, never with a single key**

## Battle
- Two teams of 20: 10 infantry, 5 planes (1 is a bomber), and 5 tanks each. In bot mode that is you and 19 bots against 20 bots. Bots switch roles when they respawn, so the team keeps this mix whatever you pick. Normandy, Iwo Jima, Okinawa, and Incheon add 2 Destroyers, 2 Battleships, and an aircraft carrier to each team. Midway has its own mix (see Maps).
- Three capture points: A, B, and C. Tanks and infantry can capture.
- Each team starts with 800 tickets (1000 on Midway). Holding fewer points than the enemy drains them, and each lost vehicle costs 10 and each lost soldier costs 2 (abandoning is free).
- A team with no tickets loses. After 15 minutes, the team with more tickets wins.
- Eleven maps. Bases and airfields are in the same places on all of them.
- Flak guns protect each base and airfield from enemy planes

## Maps
"Fight bots" opens a map page with a picture of each map and a Random button, which never picks the same map twice in a row. The minimap shows the map too.

| Map | What it is like | Good for |
|---|---|---|
| Green Hills | Rolling hills, trees, and a village | Everything |
| Normandy | Point C is on a beach with bunkers, obstacles, and the sea. The rest is fields split by hedgerows, with a village and a church. | Ambushes |
| Stalingrad | A ruined city: broken walls to fight inside, burnt-out buildings, and two factories. Smoke rises from fires. | Infantry |
| Kursk | Wide open golden fields with zigzag trenches, hay bales, and a few farmhouses | Tanks |
| Leningrad | A snowy city with a frozen river and four bridges. Point B is an island. Tanks can drive on the ice. | City fights |
| Iwo Jima | A volcano island with black sand. Point A is in the crater on top of Mount Suribachi (55 m high), with a road up each team's side. Point B is an old airstrip with trenches, and point C is on the beach. | Climbing and high ground |
| Okinawa | Two steep green ridges with passes to drive through. Point B is a castle on a hill, point A is a village, and point C is on the beach. | Infantry and ambushes |
| El Alamein | A hot desert with sand dunes, four rocky ridges, and zigzag trenches. Sandbags surround the points, with palm trees, small huts, and burnt-out tanks in between. | Long tank shots |
| Midway | One island for each team, with the ocean all around. The water between them is shallow enough for tanks and soldiers to cross, and sandbars lead to the three points. Each team has 10 planes (2 are bombers), 4 tanks, 6 infantry, 3 destroyers, and 2 battleships, and starts with 1000 tickets. | Planes and ships |
| The Bulge | A thick snowy forest with roads cut through it, foxholes, and a village with a church at point B | Ambushes |
| Incheon | A 1950 port city. Point C is on a stone quay with cranes, warehouses, crates, and a sea wall. Point B is among low houses, and point A is on top of Observatory Hill (13 m high). | City fights and ships |

- Weather (snow, smoke, haze) is only for looks
- Soldiers can push slowly through hedges, but tanks have to go around. Gaps in ruined walls only fit soldiers.
- The sea can't be crossed on the ground. Ships start at each team's end of it.

## Vehicle menu
- Tanks, anti-tank vehicles, planes, bombers, infantry, and ships have separate pages (ships only on maps with a sea), with buttons at the top to switch. Each page remembers your last pick.
- Opens at the start and after being destroyed
- Also available when stopped in your base circle, landed and stopped at your airfield or on your carrier, or standing still at a camp: press Esc, then click "Change vehicle"
- Not available in the field or in the air
- The battle keeps going while it is open, and a parked vehicle can still be hit
- 5 second wait after being destroyed
- **Abandon tank:** 100 m or more from the middle of your base, press Esc and click "Abandon tank" to give it up and pick a new vehicle. It asks if you are sure first. The screen reminds you while you drive, and closer to base the button is grayed out and says how much farther to go. It costs no tickets, but you still wait for a new vehicle. An enemy who hit you in the last 15 seconds gets the kill.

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

Coins are paid when the battle ends, so leaving early earns nothing.

| Price | Tanks | Planes |
|---|---|---|
| 50 | Badger, Hellcat, Jagdpanther, SU-100 | Kestrel |
| 70 | | Tornado |
| 100 | T-90 | KF-21 |
| 110 | Leclerc, Leopard 2, Challenger 2, Type 99 | Rafale, F-15J |
| 120 | Type 10 | Harrier, F-35 |
| 130 | M1 Abrams, K2 Black Panther | Su-57 |
| 140 | | J-20 |
| 150 | | F-22 |

Bombers: LeO 451 80, Lancaster 100, Haneul 110, H-6 130, Tu-95 150.

- Planes cost more the better they are. Tanks are about equally strong, so newer ones cost more just for their look and style.
- Unlock in the vehicle menu: pick a card, click "Unlock", then confirm. Cards go from cheapest to most expensive. Locked ones are darker and show their price.
- You can paint a vehicle before you unlock it
- Bots can use every vehicle
- Anyone who bought a vehicle that later became a starter got the coins back
- Coins and unlocks are saved in the browser. Clearing its data, or using another browser, starts over.

## Paint shop
- Open it with "Customize vehicles" on the title screen, or "Customize" in the vehicle menu
- Each vehicle has its own main color, pattern (plain, camo, stripes, or digital), and pattern color
- The Rafale also has "Original": the colors and French circles its model came with
- 15 ready-made colors, plus a picker for any color, with a spinning 3D preview
- Look closer with the + and − buttons or by scrolling on the picture. Drag the picture to turn it, or press "Stop turning".
- Designs are saved in the browser. Paint only changes looks, not armor or speed.
- Team markings stay blue or red, so friends and enemies are easy to tell apart
- Every vehicle from a real nation has its flag on both sides. The flag never changes with paint or team.

## Vehicles
**Nations:** USA, Russia, Germany, UK, France, Japan, South Korea, and China. Each has at least two tanks, two jets, and one bomber. The Tanks, Anti-tank, Planes, and Bombers pages have a row of nation buttons with flags, to show one nation or all of them. The choice stays when you change pages; a page where that nation has nothing shows everything. The Badger and the Kestrel are made up, so they have no flag. Teams are mixed: either team can use any nation.

**Tanks:** seventeen tanks. You start with one from each nation and unlock the rest with coins. They are the same except for what the table shows: 58 km/h, 76 mm cannon, 40 shells, machine gun with 1000 bullets, crew of 4. The gun adjusts for shell drop by itself. Bots get a random tank each time.

| Tank | Special | Armor (front / side / rear) |
|---|---|---|
| Badger | All-round | 80 / 45 / 35 mm |
| Panzer IV (Germany) | More armor, on the turret too | 100 / 60 / 45 mm |
| Sherman (USA) | All-round | 80 / 45 / 35 mm |
| T-34 (Russia) | Shells that get through have a 40% chance to damage a third thing inside instead of two | 80 / 45 / 35 mm |

Modern tanks are as strong as the older ones, by choice. In one-on-one bot duels against a Badger, each wins about half the time (47 to 54%).

| Modern tank | Better at | Worse at |
|---|---|---|
| M1 Abrams (USA) | Turret armor, 100 mm front and 60 mm side | Reload 4.8 s instead of 4.5 |
| T-90 (Russia) | 30% chance to damage a third thing inside | Reload 4.8 s |
| Leopard 2 (Germany) | 68 km/h, speeds up faster | Sides 40 mm |
| Challenger 2 (UK) | Armor 90 / 50 mm | 50 km/h |
| Leclerc (France) | Reload 4 s | Armor 74 / 42 mm |
| Type 10 (Japan) | Turns, speeds up, and reverses faster | Armor 76 / 42 mm |
| K2 Black Panther (South Korea) | Turret turns 40% faster, shells fly 15% faster | 30 shells |
| Type 99 (China) | Cannon gets through 132 mm instead of 122 | Reload 4.9 s |
| Challenger 1 (UK) | Armor 84 / 52 / 42 mm | Turret turns 25% slower |
| AMX-30 (France) | 68 km/h, turns and speeds up faster | Armor 74 / 42 mm |
| Type 90 (Japan) | Reload 4.1 s | Turns 20% slower |
| K1 (South Korea) | Shells fly 30% faster | Reload 4.7 s |
| Type 96 (China) | 25% chance to damage a third thing inside | Sides 40 mm |

**Anti-tank vehicles:** three vehicles built to destroy tanks, on their own page of the menu. They follow the same rules as tanks: they start at the base, capture points, have a machine gun, and can be abandoned. Bots use them too, as part of their team's tanks.

| Vehicle | Good at | Bad at | Top speed | Armor (front / side / rear) | Cannon gets through | Reload |
|---|---|---|---|---|---|---|
| Hellcat | Speed and quick shots | Almost no armor | 86 km/h | 30 / 20 / 20 mm | 165 mm | 3.8 s |
| Jagdpanther | Its front stops normal tank shells. 40% chance to damage a third thing inside | No turret, weak sides | 50 km/h | 130 / 50 / 40 mm | 185 mm | 5.5 s |
| SU-100 | Always damages three things inside | No turret, slow reload, 30 shells | 54 km/h | 90 / 45 / 40 mm | 220 mm | 7 s |

A normal tank cannon gets through 122 mm. With no turret, the gun only swings about 11 degrees to each side. When you stop, the whole vehicle turns by itself to where you aim; while driving, you steer it. Broken tracks or a broken engine stop it from turning. Bots without a turret stop and face an enemy tank before shooting.

**Moving tracks:** tank and anti-tank tracks are made of links that roll around the wheels, and the wheels turn with them. In a turn the outer side runs faster, and turning on the spot runs the two sides in opposite directions. Broken tracks stop moving. It is only for looks.

**Tank machine gun:** press 2 for the machine gun and 1 for the cannon. It sits beside the cannon, is good against planes, and can't get through tank armor. It can wear down a tank's tracks from the side: about 5 seconds of steady hits breaks them. An orange "Aim here" circle shows where to aim at a moving plane up to 700 m away. If there are none, the screen says so. The cannon keeps reloading while the machine gun is in use, and the machine gun still works if the cannon breaks. Bullets refill at base. Bot tanks use both: the cannon on tanks, and the machine gun on nearby planes when there is no tank to shoot or the cannon is reloading.

**Planes:** eighteen jets. You start with one from each nation and unlock the rest with coins. Each has machine guns, 4 lock-on missiles, boost, a dodge roll, and flares on **E**, plus one small bonus that is always on. They can stall and crash. Landing and stopping at the airfield, or on your carrier, repairs and rearms them.

| Plane | Good at | Speed | Bonus, always on |
|---|---|---|---|
| Kestrel | All-round | 290 km/h | Repairs itself in the air, 1.5% a second |
| Su-57 | Turning | 300 km/h | The sharpest turns of all |
| J-20 | Stealth | 315 km/h | Enemies need 50% longer to lock on to it |
| F-35 | Sensors | 285 km/h | Locks on in 0.6 seconds instead of 1, and spots enemies from 40% farther |
| A-10 | Hunting tanks | 215 km/h | Bullets get through thicker armor. It is also tough and survives one missile. |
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

**Hovering (Harrier):** hold W and aim up to lift straight off. In the air, hold S to slow to a stop. Then it floats at the same height: aim up to rise, hold S to sink, and hold W to fly off. Aiming down doesn't make it sink, so it can shoot at the ground. It can land gently on flat land anywhere, but not on water, steep slopes, or buildings. Parked away from an airfield, it slowly repairs itself but gets no bullets or missiles, can't change vehicle, can't capture points, and can be attacked by bots. With a broken engine it can't hover.

**Radar (planes):** a round green screen above the minimap. You are in the middle, up is the way you face, and the edge is 1000 m away (1400 m in the F-35). A line sweeps around every 1.5 seconds and lights up the planes it passes: enemies red, friends blue. It doesn't show ships, tanks, soldiers, or planes on the ground. Enemies hiding behind hills or buildings don't show.

**Stealth:** the stealthier a plane is, the smaller its dot and the closer it gets before it shows up.

| Dot | Planes | Enemies find it from |
|---|---|---|
| Tiny | J-20, F-22, F-35 | 400, 450, and 500 m |
| Small | Su-57, KF-21 | 600 and 750 m |
| Medium | FA-50, Typhoon, Rafale, J-10, F-2, Mirage 2000, Me 262 | 800 to 900 m |
| Big | Kestrel, Harrier, MiG-29, Tornado, F-15J, A-10 | 1000 m |
| Huge | All bombers except the Haneul, which is Small (700 m) | 1000 m |

An F-35 finds planes from 40% farther than that. The same distances limit missile locks, and names and minimap marks for Tiny and Small planes. Bot pilots also can't pick a plane as a target until it is that close (Big ones from anywhere).

**Flares (planes):** E drops 8 burning flares. Missiles chasing you from 25 to 250 m away go after them instead. That works for 1 second after you drop them, so too early is wasted. They then need 15 seconds, and never run out. Bot pilots use them against about a third of missiles. Flares replaced the old plane abilities.

**Missiles (planes):** hold the cursor over an enemy plane or tank for 1 second to lock on (650 m range, with a clear view), then press F. Each missile needs its own lock, and there is a 2 second cooldown between missiles. One hit destroys a plane (the A-10 survives the first); a healthy tank takes two. Bot pilots use them too.

**Dodge roll (planes):** Space does a full barrel roll that slides sideways and shakes off missiles 35 to 230 m away. It then needs 4 seconds. A or D picks the side. A well-timed hard turn can also dodge a missile. Bot pilots roll away from about a third of missiles.

**Boost (planes):** hold left Shift to boost for up to 5 seconds, and release to stop early. If any boost is left, it starts refilling right away (7 seconds from empty to full) and can be used again before it is full. Using it all up starts a 7 second cooldown, and then it comes back full. Top speed goes up by about half (290 to 450 km/h for the Kestrel). It doesn't work with a broken engine. Bot pilots boost to chase planes and escape missiles.

**Infantry:** one soldier type, playable by you and used by bots. The camera sits behind the right shoulder.
- Starts at one of the team's three camps, about 230 m from the points, picking one without enemies nearby
- Runs at 23 km/h, sprints at 40 km/h with Shift, and jumps with Space
- 100 health, which heals after 6 seconds without being hit
- **Rifle (1):** 30 bullets, reloads in 2 seconds (R reloads early), never runs out. It takes 5 hits to stop a soldier, barely scratches planes, and does nothing to tanks.
- **Rockets (2):** 3 rockets, 4 seconds between shots. They get through the sides and rear of tanks but not the front, and destroy a plane with a direct hit. One comes back every 5 seconds at a camp or a point your team holds.
- Explosions hurt soldiers nearby, and tanks can run over enemy soldiers. Planes can't lock missiles onto them.
- Outside a camp, Esc then "Leave this soldier" gives them up for free, with the normal wait
- Bot tanks use the machine gun on soldiers. Far soldiers show a small arrow instead of a name.

**Ships (maps with a sea: Normandy, Iwo Jima, Okinawa, Midway, and Incheon):** two types, playable by you and used by bots. Each team has 2 of each. If you take one, a bot captain moves to another job.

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
- Bot ships patrol their half of the sea, fight enemy ships, and shell enemies near the coast, but not at their camps. Destroyers sail in front, and Battleships behind them.

**Aircraft carriers (maps with a sea):** one for each team, at the back of its side of the sea. They sail by themselves, slowly forward and back, so the deck always points at the battle.
- The Planes page has a "Take off from" choice: the airfield runway or the aircraft carrier. It remembers your choice. About half of the bot planes start on the carrier.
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
- A tank is destroyed when only one crew member is left
- Plane parts: engine, wings, and tail
- Tanks repair by stopping and holding F. Crew only recover at base.

**Buildings:** tank cannons can knock them down; rockets, missiles, and bullets can't. A piece of broken wall, a hedge, sandbags, or a crate takes 1 shell, a house, hut, chimney, crane, or piece of sea wall 2, a church, city building, warehouse, castle wall, or castle hall 3, and a bunker 4. The screen says how many more it needs. A destroyed building leaves flat rubble that everyone can drive, shoot, and see over. Shells from either team count, bot tanks included, but bots don't aim at buildings on purpose. Every building is back at the start of the next battle.

**When you hit an enemy:** an X pops up at the crosshair, the enemy's name flashes, and there is a short sound. Yellow means damage, small gray means the armor stopped it, and big red means destroyed.

**When you are hit:** a small curved mark near the crosshair points to where the shot came from, then fades in about a second. Red means damage, white means your armor stopped it.

## Controls
| | Tank | Plane | Soldier | Ship |
|---|---|---|---|---|
| Move | WASD | Mouse steers, W/S changes power | WASD, Shift to sprint, Space to jump | WASD |
| Shoot | Left click, right click to zoom in or out | Left click for guns, F for a locked missile | Left click, hold right click to aim | Left click, right click to zoom in or out |
| Switch weapon | 1 for cannon, 2 for machine gun | | 1 for rifle, 2 for rockets |
| Dodge | | Space to roll | |
| Boost | | Hold left Shift | |
| Flares | | E | |
| Repair | Stop and hold F | Land at your airfield or carrier and stop | Heals by itself, R reloads |

Esc frees the mouse. M mutes.

## Graphics
Realistic style: a sky with moving clouds and a sun that fit each map, reflections on metal, glass, and water, waves with foam on the beach, textured ground and walls, grass and wheat that move in the wind, leafy trees, panel lines and rivets on vehicles, rounded soldiers, soft smoke and fire, sparks, and burn marks.

A choice on the first screen and the Esc screen, remembered for next time. It works in the middle of a battle:
| | Sharpness (at most) | Shadows | Grass around you | Smoke |
|---|---|---|---|---|
| Low | 1x | Simple | None | Less |
| Medium (normal) | 1.5x | Good | About 30 m | Normal |
| High | 2x | Finest | About 45 m | Most |

It is only for looks. Grass and smoke don't change what bots can see.

## Next steps
**Step 3, multiplayer:** needs a small server program. A Mac can run it for the same Wi-Fi. Internet play needs online hosting, which may cost money, so check before setting it up.

## Files
- `index.html`: the page, menus, and styles. Double-click to play.
- `js/config.js`: vehicle stats and battle settings, the easiest place to change things
- `js/sim.js`: all game rules and bots, with no graphics, so a multiplayer server can reuse it
- `js/looks.js`: textures, sky, water, grass, trees, smoke, and the graphics levels. All pictures are made by code, so there are no image files.
- `js/render.js`: 3D graphics
- `js/flags.js`: the nation flags, for the menus and the 3D vehicles
- `js/models/`: ready-made 3D models, one script each. The Sherman, T-90, and Leopard 2 are CC0 models by Quaternius. The T-34 is a CC0 model by Lotnik. The B-17 is a CC0 model from Mint. The MiG-29 and Typhoon were made for this game. The Rafale is ["Low poly Dassault Rafale" by SIpriv](https://sketchfab.com/3d-models/low-poly-dassault-rafale-1a4be5c0ebaa4e99b1ba2d7ea213818b), [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed, so keep this credit too. These two are [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), resized and recolored, so keep these credits if the game is shared: Kestrel, ["Jet" by jeremy](https://poly.pizza/m/6fyLMORhgGK); K1, ["Tank" by Zsky](https://poly.pizza/m/7GG1xDtc8l). The `READY` list in `js/render.js` picks which vehicles use these.
- `tools/blend-to-glb.py`: saves a Blender file as `.glb`, ready for the next tool (needs Blender)
- `tools/make-planes.py`: makes the MiG-29, B-17, Typhoon, and Rafale models (needs Blender)
- `tools/convert-model.js`: turns a tank or plane `.glb` file into one of those scripts, because browsers can't load `.glb` files when the page is double-clicked
- `assets/models/`: downloaded `.glb` files with their sources and licenses. The game does not load these directly.
- `js/main.js`: controls, menus, on-screen display, and sound
- `lib/three.min.js`: Three.js 0.160.0, the 3D library
- `soldier-game.html`: the earlier top-down soldier game
