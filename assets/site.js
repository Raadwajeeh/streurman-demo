document.documentElement.classList.add('js');

// Teksten in de taal van de pagina
const t = (nl, en) => (document.documentElement.lang === 'en' ? en : nl);

// Menu op kleine schermen
const knop = document.querySelector('.menu-knop');
const menu = document.getElementById('menu');
function zetMenu(open) {
  menu.classList.toggle('open', open);
  knop.setAttribute('aria-expanded', open);
}
knop?.addEventListener('click', () => zetMenu(!menu.classList.contains('open')));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && menu?.classList.contains('open')) { zetMenu(false); knop.focus(); }
});

// Taalkeuze: dicht na een klik ernaast of met Escape
const taal = document.querySelector('.taal');
document.addEventListener('click', (e) => { if (!taal?.contains(e.target)) taal?.removeAttribute('open'); });
taal?.addEventListener('focusout', (e) => { if (e.relatedTarget && !taal.contains(e.relatedTarget)) taal.removeAttribute('open'); });
taal?.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && taal.open) { taal.removeAttribute('open'); taal.querySelector('summary').focus(); }
});

// Homepage: de menubalk is doorzichtig boven de film, verdwijnt bij naar beneden scrollen en komt met een achtergrond terug bij naar boven scrollen
const film = document.querySelector('.kop.film');
if (film) {
  let vorig = Math.max(0, window.scrollY);
  film.classList.toggle('vol', vorig > 8);
  window.addEventListener('scroll', () => {
    const y = Math.max(0, window.scrollY);
    if (y > 8 && Math.abs(y - vorig) < 6) return;
    const weg = y > 8 && y > vorig && !menu.classList.contains('open') && !taal.open;
    vorig = y;
    film.classList.toggle('weg', weg);
    if (!weg) film.classList.toggle('vol', y > 8);
  }, { passive: true });
}

// Kenteken: streepjes tussen letters en cijfers
document.querySelectorAll('[data-kenteken]').forEach((veld) => {
  veld.addEventListener('blur', () => {
    const schoon = veld.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    const delen = (schoon.match(/[A-Z]+|\d+/g) || []).flatMap((d) => (d.length === 4 ? [d.slice(0, 2), d.slice(2)] : [d]));
    veld.value = delen.join('-');
  });
});

// De balk onderaan maakt plaats zolang de knop van de opening in beeld is
document.querySelectorAll('[data-balk-weg]').forEach((k) => {
  new IntersectionObserver(([v]) => document.documentElement.classList.toggle('balk-weg', v.isIntersecting)).observe(k);
});

// Kaart: de tweede foto wordt pas geladen als de muis erop staat
if (matchMedia('(hover:hover)').matches) {
  document.querySelectorAll('[data-tweede]').forEach((vak) => {
    vak.closest('.kaart').addEventListener('pointerenter', () => {
      const foto = new Image();
      foto.alt = '';
      foto.className = `tweede ${vak.dataset.klas}`;
      foto.addEventListener('load', () => foto.classList.add('klaar'));
      foto.src = vak.dataset.tweede;
      vak.querySelector('img').after(foto);
    }, { once: true });
  });
}

// Foutmeldingen: samenvatting krijgt de focus, een melding verdwijnt zodra het veld klopt
document.querySelectorAll('.foutmelding[tabindex]').forEach((melding) => {
  const form = melding.closest('form');
  melding.focus();
  form.addEventListener('input', (e) => {
    const vak = ((e.target.id === 'au' && form.querySelector('#kt')) || e.target).closest('.mis');
    if (!vak || !(e.target.type === 'checkbox' ? vak.querySelector(':checked') : e.target.value.trim())) return;
    vak.classList.remove('mis');
    vak.querySelector('.fout')?.remove();
    vak.querySelectorAll('[aria-invalid]').forEach((v) => {
      v.removeAttribute('aria-invalid');
      v.removeAttribute('aria-describedby');
      if (v.id) melding.querySelector(`[href="#${v.id}"]`)?.parentElement.remove();
    });
    if (!melding.querySelector('li')) melding.remove();
  });
});

// Lange onderdelen van een auto beginnen op een telefoon dicht
if (matchMedia('(max-width:47.99rem)').matches) document.querySelectorAll('[data-dicht]').forEach((d) => { d.open = false; });

