// The menu bar's drop-downs (Tools, Account): only one open at a time; they close on a click elsewhere, on Escape,
// and after choosing something. With a mouse they also open on hover, like the Services menu on sogilex.com.
// Plain <details>, so they still open and close without this file.
(() => {
  const menus = [...document.querySelectorAll('details.navmenu')];
  const closeAll = (except) => menus.forEach((d) => { if (d !== except) d.open = false; });
  menus.forEach((d) => {
    d.addEventListener('toggle', () => { if (d.open) closeAll(d); });
    d.querySelector('.navmenu-panel').addEventListener('click', (e) => { if (e.target.closest('a, button')) d.open = false; });
  });
  // Mouse and trackpad: open on hover, close shortly after the pointer leaves (the delay forgives small slips).
  // A mouse click on the label keeps it open rather than closing it; keyboard and touch still toggle as before.
  const mouse = window.matchMedia('(hover: hover) and (pointer: fine)');
  menus.forEach((d) => {
    let t;
    d.addEventListener('mouseenter', () => { if (!mouse.matches) return; clearTimeout(t); d.open = true; });
    d.addEventListener('mouseleave', () => { if (!mouse.matches) return; t = setTimeout(() => { d.open = false; }, 200); });
    d.querySelector('summary').addEventListener('click', (e) => { if (mouse.matches && e.detail > 0 && d.open) e.preventDefault(); });
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('details.navmenu')) closeAll(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const open = menus.find((d) => d.open);
    if (open) { open.open = false; open.querySelector('summary').focus(); }
  });
})();
