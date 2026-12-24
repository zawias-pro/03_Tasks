/// <reference path="../pb_data/types.d.ts" />

onRecordCreateRequest((e) => {
  const record = e.record;
  const collectionName = record.collection().name;
  const body = e.requestInfo().body || {};
  const botToken = ((h) => h["x-bot-token"] || h["x_bot_token"] || h["X-Bot-Token"] || "")(e.requestInfo().headers || {});
  if (botToken) {
    const bots = e.app.findRecordsByFilter("bots", "token_hash = {:hash} && disabled != true", "", 1, 0, { hash: $security.sha256(botToken) });
    if (bots.length === 0) throw new ForbiddenError("Nieprawidłowy bot.");
    if (!e.auth || bots[0].getString("owner") !== e.auth.id) throw new ForbiddenError("Nieprawidłowy bot.");
    if (bots[0].getString("permission") !== "full") throw new ForbiddenError("Bot ma uprawnienie read.");
  }

  if (collectionName === "tasks") {
    if (!body.status) record.set("status", "open");
    if (!("inbox" in body)) record.set("inbox", true);
    if (!("in_today" in body)) record.set("in_today", false);
    if (!body.priority) record.set("priority", "normal");
    if (!body.kind) record.set("kind", "task");
    if (!body.recurrence_kind) record.set("recurrence_kind", "none");
    if (record.getString("status") === "done" && !record.getString("resolution")) {
      throw new BadRequestError("Status done wymaga resolution.");
    }
    if (record.getString("status") !== "done" && record.getString("resolution")) {
      throw new BadRequestError("Resolution jest dozwolone tylko przy statusie done.");
    }
    if (record.getString("status") === "done" && !record.getString("completed_at")) {
      record.set("completed_at", new Date().toISOString());
    }
    if (record.getString("status") !== "done") record.set("completed_at", "");
  }

  if (collectionName === "task_relations") {
    const rawKind = record.getString("kind");
    const originalFrom = record.getString("from_task");
    const originalTo = record.getString("to_task");
    if (rawKind === "blocked_by" || rawKind === "blocked") {
      record.set("from_task", originalTo);
      record.set("to_task", originalFrom);
      record.set("kind", "blocks");
    } else if (rawKind === "followed_by") {
      record.set("from_task", originalTo);
      record.set("to_task", originalFrom);
      record.set("kind", "follows");
    } else if (rawKind === "blocks" || rawKind === "follows" || rawKind === "relates_to") {
      record.set("kind", rawKind);
    }
    const fromTask = e.app.findRecordById("tasks", record.getString("from_task"));
    const toTask = e.app.findRecordById("tasks", record.getString("to_task"));
    if (fromTask.id === toTask.id) {
      throw new BadRequestError("Relacja nie może wskazywać tego samego zadania.");
    }
    if (fromTask.getString("workspace") !== toTask.getString("workspace")) {
      throw new BadRequestError("Relacja musi łączyć zadania z tego samego workspace.");
    }
    record.set("workspace", fromTask.getString("workspace"));
  }

  if (collectionName === "comments") {
    const task = e.app.findRecordById("tasks", record.getString("task"));
    if (!record.getString("workspace")) {
      record.set("workspace", task.getString("workspace"));
    }
    if (record.getString("workspace") !== task.getString("workspace")) {
      throw new BadRequestError("Komentarz musi należeć do tego samego workspace co zadanie.");
    }
    if (e.auth) {
      const authCollection = e.auth.collection().name;
      let bot = null;
      try {
        const botToken = ((h) => h["x-bot-token"] || h["x_bot_token"] || h["X-Bot-Token"] || "")(e.requestInfo().headers || {});
        if (botToken) {
          const found = e.app.findRecordsByFilter(
            "bots",
            "token_hash = {:hash} && disabled != true",
            "",
            1,
            0,
            { hash: $security.sha256(botToken) },
          );
          if (found.length > 0 && found[0].getString("owner") === e.auth.id) bot = found[0];
        }
      } catch (err) { void err; }
      if (bot) {
        record.set("author_kind", "bot");
        record.set("author_id", bot.id);
        record.set("author_name", bot.getString("name"));
      } else if (authCollection === "users") {
        record.set("author_kind", "user");
        record.set("author_id", e.auth.id);
        record.set("author_name", e.auth.getString("email"));
      } else if (authCollection === "bots") {
        record.set("author_kind", "bot");
        record.set("author_id", e.auth.id);
        record.set("author_name", e.auth.getString("name"));
      } else {
        record.set("author_kind", "system");
        record.set("author_id", "system");
        record.set("author_name", "system");
      }
    } else {
      record.set("author_kind", "system");
      record.set("author_id", "system");
      record.set("author_name", "system");
    }
  }

  e.next();

  const snapshot = (r) => {
    if (collectionName === "tasks") {
      return {
        id: r.id,
        workspace: r.getString("workspace"),
        title: r.getString("title"),
        description: r.getString("description"),
        status: r.getString("status"),
        resolution: r.getString("resolution"),
        inbox: r.getBool("inbox"),
        in_today: r.getBool("in_today"),
        priority: r.getString("priority"),
        kind: r.getString("kind") || "task",
        tags: r.get("tags") || [],
        available_from: r.getString("available_from"),
        due_at: r.getString("due_at"),
        reminder_at: r.getString("reminder_at"),
        reminder_repeat_minutes: r.getInt("reminder_repeat_minutes"),
        reminder_last_sent_at: r.getString("reminder_last_sent_at"),
        reminder_snoozed_until: r.getString("reminder_snoozed_until"),
        recurrence_kind: r.getString("recurrence_kind"),
        recurrence_interval: r.getInt("recurrence_interval"),
        recurrence_weekdays: r.get("recurrence_weekdays") || [],
        recurrence_day: r.getInt("recurrence_day"),
        recurrence_anchor: r.getString("recurrence_anchor"),
        completed_at: r.getString("completed_at"),
        deleted_at: r.getString("deleted_at"),
      };
    }
    if (collectionName === "tags") {
      return {
        id: r.id,
        workspace: r.getString("workspace"),
        name: r.getString("name"),
        color: r.getString("color"),
      };
    }
    if (collectionName === "task_relations") {
      return {
        id: r.id,
        workspace: r.getString("workspace"),
        from_task: r.getString("from_task"),
        to_task: r.getString("to_task"),
        kind: r.getString("kind"),
      };
    }
    return {
      id: r.id,
      workspace: r.getString("workspace"),
      task: r.getString("task"),
      body: r.getString("body"),
      author_kind: r.getString("author_kind"),
      author_id: r.getString("author_id"),
      author_name: r.getString("author_name"),
    };
  };

  const actor = (ev) => {
    try {
      const botToken = ((h) => h["x-bot-token"] || h["x_bot_token"] || h["X-Bot-Token"] || "")(ev.requestInfo().headers || {});
      if (botToken) {
        const found = ev.app.findRecordsByFilter(
          "bots",
          "token_hash = {:hash} && disabled != true",
          "",
          1,
          0,
          { hash: $security.sha256(botToken) },
        );
        if (found.length > 0 && ev.auth && found[0].getString("owner") === ev.auth.id) {
          return { kind: "bot", id: found[0].id, name: found[0].getString("name") };
        }
      }
    } catch (err) { void err; }
    if (ev.auth) {
      try {
        const name = ev.auth.collection().name;
        if (name === "users") {
          return { kind: "user", id: ev.auth.id, name: ev.auth.getString("email") };
        }
        if (name === "bots") {
          return { kind: "bot", id: ev.auth.id, name: ev.auth.getString("name") };
        }
      } catch (err) { void err; }
    }
    return { kind: "system", id: "system", name: "system" };
  };

  const who = actor(e);
  const log = new Record(e.app.findCollectionByNameOrId("events"));
  log.set("workspace", record.getString("workspace"));
  log.set("actor_kind", who.kind);
  log.set("actor_id", who.id);
  log.set("actor_name", who.name);
  log.set("source", "api");
  log.set("action", collectionName + ".create");
  log.set("entity", collectionName);
  log.set("entity_id", record.id);
  log.set("before_json", "");
  log.set("after_json", JSON.stringify(snapshot(record)));
  e.app.save(log);
}, "tasks", "tags", "task_relations", "comments");

