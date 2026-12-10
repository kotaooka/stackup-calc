<div align="center">

<img src="docs/icons/icon-512.png" width="112" alt="">

<h1>Tolerance Stack-up Calculator (stackup-calc)</h1>

<p><b>A web tool that calculates tolerance stack-ups.</b><br>
It evaluates a dimension chain by worst case, statistical (RSS), modified RSS, and Monte Carlo methods, for 1D stacks with sensitivities and geometric tolerances and for 2D vector loops.</p>

<p>
<a href="https://kotaooka.github.io/stackup-calc/en/"><b>Open the web app</b></a> ·
<a href="https://kotaooka.github.io/qc-workbench/en/"><b>QC Workbench</b></a> ·
<a href="#features"><b>Features</b></a> ·
<a href="#verification"><b>Verification</b></a> ·
<a href="README.md" lang="ja"><b>日本語</b></a>
</p>

<p>
<a href="https://github.com/kotaooka/stackup-calc/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/kotaooka/stackup-calc/test.yml?branch=main&style=flat&label=tests" alt="tests"></a>
<img src="https://img.shields.io/badge/PWA-offline-1d5c96?style=flat" alt="PWA offline">
<a href="LICENSE"><img src="https://img.shields.io/github/license/kotaooka/stackup-calc?style=flat&color=1d5c96" alt="License"></a>
</p>

<p>
<img src="docs/screenshots/en-overview.png" width="800" alt="The whole screen in 1D mode with the example loaded">
</p>

</div>

- No installation needed: open it in your browser.
- **Your data and files never leave this device.** All calculations run in your browser.
- The fonts (BIZ UDPGothic, IBM Plex Mono) are loaded from Google Fonts, so opening the page connects to Google's servers.
- Your inputs are saved in this browser and restored the next time you open it.
- Once opened, it **works offline**. You can also add it to your phone or PC as an app.

## Features

- Calculates worst case, statistical (RSS), modified RSS, and Monte Carlo **at the same time**, and gives a verdict against the specification limits (Pass / Marginal / Fail)
- Handles profile tolerances, position (with the Ⓜ bonus tolerance), and assembly float as contributors, not only dimensions
- Supports 2D vector loops (two directions: gap and step)
- Checks the position tolerance of holes in two parts that a bolt or pin passes through, with a 3D view and a top view (whether it fits in the worst case, and the allowed position tolerance)
- Shows on one screen which items matter (contribution) and how far tolerances can be tightened or loosened (tolerance allocation)

### How to use (1D)

When you first open it, an example is loaded (the gap left when parts A and B and a spacer are placed in a housing). Trying it out is the quickest way to start.

#### 1. Enter the contributors

In "Contributors", enter one dimension per row that determines the gap.

| Field | What to enter |
|---|---|
| Type | Dimension / Profile, etc. / Position / Assembly float |
| Coef. | `1` for a dimension that **increases** the gap, `-1` for one that **decreases** it. Enter a lever ratio, if any (sensitivity) |
| Distribution | Normal (±3σ), uniform, triangular, from Cpk (a mean shift can be entered), measured (mean, σ) |
| Nominal and deviations | The values on the drawing. They do not have to be symmetric |

Add rows with buttons such as `+ Dimension` and `+ Profile, etc.`. Enter the LSL and USL of the gap in "Specification limits (optional)" to get a verdict. Results update as soon as you change an input (only Monte Carlo runs in a separate thread after you stop typing).

#### 2. Read the results and the verdict

"Results" lists the range from each method, the output Cpk, and the out-of-spec rate. The box at the bottom is the verdict.

| Verdict | Meaning |
|---|---|
| Pass | Assuming all parts are within tolerance, the worst case is within the limits |
| Marginal | The worst case is out of the limits, but the statistical range (0.135 % to 99.865 % from Monte Carlo, or ±3σ without it) is within the limits |
| Fail | Out of the limits even statistically |

If an item with a measured distribution has a mean ±3σ beyond its tolerance zone, or an item has a Cpk below 1, the assumption that all parts are within tolerance fails, so no pass verdict is given on the worst case.

#### 3. Check and edit in the stack-up block diagram

![Stack-up block diagram](docs/screenshots/en-block.png)

The upper row increases the gap and the lower row decreases it; the difference is the green "Gap" at the right. The lower half shows how each tolerance adds up in the worst case (breakdown), with the worst-case, statistical, and Monte Carlo ranges next to the limit lines.

- Drag a chip at the top (such as `+ Dimension (increases)`) onto the diagram to add a part
- Drag a block sideways to reorder it; moving it to the other row flips the sign of its coefficient
- Drag the ○ at the right end of a block to change the nominal, the end of a breakdown row to change the tolerance, and the green lines to change the limits

#### 4. See the distribution against the limits

![Output distribution and limits](docs/screenshots/en-dist.png)

The Monte Carlo histogram and the normal approximation curve are drawn with the limit lines (green). Drag the limit lines sideways to move them.

#### 5. Find the items that matter (contribution)

![Contribution](docs/screenshots/en-contrib.png)

