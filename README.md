# Loom — GitHub Pages site

This is the `pages` branch. It only contains Loom's static site (not the language implementation itself). Every page exists in Chinese and English; the language switcher is the `English` / `中文` link in the top navigation.

| File | Content |
| --- | --- |
| `index.html` / `index.en.html` | Product page: features, language tour, showcase, example list |
| `manual.html` / `manual.en.html` | Getting-started manual: installation, CLI/REPL, language tour, modules, toolchain, project layout, FAQ |
| `playground.html` / `playground.en.html` + `dist/loom.bundle.js` | Browser playground (13 embedded examples) |
| `style.css` | Site styles (zero dependencies, dark theme, responsive) |
| `assets/` | Icons and showcase images (raytrace.png, nbody.svg, sort.svg, primes.svg) |

The site content corresponds to **v2.109.0** on the `master` branch.

## Updating the site

Copy the latest artifacts from `master` to this branch, then commit and push:

```powershell
git checkout pages
Copy-Item ..\dunno\playground.html,..\dunno\playground.en.html .
Copy-Item ..\dunno\dist\loom.bundle.js dist\
Copy-Item ..\dunno\artifacts\raytrace.png,..\dunno\artifacts\nbody.svg,..\dunno\artifacts\sort.svg,..\dunno\artifacts\primes.svg assets\
git add -A
git commit -m "site: refresh from master"
git push origin pages
```

GitHub Pages is configured to serve the root of the `pages` branch (`/`).