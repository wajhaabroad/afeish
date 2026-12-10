/* page behaviour: nothing here is required to read the page */
(function () {
  /* youtube facade — the iframe only exists after a deliberate click */
  document.querySelectorAll('.embed[data-vid]').forEach(function (box) {
    function load() {
      var f = document.createElement('iframe');
      f.src = 'https://www.youtube-nocookie.com/embed/' + box.getAttribute('data-vid') + '?autoplay=1&rel=0';
      f.title = 'المشغل الرسمي';
      f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
      f.allowFullscreen = true;
      box.innerHTML = '';
      box.appendChild(f);
      box.style.cursor = 'default';
    }
    box.addEventListener('click', load);
    box.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); load(); }
    });
  });

  /* hero: only ask for the renderer on capable devices */
  if (document.documentElement.dataset.hero === 'gl' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var s = document.createElement('script');
    s.src = 'hero.js';
    s.defer = true;
    document.head.appendChild(s);
  }
})();
