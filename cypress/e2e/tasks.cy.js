describe('03_Tasks E2E', () => {
  const unique = (prefix) => `${prefix} ${Date.now()}-${Math.floor(Math.random() * 10000)}`
  const ownerEmail = 'owner@example.com'
  const ownerPassword = 'e2e-user-pass'

  const login = () => {
    cy.visit('/')
    cy.get('input[type="email"]').should('be.visible').type(ownerEmail)
    cy.get('input[type="password"]').should('be.visible').type(ownerPassword, { log: false })
    cy.contains('button', 'Zaloguj się').click()
    cy.get('header').should('be.visible')
  }

  const capture = (title) => {
    cy.get('input[placeholder="Co masz do zrobienia?"]:visible').type(`${title}{enter}`)
    cy.contains('button', title).should('be.visible')
    cy.get('[data-toast="success"]').should('contain', 'Dodano zadanie')
  }

  const captureMobile = (title) => {
    cy.get('button[aria-label="Dodaj zadanie"]').should('be.visible').click()
    cy.get('[data-testid="mobile-capture"]').should('be.visible')
    cy.get('#mobile-capture-input').type(`${title}{enter}`)
    cy.get('[data-testid="mobile-capture"]').should('not.exist')
    cy.get('header h1').should('contain', 'Inbox')
    cy.contains('button', title).should('be.visible')
    cy.get('[data-toast="success"]').should('contain', 'Dodano zadanie')
  }

  const openTask = (title) => {
    cy.contains('button', title).click()
    cy.get('[role="dialog"]').should('be.visible')
  }

  const openTab = (name) => {
    cy.get('[role="dialog"]').contains('button', name).click()
  }

  const waitSynced = () => {
    cy.get('header [data-sync-state="synced"]', { timeout: 30000 }).should('exist')
  }

  const localDateKey = (offsetDays) => {
    const date = new Date()
    date.setDate(date.getDate() + offsetDays)
    const pad = (value) => String(value).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  }

  const setDateInput = (input, value) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }

  it('capture, edit, tags, comments, follow-up, history, delete and restore', () => {
    cy.on('window:confirm', () => true)
    const title = unique('E2E inbox')
    const edited = `${title} edited`
    login()
    capture(title)
    openTask(title)

    cy.contains('label', 'Tytuł').find('input').clear().type(edited)
    cy.contains('label', 'Opis').find('textarea').type('opis testowy')
    cy.contains('label', 'Status').find('select').select('done')
    cy.get('[role="dialog"] button[type="submit"]').should('be.disabled')
    cy.contains('label', 'Resolution').find('select').select('completed')
    cy.contains('label', 'Priorytet').find('select').select('high')

    cy.get('[role="dialog"] input[placeholder="Nowy tag"]').type('Praca').should('have.value', 'Praca')
    cy.get('[role="dialog"]').contains('button', 'Dodaj tag').click()
    cy.get('[role="dialog"] button[aria-label="Usuń tag Praca"]').should('be.visible')
    cy.get('[role="dialog"]').contains('button', 'Wybierz tagi').click()
    cy.get('[role="dialog"] input[placeholder="Szukaj tagu..."]').type('Pra')
    cy.get('[role="dialog"] button[aria-pressed="true"]').should('contain', '#Praca').and(($el) => {
      expect($el[0].getBoundingClientRect().height).to.be.at.least(44)
    })
    cy.get('[role="dialog"]').contains('button', 'Zwiń tagi').click()

    openTab('Aktywność')
    cy.get('input[placeholder="Dodaj komentarz..."]').type('komentarz testowy')
    cy.get('[role="dialog"]').contains('button', /^Dodaj$/).click()
    cy.contains('komentarz testowy').should('be.visible')

    openTab('Zadanie')
    cy.contains('label', 'Dodaj do Today').find('input').check()
    cy.get('[role="dialog"] button[type="submit"]').click()
    cy.get('[role="dialog"]').should('not.exist')
    cy.get('[data-toast="success"]').should('contain', 'Zapisano zmiany')
    waitSynced()
    cy.contains('button', 'Wszystkie').click()
    cy.contains('button', edited).should('be.visible').click()
    openTab('Aktywność')
    cy.contains('Zmieniono zadanie').should('be.visible')
    cy.contains('Tytuł:').should('be.visible')
    cy.contains('Status:').should('be.visible')
    cy.contains('Otwarte').should('be.visible')
    cy.contains('Zrobione').should('be.visible')
    cy.contains('Priorytet:').should('be.visible')
    cy.contains('dodano #Praca').should('be.visible')

    openTab('Relacje')
    cy.get('input[placeholder="Następne zadanie..."]').type('Następne zadanie E2E')
    cy.get('[role="dialog"]').contains('button', 'Utwórz następne').click()
    cy.get('[data-toast="success"]').should('contain', 'Dodano następne zadanie')
    cy.contains('label', 'Tytuł').find('input').should('have.value', 'Następne zadanie E2E')
    cy.get('header h1').should('contain', 'Inbox')
    openTab('Relacje')
    cy.get('[role="dialog"]').contains('button', `Następuje po: ${edited}`).click()
    cy.contains('label', 'Tytuł').find('input').should('have.value', edited)
    openTab('Relacje')
    cy.get('[role="dialog"]').contains('button', 'Poprzedza: Następne zadanie E2E').should('be.visible')

    cy.get('[role="dialog"]').contains('button', 'Usuń').click()
    cy.get('[role="dialog"]').should('not.exist')
    cy.get('[data-toast="success"]').should('contain', 'Usunięto zadanie').and('contain', 'Cofnij')
    cy.get('h1').filter(':visible').should('contain', 'Inbox')
    cy.contains('button', 'Następne zadanie E2E').should('be.visible')

    cy.contains('button', 'Usunięte').click()
    cy.contains('button', edited).should('be.visible')
    openTask(edited)
    cy.contains('h2', 'Usunięte zadanie').should('be.visible')
    cy.contains('button', 'Przywróć').click()
    cy.get('[role="dialog"]').should('not.exist')
    cy.get('[data-toast="success"]').should('contain', 'Przywrócono zadanie')
    cy.contains('button', 'Wszystkie').click()
    cy.contains('button', edited).should('have.attr', 'data-status', 'done').and('be.visible')
    cy.contains('button', edited).find('.line-through').should('contain', edited)
    cy.contains('button', 'Today').click()
    cy.contains('button', edited).should('be.visible')

    cy.contains('button', 'Timeline').click()
    cy.get('input[placeholder="Szukaj zadań..."]').type(edited)
    cy.contains('button', edited).should('not.exist')
    cy.contains('label', 'Pokaż zrobione').find('input').check()
    cy.contains('button', edited).should('be.visible')
    cy.get('input[placeholder="Szukaj zadań..."]').clear()
    cy.get('aside').contains('button', 'Praca').click()
    cy.contains('button', edited).should('be.visible')
  })

  it('captures offline and synchronizes when back online', () => {
    const title = unique('Offline capture')
    login()
    cy.window().then((win) => {
      Object.defineProperty(win.navigator, 'onLine', { configurable: true, get: () => false })
      win.dispatchEvent(new win.Event('offline'))
    })
    cy.contains('Offline').should('be.visible')
    capture(title)
    cy.contains(/Offline, \d+ zmian czeka/).should('be.visible')
    cy.window().then((win) => {
      Object.defineProperty(win.navigator, 'onLine', { configurable: true, get: () => true })
      win.dispatchEvent(new win.Event('online'))
    })
    waitSynced()
    cy.reload()
    cy.get('input[placeholder="Co masz do zrobienia?"]').should('be.visible')
    cy.contains('button', title).should('be.visible')
  })

  it('creates the next cadence task after completion', () => {
    const title = unique('Kadencja')
    login()
    capture(title)
    waitSynced()
    openTask(title)
    openTab('Harmonogram')
    cy.contains('label', 'Kadencja').find('select').select('after_completion')
    cy.contains('label', 'Co ile dni').find('input').type('7')
    openTab('Zadanie')
    cy.contains('label', 'Status').find('select').select('done')
    cy.contains('label', 'Resolution').find('select').select('completed')
    cy.get('[role="dialog"] button[type="submit"]').click()
    cy.get('[role="dialog"]').should('not.exist')
    waitSynced()
    cy.contains('button', 'Wszystkie').click()
    cy.get('button[data-status="open"]')
      .filter(`:contains("${title}")`)
      .should('have.length', 1)
      .click()
    cy.get('[role="dialog"]').should('be.visible')
    openTab('Relacje')
    cy.contains(`Następuje po: ${title}`).should('be.visible')
  })

  it('edits and displays date times in local time', () => {
    const title = unique('Czas lokalny')
    login()
    capture(title)
    openTask(title)
    cy.get('#task-due-at').should('have.attr', 'type', 'date').then(($el) => {
      setDateInput($el[0], '2026-12-31')
    })
    cy.get('[role="dialog"] button[type="submit"]').click()
    cy.get('[role="dialog"]').should('not.exist')
    cy.contains('button', title).should('contain', '2026-12-31')
    waitSynced()
    openTask(title)
    openTab('Aktywność')
    cy.contains('Termin:').parent().should('contain', '2026-12-31').and('not.contain', '00:30')
  })

  it('searches relation targets and shows reciprocal relations both ways', () => {
    const first = unique('Relacja A')
    const second = unique('Relacja B')
    login()
    capture(first)
    capture(second)
    openTask(first)
    openTab('Relacje')
    cy.get('[role="dialog"] select[aria-label="Rodzaj relacji"] option')
      .should('have.length', 5)
      .then(($options) => {
        expect([...$options].map((option) => option.textContent.trim())).to.deep.equal([
          'dotyczy',
          'jest blokowane przez',
          'blokuje',
          'następuje po',
          'poprzedza',
        ])
      })
    cy.get('[role="dialog"] input[aria-label="Szukaj zadania do relacji"]').type(second)
    cy.get('[role="dialog"] [data-relation-result]').should('have.length', 1).and('contain', second).click()
    cy.contains('Wybrany task docelowy').should('be.visible')
    cy.get('[role="dialog"]').contains('button', 'Dodaj relację').click()
    cy.get('[data-toast="success"]').should('contain', 'Dodano relację')
    cy.get('[role="dialog"]').contains('button', `Powiązane z: ${second}`).click()
    cy.contains('label', 'Tytuł').find('input').should('have.value', second)
    openTab('Relacje')
    cy.get('[role="dialog"]').contains('button', `Powiązane z: ${first}`).should('be.visible')

    cy.get('[role="dialog"] select[aria-label="Rodzaj relacji"]').select('blocks')
    cy.get('[role="dialog"] input[aria-label="Szukaj zadania do relacji"]').type(first)
    cy.get('[role="dialog"] [data-relation-result]').should('have.length', 1).and('contain', first).click()
    cy.get('[role="dialog"]').contains('button', 'Dodaj relację').click()
    cy.get('[role="dialog"]').contains('button', `Blokuje: ${first}`).click()
    cy.contains('label', 'Tytuł').find('input').should('have.value', first)
    openTab('Relacje')
    cy.get('[role="dialog"]').contains('button', `Jest blokowane przez: ${second}`).should('be.visible')

    cy.get('[role="dialog"] select[aria-label="Rodzaj relacji"]').select('followed_by')
    cy.get('[role="dialog"] input[aria-label="Szukaj zadania do relacji"]').type(second)
    cy.get('[role="dialog"] [data-relation-result]').should('have.length', 1).and('contain', second).click()
    cy.get('[role="dialog"]').contains('button', 'Dodaj relację').click()
    cy.get('[role="dialog"]').contains('button', `Poprzedza: ${second}`).click()
    cy.contains('label', 'Tytuł').find('input').should('have.value', second)
    openTab('Relacje')
    cy.get('[role="dialog"]').contains('button', `Następuje po: ${first}`).should('be.visible')
  })

  it('asks before discarding unsaved edits and switching to a linked task', () => {
    const first = unique('Zmiany A')
    const second = unique('Zmiany B')
    const changed = `${first} zmienione`
    login()
    capture(first)
    capture(second)
    openTask(first)
    openTab('Relacje')
    cy.get('[role="dialog"] select[aria-label="Rodzaj relacji"]').select('relates_to')
    cy.get('[role="dialog"] input[aria-label="Szukaj zadania do relacji"]').type(second)
    cy.get('[role="dialog"] [data-relation-result]').should('have.length', 1).and('contain', second).click()
    cy.get('[role="dialog"]').contains('button', 'Dodaj relację').click()
    openTab('Zadanie')
    cy.contains('label', 'Tytuł').find('input').clear().type(changed)
    cy.contains('Niezapisane zmiany').should('be.visible')

    cy.window().then((win) => {
      cy.stub(win, 'confirm').as('confirm').returns(false)
    })
    cy.get('[role="dialog"] button[aria-label="Zamknij"]').click()
    cy.get('[role="dialog"]').should('be.visible')
    cy.get('@confirm').should((stub) => {
      expect(stub.firstCall.args[0]).to.contain('niezapisane zmiany')
    })
    cy.contains('label', 'Tytuł').find('input').should('have.value', changed)
    cy.get('[role="dialog"]').contains('button', 'Anuluj').click()
    cy.get('[role="dialog"]').should('be.visible')

    openTab('Relacje')
    cy.get('[role="dialog"]').contains('button', `Powiązane z: ${second}`).click()
    cy.get('[role="dialog"]').contains('button', `Powiązane z: ${second}`).should('be.visible')
    openTab('Zadanie')
    cy.contains('label', 'Tytuł').find('input').should('have.value', changed)

    cy.get('@confirm').then((stub) => {
      stub.returns(true)
    })
    cy.get('[role="dialog"]').contains('button', 'Anuluj').click()
    cy.get('[role="dialog"]').should('not.exist')
    openTask(first)
    cy.contains('label', 'Tytuł').find('input').should('have.value', first)
  })

  it('marks events and hides them from task lists until toggled', () => {
    const title = unique('Wydarzenie E2E')
    login()
    capture(title)
    openTask(title)
    cy.contains('label', 'Typ').find('select').select('event')
    cy.get('#task-due-at').then(($el) => {
      setDateInput($el[0], localDateKey(0))
    })
    openTab('Aktywność')
    cy.get('input[placeholder="Dodaj komentarz..."]').type('komentarz wydarzenia')
    cy.get('[role="dialog"]').contains('button', /^Dodaj$/).click()
    cy.contains('komentarz wydarzenia').should('be.visible')
    openTab('Zadanie')
    cy.get('[role="dialog"] button[type="submit"]').click()
    cy.get('[role="dialog"]').should('not.exist')
    cy.contains('button', title).should('not.exist')
    cy.contains('aside button', 'Wszystkie').click()
    cy.contains('button', title).should('not.exist')
    cy.contains('label', 'Pokaż wydarzenia').find('input').check()
    cy.contains('button', title).should('contain', 'Wydarzenie')
    cy.contains('label', 'Pokaż wydarzenia').find('input').uncheck()
    cy.contains('button', title).should('not.exist')
    cy.get('input[placeholder="Szukaj zadań..."]').type(title)
    cy.contains('button', title).should('not.exist')
    cy.contains('label', 'Pokaż wydarzenia').find('input').check()
    cy.contains('button', title).should('contain', 'Wydarzenie')
  })

  it('groups timeline into overdue, today, tomorrow and later dates', () => {
    const overdueTitle = unique('Timeline overdue')
    const todayTitle = unique('Timeline today')
    const tomorrowTitle = unique('Timeline tomorrow')
    const dueDates = [
      [overdueTitle, localDateKey(-1)],
      [todayTitle, localDateKey(0)],
      [tomorrowTitle, localDateKey(1)],
    ]
    login()
    for (const [title, date] of dueDates) {
      capture(title)
      openTask(title)
      cy.get('#task-due-at').then(($el) => {
        setDateInput($el[0], date)
      })
      cy.get('[role="dialog"] button[type="submit"]').click()
      cy.get('[role="dialog"]').should('not.exist')
    }
    cy.contains('button', 'Timeline').click()
    cy.get('section[data-timeline-group]').then(($sections) => {
      const keys = [...$sections].map((section) => section.getAttribute('data-timeline-group'))
      expect(keys.slice(0, 3)).to.deep.equal(['overdue', localDateKey(0), localDateKey(1)])
    })
    cy.get('section[data-timeline-group="overdue"] h2').should('contain', 'Po terminie')
    cy.get(`section[data-timeline-group="${localDateKey(0)}"] h2`).should('contain', 'Dziś')
    cy.get(`section[data-timeline-group="${localDateKey(1)}"] h2`).should('contain', 'Jutro')
    cy.get('section[data-timeline-group="overdue"]').should('contain', overdueTitle)
    cy.contains('section[data-timeline-group]', 'Dziś').should('contain', todayTitle)
    cy.contains('section[data-timeline-group]', 'Jutro').should('contain', tomorrowTitle)

    cy.contains('button', todayTitle).click()
    cy.contains('label', 'Status').find('select').select('done')
    cy.contains('label', 'Resolution').find('select').select('completed')
    cy.get('[role="dialog"] button[type="submit"]').click()
    cy.get('[role="dialog"]').should('not.exist')
    cy.contains('section[data-timeline-group]', 'Dziś')
      .contains('button', todayTitle)
      .find('.line-through')
      .should('contain', todayTitle)
  })

  it('sorts tasks by title, created and updated in both directions', () => {
    const prefix = unique('Sortowanie')
    const alpha = `${prefix} Alfa`
    const beta = `${prefix} Beta`
    const shownTitles = () =>
      cy.get('main ul > li button span.block').then(($titles) => [...$titles].map((title) => title.textContent.trim()))
    login()
    capture(alpha)
    capture(beta)
    cy.get('input[placeholder="Szukaj zadań..."]').type(prefix)
    shownTitles().should('deep.equal', [beta, alpha])

    cy.get('select[aria-label="Sortuj zadania"]').select('title')
    shownTitles().should('deep.equal', [beta, alpha])
    cy.get('button[aria-label="Kierunek sortowania"]').click()
    shownTitles().should('deep.equal', [alpha, beta])
    cy.get('button[aria-label="Kierunek sortowania"]').click()
    shownTitles().should('deep.equal', [beta, alpha])

    cy.get('select[aria-label="Sortuj zadania"]').select('created')
    shownTitles().should('deep.equal', [beta, alpha])
    cy.get('button[aria-label="Kierunek sortowania"]').click()
    shownTitles().should('deep.equal', [alpha, beta])

    cy.contains('button', alpha).click()
    cy.contains('label', 'Status').find('select').select('in_progress')
    cy.get('[role="dialog"] button[type="submit"]').click()
    cy.get('[role="dialog"]').should('not.exist')
    cy.get('select[aria-label="Sortuj zadania"]').select('updated')
    shownTitles().should('deep.equal', [beta, alpha])
    cy.get('button[aria-label="Kierunek sortowania"]').click()
    shownTitles().should('deep.equal', [alpha, beta])
  })

  it('keeps the phone layout simple with bottom navigation and a menu', () => {
    cy.viewport(390, 844)
    const title = unique('Telefon anuluj')
    login()
    cy.get('aside').should('not.be.visible')
    cy.get('nav[aria-label="Nawigacja"]').should('be.visible')
    cy.get('nav[aria-label="Nawigacja"] > div > button').should('have.length', 5)
    for (const label of ['Inbox', 'Today', 'Timeline', 'Tagi', 'Menu']) {
      cy.get('nav[aria-label="Nawigacja"]').contains('button', label).should('be.visible')
    }
    cy.get('header h1').should('contain', 'Inbox')
    captureMobile(title)
    cy.contains('button', title).should('have.attr', 'data-highlighted', 'true')
    cy.contains('button', title).should(($el) => {
      const rect = $el[0].getBoundingClientRect()
      expect(rect.height).to.be.at.least(44)
      expect(rect.height).to.be.at.most(52)
      const titleEl = $el[0].querySelector('span.block')
      expect(parseFloat(getComputedStyle(titleEl).fontSize)).to.equal(14)
    })
    openTask(title)
    cy.get('[role="dialog"]').contains('button', 'Anuluj').click()
    cy.get('[role="dialog"]').should('not.exist')
    cy.get('header h1').should('contain', 'Inbox')
    openTask(title)
    cy.get('#task-due-at').should('have.attr', 'type', 'date').then(($el) => {
      setDateInput($el[0], localDateKey(0))
    })
    cy.get('#task-due-at').should(($el) => {
      const rect = $el[0].getBoundingClientRect()
      expect(rect.left).to.be.at.least(0)
      expect(rect.right).to.be.at.most(390)
    })
    cy.contains('button', 'Wyczyść termin').should('be.visible').click()
    cy.get('#task-due-at').should('have.value', '')
    cy.get('[role="dialog"]').contains('button', 'Anuluj').click()
    cy.get('[role="dialog"]').should('not.exist')
    cy.get('nav[aria-label="Nawigacja"]').contains('button', 'Tagi').click()
    cy.get('[data-testid="mobile-tags"]').should('be.visible')
    cy.get('[data-testid="mobile-tags"] input[placeholder="Szukaj tagu..."]').should('be.visible').type('test')
    cy.get('[data-testid="mobile-tags"] button[aria-label="Zamknij tagi"]').first().click()
    cy.get('[data-testid="mobile-tags"]').should('not.exist')
    cy.get('header button[aria-label="Szukaj"]').click()
    cy.get('input[placeholder="Szukaj zadań..."]').should('be.visible').type('test')
    cy.get('nav[aria-label="Nawigacja"]').contains('button', 'Today').click()
    cy.get('header h1').should('contain', 'Today')
    cy.get('input[placeholder="Szukaj zadań..."]').should('not.be.visible')
    cy.get('header button[aria-label="Szukaj"]').click()
    cy.get('header button[aria-label="Zamknij wyszukiwanie"]').click()
    cy.get('header button[aria-label="Menu"]').click()
    cy.get('[data-testid="mobile-menu"]').contains('h2', 'Menu').should('be.visible')
    cy.get('[data-testid="mobile-menu"]').contains('button', 'Dostępne teraz').should('be.visible')
    cy.get('[data-testid="mobile-menu"]').contains('button', 'Wszystkie').click()
    cy.get('header h1').should('contain', 'Wszystkie zadania')
    cy.get('header button[aria-label="Menu"]').click()
    cy.get('[data-testid="mobile-menu"]').contains('button', 'Usunięte').should('be.visible')
  })
})
