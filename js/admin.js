/* ============================================================================
   admin.js — the Admin Dashboard.
   Everything you change here is saved in this browser's database (IndexedDB)
   and shows up immediately on the website in this same browser.
   To show changes to visitors, use "Export for publishing".
   ============================================================================ */
(function () {
  'use strict'

  const { auth, prefs } = window.AppStorage
  const DB = window.DB
  if (!auth.isLoggedIn()) { location.replace('login.html'); return }

  /* ================================================================ utils === */
  const $ = (s, r = document) => r.querySelector(s)
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s))
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag)
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue
      if (k === 'class') el.className = v
      else if (k === 'style') el.style.cssText = v
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v)
      else if (k === 'value' && 'value' in el) el.value = v
      else if (k === 'checked') el.checked = !!v
      else el.setAttribute(k, v === true ? '' : v)
    }
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : String(kid))
    return el
  }
  const pad = n => String(n).padStart(2, '0')
  const fmtBytes = b => (b == null ? '' : b > 1048576 * 1024 ? (b / 1073741824).toFixed(2) + ' GB' : b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB')
  const fmtDur = s => (s == null || !isFinite(s) ? '' : `${Math.floor(s / 60)}:${pad(Math.round(s % 60))}`)
  const slugify = s => (String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)) || 'item'

  function toast(msg, isErr) {
    const t = h('div', { class: 'toast' + (isErr ? ' toast--err' : '') }, msg)
    $('[data-toasts]').append(t)
    setTimeout(() => t.remove(), isErr ? 7000 : 3500)
  }

  function modal(title, content, { wide } = {}) {
    const d = h('dialog', { class: 'modal' + (wide ? ' modal--wide' : ''), 'aria-label': title })
    const close = () => { d.close(); d.remove() }
    d.append(h('div', { class: 'modal__head' }, h('h2', { class: 'h2' }, title), h('button', { class: 'icon', type: 'button', 'aria-label': 'Close', onclick: close }, '✕')),
      h('div', { class: 'modal__body' }, content))
    d.addEventListener('cancel', e => { e.preventDefault(); close() })
    d.addEventListener('click', e => { if (e.target === d) close() })
    document.body.append(d)
    d.showModal()
    return { close, el: d }
  }

  function confirmBox({ title, body, confirm = 'Confirm', danger }) {
    return new Promise(resolve => {
      let m
      const done = v => { m.close(); resolve(v) }
      m = modal(title, h('div', { class: 'stack' },
        typeof body === 'string' ? h('p', { class: 'small' }, body) : body,
        h('div', { class: 'row', style: 'justify-content:flex-end' },
          h('button', { class: 'btn btn--ghost', type: 'button', onclick: () => done(false) }, 'Cancel'),
          h('button', { class: 'btn ' + (danger ? 'btn--danger' : 'btn--gold'), type: 'button', onclick: () => done(true), autofocus: true }, confirm))))
      m.el.addEventListener('close', () => resolve(false), { once: true })
    })
  }

  function download(blob, name) {
    const a = h('a', { href: URL.createObjectURL(blob), download: name })
    document.body.append(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 60000)
  }

  /* ================================================================ data === */
  let doc

  async function save(message = 'Saved. The website in this browser is updated.') {
    try {
      await DB.saveDoc(doc)
      if (message) toast(message)
      updateStorage()
      return true
    } catch (err) {
      toast('Could not save: ' + (err.message || err), true)
      return false
    }
  }

  async function updateStorage() {
    const i = await DB.storageInfo()
    const el = $('[data-storage]')
    if (i.usage == null) { el.textContent = ''; return }
    el.textContent = `Stored in this browser: ${fmtBytes(i.usage)}${i.quota ? ` of ${fmtBytes(i.quota)}` : ''}`
  }

  /* =============================================================== media === */
  const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml', 'image/gif', 'image/x-icon', 'image/vnd.microsoft.icon']
  const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm']
  const MAX_IMAGE = 25 * 1048576
  const MAX_VIDEO = 2 * 1073741824

  function imageMeta(file) {
    return new Promise(res => {
      const img = new Image(), u = URL.createObjectURL(file)
      img.onload = () => { res({ width: img.naturalWidth || null, height: img.naturalHeight || null }); URL.revokeObjectURL(u) }
      img.onerror = () => { res({ width: null, height: null, broken: true }); URL.revokeObjectURL(u) }
      img.src = u
    })
  }
  /** Duration/size of a video plus a poster frame (JPG) taken about a third of the way in. */
  function videoMeta(file) {
    return new Promise(res => {
      const v = document.createElement('video'), u = URL.createObjectURL(file)
      let done = false
      const finish = (poster, playable = true) => {
        if (done) return; done = true
        res({ width: v.videoWidth || null, height: v.videoHeight || null, duration: isFinite(v.duration) ? v.duration : null, poster, playable })
        URL.revokeObjectURL(u)
      }
      v.muted = true; v.playsInline = true; v.preload = 'auto'
      v.onloadedmetadata = () => { v.currentTime = Math.min(1, (v.duration || 3) / 3) }
      v.onseeked = () => {
        try {
          const c = document.createElement('canvas'), k = Math.min(1, 1080 / Math.max(v.videoWidth, v.videoHeight))
          c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k)
          c.getContext('2d').drawImage(v, 0, 0, c.width, c.height)
          c.toBlob(b => finish(b), 'image/jpeg', 0.85)
        } catch { finish(null) }
      }
      v.onerror = () => finish(null, false)
      setTimeout(() => finish(null), 20000)
      v.src = u
    })
  }

  /**
   * Validate and store one file. Returns { record, poster } (poster only for videos).
   * Shows progress in `status` if given.
   */
  async function uploadFile(file, status) {
    const type = file.type || (/\.mov$/i.test(file.name) ? 'video/quicktime' : '')
    const say = t => status && (status.textContent = t)
    if (IMAGE_TYPES.includes(type)) {
      if (file.size > MAX_IMAGE) throw new Error(`${file.name}: images must be under 25 MB.`)
      say(`Saving ${file.name}…`)
      const meta = await imageMeta(file)
      if (meta.broken && type !== 'image/svg+xml') throw new Error(`${file.name} could not be read as an image.`)
      const record = await DB.addMedia(file, { name: file.name, ...meta })
      return { record }
    }
    if (VIDEO_TYPES.includes(type)) {
      if (file.size > MAX_VIDEO) throw new Error(`${file.name}: videos must be under 2 GB here. Compress it or host it online and paste the link.`)
      say(`Reading ${file.name}…`)
      const meta = await videoMeta(file)
      if (!meta.playable) toast(`${file.name} was saved, but this browser can't preview it (some .mov files need converting to MP4).`, true)
      say(`Saving ${file.name} (${fmtBytes(file.size)})…`)
      const record = await DB.addMedia(new Blob([file], { type }), { name: file.name, width: meta.width, height: meta.height, duration: meta.duration })
      let poster = null
      if (meta.poster) poster = await DB.addMedia(meta.poster, { name: file.name.replace(/\.[^.]+$/, '') + ' (poster).jpg', width: meta.width, height: meta.height })
      return { record, poster }
    }
    throw new Error(`${file.name}: unsupported file. Use JPG, PNG, WebP, SVG, MP4, MOV or WebM.`)
  }

  async function mediaThumb(ref, cls = 'thumb thumb--sq') {
    const box = h('div', { class: cls })
    if (!ref) return box
    const src = await DB.resolve(ref)
    if (!src) return box
    const isVideo = ref.startsWith('media:') ? (await DB.getMedia(ref.slice(6)))?.kind === 'video' : /\.(mp4|webm|mov)(\?|$)/i.test(ref)
    box.append(isVideo ? h('video', { src, muted: true, preload: 'metadata', playsinline: true }) : h('img', { src, alt: '', loading: 'lazy' }))
    return box
  }

  async function refName(ref) {
    if (!ref) return null
    if (ref.startsWith('media:')) return (await DB.getMedia(ref.slice(6)))?.name || 'Missing file'
    return ref.split('/').pop()
  }

  /** A field that holds one image or video reference. */
  function mediaField({ label, kind, value, onChange, help }) {
    let current = value || null
    const wrap = h('div', { class: 'field' })
    const row = h('div', { class: 'media-field' })
    const status = h('p', { class: 'tiny' })
    const input = h('input', { type: 'file', hidden: true, accept: kind === 'video' ? 'video/mp4,video/quicktime,video/webm,.mov' : 'image/*' })
    const draw = async () => {
      const thumb = await mediaThumb(current, kind === 'video' ? 'thumb' : 'thumb thumb--sq')
      row.replaceChildren(thumb,
        h('div', { class: 'media-field__info' }, h('div', { class: 'list__title' }, (await refName(current)) || h('span', { class: 'muted' }, 'None selected')), status),
        h('button', { class: 'btn btn--sm', type: 'button', onclick: () => input.click() }, 'Upload'),
        h('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => pick() }, 'Library'),
        current && h('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => set(null) }, 'Remove'))
    }
    const set = (ref, extra) => { current = ref; onChange(ref, extra); draw() }
    const pick = () => {
      const m = modal(`Choose ${kind === 'video' ? 'a video' : 'an image'}`, h('div'), { wide: true })
      mediaLibrary(m.el.querySelector('.modal__body'), { kind, onSelect: rec => { m.close(); set('media:' + rec.id, { record: rec }) } })
    }
    input.addEventListener('change', async () => {
      const f = input.files[0]; input.value = ''
      if (!f) return
      try {
        const r = await uploadFile(f, status)
        if (r.record.kind !== kind) throw new Error(`Please choose ${kind === 'video' ? 'a video' : 'an image'} file.`)
        status.textContent = 'Uploaded.'
        set('media:' + r.record.id, r)
        updateStorage()
      } catch (err) { status.textContent = ''; toast(err.message, true) }
    })
    wrap.append(h('span', { class: 'label' }, label), row, input, help && h('p', { class: 'help' }, help))
    draw()
    return wrap
  }

  /** The media library (used on its own page and as a picker). */
  async function mediaLibrary(host, { kind, onSelect } = {}) {
    let items = await DB.listMedia()
    let filter = kind || 'all', query = ''
    const grid = h('ul', { class: 'media-grid' })
    const status = h('p', { class: 'tiny', 'aria-live': 'polite' })
    const input = h('input', { type: 'file', hidden: true, multiple: true, accept: kind === 'image' ? 'image/*' : kind === 'video' ? 'video/mp4,video/quicktime,video/webm,.mov' : 'image/*,video/mp4,video/quicktime,video/webm,.mov' })
    const drop = h('p', { class: 'dropzone' }, 'Drag files here or click Upload. Images: JPG, PNG, WebP, SVG (up to 25 MB). Videos: MP4, MOV, WebM.')

    const uploadMany = async files => {
      for (const f of files) {
        try { const r = await uploadFile(f, status); items.unshift(r.record); if (r.poster && kind !== 'video') items.unshift(r.poster) }
        catch (err) { toast(err.message, true) }
      }
      status.textContent = files.length ? `Uploaded ${files.length} file${files.length > 1 ? 's' : ''}.` : ''
      draw(); updateStorage()
    }
    input.addEventListener('change', () => { uploadMany([...input.files]); input.value = '' })
    host.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('is-over') })
    host.addEventListener('dragleave', () => drop.classList.remove('is-over'))
    host.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('is-over'); uploadMany([...e.dataTransfer.files]) })

    const draw = () => {
      const list = items.filter(m => (filter === 'all' || m.kind === filter) && (!query || `${m.name} ${m.alt}`.toLowerCase().includes(query)))
      grid.replaceChildren(...(list.length ? list.map(m => {
        const box = h('div', { class: 'media-item__box' })
        DB.resolve('media:' + m.id).then(src => box.prepend(m.kind === 'video' ? h('video', { src, muted: true, preload: 'metadata', playsinline: true }) : h('img', { src, alt: '', loading: 'lazy' })))
        if (m.kind === 'video') box.append(h('span', { class: 'media-item__tag' }, fmtDur(m.duration) || 'Video'))
        return h('li', null, h('button', { class: 'media-item', type: 'button', onclick: () => (onSelect ? onSelect(m) : detail(m)) },
          box, h('span', { class: 'media-item__name' }, m.name)))
      }) : [h('li', { class: 'empty', style: 'grid-column:1/-1' }, items.length ? 'Nothing matches your search.' : 'No files yet. Upload your first one above.')]))
    }

    const detail = async m => {
      const src = await DB.resolve('media:' + m.id)
      const name = h('input', { id: 'md-name', value: m.name })
      const alt = h('input', { id: 'md-alt', value: m.alt || '' })
      const replace = h('input', { type: 'file', hidden: true, accept: m.kind === 'video' ? 'video/mp4,video/quicktime,video/webm,.mov' : 'image/*' })
      let mm
      replace.addEventListener('change', async () => {
        const f = replace.files[0]; if (!f) return
        try {
          const type = f.type || (/\.mov$/i.test(f.name) ? 'video/quicktime' : '')
          if ((m.kind === 'video') !== type.startsWith('video/')) throw new Error(`Replace a ${m.kind} with another ${m.kind}.`)
          const meta = m.kind === 'video' ? await videoMeta(f) : await imageMeta(f)
          const rec = await DB.updateMedia(m.id, { blob: new Blob([f], { type }), name: f.name, width: meta.width, height: meta.height, duration: meta.duration ?? null })
          Object.assign(m, rec)
          toast('Replaced everywhere it is used.'); mm.close(); draw(); updateStorage()
        } catch (err) { toast(err.message, true) }
      })
      mm = modal(m.kind === 'video' ? 'Video' : 'Image', h('div', { class: 'grid-2' },
        h('div', { style: 'background:var(--deep);display:grid;place-items:center;padding:8px;border-radius:2px' },
          m.kind === 'video' ? h('video', { src, controls: true, style: 'max-height:55svh' }) : h('img', { src, alt: m.alt || '', style: 'max-height:55svh;object-fit:contain' })),
        h('form', { class: 'stack', onsubmit: async e => {
          e.preventDefault()
          if (!name.value.trim()) return toast('Give the file a name.', true)
          await DB.updateMedia(m.id, { name: name.value.trim(), alt: alt.value.trim() })
          m.name = name.value.trim(); m.alt = alt.value.trim()
          toast('Saved.'); draw()
        } },
          h('div', { class: 'field' }, h('label', { for: 'md-name' }, 'Name'), name),
          m.kind === 'image' && h('div', { class: 'field' }, h('label', { for: 'md-alt' }, 'Description (alt text)'), alt, h('p', { class: 'help' }, 'Describes the image for screen readers and search engines.')),
          h('p', { class: 'tiny' }, [m.type, fmtBytes(m.size), m.width && `${m.width}×${m.height}`, m.duration && fmtDur(m.duration)].filter(Boolean).join(' · ')),
          h('div', { class: 'row' },
            h('button', { class: 'btn btn--gold', type: 'submit' }, 'Save details'),
            h('button', { class: 'btn', type: 'button', onclick: () => replace.click() }, `Replace ${m.kind}`), replace),
          h('div', { style: 'border-top:1px solid var(--line);padding-top:16px' },
            h('button', { class: 'btn btn--danger', type: 'button', onclick: async () => {
              const used = DB.mediaUsage(doc, m.id)
              const ok = await confirmBox({ title: 'Delete this file?', confirm: 'Delete permanently', danger: true,
                body: used.length ? h('div', { class: 'small' }, h('p', { class: 'err' }, 'It is still used in:'), h('ul', { style: 'list-style:disc;padding-left:20px;margin:6px 0' }, used.map(u => h('li', null, u))), h('p', null, 'Those places will show nothing until you choose another file. This cannot be undone.'))
                  : 'The file is removed from this browser. This cannot be undone.' })
              if (!ok) return
              await DB.deleteMedia(m.id)
              items = items.filter(x => x.id !== m.id)
              toast('Deleted.'); mm.close(); draw(); updateStorage()
            } }, 'Delete file')))), { wide: true })
    }

    const search = h('input', { class: 'input', type: 'search', placeholder: 'Search by name or description', 'aria-label': 'Search media', style: 'max-width:280px', oninput: e => { query = e.target.value.toLowerCase(); draw() } })
    const kinds = kind ? null : h('div', { class: 'row', role: 'group', 'aria-label': 'Filter by type' }, ['all', 'image', 'video'].map(k =>
      h('button', { class: 'tab', type: 'button', 'aria-selected': String(filter === k), onclick: e => { filter = k; $$('.tab', e.currentTarget.parentNode).forEach(b => b.setAttribute('aria-selected', String(b === e.currentTarget))); draw() } }, k === 'all' ? 'All' : k[0].toUpperCase() + k.slice(1) + 's')))
    host.replaceChildren(h('div', { class: 'stack' },
      h('div', { class: 'row' }, search, kinds, h('span', { style: 'flex:1' }), h('button', { class: 'btn btn--gold', type: 'button', onclick: () => input.click() }, kind ? `Upload ${kind}` : 'Upload files'), input),
      drop, status, grid))
    draw()
  }

  /* ========================================================== form builder === */
  const RULES = {
    email: v => !v || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) || 'Enter a valid email address.',
    url: v => !v || /^https:\/\/[^\s]+$/.test(v) || 'Use a full secure link starting with https://',
    href: v => !v || /^(#[\w-]*|https?:\/\/[^\s]+|mailto:[^\s]+|[\w./-]+\.html(#[\w-]*)?)$/.test(v) || 'Use #section (e.g. #contact) or a full https:// link.',
    phone: v => !v || /^\d{6,15}$/.test(v.replace(/[\s+-]/g, '')) || 'Digits with country code, e.g. 8801712345678.',
  }

  /**
   * Build a form for a block of website data.
   * field: { name, label, type, help, rows, max, options }
   */
  function buildForm(fields, data) {
    const getters = {}, checks = {}
    const fieldEl = f => {
      const id = 'f-' + f.name + '-' + Math.random().toString(36).slice(2, 6)
      const err = h('p', { class: 'field-err', id: id + '-err' })
      const span = ['textarea', 'image', 'video', 'lines', 'pairs', 'links'].includes(f.type) ? ' span-2' : ''
      if (f.type === 'image' || f.type === 'video') {
        let val = data[f.name] ?? null
        getters[f.name] = () => val
        return h('div', { class: 'span-2' }, mediaField({ label: f.label, kind: f.type, value: val, help: f.help, onChange: v => { val = v } }))
      }
      if (f.type === 'toggle') {
        const cb = h('input', { type: 'checkbox', id, checked: data[f.name] !== false })
        getters[f.name] = () => cb.checked
        return h('label', { class: 'toggle span-2', for: id }, cb, h('span', { class: 'toggle__ui' }), h('span', null, h('span', null, f.label), f.help && h('span', { class: 'help', style: 'display:block' }, f.help)))
      }
      if (f.type === 'lines') {
        const ta = h('textarea', { id, rows: f.rows || 4, value: (data[f.name] || []).join('\n') })
        getters[f.name] = () => ta.value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, f.max || 20)
        return h('div', { class: 'field' + span }, h('label', { for: id }, f.label), ta, h('p', { class: 'help' }, f.help || 'One per line.'))
      }
      if (f.type === 'pairs' || f.type === 'links') {
        const keys = f.type === 'links' ? ['label', 'href'] : ['title', 'description']
        const names = f.type === 'links' ? ['Label', 'Link (#section or https://)'] : [f.first || 'Title', f.second || 'Description']
        let rows = (data[f.name] || []).map(r => ({ ...r }))
        const box = h('div', { class: 'stack', style: 'gap:8px' })
        const draw = () => {
          box.replaceChildren(...rows.map((r, i) => h('div', { style: 'display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr) auto;gap:8px' },
            h('input', { class: 'input', 'aria-label': `${names[0]} ${i + 1}`, placeholder: names[0], value: r[keys[0]] || '', oninput: e => { r[keys[0]] = e.target.value } }),
            h('input', { class: 'input', 'aria-label': `${names[1]} ${i + 1}`, placeholder: names[1], value: r[keys[1]] || '', oninput: e => { r[keys[1]] = e.target.value } }),
            h('div', { class: 'row', style: 'gap:0;flex-wrap:nowrap' },
              h('button', { class: 'icon', type: 'button', 'aria-label': 'Move up', disabled: i === 0, onclick: () => { [rows[i - 1], rows[i]] = [rows[i], rows[i - 1]]; draw() } }, '↑'),
              h('button', { class: 'icon', type: 'button', 'aria-label': `Remove ${i + 1}`, onclick: () => { rows.splice(i, 1); draw() } }, '✕')))),
            rows.length < (f.max || 8) ? h('button', { class: 'btn btn--sm btn--ghost', type: 'button', style: 'justify-self:start', onclick: () => { rows.push({ [keys[0]]: '', [keys[1]]: '' }); draw() } }, '+ Add') : '')
        }
        draw()
        getters[f.name] = () => rows.map(r => ({ [keys[0]]: (r[keys[0]] || '').trim(), [keys[1]]: (r[keys[1]] || '').trim() })).filter(r => r[keys[0]])
        if (f.type === 'links') checks[f.name] = () => { const bad = getters[f.name]().find(r => RULES.href(r.href) !== true); return bad ? `“${bad.label}”: ${RULES.href(bad.href)}` : true }
        return h('fieldset', { class: 'field span-2', style: 'border:0;padding:0;margin:0' }, h('legend', { class: 'label', style: 'margin-bottom:6px' }, f.label), box, err, f.help && h('p', { class: 'help' }, f.help))
      }
      if (f.type === 'select') {
        const sel = h('select', { id }, f.options.map(o => h('option', { value: o.value }, o.label)))
        sel.value = data[f.name] ?? f.options[0]?.value ?? ''
        getters[f.name] = () => sel.value
        return h('div', { class: 'field' + span }, h('label', { for: id }, f.label), sel, f.help && h('p', { class: 'help' }, f.help))
      }
      const input = f.type === 'textarea'
        ? h('textarea', { id, rows: f.rows || 3, maxlength: f.max || null, value: data[f.name] ?? '', 'aria-describedby': id + '-err' })
        : h('input', { id, type: f.type === 'email' ? 'email' : f.type === 'url' ? 'url' : 'text', maxlength: f.max || null, value: data[f.name] ?? '', placeholder: f.placeholder || null, 'aria-describedby': id + '-err' })
      getters[f.name] = () => input.value.trim()
      const rule = RULES[f.type === 'text' || f.type === 'textarea' ? f.rule : f.type]
      if (rule || f.required) {
        checks[f.name] = () => {
          const v = input.value.trim()
          const r = f.required && !v ? `Add ${f.label.toLowerCase()}.` : rule ? rule(v) : true
          input.setAttribute('aria-invalid', String(r !== true)); err.textContent = r === true ? '' : r
          return r
        }
        input.addEventListener('blur', () => { if (input.value) checks[f.name]() })
      }
      return h('div', { class: 'field' + span }, h('label', { for: id }, f.label, f.optional && h('span', { class: 'opt' }, ' (optional)')), input, err, f.help && h('p', { class: 'help' }, f.help))
    }
    const el = h('div', { class: 'grid-2' }, fields.map(f => f.type === 'heading'
      ? h('h3', { class: 'label span-2', style: 'margin-top:8px;padding-top:16px;border-top:1px solid var(--line)' }, f.label)
      : fieldEl(f)))
    return {
      el,
      values() { return Object.fromEntries(Object.entries(getters).map(([k, g]) => [k, g()])) },
      validate() {
        const errors = Object.entries(checks).map(([k, c]) => [k, c()]).filter(([, r]) => r !== true)
        if (errors.length) { toast(typeof errors[0][1] === 'string' ? errors[0][1] : 'Please fix the highlighted fields.', true); el.querySelector('[aria-invalid="true"]')?.focus() }
        return !errors.length
      },
    }
  }

  /* ========================================================== definitions === */
  const ACCENT = 'Wrap a word in *asterisks* to show it in gold. Text in [brackets] shows as a placeholder to fill in later.'
  const BLOCKS = {
    hero: { title: 'Hero', help: 'The first screen visitors see.', fields: [
      { name: 'eyebrow', label: 'Small label above the headline', type: 'text', max: 120 },
      { name: 'headline', label: 'Website headline', type: 'textarea', rows: 2, max: 140, help: ACCENT + ' A sentence ending with “.” starts a new line.' },
      { name: 'description', label: 'Short introduction', type: 'textarea', rows: 3, max: 400 },
      { name: 'primaryLabel', label: 'Main button text', type: 'text', max: 40 }, { name: 'primaryHref', label: 'Main button link', type: 'href', help: '#contact, #work or a full https:// link' },
      { name: 'secondaryLabel', label: 'Second link text', type: 'text', max: 40 }, { name: 'secondaryHref', label: 'Second link target', type: 'href' },
    ] },
    showreel: { title: 'Showreel', help: 'A large video player section. The hero also gets a “Watch showreel” link.', fields: [
      { name: 'eyebrow', label: 'Small label', type: 'text', max: 60 }, { name: 'title', label: 'Section title', type: 'text', max: 120, help: ACCENT },
      { name: 'description', label: 'Description', type: 'textarea', rows: 2, max: 300 },
      { name: 'video', label: 'Showreel video', type: 'video', help: 'Horizontal 16:9 works best.' },
      { name: 'poster', label: 'Poster image (shown before playing)', type: 'image' },
    ] },
    work: { title: 'Video showcase', help: 'Short and long form rows. Projects are managed under Projects.', fields: [
      { name: 'eyebrow', label: 'Small label', type: 'text', max: 60 }, { name: 'title', label: 'Section title', type: 'text', max: 120, help: ACCENT },
      { name: 'shortTitle', label: 'Short form heading', type: 'text', max: 120, help: ACCENT }, { name: 'longTitle', label: 'Long form heading', type: 'text', max: 120, help: ACCENT },
      { name: 'description', label: 'Description', type: 'textarea', rows: 2, max: 300 },
      { name: 'ctaText', label: 'Line under the grid', type: 'text', max: 80 }, { name: 'ctaLabel', label: 'Link text', type: 'text', max: 40 }, { name: 'ctaHref', label: 'Link target', type: 'href' },
      { name: 'emptyText', label: 'Text when no projects are published', type: 'text', max: 120 },
    ] },
    servicesSection: { title: 'Services (heading)', help: 'The services themselves are managed under Services.', fields: [
      { name: 'eyebrow', label: 'Small label', type: 'text', max: 60 }, { name: 'title', label: 'Section title', type: 'text', max: 120, help: ACCENT },
      { name: 'description', label: 'Description', type: 'textarea', rows: 2, max: 300 }, { name: 'includedLabel', label: 'Label before the short “included” list', type: 'text', max: 60 },
    ] },
    about: { title: 'About me', help: 'Your introduction and profile photo.', fields: [
      { name: 'eyebrow', label: 'Small label', type: 'text', max: 60 },
      { name: 'portrait', label: 'Profile photo', type: 'image', help: 'Portrait shape (4:5), at least 1000 × 1250 px.' },
      { name: 'statement', label: 'Statement', type: 'textarea', rows: 2, max: 160, help: ACCENT },
      { name: 'bio', label: 'Introduction & experience', type: 'textarea', rows: 5, max: 800 },
      { name: 'principles', label: 'Editing philosophy', type: 'pairs', first: 'Principle', second: 'One line about it', max: 4 },
      { name: 'skills', label: 'Skills', type: 'lines', max: 12 }, { name: 'software', label: 'Software', type: 'lines', max: 10 },
    ] },
    processSection: { title: 'Process (heading)', help: 'The steps are managed under Process.', fields: [
      { name: 'eyebrow', label: 'Small label', type: 'text', max: 60 }, { name: 'title', label: 'Section title', type: 'text', max: 120, help: ACCENT },
      { name: 'note', label: 'Line under the steps', type: 'textarea', rows: 2, max: 240 },
      { name: 'ctaLabel', label: 'Button text', type: 'text', max: 40 }, { name: 'ctaHref', label: 'Button link', type: 'href' },
    ] },
    testimonialsSection: { title: 'Testimonials (heading)', help: 'Testimonials are managed under Testimonials.', fields: [
      { name: 'eyebrow', label: 'Small label', type: 'text', max: 60 }, { name: 'title', label: 'Section title', type: 'text', max: 120, help: ACCENT },
    ] },
    contact: { title: 'Contact', help: 'Email, Instagram and WhatsApp are under Settings.', fields: [
      { name: 'eyebrow', label: 'Small label', type: 'text', max: 60 }, { name: 'title', label: 'Section title', type: 'text', max: 120, help: ACCENT },
      { name: 'description', label: 'Invitation text', type: 'textarea', rows: 2, max: 300 },
      { name: 'ctaLabel', label: 'Gold button text', type: 'text', max: 40, help: 'Opens your booking link (Settings) or jumps to the form.' },
      { name: 'projectTypes', label: 'Project types in the form', type: 'lines', max: 10 },
      { name: 'submitLabel', label: 'Send button text', type: 'text', max: 40 }, { name: 'successMessage', label: 'Message after sending', type: 'text', max: 200 },
    ] },
    navigation: { title: 'Navigation', help: 'The menu at the top of the website.', fields: [
      { name: 'brandName', label: 'Name shown top-left', type: 'text', max: 60, required: true },
      { name: 'links', label: 'Menu links', type: 'links', max: 8 },
      { name: 'ctaLabel', label: 'Gold button text', type: 'text', max: 40 }, { name: 'ctaHref', label: 'Gold button link', type: 'href' },
    ] },
    footer: { title: 'Footer', help: 'Social links and copyright text are under Settings.', fields: [
      { name: 'brandName', label: 'Large name in the footer', type: 'text', max: 60 }, { name: 'tagline', label: 'Line next to the copyright', type: 'text', max: 120 },
    ] },
  }
  const SETTINGS_FIELDS = [
    { type: 'heading', label: 'Identity' },
    { name: 'siteTitle', label: 'Website name', type: 'text', max: 80, required: true },
    { name: 'logo', label: 'Logo', type: 'image', help: 'Optional. Without a logo the menu shows your name as text.' },
    { name: 'favicon', label: 'Favicon (browser tab icon)', type: 'image', help: 'Square PNG or SVG, at least 64 × 64 px.' },
    { type: 'heading', label: 'Search engines' },
    { name: 'seoTitle', label: 'SEO title', type: 'text', max: 70, help: 'Shown in Google and the browser tab. About 50–60 characters.' },
    { name: 'seoDescription', label: 'SEO description', type: 'textarea', rows: 3, max: 170, help: 'Shown under your title in Google. About 150 characters.' },
    { type: 'heading', label: 'Contact' },
    { name: 'contactEmail', label: 'Contact email', type: 'email', help: 'The contact form sends inquiries to this address.' },
    { name: 'bookingUrl', label: 'Booking link (Calendly / Cal.com)', type: 'url' },
    { name: 'whatsappNumber', label: 'WhatsApp number', type: 'phone', help: 'Digits with country code, e.g. 8801712345678.' },
    { name: 'whatsappDisplay', label: 'WhatsApp number as displayed', type: 'text', placeholder: '+880 1712 345678' },
    { type: 'heading', label: 'Social media' },
    { name: 'instagramHandle', label: 'Instagram handle', type: 'text', placeholder: '@yourhandle' },
    { name: 'instagramUrl', label: 'Instagram URL', type: 'url' }, { name: 'linkedinUrl', label: 'LinkedIn URL', type: 'url' }, { name: 'youtubeUrl', label: 'YouTube URL', type: 'url' },
    { type: 'heading', label: 'Footer & time zone' },
    { name: 'copyright', label: 'Copyright text', type: 'text', max: 120, help: '{year} becomes the current year.' },
    { name: 'timezoneLabel', label: 'City next to the clock', type: 'text', max: 40 },
    { name: 'timezone', label: 'Time zone', type: 'text', max: 60, help: 'e.g. Asia/Dhaka' },
  ]
  const SECTION_LABELS = { hero: 'Hero', showreel: 'Showreel', work: 'Selected work', services: 'Services', about: 'About me', process: 'Process', testimonials: 'Testimonials', contact: 'Contact' }
  const COLLECTIONS = {
    services: { title: 'Services', noun: 'service', help: 'Main services appear as large rows; “included” items appear as one short line underneath.', titleKey: 'title', subKey: 'kind', fields: [
      { name: 'kind', label: 'Type', type: 'select', options: [{ value: 'service', label: 'Main service (large row)' }, { value: 'included', label: 'Included in every edit (short list)' }] },
      { name: 'title', label: 'Name', type: 'text', max: 80, required: true },
      { name: 'description', label: 'Description', type: 'textarea', rows: 3, max: 300, help: 'Only shown for main services.' },
    ] },
    process: { title: 'Process', noun: 'step', help: 'The steps of working with you, shown in this order.', titleKey: 'title', subKey: 'description', fields: [
      { name: 'title', label: 'Step name', type: 'text', max: 60, required: true },
      { name: 'description', label: 'Description', type: 'textarea', rows: 3, max: 300, help: 'Text in [brackets] shows as a placeholder to fill in later.' },
    ] },
    testimonials: { title: 'Testimonials', noun: 'testimonial', help: 'Real client feedback only. The section appears once at least one testimonial is visible.', titleKey: 'name', subKey: 'quote', fields: [
      { name: 'quote', label: 'What the client said', type: 'textarea', rows: 4, max: 600, required: true, help: 'Use their exact words.' },
      { name: 'name', label: 'Client name', type: 'text', max: 80, required: true },
      { name: 'role', label: 'Role / business', type: 'text', max: 120, optional: true },
      { name: 'platform', label: 'Platform or handle', type: 'text', max: 80, optional: true },
      { name: 'photo', label: 'Photo or logo', type: 'image' },
    ] },
  }

  /* =============================================================== views === */
  const NAV = [
    ['', [['overview', 'Overview']]],
    ['Portfolio', [['projects', 'Projects'], ['media', 'Media library']]],
    ['Website', [['content', 'Page text'], ['sections', 'Sections'], ['services', 'Services'], ['process', 'Process'], ['testimonials', 'Testimonials'], ['settings', 'Settings']]],
    ['Data', [['publish', 'Backup & publish'], ['account', 'Account & password']]],
  ]

  function pageHead(title, desc, ...actions) {
    return h('div', { class: 'page-head' }, h('div', null, h('h1', { class: 'h1' }, title), desc && h('p', null, desc)), actions.length ? h('div', { class: 'row' }, actions) : null)
  }
  const updown = (i, n, move, label) => h('div', { class: 'updown' },
    h('button', { class: 'icon', type: 'button', 'aria-label': `Move ${label} up`, disabled: i === 0, onclick: () => move(i, -1) }, '↑'),
    h('button', { class: 'icon', type: 'button', 'aria-label': `Move ${label} down`, disabled: i === n - 1, onclick: () => move(i, 1) }, '↓'))
  const catName = id => doc.categories.find(c => c.id === id)?.name || 'No category'
  const sortedProjects = () => doc.projects.slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0))

  const VIEWS = {
    async overview(v) {
      const ps = doc.projects, pub = ps.filter(p => p.published).length
      const media = await DB.listMedia()
      const info = await DB.storageInfo()
      const lastBackup = prefs.get('lastBackup')
      v.append(pageHead('Overview', 'Manage your whole portfolio here. Everything saves in this browser instantly.'),
        h('div', { class: 'stats' }, [
          ['Projects', ps.length, '#projects'], ['Published', pub, '#projects'], ['Drafts', ps.length - pub, '#projects'],
          ['Testimonials', (doc.testimonials || []).length, '#testimonials'], ['Media files', media.length, '#media'], ['Storage used', info.usage != null ? fmtBytes(info.usage) : '—', '#publish'],
        ].map(([l, n, href]) => h('a', { class: 'stat', href }, h('b', null, n), h('span', { class: 'label' }, l)))),
        h('div', { class: 'grid-2', style: 'align-items:start' },
          h('section', { class: 'panel stack' }, h('h2', { class: 'h2' }, 'Quick actions'),
            h('a', { class: 'btn btn--gold', href: '#project/new' }, 'Add new project'),
            h('a', { class: 'btn', href: '#media' }, 'Upload media'),
            h('a', { class: 'btn', href: '#content' }, 'Edit page text'),
            h('a', { class: 'btn', href: '#settings' }, 'Contact details & social links')),
          h('section', { class: 'panel stack' }, h('h2', { class: 'h2' }, 'Keep your work safe'),
            h('p', { class: 'small' }, 'Your content lives in this browser on this computer. It does not sync to other devices, and clearing your browser data deletes it.'),
            h('p', { class: 'small' }, 'Last backup: ', h('strong', null, lastBackup ? new Date(lastBackup).toLocaleString() : 'never')),
            !info.persisted && h('button', { class: 'btn btn--sm', type: 'button', onclick: async () => { const ok = await DB.requestPersistence(); toast(ok ? 'This browser will now keep your data unless you delete it.' : 'The browser did not allow permanent storage. Make regular backups.', !ok); render() } }, 'Ask browser to keep data permanently'),
            h('a', { class: 'btn btn--gold', href: '#publish' }, 'Back up or publish'))),
        doc.projects.some(p => p.sample) && h('p', { class: 'notice', style: 'margin-top:24px' }, 'Your site still shows sample projects. Add your own under Projects, then use “Remove sample projects”.'))
    },

    projects(v) {
      const list = sortedProjects()
      const move = (i, d) => { const a = sortedProjects(); [a[i], a[i + d]] = [a[i + d], a[i]]; a.forEach((p, n) => { p.order = n }); save('Order saved.').then(render) }
      const ul = h('ul', { class: 'list' })
      list.forEach((p, i) => {
        const thumb = h('a', { class: 'thumb', href: `#project/${p.id}`, 'aria-label': `Edit ${p.title}` })
        mediaThumb(p.thumbnail || p.video, 'thumb').then(t => thumb.replaceWith(Object.assign(t, { onclick: () => { location.hash = `project/${p.id}` }, style: 'cursor:pointer' })))
        ul.append(h('li', null, updown(i, list.length, move, p.title), thumb,
          h('div', { class: 'list__main' }, h('a', { class: 'list__title', href: `#project/${p.id}` }, p.title || '(untitled)'),
            h('p', { class: 'list__sub' }, [catName(p.category), p.duration, p.featured && 'Featured', p.showInHero && 'In hero', !p.video && 'No video'].filter(Boolean).join(' · '))),
          h('span', { class: 'badge' + (p.published ? ' badge--live' : '') }, p.published ? 'Published' : 'Draft'),
          h('div', { class: 'row' },
            h('a', { class: 'btn btn--sm', href: `#project/${p.id}` }, 'Edit'),
            h('button', { class: 'btn btn--sm ' + (p.published ? 'btn--ghost' : 'btn--gold'), type: 'button', onclick: () => { p.published = !p.published; p.updatedAt = new Date().toISOString(); save(p.published ? `“${p.title}” is published.` : `“${p.title}” is now a draft.`).then(render) } }, p.published ? 'Unpublish' : 'Publish'),
            h('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => {
              const copy = { ...DB.clone(p), id: DB.uid('p'), title: `${p.title} (copy)`, slug: undefined, published: false, featured: false, sample: false, order: doc.projects.length }
              doc.projects.push(copy); save('Duplicated as a draft.').then(() => { location.hash = `project/${copy.id}` })
            } }, 'Duplicate'),
            h('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: async () => {
              if (!(await confirmBox({ title: `Delete “${p.title}”?`, body: 'The project is removed. Its video and thumbnail stay in the media library. This cannot be undone.', confirm: 'Delete project', danger: true }))) return
              doc.projects = doc.projects.filter(x => x.id !== p.id); save('Project deleted.').then(render)
            } }, 'Delete'))))
      })
      const samples = doc.projects.filter(p => p.sample).length
      v.append(pageHead('Projects', 'Your portfolio videos. Only published projects appear on the website, in this order.',
        samples ? h('button', { class: 'btn', type: 'button', onclick: async () => {
          if (!(await confirmBox({ title: 'Remove sample projects?', body: `This removes the ${samples} sample project${samples > 1 ? 's' : ''} that came with the site. Your own projects stay.`, confirm: 'Remove samples', danger: true }))) return
          doc.projects = doc.projects.filter(p => !p.sample); save('Sample projects removed.').then(render)
        } }, 'Remove sample projects') : null,
        h('a', { class: 'btn btn--gold', href: '#project/new' }, 'Add new project')),
        h('div', { class: 'editor' }, list.length ? ul : h('div', { class: 'empty' }, 'No projects yet. ', h('a', { href: '#project/new', class: 'gold' }, 'Add your first project')), categoriesPanel()))
    },

    async project(v, id) {
      const isNew = id === 'new'
      const p = isNew
        ? { id: DB.uid('p'), title: '', description: '', goal: '', highlights: [], result: '', category: '', duration: '', aspect: '9:16', video: null, thumbnail: null, featured: false, showInHero: false, published: false, order: doc.projects.length }
        : doc.projects.find(x => x.id === id)
      if (!p) { v.append(h('div', { class: 'empty' }, 'Project not found. ', h('a', { href: '#projects', class: 'gold' }, 'Back to projects'))); return }
      let video = p.video, thumbnail = p.thumbnail
      const preview = h('div', { class: 'preview-card__media' })
      const pTitle = h('p'), pMeta = h('p', { class: 'tiny' })
      const form = buildForm([
        { name: 'title', label: 'Project title', type: 'text', max: 140, required: true, placeholder: 'e.g. Founder story for a fitness coach' },
        { name: 'category', label: 'Category', type: 'select', help: 'Choose Short-form or Long-form for the matching row. Other categories use the video shape.', options: [{ value: '', label: 'No category' }, ...doc.categories.map(c => ({ value: c.id, label: c.name }))] },
        { name: 'duration', label: 'Duration', type: 'text', max: 8, placeholder: '0:45', help: 'Filled in from the video automatically.' },
        { name: 'aspect', label: 'Shape', type: 'select', options: [{ value: '9:16', label: 'Vertical 9:16' }, { value: '16:9', label: 'Horizontal 16:9' }, { value: '1:1', label: 'Square 1:1' }, { value: '4:5', label: 'Portrait 4:5' }] },
        { name: 'result', label: 'Result', type: 'text', max: 80, optional: true, placeholder: 'e.g. 120K views', help: 'Only real, provable results.' },
        { name: 'description', label: 'Description', type: 'textarea', rows: 3, max: 600, help: 'One or two sentences. Shown on the featured slot and in the player.' },
        { name: 'goal', label: 'The goal', type: 'textarea', rows: 2, max: 400, help: 'What the client needed (optional).' },
        { name: 'highlights', label: 'What I did', type: 'lines', max: 8, help: 'One point per line, e.g. “Hook rebuilt in the first 2 seconds”.' },
        { name: 'featured', label: 'Featured project (legacy)', type: 'toggle', help: 'The new showcase uses equal-sized cards; this setting no longer changes the layout.' },
        { name: 'showInHero', label: 'Introduction / Hero only', type: 'toggle', help: 'Shows only in the hero, never in the Short or Long Form rows. Only one introduction is used.' },
      ], { ...p, featured: !!p.featured, showInHero: !!p.showInHero })
      const durInput = form.el.querySelector('[id^="f-duration"]')
      const aspectSel = form.el.querySelector('[id^="f-aspect"]')

      const drawPreview = async () => {
        const vals = form.values()
        preview.style.aspectRatio = vals.aspect.replace(':', ' / ')
        const src = await DB.resolve(thumbnail || video)
        const isVid = !thumbnail && video
        preview.replaceChildren(src ? (isVid ? h('video', { src, muted: true, preload: 'metadata' }) : h('img', { src, alt: '' })) : h('span', { class: 'label', style: 'position:absolute;inset:0;display:grid;place-items:center' }, 'No video yet'))
        pTitle.textContent = vals.title || 'Project title'
        pMeta.textContent = [vals.category ? catName(vals.category) : '', vals.duration, vals.result].filter(Boolean).join(' · ')
      }
      form.el.addEventListener('input', drawPreview); form.el.addEventListener('change', drawPreview)

      const videoField = mediaField({ label: 'Project video', kind: 'video', value: video, help: 'MP4 works everywhere. MOV and WebM work in most browsers.', onChange: (ref, extra) => {
        video = ref
        const rec = extra?.record
        if (rec?.duration && !durInput.value) durInput.value = fmtDur(rec.duration)
        if (rec?.width && rec?.height) aspectSel.value = rec.width > rec.height * 1.2 ? '16:9' : rec.height > rec.width * 1.2 ? '9:16' : '1:1'
        if (extra?.poster && !thumbnail) { thumbnail = 'media:' + extra.poster.id; thumbField.replaceWith(thumbField = makeThumbField()) }
        drawPreview()
      } })
      const makeThumbField = () => mediaField({ label: 'Thumbnail', kind: 'image', value: thumbnail, help: 'Shown before the video plays. A frame from your video is used automatically if you don’t upload one.', onChange: ref => { thumbnail = ref; drawPreview() } })
      let thumbField = makeThumbField()

      const commit = async publish => {
        if (!form.validate()) return
        const vals = form.values()
        if (vals.duration && !/^\d{1,2}:[0-5]\d(:[0-5]\d)?$/.test(vals.duration)) return toast('Write the duration like 0:45.', true)
        if (publish && !video) return toast('Add a video before publishing.', true)
        Object.assign(p, vals, { video, thumbnail, updatedAt: new Date().toISOString(), sample: false })
        if (publish !== null) p.published = publish
        if (p.featured) doc.projects.forEach(x => { if (x !== p) x.featured = false })
        if (p.showInHero) doc.projects.forEach(x => { if (x !== p) x.showInHero = false })
        if (isNew) { p.createdAt = p.updatedAt; doc.projects.push(p) }
        await save(p.published ? 'Saved and published. It’s on your website (in this browser).' : 'Saved as a draft. Not shown on the website.')
        if (isNew) location.hash = `project/${p.id}`
        else render()
      }
      v.append(
        h('a', { href: '#projects', class: 'tiny', style: 'display:inline-block;margin-bottom:12px;text-decoration:none' }, '← All projects'),
        pageHead(isNew ? 'New project' : p.title || 'Edit project', isNew ? 'Upload the video, add the details, then publish.' : null),
        h('form', { class: 'editor', novalidate: true, onsubmit: e => { e.preventDefault(); commit(false) } },
          h('div', { class: 'stack' },
            h('section', { class: 'panel stack' }, h('h2', { class: 'h2' }, 'Video & thumbnail'), videoField, thumbField),
            h('section', { class: 'panel' }, h('h2', { class: 'h2', style: 'margin-bottom:16px' }, 'Details'), form.el)),
          h('aside', { class: 'editor__side' },
            h('section', { class: 'panel preview-card' }, h('span', { class: 'label' }, 'Preview'), preview, pTitle, pMeta),
            h('section', { class: 'panel stack', style: 'gap:8px' },
              h('div', { class: 'row', style: 'justify-content:space-between' }, h('span', { class: 'label' }, 'Status'), h('span', { class: 'badge' + (p.published ? ' badge--live' : '') }, p.published ? 'Published' : 'Draft')),
              h('button', { class: 'btn btn--gold', type: 'button', onclick: () => commit(true) }, p.published ? 'Save & keep published' : 'Save & publish'),
              h('button', { class: 'btn', type: 'submit' }, p.published ? 'Save as draft (unpublish)' : 'Save draft'),
              !isNew && h('a', { class: 'btn', href: 'index.html?preview=1#work', target: '_blank', rel: 'noopener' }, 'Preview on site ↗'),
              !isNew && h('button', { class: 'btn btn--ghost', type: 'button', onclick: async () => {
                if (!(await confirmBox({ title: 'Delete this project?', body: 'It is removed from the website. The video stays in the media library.', confirm: 'Delete project', danger: true }))) return
                doc.projects = doc.projects.filter(x => x.id !== p.id); await save('Project deleted.'); location.hash = 'projects'
              } }, 'Delete project')))))
      drawPreview()
    },

    async media(v) {
      v.append(pageHead('Media library', 'All your images and videos. Click a file to rename it, add a description, replace it or delete it.'))
      const host = h('div'); v.append(host)
      await mediaLibrary(host)
    },

    content(v, key) {
      const keys = Object.keys(BLOCKS)
      key = BLOCKS[key] ? key : prefs.get('contentTab', 'hero')
      if (!BLOCKS[key]) key = 'hero'
      prefs.set('contentTab', key)
      const b = BLOCKS[key]
      const form = buildForm(b.fields, doc[key] || {})
      v.append(pageHead('Page text', 'Headings, descriptions and buttons for every part of your website.'),
        h('div', { class: 'tabs', role: 'tablist' }, keys.map(k => h('a', { class: 'tab', role: 'tab', href: `#content/${k}`, 'aria-selected': String(k === key), style: 'display:inline-flex;align-items:center;text-decoration:none' }, BLOCKS[k].title))),
        h('form', { class: 'panel', novalidate: true, onsubmit: async e => {
          e.preventDefault()
          if (!form.validate()) return
          doc[key] = { ...(doc[key] || {}), ...form.values() }
          await save()
        } },
          h('h2', { class: 'h2' }, b.title), h('p', { class: 'help', style: 'margin:4px 0 20px' }, b.help), form.el,
          h('div', { class: 'row', style: 'margin-top:24px' },
            h('button', { class: 'btn btn--gold', type: 'submit' }, 'Save changes'),
            h('a', { class: 'btn', href: 'index.html', target: '_blank', rel: 'noopener' }, 'View website ↗'))))
    },

    sections(v) {
      const s = doc.sections
      const isOn = k => k === 'hero' || s.enabled[k] !== false
      const move = (i, d) => { const o = s.order; if (o[i + d] === 'hero' || o[i] === 'hero') return; [o[i], o[i + d]] = [o[i + d], o[i]]; save('Order saved.').then(render) }
      v.append(pageHead('Sections', 'Choose which sections appear on your homepage and in what order. Hidden sections keep their content.'),
        h('ol', { class: 'list' }, s.order.map((k, i) => h('li', null,
          k === 'hero' ? h('span', { style: 'width:28px' }) : updown(i, s.order.length, move, SECTION_LABELS[k]),
          h('span', { class: 'tiny', style: 'width:24px' }, pad(i + 1)),
          h('span', { class: 'list__main', style: isOn(k) ? '' : 'color:var(--fg-3);text-decoration:line-through' }, SECTION_LABELS[k] || k),
          k === 'hero' ? h('span', { class: 'tiny' }, 'Always visible') : h('label', { class: 'toggle' },
            h('input', { type: 'checkbox', checked: isOn(k), onchange: e => { s.enabled[k] = e.target.checked; save(e.target.checked ? `${SECTION_LABELS[k]} is visible.` : `${SECTION_LABELS[k]} is hidden.`).then(render) } }),
            h('span', { class: 'toggle__ui' }), h('span', { class: 'small' }, isOn(k) ? 'Visible' : 'Hidden'))))),
        h('p', { class: 'help', style: 'margin-top:12px' }, 'Sections with nothing to show (for example Testimonials before you add any) stay hidden automatically.'))
    },

    services(v) { collectionView(v, 'services') },
    process(v) { collectionView(v, 'process') },
    testimonials(v) { collectionView(v, 'testimonials') },

    settings(v) {
      const form = buildForm(SETTINGS_FIELDS, doc.settings)
      v.append(pageHead('Settings', 'Website name, logo, search appearance, contact details and social links.'),
        h('form', { class: 'panel', novalidate: true, onsubmit: async e => {
          e.preventDefault()
          if (!form.validate()) return
          const vals = form.values()
          vals.whatsappNumber = (vals.whatsappNumber || '').replace(/\D/g, '')
          doc.settings = { ...doc.settings, ...vals }
          await save()
        } }, form.el, h('div', { class: 'row', style: 'margin-top:24px' }, h('button', { class: 'btn btn--gold', type: 'submit' }, 'Save settings'))))
    },

    async publish(v) {
      const info = await DB.storageInfo()
      const bar = (label) => { const s = h('span', { style: 'width:0' }); const p = h('div', { class: 'progress' }, s); return { el: h('div', null, h('p', { class: 'tiny' }, label), p), set: f => { s.style.width = Math.round(f * 100) + '%' } } }
      const restoreInput = h('input', { type: 'file', hidden: true, accept: '.zip,application/zip' })
      restoreInput.addEventListener('change', async () => {
        const f = restoreInput.files[0]; restoreInput.value = ''
        if (!f) return
        if (!(await confirmBox({ title: 'Restore this backup?', body: 'Everything in this browser (projects, text, uploaded files) is replaced by the backup. Make a backup of the current state first if you might need it.', confirm: 'Replace with backup', danger: true }))) return
        try { const r = await DB.restore(f); doc = await DB.ensureDoc(); toast(`Restored ${r.projects} projects and ${r.files} files.`); render() }
        catch (err) { toast(err.message, true) }
      })
      v.append(pageHead('Backup & publish', null),
        h('div', { class: 'stack' },
          h('p', { class: 'notice' }, h('strong', null, 'How this version stores your work: '), 'everything you do in this dashboard is saved inside this browser on this computer (IndexedDB). It does not sync to other browsers or devices, and it is deleted if you clear this browser’s site data. Back up regularly.'),
          h('div', { class: 'grid-2', style: 'align-items:start' },
            h('section', { class: 'panel stack', id: 'publish-panel' },
              h('h2', { class: 'h2' }, 'Export for publishing'),
              h('p', { class: 'small' }, 'Makes your changes visible to everyone. Creates a ZIP with your published content and uploaded files. Drafts and hidden items are left out.'),
              h('ol', { class: 'small', style: 'list-style:decimal;padding-left:20px;display:grid;gap:4px' },
                h('li', null, 'Click Export and save the ZIP.'),
                h('li', null, 'Unzip it into your website folder, replacing ', h('code', null, 'data/site-data.js'), ' and adding ', h('code', null, 'assets/uploads/'), '.'),
                h('li', null, 'Upload the whole website folder to your host (e.g. Netlify Drop). See USER-GUIDE.md.')),
              h('button', { class: 'btn btn--gold', type: 'button', onclick: async e => {
                const b = bar('Packaging…'); e.currentTarget.after(b.el); e.currentTarget.disabled = true
                try { const zip = await DB.exportForPublishing(b.set); download(zip, `portfolio-publish-${new Date().toISOString().slice(0, 10)}.zip`); toast('Export ready. Follow the steps above to put it online.') }
                catch (err) { toast(err.message, true) }
                e.target.disabled = false
              } }, 'Export for publishing')),
            h('section', { class: 'panel stack' },
              h('h2', { class: 'h2' }, 'Backup & restore'),
              h('p', { class: 'small' }, 'A backup contains everything: all projects including drafts, all text and every uploaded file. Use it to move to another computer or browser, or to recover.'),
              h('p', { class: 'tiny' }, 'Last backup: ', prefs.get('lastBackup') ? new Date(prefs.get('lastBackup')).toLocaleString() : 'never', info.usage != null ? ` · Data size about ${fmtBytes(info.usage)}` : ''),
              h('div', { class: 'row' },
                h('button', { class: 'btn btn--gold', type: 'button', onclick: async e => {
                  const b = bar('Creating backup…'); e.currentTarget.parentNode.after(b.el)
                  try { const zip = await DB.backup(b.set); download(zip, `portfolio-backup-${new Date().toISOString().slice(0, 10)}.zip`); prefs.set('lastBackup', new Date().toISOString()); toast('Backup downloaded. Keep it somewhere safe.') }
                  catch (err) { toast(err.message, true) }
                } }, 'Download backup'),
                h('button', { class: 'btn', type: 'button', onclick: () => restoreInput.click() }, 'Restore from backup'), restoreInput))),
          h('section', { class: 'panel stack' },
            h('h2', { class: 'h2' }, 'Start over'),
            h('p', { class: 'small' }, 'Removes everything this browser has stored (projects, text, uploads). The website then shows the published data file again. Your login is kept.'),
            h('button', { class: 'btn btn--danger', type: 'button', style: 'justify-self:start', onclick: async () => {
              if (!(await confirmBox({ title: 'Delete all data in this browser?', body: 'All projects, text changes and uploaded files in this browser are permanently deleted. Download a backup first if you might need them. This cannot be undone.', confirm: 'Delete everything', danger: true }))) return
              await DB.resetAll(); doc = await DB.ensureDoc(); toast('This browser’s data was cleared.'); render()
            } }, 'Delete this browser’s data'))))
    },

    account(v) {
      const cur = h('input', { id: 'pw-cur', type: 'password', autocomplete: 'current-password' })
      const n1 = h('input', { id: 'pw-new', type: 'password', autocomplete: 'new-password' })
      const n2 = h('input', { id: 'pw-new2', type: 'password', autocomplete: 'new-password' })
      const err = h('p', { class: 'field-err', role: 'alert' })
      v.append(pageHead('Account & password', null),
        h('div', { class: 'stack', style: 'max-width:520px' },
          h('form', { class: 'panel stack', onsubmit: async e => {
            e.preventDefault(); err.textContent = ''
            if (n1.value.length < 8) return (err.textContent = 'Use at least 8 characters.')
            if (n1.value !== n2.value) return (err.textContent = 'The new passwords do not match.')
            try { await auth.changePassword(cur.value, n1.value); toast('Password changed.'); e.target.reset() } catch (x) { err.textContent = x.message }
          } },
            h('h2', { class: 'h2' }, 'Change password'),
            h('div', { class: 'field' }, h('label', { for: 'pw-cur' }, 'Current password'), cur),
            h('div', { class: 'field' }, h('label', { for: 'pw-new' }, 'New password'), n1, h('p', { class: 'help' }, 'At least 8 characters.')),
            h('div', { class: 'field' }, h('label', { for: 'pw-new2' }, 'Repeat new password'), n2),
            err, h('button', { class: 'btn btn--gold', type: 'submit', style: 'justify-self:start' }, 'Change password')),
          h('section', { class: 'panel stack' },
            h('h2', { class: 'h2' }, 'About this login'),
            h('p', { class: 'small' }, 'This password keeps casual visitors out of the dashboard on this computer. It is stored as a one-way hash, but because it runs entirely in the browser it is not real security: anyone with these files or this browser can get around it. Before putting a dashboard online, use a real backend login; see “Going live securely” in README.md.'),
            h('button', { class: 'btn', type: 'button', style: 'justify-self:start', onclick: () => { auth.logout(); location.replace('login.html') } }, 'Log out'))))
    },
  }

  function categoriesPanel() {
    const name = h('input', { class: 'input', placeholder: 'New category', 'aria-label': 'New category name' })
    const list = h('ul', { class: 'stack', style: 'gap:0' }, doc.categories.map((c, i) => h('li', { class: 'row', style: 'padding:6px 0;border-top:1px solid var(--line)' },
      h('span', { style: 'flex:1' }, c.name),
      h('button', { class: 'icon', type: 'button', 'aria-label': `Move ${c.name} up`, disabled: i === 0, onclick: () => { [doc.categories[i - 1], doc.categories[i]] = [doc.categories[i], doc.categories[i - 1]]; save('Order saved.').then(render) } }, '↑'),
      h('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: async () => {
        const n = prompt2(c.name); const val = await n; if (!val) return
        c.name = val; save('Category renamed.').then(render)
      } }, 'Rename'),
      h('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: async () => {
        const used = doc.projects.filter(p => p.category === c.id).length
        if (!(await confirmBox({ title: `Delete “${c.name}”?`, body: used ? `${used} project(s) use it; they will have no category.` : 'No projects use it.', confirm: 'Delete', danger: true }))) return
        doc.projects.forEach(p => { if (p.category === c.id) p.category = '' })
        doc.categories = doc.categories.filter(x => x !== c); save('Category deleted.').then(render)
      } }, 'Delete'))))
    return h('aside', { class: 'panel stack editor__side' }, h('h2', { class: 'h2' }, 'Categories'),
      h('p', { class: 'help' }, 'Short-form and Long-form route projects to their showcase rows. Other categories use the video shape.'), list,
      h('form', { class: 'row', style: 'flex-wrap:nowrap', onsubmit: e => {
        e.preventDefault(); const v = name.value.trim(); if (!v) return
        if (doc.categories.some(c => c.name.toLowerCase() === v.toLowerCase())) return toast('That category already exists.', true)
        doc.categories.push({ id: slugify(v) + '-' + Math.random().toString(36).slice(2, 5), name: v.slice(0, 60) }); save('Category added.').then(render)
      } }, name, h('button', { class: 'btn', type: 'submit' }, 'Add')))
  }

  function prompt2(initial) {
    return new Promise(resolve => {
      const input = h('input', { class: 'input', value: initial, 'aria-label': 'Name', maxlength: 60 })
      const m = modal('Rename', h('form', { class: 'stack', onsubmit: e => { e.preventDefault(); const v = input.value.trim(); m.close(); resolve(v || null) } },
        input, h('div', { class: 'row', style: 'justify-content:flex-end' }, h('button', { class: 'btn btn--ghost', type: 'button', onclick: () => { m.close(); resolve(null) } }, 'Cancel'), h('button', { class: 'btn btn--gold', type: 'submit' }, 'Save'))))
      setTimeout(() => input.select(), 30)
    })
  }

  function collectionView(v, key) {
    const c = COLLECTIONS[key]
    doc[key] = doc[key] || []
    const items = doc[key]
    const move = (i, d) => { [items[i], items[i + d]] = [items[i + d], items[i]]; save('Order saved.').then(render) }
    const sub = it => { const f = c.fields.find(f => f.name === c.subKey); const raw = it[c.subKey] || ''; return f?.type === 'select' ? f.options.find(o => o.value === raw)?.label : raw }
    const edit = it => {
      const isNew = !it
      const data = it ? { ...it } : { visible: true }
      const form = buildForm([...c.fields, { name: 'visible', label: 'Show on the website', type: 'toggle' }], data)
      const m = modal(isNew ? `New ${c.noun}` : `Edit ${c.noun}`, h('form', { class: 'stack', novalidate: true, onsubmit: async e => {
        e.preventDefault()
        if (!form.validate()) return
        const vals = form.values()
        if (isNew) items.push({ id: DB.uid(key[0]), ...vals }); else Object.assign(it, vals)
        m.close(); await save(isNew ? 'Added.' : 'Saved.'); render()
      } }, form.el, h('div', { class: 'row', style: 'justify-content:flex-end;border-top:1px solid var(--line);padding-top:16px' },
        h('button', { class: 'btn btn--ghost', type: 'button', onclick: () => m.close() }, 'Cancel'), h('button', { class: 'btn btn--gold', type: 'submit' }, 'Save'))))
    }
    v.append(pageHead(c.title, c.help, h('button', { class: 'btn btn--gold', type: 'button', onclick: () => edit(null) }, `Add ${c.noun}`)),
      items.length ? h('ul', { class: 'list' }, items.map((it, i) => h('li', null, updown(i, items.length, move, it[c.titleKey]),
        h('div', { class: 'list__main' }, h('button', { class: 'list__title', type: 'button', onclick: () => edit(it) }, it[c.titleKey] || '(untitled)'), h('p', { class: 'list__sub' }, sub(it))),
        h('span', { class: 'badge' + (it.visible !== false ? ' badge--live' : '') }, it.visible !== false ? 'Visible' : 'Hidden'),
        h('div', { class: 'row' },
          h('button', { class: 'btn btn--sm', type: 'button', onclick: () => edit(it) }, 'Edit'),
          h('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => { it.visible = it.visible === false; save(it.visible ? 'Now visible.' : 'Hidden from the website.').then(render) } }, it.visible !== false ? 'Hide' : 'Show'),
          h('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: async () => {
            if (!(await confirmBox({ title: `Delete this ${c.noun}?`, body: 'It is removed from the website. This cannot be undone.', confirm: 'Delete', danger: true }))) return
            doc[key] = items.filter(x => x !== it); save('Deleted.').then(render)
          } }, 'Delete')))))
        : h('div', { class: 'empty' }, key === 'testimonials' ? 'No testimonials yet. Add one when a client gives you feedback you can share.' : `No ${c.noun}s yet.`))
  }

  /* ============================================================== router === */
  function renderNav(active) {
    $('[data-nav]').replaceChildren(...NAV.map(([group, links]) => h('div', { class: 'nav-group' },
      group && h('p', { class: 'label' }, group),
      links.map(([k, label]) => h('a', { class: 'nav-link', href: `#${k}`, 'aria-current': active === k || (active === 'project' && k === 'projects') ? 'page' : null }, label)))))
  }

  async function render() {
    const [route, arg] = (location.hash.slice(1) || 'overview').split('/')
    const name = VIEWS[route] ? route : 'overview'
    renderNav(name)
    const v = $('#view')
    const fresh = h('div')
    try { await VIEWS[name](fresh, arg) }
    catch (err) { console.error(err); fresh.replaceChildren(h('p', { class: 'notice notice--err' }, 'Something went wrong: ', err.message)) }
    v.replaceChildren(fresh)
    const label = name === 'project' ? (arg === 'new' ? 'New project' : 'Edit project') : (NAV.flatMap(g => g[1]).find(([k]) => k === name) || [, 'Overview'])[1]
    document.title = `${label} · Dashboard`
    closeMenu()
  }

  const sidebar = $('#sidebar'), scrim = $('[data-scrim]'), menuBtn = $('[data-menu]')
  const closeMenu = () => { sidebar.classList.remove('is-open'); scrim.hidden = true; menuBtn.setAttribute('aria-expanded', 'false') }
  menuBtn.addEventListener('click', () => { sidebar.classList.add('is-open'); scrim.hidden = false; menuBtn.setAttribute('aria-expanded', 'true') })
  scrim.addEventListener('click', closeMenu)
  $('[data-logout]').addEventListener('click', () => { auth.logout(); location.replace('login.html') })
  window.addEventListener('hashchange', () => { render(); $('#view').focus({ preventScroll: true }); window.scrollTo(0, 0) })

  ;(async () => {
    try {
      doc = await DB.ensureDoc()
      DB.requestPersistence()
    } catch (err) {
      $('#view').replaceChildren(h('p', { class: 'notice notice--err' }, 'This browser could not open its storage: ', err.message, ' Try Chrome or Edge, and make sure you are not in a private window.'))
      return
    }
    updateStorage()
    render()
  })()
})()
