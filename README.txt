USpeed Wholesale static site

Deploy
  Drag this whole folder onto Netlify (app.netlify.com/drop). There is no build step.

Files
  index.html        page structure and text
  css/styles.css    all styles
  js/data.js        all product data (the only file to edit when stock changes)
  js/app.js         search, filters, charts, quote list
  img/              warehouse photos, named by item number
  downloads/        price list (xlsx) and highlights (pdf)

Updating stock
  Open js/data.js. Each line under "items" is one SKU:
    now     units in the warehouse today
    soon    units arriving within 2 weeks
    retail  market retail price per unit, or null to show "Market price on request"
    photo   "img/<file>.jpg", or "" to show the placeholder card
  Lines that share exactly the same "name" are shown as one product card with a
  thumbnail per color or style. Give two lines different names to split them.
  The banner at the top is a lookbook of the 8 photographed products with the most
  units. It builds itself from the item lines; nothing to edit by hand.
  Larger photos: replace a file in img/ with a bigger one of the same name. The
  product view shows photos up to 380 pixels tall.
  The headline numbers come from "meta.totals". Charts, category counts and the
  rotating banner are worked out from the item lines automatically.

Replacing the downloads
  Keep the same file names in downloads/, or change the two links in index.html.
