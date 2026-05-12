self.onmessage = (event) => {
  const { id, raw, receivedAt } = event.data || {}
  try {
    const payload = JSON.parse(raw)
    self.postMessage({ id, payload, receivedAt })
  } catch (error) {
    self.postMessage({
      id,
      receivedAt,
      error: error instanceof Error ? error.message : 'Invalid stream payload',
    })
  }
}