// Auto's vergelijken: de keuze blijft in dit tabblad bewaard, hoogstens drie auto's
const VERGELIJK_MAX = 3;
const keuze = {
  lees() { try { return JSON.parse(sessionStorage.getItem('vergelijk')) || []; } catch { return []; } },
  schrijf(lijst) { try { sessionStorage.setItem('vergelijk', JSON.stringify(lijst)); } catch { /* opslag geblokkeerd */ } },
};
const vergelijking = document.querySelector('[data-vergelijking]');
if (vergelijking) keuze.schrijf(JSON.parse(vergelijking.dataset.vergelijking));
const deel = document.querySelector('[data-deel]');
if (deel && (navigator.share || navigator.clipboard)) {
  deel.hidden = false;
  const url = deel.dataset.deel;
  deel.addEventListener('click', async () => {
    try {
      if (navigator.share) await navigator.share({ title: document.title, url });
      else {
        await navigator.clipboard.writeText(url);
        deel.nextElementSibling.textContent = t('Link gekopieerd.', 'Link copied.');
      }
    } catch { /* delen geannuleerd */ }
  });
}
const vergelijkbalk = document.querySelector('[data-vergelijkbalk]');
if (vergelijkbalk) {
  const knoppen = [...document.querySelectorAll('[data-vergelijk]')];
  const link = vergelijkbalk.querySelector('a');
  let gekozen = keuze.lees();
  const toon = () => {
    const ids = gekozen.map(([id]) => id);
    knoppen.forEach((k) => {
      const aan = ids.includes(k.dataset.vergelijk);
      k.setAttribute('aria-pressed', aan);
      k.disabled = !aan && ids.length >= VERGELIJK_MAX;
    });
    vergelijkbalk.hidden = !ids.length;
    document.documentElement.classList.toggle('vergelijkt', ids.length > 0);
    const namen = document.createElement('span');
    namen.textContent = gekozen.map(([, naam]) => naam).join(', ');
    const tekst = document.createElement('b');
    tekst.textContent = ids.length < 2 ? t('Kies nog een auto', 'Choose one more car') : `${ids.length} ${t('van', 'of')} ${VERGELIJK_MAX} ${t('gekozen', 'chosen')}`;
    vergelijkbalk.querySelector('p').replaceChildren(tekst, namen);
    link.hidden = ids.length < 2;
    link.href = `${vergelijkbalk.dataset.vergelijkbalk}?id=${ids.join(',')}`;
  };
  const zet = (lijst) => { gekozen = lijst; keuze.schrijf(lijst); toon(); };
  knoppen.forEach((k) => k.addEventListener('click', () => {
    const { vergelijk: id, naam } = k.dataset;
    zet(gekozen.some(([i]) => i === id) ? gekozen.filter(([i]) => i !== id) : [...gekozen, [id, naam]]);
  }));
  vergelijkbalk.querySelector('button').addEventListener('click', () => {
    zet([]);
    knoppen[0]?.focus({ preventScroll: true });
  });
  window.addEventListener('pageshow', () => { gekozen = keuze.lees(); toon(); });
}

// Google Maps pas laden na een klik
document.querySelectorAll('[data-kaart]').forEach((vak) => {
  const b = vak.querySelector('button');
  b.hidden = false;
  b.addEventListener('click', () => {
    const f = document.createElement('iframe');
    f.src = vak.dataset.kaart;
    f.title = t('Kaart met de locatie van Autobedrijf Streurman', 'Map showing the location of Autobedrijf Streurman');
    vak.replaceChildren(f);
    vak.classList.add('aan');
  });
});

// Fotogalerij van een auto
document.querySelectorAll('[data-galerij]').forEach((g) => {
  const spoor = g.querySelector('.spoor');
  if (!spoor || spoor.children.length < 2) return;
  const aantal = spoor.children.length;
  const duimen = [...g.querySelectorAll('.duimen button')];
  let nu = 0;
  const naar = (i) => spoor.scrollTo({ left: ((i + aantal) % aantal) * spoor.clientWidth });
  g.querySelector('.vorige').addEventListener('click', () => naar(nu - 1));
  g.querySelector('.volgende').addEventListener('click', () => naar(nu + 1));
  duimen.forEach((d, i) => d.addEventListener('click', () => naar(i)));
  spoor.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); naar(nu + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); naar(nu - 1); }
  });
  spoor.addEventListener('scroll', () => {
    const i = Math.round(spoor.scrollLeft / spoor.clientWidth);
    if (i === nu) return;
    duimen[nu].removeAttribute('aria-current');
    nu = i;
    duimen[nu].setAttribute('aria-current', 'true');
    const rij = duimen[nu].parentElement;
    rij.scrollLeft = duimen[nu].offsetLeft - rij.offsetLeft - rij.clientWidth / 2 + duimen[nu].clientWidth / 2;
    g.querySelector('.teller').textContent = `${nu + 1} / ${aantal}`;
  }, { passive: true });
});

// De foto van een auto groeit vanuit de kaart naar de autopagina (view transition)
document.addEventListener('click', (e) => {
  const foto = e.target.closest('a.kaart')?.querySelector('img');
  if (!foto) return;
  document.querySelectorAll('.kaart img').forEach((i) => { i.style.viewTransitionName = ''; });
  foto.style.viewTransitionName = 'auto-foto';
});

