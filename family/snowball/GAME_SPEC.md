# Christmas Snowball Showdown — Implementation Prompt

## Project overview

Build a real-time, multiplayer, browser-based, 3D Christmas snowball fighting game called **Christmas Snowball Showdown**.

This game is being created for a family Christmas talent contest. The primary goal is to create an entertaining, funny, visually impressive experience that people of all ages can participate in, including people who have little or no experience playing video games.

The game will run on a MacBook connected to a large television. Family members will join the game using their smartphones by scanning a QR code displayed on the television.

Each player will create a personalized Christmas character using photographs of their own face. They will then enter a shared, three-dimensional Christmas village where they can run around throwing snowballs at each other.

The television will provide a continuously animated spectator view of the action, including a leaderboard and humorous commentary.

The game should be simple to start, easy to learn, and funny to watch.

This is a new repository. You are responsible for establishing the project structure, selecting appropriate dependencies, implementing the application, and providing instructions for running and testing it.

## 1. Technology and architecture

Use the following technology stack unless there is a compelling technical reason to change it.

- Node.js
- TypeScript
- Express
- Socket.IO
- Three.js
- Web Audio API
- HTML Canvas for image processing
- npm for dependency management
- Vite or another lightweight bundler if appropriate

The application should be completely self-contained once dependencies and assets have been installed.

There should be no runtime dependencies on external APIs, LLM services, external databases, cloud infrastructure, external CDNs or external authentication services.

All game state should be maintained in memory on the Node.js server.

Use a single repository with clearly separated server, client and shared game logic.

Provide simple npm commands for development and production execution.

### Network architecture

The MacBook will run the Node.js server. All players will connect over the same local Wi-Fi network.

The server should listen on all appropriate network interfaces.

Provide two primary browser routes.

- `/` — Mobile player interface.
- `/host` — Laptop and television spectator interface.

There is no need for a separate spectator login or spectator application.

The application should initially support ordinary HTTP for local development.

Provide configurable HTTPS support using certificate and private key file paths supplied through environment variables. I have wildcard certificates and can configure a DNS hostname to resolve to my laptop's local IP address.

Do not make certificate configuration a prerequisite for development. Ask me for the necessary configuration details when we reach the HTTPS implementation and testing phase.

Support configuration similar to the following.

```dotenv
PORT=3000
PUBLIC_URL=http://192.168.1.100:3000
HTTPS_ENABLED=false
SSL_CERT_PATH=
SSL_KEY_PATH=
```

Never commit private keys or certificates to the repository.

When running without HTTPS, provide an alternative photo selection mechanism because live browser camera access may be unavailable.

### Multiplayer architecture

Implement an authoritative game server responsible for:

- Player registration.
- Player positions and orientations.
- Movement validation.
- Projectile simulation.
- Collision detection.
- Scoring.
- Cookie collection.
- Game events.
- Player connection and disconnection management.

Clients should communicate player inputs to the server.

Use client-side prediction, reconciliation and interpolation where appropriate to provide smooth gameplay despite network latency.

Initial performance targets:

- 16 simultaneous players.
- 30 server simulation updates per second.
- Approximately 20 network state broadcasts per second.
- 60 FPS rendering where practical.
- At least 30 FPS on reasonably modern smartphones.

Avoid transmitting unnecessary state. In particular, distribute character photographs when needed and cache them locally in memory. Keep them out of recurring game-state updates.

Use simple collision mathematics where practical. A heavyweight physics engine should not be necessary.

## 2. Overall visual design

The game should resemble a charming, animated, miniature Christmas village brought to life.

Use a stylized, polished, low-poly 3D aesthetic with attractive lighting, bright colors, soft atmospheric effects and exaggerated cartoon proportions.

The visual experience is a major part of this project. Invest significant effort in making the game look attractive and festive.

The environment should feel like Christmas Eve at twilight, with a deep blue sky, bright snow, warm yellow window lighting and colorful Christmas decorations.

Avoid making the village excessively dark. Players and obstacles need to be clearly visible.

