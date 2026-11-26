/* ============================================================================
   storage.js — small browser-storage helpers
   - localStorage: simple preferences (last dashboard tab, etc.) and the
     admin password hash
   - sessionStorage: the current login session (ends when the browser closes)

   SECURITY NOTE: this is a DEMONSTRATION login for a standalone site. The
   password is hashed (PBKDF2) so it isn't stored as plain text, but anything
   that runs only in the browser can be bypassed by someone with access to
   this computer or these files. It is NOT secure production authentication.
   See README.md → "Going live securely".
   ============================================================================ */
(function () {
  'use strict'

  const PREFIX = 'mahfuz-portfolio:'
  const SESSION_KEY = PREFIX + 'session'
  const CRED_KEY = PREFIX + 'credentials'
  const SESSION_HOURS = 8

  const safe = fn => { try { return fn() } catch { return null } }

  const prefs = {
    get(key, fallback = null) {
      const raw = safe(() => localStorage.getItem(PREFIX + key))
      if (raw == null) return fallback
      try { return JSON.parse(raw) } catch { return fallback }
    },
    set(key, value) { safe(() => localStorage.setItem(PREFIX + key, JSON.stringify(value))) },
    remove(key) { safe(() => localStorage.removeItem(PREFIX + key)) },
  }

  const toHex = buf => Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('')
  const fromHex = hex => new Uint8Array(hex.match(/.{2}/g).map(h => parseInt(h, 16)))

  async function hashPassword(password, saltHex, iterations = 210000) {
    if (!window.crypto || !crypto.subtle) throw new Error('This browser blocks the secure hashing needed for the login. Open the site from your computer (file) or localhost, or use Chrome/Edge.')
    const salt = saltHex ? fromHex(saltHex) : crypto.getRandomValues(new Uint8Array(16))
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256)
    return { salt: toHex(salt), hash: toHex(bits), iterations }
  }

  const auth = {
    hasPassword() { return !!safe(() => localStorage.getItem(CRED_KEY)) },

    async setPassword(password) {
      if (typeof password !== 'string' || password.length < 8) throw new Error('Use at least 8 characters.')
      const cred = await hashPassword(password)
      localStorage.setItem(CRED_KEY, JSON.stringify(cred))
      this.startSession()
    },

    async check(password) {
      const cred = JSON.parse(safe(() => localStorage.getItem(CRED_KEY)) || 'null')
      if (!cred) return false
      const attempt = await hashPassword(password, cred.salt, cred.iterations)
      // constant-time-ish comparison
      let diff = 0
      for (let i = 0; i < cred.hash.length; i++) diff |= cred.hash.charCodeAt(i) ^ (attempt.hash.charCodeAt(i) || 0)
      return diff === 0
    },

    async login(password) {
      const ok = await this.check(password)
      if (ok) this.startSession()
      return ok
    },

    async changePassword(current, next) {
      if (!(await this.check(current))) throw new Error('Your current password is incorrect.')
      await this.setPassword(next)
    },

    /** Removes the login only (your website content is not touched). */
    resetLogin() {
      safe(() => localStorage.removeItem(CRED_KEY))
      this.logout()
    },

    startSession() {
      const token = toHex(crypto.getRandomValues(new Uint8Array(16)))
      safe(() => sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token, expires: Date.now() + SESSION_HOURS * 3600e3 })))
    },

    isLoggedIn() {
      const s = JSON.parse(safe(() => sessionStorage.getItem(SESSION_KEY)) || 'null')
      return !!s && s.expires > Date.now() && this.hasPassword()
    },

    logout() { safe(() => sessionStorage.removeItem(SESSION_KEY)) },
  }

  window.AppStorage = { prefs, auth }
})()
