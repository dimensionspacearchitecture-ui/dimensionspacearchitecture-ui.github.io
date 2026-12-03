// Before/after slider: drag (mouse or touch) or use the arrow keys.
(function () {
  document.querySelectorAll('.compare').forEach(function (box) {
    var range = box.querySelector('.compare-range');
    var dragging = false;
    function set(v) {
      v = Math.max(0, Math.min(100, v));
      box.style.setProperty('--pos', v + '%');
      range.value = Math.round(v);
    }
    function fromPointer(e) {
      var r = box.getBoundingClientRect();
      set(((e.clientX - r.left) / r.width) * 100);
    }
    range.addEventListener('input', function () { set(+range.value); });
    box.addEventListener('pointerdown', function (e) {
      dragging = true;
      box.setPointerCapture(e.pointerId);
      fromPointer(e);
    });
    box.addEventListener('pointermove', function (e) { if (dragging) fromPointer(e); });
    box.addEventListener('pointerup', function () { dragging = false; });
    box.addEventListener('pointercancel', function () { dragging = false; });
  });
})();