Generate the environment and characters using procedural Three.js geometry wherever practical. Use curves, rounded geometry, layered materials and appropriate proportions to avoid an overly primitive appearance.

Prefer a consistent artistic style across the entire application.

### Environment

Create a compact Christmas village containing:

- A large decorated Christmas tree in the central town square.
- Snow-covered cottages.
- Steep, snow-covered roofs.
- Chimneys with animated smoke.
- Warm, glowing windows.
- Colorful Christmas lights.
- Snow-covered pine trees.
- Wooden fences.
- Snowmen with carrot noses and scarves.
- Decorative wrapped Christmas presents.
- Snowbanks.
- Streetlights with warm illumination.
- A moon and stars.
- Gently falling snow.
- Distant snowy mountains or forest scenery.
- Appropriate atmospheric fog.

Include subtle environmental animations such as blinking Christmas lights, drifting smoke and falling snow.

Design the village for gameplay as well as appearance.

Players should frequently encounter each other, but have plenty of opportunities to hide behind buildings, trees and snowbanks.

Use a compact, bounded arena, initially approximately 50 × 50 meters, and make the dimensions configurable.

Avoid complicated interiors, stairs, jumping requirements or inaccessible areas.

Buildings and other substantial obstacles should block player movement and snowballs.

Ensure the collision geometry matches the visible environment sufficiently well.

Use shared environment definitions between server and clients so that gameplay collisions remain consistent with the rendered world.

## 3. Host and television experience

The `/host` route will be displayed full-screen on a television connected to the MacBook.

Design this interface primarily for a 16:9 television, with large typography and excellent readability from across a living room.

It should feel like a combination of a Christmas animated movie and a live sports broadcast.

### Initial state

When no players have joined, display:

- An attractive animated flyover of the Christmas village.
- The game title, Christmas Snowball Showdown.
- A prominent QR code.
- A short instruction to scan the QR code to join.
- The configured URL in readable text.
- A waiting-for-players message.
- Optional Christmas music.

The QR code should be generated automatically using the configured public URL.

If no public URL is configured, attempt to determine an appropriate local network address and provide a mechanism to override it.

### Active gameplay

There is no centralized game start.

As soon as a player completes registration and training, they enter the shared game.

Additional players can join at any time.

Once players are present, the television should transition into an active spectator experience.

Continue displaying a smaller QR code in a corner so that additional players can easily join.

The television should display:

- A cinematic view of the village.
- Animated player characters.
- Player names.
- Snowballs in flight.
- Impact animations.
- A live leaderboard.
- Recent game events.
- Humorous announcements.
- The current number of players.

### Spectator camera

Implement a smooth automated spectator camera system.

The primary camera should provide an elevated, angled view of the village, making it possible for spectators to follow the action.

Additional camera behavior should include:

- Slowly orbiting the village.
- Following players who are actively engaged in snowball fights.
- Occasionally moving closer to interesting interactions.
- Switching between areas with significant activity.
- Showing close-ups of player faces when funny events occur.

Avoid excessive camera movement, abrupt transitions and obstructed camera positions.

The most important goal is for spectators to recognize their family members and understand what is happening.

Consider adding cinematic slow-motion replays of exceptional hits as a later enhancement.

### Host controls

Provide unobtrusive keyboard controls for the laptop operator.

| Key | Action |
|---|---|
| F | Toggle fullscreen |
| M | Toggle music |
| Q | Expand or minimize QR code |
| C | Change spectator camera mode |
| L | Toggle expanded leaderboard |
| A | Display awards ceremony |
| R | Reset scores with confirmation |
| B | Add a computer-controlled test player |

Host-only administrative operations should be restricted to the host.

## 4. Player registration

Players join by scanning the QR code using their smartphone.

No account, password, email address or application installation should be required.

Design a polished, festive mobile registration experience with large buttons and clear instructions.

Registration should be comfortable in portrait orientation. Gameplay should use landscape orientation.

### Step 1 — Enter a name

Display a simple name entry screen.

- Limit names to a sensible length.
- Handle duplicate names gracefully.
- Escape user-provided text.
- Remember the player's session locally to support reconnection.

