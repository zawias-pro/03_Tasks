/// <reference path="../pb_data/types.d.ts" />

onRecordCreateRequest((e) => {
  const record = e.record;
  const collectionName = record.collection().name;
  const body = e.requestInfo().body || {};

  if (collectionName === "tasks") {
    if (!body.status) record.set("status", "open");
    if (!("inbox" in body)) record.set("inbox", true);
    if (!("in_today" in body)) record.set("in_today", false);
    if (!body.priority) record.set("priority", "normal");
    if (!body.recurrence_kind) record.set("recurrence_kind", "none");
    if (record.getString("status") === "done" && !record.getString("resolution")) {
      throw new BadRequestError("Status done wymaga resolution.");
    }
    if (record.getString("status") !== "done" && record.getString("resolution")) {
      throw new BadRequestError("Resolution jest dozwolone tylko przy statusie done.");
    }
  }

  if (collectionName === "task_relations") {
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
      if (authCollection === "users") {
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
        tags: r.get("tags") || [],
        available_from: r.getString("available_from"),
        due_at: r.getString("due_at"),
        reminder_at: r.getString("reminder_at"),
        reminder_repeat_minutes: r.getInt("reminder_repeat_minutes"),
        recurrence_kind: r.getString("recurrence_kind"),
        recurrence_interval: r.getInt("recurrence_interval"),
        recurrence_weekdays: r.get("recurrence_weekdays") || [],
        recurrence_day: r.getInt("recurrence_day"),
        recurrence_anchor: r.getString("recurrence_anchor"),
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

  if (collectionName === "tasks") {
    if (record.getString("status") === "done" && !record.getString("resolution")) {
      throw new BadRequestError("Status done wymaga resolution.");
    }
    if (record.getString("status") !== "done" && record.getString("resolution")) {
      throw new BadRequestError("Resolution jest dozwolone tylko przy statusie done.");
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
        tags: r.get("tags") || [],
        available_from: r.getString("available_from"),
        due_at: r.getString("due_at"),
        reminder_at: r.getString("reminder_at"),
        reminder_repeat_minutes: r.getInt("reminder_repeat_minutes"),
        recurrence_kind: r.getString("recurrence_kind"),
        recurrence_interval: r.getInt("recurrence_interval"),
        recurrence_weekdays: r.get("recurrence_weekdays") || [],
        recurrence_day: r.getInt("recurrence_day"),
        recurrence_anchor: r.getString("recurrence_anchor"),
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
        tags: r.get("tags") || [],
        available_from: r.getString("available_from"),
        due_at: r.getString("due_at"),
        reminder_at: r.getString("reminder_at"),
        reminder_repeat_minutes: r.getInt("reminder_repeat_minutes"),
        recurrence_kind: r.getString("recurrence_kind"),
        recurrence_interval: r.getInt("recurrence_interval"),
        recurrence_weekdays: r.get("recurrence_weekdays") || [],
        recurrence_day: r.getInt("recurrence_day"),
        recurrence_anchor: r.getString("recurrence_anchor"),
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
