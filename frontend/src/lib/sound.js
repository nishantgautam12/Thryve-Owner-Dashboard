/* Thryve Signature Notification Sound (Scissors Snip + Subtle Chime) */

const SOUND_PREF_KEY = 'thryve_sound_enabled'

export function isNotificationSoundEnabled() {
  try {
    return localStorage.getItem(SOUND_PREF_KEY) !== 'false'
  } catch {
    return true
  }
}

export function setNotificationSoundEnabled(enabled) {
  try {
    localStorage.setItem(SOUND_PREF_KEY, enabled ? 'true' : 'false')
  } catch {
    /* ignore */
  }
}

export function playThryveNotificationSound(force = false) {
  if (!force && !isNotificationSoundEnabled()) return
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const now = ctx.currentTime

    // Crisp scissors snip
    const bufferSize = Math.floor(ctx.sampleRate * 0.065)
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 2.2)
    }
    const noise = ctx.createBufferSource()
    noise.buffer = buffer
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.setValueAtTime(3200, now)
    const g1 = ctx.createGain()
    g1.gain.setValueAtTime(0.22, now)
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.065)
    noise.connect(hp)
    hp.connect(g1)
    g1.connect(ctx.destination)
    noise.start(now)

    // Subtle warm chime
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(880, now + 0.08)
    osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.22)
    const g2 = ctx.createGain()
    g2.gain.setValueAtTime(0.001, now + 0.075)
    g2.gain.linearRampToValueAtTime(0.11, now + 0.095)
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.42)
    osc.connect(g2)
    g2.connect(ctx.destination)
    osc.start(now + 0.075)
    osc.stop(now + 0.44)

    window.setTimeout(() => { ctx.close().catch(() => {}) }, 600)
  } catch {
    /* ignore autoplay restrictions */
  }
}
