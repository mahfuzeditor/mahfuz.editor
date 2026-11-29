/* ============================================================================
   main.js — renders the public portfolio from the website data and adds the
   interactions (video previews, filters, player, menu, scroll effects).
   Data comes from this browser's database if you've edited here, otherwise
   from data/site-data.js (the published version visitors see).
   ============================================================================ */
(function () {
  'use strict'

  const $ = (s, r = document) => r.querySelector(s)
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s))
  const mq = q => window.matchMedia(q)
  const reduced = () => mq('(prefers-reduced-motion: reduce)').matches
  const fine = () => mq('(hover: hover) and (pointer: fine)').matches
  const desktop = () => mq('(min-width: 900px)').matches
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
  const params = new URLSearchParams(location.search)
  const PREVIEW = params.has('preview')

  /* ----------------------------------------------------------- helpers --- */
  /** Create an element. Children may be strings (always inserted as text). */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag)
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue
      if (k === 'class') el.className = v
      else if (k === 'style') el.style.cssText = v
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v)
      else el.setAttribute(k, v === true ? '' : v)
    }
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : String(kid))
    return el
  }
  /** Text with *gold accent* words and [placeholders]; line breaks preserved. Never injects HTML. */
  function rich(text) {
    const frag = document.createDocumentFragment()
    String(text || '').split('\n').forEach((line, li) => {
      if (li) frag.append(h('br'))
      const re = /\*([^*]+)\*|\[([^\]]+)\]/g
      let last = 0, m
      while ((m = re.exec(line))) {
        if (m.index > last) frag.append(line.slice(last, m.index))
        frag.append(m[1] !== undefined ? h('em', null, m[1]) : h('span', { class: 'todo' }, `[${m[2]}]`))
        last = m.index + m[0].length
      }
      if (last < line.length) frag.append(line.slice(last))
    })
    return frag
  }
  const plain = t => String(t || '').replace(/\*([^*]+)\*/g, '$1').trim()
  const isExt = href => /^https?:\/\//.test(href || '')
  const linkAttrs = href => (isExt(href) ? { href, target: '_blank', rel: 'noopener' } : { href: href || '#' })
  const reveal = (d = 0) => ({ 'data-reveal': '', style: d ? `--d:${d}ms` : null })
  const pad = n => String(n).padStart(2, '0')

  /* ------------------------------------------------------------- data --- */
  let doc, media = {}

  async function load() {
    const { doc: d, source } = await window.DB.loadForSite()
    doc = d
    // Resolve every media reference (uploaded files become temporary local URLs).
    const refs = new Set()
    ;(function walk(o) {
      if (typeof o === 'string') { if (o.startsWith('media:') || o.startsWith('assets/') || isExt(o)) refs.add(o); return }
      if (o && typeof o === 'object') Object.values(o).forEach(walk)
    })(doc)
    await Promise.all([...refs].map(async r => { media[r] = await window.DB.resolve(r) }))
    return source
  }
  const url = ref => (ref ? media[ref] ?? null : null)

  const visibleProjects = () => (doc.projects || [])
    .filter(p => PREVIEW || p.published)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const catName = id => (doc.categories || []).find(c => c.id === id)?.name || ''
  const metaLine = p => [catName(p.category), p.duration, p.result].filter(Boolean).join(' · ')
  const shown = list => (list || []).filter(x => PREVIEW || x.visible !== false)

  /* ------------------------------------------------------------ media tile --- */
  function mediaBox(p, { eager } = {}) {
    const box = h('div', { class: 'media', style: `aspect-ratio:${(p.aspect || '9:16').replace(':', ' / ')}` })
    const poster = url(p.thumbnail)
    if (poster) box.append(h('img', { src: poster, alt: '', loading: eager ? 'eager' : 'lazy', decoding: 'async' }))
    else box.append(h('span', { class: 'media__empty label' }, p.video ? 'Video' : 'No video yet'))
    box._project = p
    return box
  }
  function ensureVideo(box) {
    if (box._video !== undefined) return box._video
    const src = url(box._project.video)
    if (!src) return (box._video = null)
    const v = h('video', { class: 'is-preview', muted: true, loop: true, playsinline: true, preload: 'auto', 'aria-hidden': 'true', tabindex: '-1' })
    v.muted = true
    v.src = src
    v.addEventListener('playing', () => box.classList.add('is-playing'))
    v.addEventListener('pause', () => box.classList.remove('is-playing'))
    box.append(v)
    return (box._video = v)
  }
  const play = box => { if (reduced()) return; const v = ensureVideo(box); v && v.play().catch(() => {}) }
  const pause = (box, reset) => { const v = box._video; if (!v) return; v.pause(); if (reset) try { v.currentTime = 0 } catch {} }

  // Touch screens: play the most visible tile only.
  const autoBoxes = new Set(); let autoIO = null, current = null
  function autoplayWhenVisible(box) {
    if (!('IntersectionObserver' in window)) return
    autoIO = autoIO || new IntersectionObserver(entries => {
      entries.forEach(e => { e.target._ratio = e.intersectionRatio })
      let best = null
      autoBoxes.forEach(b => { if ((b._ratio || 0) >= 0.6 && (!best || b._ratio > best._ratio)) best = b })
      if (best !== current) { current && pause(current); current = best; best && play(best) }
    }, { threshold: [0, 0.3, 0.6, 0.8, 1] })
    autoBoxes.add(box); autoIO.observe(box)
  }
  function playWhileVisible(box) {
    if (!('IntersectionObserver' in window)) return play(box)
    new IntersectionObserver(([e]) => (e.isIntersecting ? play(box) : pause(box)), { threshold: 0.15 }).observe(box)
  }
  function bindHover(box, trigger, onActive) {
    if (fine()) {
      const on = () => { play(box); onActive && onActive(true) }
      const off = () => { pause(box, true); onActive && onActive(false) }
      trigger.addEventListener('pointerenter', on); trigger.addEventListener('pointerleave', off)
      trigger.addEventListener('focus', on); trigger.addEventListener('blur', off)
    } else autoplayWhenVisible(box)
  }

  /* -------------------------------------------------------------- player --- */
  const Player = {
    init() {
      this.d = $('[data-player]'); this.v = $('[data-p-video]')
      $('[data-p-close]').addEventListener('click', () => this.close())
      $('[data-p-prev]').addEventListener('click', () => this.go(-1))
      $('[data-p-next]').addEventListener('click', () => this.go(1))
      this.d.addEventListener('cancel', e => { e.preventDefault(); this.close() })
      this.d.addEventListener('click', e => { if (e.target === this.d) this.close() })
      this.d.addEventListener('keydown', e => {
        if (e.key === 'ArrowRight') { e.preventDefault(); this.go(1) }
        if (e.key === 'ArrowLeft') { e.preventDefault(); this.go(-1) }
      })
      let sx = 0, sy = 0
      const stage = $('[data-p-stage]'), inner = $('.player__inner')
      stage.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY }, { passive: true })
      stage.addEventListener('touchend', e => {
        const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) this.go(dx < 0 ? 1 : -1)
        else if (dy > 90 && inner.scrollTop <= 0) this.close()
      }, { passive: true })
    },
    open(list, i, opener) {
      this.list = list; this.i = i; this.opener = opener; this.isOpen = true
      $$('video').forEach(v => v !== this.v && v.pause())
      this.d.classList.toggle('is-single', list.length < 2)
      this.d.showModal ? this.d.showModal() : this.d.setAttribute('open', '')
      document.documentElement.style.overflow = 'hidden'
      this.render()
    },
    go(step) { if (!this.list || this.list.length < 2) return; this.i = (this.i + step + this.list.length) % this.list.length; this.render() },
    render() {
      const p = this.list[this.i], v = this.v
      v.pause()
      v.poster = url(p.thumbnail) || ''
      const src = url(p.video)
      if (src) { v.src = src; v.play().catch(() => {}) } else v.removeAttribute('src')
      v.setAttribute('aria-label', p.title || 'Video')
      $('[data-p-count]').textContent = this.list.length > 1 ? `${pad(this.i + 1)} / ${pad(this.list.length)}` : (p.metaText || '')
      $('[data-p-title]').textContent = p.title || ''
      $('[data-p-meta]').textContent = p.metaText ?? metaLine(p)
      $('[data-p-goal]').textContent = p.goal || p.description || ''
      $('[data-p-goal-wrap]').hidden = !(p.goal || p.description)
      $('[data-p-did]').replaceChildren(...(p.highlights || []).map(t => h('li', null, t)))
      $('[data-p-did-wrap]').hidden = !(p.highlights || []).length
      $('.player__inner').scrollTop = 0
    },
    close() {
      if (!this.isOpen) return
      this.isOpen = false
      if (this.d.open) this.d.close()
      this.v.pause(); this.v.removeAttribute('src'); this.v.load()
      document.documentElement.style.overflow = ''
      this.opener && this.opener.focus({ preventScroll: true })
    },
  }

  /* ------------------------------------------------------------ sections --- */
  function head(tc, eyebrow, title, id, description) {
    return h('div', { class: 'section-head' },
      eyebrow && h('p', { class: 'label', ...reveal() }, h('span', { class: 'tc' }, tc), ` · ${eyebrow}`),
      h('h2', { class: 'h2', id, ...reveal(80) }, rich(title)),
      description && h('p', { class: 'body', ...reveal(160) }, rich(description)))
  }

  const SECTIONS = {
    hero() {
      const c = doc.hero
      const list = visibleProjects()
      const heroList = list.filter(p => p.showInHero).slice(0, 1)
      const parts = (c.headline || '').split(/(?<=\.)\s+/)
      const clips = h('div', { class: 'hero__clips' }, heroList.map((p, i) => {
        const box = mediaBox(p, { eager: i === 0 })
        const btn = h('button', { type: 'button', 'aria-label': `Play ${p.title}`, onclick: e => Player.open(heroList, i, e.currentTarget) }, box)
        playWhileVisible(box)
        return h('figure', { class: 'hero-clip', ...reveal(360 + i * 120) }, btn, h('figcaption', { class: 'meta hero-clip__cap' }, metaLine(p)))
      }))
      const reel = doc.showreel?.video && url(doc.showreel.video)
      return h('section', { class: 'hero', id: 'top', 'aria-labelledby': 'hero-title' },
        h('div', { class: 'container' },
          c.eyebrow && h('p', { class: 'label hero__label', ...reveal() }, rich(c.eyebrow)),
          h('h1', { class: 'display', id: 'hero-title' },
            h('span', { class: 'line', ...reveal(80) }, rich(parts[0])),
            parts.length > 1 && h('span', { class: 'line', ...reveal(160) }, rich(parts.slice(1).join(' ')))),
          h('div', { class: 'hero__body' },
            h('div', { class: 'hero__intro' },
              c.description && h('p', { class: 'lead', ...reveal(280) }, rich(c.description)),
              h('div', { class: 'hero__ctas', ...reveal(360) },
                c.primaryLabel && h('a', { class: 'btn btn--gold', ...linkAttrs(c.primaryHref) }, c.primaryLabel, ' ', h('span', { class: 'arr', 'aria-hidden': 'true' }, '→')),
                c.secondaryLabel && h('a', { class: 'link', ...linkAttrs(c.secondaryHref) }, h('span', { class: 'u' }, c.secondaryLabel), ' ', h('span', { 'aria-hidden': 'true' }, '↓'))),
              reel && h('button', {
                class: 'showreel-btn', type: 'button', ...reveal(440),
                onclick: e => Player.open([{ title: 'Showreel', video: doc.showreel.video, thumbnail: doc.showreel.poster, metaText: 'Showreel' }], 0, e.currentTarget),
              }, h('span', { class: 'showreel-btn__icon', 'aria-hidden': 'true' }), 'Watch showreel')),
            heroList.length ? clips : null)))
    },

    showreel(tc) {
      const c = doc.showreel
      const src = url(c.video)
      if (!src) return null
      const video = h('video', { class: 'showreel__video', controls: true, playsinline: true, preload: 'none', poster: url(c.poster) || null, 'aria-label': plain(c.title) || 'Showreel' })
      video.src = src
      return h('section', { class: 'section showreel', id: 'showreel', 'aria-labelledby': 'showreel-title' },
        h('div', { class: 'container' }, head(tc, c.eyebrow, c.title, 'showreel-title', c.description),
          h('div', { class: 'showreel__frame', ...reveal() }, video)))
    },

    work(tc) {
      const c = doc.work
      const all = visibleProjects().filter(p => !p.showInHero)
      const isLong = p => {
        const category = `${p.category || ''} ${catName(p.category)}`.toLowerCase().replace(/[-_]/g, ' ')
        if (/long\s*form/.test(category)) return true
        if (/short\s*form/.test(category)) return false
        return p.aspect === '16:9'
      }
      const sec = h('section', { class: 'section work showcase', id: 'work', 'aria-labelledby': 'work-title' })
      const wrap = h('div', { class: 'container' }); sec.append(wrap)
      const groups = [
        { kind: 'short', title: c.shortTitle || 'Short Form *Editing.*', label: 'Short Form Editing', list: all.filter(p => !isLong(p)) },
        { kind: 'long', title: c.longTitle || 'Long Form *Editing.*', label: 'Long Form Editing', list: all.filter(isLong) },
      ]
      groups.forEach(({ kind, title, label, list }, index) => {
        const headingId = index ? 'long-work-title' : 'work-title'
        const block = h('section', { class: `showcase__group showcase__group--${kind}`, 'aria-labelledby': headingId })
        block.append(head(tc + (index ? 'B' : 'A'), label, title, headingId, index ? null : c.description))
        wrap.append(block)
        if (!list.length) { block.append(h('p', { class: 'meta showcase__empty' }, c.emptyText || 'New projects coming soon.')); return }
        const viewport = h('div', { class: 'showcase__viewport', tabindex: '0', 'aria-label': `${label} videos` })
        const track = h('div', { class: 'showcase__track' })
        viewport.append(track)
        const makeGroup = duplicate => h('ul', { class: 'showcase__items', 'aria-hidden': duplicate ? 'true' : null }, list.map((p, i) => {
          const box = mediaBox(p)
          box.append(h('span', { class: 'tile__play', 'aria-hidden': 'true' }, '▶ Play'))
          const li = h('li', { class: 'tile showcase__tile' })
          const btn = h('button', { class: 'tile__btn', type: 'button', tabindex: duplicate ? '-1' : null, 'aria-label': `Play ${p.title}`, onclick: e => Player.open(list, i, e.currentTarget) },
            box, h('p', { class: 'tile__title' }, p.title), h('p', { class: 'meta tile__meta' }, metaLine(p)))
          if (!duplicate) bindHover(box, btn, on => li.classList.toggle('is-active', on))
          li.append(btn); return li
        }))
        const original = makeGroup(false), copy = makeGroup(true)
        copy.hidden = true; track.append(original, copy)
        let visible = false, hovered = false, paused = false, overflow = false, previous = 0, position = 0, userUntil = 0
        const back = h('button', { type: 'button', class: 'showcase__control', 'aria-label': 'Previous videos' }, '←')
        const next = h('button', { type: 'button', class: 'showcase__control', 'aria-label': 'Next videos' }, '→')
        const toggle = h('button', { type: 'button', class: 'showcase__control', 'aria-pressed': 'false' }, 'Pause')
        const controls = h('div', { class: 'showcase__controls' }, back, toggle, next)
        block.append(viewport, controls)
        const cycle = () => original.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap || '0')
        const measure = () => {
          overflow = original.scrollWidth > viewport.clientWidth + 2
          copy.hidden = !overflow || reduced()
          controls.hidden = !overflow
          toggle.hidden = reduced()
          if (!overflow) { viewport.scrollLeft = 0; position = 0 }
        }
        const move = direction => { userUntil = performance.now() + 3500; viewport.scrollBy({ left: direction * Math.max(150, viewport.clientWidth * .65), behavior: reduced() ? 'instant' : 'smooth' }) }
        back.addEventListener('click', () => move(-1)); next.addEventListener('click', () => move(1))
        toggle.addEventListener('click', () => { paused = !paused; toggle.textContent = paused ? 'Resume' : 'Pause'; toggle.setAttribute('aria-pressed', String(paused)) })
        viewport.addEventListener('pointerenter', () => { hovered = true }); viewport.addEventListener('pointerleave', () => { hovered = false })
        viewport.addEventListener('touchstart', () => { userUntil = performance.now() + 5000 }, { passive: true })
        viewport.addEventListener('wheel', () => { userUntil = performance.now() + 3000 }, { passive: true })
        if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { visible = e.isIntersecting }, { threshold: .12 }).observe(viewport)
        else visible = true
        if ('ResizeObserver' in window) new ResizeObserver(measure).observe(viewport)
        else window.addEventListener('resize', measure)
        mq('(prefers-reduced-motion: reduce)').addEventListener?.('change', measure)
        requestAnimationFrame(measure)
        function tick(now) {
          const dt = Math.min(now - (previous || now), 50); previous = now
          if (visible && overflow && !reduced() && !hovered && !paused && !viewport.contains(document.activeElement) && !Player.isOpen && now > userUntil && !document.hidden) {
            if (Math.abs(viewport.scrollLeft - position) > 2) position = viewport.scrollLeft
            position += dt * (kind === 'short' ? .025 : .020)
            const length = cycle()
            if (position >= length) position -= length
            viewport.scrollLeft = position
          } else position = viewport.scrollLeft
          requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      })
      if (c.ctaText) wrap.append(h('p', { class: 'work__cta', ...reveal() }, c.ctaText, ' ', h('a', { class: 'link', ...linkAttrs(c.ctaHref) }, h('span', { class: 'u' }, c.ctaLabel), ' →')))
      return sec
    },

    services(tc) {
      const c = doc.servicesSection
      const list = shown(doc.services)
      const main = list.filter(s => s.kind !== 'included'), inc = list.filter(s => s.kind === 'included')
      if (!main.length && !inc.length) return null
      const ol = h('ol', { class: 'services__list' }, main.map((s, i) => h('li', { class: 'service', ...reveal(i * 80) },
        h('span', { class: 'service__num label' }, pad(i + 1)),
        h('h3', { class: 'service__name' }, s.title),
        s.description && h('p', { class: 'service__desc' }, rich(s.description)))))
      if (fine()) {
        $$('.service', ol).forEach(li => {
          li.addEventListener('pointerenter', () => { li.classList.add('is-active'); ol.classList.add('is-hovering') })
          li.addEventListener('pointerleave', () => li.classList.remove('is-active'))
        })
        ol.addEventListener('pointerleave', () => ol.classList.remove('is-hovering'))
      }
      return h('section', { class: 'section services', id: 'services', 'aria-labelledby': 'services-title' },
        h('div', { class: 'container' }, head(tc, c.eyebrow, c.title, 'services-title', c.description),
          main.length ? ol : null,
          inc.length ? h('div', { class: 'includes', ...reveal() }, h('p', { class: 'label' }, c.includedLabel), h('ul', null, inc.map(s => h('li', null, s.title)))) : null))
    },

    about(tc) {
      const c = doc.about
      const img = url(c.portrait)
      return h('section', { class: 'section about', id: 'about', 'aria-labelledby': 'about-title' },
        h('div', { class: 'container about__grid' },
          h('figure', { class: 'about__portrait', ...reveal() },
            h('div', { class: 'media media--port' }, img
              ? h('img', { src: img, alt: `Portrait of ${doc.settings.siteTitle}`, loading: 'lazy', decoding: 'async' })
              : h('span', { class: 'media__empty label' }, 'Profile photo: add one in the dashboard'))),
          h('div', { class: 'about__text' },
            c.eyebrow && h('p', { class: 'label', ...reveal() }, h('span', { class: 'tc' }, tc), ` · ${c.eyebrow}`),
            h('h2', { class: 'h3 about__statement', id: 'about-title', ...reveal(80) }, rich(c.statement)),
            c.bio && h('p', { class: 'body', ...reveal(160) }, rich(c.bio)),
            (c.principles || []).length ? h('ul', { class: 'principles', ...reveal(240) }, c.principles.map(p => h('li', null, h('strong', null, p.title), h('span', null, p.description)))) : null,
            (c.skills || []).length ? h('p', { class: 'about__skills', ...reveal(300) }, c.skills.join(' · ')) : null,
            (c.software || []).length ? h('p', { class: 'label about__tools', ...reveal(320) }, c.software.join(' · ')) : null)))
    },

    process(tc) {
      const c = doc.processSection
      const steps = shown(doc.process)
      if (!steps.length) return null
      const box = h('div', { class: 'steps', 'data-steps': '' },
        h('div', { class: 'steps__track', 'aria-hidden': 'true' }, h('span', { class: 'steps__fill' }), h('span', { class: 'steps__head' })),
        h('ol', { class: 'steps__list' }, steps.map((s, i) => h('li', { class: 'step' },
          h('span', { class: 'label' }, pad(i + 1)), h('h3', null, s.title), s.description && h('p', null, rich(s.description))))))
      return h('section', { class: 'section process', id: 'process', 'aria-labelledby': 'process-title' },
        h('div', { class: 'container' }, head(tc, c.eyebrow, c.title, 'process-title'), box,
          h('div', { class: 'process__foot', ...reveal() },
            c.note ? h('p', { class: 'body' }, rich(c.note)) : h('span'),
            c.ctaLabel && h('a', { class: 'btn btn--gold', ...linkAttrs(c.ctaHref) }, c.ctaLabel, ' ', h('span', { class: 'arr', 'aria-hidden': 'true' }, '→')))))
    },

    testimonials(tc) {
      const c = doc.testimonialsSection
      const items = shown(doc.testimonials)
      if (!items.length) return null
      let i = 0
      const quote = h('div', { class: 'quote', 'aria-live': 'polite' })
      const count = h('span', { class: 'meta tnum' })
      const draw = () => {
        const t = items[i]
        const photo = url(t.photo)
        quote.replaceChildren(h('figure', null,
          h('blockquote', null, h('p', null, `“${t.quote}”`)),
          h('figcaption', null,
            photo && h('img', { src: photo, alt: '', loading: 'lazy', width: 44, height: 44 }),
            h('div', null, h('p', null, t.name), h('p', { class: 'meta' }, [t.role, t.platform].filter(Boolean).join(' · '))))))
        count.textContent = `${pad(i + 1)} / ${pad(items.length)}`
      }
      const go = step => {
        i = (i + step + items.length) % items.length
        if (reduced()) return draw()
        quote.style.opacity = 0
        setTimeout(() => { draw(); quote.style.opacity = 1 }, 400)
      }
      draw()
      return h('section', { class: 'section testimonials', id: 'testimonials', 'aria-labelledby': 'testi-title' },
        h('div', { class: 'container' }, head(tc, c.eyebrow, c.title, 'testi-title'), quote,
          items.length > 1 && h('div', { class: 'quote__nav' },
            h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Previous testimonial', onclick: () => go(-1) }, '←'), count,
            h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Next testimonial', onclick: () => go(1) }, '→'))))
    },

    contact(tc) {
      const c = doc.contact, s = doc.settings
      const wa = s.whatsappNumber ? `https://wa.me/${s.whatsappNumber.replace(/\D/g, '')}` : ''
      const channels = [
        ['Email', s.contactEmail, s.contactEmail ? `mailto:${s.contactEmail}` : ''],
        ['Instagram', s.instagramHandle || (s.instagramUrl ? 'Instagram' : ''), s.instagramUrl],
        ['WhatsApp', s.whatsappDisplay || s.whatsappNumber, wa],
      ].filter(([, v]) => v)
      const cta = s.bookingUrl || '#project-form'
      const clock = h('span', { class: 'tnum' }, '--:--')
      const tick = () => { try { clock.textContent = new Intl.DateTimeFormat('en-GB', { timeZone: s.timezone || 'Asia/Dhaka', hour: '2-digit', minute: '2-digit' }).format(new Date()) } catch { clock.textContent = '' } }
      tick(); setInterval(tick, 30000)
      return h('section', { class: 'section contact', id: 'contact', 'aria-labelledby': 'contact-title' },
        h('div', { class: 'container contact__grid' },
          h('div', { class: 'contact__intro' },
            c.eyebrow && h('p', { class: 'label', ...reveal() }, h('span', { class: 'tc' }, tc), ` · ${c.eyebrow}`),
            h('h2', { class: 'h2', id: 'contact-title', ...reveal(80) }, rich(c.title)),
            c.description && h('p', { class: 'lead', ...reveal(160) }, rich(c.description)),
            c.ctaLabel && h('a', { class: 'btn btn--gold contact__book', ...linkAttrs(cta), ...reveal(240) }, c.ctaLabel, ' ', h('span', { class: 'arr', 'aria-hidden': 'true' }, '→')),
            channels.length ? h('dl', { class: 'channels', ...reveal(320) }, channels.map(([l, v, href]) =>
              h('div', null, h('dt', { class: 'label' }, l), h('dd', null, href ? h('a', linkAttrs(href), v) : h('span', null, v))))) : null,
            h('p', { class: 'label contact__clock' }, `${s.timezoneLabel || ''} · `, clock)),
          contactForm(c, s)))
    },
  }

  function contactForm(c, s) {
    const types = (c.projectTypes || []).length ? c.projectTypes : ['Short-form video', 'Something else']
    const field = (id, label, input, opt) => h('div', { class: 'field' },
      h('label', { for: id }, label, opt && h('span', { class: 'opt' }, ' (optional)')), input, h('p', { class: 'field__err', id: `${id}-err` }))
    const status = h('p', { class: 'form__status', role: 'status', 'aria-live': 'polite' })
    const form = h('form', { class: 'form', id: 'project-form', novalidate: true, 'aria-label': 'Project details' },
      field('f-name', 'Name', h('input', { id: 'f-name', name: 'name', type: 'text', autocomplete: 'name', required: true, 'aria-describedby': 'f-name-err' })),
      field('f-email', 'Email', h('input', { id: 'f-email', name: 'email', type: 'email', autocomplete: 'email', required: true, 'aria-describedby': 'f-email-err' })),
      field('f-type', 'Project type', h('select', { id: 'f-type', name: 'type' }, types.map(t => h('option', null, t)))),
      field('f-budget', 'Monthly volume or budget', h('input', { id: 'f-budget', name: 'budget', type: 'text', placeholder: 'e.g. 12 reels a month' }), true),
      field('f-msg', 'Message', h('textarea', { id: 'f-msg', name: 'message', rows: 4, required: true, 'aria-describedby': 'f-msg-err', placeholder: "What you're making, a link to footage or references, and your deadline." })),
      h('div', { class: 'hp', 'aria-hidden': 'true' }, h('label', { for: 'f-web' }, 'Website'), h('input', { id: 'f-web', name: 'website', tabindex: '-1', autocomplete: 'off' })),
      h('button', { class: 'btn btn--line', type: 'submit' }, c.submitLabel || 'Send', ' ', h('span', { class: 'arr', 'aria-hidden': 'true' }, '→')),
      status)
    const rules = {
      'f-name': [v => v.trim().length > 0, 'Add your name so I know who to reply to.'],
      'f-email': [v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()), 'Add a valid email so I can reply.'],
      'f-msg': [v => v.trim().length > 0, 'Add a few words about your project.'],
    }
    const check = id => {
      const el = $('#' + id, form), [ok, msg] = rules[id], good = ok(el.value)
      el.setAttribute('aria-invalid', String(!good)); $(`#${id}-err`, form).textContent = good ? '' : msg
      return good
    }
    Object.keys(rules).forEach(id => $('#' + id, form).addEventListener('blur', e => { if (e.target.value) check(id) }))
    form.addEventListener('submit', e => {
      e.preventDefault()
      const bad = Object.keys(rules).filter(id => !check(id))
      if (bad.length) return $('#' + bad[0], form).focus()
      const d = new FormData(form)
      if (d.get('website')) return
      if (!s.contactEmail) { status.textContent = 'The contact email is not set yet. Add it in the dashboard under Settings.'; return }
      const body = `Name: ${d.get('name')}\nEmail: ${d.get('email')}\nProject: ${d.get('type')}\nVolume/budget: ${d.get('budget') || '-'}\n\n${d.get('message')}`
      location.href = `mailto:${s.contactEmail}?subject=${encodeURIComponent('New project: ' + d.get('type'))}&body=${encodeURIComponent(body)}`
      status.textContent = `${c.successMessage || ''} If nothing opened, email ${s.contactEmail} directly.`
    })
    return form
  }

  function footer() {
    const s = doc.settings, f = doc.footer, nav = doc.navigation
    const social = [['Instagram', s.instagramUrl], ['LinkedIn', s.linkedinUrl], ['YouTube', s.youtubeUrl]].filter(([, u]) => u)
    const el = $('[data-footer]')
    el.replaceChildren(h('div', { class: 'container' },
      h('div', { class: 'footer__top' },
        h('nav', { class: 'footer__links', 'aria-label': 'Footer' }, (nav.links || []).map(l => h('a', linkAttrs(l.href), l.label))),
        h('ul', { class: 'footer__social' },
          social.map(([n, u]) => h('li', null, h('a', { href: u, target: '_blank', rel: 'noopener' }, n))),
          s.contactEmail && h('li', null, h('a', { href: `mailto:${s.contactEmail}` }, s.contactEmail)))),
      h('p', { class: 'footer__mark', 'aria-hidden': 'true' }, f.brandName),
      h('div', { class: 'footer__bottom' },
        h('p', { class: 'meta' }, (s.copyright || '').replace('{year}', new Date().getFullYear()), f.tagline ? ` · ${f.tagline}` : ''),
        h('p', { class: 'meta' }, h('a', { href: '#top' }, 'Back to top ↑')))))
    el.hidden = false
  }

  function chrome() {
    const nav = doc.navigation, s = doc.settings
    document.title = s.seoTitle || s.siteTitle || document.title
    $('meta[name="description"]')?.setAttribute('content', s.seoDescription || '')
    const fav = url(s.favicon); if (fav) $('#favicon').href = fav
    const logo = url(s.logo)
    $$('[data-brand]').forEach(b => b.replaceChildren(logo ? h('img', { src: logo, alt: nav.brandName, class: 'wordmark__logo' }) : nav.brandName))
    $('[data-nav-links]').replaceChildren(...(nav.links || []).map(l => h('a', linkAttrs(l.href), l.label)))
    $('[data-menu-links]').replaceChildren(...(nav.links || []).map((l, i) => h('a', linkAttrs(l.href), h('span', { class: 'label' }, `00:${pad(i)}`), l.label)))
    for (const sel of ['[data-nav-cta]', '[data-menu-cta]', '[data-mbar-cta]']) {
      const a = $(sel); a.textContent = nav.ctaLabel; Object.entries(linkAttrs(nav.ctaHref)).forEach(([k, v]) => a.setAttribute(k, v))
    }
    $('[data-menu-email]').textContent = s.contactEmail || ''
  }

  /* --------------------------------------------------------- behaviours --- */
  let revealIO = null
  function observeReveal() {
    const items = $$('[data-reveal]:not(.is-in):not([data-watched])')
    if (!('IntersectionObserver' in window) || reduced()) return items.forEach(i => i.classList.add('is-in'))
    revealIO = revealIO || new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-in'); revealIO.unobserve(e.target) } }), { rootMargin: '0px 0px -8% 0px', threshold: 0.01 })
    items.forEach(i => { i.setAttribute('data-watched', ''); revealIO.observe(i) })
  }

  function menu() {
    const m = $('#menu'), btn = $('.nav__menu')
    const set = open => {
      m.classList.toggle('is-open', open); m.setAttribute('aria-hidden', String(!open)); m.inert = !open
      btn.setAttribute('aria-expanded', String(open)); document.body.style.overflow = open ? 'hidden' : ''
      if (open) setTimeout(() => $('.menu__close').focus(), 50); else btn.focus({ preventScroll: true })
    }
    btn.addEventListener('click', () => set(true))
    $('.menu__close').addEventListener('click', () => set(false))
    m.addEventListener('click', e => { if (e.target.closest('a')) set(false) })
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && m.classList.contains('is-open')) set(false) })
  }

  function anchors() {
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href^="#"]')
      if (!a) return
      const id = a.getAttribute('href').slice(1)
      const t = id ? document.getElementById(id) : null
      if (!t) return
      e.preventDefault()
      if (id === 'top') window.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' })
      else t.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' })
      history.replaceState(null, '', id === 'top' ? location.pathname + location.search : '#' + id)
      if (id === 'contact' || id === 'project-form') setTimeout(() => $('#f-name')?.focus({ preventScroll: true }), reduced() ? 0 : 800)
    })
  }

  function scrollEffects() {
    const nav = $('#nav'), ph = $('.playhead'), steps = $('[data-steps]'), mbar = $('[data-mbar]')
    const stepEls = steps ? $$('.step', steps) : []
    const clips = $$('.hero-clip'), speeds = [0.04, 0.1, 0.06]
    const links = $$('.nav__links a')
    let ticking = false
    const update = () => {
      ticking = false
      const y = scrollY, vh = innerHeight, max = document.documentElement.scrollHeight - vh
      ph.style.setProperty('--p', max > 0 ? clamp(y / max, 0, 1).toFixed(4) : 0)
      nav.classList.toggle('is-scrolled', y > 80)
      if (!reduced() && desktop()) clips.forEach((c, i) => c.style.setProperty('--py', `${-clamp(y * speeds[i % 3], 0, 24)}px`))
      if (steps) {
        const r = steps.getBoundingClientRect()
        const p = reduced() ? 1 : clamp((vh * 0.85 - r.top) / (vh * 0.5), 0, 1)
        steps.style.setProperty('--p', p.toFixed(4))
        stepEls.forEach((s, i) => s.classList.toggle('is-on', p >= i / stepEls.length + (i ? 0.02 : 0) - 0.001))
      }
      if (!desktop()) {
        const hero = $('#top')?.getBoundingClientRect().bottom ?? 0, contact = $('#contact')?.getBoundingClientRect().top ?? Infinity
        const show = hero < 0 && contact > vh * 0.6 && !$('#menu').classList.contains('is-open')
        mbar.classList.toggle('is-visible', show); mbar.setAttribute('aria-hidden', String(!show)); $('a', mbar).tabIndex = show ? 0 : -1
      }
      let active = null
      links.forEach(a => { const t = document.getElementById(a.getAttribute('href').slice(1)); if (t && t.getBoundingClientRect().top < vh * 0.5) active = a })
      links.forEach(a => a === active ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'))
    }
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update) } }, { passive: true })
    addEventListener('resize', update)
    update()
  }

  function siteNote(source) {
    const note = $('[data-site-note]')
    if (PREVIEW) {
      note.replaceChildren(h('span', null, 'Preview: draft projects and hidden items are showing.'), h('a', { href: 'index.html' }, 'Exit preview'), h('a', { href: 'admin.html' }, 'Dashboard'))
      note.hidden = false
    } else if (source === 'browser') {
      let dismissed = false
      try { dismissed = sessionStorage.getItem('mahfuz-portfolio:note') === '1' } catch {}
      if (dismissed) return
      note.classList.add('site-note--quiet')
      note.replaceChildren(
        h('span', null, 'You’re seeing this browser’s copy. Visitors see it after you export for publishing.'),
        h('a', { href: 'admin.html#publish' }, 'How'),
        h('button', { type: 'button', 'aria-label': 'Hide this note', onclick: () => { note.hidden = true; try { sessionStorage.setItem('mahfuz-portfolio:note', '1') } catch {} } }, '✕'))
      note.hidden = false
    }
  }

  /* -------------------------------------------------------------- boot --- */
  async function boot() {
    let source
    try { source = await load() }
    catch (err) {
      $('[data-loading]').replaceChildren(h('p', { class: 'body' }, 'The site could not load its content: ', err.message))
      return
    }
    chrome()
    const main = $('#main')
    $('[data-loading]').remove()
    let n = 0
    for (const key of doc.sections.order) {
      if (key !== 'hero' && doc.sections.enabled[key] === false) continue
      const fn = SECTIONS[key]
      if (!fn) continue
      const el = fn(`00:${pad(n)}`)
      if (el) { main.append(el); n++ }
    }
    footer()
    Player.init(); menu(); anchors(); observeReveal(); scrollEffects(); siteNote(source)
    if (location.hash.length > 1) setTimeout(() => document.getElementById(location.hash.slice(1))?.scrollIntoView(), 50)
    // Reload automatically when the dashboard (another tab) saves changes.
    addEventListener('storage', e => { if (e.key === 'mahfuz-portfolio:changed') location.reload() })
  }

  boot()
})()