### Step 2 — Capture three facial expressions

This is one of the most important entertainment features of the game.

Each player should capture three photographs of their face.

| Expression | Instruction |
|---|---|
| Happy | Give us your best Christmas smile! |
| Angry | Show us your snowball fighting face! |
| Shocked | Pretend someone just hit you in the face with a snowball! |

When HTTPS and browser capabilities permit, use the front-facing camera through `getUserMedia()`.

Provide a live, mirrored camera preview with an oval positioning guide.

Ideally, show a preview of the player's face inside a Christmas character costume, complete with a Santa hat or other headwear.

Provide:

- A large capture button.
- Clear instructions for each expression.
- A progress indicator.
- The ability to retake each photo.
- An opportunity to review the results.
- A mechanism to skip photography entirely.
- A fallback for selecting existing photos or invoking the native camera through a file input.

Use HTML Canvas to crop, scale and apply an oval mask to the photographs.

A simple manual alignment process is sufficient for the initial implementation. AI-based face detection is unnecessary.

Resize each photograph to approximately 256 × 256 pixels and compress it into an appropriate browser-supported image format.

Stop the camera stream after capture.

Store photos only in memory for the duration of the game session. Do not persist them to disk or send them to external services.

Provide attractive default cartoon faces for players who skip photography.

For development, provide an easy way to bypass the camera workflow completely.

### Step 3 — Choose a character

Allow players to select from several Christmas character costumes.

Suggested options:

- Santa Claus.
- Christmas elf.
- Snowman.
- Reindeer.
- Gingerbread person.
- Christmas pajamas.

Show a rotating or animated 3D preview of the character with the player's actual photograph applied.

Allow players to change outfit colors where appropriate.

Provide a prominent button to continue.

## 5. Character design and animation

The characters should be deliberately funny.

Use exaggerated cartoon proportions, including:

- Oversized heads.
- Relatively small bodies.
- Oversized winter mittens.
- Short legs.
- Large boots.
- Christmas hats.
- Scarves.
- Distinctive costume details.

The photographic face should be a prominent feature of the character. Preserve the recognizable appearance of the player's actual face.

Apply the face photograph as a texture to a suitable curved or slightly rounded surface on the front of the character's head.

Surround the face naturally with costume geometry so that it looks intentional.

The contrast between realistic human faces and ridiculous cartoon bodies is a major part of the humor.

### Facial expressions

Switch between the three captured photographs according to game events.

- **Happy:** Default expression.
- **Angry:** While preparing or throwing a snowball and briefly afterward.
- **Shocked:** Immediately after being hit, lasting approximately 1.5 seconds.

The shocked expression should take priority over other expressions.

Synchronize these expression changes across all clients.

### Character animations

Implement procedural animations for:

- Idle breathing.
- Looking around.
- Running.
- Arm and leg movement.
- Slight head bobbing.
- Packing a new snowball.
- Throwing a snowball.
- Recoiling when hit.
- Wobbling or briefly spinning after a particularly funny impact.
- Celebrating after a successful hit.
- Waving when joining the game.

Make the animations exaggerated enough to be visible and entertaining on the television.

Display each player's name above their character using readable, camera-facing labels.

## 6. Training experience

Before entering the main game for the first time, provide a short interactive training experience.

The goal is to teach people who have never played a first-person game how to move, aim and throw snowballs.

Training should use the same controls and physics as the actual game.

Create a small, private practice area with Christmas decorations, snowmen and targets.

Guide the player through three simple objectives.

### Lesson 1 — Move

> Use your left thumb to move toward the glowing Christmas present.

Complete the lesson when the player reaches the designated location.

### Lesson 2 — Aim

> Drag with your right thumb to look around and aim at the snowman.

Highlight the target and complete the lesson when the player successfully aims at it.

### Lesson 3 — Throw

> Tap the snowball button to hit the snowman!

Provide satisfying visual and audio feedback when successful.

Allow unlimited attempts.

Training should take approximately 15–30 seconds and be skippable.

Once complete, display a brief congratulatory message and automatically transition the player into the live game.

