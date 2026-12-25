'use strict';
// Each comparison is independent. The default markup includes the complete fixed path.
for (const article of document.querySelectorAll('article')) {
  const controls = article.querySelector('.switch');
  const [before, after] = controls.querySelectorAll('button');
  function showBefore(original) {
    before.setAttribute('aria-pressed',String(original));
    after.setAttribute('aria-pressed',String(!original));
    article.classList.toggle('original',original);
    for (const step of article.querySelectorAll('.change')) {
      const [fixed, old] = step.children;
      fixed.hidden = original;
      old.hidden = !original;
    }
  }
  before.onclick = () => showBefore(true);
  after.onclick = () => showBefore(false);
  controls.hidden = false;
}