onRecordUpdateRequest((e) => {
  const record = e.record;
  const original = record.original();
  const collectionName = record.collection().name;
  const botToken = ((h) => h["x-bot-token"] || h["x_bot_token"] || h["X-Bot-Token"] || "")(e.requestInfo().headers || {});
  if (botToken) {
    const bots = e.app.findRecordsByFilter("bots", "token_hash = {:hash} && disabled != true", "", 1, 0, { hash: $security.sha256(botToken) });
    if (bots.length === 0) throw new ForbiddenError("Nieprawidłowy bot.");
    if (!e.auth || bots[0].getString("owner") !== e.auth.id) throw new ForbiddenError("Nieprawidłowy bot.");
    if (bots[0].getString("permission") !== "full") throw new ForbiddenError("Bot ma uprawnienie read.");
  }

  if (collectionName === "tasks") {
    if (record.getString("status") === "done" && !record.getString("resolution")) {
      throw new BadRequestError("Status done wymaga resolution.");
    }
    if (record.getString("status") !== "done" && record.getString("resolution")) {
      throw new BadRequestError("Resolution jest dozwolone tylko przy statusie done.");
    }
    if (!record.getString("kind")) record.set("kind", "task");
    const wasDone = original.getString("status") === "done";
    const isDone = record.getString("status") === "done";
    if (!wasDone && isDone && !record.getString("completed_at")) {
      record.set("completed_at", new Date().toISOString());
    }
    if (!isDone) record.set("completed_at", "");
    if (wasDone && isDone && !record.getString("completed_at")) {
      record.set("completed_at", original.getString("completed_at"));
    }
  }

  const snapshot = (r) => {
    if (collectionName === "tasks") {
      return {
        id: r.id,
        workspace: r.getString("workspace"),
        title: r.getString("title"),
        description: r.getString("description"),
        status: r.getString("status"),
        resolution: r.getString("resolution"),
        inbox: r.getBool("inbox"),
        in_today: r.getBool("in_today"),
        priority: r.getString("priority"),
        kind: r.getString("kind") || "task",
        tags: r.get("tags") || [],
        available_from: r.getString("available_from"),
        due_at: r.getString("due_at"),
        reminder_at: r.getString("reminder_at"),
        reminder_repeat_minutes: r.getInt("reminder_repeat_minutes"),
        reminder_last_sent_at: r.getString("reminder_last_sent_at"),
        reminder_snoozed_until: r.getString("reminder_snoozed_until"),
        recurrence_kind: r.getString("recurrence_kind"),
        recurrence_interval: r.getInt("recurrence_interval"),
        recurrence_weekdays: r.get("recurrence_weekdays") || [],
        recurrence_day: r.getInt("recurrence_day"),
        recurrence_anchor: r.getString("recurrence_anchor"),
        completed_at: r.getString("completed_at"),
        deleted_at: r.getString("deleted_at"),
      };
    }
    if (collectionName === "tags") {
      return {
        id: r.id,
        workspace: r.getString("workspace"),
        name: r.getString("name"),
        color: r.getString("color"),
      };
    }
    return {
      id: r.id,
      workspace: r.getString("workspace"),
      from_task: r.getString("from_task"),
      to_task: r.getString("to_task"),
      kind: r.getString("kind"),
    };
  };

  const before = JSON.stringify(snapshot(original));
  const beforeDeleted = original.getString("deleted_at");
  e.next();
  const afterDeleted = record.getString("deleted_at");
  let action = collectionName + ".update";
  if (collectionName === "tasks") {
    if (!beforeDeleted && afterDeleted) action = "task.delete";
    if (beforeDeleted && !afterDeleted) action = "task.restore";
  }

  const actor = (ev) => {
    try {
      const botToken = ((h) => h["x-bot-token"] || h["x_bot_token"] || h["X-Bot-Token"] || "")(ev.requestInfo().headers || {});
      if (botToken) {
        const found = ev.app.findRecordsByFilter(
          "bots",
          "token_hash = {:hash} && disabled != true",
          "",
          1,
          0,
          { hash: $security.sha256(botToken) },
        );
        if (found.length > 0 && ev.auth && found[0].getString("owner") === ev.auth.id) {
          return { kind: "bot", id: found[0].id, name: found[0].getString("name") };
        }
      }
    } catch (err) { void err; }
    if (ev.auth) {
      try {
        const name = ev.auth.collection().name;
        if (name === "users") {
          return { kind: "user", id: ev.auth.id, name: ev.auth.getString("email") };
        }
        if (name === "bots") {
          return { kind: "bot", id: ev.auth.id, name: ev.auth.getString("name") };
        }
      } catch (err) { void err; }
    }
    return { kind: "system", id: "system", name: "system" };
  };

  const who = actor(e);
  const log = new Record(e.app.findCollectionByNameOrId("events"));
  log.set("workspace", record.getString("workspace"));
  log.set("actor_kind", who.kind);
  log.set("actor_id", who.id);
  log.set("actor_name", who.name);
  log.set("source", "api");
  log.set("action", action);
  log.set("entity", collectionName);
  log.set("entity_id", record.id);
  log.set("before_json", before);
  log.set("after_json", JSON.stringify(snapshot(record)));
  e.app.save(log);

  if (collectionName === "tasks") {
    const wasDone = original.getString("status") === "done";
    const isDone = record.getString("status") === "done";
    const kind = record.getString("recurrence_kind");
    if (!wasDone && isDone && record.getString("resolution") === "completed" && kind && kind !== "none") {
      let existing = [];
      try {
        existing = e.app.findRecordsByFilter(
          "task_relations",
          'to_task = "' + record.id + '" && kind = "follows"',
          "",
          1,
          0,
        );
      } catch (err) { void err; existing = []; }
      if (!existing || existing.length === 0) {
        const pad = (value) => (value < 10 ? "0" + value : String(value));
        const toDate = (date) =>
          date.getUTCFullYear() + "-" + pad(date.getUTCMonth() + 1) + "-" + pad(date.getUTCDate());
        const parseDate = (value) => new Date(value + "T00:00:00.000Z");
        const addDays = (value, days) => {
          const date = parseDate(value);
          date.setUTCDate(date.getUTCDate() + days);
          return toDate(date);
        };
        let today = new Date().toISOString().slice(0, 10);
        try {
          const local = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Warsaw" });
          if (/^\d{4}-\d{2}-\d{2}$/.test(local)) today = local;
        } catch (err) { void err; }
        let nextDate = "";
        if (kind === "after_completion") {
          nextDate = addDays(today, record.getInt("recurrence_interval") || 1);
        } else if (kind === "weekdays") {
          const names = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
          const wanted = record.get("recurrence_weekdays") || [];
          for (let offset = 1; offset <= 7; offset += 1) {
            const candidate = addDays(today, offset);
            const weekday = parseDate(candidate).getUTCDay();
            if (wanted.indexOf(names[weekday]) >= 0) {
              nextDate = candidate;
              break;
            }
          }
          if (!nextDate) nextDate = addDays(today, 7);
        } else if (kind === "day_of_month") {
          const day = record.getInt("recurrence_day") || 1;
          const now = parseDate(today);
          let year = now.getUTCFullYear();
          let month = now.getUTCMonth();
          if (now.getUTCDate() >= day) {
            month += 1;
            if (month > 11) {
              month = 0;
              year += 1;
            }
          }
          const maxDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
          nextDate = toDate(new Date(Date.UTC(year, month, Math.min(day, maxDay))));
        } else if (kind === "yearly") {
          const anchor = record.getString("recurrence_anchor") || "01-01";
          let year = parseDate(today).getUTCFullYear();
          const due = record.getString("due_at");
          if (due.length >= 4) {
            const dueYear = parseInt(due.slice(0, 4), 10);
            if (!isNaN(dueYear) && dueYear >= year) year = dueYear;
          }
          nextDate = year + 1 + "-" + anchor;
        }
        if (nextDate) {
          const next = new Record(e.app.findCollectionByNameOrId("tasks"));
          next.set("workspace", record.getString("workspace"));
          next.set("title", record.getString("title"));
          next.set("description", record.getString("description"));
          next.set("status", "open");
          next.set("resolution", "");
          next.set("inbox", false);
          next.set("in_today", false);
          next.set("priority", record.getString("priority") || "normal");
          next.set("kind", record.getString("kind") || "task");
          next.set("tags", record.get("tags") || []);
          next.set("recurrence_kind", kind);
          next.set("recurrence_interval", record.getInt("recurrence_interval"));
          next.set("recurrence_weekdays", record.get("recurrence_weekdays") || []);
          next.set("recurrence_day", record.getInt("recurrence_day"));
          next.set("recurrence_anchor", record.getString("recurrence_anchor"));
          next.set("available_from", nextDate);
          const repeat = record.getInt("reminder_repeat_minutes");
          if (repeat > 0) {
            const source = record.getString("reminder_at") || record.getString("due_at");
            if (source.length >= 19) {
              next.set("reminder_at", nextDate + " " + source.slice(11, 19) + ".000Z");
              next.set("reminder_repeat_minutes", repeat);
            }
          }
          e.app.save(next);

          const relation = new Record(e.app.findCollectionByNameOrId("task_relations"));
          relation.set("workspace", record.getString("workspace"));
          relation.set("from_task", next.id);
          relation.set("to_task", record.id);
          relation.set("kind", "follows");
          e.app.save(relation);

          const nextLog = new Record(e.app.findCollectionByNameOrId("events"));
          nextLog.set("workspace", record.getString("workspace"));
          nextLog.set("actor_kind", who.kind);
          nextLog.set("actor_id", who.id);
          nextLog.set("actor_name", who.name);
          nextLog.set("source", "system");
          nextLog.set("action", "tasks.create");
          nextLog.set("entity", "tasks");
          nextLog.set("entity_id", next.id);
          nextLog.set("before_json", "");
          nextLog.set("after_json", JSON.stringify(snapshot(next)));
          e.app.save(nextLog);

          const relationLog = new Record(e.app.findCollectionByNameOrId("events"));
          relationLog.set("workspace", record.getString("workspace"));
          relationLog.set("actor_kind", who.kind);
          relationLog.set("actor_id", who.id);
          relationLog.set("actor_name", who.name);
          relationLog.set("source", "system");
          relationLog.set("action", "task_relations.create");
          relationLog.set("entity", "task_relations");
          relationLog.set("entity_id", relation.id);
          relationLog.set("before_json", "");
          relationLog.set(
            "after_json",
            JSON.stringify({
              id: relation.id,
              workspace: relation.getString("workspace"),
              from_task: relation.getString("from_task"),
              to_task: relation.getString("to_task"),
              kind: relation.getString("kind"),
            }),
          );
          e.app.save(relationLog);
        }
      }
    }
  }
}, "tasks", "tags", "task_relations");

