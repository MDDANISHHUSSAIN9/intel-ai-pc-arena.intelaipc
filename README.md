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

- `dist/index.html` is the landing page. The `profile/`, `laptops/`, `compare/`, `ai-education/`, `battery/`, `recommendations/`, and `results/` folders each contain one public page.
- `dist/static/css/main.css` contains shared styling and responsive layouts.
- `dist/static/js/` contains the page interactions, Canvas battle engine, laptop catalog, local session and scoring logic, and QR generation.
- `dist/static/images/` and `dist/manifest.webmanifest` contain site artwork and browser metadata.

## How it works

The local version uses HTML, CSS, JavaScript, and Canvas, with Bootstrap, Font Awesome, Google Fonts, and Chart.js loaded from CDNs. Profile and contender selections are kept in browser session storage. The battle and recommendation calculations run in the browser using the included catalog and benchmark snapshot. Battle outcomes and suitability scores can vary from the hosted challenge deployment.

To host the repository version, publish the contents of `dist/` at a static host's site root with directory indexes enabled. The Admin link opens the original challenge site.
