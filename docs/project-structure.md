# Project structure

### Folder tree

```text
intel-ai-pc-arena.intelaipc/
├── README.md
├── docs/
│   ├── setup.md                      # Installation and run commands
│   ├── project-structure.md          # Folder tree and file roles
│   ├── file-connections.mmd           # Editable Mermaid source
│   └── file-connections.svg           # Diagram displayed in the README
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

![File connections for Intel AI PC Arena](file-connections.svg)

The landing page loads `landing.js`, and the profile page loads `profile.js`. The roster and arena share `comparison.js` and `arena_battle.js`. The battery, recommendations, and results pages each load their matching script. The CPU, GPU, and NPU guide keeps its tab controls in `ai-education/index.html`.

[Mermaid source](file-connections.mmd) · [Back to the project README](../README.md)
