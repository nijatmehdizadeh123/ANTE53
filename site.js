// Norraph: menu móvel e confirmação de idade. Sem ferramentas de medição nem de publicidade.
{
  document.documentElement.classList.add('js');
  const menu = document.querySelector('.menu'), nav = document.querySelector('nav.main');
  menu?.addEventListener('click', () => menu.setAttribute('aria-expanded', nav.classList.toggle('open')));
  const gate = document.querySelector('.gate'), KEY = 'norraph-18', DAYS = 180;
  let ok = false;
  try { ok = Date.now() - Number(localStorage.getItem(KEY) || 0) < DAYS * 864e5; } catch {}
  gate.hidden = ok;
  gate.querySelector('button').addEventListener('click', () => {
    gate.hidden = true;
    try { localStorage.setItem(KEY, Date.now()); } catch {}
  });
  document.querySelector('#reset-age')?.addEventListener('click', () => {
    try { localStorage.removeItem(KEY); } catch {}
    gate.hidden = false;
    document.querySelector('#reset-msg').textContent = 'A escolha foi apagada deste navegador.';
  });
}