onRecordDeleteRequest((e) => {
  const record = e.record;
  const collectionName = record.collection().name;
  const botToken = ((h) => h["x-bot-token"] || h["x_bot_token"] || h["X-Bot-Token"] || "")(e.requestInfo().headers || {});
  if (botToken) {
    const bots = e.app.findRecordsByFilter("bots", "token_hash = {:hash} && disabled != true", "", 1, 0, { hash: $security.sha256(botToken) });
    if (bots.length === 0) throw new ForbiddenError("Nieprawidłowy bot.");
    if (!e.auth || bots[0].getString("owner") !== e.auth.id) throw new ForbiddenError("Nieprawidłowy bot.");
    if (bots[0].getString("permission") !== "full") throw new ForbiddenError("Bot ma uprawnienie read.");
  }
  const snapshot = (r) => {
    if (collectionName === "tasks") {
      return {
        id: r.id,
        workspace: r.getString("workspace"),
        title: r.getString("title"),
        description: r.getString("description"),
        status: r.getString("status"),
        resolution: r.getString("resolution"),
        inbox: r.getBool("inbox"),
        in_today: r.getBool("in_today"),
        priority: r.getString("priority"),
        kind: r.getString("kind") || "task",
        tags: r.get("tags") || [],
        available_from: r.getString("available_from"),
        due_at: r.getString("due_at"),
        reminder_at: r.getString("reminder_at"),
        reminder_repeat_minutes: r.getInt("reminder_repeat_minutes"),
        reminder_last_sent_at: r.getString("reminder_last_sent_at"),
        reminder_snoozed_until: r.getString("reminder_snoozed_until"),
        recurrence_kind: r.getString("recurrence_kind"),
        recurrence_interval: r.getInt("recurrence_interval"),
        recurrence_weekdays: r.get("recurrence_weekdays") || [],
        recurrence_day: r.getInt("recurrence_day"),
        recurrence_anchor: r.getString("recurrence_anchor"),
        completed_at: r.getString("completed_at"),
        deleted_at: r.getString("deleted_at"),
      };
    }
    if (collectionName === "tags") {
      return {
        id: r.id,
        workspace: r.getString("workspace"),
        name: r.getString("name"),
        color: r.getString("color"),
      };
    }
    if (collectionName === "task_relations") {
      return {
        id: r.id,
        workspace: r.getString("workspace"),
        from_task: r.getString("from_task"),
        to_task: r.getString("to_task"),
        kind: r.getString("kind"),
      };
    }
    return {
      id: r.id,
      workspace: r.getString("workspace"),
      task: r.getString("task"),
      body: r.getString("body"),
      author_kind: r.getString("author_kind"),
      author_id: r.getString("author_id"),
      author_name: r.getString("author_name"),
    };
  };

  const before = JSON.stringify(snapshot(record));
  const workspace = record.getString("workspace");
  const entityId = record.id;
  e.next();

  const actor = (ev) => {
    try {
      const botToken = ((h) => h["x-bot-token"] || h["x_bot_token"] || h["X-Bot-Token"] || "")(ev.requestInfo().headers || {});
      if (botToken) {
        const found = ev.app.findRecordsByFilter(
          "bots",
          "token_hash = {:hash} && disabled != true",
          "",
          1,
          0,
          { hash: $security.sha256(botToken) },
        );
        if (found.length > 0 && ev.auth && found[0].getString("owner") === ev.auth.id) {
          return { kind: "bot", id: found[0].id, name: found[0].getString("name") };
        }
      }
    } catch (err) { void err; }
    if (ev.auth) {
      try {
        const name = ev.auth.collection().name;
        if (name === "users") {
          return { kind: "user", id: ev.auth.id, name: ev.auth.getString("email") };
        }
        if (name === "bots") {
          return { kind: "bot", id: ev.auth.id, name: ev.auth.getString("name") };
        }
      } catch (err) { void err; }
    }
    return { kind: "system", id: "system", name: "system" };
  };

  const who = actor(e);
  const log = new Record(e.app.findCollectionByNameOrId("events"));
  log.set("workspace", workspace);
  log.set("actor_kind", who.kind);
  log.set("actor_id", who.id);
  log.set("actor_name", who.name);
  log.set("source", "api");
  log.set("action", collectionName + ".delete");
  log.set("entity", collectionName);
  log.set("entity_id", entityId);
  log.set("before_json", before);
  log.set("after_json", "");
  e.app.save(log);
}, "tasks", "tags", "task_relations", "comments");