Do not require other players to finish training or wait for a host to start the game.

## 7. Mobile gameplay

Gameplay should be first-person and designed specifically for smartphones held in landscape orientation.

The controls must be intuitive and accessible to inexperienced players.

Limit gameplay to three actions.

### Movement

A virtual joystick controlled by the left thumb.

- Move forward.
- Move backward.
- Strafe left.
- Strafe right.

Use a comfortable dead zone and smooth acceleration.

### Aiming

Drag with the right thumb to rotate the camera horizontally and vertically.

Clamp vertical rotation to sensible limits.

Provide a small central targeting reticle.

Consider slight aim assistance when a player is close to being correctly targeted. Make this configurable.

Change the reticle color when a likely hit is possible.

### Throwing

Provide a large, highly visible snowball button positioned for the right thumb.

Tapping the button throws a snowball in the direction the player is aiming.

Automatically replenish snowballs.

Use a short cooldown, initially approximately 700 milliseconds, between throws.

There should be no additional gameplay controls.

Do not implement jumping, crouching, sprinting, manual reloading, weapon selection, inventory management, power-ups, health management or player elimination.

Support simultaneous movement, aiming and throwing through proper multitouch handling.

Prevent unwanted browser scrolling, zooming, text selection and gestures during gameplay wherever browser capabilities permit.

Account for mobile browser safe areas and changing viewport dimensions.

Support both iPhone Safari and Android Chrome.

Provide optional keyboard and mouse controls for desktop development and testing, even though the primary gameplay interface is mobile.

### First-person visual design

Players should see:

- Their own oversized winter mittens.
- A detailed snowball held in one hand.
- A throwing animation.
- A snowball replenishment animation.
- A targeting reticle.
- Their current score.
- Brief notifications when they score or are hit.

When a player is hit:

- Display a brief snow splatter across the screen.
- Play a satisfying impact sound.
- Apply a small camera shake.
- Apply a small physical recoil if appropriate.
- Display the name of the person who hit them.

Keep the effect brief so the player can immediately continue playing.

## 8. Snowball physics

Snowballs should be visible three-dimensional projectiles.

They should follow a natural ballistic trajectory influenced by velocity and gravity.

Use configurable initial values such as:

- Initial velocity of approximately 20 meters per second.
- Gravity of approximately 9.8 meters per second squared.
- Snowball radius of approximately 0.15 meters.
- Maximum lifetime of approximately 4 seconds.

Tune these settings for fun and accessibility.

The server should calculate authoritative projectile movement and collision detection.

Check for collisions with other players, buildings, trees, fences, snowbanks, the ground and arena boundaries.

Use swept collision detection or another appropriate approach to prevent fast-moving snowballs from passing through targets between simulation updates.

When a snowball impacts something, generate a satisfying burst of snow particles and an appropriate sound.

Make hit detection slightly forgiving, particularly for mobile players.

## 9. Scoring and cookies

Keep scoring extremely simple.

- Successfully hit another player with a snowball — **1 point**.
- Collect a Christmas cookie — **1 point**.
- Getting hit does not deduct points.
- Missing a throw does not deduct points.

There are no player deaths or eliminations.

Players remain in the game continuously.

### Christmas cookies

Place a small number of collectible Christmas cookies throughout the village.

Make them visually distinctive, perhaps using oversized gingerbread stars, decorated sugar cookies or chocolate chip cookies.

Cookies should:

- Float slightly above the snow.
- Rotate slowly.
- Have a subtle golden glow or sparkle effect.
- Be automatically collected when a player walks into them.
- Produce a satisfying sound and particle animation.
- Respawn after a randomized delay in an appropriate location.

The server should control cookie spawning and collection.

Cookies provide an alternative way for less experienced players to earn points while learning to navigate the environment.

Do not make them so abundant that collecting cookies overwhelms the snowball fighting aspect of the game.

## 10. Continuous gameplay

The game should operate continuously.

There is no mandatory lobby, synchronized start, round timer or automatic game termination.

Players can:

- Join at any time.
- Leave at any time.
- Reconnect if their browser loses connectivity.
- Return after temporarily switching applications.
- Continue accumulating points throughout the session.

