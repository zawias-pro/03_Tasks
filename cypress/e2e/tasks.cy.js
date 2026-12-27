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

  const openField = (field) => {
    cy.get(`[role="dialog"] [data-detail-row="${field}"] > button`).click()
  }

  const closeEditor = () => {
    cy.get('[role="dialog"] button[aria-label="Zamknij"]').click()
    cy.get('[role="dialog"]').should('not.exist')
  }

  const openTagPicker = () => {
    cy.get('[role="dialog"] button[aria-label="Wybierz tagi"]').click()
    cy.get('[data-testid="tag-picker"]').should('be.visible')
  }

  const revealRelationForm = () => {
    cy.get('[role="dialog"]').contains('button', 'Dodaj relację').click()
  }

  const revealCommentForm = () => {
    cy.get('[role="dialog"]').contains('button', 'Dodaj komentarz').click()
  }

  const revealFollowUpForm = () => {
    cy.get('[role="dialog"]').contains('button', 'Dodaj follow-up').click()
  }

  const openSearch = () => {
    cy.get('aside').contains('button', 'Szukaj').click()
    cy.get('input[placeholder="Szukaj zadań..."]').should('be.visible')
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
    cy.get('input[placeholder="Szukaj zadań..."]').should('not.exist')
    capture(title)
    openTask(title)
    cy.get('[data-testid="task-title"]').should('contain', title)
    cy.get('[role="dialog"] input[placeholder="Dodaj komentarz..."]').should('not.exist')
    cy.get('[role="dialog"] input[placeholder="Następne zadanie..."]').should('not.exist')
    cy.get('[role="dialog"] select[aria-label="Rodzaj relacji"]').should('not.exist')

    cy.get('[data-testid="task-title"]').click()
    cy.get('input[aria-label="Tytuł"]').clear().type(edited)
    cy.get('button[aria-label="Edytuj opis"]').click()
    cy.get('textarea[aria-label="Opis"]').type('opis testowy')
    openField('status')
    cy.get('select[aria-label="Status"]').select('done')
    cy.get('[data-testid="completion-prompt"]').should('be.visible')
    cy.get('[data-testid="completion-prompt"]').contains('button', 'Zakończ zadanie').click()
    cy.get('[data-testid="completion-prompt"]').should('not.exist')
    cy.get('[data-detail-row="resolution"]').should('contain', 'Wykonane')
    openField('priority')
    cy.get('select[aria-label="Priorytet"]').select('high')

    openTagPicker()
    cy.get('[data-testid="tag-picker"] input[placeholder="Nowy tag"]').type('Praca').should('have.value', 'Praca')
    cy.get('[data-testid="tag-picker"]').contains('button', 'Dodaj tag').click()
    cy.get('[data-testid="tag-picker"] button[aria-pressed="true"]').should('contain', 'Praca')
    cy.get('[data-testid="tag-picker"] input[placeholder="Szukaj tagu..."]').type('Pra')
    cy.get('[data-testid="tag-picker"] button[aria-pressed="true"]').should(($el) => {
      expect($el[0].getBoundingClientRect().height).to.be.at.least(44)
    })
    cy.get('[data-testid="tag-picker"] button[aria-label="Zatwierdź tagi"]').click()
    cy.get('[data-testid="tag-picker"]').should('not.exist')
    cy.get('[data-testid="task-tags"]').should('contain', '#Praca')

    openTagPicker()
    cy.get('[data-testid="tag-picker"] button[aria-pressed="true"]').click()
    cy.get('[data-testid="tag-picker"] button[aria-label="Zamknij wybór tagów"]').click()
    cy.get('[data-testid="tag-picker"]').should('not.exist')
    cy.get('[data-testid="task-tags"]').should('contain', '#Praca')

    revealCommentForm()
    cy.get('input[placeholder="Dodaj komentarz..."]').type('komentarz testowy')
    cy.get('[role="dialog"]').contains('button', /^Dodaj$/).click()
    cy.contains('komentarz testowy').should('be.visible')

    cy.contains('label', 'Dodaj do Today').find('input').check()
    closeEditor()
    waitSynced()
    cy.contains('button', 'Wszystkie').click()
    cy.contains('button', edited).should('be.visible').click()
    cy.get('[role="dialog"]').then(($dialog) => {
      const more = [...$dialog.find('button')].find((button) => button.textContent.includes('Pokaż wcześniejsze'))
      if (more) cy.wrap(more).click()
    })
    cy.contains('Zmieniono zadanie').should('be.visible')
    cy.contains('Tytuł:').should('be.visible')
    cy.contains('Status:').should('be.visible')
    cy.contains('Otwarte').should('be.visible')
    cy.contains('Zrobione').should('be.visible')
    cy.contains('Priorytet:').should('be.visible')
    cy.contains('dodano #Praca').should('be.visible')

    revealFollowUpForm()
    cy.get('input[placeholder="Następne zadanie..."]').type('Następne zadanie E2E')
    cy.get('[role="dialog"]').contains('button', 'Utwórz następne').click()
    cy.get('[data-toast="success"]').should('contain', 'Dodano następne zadanie')
    cy.get('[data-testid="task-title"]').should('have.text', 'Następne zadanie E2E')
    cy.get('[data-testid="task-tags"]').should('contain', '#Praca')
    cy.get('header h1').should('contain', 'Inbox')
    cy.get('[role="dialog"]').contains('button', `Następuje po: ${edited}`).click()
    cy.get('[data-testid="task-title"]').should('have.text', edited)
    cy.get('[role="dialog"]').contains('button', `Poprzedza: Następne zadanie E2E`).should('be.visible')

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
    openSearch()
    cy.get('input[placeholder="Szukaj zadań..."]').type(edited)
    cy.contains('button', edited).should('not.exist')
    cy.contains('label', 'Pokaż zrobione').find('input').check()
    cy.contains('button', edited).should('be.visible')
    cy.get('input[placeholder="Szukaj zadań..."]').clear()
    cy.contains('Wpisz frazę').should('be.visible')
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

  it('completes a recurring task with preview, audit and next schedule', () => {
    const title = unique('Kadencja')
    const nextStart = localDateKey(7)
    const nextDeadline = localDateKey(9)
    login()
    capture(title)
    waitSynced()
    openTask(title)
    openField('availableFrom')
    cy.get('#task-available-from').then(($el) => {
      setDateInput($el[0], localDateKey(0))
    })
    openField('dueAt')
    cy.get('#task-due-at').then(($el) => {
      setDateInput($el[0], localDateKey(2))
    })
    openField('reminderAt')
    cy.get('#task-reminder-at').then(($el) => {
      setDateInput($el[0], `${localDateKey(0)}T09:00`)
    })
    cy.get('[data-detail-row="reminderRepeat"]').should('contain', '30 min')
    openField('cadence')
    cy.get('select[aria-label="Kadencja"]').select('after_completion')
    cy.get('input[aria-label="Co ile dni"]').type('7')
    cy.get('[data-detail-row="cadence"]').should('contain', 'Co 7 dni po ukończeniu')
    openField('status')
    cy.get('select[aria-label="Status"]').select('done')
    cy.get('[data-testid="completion-prompt"]').should('be.visible')
    cy.get('[data-testid="completion-prompt"]').contains('Zakończ powtarzalne zadanie').should('be.visible')
    cy.get('[data-testid="cadence-preview"]').should('contain', `Następne zadanie: ${title}`)
    cy.get('[data-testid="cadence-preview"]').should('contain', `Od: ${nextStart}`)
    cy.get('[data-testid="cadence-preview"]').should('contain', `Deadline: ${nextDeadline}`)
    cy.get('[data-testid="cadence-preview"]').should('contain', `Przypomnienie: ${nextStart} 09:00 (co 30 min)`)
    cy.get('[data-testid="completion-prompt"]').contains('button', 'Anuluj').click()
    cy.get('[data-testid="completion-prompt"]').should('not.exist')
    cy.get('[data-detail-row="status"]').should('contain', 'Otwarte')
    openField('status')
    cy.get('select[aria-label="Status"]').select('done')
    cy.get('[data-testid="completion-prompt"]').contains('button', 'Zakończ zadanie').click()
    cy.get('[data-testid="completion-prompt"]').should('not.exist')
    cy.get('[data-toast="success"]', { timeout: 30000 })
      .should('contain', 'Następne zadanie:')
      .and('contain', `Od: ${nextStart}`)
      .and('contain', `Deadline: ${nextDeadline}`)
      .and('contain', 'Otwórz')
    cy.get('[data-testid="task-history"]')
      .contains('Utworzono następne zadanie (kadencja)', { timeout: 30000 })
      .should('be.visible')
    cy.get('[data-testid="task-history"]').contains('Następne zadanie:').parent().should('contain', title)
    cy.get('[data-testid="task-history"]').contains('Od:').parent().should('contain', nextStart)
    cy.get('[data-testid="task-history"]').contains('Deadline:').parent().should('contain', nextDeadline)
    cy.get('[data-testid="task-history"]')
      .contains('Przypomnienie:')
      .parent()
      .should('contain', `${nextStart} 09:00`)
    closeEditor()
    waitSynced()
    cy.contains('button', 'Wszystkie').click()
    cy.get('button[data-status="open"]')
      .filter(`:contains("${title}")`)
      .should('have.length', 1)
      .click()
    cy.get('[role="dialog"]').should('be.visible')
    cy.contains(`Następuje po: ${title}`).should('be.visible')
    cy.get('[data-detail-row="availableFrom"]').should('contain', nextStart)
    cy.get('[data-detail-row="dueAt"]').should('contain', nextDeadline)
    cy.get('[data-detail-row="reminderAt"]').should('contain', `${nextStart} 09:00`)
    closeEditor()
    cy.get('aside').contains('button', 'Kadencje').click()
    cy.get('aside').contains('button', 'Dostępne teraz').should('not.exist')
    cy.get('button[data-status="open"]')
      .filter(`:contains("${title}")`)
      .should('have.length', 1)
      .and('have.attr', 'data-unavailable', 'true')
    cy.window().then((win) => {
      cy.stub(win, 'confirm').as('cadenceConfirm').returns(false)
    })
    cy.get(`button[aria-label="Oznacz jako zrobione: ${title}"]`).click()
    cy.get('@cadenceConfirm').should((stub) => {
      expect(stub.firstCall.args[0]).to.contain('Następne zadanie')
      expect(stub.firstCall.args[0]).to.contain(`Od: ${nextStart}`)
    })
    cy.get('button[data-status="open"]').filter(`:contains("${title}")`).should('have.length', 1)
    waitSynced()
    cy.reload()
    cy.get('header').should('be.visible')
    waitSynced()
    cy.wait(1200)
    cy.get('[data-toast="success"]').should('not.exist')
  })

  it('edits and displays date times in local time', () => {
    const title = unique('Czas lokalny')
    login()
    capture(title)
    openTask(title)
    openField('dueAt')
    cy.get('#task-due-at').should('have.attr', 'type', 'date').then(($el) => {
      setDateInput($el[0], '2026-12-31')
    })
    closeEditor()
    cy.contains('button', title).find('[data-due="2026-12-31"]').should('exist')
    waitSynced()
    openTask(title)
    cy.contains('Deadline:').parent().should('contain', '2026-12-31').and('not.contain', '00:30')
  })

  it('completes and reopens a task from the list circle after confirmation', () => {
    const title = unique('Szybkie zrobione')
    login()
    capture(title)
    waitSynced()
    cy.window().then((win) => {
      cy.stub(win, 'confirm').as('doneConfirm').returns(false)
    })
    cy.get(`button[aria-label="Oznacz jako zrobione: ${title}"]`).click()
    cy.get('@doneConfirm').should((stub) => {
      expect(stub.callCount).to.equal(1)
      expect(stub.firstCall.args[0]).to.contain('jako wykonane')
    })
    cy.contains('button', title).should('have.attr', 'data-status', 'open')
    cy.get('@doneConfirm').then((stub) => {
      stub.returns(true)
    })
    cy.get(`button[aria-label="Oznacz jako zrobione: ${title}"]`).click()
    cy.contains('button', title).should('have.attr', 'data-status', 'done')
    cy.contains('button', title).find('.line-through').should('contain', title)
    cy.get(`button[aria-label="Oznacz jako otwarte: ${title}"]`).click()
    cy.contains('button', title).should('have.attr', 'data-status', 'open')
    waitSynced()
  })

  it('searches relation targets and shows reciprocal relations both ways', () => {
    const first = unique('Relacja A')
    const second = unique('Relacja B')
    login()
    capture(first)
    capture(second)
    openTask(first)
    revealRelationForm()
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
    cy.get('[role="dialog"]').contains('button', 'Zapisz relację').click()
    cy.get('[data-toast="success"]').should('contain', 'Dodano relację')
    cy.get('[data-testid="task-history"]')
      .contains('Dodano relację', { timeout: 30000 })
      .should('be.visible')
    cy.get('[data-testid="task-history"]')
      .contains('Relacja:')
      .parent()
      .should('contain', `Powiązane z: ${second}`)
    cy.get('[role="dialog"]').contains('button', `Powiązane z: ${second}`).click()
    cy.get('[data-testid="task-title"]').should('have.text', second)
    cy.get('[role="dialog"]').contains('button', `Powiązane z: ${first}`).should('be.visible')
    cy.get('[data-testid="task-history"]')
      .contains('Relacja:')
      .parent()
      .should('contain', `Powiązane z: ${first}`)

    revealRelationForm()
    cy.get('[role="dialog"] select[aria-label="Rodzaj relacji"]').select('blocks')
    cy.get('[role="dialog"] input[aria-label="Szukaj zadania do relacji"]').type(first)
    cy.get('[role="dialog"] [data-relation-result]').should('have.length', 1).and('contain', first).click()
    cy.get('[role="dialog"]').contains('button', 'Zapisz relację').click()
    cy.get('[role="dialog"]').contains('button', `Blokuje: ${first}`).click()
    cy.get('[data-testid="task-title"]').should('have.text', first)
    cy.get('[role="dialog"]').contains('button', `Jest blokowane przez: ${second}`).should('be.visible')

    revealRelationForm()
    cy.get('[role="dialog"] select[aria-label="Rodzaj relacji"]').select('followed_by')
    cy.get('[role="dialog"] input[aria-label="Szukaj zadania do relacji"]').type(second)
    cy.get('[role="dialog"] [data-relation-result]').should('have.length', 1).and('contain', second).click()
    cy.get('[role="dialog"]').contains('button', 'Zapisz relację').click()
    cy.get('[role="dialog"]').contains('button', `Poprzedza: ${second}`).click()
    cy.get('[data-testid="task-title"]').should('have.text', second)
    cy.get('[role="dialog"]').contains('button', `Następuje po: ${first}`).should('be.visible')
  })

  it('warns about a selected relation that was not added', () => {
    const first = unique('Relacja szkic A')
    const second = unique('Relacja szkic B')
    login()
    capture(first)
    capture(second)
    openTask(first)
    revealRelationForm()
    cy.window().then((win) => {
      cy.stub(win, 'confirm').as('confirm').returns(false)
    })
    cy.get('[role="dialog"] input[aria-label="Szukaj zadania do relacji"]').type(second)
    cy.get('[role="dialog"] [data-relation-result]').should('have.length', 1).click()
    cy.contains('Wybrany task docelowy').should('be.visible')
    cy.get('[data-testid="save-state"]').should('contain', 'Niezapisane zmiany')
    cy.get('[role="dialog"] button[aria-label="Zamknij"]').click()
    cy.get('[role="dialog"]').should('be.visible')
    cy.contains('Wybrany task docelowy').should('be.visible')
    cy.get('@confirm').should((stub) => {
      expect(stub.callCount).to.be.greaterThan(0)
      expect(stub.firstCall.args[0]).to.contain('relacji')
    })
    cy.get('[role="dialog"] button[aria-label="Zamknij"]').click()
    cy.get('[role="dialog"]').should('be.visible')
    cy.get('@confirm').then((stub) => {
      stub.returns(true)
    })
    cy.get('[role="dialog"] button[aria-label="Zamknij"]').click()
    cy.get('[role="dialog"]').should('not.exist')
    openTask(first)
    cy.contains('Wybrany task docelowy').should('not.exist')
    cy.get('[role="dialog"]').contains('Brak relacji.').should('be.visible')
  })

  it('auto-saves edits without a save button and closes without prompting', () => {
    const first = unique('Auto A')
    const second = unique('Auto B')
    const changed = `${first} zmienione`
    const changedAgain = `${first} teraz`
    login()
    capture(first)
    capture(second)
    openTask(first)

    cy.window().then((win) => {
      cy.stub(win, 'confirm').as('confirm').returns(false)
    })
    cy.get('[data-testid="task-title"]').click()
    cy.get('input[aria-label="Tytuł"]').clear().type(changed).blur()
    cy.get('[data-testid="save-state"]').should('contain', 'Zapisano')
    cy.get('[data-testid="task-title"]').should('contain', changed)
    cy.get('[role="dialog"] button[aria-label="Zamknij"]').click()
    cy.get('[role="dialog"]').should('not.exist')
    cy.get('@confirm').should((stub) => {
      expect(stub).to.have.callCount(0)
    })
    openTask(changed)
    cy.get('[data-testid="task-title"]').should('contain', changed)

    cy.get('[data-testid="task-title"]').click()
    cy.get('input[aria-label="Tytuł"]').clear().type(changedAgain)
    closeEditor()
    openTask(changedAgain)
    cy.get('[data-testid="task-title"]').should('contain', changedAgain)
  })

  it('keeps the Inbox checkbox checked while the task is in Inbox', () => {
    const title = unique('Inbox flaga')
    login()
    capture(title)
    openTask(title)
    cy.contains('label', 'W Inboxie').find('input').should('be.checked')
    cy.contains('label', 'W Inboxie').find('input').uncheck()
    closeEditor()
    cy.contains('button', title).should('not.exist')
    cy.contains('button', 'Wszystkie').click()
    cy.contains('button', title).click()
    cy.contains('label', 'W Inboxie').find('input').should('not.be.checked')
    waitSynced()
  })

  it('marks events and hides them from task lists until toggled', () => {
    const title = unique('Wydarzenie E2E')
    login()
    capture(title)
    openTask(title)
    openField('kind')
    cy.get('select[aria-label="Typ"]').select('event')
    openField('dueAt')
    cy.get('#task-due-at').then(($el) => {
      setDateInput($el[0], localDateKey(0))
    })
    revealCommentForm()
    cy.get('input[placeholder="Dodaj komentarz..."]').type('komentarz wydarzenia')
    cy.get('[role="dialog"]').contains('button', /^Dodaj$/).click()
    cy.contains('komentarz wydarzenia').should('be.visible')
    closeEditor()
    cy.contains('button', title).should('not.exist')
    cy.contains('aside button', 'Wszystkie').click()
    cy.contains('button', title).should('not.exist')
    cy.contains('label', 'Pokaż wydarzenia').find('input').check()
    cy.contains('button', title).should('contain', 'Wydarzenie')
    cy.contains('label', 'Pokaż wydarzenia').find('input').uncheck()
    cy.contains('button', title).should('not.exist')
    openSearch()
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
      openField('dueAt')
      cy.get('#task-due-at').then(($el) => {
        setDateInput($el[0], date)
      })
      closeEditor()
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
    openField('status')
    cy.get('select[aria-label="Status"]').select('done')
    cy.get('[data-testid="completion-prompt"]').contains('button', 'Zakończ zadanie').click()
    closeEditor()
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
    openSearch()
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
    openField('status')
    cy.get('select[aria-label="Status"]').select('in_progress')
    closeEditor()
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
    cy.get('[data-toast="success"]').should('be.visible')
    cy.get('[data-toast="success"]').then(($toast) => {
      const toastRect = $toast[0].getBoundingClientRect()
      cy.get('button[aria-label="Dodaj zadanie"]').should(($fab) => {
        expect(toastRect.bottom).to.be.at.most($fab[0].getBoundingClientRect().top)
      })
    })
    cy.contains('button', title).should('have.attr', 'data-highlighted', 'true')
    cy.contains('button', title).should(($el) => {
      const rect = $el[0].getBoundingClientRect()
      expect(rect.height).to.be.at.least(44)
      expect(rect.height).to.be.at.most(52)
      const titleEl = $el[0].querySelector('span.block')
      expect(parseFloat(getComputedStyle(titleEl).fontSize)).to.equal(14)
    })
    openTask(title)
    cy.get('[role="dialog"] button[aria-label="Zamknij"]').click()
    cy.get('[role="dialog"]').should('not.exist')
    cy.get('header h1').should('contain', 'Inbox')
    openTask(title)
    openField('dueAt')
    cy.get('#task-due-at').should('have.attr', 'type', 'date').then(($el) => {
      setDateInput($el[0], localDateKey(0))
    })
    cy.get('#task-due-at').should(($el) => {
      const rect = $el[0].getBoundingClientRect()
      expect(rect.left).to.be.at.least(0)
      expect(rect.right).to.be.at.most(390)
    })
    cy.contains('button', 'Wyczyść deadline').should('be.visible').click()
    cy.get('[data-detail-row="dueAt"]').should('contain', 'Brak')
    cy.get('[role="dialog"] button[aria-label="Zamknij"]').click()
    cy.get('[role="dialog"]').should('not.exist')
    cy.get('nav[aria-label="Nawigacja"]').contains('button', 'Tagi').click()
    cy.get('[data-testid="mobile-tags"]').should('be.visible')
    cy.get('[data-testid="mobile-tags"] input[placeholder="Szukaj tagu..."]').should('be.visible').type('test')
    cy.get('[data-testid="mobile-tags"] button[aria-label="Zamknij tagi"]').first().click()
    cy.get('[data-testid="mobile-tags"]').should('not.exist')
    cy.get('header button[aria-label="Szukaj"]').should('not.exist')
    cy.get('input[placeholder="Szukaj zadań..."]').should('not.exist')
    cy.get('header button[aria-label="Menu"]').click()
    cy.get('[data-testid="mobile-menu"]').contains(/Wersja \d+\.\d+\.\d+/).should('be.visible')
    cy.get('[data-testid="mobile-menu"]').contains('button', 'Dostępne teraz').should('not.exist')
    cy.get('[data-testid="mobile-menu"]').contains('button', 'Kadencje').should('be.visible')
    cy.get('[data-testid="mobile-menu"]').contains('button', 'Szukaj').click()
    cy.get('input[placeholder="Szukaj zadań..."]').should('be.visible').type('test')
    cy.get('input[placeholder="Szukaj zadań..."]').should(($input) => {
      expect($input[0].getBoundingClientRect().width).to.be.at.least(330)
    })
    cy.get('nav[aria-label="Nawigacja"]').contains('button', 'Today').click()
    cy.get('header h1').should('contain', 'Today')
    cy.get('input[placeholder="Szukaj zadań..."]').should('not.exist')
    cy.get('header button[aria-label="Menu"]').click()
    cy.get('[data-testid="mobile-menu"]').contains('button', 'Ustawienia').should('be.visible')
    cy.get('[data-testid="mobile-menu"]').contains('button', 'Wszystkie').click()
    cy.get('header h1').should('contain', 'Wszystkie zadania')
    cy.get('header button[aria-label="Menu"]').click()
    cy.get('[data-testid="mobile-menu"]').contains('button', 'Usunięte').should('be.visible')
  })

  it('follow-up confirms, closes the source and copies tags', () => {
    const title = unique('Follow-up źródło')
    const nextTitle = unique('Follow-up następne')
    const tagName = unique('FU tag')
    login()
    capture(title)
    openTask(title)
    openTagPicker()
    cy.get('[data-testid="tag-picker"] input[placeholder="Nowy tag"]').type(tagName)
    cy.get('[data-testid="tag-picker"]').contains('button', 'Dodaj tag').click()
    cy.get('[data-testid="tag-picker"] button[aria-pressed="true"]').should('contain', tagName)
    cy.get('[data-testid="tag-picker"] button[aria-label="Zatwierdź tagi"]').click()
    cy.get('[data-testid="task-tags"]').should('contain', `#${tagName}`)

    revealFollowUpForm()
    cy.get('input[placeholder="Następne zadanie..."]').type(nextTitle)
    cy.window().then((win) => {
      cy.stub(win, 'confirm').as('followConfirm').returns(false)
    })
    cy.get('[role="dialog"]').contains('button', 'Utwórz następne').click()
    cy.get('@followConfirm').should((stub) => {
      expect(stub.callCount).to.equal(1)
      expect(stub.firstCall.args[0]).to.contain('zamkn')
      expect(stub.firstCall.args[0]).to.contain('wykonane')
    })
    cy.get('[data-testid="task-title"]').should('have.text', title)
    cy.get('@followConfirm').then((stub) => {
      stub.returns(true)
    })
    cy.get('[role="dialog"]').contains('button', 'Utwórz następne').click()
    cy.get('[data-toast="success"]').should('contain', 'Dodano następne zadanie')
    cy.get('[data-testid="task-title"]').should('have.text', nextTitle)
    cy.get('[data-testid="task-tags"]').should('contain', `#${tagName}`)
    closeEditor()
    waitSynced()
    cy.contains('button', 'Wszystkie').click()
    cy.contains('button', title).should('have.attr', 'data-status', 'done')
    cy.contains('button', title).click()
    cy.get('[data-detail-row="status"]').should('contain', 'Zrobione')
    cy.get('[data-detail-row="resolution"]').should('contain', 'Wykonane')
    closeEditor()
  })

  it('scrolls the sidebar on a short wide screen and shows the version', () => {
    cy.viewport(844, 390)
    login()
    cy.get('aside').should('be.visible')
    cy.get('aside').contains(/Wersja \d+\.\d+\.\d+/).should('be.visible')
    cy.get('aside').then(($aside) => {
      const el = $aside[0]
      expect(el.scrollHeight).to.be.greaterThan(el.clientHeight)
      el.scrollTop = el.scrollHeight
      expect(el.scrollTop).to.be.greaterThan(0)
    })
    cy.get('aside').contains('button', 'Ustawienia').click()
    cy.get('h1').filter(':visible').should('contain', 'Ustawienia')
  })

  it('manages bot tokens from settings', () => {
    const botName = unique('Bot E2E')
    login()
    cy.get('aside').contains('button', 'Ustawienia').click()
    cy.get('h1').filter(':visible').should('contain', 'Ustawienia')
    cy.get('input[aria-label="Nazwa bota"]').type(botName)
    cy.get('select[aria-label="Uprawnienie bota"]').select('read')
    cy.contains('button', 'Utwórz bota').click()
    cy.get('[data-testid="bot-token"]').should('be.visible').and('contain', 'bt_').and('contain', 'Skopiuj go teraz')
    cy.get('[data-testid="bot-row"]')
      .filter(`:contains("${botName}")`)
      .should('contain', 'Odczyt')
      .and('contain', 'Aktywny')
    cy.get('[data-testid="bot-token"]').contains('button', 'Ukryj token').click()
    cy.get('[data-testid="bot-token"]').should('not.exist')
    cy.get('[data-testid="bot-row"]').filter(`:contains("${botName}")`).contains('button', 'Wyłącz').click()
    cy.get('[data-testid="bot-row"]')
      .filter(`:contains("${botName}")`)
      .should('contain', 'Wyłączony')
      .and('contain', 'Włącz')
    cy.on('window:confirm', () => true)
    cy.get('[data-testid="bot-row"]').filter(`:contains("${botName}")`).contains('button', 'Usuń').click()
    cy.get('main').should('not.contain', botName)
  })
})
