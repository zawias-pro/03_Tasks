const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789'

const createId = (length = 15) => {
  const bytes = crypto.getRandomValues(new Uint8Array(length))
  let id = ''
  for (const byte of bytes) {
    id += alphabet[byte % alphabet.length]
  }
  return id
}

export { createId }
