(function () {
  const nodes = document.querySelectorAll('.chip-node');
  const tabs = document.querySelectorAll('.edu-tab-btn');
  const panels = document.querySelectorAll('.edu-panel');
  function selectEngine(engine) {
    nodes.forEach(n => {
      const active = n.dataset.chip === engine;
      n.classList.toggle('active', active);
      n.setAttribute('aria-pressed', String(active));
    });
    tabs.forEach(t => {
      const active = t.dataset.tab === engine;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    panels.forEach(p => p.classList.toggle('active', p.dataset.panel === engine));
  }
  nodes.forEach(n => n.addEventListener('click', () => selectEngine(n.dataset.chip)));
  tabs.forEach(t => t.addEventListener('click', () => selectEngine(t.dataset.tab)));
})();