Generate a persistent random session identifier for each player and store it locally in their browser.

When reconnecting, restore the player's identity, photographs and score where possible.

Temporarily disconnected players should disappear from active gameplay without immediately losing their session.

Choose appropriate spawn locations that avoid obstacles and minimize spawning directly beside active opponents.

Provide a brief period of protection after spawning if necessary.

Include a mechanism to keep the phone screen awake during gameplay when supported.

## 11. Leaderboard and commentary

The television should display a live leaderboard showing player names, small face photographs and scores.

Track additional statistics internally, including:

- Snowballs thrown.
- Successful hits.
- Times hit.
- Accuracy.
- Longest successful hit.
- Cookies collected.
- Consecutive successful hits.
- Individual player-versus-player hit counts.
- Time spent playing.

Generate humorous announcements using predefined templates and game events.

Examples:

- David just nailed Emily from 42 feet away!
- Mom is on a rampage!
- Steve finally hit someone!
- Emily gets her revenge!
- David has missed 10 snowballs in a row!
- Sarah appears to be here exclusively for the cookies.
- A family feud is developing between Mike and David.
- Dad has officially become a human snowman.

Use actual player names and statistics.

Avoid excessive repetition and prevent announcements from appearing too frequently.

No LLM is required. Use a collection of randomized templates with appropriate event triggers.

## 12. Awards ceremony

Provide an optional awards ceremony that the host can activate at any time.

This should be a theatrical presentation on the television, showing animated player characters and their photographs.

Position the characters near the central Christmas tree.

Include a winners' podium, celebratory animations, falling snow, festive music and fireworks where practical.

Present awards individually.

Suggested awards:

- **Snowball Champion** — Highest total score.
- **The Sniper** — Longest successful throw.
- **Human Snowman** — Most times hit.
- **The Cookie Monster** — Most cookies collected.
- **The Pacifist** — Fewest snowballs thrown.
- **The Sharpshooter** — Highest accuracy with a reasonable minimum number of attempts.
- **The Wild Thrower** — Most unsuccessful throws.
- **Family Feud** — Two players who hit each other the most.
- **The Relentless One** — Most snowballs thrown.
- **The Comeback Kid** — Most successful retaliatory hits.

Try to give every participant a humorous award.

Allow the host to advance through the awards, return to normal gameplay or reset the scores.

The awards ceremony is an enhancement and can be implemented after the core multiplayer experience is working.

## 13. Sound and music

Include appropriate audio effects for:

- Throwing snowballs.
- Snowball impacts.
- Walking through snow.
- Collecting cookies.
- Successful hits.
- Player registration.
- Training completion.
- Awards and celebrations.

Use cheerful instrumental Christmas music on the television.

Use original synthesized music, public-domain compositions with appropriately licensed recordings, or locally supplied audio assets.

Do not depend on external streaming services.

Keep phone audio primarily focused on gameplay sound effects to avoid a room full of phones playing competing music.

Handle mobile browser audio restrictions by initializing audio after an appropriate user interaction.

Provide mute controls.

## 14. Performance and reliability

The game must prioritize smooth performance and reliability during a live family gathering.

Use different rendering quality settings for the television and mobile clients.

The television can use:

- Higher-resolution geometry.
- More detailed shadows.
- More snow particles.
- Additional lighting effects.
- More detailed character animations.
- Optional bloom and post-processing.

Mobile clients should use:

- Lower geometry complexity.
- Simplified lighting.
- Reduced particle counts.
- Limited or simulated shadows.
- Capped device pixel ratio.
- Instanced meshes for repeated environment objects.
- Shared geometries and materials where practical.

Avoid unnecessary per-frame allocations and memory leaks.

Handle:

- Network interruptions.
- Browser refreshes.
- Device rotation.
- Browser backgrounding and resuming.
- Players joining and leaving repeatedly.
- Multiple players registering simultaneously.
- Camera permission denial.
- WebGL initialization failures.
- Server restarts with a clear reconnect or rejoin experience.

