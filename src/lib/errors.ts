const errorMessage = (error: unknown) => {
  if (typeof error === 'object' && error !== null) {
    const candidate = error as { message?: unknown; response?: unknown }
    if (typeof candidate.message === 'string' && candidate.message) return candidate.message
    if (typeof candidate.response === 'object' && candidate.response !== null) {
      const response = candidate.response as { message?: unknown; data?: unknown }
      if (typeof response.message === 'string' && response.message) return response.message
    }
  }
  return 'Nieznany błąd.'
}

export { errorMessage }
