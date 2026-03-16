(function () {
  var el = document.getElementById('versiculo-biblico');
  if (!el) return;
  var url = el.getAttribute('data-json-url') || '/data/salmos.json';
  fetch(url)
    .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
    .then(function (salmos) {
      if (!Array.isArray(salmos) || salmos.length === 0) return;
      var salmo = salmos[Math.floor(Math.random() * salmos.length)];
      var versiculos = salmo.versiculos;
      if (!versiculos || versiculos.length === 0) return;
      var v = versiculos[Math.floor(Math.random() * versiculos.length)];
      var texto = v.texto || '';
      var ref = 'Salmo ' + salmo.salmo + ':' + v.numero;
      el.textContent = '"' + texto + '" — ' + ref;
    })
    .catch(function () {});
})();
