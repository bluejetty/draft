// THE LENS -- how wide the camera sees (jb, 29 Nov 2026: "can we add on the
// sidebar the ability to change the camera lens wideness" ... "can you make
// it a slider").
//
// One slider on the left bar, WIDE at the left end and TELE at the right,
// like the zoom ring on a camera. It changes the camera's field of view
// (degrees seen top to bottom) and nothing else: the eye stays where it is,
// so a WIDE lens takes in more of the room and bends the edges, a TELE lens
// takes in less and flattens the house, like a long lens from far off.
//
// Turning the house round and WALK keep a lens each (state.lens.orbit and
// state.lens.walk in viewer.js): walking indoors wants a wide one, and the
// slider shows and changes whichever one is in use. NORMAL puts the one in
// use back to the lens the viewer always had (40 degrees round the house,
// 65 walking). Both painters read camera.fov, so PLAIN and WEBGL agree, and
// TAKE PHOTO pictures the camera as it is, lens and all. FIT pulls the
// camera in or out so the house fills the window at any lens (viewer.js).
//
// The angle beside the slider is a box (jb, 3 Dec 2026: "can we have a box
// for the text that show current LENS angles and they can change it with
// text manually"): it shows the lens in use and takes a typed angle on Enter
// or on leaving the box, kept to 15-100. Anything that is not a number puts
// the current angle back; Esc does too.
(function () {
  'use strict';
  if (window.DraftViewerLens) return;

  const MIN = 15, MAX = 100;            // degrees: TELE end, WIDE end
  const NORMAL = { orbit: 40, walk: 65 };
  const $ = id => document.getElementById(id);
  const V = () => window.DraftViewer;

  const mode = () => (document.body.dataset.walking === '1' ? 'walk' : 'orbit');
  const clamp = d => Math.max(MIN, Math.min(MAX, Math.round(d)));

  // The slider runs WIDE (left) to TELE (right): its value is minus the degrees.
  function show() {
    const v = V(), slider = $('lens');
    if (!v || !slider) return;
    const m = mode(), deg = v.state.lens[m], normal = NORMAL[m];
    slider.value = String(-deg);
    const word = Math.abs(deg - normal) <= 2 ? 'NORMAL' : deg > normal ? 'WIDE' : 'TELE';
    $('lens-deg').value = String(deg);
    $('lens-word').textContent = word;
    $('lens-normal').classList.toggle('lit', deg === normal);
    slider.title = m === 'walk' ? 'The walking lens: slide left for wider, right for closer' : 'The camera lens: slide left for wider, right for closer';
  }

  function set(deg) {
    const v = V();
    if (!v) return;
    const m = mode();
    v.state.lens[m] = clamp(deg);
    if (v.state.camera) { v.state.camera = { ...v.state.camera, fov: v.state.lens[m] }; v.redraw(); }
    show();
  }

  // Walking starts or stops: the slider swaps to that lens, and the camera
  // handed back after WALK wears the round-the-house lens as it is now.
  function onWalking() {
    const v = V();
    if (v && v.state.camera && mode() === 'orbit' && v.state.camera.fov !== v.state.lens.orbit) {
      v.state.camera = { ...v.state.camera, fov: v.state.lens.orbit };
      v.redraw();
    }
    show();
  }

  function boot() {
    const slider = $('lens');
    if (!slider || !V()) return;
    slider.min = String(-MAX); slider.max = String(-MIN); slider.step = '1';
    slider.addEventListener('input', () => set(-Number(slider.value)));
    $('lens-normal').addEventListener('click', () => set(NORMAL[mode()]));
    // The typed angle: Enter or leaving the box sets it; a blank or a word
    // puts the lens in use back in the box.
    const box = $('lens-deg');
    box.min = String(MIN); box.max = String(MAX);
    const typed = () => {
      const d = parseFloat(box.value);
      if (Number.isFinite(d)) set(d); else show();
    };
    box.addEventListener('change', typed);
    box.addEventListener('keydown', e => {
      // The view's own keys (W/A/S/D, arrows, F, Esc) are not for this box.
      e.stopPropagation();
      if (e.key === 'Enter') { typed(); box.select(); e.preventDefault(); }
      else if (e.key === 'Escape') { show(); box.blur(); e.preventDefault(); }
    });
    box.addEventListener('focus', () => box.select());
    new MutationObserver(onWalking).observe(document.body, { attributes: true, attributeFilter: ['data-walking'] });
    show();
  }

  window.DraftViewerLens = Object.freeze({ set, show, MIN, MAX, NORMAL });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
