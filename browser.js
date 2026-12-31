// Both Godot and the invitation handshake save the same IDBFS snapshot.
// Serialize them and keep the live profile in memory if a write needs retrying.
export function bindStorage(fs, dialog) {
  const sync = fs.syncfs.bind(fs)
  const retry = dialog.querySelector('button')
  let pending = Promise.resolve()
  const save = () => new Promise((resolve, reject) => {
    sync(false, error => error ? reject(error) : resolve())
  })
  async function commit() {
    for (;;) {
      try {
        await save()
        if (dialog.open) dialog.close()
        return
      } catch {
        if (!dialog.open) dialog.showModal()
        await new Promise(resolve => retry.addEventListener('click', resolve, { once: true }))
      }
    }
  }
  window.savePlayerProfile = () => {
    pending = pending.then(commit)
    return pending
  }
  fs.syncfs = (populate, callback) => {
    if (typeof populate === 'function') callback = populate
    else if (populate) return sync(populate, callback)
    window.savePlayerProfile().then(() => callback(null), callback)
  }
  dialog.oncancel = event => event.preventDefault()
}

export function bindPaste(canvas, hint) {
  let paste, revision = 0
  const cancel = () => {
    revision++
    hint.hidden = true
  }
  window.setPasteTarget = target => {
    cancel()
    paste = target
  }
  // Only an explicit menu action needs permission. Ignore a late reply if the
  // player has changed fields, typed, or pasted something else in the meantime.
  window.pasteFromMenu = async () => {
    const request = ++revision
    let text
    try {
      text = await navigator.clipboard.readText()
    } catch {
      if (request === revision) hint.hidden = false
      return
    }
    if (text && request === revision) paste?.(text)
  }
  const game = target => target === canvas || target.classList?.contains('ime')
  // Let the browser produce a real paste event before Godot can cancel the shortcut.
  function shortcut(event) {
    if (event.type === 'keydown') cancel()
    if (!game(event.target) || event.altKey || event.isComposing) return
    const pasteKey = event.key.toLowerCase() === 'v' || event.code === 'KeyV'
    if (((event.ctrlKey || event.metaKey) && pasteKey) || (event.shiftKey && event.key === 'Insert')) {
      event.stopImmediatePropagation()
    }
  }
  window.addEventListener('keydown', shortcut, true)
  window.addEventListener('keyup', shortcut, true)
  window.addEventListener('pointerdown', cancel, true)
  window.addEventListener('paste', event => {
    cancel()
    // Keep Godot's global clipboard cache empty, including for native touch fields.
    event.stopImmediatePropagation()
    if (!game(event.target)) return
    event.preventDefault()
    const text = event.clipboardData?.getData('text/plain')
    if (text) paste?.(text)
  }, true)
}
