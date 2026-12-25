'use strict';
// Kayitlar yalnizca bu telefonda tutulur (localStorage). Hicbir sunucuya gonderilmez.

var CATS = {
  A: [['miete','Miete / Kreditrate','Kira / Kredi taksiti'],['neben','Nebenkosten','Yan giderler (Nebenkosten)'],
      ['strom','Strom & Gas','Elektrik & Gaz'],['internet','Internet & Handy','İnternet & Telefon'],
      ['rundfunk','Rundfunkbeitrag','Yayın payı (Rundfunk)'],['versich','Versicherungen','Sigortalar'],
      ['lebens','Lebensmittel','Market / Gıda'],['drogerie','Drogerie & Haushalt','Temizlik & Ev'],
      ['auto','Auto & Tanken','Araba & Benzin'],['oepnv','ÖPNV / Deutschlandticket','Toplu taşıma'],
      ['kinder','Kinder & Schule','Çocuk & Okul'],['gesund','Gesundheit','Sağlık'],['kleidung','Kleidung','Giyim'],
      ['freizeit','Freizeit & Restaurant','Eğlence & Restoran'],['urlaub','Urlaub','Tatil'],['geschenke','Geschenke','Hediyeler'],
      ['abos','Abos & Streaming','Abonelikler'],['haustier','Haustier','Evcil hayvan'],['sparen','Sparen','Birikim'],['sonst','Sonstiges','Diğer']],
  E: [['gehalt','Gehalt','Maaş'],['gehalt2','Gehalt Partner/in','Eş maaşı'],['kindergeld','Kindergeld','Çocuk parası (Kindergeld)'],
      ['elterngeld','Elterngeld','Ebeveyn parası (Elterngeld)'],['minijob','Minijob / Nebenjob','Minijob / Ek iş'],
      ['rente','Rente','Emekli maaşı'],['steuer','Steuererstattung','Vergi iadesi'],['sonstein','Sonstige Einnahmen','Diğer gelirler']]
};

var TXT = {
  de: {title:'Monatsbudget', other:'Türkçe', A:'Ausgabe', E:'Einnahme', amount:'Betrag (€)', cat:'Kategorie',
       note:'Beschreibung (optional)', date:'Datum', save:'Speichern', pending:'Noch nicht gesendet', empty:'Keine Einträge.',
       send:'Senden', sent:'Bereits gesendet', resend:'Alle noch einmal senden', newCat:'+ Eigene Kategorie', newName:'Name der Kategorie',
       bad:'Bitte einen Betrag größer als 0 eingeben.', nocat:'Bitte den Namen der Kategorie eingeben.', saved:'Gespeichert ✓',
       shared:'Gesendet. Die Datei am PC in Downloads speichern.', del:'Eintrag löschen?', down:'Datei heruntergeladen.', fail:'Das Teilen-Menü konnte nicht geöffnet werden.'},
  tr: {title:'Aylık Bütçe', other:'Deutsch', A:'Gider', E:'Gelir', amount:'Tutar (€)', cat:'Kategori',
       note:'Açıklama (isteğe bağlı)', date:'Tarih', save:'Kaydet', pending:'Henüz gönderilmeyenler', empty:'Kayıt yok.',
       send:'Gönder', sent:'Gönderilenler', resend:'Hepsini tekrar gönder', newCat:'+ Kendi kategorim', newName:'Kategori adı',
       bad:'0’dan büyük bir tutar girin.', nocat:'Kategori adını yazın.', saved:'Kaydedildi ✓',
       shared:'Gönderildi. Bilgisayarda İndirilenler klasörüne indirin.', del:'Kayıt silinsin mi?', down:'Dosya indirildi.', fail:'Paylaşım menüsü açılamadı.'}
};

var KEY = 'monatsbudget.v1';

function load() {
  var s = null;
  try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  return s || {lang: /^de/i.test(navigator.language || '') ? 'de' : 'tr', pending: [], sent: [], own: {A: [], E: []}};
}
var state = load();
var type = 'A';

function store() { localStorage.setItem(KEY, JSON.stringify(state)); }
function $(id) { return document.getElementById(id); }
function T(k) { return TXT[state.lang][k]; }

// Gleiche Regeln wie ParseBetrag in Excel; Ergebnis in Cent, -1 = ungueltig
function parseCents(s) {
  s = String(s).replace(/[€\s]/g, '');
  if (!s || s.length > 15) return -1;
  if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(/,/g, '.');
  else {
    var p = s.lastIndexOf('.');
    if (p >= 0 && (s.length - p - 1 === 3 || s.indexOf('.') !== p)) s = s.replace(/\./g, '');
  }
  if (!/^\d*\.?\d*$/.test(s) || s === '.') return -1;
  return Math.round(parseFloat(s) * 100);
}

function today() {
  var d = new Date();
  function z(n) { return (n < 10 ? '0' : '') + n; }
  return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
}

function newId() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

function clean(s) { return String(s).replace(/[\t\r\n]+/g, ' ').trim(); }

function catLabel(t, key) {
  if (key.indexOf('c:') === 0) return key.slice(2);
  var c = CATS[t].filter(function (x) { return 'd.' + x[0] === key; })[0];
  return c ? c[state.lang === 'de' ? 1 : 2] : key;
}