Blue is statistical (share of variance) and gray is worst case (share of |coef.| × half tolerance width). In this example, "Fastener float" takes about 60 % of the variance, so that is where to act. Drag a row sideways to change that item's tolerance width (the center of the tolerance zone stays the same).

#### 6. Allocate the required tolerances

![Tolerance allocation](docs/screenshots/en-alloc.png)

It gives the tolerances needed to meet a target (output Cpk ≥ a given value, or worst case within the limits) in two ways.

- **Option A**: the factor when all items are scaled by the same factor
- **Option B**: the required tolerance of each item when only that item changes (most effective first)

`Apply this option` / `Apply` writes the result back to the inputs. If the mean is off the center of the limits, the offset is shown too.

#### 7. Compare before and after

![Case comparison](docs/screenshots/en-cases.png)

Enter a case name and press `Save current inputs` to keep the inputs and results at that point in the list. Change the inputs and save again to see the results side by side. The example above compares tightening the hole and shaft tolerances of "Fastener float": Cpk goes from 1.42 to 1.53. `Load` brings back saved inputs.

### How to use (2D vector loop)

Switch to "2D vector loop" with the tab at the top.

![Vector diagram](docs/screenshots/en-vecfig.png)

1. In "Vectors", enter the length (mm) and angle (°) of each vector in order to close the loop. The angle is measured "From x-axis" or "From previous" vector. Set deviations and a distribution for each length and angle
2. Enter the target point and the measurement direction in "Output settings" to evaluate the offset of the end point from the target point in **two directions (gap and step)**. Sensitivities are found automatically by numerical differentiation
3. Drag the ○ at the tip of a vector in the vector diagram to change its length and angle directly. The box at the right is a close-up of the target point

Results, distributions, contribution, allocation, and case comparison work the same way as in 1D (with two outputs).

### How to use (holes and bolt)

Switch to "Holes and bolt (position)" with the tab at the top. It checks whether one bolt or pin still passes through the holes in plates A and B when the holes are offset within their position tolerances.

![Holes and bolt results](docs/screenshots/en-holes.png)

1. Choose the "Fastener type". **Floating**: clearance holes in both plates (bolt and nut). **Fixed**: plate B has a tapped or press-fit hole (plate B locates the bolt)
2. Enter the nominal size, deviations, position φ and Ⓜ of each hole, and the nominal size and deviations of the bolt. Plate thickness is used only in the figure
3. "Results" shows the margin in the worst case (holes at their smallest size, the bolt at its largest, and the two hole centers at opposite edges of their tolerance zones) and the allowed position tolerance (total, split equally, and one hole when the other is kept)

![3D view](docs/screenshots/en-holes3d.png)

The 3D view draws the two plates, the holes and the bolt as translucent shapes. Drag or use the arrow keys to rotate. Clear "Separate the plates" to show the plates stacked.

![Top view](docs/screenshots/en-holestop.png)

The top view shows the position tolerance zones (dashed circles), the largest zones with Ⓜ (dotted), and the outlines of the holes and the bolt.

- Drag the A and B points to move the hole centers (they cannot leave the tolerance zones). Use the sliders below to change the actual sizes of the holes and the bolt
- When a hole is made larger, the Ⓜ bonus enlarges its tolerance zone, but the clearance grows by the same amount, so the worst-case margin does not change. Moving the sliders shows this
- The offsets are small at true scale, so the magnification (×1, ×5, ×10) enlarges only the offsets and clearances. Whether the bolt fits or interferes looks the same at any magnification
- `Back to the worst case` returns to the worst arrangement

### Other functions

| Function | How |
|---|---|
| Undo / redo | Buttons at the top, or Ctrl+Z / Ctrl+Y |
| Share URL | Compresses the inputs into the URL after `#`. Anyone who opens the URL sees the same inputs (nothing is sent to a server) |
| Print report | Prints a report layout. Choose "Save as PDF" in the browser's print dialog to get a PDF |
| Export / import JSON | Saves the inputs to a file and restores them |
| Automatic saving | The inputs and the case list are saved in this browser automatically |
| Offline and as an app | Once opened, it works without a connection. On a phone use "Add to Home Screen"; in Chrome or Edge on a PC use "Install" in the address bar |
| Monte Carlo runs | Choose 10000 to 1000000 in "Calculation settings". The random seed is fixed, so the same inputs give the same results |

## Calculation definitions

| Method | Definition |
|---|---|
| Worst case | Σ \|coef.\| × half tolerance width |
| Statistical (±3σ) | ±3σ of the root sum square of each item's σ, found from its distribution and multiplied by its sensitivity. Equal to conventional RSS when all items are normal (±3σ) |
| Modified RSS | Conventional RSS multiplied by 1.5 (Bender) |
| Monte Carlo | Each item is sampled from its distribution, the output is calculated, and the 0.135 % and 99.865 % points give the range |

Calculation in the "Holes and bolt" tab (as diameters; H is the smallest hole size, F the largest bolt size, T the position φ):