routerAdd(
  "POST",
  "/api/tasks/bots",
  (e) => {
    const body = e.requestInfo().body || {};
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (name.length < 1 || name.length > 100) {
      throw new BadRequestError("Nazwa bota musi mieć od 1 do 100 znaków.");
    }
    let permission = "";
    if (body.permission === "read" || body.permission === "full") permission = body.permission;
    if (!permission) throw new BadRequestError("Uprawnienie bota to read albo full.");
    let workspaceId = typeof body.workspace === "string" ? body.workspace : "";
    if (!workspaceId) {
      const workspaces = e.app.findRecordsByFilter(
        "workspaces",
        "owner = {:owner}",
        "created",
        1,
        0,
        { owner: e.auth.id },
      );
      if (workspaces.length === 0) throw new BadRequestError("Brak workspace dla właściciela.");
      workspaceId = workspaces[0].id;
    }
    const workspace = e.app.findRecordById("workspaces", workspaceId);
    if (workspace.getString("owner") !== e.auth.id) {
      throw new ForbiddenError("Nie można utworzyć bota w cudzym workspace.");
    }
    const existing = e.app.findRecordsByFilter(
      "bots",
      "owner = {:owner} && name = {:name}",
      "",
      1,
      0,
      { owner: e.auth.id, name: name },
    );
    if (existing.length > 0) throw new BadRequestError("Bot o tej nazwie już istnieje.");
    const token = "bt_" + $security.randomString(48);
    const bot = new Record(e.app.findCollectionByNameOrId("bots"));
    bot.set("owner", e.auth.id);
    bot.set("name", name);
    bot.set("permission", permission);
    bot.set("token_hash", $security.sha256(token));
    e.app.save(bot);
    const link = new Record(e.app.findCollectionByNameOrId("workspace_bots"));
    link.set("workspace", workspaceId);
    link.set("bot", bot.id);
    e.app.save(link);
    return e.json(201, { id: bot.id, name: name, permission: permission, workspace: workspaceId, token: token });
  },
  $apis.requireAuth("users"),
);

