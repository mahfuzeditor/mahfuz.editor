/* ============================================================================
   zip.js — tiny dependency-free ZIP writer/reader used for backups and the
   publishing export. Files are stored uncompressed (videos and images are
   already compressed). Reading also supports ZIPs re-saved with normal
   compression (uses the browser's built-in DecompressionStream).
   Limit: 4 GB per archive (no ZIP64).
   ============================================================================ */
(function () {
  'use strict'

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1
      t[n] = c >>> 0
    }
    return t
  })()

  async function crc32(blob, onProgress) {
    let crc = 0xFFFFFFFF
    const CHUNK = 4 * 1024 * 1024
    for (let pos = 0; pos < blob.size; pos += CHUNK) {
      const bytes = new Uint8Array(await blob.slice(pos, pos + CHUNK).arrayBuffer())
      for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8)
      onProgress && onProgress(Math.min(blob.size, pos + CHUNK))
    }
    return (crc ^ 0xFFFFFFFF) >>> 0
  }

  function dosDateTime(d) {
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2)
    const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
    return { time, date }
  }

  /**
   * Build a ZIP Blob.
   * @param {{name: string, data: Blob|string}[]} files
   * @param {(fraction:number)=>void} [onProgress]
   */
  async function createZip(files, onProgress) {
    const enc = new TextEncoder()
    const parts = []
    const central = []
    let offset = 0
    const total = files.reduce((n, f) => n + (typeof f.data === 'string' ? f.data.length : f.data.size), 0) || 1
    let done = 0
    const { time, date } = dosDateTime(new Date())

    for (const f of files) {
      const blob = typeof f.data === 'string' ? new Blob([f.data], { type: 'text/plain' }) : f.data
      const name = enc.encode(f.name)
      const crc = await crc32(blob, n => onProgress && onProgress((done + n) / total))
      done += blob.size
      if (offset + blob.size > 0xFFFFFFFF) throw new Error('The backup is larger than 4 GB. Remove some large videos and try again.')

      const local = new DataView(new ArrayBuffer(30))
      local.setUint32(0, 0x04034b50, true)
      local.setUint16(4, 20, true)          // version needed
      local.setUint16(6, 0x0800, true)      // UTF-8 names
      local.setUint16(8, 0, true)           // stored
      local.setUint16(10, time, true)
      local.setUint16(12, date, true)
      local.setUint32(14, crc, true)
      local.setUint32(18, blob.size, true)
      local.setUint32(22, blob.size, true)
      local.setUint16(26, name.length, true)
      local.setUint16(28, 0, true)
      parts.push(local.buffer, name, blob)

      const c = new DataView(new ArrayBuffer(46))
      c.setUint32(0, 0x02014b50, true)
      c.setUint16(4, 20, true)
      c.setUint16(6, 20, true)
      c.setUint16(8, 0x0800, true)
      c.setUint16(10, 0, true)
      c.setUint16(12, time, true)
      c.setUint16(14, date, true)
      c.setUint32(16, crc, true)
      c.setUint32(20, blob.size, true)
      c.setUint32(24, blob.size, true)
      c.setUint16(28, name.length, true)
      c.setUint32(42, offset, true)
      central.push(c.buffer, name)
      offset += 30 + name.length + blob.size
    }
    const cdSize = central.reduce((n, p) => n + (p.byteLength ?? p.length), 0)
    const end = new DataView(new ArrayBuffer(22))
    end.setUint32(0, 0x06054b50, true)
    end.setUint16(8, files.length, true)
    end.setUint16(10, files.length, true)
    end.setUint32(12, cdSize, true)
    end.setUint32(16, offset, true)
    onProgress && onProgress(1)
    return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' })
  }

  /**
   * Read a ZIP Blob. Returns { name: Blob } for every file.
   */
  async function readZip(blob) {
    const tailSize = Math.min(blob.size, 65557)
    const tail = new DataView(await blob.slice(blob.size - tailSize).arrayBuffer())
    let eocd = -1
    for (let i = tail.byteLength - 22; i >= 0; i--) {
      if (tail.getUint32(i, true) === 0x06054b50) { eocd = i; break }
    }
    if (eocd < 0) throw new Error('This file is not a valid backup ZIP.')
    const count = tail.getUint16(eocd + 10, true)
    const cdSize = tail.getUint32(eocd + 12, true)
    const cdOffset = tail.getUint32(eocd + 16, true)
    const cd = new DataView(await blob.slice(cdOffset, cdOffset + cdSize).arrayBuffer())
    const dec = new TextDecoder()
    const out = {}
    let p = 0
    for (let i = 0; i < count; i++) {
      if (cd.getUint32(p, true) !== 0x02014b50) throw new Error('The backup ZIP is damaged.')
      const method = cd.getUint16(p + 10, true)
      const compSize = cd.getUint32(p + 20, true)
      const nameLen = cd.getUint16(p + 28, true)
      const extraLen = cd.getUint16(p + 30, true)
      const commentLen = cd.getUint16(p + 32, true)
      const localOffset = cd.getUint32(p + 42, true)
      const name = dec.decode(new Uint8Array(cd.buffer, p + 46, nameLen))
      p += 46 + nameLen + extraLen + commentLen
      if (name.endsWith('/')) continue
      const lh = new DataView(await blob.slice(localOffset, localOffset + 30).arrayBuffer())
      const start = localOffset + 30 + lh.getUint16(26, true) + lh.getUint16(28, true)
      const data = blob.slice(start, start + compSize)
      if (method === 0) out[name] = data
      else if (method === 8 && 'DecompressionStream' in window) {
        out[name] = await new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob()
      } else throw new Error('This ZIP uses a compression this browser cannot read. Use the original backup file.')
    }
    return out
  }

  window.Zip = { createZip, readZip }
})()