| Fastener type | Margin | Idea |
|---|---|---|
| Floating | (H<sub>A</sub> + H<sub>B</sub> − 2F) − (T<sub>A</sub> + T<sub>B</sub>) | The sum of the clearances of both holes absorbs both position tolerances. With equal holes, the same as the ASME Y14.5 Appendix B floating fastener formula T = H − F (per plate) |
| Fixed | (H<sub>A</sub> − F) − (T<sub>A</sub> + T<sub>B</sub>) | Only the clearance of hole A absorbs both position tolerances. The same as the fixed fastener formula T<sub>1</sub> + T<sub>2</sub> = H − F |

In both forms, when the smallest diameter of a hole the bolt passes through (holes A and B for floating, hole A for fixed) is smaller than the largest bolt diameter, the bolt does not fit even with zero position tolerance, so the result is "does not fit" and the allowed position tolerances are shown as "Not possible".

## Notes on use

- The statistical results (RSS, modified RSS, Monte Carlo) assume that **items vary independently**. If some items vary together, such as parts made with the same mold or process, the actual range is wider than the statistical value. In that case, look at the worst case
- Items with a normal distribution are calculated with the tolerance taken as ±3σ. For an item whose process is worse than that (Cpk below 1), enter the measured mean and σ
- The "Pass" verdict assumes that all parts are within tolerance. If an item has a Cpk below 1, or a measured mean ±3σ beyond its tolerance zone, no pass verdict is given on the worst case and the item is shown on screen
- The 2D vector loop uses a linear approximation with sensitivities. When angle tolerances are large and the shape changes a lot, the approximation has errors. Compare with the Monte Carlo result
- "Holes and bolt" gives the worst case assuming the hole and bolt axes are perpendicular to the plates. Axis tilt (perpendicularity), the projected tolerance zone Ⓟ and thread play are not included. With a thick plate B in a fixed fastener, or a large perpendicularity of the tapped hole, the bolt is harder to fit in practice

## Verification

GitHub Actions runs two kinds of tests on every push.

- **Independent check** (`tests/verify.py`): the examples are calculated with the engine and compared with a separate Python implementation of the same method. The worst case is checked against all combinations, and the verdicts and allocated tolerances are checked to lie on the boundary of the target
- **Comparison with examples whose answers are known exactly** (`tests/analytic.js`): each method is checked on examples where the probability of the sum of distributions can be found by formula

| Example | How the answer is found | What is checked |
|---|---|---|
| Sum of 4 normal dimensions, with limits at mean ±3σ, ±4σ, ±5σ | The sum is also normal. The out-of-spec rate is the tail probability of the standard normal distribution (2699.796 ppm, 63.342 ppm, 0.573 ppm); the output Cpk is 1.00, 1.33, 1.67 | Half widths of worst case, RSS, and modified RSS; σ; output Cpk; out-of-spec rates from the normal approximation and Monte Carlo |
| Sum of 2, 3, 4, and 6 uniform dimensions | Cumulative distribution function of the Irwin–Hall distribution (exact polynomials) | σ, Monte Carlo out-of-spec rate |
| One triangular dimension | Tail probability (h − a)² / h² | σ, Monte Carlo out-of-spec rate |
| One dimension with a given Cpk and mean shift | With the tolerance as the limits, the output Cpk returns to the given Cpk | σ, output Cpk |

- The Monte Carlo out-of-spec rate (400000 runs) passes if its difference from the exact answer is within 5 times the standard error of the binomial distribution. The random seed is fixed, so the results are the same every time
- The out-of-spec rate from the normal approximation is compared within ±0.3 ppm, allowing for the approximation of the cumulative distribution function in the engine (error 1.5×10⁻⁷ or less)
- The tests are confirmed to catch errors: widening the triangular sampling by 2 % makes them fail

For the "Holes and bolt" tab, `tests/verify.py` checks three things.

- **Published examples**: floating (H = 0.28, F = 0.25 → position 0.03 per plate) and fixed (H = 0.28, F = 0.255 → total 0.025). The source is the examples in a public GD&T study guide (OpenExamPrep, ASME GDTP study guide)
- **Exhaustive geometry**: for 16 random examples (floating and fixed) and 3 examples where a hole's smallest diameter is smaller than the bolt's largest diameter, the hole and bolt sizes are set to their smallest and largest, the two hole centers are placed in 8 directions each on the circle of their tolerance zones, and a search in the plane checks whether there is a position where the bolt fits. All arrangements fit only when the engine's margin is 0 or more, and moving the position tolerance of hole A by ±0.002 from "current value + margin" switches between fit and no fit. This also covers the effect of Ⓜ
- **State shown in the figures**: for 133 states, the fit verdict agrees with the same search, and the bolt drawn in the figures lies within the clearance of both holes
- The tests are confirmed to catch errors: adding 0.01 to the floating formula makes 11 checks fail

The English page (`docs/en/`) is checked by `tests/i18n.py` (every text has a translation and no Japanese is left) and by `tools/check-en.js`, which enters the same inputs in the Japanese and English pages and confirms the numbers match.

## For developers

File layout, tests, and publishing steps are in [docs/development.md](docs/development.md) (in Japanese).

## License

[MIT License](LICENSE)
