# dopawmine.com

Home, support, privacy policy and terms of use for Dopawmine: ADHD Fitness Pet, served with GitHub Pages at https://dopawmine.com.

## Pages

- `index.html`: home page with support and contact details (the App Store Support URL)
- `privacy.html`: Privacy Policy, live at https://dopawmine.com/privacy
- `terms.html`: Terms of Use, live at https://dopawmine.com/terms
- `dopawmine/privacy.html`, `dopawmine/terms.html`: redirects from the old addresses, kept so older links still work
- `CNAME`: tells GitHub Pages to serve the site at dopawmine.com
- `google3ceda9b01cf3cd01.html`: Google Search Console ownership check. Keep it

## Parts

- `css/site.css` styles the home page, `css/legal.css` the Terms and Privacy pages
- `src/site.js` runs the page (coins, walk, wardrobe, places), `src/world.js` runs the live 3D pets
- `js/` is built from `src/`. Never edit it by hand
- `models/` holds the pets, outfits and bowls, `images/` the Blender art, `images/pets/` the still pets shown where 3D is not available
- `fonts/` holds Fredoka, served from this site and cut down to the letters the pages use. A new symbol in a heading may need a new cut

## Changing things

    npm install
    npm run serve    # http://localhost:8790
    npm run build    # after any change in src/, then commit js/ too

GitHub Pages serves the files as they are, so a push to `main` is live in about a minute.

No cookies, analytics, trackers or files from other sites. The footer promises that.
