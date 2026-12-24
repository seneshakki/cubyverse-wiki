/* CubyVerse Wiki — tek küçük betik: arama, adres kopyalama, mobil menü, içindekiler vurgusu.
   Arama verisi assets/js/arama-veri.js içinde (build.py üretir; dosyadan açınca da çalışsın diye JSON değil JS). */
(function () {
  "use strict";

  // ---------- Türkçe duyarsız normalleştirme
  var TR = { "ı": "i", "İ": "i", "ş": "s", "Ş": "s", "ğ": "g", "Ğ": "g", "ü": "u", "Ü": "u", "ö": "o", "Ö": "o",
    "ç": "c", "Ç": "c", "â": "a", "Â": "a", "î": "i", "û": "u" };
  function norm(s) {
    return (s || "").replace(/[ıİşŞğĞüÜöÖçÇâÂîû]/g, function (c) { return TR[c]; }).toLowerCase();
  }
  function kacis(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }

  // ---------- arama
  // Dizin (bütün sayfaların tam metni) sayfayla birlikte inmez: arama kutusuna ilk dokunuşta yüklenir.
  // Kayıt: u adres, t başlık, g grup, k özet, i ikon, b bölümler [[başlık, çapa, metin], ...], tur sayfa|esya.
  var VERI = null, VERI_YOL = document.currentScript && document.currentScript.getAttribute("data-arama"), bekleyen = [];
  function hazirla(liste) {
    return (liste || []).map(function (d) {
      d._t = norm(d.t); d._k = norm(d.k);
      d._b = (d.b || []).map(function (b) { return [norm(b[0]), norm(b[2])]; });
      return d;
    });
  }
  function yukle(sonra) {
    if (VERI) { if (sonra) sonra(); return; }
    if (sonra) bekleyen = [sonra];
    if (yukle.basladi || !VERI_YOL) return;
    yukle.basladi = true;
    var s = document.createElement("script");
    s.src = VERI_YOL;
    s.onload = function () {
      VERI = hazirla(window.ARAMA_VERI);
      bekleyen.forEach(function (f) { f(); });
      bekleyen = [];
    };
    s.onerror = function () { yukle.basladi = false; };
    document.head.appendChild(s);
  }

  // kelime metinde geçiyorsa puan verir: söz başındaki eşleşme ("yasak" → "Yasaklar") ortadakinden iyi
  function gecer(metin, k, puan) {
    var i = metin.indexOf(k);
    if (i < 0) return 0;
    for (var j = i; j >= 0; j = metin.indexOf(k, j + 1)) {
      if (j === 0 || !/[a-z0-9]/.test(metin.charAt(j - 1)) || !/[a-z0-9]/.test(k.charAt(0))) return puan;
    }
    return puan * 0.6;
  }
  function sayisi(metin, k) { return metin.split(k).length - 1; }

  // {p: puan, n: en iyi bölümün sırası (-1: sayfanın kendisi)} ya da null
  function puanla(d, kelimeler) {
    var p = 0, bolum = d._b.map(function () { return 0; });
    for (var i = 0; i < kelimeler.length; i++) {
      var k = kelimeler[i], baslikta = 0, kp = 0, adet = 0;
      if (d._t === k) baslikta = 120;
      else if (d._t.indexOf(k) === 0) baslikta = 80;
      else baslikta = gecer(d._t, k, 55);
      kp = Math.max(baslikta, gecer(d._k, k, 22));
      for (var j = 0; j < d._b.length; j++) {
        var hp = gecer(d._b[j][0], k, 34), xp = gecer(d._b[j][1], k, 10), n = xp ? sayisi(d._b[j][1], k) : 0;
        if (hp || xp) bolum[j] += 100 + hp + xp + Math.min(n, 6); // önce en çok kelimeyi taşıyan bölüm
        kp = Math.max(kp, hp, xp);
        adet += n;
      }
      if (!kp) return null;
      p += kp + Math.min(adet, 8);
    }
    var en = -1;
    for (j = 0; j < bolum.length; j++) if (bolum[j] && (en < 0 || bolum[j] > bolum[en])) en = j;
    // birkaç kelime aynı bölümde geçiyorsa o sayfa öne çıkar
    if (kelimeler.length > 1 && en >= 0 && bolum[en] >= 100 * kelimeler.length) p += 25;
    // aranan söz başlığın kendisiyse sayfanın başına git
    if (kelimeler.every(function (x) { return d._t.indexOf(x) >= 0; })) en = d.tur === "esya" ? 0 : -1;
    return { p: d.tur === "esya" ? p - 4 : p, n: en };
  }

  function vurgula(metin, kelimeler) {
    var s = kacis(metin), n = norm(metin);
    // normleştirilmiş metinde konumları bul, aynı konumları özgün metinde işaretle (uzunluk korunur)
    var araliklar = [];
    kelimeler.forEach(function (k) {
      var i = n.indexOf(k);
      if (i >= 0) araliklar.push([i, i + k.length]);
    });
    if (!araliklar.length) return s;
    araliklar.sort(function (a, b) { return a[0] - b[0]; });
    var out = "", son = 0;
    araliklar.forEach(function (a) {
      if (a[0] < son) return;
      out += kacis(metin.slice(son, a[0])) + "<mark>" + kacis(metin.slice(a[0], a[1])) + "</mark>";
      son = a[1];
    });
    return out + kacis(metin.slice(son));
  }

  function parca(d, n, kelimeler) {
    // eşleşen bölüme bağlantı ve o bölümden kısa bir kesit
    var b = n >= 0 && d.b[n];
    if (!b) return { u: d.u, s: d.k || "" };
    var u = b[1] ? d.u + "#" + b[1] : d.u, bas = b[0] && d.tur !== "esya" ? "§ " + b[0] : "";
    var metin = b[2], nm = d._b[n][1], j = -1;
    kelimeler.forEach(function (k) { if (j < 0) j = nm.indexOf(k); });
    if (j < 0) return { u: u, s: bas };
    var s = Math.max(0, j - 40), e = Math.min(metin.length, j + 80);
    while (s > 0 && metin.charAt(s - 1) !== " ") s--;
    return { u: u, s: (bas ? bas + ": " : "") + (s > 0 ? "…" : "") + metin.slice(s, e) + (e < metin.length ? "…" : "") };
  }

  function kur(kutu) {
    var input = kutu.querySelector("input"), liste = kutu.querySelector(".arama-sonuc"), secili = -1;
    function kapat() { liste.classList.remove("acik"); secili = -1; }
    function ciz() {
      var q = norm(input.value.trim());
      if (q.length < 2) { kapat(); return; }
      if (!VERI) {
        liste.innerHTML = '<div class="bos">Aranıyor…</div>';
        liste.classList.add("acik");
        yukle(ciz);
        return;
      }
      var kelimeler = q.split(/\s+/).filter(Boolean);
      var sonuc = VERI.map(function (d) { return [puanla(d, kelimeler), d]; })
        .filter(function (a) { return a[0]; })
        .sort(function (a, b) { return b[0].p - a[0].p; })
        .slice(0, 9);
      if (!sonuc.length) {
        liste.innerHTML = '<div class="bos">Sonuç yok. Başka bir kelime dene (ör. “yakıt”, “ilmenit”).</div>';
      } else {
        liste.innerHTML = sonuc.map(function (a) {
          var d = a[1], p = parca(d, a[0].n, kelimeler);
          return '<a href="' + kacis(p.u) + '">' + (d.i ? '<img src="' + kacis(d.i) + '" alt="">' : "") +
            "<span><b>" + vurgula(d.t, kelimeler) + '</b><small>' + kacis(d.g || "") +
            (p.s ? " · " + vurgula(p.s, kelimeler) : "") + "</small></span></a>";
        }).join("");
      }
      liste.classList.add("acik");
      secili = -1;
    }
    function sec(yon) {
      var a = liste.querySelectorAll("a");
      if (!a.length) return;
      if (secili >= 0) a[secili].classList.remove("secili");
      secili = (secili + yon + a.length) % a.length;
      a[secili].classList.add("secili");
      a[secili].scrollIntoView({ block: "nearest" });
    }
    input.addEventListener("input", ciz);
    input.addEventListener("focus", function () { yukle(); ciz(); });
    kutu.addEventListener("pointerenter", function () { yukle(); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); sec(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); sec(-1); }
      else if (e.key === "Enter") {
        var a = liste.querySelectorAll("a");
        var hedef = a[secili >= 0 ? secili : 0];
        if (hedef) { e.preventDefault(); location.href = hedef.getAttribute("href"); }
      } else if (e.key === "Escape") { kapat(); input.blur(); }
    });
    document.addEventListener("click", function (e) { if (!kutu.contains(e.target)) kapat(); });
  }

  document.querySelectorAll(".arama").forEach(kur);
  document.addEventListener("keydown", function (e) {
    var t = e.target.tagName;
    if (e.key === "/" && t !== "INPUT" && t !== "TEXTAREA") {
      var i = document.querySelector(".arama input");
      if (i) { e.preventDefault(); i.focus(); }
    }
  });

  // ---------- bağlantıyla gelinen açılır soru (details.sss) açık gelsin
  function soruyuAc() {
    var el = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (el && el.tagName === "DETAILS") { el.open = true; el.scrollIntoView(); }
  }
  window.addEventListener("hashchange", soruyuAc);
  soruyuAc();

  // ---------- adres kopyalama
  document.querySelectorAll("[data-kopyala]").forEach(function (b) {
    b.addEventListener("click", function () {
      var metin = b.getAttribute("data-kopyala");
      function tamam() {
        var eski = b.textContent;
        b.textContent = "Kopyalandı ✓";
        b.classList.add("tamam");
        setTimeout(function () { b.textContent = eski; b.classList.remove("tamam"); }, 1600);
      }
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(metin).then(tamam, function () { yedek(metin); tamam(); });
      } else { yedek(metin); tamam(); }
    });
  });
  function yedek(metin) {
    var t = document.createElement("textarea");
    t.value = metin; t.style.position = "fixed"; t.style.opacity = "0";
    document.body.appendChild(t); t.select();
    try { document.execCommand("copy"); } catch (e) { /* yoksay */ }
    document.body.removeChild(t);
  }

  // ---------- mobil menü
  var md = document.querySelector(".menu-dugme");
  if (md) {
    md.addEventListener("click", function () {
      var acik = document.body.classList.toggle("menu-acik");
      md.setAttribute("aria-expanded", acik ? "true" : "false");
    });
    document.addEventListener("click", function (e) {
      if (document.body.classList.contains("menu-acik") && !e.target.closest(".menu") && !e.target.closest(".menu-dugme")) {
        document.body.classList.remove("menu-acik");
      }
    });
  }

  // ---------- içindekiler: görünen bölümü vurgula
  var tocLinks = document.querySelectorAll(".icindekiler a");
  if (tocLinks.length && "IntersectionObserver" in window) {
    var harita = {};
    tocLinks.forEach(function (a) { harita[a.getAttribute("href").slice(1)] = a; });
    var obs = new IntersectionObserver(function (girdiler) {
      girdiler.forEach(function (g) {
        if (g.isIntersecting && harita[g.target.id]) {
          tocLinks.forEach(function (a) { a.classList.remove("gorunur"); });
          harita[g.target.id].classList.add("gorunur");
        }
      });
    }, { rootMargin: "-70px 0px -70% 0px" });
    Object.keys(harita).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) obs.observe(el);
    });
  }
})();