function money(cents) {
  return (cents / 100).toLocaleString('de-DE', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' €';
}

function fileText(list) {
  return 'MB1\n' + list.map(function (e) {
    return [e.id, e.date, e.type, e.cat, e.cents, e.text].join('\t');
  }).join('\n') + '\n';
}

var timer = 0;
function toast(s) {
  $('msg').textContent = s;
  $('msg').style.display = 'block';
  clearTimeout(timer);
  timer = setTimeout(function () { $('msg').style.display = 'none'; }, 3500);
}

function fillCats(select) {
  var keys = CATS[type].map(function (x) { return 'd.' + x[0]; })
    .concat((state.own[type] || []).map(function (n) { return 'c:' + n; }));
  $('cat').textContent = '';
  keys.concat(['+']).forEach(function (k) {
    var o = document.createElement('option');
    o.value = k;
    o.textContent = k === '+' ? T('newCat') : catLabel(type, k);
    $('cat').appendChild(o);
  });
  var want = select || state['last' + type] || (type === 'A' ? 'd.lebens' : 'd.gehalt');
  if (keys.indexOf(want) >= 0) $('cat').value = want;
  $('newCat').hidden = true;
}

function row(e, deletable) {
  var r = document.createElement('div');
  r.className = 'row ' + e.type;
  var t = document.createElement('div');
  t.className = 't';
  t.textContent = catLabel(e.type, e.cat);
  var s = document.createElement('small');
  s.textContent = e.date.split('-').reverse().join('.') + (e.text ? ' · ' + e.text : '');
  t.appendChild(s);
  var b = document.createElement('b');
  b.textContent = (e.type === 'A' ? '− ' : '+ ') + money(e.cents);
  r.appendChild(t);
  r.appendChild(b);
  if (deletable) {
    var x = document.createElement('button');
    x.type = 'button';
    x.textContent = '×';
    x.setAttribute('aria-label', T('del'));
    x.onclick = function () {
      if (!confirm(T('del'))) return;
      state.pending = state.pending.filter(function (p) { return p.id !== e.id; });
      store();
      render();
    };
    r.appendChild(x);
  }
  return r;
}

function render() {
  $('pending').textContent = '';
  state.pending.slice().reverse().forEach(function (e) { $('pending').appendChild(row(e, true)); });
  if (!state.pending.length) $('pending').textContent = T('empty');
  $('send').textContent = T('send') + (state.pending.length ? ' (' + state.pending.length + ')' : '');
  $('send').disabled = !state.pending.length;
  $('sentBox').hidden = !state.sent.length;
  $('hSent').textContent = T('sent') + ' (' + state.sent.length + ')';
  $('sent').textContent = '';
  state.sent.slice().reverse().slice(0, 50).forEach(function (e) { $('sent').appendChild(row(e, false)); });
}

function labels() {
  document.documentElement.lang = state.lang;
  document.title = T('title');
  $('title').textContent = T('title');
  $('lang').textContent = T('other');
  $('tA').textContent = T('A');
  $('tE').textContent = T('E');
  $('lAmount').textContent = T('amount');
  $('lCat').textContent = T('cat');
  $('lNote').textContent = T('note');
  $('lDate').textContent = T('date');
  $('save').textContent = T('save');
  $('hPending').textContent = T('pending');
  $('resend').textContent = T('resend');
  $('newCat').placeholder = T('newName');
}

function setType(t) {
  type = t;
  $('tA').className = t === 'A' ? 'on' : '';
  $('tE').className = t === 'E' ? 'on' : '';
  fillCats();
}

function add(ev) {
  ev.preventDefault();
  var cents = parseCents($('amount').value);
  if (cents <= 0) { toast(T('bad')); return; }
  var cat = $('cat').value;
  if (cat === '+') {
    var name = clean($('newCat').value);
    if (!name) { toast(T('nocat')); return; }
    cat = 'c:' + name;
    if (state.own[type].indexOf(name) < 0) state.own[type].push(name);
  }
  state.pending.push({id: newId(), date: $('date').value || today(), type: type, cat: cat, cents: cents, text: clean($('note').value)});
  state['last' + type] = cat;
  store();
  $('amount').value = '';
  $('note').value = '';
  fillCats(cat);
  render();
  toast(T('saved'));
}

// Muss direkt aus dem Tippen heraus aufgerufen werden (iOS)
function deliver(list, done) {
  var stamp = new Date().toISOString().replace(/[-:.TZ]/g, '');
  var file = new File([fileText(list)], 'butce_' + stamp + '.txt', {type: 'text/plain'});
  if (navigator.canShare && navigator.canShare({files: [file]})) {
    navigator.share({files: [file]}).then(function () { done(); toast(T('shared')); }, function (err) {
      if (err && err.name !== 'AbortError') alert(T('fail') + ' (' + err.name + ')');
    });
    return;
  }
  var a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  done();
  toast(T('down'));
}

$('form').addEventListener('submit', add);
$('tA').onclick = function () { setType('A'); };
$('tE').onclick = function () { setType('E'); };
$('cat').onchange = function () { $('newCat').hidden = $('cat').value !== '+'; };
$('lang').onclick = function () {
  state.lang = state.lang === 'de' ? 'tr' : 'de';
  store();
  labels();
  fillCats();
  render();
};
$('send').onclick = function () {
  var list = state.pending.slice();
  deliver(list, function () {
    var ids = list.map(function (e) { return e.id; });
    state.pending = state.pending.filter(function (e) { return ids.indexOf(e.id) < 0; });
    state.sent = state.sent.concat(list).slice(-500);
    store();
    render();
  });
};
// Excel erkennt bereits geholte Eintraege, erneutes Senden bucht nichts doppelt
$('resend').onclick = function () { deliver(state.sent, function () {}); };

$('date').value = today();
document.addEventListener('visibilitychange', function () {
  if (!document.hidden && !$('amount').value) $('date').value = today();
});
labels();
setType('A');
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
