/* ============================================================================
   database.js — the website's data, stored in this browser with IndexedDB.

   IMPORTANT: IndexedDB lives inside ONE browser on ONE computer. Changes you
   make in the dashboard are visible on the site in that same browser only.
   To show them to visitors, use "Export for publishing" and upload the result
   with your website files (see USER-GUIDE.md). Use "Backup" regularly.

   Stores:
     site   → { key: 'doc', value: the whole website (text, projects, settings) }
     media  → { id, name, type, size, width, height, duration, alt, blob, createdAt }

   Media references inside the website document are strings:
     "media:<id>"       a file you uploaded (stored in IndexedDB)
     "assets/…"         a file shipped with the website folder
     "https://…"        a file hosted elsewhere
   ============================================================================ */
(function () {
  'use strict'

  const DB_NAME = 'mahfuz-portfolio'
  const DB_VERSION = 1
  let dbPromise = null

  function open() {
    if (dbPromise) return dbPromise
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('This browser does not support IndexedDB. Use a current version of Chrome, Edge, Firefox or Safari.'))
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains('site')) db.createObjectStore('site')
        if (!db.objectStoreNames.contains('media')) db.createObjectStore('media', { keyPath: 'id' })
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error || new Error('Could not open the browser database.'))
      req.onblocked = () => reject(new Error('Close other tabs of this website and reload.'))
    })
    return dbPromise
  }

  function tx(store, mode, fn) {
    return open().then(db => new Promise((resolve, reject) => {
      const t = db.transaction(store, mode)
      const s = t.objectStore(store)
      let result
      Promise.resolve(fn(s)).then(r => { result = r })
      t.oncomplete = () => resolve(result)
      t.onerror = () => reject(t.error)
      t.onabort = () => reject(t.error || new Error(t.error?.name === 'QuotaExceededError' ? 'The browser ran out of storage space.' : 'Saving failed.'))
    }))
  }
  const req = r => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error) })

  const clone = o => JSON.parse(JSON.stringify(o))
  const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

  /* -------------------------------------------------------- website doc --- */
  async function getDoc() {
    try { return (await tx('site', 'readonly', s => req(s.get('doc')))) ?? null }
    catch { return null }
  }

  async function saveDoc(doc) {
    doc.updatedAt = new Date().toISOString()
    await tx('site', 'readwrite', s => req(s.put(doc, 'doc')))
    try { localStorage.setItem('mahfuz-portfolio:changed', String(Date.now())) } catch {}
    return doc
  }

  /** Dashboard: load the working copy, creating it from the published data on first run. */
  async function ensureDoc() {
    const existing = await getDoc()
    if (existing) return migrate(existing)
    const seed = clone(window.SITE_DATA || {})
    seed.createdAt = new Date().toISOString()
    return saveDoc(migrate(seed))
  }

  /** Public site: this browser's copy if the owner has edited here, otherwise the published file. */
  async function loadForSite() {
    const local = await getDoc()
    if (local) return { doc: migrate(local), source: 'browser' }
    return { doc: migrate(clone(window.SITE_DATA || {})), source: 'published' }
  }

  /** Fill in anything missing (e.g. after an update) so old data never breaks the site. */
  function migrate(doc) {
    const def = window.SITE_DATA || {}
    for (const k of Object.keys(def)) {
      if (doc[k] === undefined) doc[k] = clone(def[k])
      else if (def[k] && typeof def[k] === 'object' && !Array.isArray(def[k])) {
        for (const kk of Object.keys(def[k])) if (doc[k][kk] === undefined) doc[k][kk] = clone(def[k][kk])
      }
    }
    const allSections = ['hero', 'showreel', 'work', 'services', 'about', 'process', 'testimonials', 'contact']
    doc.sections.order = doc.sections.order.filter((k, i, a) => allSections.includes(k) && a.indexOf(k) === i)
    for (const k of allSections) if (!doc.sections.order.includes(k)) doc.sections.order.push(k)
    doc.projects = (doc.projects || []).map((p, i) => ({ highlights: [], tags: [], aspect: '9:16', order: i, ...p }))
    doc.categories = doc.categories || []
    for (const category of [{ id: 'short-form', name: 'Short-form' }, { id: 'long-form', name: 'Long-form' }]) {
      if (!doc.categories.some(c => c.id === category.id)) doc.categories.push(category)
    }
    return doc
  }

  /* -------------------------------------------------------------- media --- */
  const urlCache = new Map()

  async function addMedia(blob, meta = {}) {
    const record = {
      id: uid('m'),
      name: meta.name || blob.name || 'file',
      type: blob.type || meta.type || 'application/octet-stream',
      size: blob.size,
      width: meta.width ?? null,
      height: meta.height ?? null,
      duration: meta.duration ?? null,
      alt: meta.alt || '',
      kind: (blob.type || meta.type || '').startsWith('video/') ? 'video' : 'image',
      createdAt: new Date().toISOString(),
      blob,
    }
    await tx('media', 'readwrite', s => req(s.put(record)))
    return record
  }

  const getMedia = id => tx('media', 'readonly', s => req(s.get(id)))
  const listMedia = () => tx('media', 'readonly', s => req(s.getAll())).then(list => list.sort((a, b) => b.createdAt.localeCompare(a.createdAt)))

  async function updateMedia(id, patch) {
    const rec = await getMedia(id)
    if (!rec) throw new Error('File not found.')
    Object.assign(rec, patch)
    if (patch.blob) { rec.size = patch.blob.size; rec.type = patch.blob.type || rec.type; revoke(id) }
    await tx('media', 'readwrite', s => req(s.put(rec)))
    return rec
  }

  async function deleteMedia(id) {
    revoke(id)
    await tx('media', 'readwrite', s => req(s.delete(id)))
  }

  function revoke(id) {
    const u = urlCache.get(id)
    if (u) { URL.revokeObjectURL(u); urlCache.delete(id) }
  }

  /** Turn a media reference into something an <img>/<video> can use. */
  async function resolve(ref) {
    if (!ref) return null
    if (typeof ref !== 'string') return null
    if (!ref.startsWith('media:')) return ref
    const id = ref.slice(6)
    if (urlCache.has(id)) return urlCache.get(id)
    const rec = await getMedia(id).catch(() => null)
    if (!rec) return null
    const url = URL.createObjectURL(rec.blob)
    urlCache.set(id, url)
    return url
  }

  /** Walk the website document and call fn for every media reference. */
  function eachRef(doc, fn, path = []) {
    if (typeof doc === 'string') { if (doc.startsWith('media:')) fn(doc, path); return }
    if (!doc || typeof doc !== 'object') return
    for (const [k, v] of Object.entries(doc)) eachRef(v, fn, [...path, k])
  }

  function mediaUsage(doc, id) {
    const out = []
    eachRef(doc, (ref, path) => {
      if (ref !== 'media:' + id) return
      if (path[0] === 'projects') out.push('Project: ' + (doc.projects[path[1]]?.title || 'untitled'))
      else if (path[0] === 'testimonials') out.push('Testimonial: ' + (doc.testimonials[path[1]]?.name || ''))
      else {
        const SECTION = { hero: 'Hero', showreel: 'Showreel', about: 'About me', settings: 'Settings', work: 'Selected work', contact: 'Contact' }
        const FIELD = { portrait: 'Profile photo', video: 'Video', poster: 'Poster image', logo: 'Logo', favicon: 'Favicon', photo: 'Photo' }
        out.push(`${SECTION[path[0]] || path[0]} › ${FIELD[path[path.length - 1]] || path[path.length - 1]}`)
      }
    })
    return [...new Set(out)]
  }

  /* --------------------------------------------------- backup / restore --- */
  const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/gif': 'gif', 'image/x-icon': 'ico', 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' }
  const extOf = rec => EXT[rec.type] || (rec.name.split('.').pop() || 'bin').toLowerCase()

  /** Everything (all text, drafts and uploaded files) in one ZIP. */
  async function backup(onProgress) {
    const doc = await ensureDoc()
    const media = await listMedia()
    const index = media.map(({ blob, ...meta }) => ({ ...meta, file: `media/${meta.id}.${extOf(meta)}` }))
    const files = [
      { name: 'backup.json', data: JSON.stringify({ format: 'mahfuz-portfolio-backup', version: 1, exportedAt: new Date().toISOString(), doc, media: index }, null, 2) },
      ...media.map((m, i) => ({ name: index[i].file, data: m.blob })),
    ]
    return window.Zip.createZip(files, onProgress)
  }

  /** Replace everything in this browser with a backup ZIP. */
  async function restore(zipBlob) {
    const files = await window.Zip.readZip(zipBlob)
    if (!files['backup.json']) throw new Error('This ZIP is not a portfolio backup (backup.json is missing).')
    const data = JSON.parse(await files['backup.json'].text())
    if (data.format !== 'mahfuz-portfolio-backup' || !data.doc) throw new Error('This backup file is not recognised.')
    const missing = data.media.filter(m => !files[m.file])
    if (missing.length) throw new Error(`The backup is incomplete: ${missing.length} file(s) are missing.`)
    urlCache.forEach(u => URL.revokeObjectURL(u)); urlCache.clear()
    await tx('media', 'readwrite', s => req(s.clear()))
    for (const m of data.media) {
      const { file, ...meta } = m
      const blob = new Blob([files[file]], { type: meta.type })
      await tx('media', 'readwrite', s => req(s.put({ ...meta, blob })))
    }
    await saveDoc(migrate(data.doc))
    return { projects: data.doc.projects?.length ?? 0, files: data.media.length }
  }

  /**
   * Package what visitors should see: published content only, with uploaded
   * files written out as normal files. Unzip into the website folder (it
   * replaces data/site-data.js and adds assets/uploads/), then upload the folder.
   */
  async function exportForPublishing(onProgress) {
    const doc = clone(await ensureDoc())
    doc.projects = doc.projects.filter(p => p.published)
    for (const k of ['services', 'process', 'testimonials']) doc[k] = (doc[k] || []).filter(x => x.visible !== false)
    const used = new Set()
    eachRef(doc, ref => used.add(ref.slice(6)))
    const files = []
    const map = {}
    for (const id of used) {
      const rec = await getMedia(id)
      if (!rec) continue
      const path = `assets/uploads/${id}.${extOf(rec)}`
      map['media:' + id] = path
      files.push({ name: path, data: rec.blob })
    }
    const swap = o => {
      if (typeof o === 'string') return map[o] ?? (o.startsWith('media:') ? null : o)
      if (Array.isArray(o)) return o.map(swap)
      if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, swap(v)]))
      return o
    }
    const published = swap(doc)
    delete published.createdAt
    published.publishedAt = new Date().toISOString()
    const js = `/* PUBLISHED SITE DATA — generated by the Admin Dashboard on ${new Date().toLocaleString()}.\n   Do not edit by hand: change things in the dashboard and export again. */\nwindow.SITE_DATA = ${JSON.stringify(published, null, 2)}\n`
    files.unshift({ name: 'data/site-data.js', data: js })
    return window.Zip.createZip(files, onProgress)
  }

  /* ----------------------------------------------------------- utilities --- */
  async function storageInfo() {
    const est = navigator.storage?.estimate ? await navigator.storage.estimate().catch(() => null) : null
    const persisted = navigator.storage?.persisted ? await navigator.storage.persisted().catch(() => false) : false
    return { usage: est?.usage ?? null, quota: est?.quota ?? null, persisted }
  }
  const requestPersistence = () => (navigator.storage?.persist ? navigator.storage.persist().catch(() => false) : Promise.resolve(false))

  /** Forget this browser's copy; the site falls back to the published data file. */
  async function resetAll() {
    urlCache.forEach(u => URL.revokeObjectURL(u)); urlCache.clear()
    await tx('site', 'readwrite', s => req(s.clear()))
    await tx('media', 'readwrite', s => req(s.clear()))
  }

  window.DB = {
    open, getDoc, saveDoc, ensureDoc, loadForSite, migrate,
    addMedia, getMedia, listMedia, updateMedia, deleteMedia, resolve, mediaUsage,
    backup, restore, exportForPublishing, storageInfo, requestPersistence, resetAll, uid, clone,
  }
})()
