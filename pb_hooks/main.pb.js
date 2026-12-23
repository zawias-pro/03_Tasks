/// <reference path="../pb_data/types.d.ts" />

onRecordCreateRequest((e) => {
  const record = e.record;
  const collectionName = record.collection().name;
  const body = e.requestInfo().body || {};

  if (collectionName === "tasks") {
    if (!body.status) record.set("status", "open");
    if (!("inbox" in body)) record.set("inbox", true);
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
      } catch (err) {}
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
  const body = e.requestInfo().body || {};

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
      } catch (err) {}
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
      } catch (err) {}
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
