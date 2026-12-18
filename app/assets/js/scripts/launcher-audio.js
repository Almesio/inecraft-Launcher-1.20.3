/* Original, locally synthesized launcher theme. No external audio or network request. */
(() => {
    const button = document.getElementById('launcherMusicToggle')
    if (!button) return

    const STORAGE_KEY = 'mariusLauncherMusicEnabled'
    let enabled = localStorage.getItem(STORAGE_KEY) !== 'false'
    let audioContext = null
    let loopTimer = null
    let step = 0

    // A gentle, original 8-bit-inspired melody in C major.
    const melody = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880.00, 698.46,
                    523.25, 659.25, 783.99, 1046.50, 987.77, 783.99, 659.25, 587.33,
                    523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880.00, 698.46,
                    783.99, 698.46, 659.25, 587.33, 523.25, 587.33, 659.25, 523.25]
    const bass = [130.81, 174.61, 146.83, 196.00, 130.81, 174.61, 146.83, 196.00]

    function tone(frequency, duration, type, volume) {
        if (!audioContext || audioContext.state === 'closed') return
        const oscillator = audioContext.createOscillator()
        const gain = audioContext.createGain()
        const now = audioContext.currentTime
        oscillator.type = type
        oscillator.frequency.setValueAtTime(frequency, now)
        gain.gain.setValueAtTime(0.0001, now)
        gain.gain.linearRampToValueAtTime(volume, now + 0.018)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
        oscillator.connect(gain)
        gain.connect(audioContext.destination)
        oscillator.start(now)
        oscillator.stop(now + duration + 0.03)
        oscillator.onended = () => { oscillator.disconnect(); gain.disconnect() }
    }

    function tick() {
        const note = melody[step % melody.length]
        tone(note, 0.22, 'triangle', 0.035)
        if (step % 4 === 0) tone(bass[(step / 4) % bass.length], 0.62, 'sine', 0.055)
        if (step % 8 === 4) tone(note / 2, 0.32, 'sine', 0.018)
        step = (step + 1) % melody.length
    }

    async function startMusic() {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext
        if (!AudioContextClass) {
            button.textContent = '♫ SON : INDISPONIBLE'
            return
        }
        if (!audioContext || audioContext.state === 'closed') audioContext = new AudioContextClass()
        await audioContext.resume()
        if (loopTimer === null) {
            step = 0
            tick()
            loopTimer = window.setInterval(tick, 260)
        }
        button.textContent = '♫ SON : ON'
        button.setAttribute('aria-label', 'Couper la musique')
    }

    async function stopMusic() {
        if (loopTimer !== null) window.clearInterval(loopTimer)
        loopTimer = null
        if (audioContext && audioContext.state !== 'closed') await audioContext.close()
        audioContext = null
        button.textContent = '♫ SON : OFF'
        button.setAttribute('aria-label', 'Activer la musique')
    }

    button.addEventListener('click', async () => {
        enabled = !enabled
        localStorage.setItem(STORAGE_KEY, String(enabled))
        if (enabled) await startMusic()
        else await stopMusic()
    })

    if (enabled) {
        startMusic().catch(error => {
            console.warn('[LauncherMusic] Audio could not start:', error)
            button.textContent = '♫ SON : CLIQUER'
        })
    } else {
        button.textContent = '♫ SON : OFF'
        button.setAttribute('aria-label', 'Activer la musique')
    }
})()
