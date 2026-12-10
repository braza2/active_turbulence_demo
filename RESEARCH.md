# Research inventory and code review

## Primary references

| Local file | Role in the demo |
| --- | --- |
| `master-paper.pdf` | Nagai et al., *Collective Motion of Self-Propelled Particles with Memory*, PRL 114, 168001 (2015). Main reference for the model. Eqs. (1)–(2) define alignment of headings and zero-mean Ornstein–Uhlenbeck angular velocity. Figs. 1–2 distinguish polar and nematic phases, including vortex chaos, active foam, vortex lattices, and traveling bands. Telegraphic noise is a separate model variant. [Paper](https://doi.org/10.1103/PhysRevLett.114.168001) |
| `nature-paper.pdf` | Sumino et al., *Large-scale vortex lattice emerging from collectively moving microtubules*, Nature 483, 448–452 (2012). Experimental anchor. Eqs. (2)–(3) describe a biased angular-velocity process and local nematic alignment. Fig. 5 connects the simulation to the observed vortices. [Paper](https://doi.org/10.1038/nature10874) |
| `nature-paper-supplementary-material.pdf` | Simulation parameters, nondimensionalization, and phase diagnostics. Fig. 5a used roughly 2.6 million particles in a periodic square. Browser-scale presets need their own checks for finite-size effects, time to reach a phase, and repeatability. [Supplementary information](https://www.nature.com/articles/nature10874) |
| Original Vicsek paper | Baseline for flocking. Discrete-time polar alignment with angular noise and global polarization as a diagnostic. [Vicsek et al., PRL 75, 1226 (1995)](https://doi.org/10.1103/PhysRevLett.75.1226) |

Nagai's polar vortex-chaos regime, where vortices move, merge, disappear, and form, is the closest target for the turbulence demo. Sumino's ordered lattice and the original Vicsek flock give distinct examples of collective motion. Nagai's phase diagram holds stationary angular-velocity variance fixed as memory time varies, so a memory control for those presets needs to adjust the noise amplitude accordingly. [Nagai et al.](https://doi.org/10.1103/PhysRevLett.114.168001)

## Local archive

| Path under `legacy/` | Contents |
| --- | --- |
| `Vicsek_Class.py` | Refactored memory-model prototype. Stores positions, velocities, and angular velocities in NumPy arrays. Uses spatial buckets, periodic wrapping, synchronous updates, and a global polar order parameter. |
| `test_vicsek_class.py`, `.travis.yml` | Small unittest suite and historical Python 3.8 test and coverage setup. |
| `vicsek1995/bt_vbelal.py`, `main_belal.py` | Classic Vicsek prototype with a circular mean of neighboring headings and per-agent uniform angular noise. Driver scripts and output paths reflect the original experiment setup. |
| `vicsek1995/Vicsek_Class.py`, `memory_main_belal.py`, `animation_belal_memory.py` | Older memory-model implementation, experiment settings, and Matplotlib animation. The runner imports the adjacent class, so it uses this implementation when run as a script. Both copies contain the same angular-noise and bucket-lifetime bugs. |
| `vicsek1995/old2/`, `julia/`, `tests/` | Earlier Python implementations, animation experiments, scratch neighbor checks, and a notebook. The `julia/` folder also contains Python code. |
| `vicsek1995/data*/`, `kinematicOrder/`, nested output directories, and media | Historical noise and density sweeps, plotting and fitting scripts, three PNGs, and an MP4. The archive contains 34 Python files, 27 DAT files, and 18 TXT files overall. Treat the results as historical until their generating code and parameters are verified. |
| `papers/` | Eleven PDFs totaling about 22 MiB, including the three primary local references. |

The eight secondary PDFs cover Nagai's collision review (`collision paper.pdf`), fluctuation-driven rod flips by Takagi et al. (`equation-4-paper.pdf` and `equation-5-paper.pdf`, byte-for-byte copies), self-propelled chimeras, Elder et al.'s crystal-growth model (`swift-hohenberg-paper.pdf`), Schaller et al.'s driven-filament patterns (`vicsek-wave-patterns.pdf`), Großmann et al.'s vortex arrays and mesoscale turbulence, and Aranson and Tsimring's oscillated granular-layer patterns (`vortex-square-lattice-paper.pdf`). Großmann et al. provide a separate particle model for comparison if we later want a second route to turbulent flow.

## Code assessment

The code is a useful research prototype. It already spells out the model update, keeps simulation state apart from the renderer, and attempts a cell list for local interactions. I would use those ideas and the experimental outputs as context for a fresh browser kernel. The present Python trajectories are unreliable as a reference for that kernel.

1. **Angular memory has the wrong drift sign and shared noise.** Both memory classes add `(omega - omega0) / tau`, so a zero-noise step moves particles away from the preferred rate. The scalar Gaussian draw broadcasts one kick to every particle. Both classes also start angular velocity from a standard normal regardless of the configured mean and variance. Implement and verify mean reversion and independent draws before interpreting any collective phase. The stationary standard deviation for the paper's noise convention is `diffusion_c * sqrt(tau / 2)`. [Nagai et al., Eq. (2)](https://doi.org/10.1103/PhysRevLett.114.168001)
2. **The memory models accumulate stale spatial buckets.** Each step appends the current particles to the existing lists. A three-particle run had 3, 6, and 9 bucket entries over its first three steps. Duplicates distort the neighbor normalization and make each step more expensive as time passes. The classic implementation rebuilds the buckets each step.
3. **Neighbor search depends on the shape and size of the box.** The models flatten indices as `row * Nx + column` and decode them with shape `(Nx, Ny)`. A two-particle seam probe missed an expected neighbor in a 7 × 3 box. A 3.8 × 3.8 box with unit radius produced an invalid bucket because allocation uses floored counts while assignment still divides by the radius. A 2 × 2 box missed a seam neighbor and its wrapped cell stencil can visit the same bucket repeatedly. Use a brute-force minimum-image search as a reference for the cell list.
4. **Model conventions need to be explicit.** For example, Sumino's Eq. (3) excludes the focal particle from the alignment average. The code counts it in the denominator, even though its sine term is zero. The memory runner mixes experimental curvature parameters with its own speed, interaction radius, and box dimensions. Its optional sweep branch also refers to undefined names. Specify units, neighbor normalization, integration step, and initialization for each preset. [Sumino et al., Eqs. (2)–(3)](https://doi.org/10.1038/nature10874)
5. **Current tests provide weak physics coverage.** Four historical tests passed under Pixi. Two use `assertTrue(actual, expected)`, which only checks whether the list is nonempty. The intended particle-neighbor test lacks a `test_` prefix and unittest skips it. The fixture runs a single step in a square 3 × 3 grid. It cannot catch the observed multi-step and rectangular-box failures.

## Browser kernel and preset validation

The seeded JavaScript kernel implements classic Vicsek flocking and polar or nematic alignment with angular memory. It applies the exact Ornstein–Uhlenbeck transition to angular velocity and uses an explicit step for position and heading. The memory model excludes self from the alignment mean and uses dimensionless angular-velocity standard deviation as an input, so it stays fixed when varying memory time. Six tests cover the cell list against a brute-force periodic search, relaxation, noise variance, alignment, and repeatability.

In three seeded runs with 768 particles in a 24 × 24 periodic box, a step size of 0.3, and 500 steps, the Vicsek kernel reached a polar order of 0.97–0.99 at angular noise width 0.35 and 0.02–0.06 at width 5. Vortex-phase presets still need validation at browser-scale particle counts. Global polarization, nematic order, and a local velocity or vorticity view would help distinguish flocking, aligned streams, and circulating structures. Validate any phase label before presenting it in the demo.

## Interactive comparison

The browser demo pairs two classic Vicsek presets with two exploratory angular-memory presets. The classic controls and polarization measure overlap with the existing Visualize It demo. Here the additional comparisons are persistent turning, polar versus nematic alignment, and local flow circulation. [Visualize It’s Vicsek model](https://visualize-it.github.io/vicsek_model/simulation.html)

The local vorticity view bins mean particle velocities on a periodic 16 × 16 grid and takes centered finite differences. Orange and teal show the sign of the curl. A bin needs velocity observations at all four points in its difference stencil. The particle turning colors show the sign of the angular-memory variable instead, which can differ from the curl of the local mean flow.

The compact polar preset uses 2,048 particles in a 24 × 24 box with memory time 17.5 and angular-velocity standard deviation 0.18. The compact nematic preset uses 1,024 particles in a 32 × 32 box with memory time 40 and standard deviation 0.12. Both use a time step of 0.2 and alignment rate 0.1. Three seeds per preset completed 1,000 steps with finite particle coordinates and measurable local curl. These runs verified that the settings are usable, while classifying their collective phases would require larger domains, longer runs, and spatial and temporal diagnostics. The app labels the presets by their alignment rule.

## Visible vortices

The Nature Supplementary Methods specify a periodic 512 × 512 square, density 10, 2,621,440 particles, step size 1, duration 10,000, nematic alignment rate 0.1, angular-memory time 100, preferred angular velocity −0.01, and stationary angular-velocity standard deviation 0.027 for Fig. 5a. The run started from random positions and headings. [Nature article and supplementary information](https://doi.org/10.1038/nature10874)

The browser's **Polar vortices** preset uses the same step, alignment rate, and memory time as that run. It uses Nagai Fig. 2(e)'s polar alignment, density 1, zero mean, and stationary standard deviation 0.06, with a smaller periodic 64 × 64 square and 4,096 particles. It displays the random initial state at step zero. Trails trace the recent motion of a sample of particles. At seed 1, the field around step 500 shows an orange clockwise ring in the lower middle and a teal counterclockwise circulation near the upper-right edge. This compact experiment demonstrates emergent circulation. The full Nature lattice and the statistical phase boundaries require their own reproduction. [Nagai et al., Fig. 2(e)](https://doi.org/10.1103/PhysRevLett.114.168001)
