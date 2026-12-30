/* Mode 3D (vendeur, par défaut) ou Classique : le choix du visiteur est retenu */
(function () {
  var cl = /classique\.html$/.test(location.pathname), hd = document.querySelector('.hd'); if (!hd) return;
  function mk(extra) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'mode' + extra + (cl ? '' : ' on');
    b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', cl ? 'false' : 'true');
    b.setAttribute('title', cl ? 'Passer en mode 3D' : 'Passer en mode classique');
    b.innerHTML = '<span>3D</span><i aria-hidden="true"></i>';
    b.addEventListener('click', function () {
      try { localStorage.setItem('jbaMode', cl ? '3d' : 'classique'); } catch (e) {}
      document.querySelectorAll('.mode').forEach(function (x) { x.classList.toggle('on'); });
      setTimeout(function () { location.href = cl ? 'index.html' : 'classique.html'; }, 280);
    });
    return b;
  }
  var r = hd.querySelector('nav.r'); if (r) r.insertBefore(mk(''), r.firstChild);
  hd.appendChild(mk(' m'));
  document.querySelectorAll('[data-classique]').forEach(function (a) { a.addEventListener('click', function () { try { localStorage.setItem('jbaMode', 'classique'); } catch (e) {} }); });
})();
