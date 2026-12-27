// Alles wat in de versie met een server door PHP werd gedaan: openingstijden, filters, vergelijken,
// kenteken opzoeken bij de RDW en formulieren die WhatsApp openen. De gegevens staan in de map data.
(() => {
  const S = window.SITE;
  const AUTOS = window.AUTOS || [];
  const EN = document.documentElement.lang === 'en';
  const vraag = new URLSearchParams(window.location.search);
  const get = (naam) => (vraag.get(naam) || '').trim();
  const $ = (kies, in_ = document) => in_.querySelector(kies);
  const $$ = (kies, in_ = document) => [...in_.querySelectorAll(kies)];

  /* ---------- Tekst en opmaak ---------- */

  // Vertaalt een Nederlandse tekst en vult %s, %d en %1$s in
  function t(nl, ...waarden) {
    let i = 0;
    return (S.teksten[nl] ?? nl).replace(/%(?:(\d)\$)?[sd]/g, (_, n) => waarden[n ? n - 1 : i++]);
  }
  const e = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const icon = (naam) => S.iconen[naam];
  const getal = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, EN ? ',' : '.');
  const euro = (n) => (n ? `${EN ? '€' : '€ '}${getal(n)}` : t('Prijs op aanvraag'));
  const datum = (d) => {
    const [j, m, dag] = d.split('-');
    return EN ? `${+dag} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${j}` : `${dag}-${m}-${j}`;
  };
  const waHref = (tekst) => `https://wa.me/${S.whatsapp}?text=${encodeURIComponent(tekst)}`;
  const volledig = (link) => new URL(link, window.location.href).href;
  const schoon = (k) => k.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const streep = (k) => (k.match(/[A-Z]+|\d+/g) || []).flatMap((d) => (d.length === 4 ? [d.slice(0, 2), d.slice(2)] : [d])).join('-');

  /* ---------- Datums: jjjj-mm-dd in Nederlandse tijd ---------- */

  const delen = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((d) => [d.type, d.value]));
  const VANDAAG = `${delen.year}-${delen.month}-${delen.day}`;
  const NU = `${delen.hour}:${delen.minute}`;
  const plus = (d, n) => {
    const x = new Date(`${d}T00:00:00Z`);
    x.setUTCDate(x.getUTCDate() + n);
    return x.toISOString().slice(0, 10);
  };
  const dagenTussen = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const weekdag = (d) => new Date(`${d}T00:00:00Z`).getUTCDay() || 7;
  const DAGEN = ['', 'Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag', 'Zondag'];
  const MAANDEN = ['', 'januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
  const maand = (d) => t(MAANDEN[+d.slice(5, 7)]);
  const dagTekst = (d, metDag = true) => {
    const ver = d.slice(0, 4) !== VANDAAG.slice(0, 4) && dagenTussen(VANDAAG, d) > 180;
    return `${metDag ? `${t(DAGEN[weekdag(d)].toLowerCase())} ` : ''}${+d.slice(8)} ${maand(d)}${ver ? ` ${d.slice(0, 4)}` : ''}`;
  };

  /* ---------- Openingstijden ---------- */

  // Tijden op een dag: [van, tot, uitzondering]. Een uitzondering gaat voor de vaste week, de kortste periode gaat voor.
  function dagUren(d) {
    let beste = null;
    let kortst = Infinity;
    S.uitzonderingen.forEach((x) => {
      if (d < x.van || d > x.tot) return;
      const lengte = x.snel ? -1 : dagenTussen(x.van, x.tot);
      if (lengte < kortst) [beste, kortst] = [x, lengte];
    });
    return beste ? [beste.open, beste.dicht, beste] : [...(S.uren[weekdag(d)] || ['', '']), null];
  }

  function openStatus() {
    for (let i = 0; i <= 400; i += 1) {
      const d = plus(VANDAAG, i);
      const [van, tot] = dagUren(d);
      if (van && i === 0 && NU >= van && NU < tot) return [true, t('Nu open tot %s', tot)];
      if (van && (i > 0 || NU < van)) {
        const wanneer = [t('vandaag'), t('morgen')][i] ?? (i < 7 ? t(DAGEN[weekdag(d)].toLowerCase()) : dagTekst(d));
        return [false, t('Gesloten, %1$s open om %2$s', wanneer, van)];
      }
    }
    return [false, t('Gesloten')];
  }

  function periode({ van, tot }) {
    const nu = van === VANDAAG;
    if (van === tot) return nu ? t('vandaag') : dagTekst(van);
    if (nu) return t('vandaag') + t(' t/m ') + dagTekst(tot, false);
    return (van.slice(0, 7) === tot.slice(0, 7) ? +van.slice(8) : dagTekst(van, false)) + t(' t/m ') + dagTekst(tot, false);
  }

  function afwijkend(dagen = 30) {
    const lijst = [];
    let vorig = null;
    if (!S.uitzonderingen.length) return lijst;
    for (let i = 0; i <= 800; i += 1) {
      const d = plus(VANDAAG, i);
      const [open, dicht, x] = dagUren(d);
      const id = x?.id ?? null;
      if (i > dagen && (id === null || id !== vorig)) break;
      if (id !== null && id === vorig) lijst.at(-1).tot = d;
      else if (id !== null) lijst.push({ van: d, tot: d, open, dicht, reden: x.reden || '' });
      vorig = id;
    }
    return lijst;
  }

  const [open, openTekst] = openStatus();
  $$('.openregel, .open-kop').forEach((regel) => {
    regel.innerHTML = `<span class="stip${open ? ' open' : ''}"></span>${e(openTekst)}`;
  });
  $$('.uren').forEach((tabel) => {
    [...tabel.rows].forEach((rij, n) => {
      const i = (n + 1 - weekdag(VANDAAG) + 7) % 7;
      const d = plus(VANDAAG, i);
      const [van, tot, x] = dagUren(d);
      rij.classList.toggle('nu', i === 0);
      rij.cells[0].innerHTML = e(t(DAGEN[n + 1])) + (x ? ` <small>${+d.slice(8)} ${e(maand(d).slice(0, 3))}</small>` : '');
      rij.cells[1].textContent = van ? `${van} – ${tot}` : t('Gesloten');
    });
    if (!('lijst' in tabel.dataset)) return;
    if (tabel.nextElementSibling?.matches('.afwijkend')) tabel.nextElementSibling.remove();
    const lijst = afwijkend();
    if (!lijst.length) return;
    tabel.insertAdjacentHTML('afterend', `<div class="afwijkend"><h3>${t('Afwijkende openingstijden')}</h3><ul>${lijst.map((x) => {
      const p = periode(x);
      return `<li><strong>${e(p[0].toUpperCase() + p.slice(1))}</strong><span>${x.open ? `${x.open} – ${x.dicht}` : t('Gesloten')}${x.reden ? `, ${e(t(x.reden))}` : ''}</span></li>`;
    }).join('')}</ul></div>`);
  });

  // De andere taal opent dezelfde keuze
  $$('.taal nav a').forEach((a) => a.addEventListener('click', () => { if (window.location.search) a.search = window.location.search; }));

  /* ---------- Occasions: filters, sorteren en chips ---------- */

  function occasions() {
    const lijst = $('.aanbod-lijst');
    const form = $('[data-filters]');
    if (!form) return;
    const paneel = $('.filters', form);
    const knop = $('.filters-in .knop', paneel);
    const filterknop = $('.filterknop', form);
    const rooster = $('.kaarten.rijen', lijst);
    const kaart = new Map($$('.kaart-vak', rooster).map((k, i) => [AUTOS[i].id, k]));
    const verkocht = $('.tussenkop', lijst);
    const VELDEN = ['merk', 'prijs', 'jaar', 'km', 'brandstof', 'transmissie'];
    const leeg = document.createElement('div');
    rooster.before(leeg);

    const past = (w) => (a) => (!w.merk || a.merk === w.merk)
      && (!w.brandstof || a.brandstof === w.brandstof)
      && (!w.transmissie || a.transmissie === w.transmissie)
      && (!w.prijs || (a.prijs !== null && a.prijs <= +w.prijs))
      && (!w.km || (a.km !== null && a.km <= +w.km))
      && (!w.jaar || a.bouwjaar >= +w.jaar);
    const orde = {
      'prijs-op': (a, b) => (a.prijs ?? Infinity) - (b.prijs ?? Infinity) || 0,
      'prijs-af': (a, b) => (b.prijs ?? 0) - (a.prijs ?? 0),
      km: (a, b) => (a.km ?? -1) - (b.km ?? -1),
      jaar: (a, b) => b.bouwjaar - a.bouwjaar,
    };
    // De drie auto's die het best passen als geen enkele auto aan alles voldoet; elke gemiste wens telt naar grootte mee
    const dichtbij = (w) => AUTOS.map((a) => {
      let mis = ['merk', 'brandstof', 'transmissie'].filter((k) => w[k] && w[k] !== a[k]).length;
      ['prijs', 'km'].forEach((k) => {
        const max = +w[k];
        if (max > 0 && (a[k] === null || a[k] > max)) mis += a[k] === null ? 1 : Math.min(2, (a[k] - max) / max);
      });
      if (+w.jaar > 0) mis += Math.min(2, Math.max(0, w.jaar - a.bouwjaar) / 5);
      return [mis, a];
    }).sort((x, y) => x[0] - y[0] || x[1].gereserveerd - y[1].gereserveerd).slice(0, 3).map(([, a]) => a);

    const keuzes = () => Object.fromEntries([...new FormData(form)].filter(([, w]) => w));
    const adres = (w) => {
      const s = new URLSearchParams(w).toString();
      return window.location.pathname + (s ? `?${s}` : '');
    };
    const toonKnop = (n) => (n === 1 ? t('Toon 1 auto') : t('Toon %d auto\'s', n));

    function toon() {
      const w = keuzes();
      const gevonden = AUTOS.filter(past(w));
      if (orde[w.sorteer]) gevonden.sort(orde[w.sorteer]);
      const chips = VELDEN.filter((k) => w[k]).map((k) => [k, {
        prijs: () => `${t('Prijs tot')} ${euro(+w.prijs)}`,
        jaar: () => `${t('Bouwjaar vanaf')} ${w.jaar}`,
        km: () => `${t('Kilometerstand tot')} ${getal(w.km)} km`,
        merk: () => w.merk,
      }[k]?.() ?? t(w[k])]);

      $('.chips', form)?.remove();
      if (chips.length) {
        paneel.insertAdjacentHTML('afterend', `<ul class="chips" aria-label="${t('Gekozen filters')}">${chips.map(([k, tekst]) => {
          const { [k]: _, ...rest } = w;
          return `<li><a href="${e(adres(rest))}" data-weg="${k}"><span class="sr">${t('Filter verwijderen')}: </span>${e(tekst)}${icon('sluit')}</a></li>`;
        }).join('')}<li><a class="wissen" href="${e(adres({}))}" data-weg="">${t('Filters wissen')}</a></li></ul>`);
      }
      filterknop.lastChild.textContent = t('Filters') + (chips.length ? ` (${chips.length})` : '');
      knop.textContent = toonKnop(gevonden.length);
      $('.telling', form).textContent = gevonden.length === 1 ? t('1 auto') : t('%d auto\'s', gevonden.length);

      const zoek = t('Hallo Autobedrijf Streurman, ik ben op zoek naar een auto.');
      leeg.innerHTML = gevonden.length ? '' : `<div class="leeg"><p>${t('Geen auto\'s gevonden met deze filters. Stuur ons uw wensen, dan zoeken wij met u mee.')}</p><a class="knop" href="${e(waHref([zoek, ...chips.map(([, c]) => `- ${c}`)].join('\n')))}" target="_blank" rel="noopener">${icon('wa')}${t('Stuur uw wensen')}</a></div><h2 class="tussenkop">${t('Dit komt het dichtst in de buurt')}</h2>`;
      rooster.replaceChildren(...(gevonden.length ? gevonden : dichtbij(w)).map((a) => kaart.get(a.id)));
      if (verkocht) [verkocht, verkocht.nextElementSibling].forEach((x) => { x.hidden = chips.length > 0; });
    }

    // Keuzes uit het adres overnemen, ook na de terugknop
    function lees() {
      const s = new URLSearchParams(window.location.search);
      $$('select', form).forEach((k) => {
        k.value = s.get(k.name) || '';
        if (k.selectedIndex < 0) k.value = '';
      });
      toon();
    }
    function pas() {
      window.history.pushState(null, '', adres(keuzes()));
      toon();
    }
    filterknop.addEventListener('click', () => paneel.showModal());
    $('.filters-kop button', paneel).addEventListener('click', () => paneel.close());
    // Sluiten zonder toepassen laat de lijst en de keuzes zoals ze waren
    paneel.addEventListener('close', lees);
    paneel.addEventListener('click', (x) => { if (x.target === paneel) paneel.close(); });
    matchMedia('(min-width:64rem)').addEventListener('change', () => paneel.close());
    form.addEventListener('change', () => {
      if (paneel.open) knop.textContent = toonKnop(AUTOS.filter(past(keuzes())).length);
      else pas();
    });
    form.addEventListener('submit', (x) => {
      x.preventDefault();
      pas();
      paneel.close();
    });
    form.addEventListener('click', (x) => {
      const a = x.target.closest('[data-weg]');
      if (!a) return;
      x.preventDefault();
      if (a.dataset.weg) form.elements[a.dataset.weg].value = '';
      else VELDEN.concat('sorteer').forEach((k) => { form.elements[k].value = ''; });
      pas();
      ($('.chips a', form) || $('select', form)).focus({ preventScroll: true });
    });
    window.addEventListener('popstate', lees);
    lees();
  }

  /* ---------- Vergelijken ---------- */

  function vergelijken() {
    const vak = $('.aanbod');
    const ids = [...new Set(get('id').split(',').map(Number))].slice(0, 3);
    const autos = ids.map((id) => AUTOS.find((a) => a.id === id)).filter(Boolean);
    if (vraag.has('id')) vak.dataset.vergelijking = JSON.stringify(autos.map((a) => [String(a.id), a.naam]));
    const n = autos.length;
    if (n < 2) {
      if (n) $('.leeg p', vak).textContent = t('U heeft alleen de %s gekozen. Kies nog minstens één auto om te vergelijken.', autos[0].naam);
      return;
    }
    const kort = (a) => `${a.naam} (${a.bouwjaar})`;
    const link = volledig(`?id=${autos.map((a) => a.id).join(',')}`);
    const bericht = [t('Hallo Autobedrijf Streurman, ik twijfel tussen deze auto\'s:'), ...autos.map((a) => `- ${kort(a)}, ${euro(a.prijs)}`), t('Kunt u mij advies geven?'), link].join('\n');

    // Alleen feiten: een regel verschijnt als het gegeven bij alle auto's bekend is en één auto eruit springt
    const uitkomst = [
      [t('Laagste prijs'), 'prijs', 1, euro],
      [t('Laagste kilometerstand'), 'km', 1, (w) => `${getal(w)} km`],
      [t('Nieuwste bouwjaar'), 'bouwjaar', -1, String],
      [t('Langste APK'), 'apk_tot', -1, datum],
    ].flatMap(([label, veld, richting, toon]) => {
      if (autos.some((a) => a[veld] === null)) return [];
      const [een, twee] = [...autos].sort((a, b) => (a[veld] > b[veld] ? 1 : a[veld] < b[veld] ? -1 : 0) * richting);
      return een[veld] === twee[veld] ? [] : [`<div><dt>${label}</dt><dd>${e(toon(een[veld]))}<span>${e(kort(een))}</span></dd></div>`];
    });

    // Rijen per groep; een rij die bij alle auto's leeg is, bestaat niet
    const groepen = new Map();
    Object.entries(window.SPECS).forEach(([g, labels]) => labels.forEach((k) => {
      const w = autos.map((a) => a.specs[g]?.[k] ?? '');
      if (w.some(Boolean)) groepen.set(g, [...(groepen.get(g) || []), [k, w]]);
    }));
    [['opties', t('Opties en uitrusting')], ['inbegrepen', t('Bij de prijs inbegrepen')]].forEach(([veld, g]) => {
      const rijen = [...new Set(autos.flatMap((a) => a[veld]))].map((o) => [o, autos.map((a) => a[veld].includes(o))]);
      if (rijen.length) groepen.set(g, rijen);
    });
    const cel = (w) => {
      if (w === true) return `${icon('vink')}<span class="sr">${t('Ja')}</span>`;
      return w ? e(w) : `<span aria-hidden="true">–</span><span class="sr">${t('Niet vermeld')}</span>`;
    };

    vak.innerHTML = `${uitkomst.length ? `<dl class="uitkomst">${uitkomst.join('')}</dl>` : ''}
      <div class="knoppen">
        <a class="knop" href="${e(waHref(bericht))}" target="_blank" rel="noopener">${icon('wa')}${t('Vraag advies via WhatsApp')}</a>
        <button type="button" class="knop licht" data-deel="${e(link)}" hidden>${t('Vergelijking delen')}</button>
        <span role="status"></span>
      </div>
      <label class="alleen"><input type="checkbox" id="alleen-verschil">${t('Alleen verschillen tonen')}</label>
      <div class="vergelijking van-${n}">
        <div class="vergelijk-kop">${autos.map((a) => `<div>
          <a class="kaart-foto" href="${e(a.link)}">${a.foto ? `<img class="${a.fotoklas}" src="${e(a.foto)}" alt="${e(a.naam)}" width="720" height="450">` : ''}${a.gereserveerd ? `<span class="status">${t('Gereserveerd')}</span>` : ''}</a>
          <a class="vergelijk-weg" href="?id=${autos.filter((b) => b !== a).map((b) => b.id).join(',')}">${icon('sluit')}${t('Verwijderen')}<span class="sr"> ${e(a.naam)}</span></a>
        </div>`).join('')}</div>
        <table>
          <thead><tr><td></td>${autos.map((a) => `<th scope="col"><a class="kaart-naam" href="${e(a.link)}">${e(a.naam)}</a> <span class="kaart-prijs">${euro(a.prijs)}</span></th>`).join('')}</tr></thead>
          ${[...groepen].map(([g, rijen]) => `<tbody><tr class="groep"><th scope="rowgroup" colspan="${n + 1}">${e(g)}</th></tr>${rijen.map(([k, w]) => `<tr${new Set(w).size > 1 ? ' class="anders"' : ''}><th scope="row">${e(k)}</th>${w.map((x) => `<td>${cel(x)}</td>`).join('')}</tr>`).join('')}</tbody>`).join('')}
        </table>
        <p class="klein">${t('Gemarkeerde rijen verschillen. Een streepje betekent dat het gegeven niet bij de auto vermeld staat; vraag het gerust na.')}</p>
      </div>`;
  }

  /* ---------- Kenteken opzoeken in de open data van de RDW ---------- */

  async function rdwRijen(dataset, kenteken) {
    const r = await fetch(`https://opendata.rdw.nl/resource/${dataset}.json?kenteken=${kenteken}`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }

  // Geeft [gegevens of null, foutmelding of null]
  async function rdw(kenteken) {
    if (kenteken.length !== 6) return [null, t('Een kenteken heeft zes letters en cijfers.')];
    try {
      const [[basis], stof] = await Promise.all([rdwRijen('m9d7-ebf2', kenteken), rdwRijen('8ys7-d773', kenteken)]);
      if (!basis) return [null, t('Dit kenteken is niet gevonden bij de RDW. Controleer de invoer.')];
      const netjes = (s) => s.toLowerCase().replace(/(^|[^\p{L}\p{N}'])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
      const dag = (d) => (/^\d{8}$/.test(d || '') ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : null);
      const ruw = basis.merk || '';
      const merk = ruw.length <= 3 && ruw !== 'KIA' ? ruw : netjes(ruw);
      let model = basis.handelsbenaming || '';
      if (ruw && model.toUpperCase().startsWith(`${ruw.toUpperCase()} `)) model = model.slice(ruw.length).trim();
      if (merk === 'BMW') model = model.replace(/\d[A-Z]+/g, (m) => m.toLowerCase());
      if (!/\d/.test(model) && model.length > 3) model = netjes(model);
      const soorten = stof.map((r) => r.brandstof_omschrijving);
      const elektrisch = soorten.includes('Elektriciteit');
      const motor = soorten.find((s) => s && s !== 'Elektriciteit');
      const klasse = stof.map((r) => r.klasse_hybride_elektrisch_voertuig || '').join(' ');
      let brandstof = '';
      if (elektrisch && motor) brandstof = klasse.includes('OVC') && !klasse.includes('NOVC') ? 'Plug-in hybride' : 'Hybride';
      else if (elektrisch) brandstof = 'Elektrisch';
      else if (motor) brandstof = ['Benzine', 'Diesel', 'LPG'].includes(motor) ? motor : 'Overig';
      const kleur = basis.eerste_kleur || '';
      return [{
        merk, model, brandstof,
        bouwjaar: (dag(basis.datum_eerste_toelating) || '').slice(0, 4),
        kleur: ['Niet geregistreerd', 'N.v.t.'].includes(kleur) ? '' : netjes(kleur),
        apk_tot: dag(basis.vervaldatum_apk),
      }, null];
    } catch {
      return [null, t('De RDW is op dit moment niet bereikbaar. Probeer het later opnieuw of bel ons.')];
    }
  }
  const bezig = EN ? 'Looking up the car at the RDW…' : 'De auto wordt opgezocht bij de RDW…';

  /* ---------- APK-datum en herinnering ---------- */

  // Agenda-afspraak een maand voor de vervaldatum; null als die maand al is begonnen
  function herinnering(tot, kenteken) {
    const [j, m, d] = tot.split('-').map(Number);
    const laatste = new Date(Date.UTC(j, m - 1, 0));
    const dag = `${laatste.toISOString().slice(0, 8)}${String(Math.min(d, laatste.getUTCDate())).padStart(2, '0')}`;
    if (dag <= VANDAAG || dagenTussen(VANDAAG, dag) > 1826) return null;
    const k = streep(kenteken);
    return {
      dag,
      titel: t('APK laten keuren: %s', k),
      tekst: `${t('De APK van %1$s is geldig tot %2$s.', k, datum(tot))}\n${t('Afspraak aanvragen')}: ${volledig(`${S.afspraak}?dienst=apk&kenteken=${kenteken}`)}\n${t('Telefoon')}: ${S.telefoon}`,
    };
  }
  const kaal = (d) => d.replace(/-/g, '');

  function ics(h, uid) {
    const tekst = (s) => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
    const regels = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Autobedrijf Streurman//APK//NL', 'METHOD:PUBLISH', 'BEGIN:VEVENT', `UID:${uid}`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;VALUE=DATE:${kaal(h.dag)}`, `DTEND;VALUE=DATE:${kaal(plus(h.dag, 1))}`,
      `SUMMARY:${tekst(h.titel)}`, `DESCRIPTION:${tekst(h.tekst)}`, `LOCATION:${tekst(S.plek)}`, 'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${tekst(h.titel)}`, 'TRIGGER:PT9H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
    // Regels zijn maximaal 75 tekens; het vervolg begint met een spatie
    return regels.map((r) => r.match(/.{1,70}/gu).join('\r\n ')).join('\r\n') + '\r\n';
  }

  async function apk() {
    const kenteken = schoon(get('kenteken'));
    if (!kenteken) return;
    $('[data-kenteken]').value = streep(kenteken);
    const vak = $('.apk-in [aria-live]');
    vak.innerHTML = `<p class="uitslag">${bezig}</p>`;
    const [auto, fout] = await rdw(kenteken);
    if (fout) { vak.innerHTML = `<p class="uitslag fout">${e(fout)}</p>`; return; }
    const tot = auto.apk_tot;
    const tijd = (d) => `<time datetime="${d}">${datum(d)}</time>`;
    const dagen = tot && dagenTussen(VANDAAG, tot);
    let uitslag;
    if (!tot) uitslag = [t('Geen APK-datum bekend'), t('De RDW geeft voor dit voertuig geen vervaldatum. Bel ons als u twijfelt.')];
    else if (dagen < 0) uitslag = [t('APK verlopen op %s', tijd(tot)), t('Met een verlopen APK mag u niet rijden. Neem contact met ons op om de keuring te plannen.')];
    else uitslag = [t('APK geldig tot %s', tijd(tot)), dagen <= 60 ? t('U kunt de auto nu laten keuren zonder dat u geldigheid verliest.') : t('Nog %d dagen. Laat u de auto binnen twee maanden voor de vervaldatum keuren, dan blijft de vervaldatum gelijk.', dagen)];
    const h = tot && herinnering(tot, kenteken);
    const google = h && `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: h.titel, details: h.tekst, location: S.plek, dates: `${kaal(h.dag)}/${kaal(plus(h.dag, 1))}` })}`;
    vak.innerHTML = `<div class="uitslag"><p>${e(`${auto.merk} ${auto.model}`.trim())}</p><p class="uitslag-groot">${uitslag[0]}</p><p>${uitslag[1]}</p>
      <a class="knop wit" href="${S.afspraak}?dienst=apk&amp;kenteken=${kenteken}">${t('APK aanvragen voor dit kenteken')}</a>
      ${h ? `<div class="herinner"><h2>${t('Herinnering in uw agenda')}</h2><p>${t('Op %s, een maand voor de vervaldatum. Wij bewaren uw gegevens niet.', tijd(h.dag))}</p>
      <p class="knoppen"><a class="knop glas" href="${e(google)}" target="_blank" rel="noopener">${icon('agenda')}Google Agenda</a><a class="knop glas" data-ics download="apk-${kenteken.toLowerCase()}.ics">${icon('agenda')}${t('Apple of Outlook')}</a></p></div>` : ''}</div>`;
    if (h) $('[data-ics]', vak).href = URL.createObjectURL(new Blob([ics(h, `apk-${kenteken.toLowerCase()}-${tot}@${window.location.hostname || 'streurman'}`)], { type: 'text/calendar' }));
  }

  /* ---------- Formulieren: controleren en openen in WhatsApp ---------- */

  const telefoonKlopt = (nummer) => /^\+\d{8,15}$/.test(nummer.replace(/[^\d+]/g, '').replace(/^00/, '+').replace(/^0/, '+31'));
  const eisen = {
    naam: [(w) => w.naam, t('Vul uw naam in.')],
    telefoon: [(w) => telefoonKlopt(w.telefoon), t('Vul een geldig telefoonnummer in.')],
  };

  // regels: veld => [klopt het?, melding]; bericht: maakt de tekst voor WhatsApp
  function formulier(regels, bericht) {
    const form = $('[data-formulier]');
    const lees = () => {
      const f = new FormData(form);
      const w = Object.fromEntries([...f].map(([k, v]) => [k, v.trim()]));
      w.diensten = f.getAll('diensten[]');
      return w;
    };
    const velden = (k) => $$(`[name="${k}"], [name="${k}[]"]`, form);
    const wis = (k) => {
      $(`#fout-${k}`, form)?.remove();
      velden(k).forEach((v) => {
        v.closest('.veld, fieldset').classList.remove('mis');
        v.removeAttribute('aria-invalid');
        v.removeAttribute('aria-describedby');
      });
      $(`.foutmelding [data-veld="${k}"]`, form)?.remove();
      if (!$('.foutmelding li', form)) $('.foutmelding', form)?.remove();
    };
    form.addEventListener('submit', (x) => {
      x.preventDefault();
      const w = lees();
      Object.keys(regels).forEach(wis);
      const mis = Object.entries(regels).filter(([, [klopt]]) => !klopt(w));
      if (!mis.length) { window.location.href = waHref(bericht(w).join('\n')); return; }
      mis.forEach(([k, [, tekst]]) => {
        const vak = velden(k)[0].closest('.veld, fieldset');
        vak.classList.add('mis');
        vak.insertAdjacentHTML('beforeend', `<p class="fout" id="fout-${k}">${tekst}</p>`);
        velden(k).forEach((v) => { v.setAttribute('aria-invalid', 'true'); v.setAttribute('aria-describedby', `fout-${k}`); });
      });
      const melding = document.createElement('div');
      melding.className = 'foutmelding';
      melding.setAttribute('role', 'alert');
      melding.tabIndex = -1;
      melding.innerHTML = `<p>${t('Vul de gemarkeerde velden aan.')}</p><ul>${mis.map(([k, [, tekst]]) => `<li data-veld="${k}"><a href="#${velden(k)[0].id}">${tekst}</a></li>`).join('')}</ul>`;
      // Bij Contact staat de kop van het formulier in een eigen vak
      if (form.firstElementChild.matches('div:not([class])')) form.firstElementChild.after(melding);
      else form.prepend(melding);
      melding.focus();
    });
    form.addEventListener('input', () => {
      if (!$('.mis', form)) return;
      const w = lees();
      Object.entries(regels).forEach(([k, [klopt]]) => { if ($(`#fout-${k}`, form) && klopt(w)) wis(k); });
    });
    return form;
  }
  const groet = t('Hallo Autobedrijf Streurman,');
  const wie = (w) => [`${t('Naam')}: ${w.naam}`, `${t('Telefoon')}: ${w.telefoon}`];
  const plaat = (w) => (schoon(w.kenteken || '') ? [`${t('Kenteken')}: ${streep(schoon(w.kenteken))}`] : []);
  const extra = (w) => (w.opmerking ? ['', w.opmerking] : []);

  function afspraak() {
    const form = formulier({
      diensten: [(w) => w.diensten.length, t('Kies minimaal één dienst.')],
      kenteken: [(w) => schoon(w.kenteken) || w.auto, t('Vul uw kenteken of het merk en model in.')],
      ...eisen,
    }, (w) => [groet, '', t('Ik wil graag een werkplaatsafspraak aanvragen.'), '',
      `${t('Dienst')}: ${w.diensten.map((d) => S.diensten[d]).join(', ')}`,
      ...(w.auto ? [`${t('Auto')}: ${w.auto}`] : []), ...plaat(w),
      ...(w.datum ? [`${t('Voorkeursdatum')}: ${datum(w.datum)}`] : []), ...extra(w), '', ...wie(w)]);
    // Wat op de vorige pagina is gekozen, staat al ingevuld
    get('dienst').split(',').forEach((d) => { const v = $$('[name="diensten[]"]', form).find((k) => k.value === d); if (v) v.checked = true; });
    ['naam', 'telefoon', 'auto', 'datum', 'opmerking'].forEach((k) => { if (get(k)) form.elements[k].value = get(k); });
    if (get('kenteken')) form.elements.kenteken.value = streep(schoon(get('kenteken')));
    form.elements.datum.min = VANDAAG;
  }

  function contact() {
    formulier({ ...eisen, bericht: [(w) => w.bericht, t('Vul uw vraag in.')] },
      (w) => [groet, '', w.bericht, '', `${t('Onderwerp')}: ${S.onderwerpen[w.onderwerp]}`, ...plaat(w), ...wie(w)]);
  }

  function inruilen() {
    const kenteken = schoon(get('kenteken'));
    const voor = AUTOS.find((a) => a.id === +get('voor'));
    const interesse = voor ? `<p class="inruil-voor">${t('U heeft interesse in: %s', `<strong>${e(voor.naam)}</strong>`)}</p>` : '';
    if (!kenteken && !vraag.has('handmatig')) {
      if (!voor) return;
      $('.plaat-form').insertAdjacentHTML('beforebegin', interesse);
      $('.plaat-form').insertAdjacentHTML('afterbegin', `<input type="hidden" name="voor" value="${voor.id}">`);
      $('.apk-in .meer').search = `?handmatig=1&voor=${voor.id}`;
      return;
    }
    // Het formulier staat klaar in een template en vervangt de opening met de kentekenplaat
    $('main').replaceChildren($('#formulier').content);
    let auto = null;
    const form = formulier({
      auto: [(w) => w.auto, t('Vul het merk, model en bouwjaar in.')],
      km: [(w) => { const km = w.km.replace(/\D/g, ''); return km && +km <= 2000000; }, t('Vul de kilometerstand in.')],
      staat: [(w) => w.staat, t('Kies de staat van de auto.')],
      ...eisen,
    }, (w) => [groet, '', t('Ik wil graag een inruilvoorstel voor mijn auto.'), '', `${t('Auto')}: ${w.auto}`,
      ...(kenteken ? [`${t('Kenteken')}: ${streep(kenteken)}`] : []),
      `${t('Kilometerstand')}: ${getal(+w.km.replace(/\D/g, ''))} km`, `${t('Staat')}: ${S.staat[w.staat]}`,
      ...(auto?.brandstof ? [`${t('Brandstof')}: ${t(auto.brandstof)}`] : []),
      ...(auto?.apk_tot ? [`${t('APK geldig tot')}: ${datum(auto.apk_tot)}`] : []),
      ...(voor ? ['', `${t('Interesse in')}: ${voor.naam} (${voor.bouwjaar}) ${volledig(voor.link)}`] : []),
      ...extra(w), '', ...wie(w)]);
    if (kenteken) {
      form.insertAdjacentHTML('afterbegin', `<div class="inruil-auto"><p class="plaat klein-plaat"><span class="plaat-nl" aria-hidden="true">NL</span><span><span class="sr">${t('Kenteken')} </span>${streep(kenteken)}</span></p><p role="status">${bezig}</p><a href="?${voor ? `voor=${voor.id}` : ''}">${t('Ander kenteken')}</a></div>`);
      rdw(kenteken).then(([gevonden, fout]) => {
        auto = gevonden;
        const regel = $('.inruil-auto [role="status"]', form);
        if (fout) {
          regel.className = 'fout';
          regel.textContent = `${fout} ${t('U kunt de gegevens hieronder ook zelf invullen.')}`;
          return;
        }
        regel.textContent = [auto.brandstof && t(auto.brandstof), auto.kleur && t(auto.kleur), auto.apk_tot && `${t('APK tot')} ${datum(auto.apk_tot)}`].filter(Boolean).join(', ');
        if (!form.elements.auto.value) form.elements.auto.value = [auto.merk, auto.model, auto.bouwjaar].filter(Boolean).join(' ');
      });
    }
    form.insertAdjacentHTML('afterbegin', interesse);
  }

  ({ occasions, vergelijken, apk, afspraak, contact, inruilen })[document.body.dataset.pagina]?.();
})();
