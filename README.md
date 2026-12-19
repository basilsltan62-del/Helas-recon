# HELLAS RECON

**Land here. Drive there. Here is why.**

NASA Space Apps Challenge 2026 · Challenge: *Interplanetary Survival Guide: Martian Map* · **Team DexLab 2** · Jazan, Saudi Arabia · team 24

| | |
|---|---|
| 🏠 **Project home** (start here: tool, videos and resources) | https://basilsltan62-del.github.io/Helas-recon/ |
| ▶ **Open the tool** | https://basilsltan62-del.github.io/Helas-recon/app/ |
| 🎯 **Guided demo** (the tool's own presentation mode) | https://basilsltan62-del.github.io/Helas-recon/app/?demo=1 |
| 🎬 **Official 30-second video** | https://youtu.be/KCaB7Q8mnkQ |
| 🎥 **Full 5-minute walkthrough** | https://youtu.be/f6loJSur7hI |
| 🎞 **Animated presentation** (14 scenes) | https://basilsltan62-del.github.io/Helas-recon/presentation.html |
| 📄 **7 slides** | [English (PDF)](slides/HELLAS_RECON_7_slides_EN.pdf) · [Arabic (PDF)](slides/HELLAS_RECON_7_slides_AR.pdf) |
| 📘 **User guide** | [English (PDF)](guide/HELLAS_RECON_User_Guide_EN.pdf) · [Arabic (PDF)](guide/HELLAS_RECON_User_Guide_AR.pdf) |
| 📊 **Validation data** | [validation/lander_pressure_check.csv](validation/lander_pressure_check.csv) |

---

## The problem

Hellas Planitia lies about 7 km below the Martian datum: the thickest air and the lowest surface radiation on Mars, which makes it a strong candidate for landing and living. But the evidence is scattered across six instruments, each with its own resolution, coverage and format, and no lander has ever measured pressure or radiation there.

## What the tool does

Three gestures lead to one decision:

1. **Click a point:** pressure, radiation, buried ice, slope, ancient-life index and relay contact time, each with its source, law, check and confidence.
2. **Connect two points:** a rover route over real terrain with time, energy and expected obstacles, plus fastest, least-energy and safest alternatives.
3. **Outline an area:** is it a work zone, and where is the best base inside it?

The **decision sheet** turns every line into green, yellow or red, and gives go, review or no-go. A printable scientific report covers every card. The tool runs in any modern browser, in Arabic and English, on a 2D map and in 3D terrain, with no server.

**Example: Base A** (38.48°S 87.91°E, −5,531 m): air pressure **1,004 Pa** (1.65× the datum; pure liquid water possible from 0 to 7 °C), radiation **198 µGy/day** (6% below Curiosity's site), buried ice within 5 m, slope 1.8°. Verdict: **go, with one item to review** (27 relay minutes in the working day). Route to the science target: **6.3 km, 18 driving sols, 11.6 kWh, 0.9 expected obstacles**; the safest alternative cuts obstacles to 0.7 for 1.6 km and 5 sols more.

## NASA data

| Dataset | Mission · instrument | Used for |
|---|---|---|
| MOLA + HRSC blended elevation, 200 m [1] | Mars Global Surveyor · MOLA (+ ESA Mars Express · HRSC) | elevation, slope, pressure, radiation, routes, 3D |
| THEMIS thermal inertia, 100 m [2] | Mars Odyssey · THEMIS | rocks, sand, rover obstacles, soil |
| CTX global mosaic, 5 m [3] | Mars Reconnaissance Orbiter · CTX | the surface under every layer |
| SWIM buried-ice maps [4] | NASA-funded · neutron, thermal and radar data | buried ice as a resource |
| RAD surface dose [5][6] | Curiosity · RAD | radiation calibration |
| Lander pressure records [8] | Curiosity, InSight, Perseverance, Phoenix, Pathfinder | the check on our pressure model |
| USGS SIM 3292 global geologic map, 1:20M [9] | USGS | geologic units, magnetite indicator |
| Partner data | ESA Mars Express · OMEGA (Ody et al. 2012); OMEGA + CRISM (Carter et al. 2013) | minerals, where covered (about 15% of the area) |

Where no instrument has looked, the map is hatched grey, never coloured by guess. Raw data files are not stored here because of their size; the links are in the references.

## Method

| Law | Formula |
|---|---|
| Pressure from elevation | P = 610 · e^(−h / 11.1 km) |
| Liquid-water window | P ≥ 611.657 Pa (water triple point) |
| Air column (the shield) | σ = P / g |
| Radiation dose | D = D_Gale + κ (P − P_Gale), calibrated on Curiosity's RAD |
| Rover energy | E = m g d (C_rr cos θ + sin θ) / η, routes found with A* |

Every result carries an uncertainty from 2,000 Monte Carlo runs (for example, pressure at Base A: 914–1,093 Pa, 90% range). Tools: Python for data preparation; HTML/JavaScript, OpenLayers and three.js for the tool.

## Checks against real measurements

| Lander | Our model (Pa) | Measured mean (range), Pa | Difference |
|---|---|---|---|
| Curiosity | 915 | 817 (674–934) | +12%, inside the range |
| InSight | 772 | 716 (611–798) | +8%, inside the range |
| Perseverance | 769 | 710 (594–809) | +8%, inside the range |
| Phoenix | 885 | 785 (748–837) | +13%, above the range |
| Pathfinder | 850 | 679 (656–717) | +25%, above the range |

Our simple model reads 8–13% high at four landers and falls inside the full measured range at three. Phoenix and Pathfinder recorded only part of a year (summer). Corrected for this bias (× 0.915, from the three landers with a full year of data), Base A would read about 919 Pa: still above the triple point, with the liquid-water window narrowing from 0–7 °C to about 0–6 °C. **No lander has measured Hellas, so there pressure stays a model.** Also checked: boiling point of water at 1,000 Pa, 7.0 °C vs 6.97 °C in steam tables. The radiation at Gale equals RAD by construction, so it is a calibration, not an independent check.

## Limits

- No direct pressure, radiation or liquid-water measurement in Hellas: all computed.
- Mineral spectra cover only about 15% of the area; magnetite is an indirect indicator; life indices are rankings, not probabilities.
- Terrain at 200 m: small rocks come from statistics. Dust storms are not modelled.

**Next:** finer terrain from CTX and HiRISE stereo around candidate sites, seasonal pressure and dust storms, more regions, crewed-mission planning.

## Repository contents

| Path | Content |
|---|---|
| `index.html` | project home: tool, videos and resources (English, with Arabic) |
| `app/index.html` | Redirect to the DexLab registration and sign-in page |
| `presentation.html` | animated presentation with Arabic/English toggle and the two videos |
| `slides/`, `guide/` | the 7-slide deck and the user guide, English and Arabic (PDF) |
| `validation/` | lander pressure check (CSV) |
| `src/tool/` | source of the tool (JavaScript, CSS) and build script |
| `src/data-prep/` | scripts that read the NASA data and prepare the tool's data |

## Team

**Team DexLab 2** · Jazan, Saudi Arabia · team 24

HELLAS RECON is part of DexLab's ongoing work on lunar and Mars mapping tools.

- **Fatma Ahmed Elsady**: team lead and scientific supervision; design, UX and testing
- **Hadi Harfoush**: video, voice-over and translation; design, UX and testing
- **Lamar Alobaisy**: design, UX and testing

## Use of AI

AI tool used: **Claude (Anthropic)**. It helped write and debug the code and the data-preparation scripts, and helped draft the texts, translations and presentation materials. The team chose the challenge and the questions, made the design decisions, tested the tool across its versions and reviewed its numbers and texts. Every result in the tool is computed from NASA and partner data by the code in this repository. No image here was generated by AI: every picture is drawn by code from NASA and partner data.

## License

Code: MIT (see `LICENSE`). NASA data are in the public domain; images here are derived from NASA and partner data.

## References

1. Fergason, R. L., Hare, T. M., & Laura, J. (2018). HRSC and MOLA Blended Digital Elevation Model at 200 m v2. USGS Astrogeology Science Center. https://astrogeology.usgs.gov/search/map/mars_mgs_mola_mex_hrsc_blended_dem_global_200m
2. Fergason, R. L., Christensen, P. R., & Kieffer, H. H. (2006). High-resolution thermal inertia derived from THEMIS. *JGR Planets*. https://doi.org/10.1029/2006JE002735
3. Dickson, J. L., et al. (2018). A global, blended CTX mosaic of Mars. Caltech Murray Lab. https://murray-lab.caltech.edu/CTX/
4. Morgan, G. A., et al. (2021). Availability of subsurface water-ice resources on Mars (SWIM). *Nature Astronomy*. https://doi.org/10.1038/s41550-020-01290-z
5. Hassler, D. M., et al. (2014). Mars' surface radiation environment measured with the MSL Curiosity rover. *Science*. https://doi.org/10.1126/science.1244797
6. Guo, J., et al. (2018). Dependence of the Martian radiation environment on atmospheric depth. *JGR Planets*. https://arxiv.org/abs/1712.06987
7. NASA. Mars Fact Sheet. https://nssdc.gsfc.nasa.gov/planetary/factsheet/marsfact.html
8. NASA PDS Atmospheres Node. Data Archive for Mars Landers. https://pds-atmospheres.nmsu.edu/data_and_services/atmospheres_data/MARS/mars_lander.html
9. Tanaka, K. L., et al. (2014). Geologic map of Mars. USGS Scientific Investigations Map 3292, scale 1:20,000,000. https://doi.org/10.3133/sim3292
10. OpenLayers (BSD 2-Clause licence), the 2D map. https://openlayers.org
11. three.js (MIT licence), the 3D terrain. https://threejs.org
12. Anthropic. Claude (AI assistant), used as described under "Use of AI". https://www.anthropic.com/claude

---

**بالعربية:** HELLAS RECON خريطة قرار لحوض هيلاس على المريخ، مبنية على بيانات ناسا: الضغط والإشعاع والجليد والميل وطرق العربة، وورقة قرار (انطلق، راجِع، توقّف)، مع المصدر والقانون والتحقق وراء كل رقم. تعمل بالعربية والإنكليزية. فريق DexLab 2 · جازان، المملكة العربية السعودية.

### Usage privacy

The hosted tool sends DexLab an anonymous page-session ID, device category, referral category, demo status, visible time and interaction counts (including map use). The server records the time and approximate country. The usage log does not store raw IP addresses, names, email addresses, clicked coordinates or persistent device identifiers. An initial interaction sends an alert to the project administrator. Reports cover the last 30 days. Global Privacy Control and Do Not Track disable this measurement. Analytics failures do not block access. Downloading and opening the HTML offline does not send analytics.
