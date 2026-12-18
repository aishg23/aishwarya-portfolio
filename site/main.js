const wave = document.querySelector('.waves');
for (let i = 0; i < 40; i++) {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  const t = i / 39;
  path.setAttribute('d', `M0 ${330 + 60*t} C120 ${360-420*t} 170 ${90+540*t} 400 270 S600 ${-60+460*t} 800 ${120+35*t}`);
  wave.append(path);
}

const nav = document.querySelector('nav');
const toggle = document.querySelector('.toggle');
function menu(open) {
  nav.classList.toggle('open', open);
  toggle.setAttribute('aria-expanded', String(open));
}
toggle.addEventListener('click', () => menu(!nav.classList.contains('open')));
document.addEventListener('click', e => {
  if (!toggle.contains(e.target)) menu(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && nav.classList.contains('open')) {
    menu(false);
    toggle.focus();
  }
});
document.addEventListener('focusin', e => {
  if (!nav.contains(e.target) && !toggle.contains(e.target)) menu(false);
});

const links = [...nav.querySelectorAll('a')];
const sections = links.map(link => document.querySelector(link.hash));
function highlight() {
  const index = sections.findLastIndex(section => section.getBoundingClientRect().top <= innerHeight * .32);
  links.forEach((link, i) => {
    if (i === index) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}
window.addEventListener('scroll', highlight, {passive: true});
window.addEventListener('resize', highlight);
highlight();
