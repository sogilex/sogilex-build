// Sogilex Flyers, designed by AI (2026-12-21). The owner types the facts, picks photos and (optionally) says how it
// should look; Claude designs the whole flyer (Edge Function design-flyer) and changes it on request. Sogilex never
// makes up a fact; any words it adds (a theme headline, "RSVP") are listed under the preview, and "Use only my words"
// turns them off. Saved in the `flyers` table (several per person, autosave). Posts still run on the template
// engine (assets/flyers.js); flyers made with that engine open here with their facts filled in, ready to design.
(() => {
  const SUPABASE_URL = 'https://sdltqbctuieyjlujsdhj.supabase.co';
  const PUBLISHABLE_KEY = 'sb_publishable_SLyXLfw7hZQTL_xEpofo8g_XgKZZStM'; // public by design; RLS protects data
  const DESIGN_URL = `${SUPABASE_URL}/functions/v1/design-flyer`;
  const $ = (id) => document.getElementById(id);
  if (!window.supabase) { if (window.SogilexAuth) SogilexAuth.offline(); return; }
  const db = window.supabase.createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: window.SogilexAuth ? window.SogilexAuth.clientOptions() : { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
  });
  const UP = (m) => !!(window.SogilexUpgrade && window.SogilexUpgrade.offer(m));
  const TRIAL = () => !!(window.SogilexUpgrade && window.SogilexUpgrade.isTrial());
  const within = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
  async function session() { try { const { data } = await within(db.auth.getSession(), 10000); return data.session; } catch { return null; } }
  if (window.SogilexUpgrade) { SogilexUpgrade.init(db); SogilexUpgrade.trialBar('flyers'); }

  // Canvas sizes in CSS px (the same as the Edge Function). Export scale: print sizes at 150 dpi, social sizes 1:1.
  const SIZES = {
    letter: { w: 816, h: 1056, label: 'US Letter (print)', k: 150 / 96 },
    a4: { w: 794, h: 1123, label: 'A4 (print)', k: 150 / 96 },
    square: { w: 1080, h: 1080, label: 'Square (Instagram, Facebook post)', k: 1 },
    wide: { w: 1920, h: 1005, label: 'Wide (Facebook event cover)', k: 1 },
    story: { w: 1080, h: 1920, label: 'Story (phone, full screen)', k: 1 },
  };
  const KINDS = [['party', 'Birthday or party'], ['event', 'Event'], ['deal', 'Sale or special'], ['opening', 'Grand opening'],
    ['class', 'Class or sign-up'], ['notice', 'Notice or hours'], ['other', 'Something else']];
  const HINTS = {
    party: { headline: "Solána's 1st birthday", when: 'Saturday, January 9 · 1–3 PM', where: "Grandma's house", details: 'Lunch and cake\nShe loves learning toys · size 18–24 months', rsvp: 'RSVP by Dec 28: text Lex 314-555-0143', look: 'Sun theme, warm oranges and gold' },
    event: { headline: 'Fall Fish Fry', when: 'Friday, Oct 17 · 5–8 PM', where: 'St. Mark Parish Hall', details: 'Adults $12 · Kids $6\nCarry-out available', rsvp: 'Tickets at the door', look: 'Friendly, hand-lettered feel, navy and orange' },
    deal: { headline: 'Half-price wings', when: 'Every Tuesday', where: '', details: 'Dine in only\nAll flavors', rsvp: 'Come hungry', look: 'Bold and loud, red and yellow' },
    opening: { headline: 'Now open', when: 'Saturday, May 3 · 10 AM', where: '', details: 'Free coffee for the first 50 guests\nRibbon cutting at 10', rsvp: 'Come say hi', look: 'Clean and bright' },
    class: { headline: 'Beginner pottery', when: 'Thursdays in March · 6–8 PM', where: 'Clay Corner Studio', details: '4 classes · $120\nAll materials included', rsvp: 'Sign up: claycorner.com', look: 'Earthy, calm' },
    notice: { headline: 'Holiday hours', when: 'Dec 24 – Jan 2', where: '', details: 'Dec 24: 9 AM – 2 PM\nDec 25: Closed', rsvp: '', look: 'Simple and easy to read' },
    other: { headline: 'Your main words', when: 'When', where: 'Where', details: 'One detail per line', rsvp: 'What people should do', look: '' },
  };
  const MAX_PHOTOS = 4;
  const MAX_VERSIONS = 4;
  const FACT_KEYS = ['headline', 'when', 'where', 'address', 'details', 'rsvp', 'fine', 'host', 'phone', 'website'];
  const blank = () => ({
    v: 2, mode: 'ai', kind: 'party', size: 'letter', facts: Object.fromEntries(FACT_KEYS.map((k) => [k, ''])),
    look: '', exact: false, photos: [], showLogo: true, qr: { url: '', label: '' },
    html: '', htmlSize: '', designedFacts: '', added: [], ideas: [], versions: [], asks: [],
  });

  // A flyer made with the template engine (v1) keeps its facts: they move into the new boxes, ready to design.
  const STARTER_KIND = { event: 'event', special: 'deal', music: 'event', opening: 'opening', class: 'class', notice: 'notice' };
  function normalize(d) {
    if (d && d.mode === 'ai') {
      const out = { ...blank(), ...d };
      out.facts = { ...blank().facts, ...(d.facts || {}) };
      out.qr = { url: '', label: '', ...(d.qr || {}) };
      if (!SIZES[out.size]) out.size = 'letter';
      if (!SIZES[out.htmlSize]) out.htmlSize = out.html ? out.size : '';
      for (const k of ['photos', 'added', 'ideas', 'versions', 'asks']) if (!Array.isArray(out[k])) out[k] = [];
      out.photos = out.photos.filter((x) => typeof x === 'string').slice(0, MAX_PHOTOS);
      return out;
    }
    const o = d || {}; const t = (v) => String(v || '').trim(); const biz = o.biz || {};
    const out = blank();
    out.kind = /birthday|turns|party|shower|baby/i.test(t(o.headline)) ? 'party' : STARTER_KIND[o.starter] || 'other';
    out.size = SIZES[o.size] ? o.size : 'letter';
    const head = [t(o.kicker), t(o.headline), t(o.sub)].filter(Boolean);
    out.facts.headline = head.join(' · ');
    out.facts.when = t(o.when); out.facts.where = t(o.where);
    out.facts.details = [t(o.offer), ...(Array.isArray(o.details) ? o.details.map(t) : [])].filter(Boolean).join('\n');
    out.facts.rsvp = t(o.cta); out.facts.fine = t(o.fine);
    out.facts.host = t(biz.name); out.facts.phone = t(biz.phone); out.facts.website = t(biz.website); out.facts.address = t(biz.address);
    const ph = Array.isArray(o.photos) ? o.photos.map((x) => x && x.id) : o.photo ? [o.photo] : [];
    out.photos = ph.filter((x) => typeof x === 'string').slice(0, MAX_PHOTOS);
    out.showLogo = o.showLogo !== false;
    out.qr = { url: t(o.qr && o.qr.url), label: t(o.qr && o.qr.label) };
    out.fromOld = true;
    return out;
  }

  function h(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k === 'value') n.value = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) n.append(c);
    return n;
  }

  let uid = null; let flyerId = null; let flyer = blank(); let list = []; let kit = { logo: null, colors: [] };
  let photos = []; let photoBox = null; let photoBoxEl = null; let busy = false; let left = null;

  // ---------- facts that count for "the facts changed since this design" ----------
  const qrLink = () => { let u = (flyer.qr.url || '').trim(); if (!u) return ''; if (!/^https?:\/\//i.test(u)) u = 'https://' + u; try { const x = new URL(u); return /\./.test(x.hostname) && !/\s/.test(u) ? x.href : ''; } catch { return ''; } };
  const useLogo = () => !!(kit.logo && flyer.showLogo);
  function payloadFacts() {
    const f = {}; for (const k of FACT_KEYS) f[k] = String(flyer.facts[k] || '').trim();
    return { kind: flyer.kind, ...f, qr_label: qrLink() ? String(flyer.qr.label || '').trim() : '' };
  }
  const factsKey = () => JSON.stringify([payloadFacts(), flyer.look.trim(), flyer.exact, flyer.photos, useLogo(), qrLink()]);
  const anyFact = () => FACT_KEYS.some((k) => String(flyer.facts[k] || '').trim());

  // ---------- photos (the same private library as Build's "Your photos") ----------
  const photoLink = (id, thumb) => (photoBox && (thumb ? photoBox.links[id + ':t'] || photoBox.links[id] : photoBox.links[id])) || null;
  function startPhotos() {
    if (!window.SogilexPhotos || photoBoxEl) return;
    photoBoxEl = h('div', { class: 'm-photos' });
    photoBox = SogilexPhotos.mount(photoBoxEl, {
      db, uid,
      onChange: (lst) => {
        photos = lst;
        const before = flyer.photos.length;
        flyer.photos = flyer.photos.filter((id) => lst.some((p) => p.id === id));
        if (flyer.photos.length !== before) changed();
        paintPhotoPicker(); renderPreview();
      },
    });
  }
  function paintPhotoPicker() {
    const box = $('fd-photo-pick'); if (!box) return;
    const chosen = flyer.photos; const full = chosen.length >= MAX_PHOTOS;
    const name = (id) => { const p = photos.find((x) => x.id === id); return p && p.name ? p.name.trim() : ''; };
    const row = h('div', { class: 'f-chips' }, chosen.map((id, i) => h('div', { class: 'f-chip' },
      h('span', { class: 'f-chip-ph' }, h('span', { class: 'f-chip-n', text: String(i + 1) }), photoLink(id, true) ? h('img', { src: photoLink(id, true), alt: name(id) || `Photo ${i + 1}` }) : null),
      h('span', { class: 'f-chip-tools' },
        i > 0 ? h('button', { type: 'button', class: 'f-mini', 'aria-label': `Move photo ${i + 1} earlier`, text: '←', onclick: () => { chosen.splice(i - 1, 0, chosen.splice(i, 1)[0]); changed(); paintPhotoPicker(); } }) : null,
        h('button', { type: 'button', class: 'f-mini', 'aria-label': `Take photo ${i + 1} off the flyer`, text: '×', onclick: () => { chosen.splice(i, 1); changed(); paintPhotoPicker(); } })))));
    const lib = photos.filter((p) => !chosen.includes(p.id));
    box.replaceChildren(chosen.length ? row : '',
      lib.length ? h('div', { class: 'f-lib' },
        h('p', { class: 'mini', text: full ? `That's ${MAX_PHOTOS}, the most for one flyer.` : chosen.length ? 'Tap to add another:' : 'Tap your photos to put them on the flyer:' }),
        h('div', { class: 'f-lib-grid' }, lib.map((p, i) => h('button', { type: 'button', class: 'f-lib-ph', disabled: full ? true : null, 'aria-label': `Add ${(p.name || '').trim() || 'photo ' + (i + 1)} to the flyer`,
          onclick: () => { if (flyer.photos.length < MAX_PHOTOS) { flyer.photos.push(p.id); changed(); paintPhotoPicker(); } } },
        photoLink(p.id, true) ? h('img', { src: photoLink(p.id, true), alt: '' }) : h('span', { text: (p.name || '').trim() || `Photo ${i + 1}` }))))) : '');
  }

  // ---------- the editor ----------
  const titleOf = (d) => { const f = normalize(d).facts; return (f.headline || f.when || '').trim().slice(0, 60) || 'Untitled flyer'; };
  function input(obj, key, attrs) {
    const multi = attrs && attrs.rows;
    const el = h(multi ? 'textarea' : 'input', { class: 'input' + (multi ? ' mtext' : ''), type: multi ? null : 'text', ...attrs });
    el.value = obj[key] || '';
    el.addEventListener('input', () => { obj[key] = el.value; changed(); });
    return el;
  }
  const labelled = (id, text, el) => { el.id = id; return h('div', { class: 'stack fd-field' }, h('label', { class: 'mini', for: id, text }), el); };

  function renderEditor() {
    const root = $('fields'); const hint = HINTS[flyer.kind] || HINTS.other; const f = flyer.facts;
    const wrap = h('div', { class: 'mfields' });
    if (uid) {
      const sel = h('select', { class: 'mselect', 'aria-label': 'Your saved flyers', onchange: (e) => openFlyer(e.target.value) },
        list.map((r) => h('option', { value: r.id, selected: r.id === flyerId ? true : null, text: titleOf(r.id === flyerId ? flyer : r.data) })));
      wrap.append(h('div', { class: 'mgroup' }, h('h3', { text: 'Your flyers' }),
        h('div', { class: 'flyer-list' },
          list.length ? sel : h('span', { class: 'mhint', text: 'Nothing saved yet. Your flyer saves as you type.' }),
          h('button', { type: 'button', class: 'iconbtn', text: '+ New', onclick: () => newFlyer() }),
          flyerId ? h('button', { type: 'button', class: 'iconbtn', text: 'Duplicate', onclick: () => newFlyer(JSON.parse(JSON.stringify(flyer))) }) : null,
          flyerId ? h('button', { type: 'button', class: 'iconbtn danger', text: 'Delete', onclick: deleteFlyer }) : null)));
    }
    if (flyer.fromOld && !flyer.html) wrap.append(h('p', { class: 'mcheck', text: 'This flyer was made with the old editor. Your facts and photos are filled in below: press Design my flyer to get a new design.' }));

    wrap.append(h('div', { class: 'mgroup' }, h('h3', { text: "What's it for?" }),
      h('div', { class: 'choices' }, KINDS.map(([id, label]) => h('button', { type: 'button', class: 'choice', 'aria-pressed': String(flyer.kind === id),
        onclick: () => { flyer.kind = id; changed(); renderEditor(); } }, label)))));

    wrap.append(h('div', { class: 'mgroup' }, h('h3', { text: 'The facts' }),
      h('p', { class: 'mhint', text: 'Type them exactly as they should read. Sogilex never adds a date, time, place, price or name you didn\'t give. Leave a box empty and it stays off the flyer.' }),
      labelled('fd-head', 'Main words or headline (optional: leave it empty and Sogilex suggests one)', input(f, 'headline', { maxlength: '120', placeholder: hint.headline })),
      labelled('fd-when', 'When', input(f, 'when', { maxlength: '120', placeholder: hint.when })),
      labelled('fd-where', 'Where', input(f, 'where', { maxlength: '120', placeholder: hint.where || 'Name of the place' })),
      labelled('fd-addr', 'Address (optional)', input(f, 'address', { maxlength: '160', placeholder: '9981 Main St, St. Louis, MO 63123' })),
      labelled('fd-details', 'Details (optional, one per line)', input(f, 'details', { rows: '4', maxlength: '700', placeholder: hint.details })),
      labelled('fd-rsvp', 'What should people do? RSVP, call, buy tickets (optional)', input(f, 'rsvp', { maxlength: '240', placeholder: hint.rsvp || 'RSVP by…' })),
      labelled('fd-fine', 'Fine print (optional)', input(f, 'fine', { maxlength: '240', placeholder: 'e.g. 21+ · Cash only' }))));

    wrap.append(h('div', { class: 'mgroup' }, h('h3', { text: 'Host or business (optional)' }),
      input(f, 'host', { maxlength: '80', placeholder: 'Name', 'aria-label': 'Host or business name' }),
      input(f, 'phone', { maxlength: '60', placeholder: 'Phone', 'aria-label': 'Phone' }),
      input(f, 'website', { maxlength: '120', placeholder: 'Website or @instagram', 'aria-label': 'Website' }),
      kit.logo ? h('label', { class: 'mini' }, h('input', { type: 'checkbox', checked: flyer.showLogo, onchange: (e) => { flyer.showLogo = e.target.checked; changed(); } }), 'Put my logo on it') : null));

    if (uid && photoBoxEl) {
      wrap.append(h('div', { class: 'mgroup' }, h('h3', { text: 'Photos' }),
        h('p', { class: 'mhint', text: `Up to ${MAX_PHOTOS}. Sogilex looks at each one and frames it so faces and the main subject aren't cut off.` }),
        h('div', { id: 'fd-photo-pick' }), photoBoxEl));
      setTimeout(paintPhotoPicker, 0);
    }

    wrap.append(h('div', { class: 'mgroup' }, h('h3', { text: 'How should it look? (optional)' }),
      h('p', { class: 'mhint', text: 'A theme, colors, a feeling, anything. Leave it empty and Sogilex picks a look that suits the occasion and your photos.' }),
      input(flyer, 'look', { rows: '3', maxlength: '600', placeholder: hint.look || 'Warm colors, a sun theme', 'aria-label': 'How should it look?' }),
      h('label', { class: 'mini' }, h('input', { type: 'checkbox', checked: flyer.exact, onchange: (e) => { flyer.exact = e.target.checked; changed(); } }),
        'Use only my words (no headline ideas or extra lines from Sogilex)')));

    const q = flyer.qr;
    wrap.append(h('div', { class: 'mgroup' }, h('h3', { text: 'QR code (optional)' }),
      h('p', { class: 'mhint', text: 'A code phones can scan to open a web page: tickets, an RSVP form, your menu.' }),
      input(q, 'url', { maxlength: '200', placeholder: 'Web address', 'aria-label': 'QR code web address', inputmode: 'url', autocomplete: 'off', spellcheck: 'false' }),
      input(q, 'label', { maxlength: '60', placeholder: 'Line next to it, e.g. Scan to RSVP', 'aria-label': 'Line next to the QR code' })));

    const go = h('button', { type: 'button', class: 'btn fd-go', id: 'fd-go', text: flyer.html ? 'Design a new version' : 'Design my flyer', onclick: () => design() });
    wrap.append(h('div', { class: 'mgroup fd-gobox' }, go,
      h('p', { class: 'mhint', id: 'fd-left', text: leftText() }),
      h('p', { class: 'mhint mread-status', id: 'fd-status', role: 'status', 'aria-live': 'polite' })));
    root.replaceChildren(wrap);
  }
  function leftText() {
    const plan = flyer.html ? 'A new version or a change uses one design.' : 'Takes about a minute.';
    return typeof left === 'number' ? `${plan} ${left} design${left === 1 ? '' : 's'} and changes left.` : plan;
  }
  function say(text, err) { for (const id of ['fd-status', 'fd-ask-status']) { const el = $(id); if (el) { el.textContent = text; el.classList.toggle('err', !!err); } } }

  // ---------- asking Claude ----------
  async function design(instruction, opts) {
    if (busy || !uid) return;
    if (!anyFact()) { say('Fill in at least the main words, when or where first.', true); return; }
    const change = !!instruction;
    const size = (opts && opts.size) || (change ? flyer.htmlSize || flyer.size : flyer.size);
    busy = true; setBusy(true);
    say(change ? 'Changing your flyer… (about a minute)' : 'Designing your flyer… (about a minute)');
    try {
      const s = await session();
      if (!s) throw new Error('Your sign-in has expired. Sign in again.');
      const res = await fetch(DESIGN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.access_token}`, apikey: PUBLISHABLE_KEY },
        body: JSON.stringify({
          size, facts: payloadFacts(), look: flyer.look, exact: flyer.exact, photo_ids: flyer.photos,
          logo: useLogo(), logo_colors: useLogo() ? (kit.colors || []).slice(0, 4) : [], qr: !!qrLink(),
          current: change ? flyer.html : '', instruction: change ? instruction : '',
        }),
        signal: AbortSignal.timeout(360000),
      });
      let data = {}; try { data = await res.json(); } catch { /* not JSON */ }
      if (!res.ok || !data.html) throw new Error(data.error || `That didn't work (${res.status}). Please try again.`);
      if (flyer.html) flyer.versions = [{ html: flyer.html, size: flyer.htmlSize, added: flyer.added, ideas: flyer.ideas }, ...flyer.versions].slice(0, MAX_VERSIONS);
      flyer.html = data.html; flyer.htmlSize = size; flyer.size = size;
      flyer.added = Array.isArray(data.added) ? data.added : [];
      if (Array.isArray(data.ideas) && (data.ideas.length || !change)) flyer.ideas = data.ideas;
      flyer.designedFacts = factsKey(); flyer.fromOld = false;
      flyer.asks = [...flyer.asks, change ? instruction : '(new design)'].slice(-20);
      if (typeof data.left === 'number') left = data.left;
      changed(); renderEditor(); renderPreview();
      $('fd-stage').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      say(change ? 'Done. Check it over before you print or post.' : 'Here it is. Check every fact before you print or post.');
    } catch (e) { say((e && e.message) || "That didn't work. Please try again.", true); UP(e && e.message); }
    finally { busy = false; setBusy(false); }
  }
  function setBusy(on) {
    document.querySelectorAll('.fd-busy-off').forEach((b) => { b.disabled = on; });
    const go = $('fd-go'); if (go) go.disabled = on;
    $('fd-stage').classList.toggle('working', on);
  }

  // ---------- the preview: the design in a sandboxed frame (no scripts, nothing loads from elsewhere) ----------
  const FONT_FILES = {
    'EB Garamond': [['400', 'normal', 'eb-garamond-latin-400-normal'], ['400', 'italic', 'eb-garamond-latin-400-italic'], ['600', 'normal', 'eb-garamond-latin-600-normal']],
    'Playfair Display': [['600', 'normal', 'playfair-display-latin-600-normal'], ['400', 'italic', 'playfair-display-latin-400-italic']],
    'Bebas Neue': [['400', 'normal', 'bebas-neue-latin-400-normal']],
    Fraunces: [['400', 'normal', 'fraunces-latin-400-normal'], ['400', 'italic', 'fraunces-latin-400-italic'], ['600', 'normal', 'fraunces-latin-600-normal']],
    Inter: [['400', 'normal', 'inter-latin-400-normal'], ['500', 'normal', 'inter-latin-500-normal'], ['600', 'normal', 'inter-latin-600-normal']],
    Montserrat: [['600', 'normal', 'montserrat-latin-600-normal']],
    Unbounded: [['500', 'normal', 'unbounded-latin-500-normal'], ['600', 'normal', 'unbounded-latin-600-normal']],
    Anton: [['400', 'normal', 'anton-latin-400-normal']],
    'Alfa Slab One': [['400', 'normal', 'alfa-slab-one-latin-400-normal']],
    Rye: [['400', 'normal', 'rye-latin-400-normal']],
    Lobster: [['400', 'normal', 'lobster-latin-400-normal']],
    Caveat: [['600', 'normal', 'caveat-latin-600-normal'], ['700', 'normal', 'caveat-latin-700-normal']],
  };
  const FONT_BASE = new URL('../assets/fonts/', location.href).href;
  const usedFamilies = (html) => Object.keys(FONT_FILES).filter((fam) => new RegExp(fam.replace(/ /g, '\\s+'), 'i').test(html));
  const fontCache = {};
  const toDataUrl = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
  async function fontCss(html, embed) {
    let css = '';
    for (const fam of usedFamilies(html)) {
      for (const [w, st, file] of FONT_FILES[fam]) {
        let src = FONT_BASE + file + '.woff2';
        if (embed) { if (!fontCache[file]) fontCache[file] = await toDataUrl(await (await fetch(src)).blob()); src = fontCache[file]; }
        css += `@font-face{font-family:'${fam}';font-weight:${w};font-style:${st};src:url(${src}) format('woff2');}`;
      }
    }
    return css;
  }
  function qrDataUrl() {
    const url = qrLink(); if (!url || !window.qrcode) return '';
    const qr = window.qrcode(0, 'M'); qr.addData(url); qr.make();
    const n = qr.getModuleCount(); const m = 2; let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + m * 2} ${n + m * 2}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#111"/></svg>`;
    return 'data:image/svg+xml;base64,' + btoa(svg);
  }
  const BLANK = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
  const PHOTO_TAG = /sogilex:photo:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/g;
  // The design with everything it needs swapped in. embed: fonts and photos go inside it (for the picture).
  async function prepared(embed) {
    const z = SIZES[flyer.htmlSize] || SIZES.letter;
    let html = flyer.html
      .replace(/<script[\s\S]*?<\/script\s*>/gi, '').replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    const photoData = {};
    if (embed) {
      await Promise.all([...new Set([...html.matchAll(PHOTO_TAG)].map((m) => m[1]))].map(async (id) => {
        const link = photoLink(id); if (!link) return;
        try { photoData[id] = await toDataUrl(await (await fetch(link)).blob()); } catch { /* blank */ }
      }));
    }
    html = html.replace(PHOTO_TAG, (_, id) => (embed ? photoData[id] : photoLink(id)) || BLANK)
      .replace(/sogilex:logo/g, (useLogo() && kit.logo) || BLANK)
      .replace(/sogilex:qr/g, qrDataUrl() || BLANK);
    const csp = embed ? '' : `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: blob: ${SUPABASE_URL}; font-src ${location.origin}">`;
    const mark = TRIAL() && window.SogilexUpgrade
      ? `<div style="position:absolute;left:0;right:0;bottom:0;z-index:2147483647;background:rgba(255,255,255,.92);color:#222;font:500 ${Math.round(Math.min(z.w, z.h) * 0.018)}px Inter,system-ui,sans-serif;text-align:center;padding:${Math.round(Math.min(z.w, z.h) * 0.008)}px">${SogilexUpgrade.MARK}</div>` : '';
    const extra = `${csp}<style>${await fontCss(html, embed)}@page{size:${z.w}px ${z.h}px;margin:0}html,body{margin:0;padding:0;width:${z.w}px;height:${z.h}px;overflow:hidden}body{position:relative}</style>`;
    html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + extra) : html.replace(/<html[^>]*>/i, (m) => `${m}<head>${extra}</head>`);
    if (mark) html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, mark + '</body>') : html + mark;
    return html;
  }

  let frame = null; let renderSeq = 0;
  async function renderPreview() {
    const stage = $('fd-stage'); const seq = ++renderSeq;
    $('size').value = flyer.size;
    paintPanel();
    if (!flyer.html) {
      frame = null;
      stage.replaceChildren(h('div', { class: 'fd-empty' },
        h('strong', { text: 'Your flyer appears here.' }),
        h('span', { text: uid ? 'Fill in the facts, add a photo if you have one, and press Design my flyer.' : 'Sign in to design a flyer.' })));
      stage.style.height = ''; $('fit').textContent = ''; return;
    }
    const z = SIZES[flyer.htmlSize] || SIZES.letter;
    const html = await prepared(false);
    if (seq !== renderSeq) return;
    const f = h('iframe', { class: 'fd-frame', title: 'Your flyer', sandbox: 'allow-same-origin allow-modals', width: String(z.w), height: String(z.h), scrolling: 'no' });
    f.style.width = z.w + 'px'; f.style.height = z.h + 'px';
    f.addEventListener('load', () => { if (seq === renderSeq) checkFit(f, z); });
    f.srcdoc = html;
    const holder = h('div', { class: 'fd-holder' }, f);
    stage.replaceChildren(holder); frame = f;
    scalePreview();
  }
  function scalePreview() {
    const stage = $('fd-stage'); const holder = stage.querySelector('.fd-holder'); if (!holder) return;
    const z = SIZES[flyer.htmlSize] || SIZES.letter;
    const avail = stage.clientWidth - 24;
    const sticky = window.matchMedia('(min-width: 901px)').matches;
    const room = sticky ? window.innerHeight - 260 : Infinity;
    const k = Math.min(1, avail / z.w, room / z.h);
    holder.style.width = z.w + 'px'; holder.style.height = z.h + 'px'; holder.style.transform = `scale(${k})`;
    stage.style.height = Math.ceil(z.h * k + 24) + 'px';
  }
  // Anything with text that sits off the canvas, or is clipped inside its box, is reported with a one-tap fix.
  async function checkFit(f, z) {
    const fit = $('fit'); let doc;
    try { doc = f.contentDocument; } catch { return; }
    if (!doc) return;
    try { if (doc.fonts && doc.fonts.ready) await within(doc.fonts.ready, 4000); } catch { /* measure anyway */ }
    const bad = [];
    for (const el of doc.body ? doc.body.querySelectorAll('*') : []) {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (!own) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.left < -2 || r.top < -2 || r.right > z.w + 2 || r.bottom > z.h + 2) { bad.push(el.textContent.trim().slice(0, 40)); continue; }
      const cs = doc.defaultView.getComputedStyle(el);
      if (/(hidden|clip)/.test(cs.overflow + cs.overflowX + cs.overflowY) && (el.scrollHeight > el.clientHeight + 3 || el.scrollWidth > el.clientWidth + 3)) bad.push(el.textContent.trim().slice(0, 40));
    }
    if (bad.length) {
      fit.classList.add('warn');
      fit.replaceChildren(`Something may be cut off ("${bad[0]}"). `, h('button', { type: 'button', class: 'linkish fd-busy-off', text: 'Fix it', onclick: () => design(`Some text runs off the edge or is cut off (for example "${bad[0]}"). Make everything fit inside the canvas with room to spare, keeping the design the same otherwise.`) }));
    } else {
      fit.classList.remove('warn');
      fit.textContent = SIZES[flyer.htmlSize] && flyer.htmlSize !== flyer.size ? '' : flyer.htmlSize === 'letter' || flyer.htmlSize === 'a4' ? 'Fits on one page.' : 'Ready to post: use Save image.';
    }
  }

  // The panel under the preview: change requests, headline ideas, the words Sogilex added, versions.
  function paintPanel() {
    const box = $('fd-panel'); if (!box) return;
    if (!flyer.html) { box.replaceChildren(); return; }
    const kids = [];
    if (flyer.size !== flyer.htmlSize) {
      kids.push(h('p', { class: 'mcheck' }, `This design is ${SIZES[flyer.htmlSize].label}. `,
        h('button', { type: 'button', class: 'btn btn-secondary fd-busy-off', text: `Redo it as ${SIZES[flyer.size].label}`, onclick: () => design(`Recompose this same design for the new canvas: ${SIZES[flyer.size].w} x ${SIZES[flyer.size].h} px (${SIZES[flyer.size].label}). Keep the idea, words, colors and photos.`, { size: flyer.size }) }),
        ' (uses one change)'));
    }
    if (flyer.designedFacts && flyer.designedFacts !== factsKey()) {
      kids.push(h('p', { class: 'mcheck' }, 'You changed the facts, photos or look since this design. ',
        h('button', { type: 'button', class: 'btn btn-secondary fd-busy-off', text: 'Update the flyer', onclick: () => design('The facts, photos or look notes have changed. Update the flyer so it shows exactly the facts in <facts> now (add, change or remove lines to match), uses the photos listed now, and follows the look notes. Keep the rest of the design the same.') }),
        ' (uses one change)'));
    }
    const ask = h('input', { class: 'input', type: 'text', id: 'fd-ask', maxlength: '500', 'aria-label': 'What should change?', placeholder: 'Change something: "make her photo bigger", "use purple", "add a balloon border"' });
    const send = () => { const v = ask.value.trim(); if (!v) { ask.focus(); return; } design(v).then(() => { if (!$('fd-status') || !$('fd-status').classList.contains('err')) ask.value = ''; }); };
    ask.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send(); } });
    const quick = ['Make the photo bigger', 'Make the words bigger', 'Try different colors', 'Simpler, less busy'];
    kids.push(h('div', { class: 'mgroup fd-change' },
      h('h3', { text: 'Change something' }),
      h('div', { class: 'mrow' }, ask, h('button', { type: 'button', class: 'btn fd-busy-off', text: 'Change it', onclick: send })),
      h('div', { class: 'choices' }, quick.map((q) => h('button', { type: 'button', class: 'choice fd-busy-off', text: q, onclick: () => design(q) }))),
      h('p', { class: 'mhint mread-status', id: 'fd-ask-status', role: 'status', 'aria-live': 'polite' })));
    if (flyer.ideas.length && !flyer.exact) {
      kids.push(h('div', { class: 'mgroup' }, h('h3', { text: 'Other headline ideas' }),
        h('div', { class: 'choices' }, flyer.ideas.map((t) => h('button', { type: 'button', class: 'choice fd-busy-off', title: 'Use this headline (uses one change)', text: t,
          onclick: () => design(`Use this headline instead: "${t}". Keep everything else the same.`) })))));
    }
    if (flyer.added.length) {
      kids.push(h('div', { class: 'mgroup' }, h('h3', { text: 'Words Sogilex added' }),
        h('p', { class: 'mhint', text: 'These are wording, not facts: everything else is exactly what you typed. Don\'t want them? Ask for a change, or tick "Use only my words" and design a new version.' }),
        h('ul', { class: 'fd-added' }, flyer.added.map((t) => h('li', { text: t })))));
    }
    if (flyer.versions.length) {
      kids.push(h('div', { class: 'mrow' }, h('button', { type: 'button', class: 'iconbtn fd-busy-off', text: '↶ Back to the previous version', onclick: () => {
        const [prev, ...rest] = flyer.versions;
        flyer.versions = rest; flyer.html = prev.html; flyer.htmlSize = prev.size; flyer.size = prev.size; flyer.added = prev.added || []; flyer.ideas = prev.ideas || [];
        changed(); renderPreview();
      } }), h('span', { class: 'mhint', text: 'Free. Keeps the last few versions.' })));
    }
    box.replaceChildren(...kids);
  }

  // ---------- save image (PNG) and print ----------
  // The design is drawn through an SVG <foreignObject> with its fonts and photos inside, at the network's own size
  // (social) or 150 dpi (print). Chrome, Edge and Firefox; Safari may refuse (then Print or save PDF).
  async function makeImage() {
    const z = SIZES[flyer.htmlSize] || SIZES.letter;
    const html = await prepared(true);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('meta').forEach((m) => m.remove());
    const xhtml = new XMLSerializer().serializeToString(doc.documentElement);
    const W = Math.round(z.w * z.k); const H = Math.round(z.h * z.k);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${z.w} ${z.h}"><foreignObject x="0" y="0" width="${z.w}" height="${z.h}">${xhtml}</foreignObject></svg>`;
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await img.decode();
    await new Promise((r) => setTimeout(r, 200)); // embedded fonts
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    canvas.getContext('2d').drawImage(img, 0, 0, W, H);
    return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('no image'))), 'image/png'));
  }
  const imageName = () => `${titleOf(flyer).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'flyer'}-${flyer.htmlSize}.png`;
  async function saveImage() {
    if (!flyer.html) { say('Design your flyer first.', true); return; }
    if (window.SogilexUpgrade && !SogilexUpgrade.gate('export')) return;
    const btn = $('saveimg'); btn.disabled = true; const was = btn.textContent; btn.textContent = 'Making image…';
    try {
      const blob = await makeImage();
      const a = h('a', { href: URL.createObjectURL(blob), download: imageName() });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    } catch { alert("This browser couldn't make the image. Try Chrome or Edge, or use Print or save PDF instead."); }
    finally { btn.disabled = false; btn.textContent = was; }
  }
  async function printIt() {
    if (!flyer.html) { say('Design your flyer first.', true); return; }
    if (window.SogilexUpgrade && !SogilexUpgrade.gate('export')) return;
    const z = SIZES[flyer.htmlSize] || SIZES.letter;
    // A frame of its own at the paper's size, scaled to fill the page.
    const html = await prepared(false);
    const pf = h('iframe', { sandbox: 'allow-same-origin allow-modals', style: `position:fixed;left:-10000px;top:0;width:${z.w}px;height:${z.h}px;border:0`, 'aria-hidden': 'true' });
    pf.addEventListener('load', async () => {
      try { if (pf.contentDocument.fonts) await within(pf.contentDocument.fonts.ready, 4000); } catch { /* print anyway */ }
      try { pf.contentWindow.focus(); pf.contentWindow.print(); } catch { alert("Couldn't open printing here. Use Save image instead."); }
      setTimeout(() => pf.remove(), 60000);
    });
    pf.srcdoc = html; document.body.append(pf);
  }

  // ---------- saving ----------
  let saveTimer = null; let saving = null;
  function changed() {
    clearTimeout(saveTimer); saveTimer = setTimeout(save, 1200);
    if (uid) $('save-state').textContent = 'Unsaved changes';
    paintPanel();
  }
  async function save() {
    if (!uid) return;
    if (saving) await saving.catch(() => {});
    clearTimeout(saveTimer);
    $('save-state').textContent = 'Saving…';
    saving = (async () => {
      const now = new Date().toISOString();
      const data = JSON.parse(JSON.stringify(flyer));
      if (flyerId) {
        const { error } = await db.from('flyers').update({ data, updated_at: now }).eq('id', flyerId).abortSignal(AbortSignal.timeout(10000));
        if (error) throw error;
        const row = list.find((r) => r.id === flyerId); if (row) { row.data = data; row.updated_at = now; }
      } else {
        const { data: row, error } = await db.from('flyers').insert({ data }).select('id, data, updated_at').single().abortSignal(AbortSignal.timeout(10000));
        if (error) throw error;
        flyerId = row.id; list.unshift(row); renderEditor();
        if (window.SogilexUpgrade) SogilexUpgrade.refresh();
      }
    })();
    try { await saving; $('save-state').textContent = 'Saved'; }
    catch (e) {
      const m = (e && e.message) || '';
      const limit = / saved\. Delete|free trial includes|free trial has ended|your plan/i.test(m);
      $('save-state').textContent = limit ? m : /too large|check constraint/i.test(m) ? 'This flyer is too big to save. Delete an older version and try again.' : "Couldn't save. Check your connection.";
      if (limit) UP(m);
    } finally { saving = null; }
  }
  const pending = () => uid && /Unsaved|Saving/.test($('save-state').textContent);
  async function flush() { if (pending()) await save(); }
  async function openFlyer(id) {
    await flush();
    const row = list.find((r) => r.id === id); if (!row) return;
    flyerId = id; flyer = normalize(row.data || {});
    renderEditor(); renderPreview();
  }
  async function newFlyer(copy) {
    await flush();
    flyerId = null;
    const f = flyer.facts;
    flyer = copy ? normalize(copy) : { ...blank(), size: flyer.size, facts: { ...blank().facts, host: f.host, phone: f.phone, website: f.website }, showLogo: flyer.showLogo };
    $('save-state').textContent = '';
    if (copy) save();
    renderEditor(); renderPreview();
  }
  async function deleteFlyer() {
    if (!flyerId || !confirm(`Delete "${titleOf(flyer)}"? This can't be undone.`)) return;
    clearTimeout(saveTimer);
    try {
      const { error } = await db.from('flyers').delete().eq('id', flyerId);
      if (error) throw error;
      list = list.filter((r) => r.id !== flyerId);
      if (list.length) await openFlyer(list[0].id); else { flyerId = null; flyer = blank(); renderEditor(); renderPreview(); }
      $('save-state').textContent = 'Deleted';
    } catch { $('save-state').textContent = "Couldn't delete it. Try again."; }
  }
  window.addEventListener('beforeunload', (e) => { if (pending()) { save(); e.preventDefault(); } });

  // ---------- start ----------
  const sizeSel = $('size');
  sizeSel.replaceChildren(...Object.entries(SIZES).map(([id, z]) => h('option', { value: id, text: z.label })));
  sizeSel.addEventListener('change', (e) => { if (SIZES[e.target.value]) { flyer.size = e.target.value; changed(); renderPreview(); } });
  $('saveimg').addEventListener('click', saveImage);
  $('print').addEventListener('click', printIt);
  window.addEventListener('resize', scalePreview);
  $('signout').addEventListener('click', async () => { try { await within(db.auth.signOut(), 8000); } catch { /* cleared locally */ } location.reload(); });
  $('pwbtn').addEventListener('click', () => { SogilexAuth.mountPasswordForm($('pw-mount'), { client: db }); $('pwdialog').showModal(); });
  if (window.SogilexUpgrade) SogilexUpgrade.ready().then(() => { if (TRIAL() && flyer.html) renderPreview(); });

  // For automated checks only (no network): window.__flyerTest = { normalize, prepared, ... } when ?test is set.
  if (/[?&]fdtest\b/.test(location.search)) window.__flyerTest = { normalize, set: (d) => { flyer = normalize(d); renderEditor(); renderPreview(); }, get: () => flyer, makeImage, factsKey };

  (async () => {
    const s = await session();
    renderPreview();
    if (!s) {
      $('signin').hidden = false;
      SogilexAuth.mountSignIn($('signin-mount'), { client: db, redirectTo: location.href.split('#')[0], onSignedIn: () => location.reload() });
      return;
    }
    uid = s.user.id;
    if (window.SogilexBrand) kit = await SogilexBrand.load(db, uid);
    startPhotos();
    $('signout').hidden = false; $('pwbtn').hidden = false;
    try {
      const { data, error } = await db.from('flyers').select('id, data, updated_at').order('updated_at', { ascending: false }).abortSignal(AbortSignal.timeout(10000));
      if (error) throw error;
      list = data || [];
      const want = new URLSearchParams(location.search).get('open');
      const first = list.find((r) => r.id === want) || list[0];
      if (first) { flyerId = first.id; flyer = normalize(first.data || {}); $('save-state').textContent = 'Saved'; }
      else {
        try { const { data: m } = await db.from('menus').select('data').eq('user_id', uid).maybeSingle(); const md = m && m.data;
          if (md) Object.assign(flyer.facts, { host: md.name || '', phone: (md.footer && md.footer.phone) || '', website: (md.footer && md.footer.website) || '' }); } catch { /* no menu */ }
      }
    } catch { $('save-state').textContent = "Couldn't load your flyers. Refresh to try again."; }
    try { const { data: q } = await db.rpc('flyer_design_quota'); if (typeof q === 'number') left = q; } catch { /* shown after the first design */ }
    $('editor').hidden = false;
    renderEditor(); renderPreview();
  })();
})();
