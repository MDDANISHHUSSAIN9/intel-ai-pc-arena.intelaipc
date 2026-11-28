# Intel AI PC Arena

Intel AI PC Arena is an interactive laptop comparison project. Choose a persona and an INR budget, compare two laptops in a 2D arena, explore how a CPU, GPU, and NPU handle different tasks, and get a personalized laptop recommendation with a scannable QR code.

**[Open the live Intel AI PC Arena](https://intel-ai-pc-arena.intelaipc-challenge.workers.dev/)**

The project is presented in the context of Intel 1 Million Minds, a campus outreach and technology education initiative in India.

## What you can do

- **Build a player profile.** Choose Student, Gamer, Creator, or Professional. Set your maximum budget and rank AI capability, performance, battery life, and value.
- **Pick two laptops.** Filter the catalog by brand, maximum INR price, and availability of a dedicated NPU. Assign a laptop to each player slot.
- **Watch the 2D arena.** Run a simulated match based on hardware scores. Adjust playback speed, toggle sound, open the spec comparison, or replay the match.
- **Explore AI PC architecture.** Switch between the CPU, GPU, and NPU to see what each processor handles and how dedicated AI hardware fits into a laptop.
- **Compare battery data.** Switch between video playback, browsing, AI tasks, and office workloads. The lab displays the available test figures and explains when a selected workload falls back to the shared benchmark.
- **Review recommendations.** See the top match, alternatives, a radar chart, and a QR code that opens the selected laptop’s product page.

## Installation and local setup

You need Git, Python 3, and a modern browser. The repository contains the ready-to-serve site, so there is no package installation or build command.

1. Clone the repository and open its directory.

   ```sh
   git clone https://github.com/MDDANISHHUSSAIN9/intel-ai-pc-arena.intelaipc.git
   cd intel-ai-pc-arena.intelaipc
   ```

2. Start a local web server from the repository root.

   ```sh
   python -m http.server 8000 --bind 127.0.0.1 --directory dist
   ```

   Use `python3` on systems that use that command for Python 3, or `py -3` with the Windows Python launcher.

3. Open [the local arena](http://127.0.0.1:8000/) and select **Start Your Journey**. Keep the terminal open while using the site. Press **Ctrl+C** in the terminal to stop the server.

Serve `dist/` over HTTP because the pages use root-relative links. An internet connection is needed to load the third-party styles, fonts, icons, and charts from their CDNs.

## Code structure

### Folder tree

```text
intel-ai-pc-arena.intelaipc/
├── README.md
└── dist/
    ├── index.html                    # Landing page
    ├── profile/index.html            # Persona, budget, and priorities
    ├── laptops/index.html            # Laptop filters and contender selection
    ├── compare/index.html            # Battle arena and spec comparison
    ├── ai-education/index.html       # CPU, GPU, and NPU guide with inline controls
    ├── battery/index.html            # Battery comparison
    ├── recommendations/index.html    # Ranked matches and radar chart
    ├── results/index.html            # Final summary and product QR code
    ├── manifest.webmanifest         # Browser and app metadata
    └── static/
        ├── css/
        │   └── main.css              # Shared theme and layouts
        ├── images/
        │   ├── favicon.svg           # Browser tab icon
        │   └── og-preview.png        # Social link preview
        └── js/
            ├── app.js                # Shared request, session, and navigation helpers
            ├── local-api.js          # Browser-side request handlers and scoring
            ├── catalog.js            # Laptop specs, benchmarks, and battery data
            ├── qr-local.js           # Product QR code generator
            ├── landing.js            # Start the player session
            ├── profile.js            # Save player preferences
            ├── comparison.js         # Filter laptops and control the battle
            ├── arena_battle.js        # Draw and animate the fight on Canvas
            ├── battery.js            # Show battery data for the selected workload
            ├── recommendations.js    # Render ranked matches and the chart
            └── results.js            # Render the final score and QR code
```

### How the files connect

```mermaid
flowchart TD
    Browser["Browser"] --> Pages["Page HTML in dist/"]
    Pages --> Styles["main.css"]
    Pages --> Controls["Page scripts in static/js/"]
    Controls -->|Use shared helpers| App["app.js"]
    Controls -->|Roster and arena| Compare["comparison.js"]
    Compare -->|Animates the fight| Engine["arena_battle.js"]
    App -->|Routes data requests| Local["local-api.js"]
    Local -->|Reads specs and benchmarks| Catalog["catalog.js"]
    Local -->|Saves player choices| Session["Browser sessionStorage"]
    Local -->|Generates product QR code| QR["qr-local.js"]
```

The landing page loads `landing.js`, and the profile page loads `profile.js`. The roster and arena share `comparison.js` and `arena_battle.js`. The battery, recommendations, and results pages each load their matching script. The CPU, GPU, and NPU guide keeps its tab controls in `ai-education/index.html`.

## How it works

The local version uses HTML, CSS, JavaScript, and Canvas, with Bootstrap, Font Awesome, Google Fonts, and Chart.js loaded from CDNs. Profile and contender selections are kept in browser session storage. The battle and recommendation calculations run in the browser using the included catalog and benchmark snapshot. Battle outcomes and suitability scores can vary from the hosted challenge deployment.

To host the repository version, publish the contents of `dist/` at a static host's site root with directory indexes enabled. The Admin link opens the original challenge site.
