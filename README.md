# Adventure Game

A pixel-art vertical platformer built with HTML5 Canvas, CSS, and vanilla JavaScript.

Live Demo: https://sudheerrrrrit.github.io/ADVENTURE-GAME/

## Features

- Responsive canvas with aspect-ratio-safe scaling
- Keyboard, touch buttons, and swipe controls
- Gravity-based physics and platform collision
- Game states: loading, start, pause, game over
- Height-based score and persistent high score (localStorage)
- Progressive difficulty (moving and breakable platforms)
- Parallax background, cloud motion, camera smoothing
- Jump particles and player shadow polish
- Audio system: jump SFX, looping BGM, mute toggle
- Fullscreen toggle
- Optional install support (PWA manifest + service worker)

## Controls

Desktop:
- A / Left Arrow: Move left
- D / Right Arrow: Move right
- W / Up Arrow / Space: Jump
- P: Pause/Resume
- M: Mute/Unmute

Mobile:
- On-screen Left / Right / Jump buttons
- Swipe left/right for quick move burst
- Swipe up to jump

## Project Structure

```text
ADVENTURE-GAME/
|-- index.html
|-- css/
|   `-- style.css
|-- js/
|   |-- game.js
|   `-- legacy/
|       |-- index.js
|       |-- player.js
|       |-- keyboard.js
|       |-- drawing.js
|       |-- generator.js
|       `-- collisionDetection.js
|-- sounds/
|   |-- jump.wav
|   `-- music.mp3
|-- textures.png
|-- background.png
|-- trees.png
|-- manifest.webmanifest
|-- sw.js
|-- app-icon.svg
`-- README.md
```

## Run Locally

1. Clone the repo:
   ```bash
   git clone https://github.com/sudheerrrrrit/ADVENTURE-GAME.git
   ```
2. Open `index.html` in your browser.

For service worker and install flow testing, use a local HTTP server (not `file://`) or GitHub Pages.

## Deployment

The project is static and ready for GitHub Pages.

## License

MIT License