# Blue Comet · Solar Defense

Skim the ocean, climb into space, and defend the solar system against three waves of enemy ships. Blue Comet is a 3D browser game with a Korean interface, a chase camera, and a cockpit view.

**Play now** · [AWS Amplify](https://production.d1f30a6decifl8.amplifyapp.com/) · [GitHub Pages](https://minhe8564.github.io/space-flight/)

## Quick start

You'll need Python 3 and a browser with WebGL support. The repository includes Three.js and all game textures.

```sh
git clone https://github.com/minhe8564/space-flight.git
cd space-flight
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [localhost:8000](http://127.0.0.1:8000/). To hear the engines, weapons, and explosions, click **음향 OFF** in the upper right.

## Fly your first mission

1. Click **전투 시작** or press **Enter**. Your ship flies forward automatically.
2. Move the pointer toward an enemy. Keep it near the center for small corrections or move it farther out for a sharper turn.
3. Watch the reticle. When it turns cyan, hold the mouse button or **F** to fire. The locked target appears in yellow on the radar.
4. Bank away from incoming fire and hold **Space** to boost. Check **보호막** in the upper left to see how much shield you have left.

Destroy all 12 ships to win. Clearing either of the first two waves restores up to 30 shield points. If your shield reaches zero, press **Enter** to try again.

## Enemy fleet

Watch the color of the engine lights and the spread of incoming fire to tell the ships apart.

| Ship | Accent color | Hits to destroy | Shots per volley |
| --- | --- | ---: | ---: |
| Interceptor | Red | 3 | 1 |
| Bomber | Orange | 6 | 3 |
| Flagship | Purple | 16 | 5 |

## Controls

| Key or input | Action |
| --- | --- |
| Mouse | Steer and aim |
| W / S or ↑ / ↓ | Climb or dive |
| A / D or ← / → | Bank and turn |
| Q / E | Roll left or right |
| Hold left mouse button or F | Fire continuously |
| Hold Space | Boost |
| C | Switch between chase and cockpit views |
| M | Open or close the solar system map |
| Esc | Close the map |
| P | Pause or resume |
| Enter | Start, resume, or retry |

**Touch controls** · Drag with one finger to steer and fire automatically. Keep a second finger on the screen to boost.

## Flight and effects

- **Ocean and sky** — Sunlight glitters across the waves as you turn. The ship levels out near the water, and the ocean fades from view as you climb into space.
- **Navigation** — The radar tracks nearby enemies. Open **지도** to pause the action and locate your ship relative to the Sun, the Moon, and all eight planets.
- **Combat** — A flash and shock wave give way to drifting smoke, sparks, and tumbling debris. Nearby explosions shake the camera more strongly. Enable reduced motion on your device to turn off camera shake.

## Hosting and deployment

The game runs directly from static files. Both sites use the same game files and update independently.

| Live site | How to publish updates |
| --- | --- |
| [GitHub Pages](https://minhe8564.github.io/space-flight/) | **Automatic.** Push to `main`. The [GitHub Actions workflow](.github/workflows/pages.yml) versions the script URLs, packages the game, and publishes `dist/`. |
| [AWS Amplify](https://production.d1f30a6decifl8.amplifyapp.com/) | **Manual.** After Pages finishes deploying, open the `production` branch of `space-flight` in Sydney (`ap-southeast-2`). Choose **업데이트 배포** → **모든 URL**, paste the [game ZIP URL](https://minhe8564.github.io/space-flight/space-flight.zip), and select **저장 및 배포**. |

## Credits

- [Three.js](https://threejs.org/) powers the 3D scene. See the [MIT license](THREE-LICENSE.txt).
- [Solar System Scope](https://www.solarsystemscope.com/textures/) provides the planet, cloud, Moon, Sun, and Milky Way textures under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [texture credits](textures/CREDITS.txt) for details.