// Films in de hero: twee lagen wisselen elkaar af, zodat de volgende klaarstaat voordat de vorige eindigt
document.querySelectorAll('[data-films]').forEach((vak) => {
  const films = JSON.parse(vak.dataset.films).map((f) => f[matchMedia('(max-aspect-ratio:3/4)').matches ? 1 : 0]);
  const lagen = [0, 1].map(() => {
    const v = document.createElement('video');
    Object.assign(v, { muted: true, playsInline: true, preload: 'auto', disablePictureInPicture: true });
    v.setAttribute('aria-hidden', 'true');
    return v;
  });
  // De eerste film staat vast: daarvan is het beginbeeld al te zien
  let rij = [...films];
  let vorige;
  let [nu, straks] = lagen;
  const stil = matchMedia('(prefers-reduced-motion:reduce)').matches || !!navigator.connection?.saveData;
  let inBeeld = true;
  let mislukt = 0;

  const laad = (v) => {
    if (!rij.length) {
      rij = [...films];
      for (let i = rij.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [rij[i], rij[j]] = [rij[j], rij[i]];
      }
      if (rij[0] === vorige && rij.length > 1) rij.push(rij.shift());
    }
    vorige = rij.shift();
    v.src = vorige;
  };
  const speel = () => {
    if (stil || !inBeeld || document.hidden) { lagen.forEach((v) => v.pause()); return; }
    if (!nu.src) laad(nu);
    // Een telefoon in de spaarstand weigert automatisch afspelen; dan blijft het beeld staan tot de eerste aanraking
    nu.play().catch((f) => { if (f.name === 'NotAllowedError') document.addEventListener('click', speel, { once: true }); });
  };
  const wissel = () => {
    if (straks.readyState < 3) return false;
    [nu, straks] = [straks, nu];
    nu.style.zIndex = 1;
    straks.style.zIndex = 0;
    nu.classList.add('aan');
    speel();
    const oud = straks;
    setTimeout(() => { oud.pause(); oud.classList.remove('aan'); laad(oud); }, 900);
    return true;
  };
  lagen.forEach((v) => {
    v.addEventListener('playing', () => {
      mislukt = 0;
      v.classList.add('aan');
      if (!straks.src) laad(straks);
    });
    v.addEventListener('timeupdate', () => { if (v === nu && v.duration - v.currentTime < 0.9) wissel(); });
    // Is de volgende film nog niet binnen, dan begint deze opnieuw
    v.addEventListener('ended', () => { if (v === nu && !wissel()) { v.currentTime = 0; speel(); } });
    v.addEventListener('error', () => {
      mislukt += 1;
      if (mislukt > films.length) return;
      laad(v);
      if (v === nu) speel();
    });
    vak.append(v);
  });

  document.addEventListener('visibilitychange', speel);
  new IntersectionObserver(([e]) => { inBeeld = e.isIntersecting; speel(); }).observe(vak);
});

// Foto's schermvullend bekijken
document.querySelectorAll('[data-album]').forEach((album) => {
  const links = [...album.querySelectorAll('a')];
  album.addEventListener('click', (e) => {
    const link = e.target.closest('a');
    if (!link) return;
    e.preventDefault();
    let i = links.indexOf(link);
    let startX = 0;
    const bak = document.createElement('dialog');
    bak.className = 'licht-bak';
    bak.setAttribute('aria-label', t("Foto's", 'Photos'));
    const img = document.createElement('img');
    const maak = (klasse, label, pad, actie) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = klasse;
      b.setAttribute('aria-label', label);
      b.innerHTML = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${pad}"/></svg>`;
      b.addEventListener('click', actie);
      return b;
    };
    const toon = (n) => {
      i = (n + links.length) % links.length;
      img.src = links[i].href;
      img.alt = `${t('Foto', 'Photo')} ${i + 1} ${t('van', 'of')} ${links.length}`;
    };
    bak.append(img, maak('dicht', t('Sluiten', 'Close'), 'M6 6l12 12M18 6L6 18', () => bak.close()));
    if (links.length > 1) {
      bak.append(maak('vorige', t('Vorige foto', 'Previous photo'), 'M15 5l-7 7 7 7', () => toon(i - 1)), maak('volgende', t('Volgende foto', 'Next photo'), 'M9 5l7 7-7 7', () => toon(i + 1)));
      bak.addEventListener('keydown', (k) => {
        if (k.key === 'ArrowRight') toon(i + 1);
        if (k.key === 'ArrowLeft') toon(i - 1);
      });
      bak.addEventListener('touchstart', (a) => { startX = a.touches[0].clientX; }, { passive: true });
      bak.addEventListener('touchend', (a) => {
        const d = a.changedTouches[0].clientX - startX;
        if (Math.abs(d) > 50) toon(i + (d < 0 ? 1 : -1));
      });
    }
    bak.addEventListener('close', () => { bak.remove(); link.focus(); });
    document.body.append(bak);
    toon(i);
    bak.showModal();
  });
});

// Blog: het gekozen onderwerp in beeld, ook als de rij op een telefoon breder is dan het scherm.
const thema = document.querySelector('.themas [aria-current]');
if (thema) thema.parentElement.scrollLeft = thema.offsetLeft - thema.parentElement.offsetLeft - 16;