routerAdd("POST", "/api/tasks/bot-session", (e) => {
  const header = e.request.header.get("Authorization") || "";
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  if (!match) throw new UnauthorizedError("Brak tokenu bota.");
  const bots = e.app.findRecordsByFilter(
    "bots",
    "token_hash = {:hash} && disabled != true",
    "",
    1,
    0,
    { hash: $security.sha256(match[1]) },
  );
  if (bots.length === 0) throw new UnauthorizedError("Nieprawidłowy token bota.");
  const bot = bots[0];
  const owner = e.app.findRecordById("users", bot.getString("owner"));
  bot.set("last_used_at", new Date().toISOString().replace("T", " "));
  e.app.save(bot);
  return $apis.recordAuthResponse(e, owner, "");
});

routerAdd("POST", "/api/tasks/bot-whoami", (e) => {
  const header = e.request.header.get("Authorization") || "";
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  if (!match) throw new UnauthorizedError("Brak tokenu bota.");
  const bots = e.app.findRecordsByFilter(
    "bots",
    "token_hash = {:hash} && disabled != true",
    "",
    1,
    0,
    { hash: $security.sha256(match[1]) },
  );
  if (bots.length === 0) throw new UnauthorizedError("Nieprawidłowy token bota.");
  const bot = bots[0];
  const links = e.app.findRecordsByFilter("workspace_bots", "bot = {:bot}", "", 1, 0, { bot: bot.id });
  if (links.length === 0) throw new UnauthorizedError("Bot nie jest zainstalowany w workspace.");
  return e.json(200, {
    id: bot.id,
    name: bot.getString("name"),
    permission: bot.getString("permission"),
    workspace: links[0].getString("workspace"),
  });
});
