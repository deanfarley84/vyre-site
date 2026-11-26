// Sends visitors who have not filled in the access form back to it. A soft gate: it keeps the demo behind the
// form for normal visitors, it is not security (the demo holds only fictional data).
(function () {
  var ok = false;
  try { ok = !!localStorage.getItem('adelante_demo_access'); } catch (e) { ok = true; }
  if (!ok) location.replace('../?demo=1#demo-access');
})();
