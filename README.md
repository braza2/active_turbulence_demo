# Active Turbulence Demo

A client-side demonstration of collective motion and active turbulence, starting with the Vicsek model and the angular-memory models of Sumino and Nagai. The intended deployment is a static GitHub Pages site. The default polar-vortex preset starts from random positions and headings and shows recent particle trails as the simulation advances. Other presets compare low- and high-noise Vicsek flocking with polar and nematic angular memory. The particle view shows individual headings or turning direction, and the local vorticity view shows circulation in the average flow.

## Development

Use [Pixi](https://pixi.sh/) to install the locked audit environment.

```sh
pixi install --locked
pixi run --locked test-simulation
pixi run --locked serve
```

Open http://127.0.0.1:8765/ to run the demo. The JavaScript kernel in `src/simulation.mjs` runs in the browser or Node.js without runtime dependencies. The optional `pixi run --locked test-legacy` task requires the local legacy snapshot. If it is absent in a new checkout, place the original `Vicsek_Class.py` and `test_vicsek_class.py` in `legacy/`. The rest of the original project and collected PDFs can also be kept there. The repository ignores `legacy/` and Pixi's local environment.

See the [research inventory and code review](RESEARCH.md) for the papers, source map, and results from running the original model. The Pages workflow tests and packages the static app. Set the Pages publishing source to GitHub Actions to deploy it. [GitHub Pages publishing documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
