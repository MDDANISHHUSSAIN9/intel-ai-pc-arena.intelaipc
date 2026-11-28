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

You need Git, Node.js, npm, and a modern browser. Node.js 24 is the recommended version.

1. Clone the repository and open its directory.

   ```sh
   git clone https://github.com/MDDANISHHUSSAIN9/intel-ai-pc-arena.intelaipc.git
   cd intel-ai-pc-arena.intelaipc
   ```

2. Install the locked dependencies and start the Vite development server.

   ```sh
   npm ci
   npm run dev
   ```

3. Open [the local arena](http://localhost:5173/) or the URL printed in the terminal. Select **Start Your Journey**. Press **Ctrl+C** in the terminal to stop the server.

Run `npm run lint` to check the JavaScript. Run these commands to build and preview the production site.

```sh
npm run build
npm run preview
```

An internet connection is needed to load the third-party styles, fonts, icons, and charts from their CDNs.

## Code structure

### Source files

- [Homepage HTML](index.html)
- [Other page HTML files](src/pages/)
- [CSS stylesheets](src/styles/)
- [JavaScript files](src/scripts/)
- [Public assets](public/)

### Folder tree

```text
intel-ai-pc-arena.intelaipc/
├── .gitignore                        # Ignores dependencies and generated build output
├── README.md
├── eslint.config.js                  # JavaScript checks
├── index.html                        # Landing page
├── package.json                      # npm commands and dependencies
├── package-lock.json                 # Exact dependency versions
├── vite.config.js                    # Development and production page routes
├── docs/
│   ├── file-connections.mmd          # Editable diagram source
│   └── file-connections.svg          # Diagram image
├── public/
│   ├── manifest.webmanifest         # Browser and app metadata
│   └── static/images/
│       ├── favicon.svg               # Browser tab icon
│       └── og-preview.png            # Social link preview
└── src/
    ├── pages/
    │   ├── profile/index.html        # Persona, budget, and priorities
    │   ├── laptops/index.html        # Laptop filters and contender selection
    │   ├── compare/index.html        # Battle arena and spec comparison
    │   ├── ai-education/index.html   # CPU, GPU, and NPU guide
    │   ├── battery/index.html        # Battery comparison
    │   ├── recommendations/index.html
    │   └── results/index.html
    ├── scripts/
    │   ├── app.js                    # Shared request, session, and navigation helpers
    │   ├── local-api.js              # Browser-side request handlers and scoring
    │   ├── catalog.js                # Laptop specs, benchmarks, and battery data
    │   ├── qr-local.js               # Product QR code generator
    │   ├── landing.js                # Start the player session
    │   ├── profile.js                # Save player preferences
    │   ├── comparison.js             # Filter laptops and control the battle
    │   ├── arena_battle.js            # Draw and animate the fight on Canvas
    │   ├── architecture.js           # Switch processor guide tabs
    │   ├── battery.js                # Show battery data by workload
    │   ├── recommendations.js       # Render ranked matches and the chart
    │   └── results.js                # Render the final score and QR code
    └── styles/
        ├── main.css                  # Shared theme and layouts
        ├── chrome.css                # Site header and footer
        └── pages/                    # Page-specific styling
```

### How the files connect

![How the site pages, shared scripts, laptop data, and QR generator connect](docs/file-connections.svg)

[Editable diagram source](docs/file-connections.mmd)

The landing page loads `landing.js`, and the profile page loads `profile.js`. The roster and arena share `comparison.js` and `arena_battle.js`. The battery, recommendations, and results pages each load their matching script. The CPU, GPU, and NPU guide uses `architecture.js` for its tab controls.

## How it works

The local version uses HTML, CSS, JavaScript, and Canvas, with Bootstrap, Font Awesome, Google Fonts, and Chart.js loaded from CDNs. Profile and contender selections are kept in browser session storage. The battle and recommendation calculations run in the browser using the included catalog and benchmark snapshot. Battle outcomes and suitability scores can vary from the hosted challenge deployment.

To host the repository version, run `npm run build` and publish the generated `dist/` folder as the site root. Keep directory indexes enabled for routes such as `/profile/`. The Admin link opens the original challenge site.
