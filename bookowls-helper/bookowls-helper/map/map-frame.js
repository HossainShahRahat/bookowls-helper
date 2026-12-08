// Shows a small Google Map for ?q=<address>. Runs inside the extension,
// so Shopify's page rules can't block it.
const params = new URLSearchParams(location.search);
const q = params.get('q') || '';
const z = params.get('z') || '15';
document.getElementById('map').src =
  'https://www.google.com/maps?output=embed&z=' + encodeURIComponent(z) + '&q=' + encodeURIComponent(q);