Validate player inputs, uploaded image sizes and multiplayer messages on the server.

## 15. Development and testing tools

Since I will be developing and testing this game without necessarily having multiple people available, provide development tools that make single-person testing easy.

Include:

- Computer-controlled players that move around, aim and throw snowballs.
- A way to add and remove bots.
- Default cartoon faces for bots.
- Desktop keyboard and mouse gameplay.
- A way to skip registration and training in development mode.
- Support for multiple browser tabs representing independent players in development.
- A configurable debug overlay showing FPS, network latency, player count, projectile count and server tick rate.
- Optional collision visualization.
- A way to trigger scoring events and awards for testing.

Bots should use the same movement, projectile and scoring rules as human players.

Make it easy to launch the application with several bots already present so that the television spectator experience can be evaluated immediately.

Provide automated tests for core game logic, including:

- Player movement.
- Projectile trajectories.
- Collision detection.
- Scoring.
- Cookie collection.
- Session reconnection.
- Awards calculations.

Where possible, use browser automation to verify the registration flow, gameplay and multiplayer communication.

## 16. Implementation strategy

Implement this project incrementally.

Do not attempt to implement every feature simultaneously at the expense of having a working application.

### Phase 1 — Playable foundation

- Project structure.
- HTTP server.
- Socket.IO networking.
- Shared game state.
- Basic 3D Christmas village.
- Player movement.
- Mobile touch controls.
- Desktop testing controls.
- Snowball throwing.
- Collision detection.
- Basic scoring.
- Basic spectator view.
- QR code.
- Test bots.

At the end of this phase, I should be able to start the server, connect from my phone, move around the village, throw snowballs at bots and watch the action on my laptop.

### Phase 2 — Visual design

- Detailed Christmas village.
- Environmental lighting.
- Christmas decorations.
- Snow particles.
- Character costumes.
- Character animations.
- First-person mittens.
- Snowball impact effects.
- Improved spectator camera.
- Mobile rendering optimization.

### Phase 3 — Personalized characters

- Player registration.
- HTTPS configuration.
- Camera integration.
- Three facial expressions.
- Character previews.
- Costume selection.
- Photograph distribution.
- Dynamic facial expression changes.

### Phase 4 — Gameplay refinement

- Interactive training.
- Cookie collection.
- Aim assistance.
- Audio effects.
- Improved reconnection.
- Live leaderboard.
- Humorous commentary.

### Phase 5 — Entertainment and polish

- Cinematic spectator camera behavior.
- Awards ceremony.
- Music.
- Celebrations.
- Additional visual effects.
- Performance testing.
- Reliability testing.
- Optional instant replays.

These phases represent implementation priorities. Establish the architecture with all phases in mind so that later features do not require substantial rewrites.

## 17. Instructions for working with me

I am an experienced software engineer and will be reviewing and modifying the code.

Favor understandable, modular, maintainable code over unnecessary abstraction.

Keep gameplay constants and visual configuration parameters easy to locate and adjust.

Create a `README.md` containing setup, execution, networking, testing and configuration instructions.

Create a `PLAN.md` documenting the overall design, implementation phases, completed features and outstanding work so that development can continue across multiple coding sessions.

Before coding, inspect the repository and briefly explain your proposed architecture and implementation plan.

Then begin implementing Phase 1 immediately. Do not stop after producing a plan.

Make reasonable implementation decisions independently. Ask me questions when an actual product decision or external configuration is necessary.

Do not wait for HTTPS certificates, photographs, audio assets or other optional resources before implementing the basic game.

Use procedural or placeholder assets where necessary, but ensure the game has a coherent Christmas visual identity from the beginning.

Run the application, execute available tests and verify your implementation as you progress.

At the end of Phase 1, provide instructions for testing the game on my MacBook and smartphone, summarize what is working, identify any outstanding issues, and let me evaluate the gameplay before continuing with more advanced features.

**The ultimate measure of success is whether a family member who has never played a first-person video game can scan the QR code, create a ridiculous personalized Christmas character, learn the controls in under a minute, and have fun throwing snowballs at relatives while everyone else laughs at the television.**
