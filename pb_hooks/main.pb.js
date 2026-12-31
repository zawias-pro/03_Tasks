/// <reference path="../pb_data/types.d.ts" />

onRecordCreateRequest((e) => {
const taskParseDate = (value) => {
  if (!value || typeof value !== "string") return null;
  const date = new Date(value.indexOf("T") >= 0 ? value : value.replace(" ", "T"));
  return isNaN(date.getTime()) ? null : date;
};
const taskLastSundayUtc = (year, monthIndex) => {
  const last = new Date(Date.UTC(year, monthIndex + 1, 0));
  return Date.UTC(year, monthIndex, last.getUTCDate() - last.getUTCDay(), 1, 0, 0);
};
const taskWarsawOffset = (instant) => {
  const year = new Date(instant).getUTCFullYear();
  const start = taskLastSundayUtc(year, 2);
  const end = taskLastSundayUtc(year, 9);
  return instant >= start && instant < end ? 7200000 : 3600000;
};
const taskWarsawDateKey = (value) => {
  if (!value || typeof value !== "string") return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = taskParseDate(value);
  if (!date) return "";
  const shifted = new Date(date.getTime() + taskWarsawOffset(date.getTime()));
  const pad = (part) => (part < 10 ? "0" + part : String(part));
  return shifted.getUTCFullYear() + "-" + pad(shifted.getUTCMonth() + 1) + "-" + pad(shifted.getUTCDate());
};
const taskAddDaysKey = (key, days) => {
  const parts = key.split("-").map(Number);
  return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days)).toISOString().slice(0, 10);
};
const taskIsMonday = (key) => {
  const parts = key.split("-").map(Number);
  return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])).getUTCDay() === 1;
};
const taskWarsawTodayKey = () => taskWarsawDateKey(new Date().toISOString());
const taskWeekStartKey = (key) => {
  const parts = key.split("-").map(Number);
  const offset = (new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])).getUTCDay() + 6) % 7;
  return taskAddDaysKey(key, -offset);
};
const taskNormalizeTemporal = (record, applyTodayWeek) => {
  const kind = record.getString("kind") || "task";
  if (!record.getString("kind")) record.set("kind", kind);
  if (kind === "event") {
    if (!record.getString("starts_at") && record.getString("due_at")) {
      record.set("starts_at", record.getString("due_at"));
    }
    record.set("due_at", "");
    record.set("available_from", "");
    record.set("in_today", false);
    record.set("today_time", "");
    record.set("planned_week", "");
    const startsRaw = record.getString("starts_at");
    const endsRaw = record.getString("ends_at");
    const startsAt = taskParseDate(startsRaw);
    const endsAt = taskParseDate(endsRaw);
    if (endsRaw && !startsAt) throw new BadRequestError("Koniec wydarzenia wymaga początku.");
    if (startsAt && endsAt && endsAt.getTime() < startsAt.getTime()) {
      throw new BadRequestError("Koniec wydarzenia nie może być przed początkiem.");
    }
    return;
  }
  record.set("starts_at", "");
  record.set("ends_at", "");
  if (applyTodayWeek && record.getBool("in_today") && !(record.getString("planned_week") || "").trim()) {
    const weekKey = taskWeekStartKey(taskWarsawTodayKey());
    const availableDate = taskWarsawDateKey(record.getString("available_from"));
    if (!availableDate || taskAddDaysKey(weekKey, 6) >= availableDate) {
      record.set("planned_week", weekKey);
    }
  }
  const plannedWeek = (record.getString("planned_week") || "").trim();
  if (plannedWeek) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(plannedWeek) || !taskIsMonday(plannedWeek)) {
      throw new BadRequestError("Tydzień planu musi być datą poniedziałku YYYY-MM-DD.");
    }
    const availableDate = taskWarsawDateKey(record.getString("available_from"));
    if (availableDate && taskAddDaysKey(plannedWeek, 6) < availableDate) {
      throw new BadRequestError("Nie można zaplanować tygodnia kończącego się przed datą Od.");
    }
    record.set("planned_week", plannedWeek);
  } else {
    record.set("planned_week", "");
  }
  const todayTime = (record.getString("today_time") || "").trim();
  if (todayTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(todayTime)) {
    throw new BadRequestError("Godzina Today musi mieć format HH:MM.");
  }
  if (!record.getBool("in_today")) record.set("today_time", "");
  else record.set("today_time", todayTime);
};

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
    taskNormalizeTemporal(record, true);
    if (!body.recurrence_kind) record.set("recurrence_kind", "none");
    if (!record.getString("reminder_at")) record.set("reminder_repeat_minutes", 0);
    else if (record.getInt("reminder_repeat_minutes") <= 0) record.set("reminder_repeat_minutes", 30);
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
        planned_week: r.getString("planned_week"),
        today_time: r.getString("today_time"),
        starts_at: r.getString("starts_at"),
        ends_at: r.getString("ends_at"),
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
        deleted_at: r.getString("deleted_at"),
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
const taskParseDate = (value) => {
  if (!value || typeof value !== "string") return null;
  const date = new Date(value.indexOf("T") >= 0 ? value : value.replace(" ", "T"));
  return isNaN(date.getTime()) ? null : date;
};
const taskLastSundayUtc = (year, monthIndex) => {
  const last = new Date(Date.UTC(year, monthIndex + 1, 0));
  return Date.UTC(year, monthIndex, last.getUTCDate() - last.getUTCDay(), 1, 0, 0);
};
const taskWarsawOffset = (instant) => {
  const year = new Date(instant).getUTCFullYear();
  const start = taskLastSundayUtc(year, 2);
  const end = taskLastSundayUtc(year, 9);
  return instant >= start && instant < end ? 7200000 : 3600000;
};
const taskWarsawDateKey = (value) => {
  if (!value || typeof value !== "string") return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = taskParseDate(value);
  if (!date) return "";
  const shifted = new Date(date.getTime() + taskWarsawOffset(date.getTime()));
  const pad = (part) => (part < 10 ? "0" + part : String(part));
  return shifted.getUTCFullYear() + "-" + pad(shifted.getUTCMonth() + 1) + "-" + pad(shifted.getUTCDate());
};
const taskAddDaysKey = (key, days) => {
  const parts = key.split("-").map(Number);
  return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days)).toISOString().slice(0, 10);
};
const taskIsMonday = (key) => {
  const parts = key.split("-").map(Number);
  return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])).getUTCDay() === 1;
};
const taskWarsawTodayKey = () => taskWarsawDateKey(new Date().toISOString());
const taskWeekStartKey = (key) => {
  const parts = key.split("-").map(Number);
  const offset = (new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])).getUTCDay() + 6) % 7;
  return taskAddDaysKey(key, -offset);
};
const taskNormalizeTemporal = (record, applyTodayWeek) => {
  const kind = record.getString("kind") || "task";
  if (!record.getString("kind")) record.set("kind", kind);
  if (kind === "event") {
    if (!record.getString("starts_at") && record.getString("due_at")) {
      record.set("starts_at", record.getString("due_at"));
    }
    record.set("due_at", "");
    record.set("available_from", "");
    record.set("in_today", false);
    record.set("today_time", "");
    record.set("planned_week", "");
    const startsRaw = record.getString("starts_at");
    const endsRaw = record.getString("ends_at");
    const startsAt = taskParseDate(startsRaw);
    const endsAt = taskParseDate(endsRaw);
    if (endsRaw && !startsAt) throw new BadRequestError("Koniec wydarzenia wymaga początku.");
    if (startsAt && endsAt && endsAt.getTime() < startsAt.getTime()) {
      throw new BadRequestError("Koniec wydarzenia nie może być przed początkiem.");
    }
    return;
  }
  record.set("starts_at", "");
  record.set("ends_at", "");
  if (applyTodayWeek && record.getBool("in_today") && !(record.getString("planned_week") || "").trim()) {
    const weekKey = taskWeekStartKey(taskWarsawTodayKey());
    const availableDate = taskWarsawDateKey(record.getString("available_from"));
    if (!availableDate || taskAddDaysKey(weekKey, 6) >= availableDate) {
      record.set("planned_week", weekKey);
    }
  }
  const plannedWeek = (record.getString("planned_week") || "").trim();
  if (plannedWeek) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(plannedWeek) || !taskIsMonday(plannedWeek)) {
      throw new BadRequestError("Tydzień planu musi być datą poniedziałku YYYY-MM-DD.");
    }
    const availableDate = taskWarsawDateKey(record.getString("available_from"));
    if (availableDate && taskAddDaysKey(plannedWeek, 6) < availableDate) {
      throw new BadRequestError("Nie można zaplanować tygodnia kończącego się przed datą Od.");
    }
    record.set("planned_week", plannedWeek);
  } else {
    record.set("planned_week", "");
  }
  const todayTime = (record.getString("today_time") || "").trim();
  if (todayTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(todayTime)) {
    throw new BadRequestError("Godzina Today musi mieć format HH:MM.");
  }
  if (!record.getBool("in_today")) record.set("today_time", "");
  else record.set("today_time", todayTime);
};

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
    if (!record.getString("reminder_at")) record.set("reminder_repeat_minutes", 0);
    else if (record.getInt("reminder_repeat_minutes") <= 0) record.set("reminder_repeat_minutes", 30);
    if (record.getString("reminder_at") !== original.getString("reminder_at")) {
      record.set("reminder_last_sent_at", "");
      record.set("reminder_snoozed_until", "");
    }
    if (!record.getString("kind")) record.set("kind", "task");
    taskNormalizeTemporal(record, record.getBool("in_today") && !original.getBool("in_today"));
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
        planned_week: r.getString("planned_week"),
        today_time: r.getString("today_time"),
        starts_at: r.getString("starts_at"),
        ends_at: r.getString("ends_at"),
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
        deleted_at: r.getString("deleted_at"),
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
  if (collectionName === "tags") {
    if (!beforeDeleted && afterDeleted) action = "tag.delete";
    if (beforeDeleted && !afterDeleted) action = "tag.restore";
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
  const cadencePad = (value) => (value < 10 ? "0" + value : String(value));
  const cadenceParse = (value) => {
    if (!value || typeof value !== "string") return null;
    const date = new Date(value.indexOf("T") >= 0 ? value : value.replace(" ", "T"));
    return isNaN(date.getTime()) ? null : date;
  };
  const cadenceLastSundayUtc = (year, monthIndex) => {
    const last = new Date(Date.UTC(year, monthIndex + 1, 0));
    const date = last.getUTCDate() - last.getUTCDay();
    return Date.UTC(year, monthIndex, date, 1, 0, 0);
  };
  const cadenceWarsawOffset = (instant) => {
    const year = new Date(instant).getUTCFullYear();
    const start = cadenceLastSundayUtc(year, 2);
    const end = cadenceLastSundayUtc(year, 9);
    return instant >= start && instant < end ? 7200000 : 3600000;
  };
  const cadenceLocalParts = (date) => {
    const shifted = new Date(date.getTime() + cadenceWarsawOffset(date.getTime()));
    return {
      year: shifted.getUTCFullYear(),
      month: shifted.getUTCMonth() + 1,
      day: shifted.getUTCDate(),
      hour: shifted.getUTCHours(),
      minute: shifted.getUTCMinutes(),
      second: shifted.getUTCSeconds(),
    };
  };
  const cadenceLocalToUtc = (dateKey, time) => {
    const dateParts = dateKey.split("-").map(Number);
    const timeParts = (time || "00:00").split(":").map(Number);
    const target = Date.UTC(dateParts[0], dateParts[1] - 1, dateParts[2], timeParts[0] || 0, timeParts[1] || 0, 0);
    let offset = cadenceWarsawOffset(target);
    let result = target - offset;
    const second = cadenceWarsawOffset(result);
    if (second !== offset) result = target - second;
    return new Date(result);
  };
  const cadenceKeyFromInstant = (date) => {
    const parts = cadenceLocalParts(date);
    return parts.year + "-" + cadencePad(parts.month) + "-" + cadencePad(parts.day);
  };
  const cadenceDateKey = (value) => {
    if (!value) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    const date = cadenceParse(value);
    return date ? cadenceKeyFromInstant(date) : "";
  };
  const cadenceAddDays = (key, days) => {
    const parts = key.split("-").map(Number);
    return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]) + days * 86400000).toISOString().slice(0, 10);
  };
  const cadenceDaysBetween = (from, to) => {
    const a = from.split("-").map(Number);
    const b = to.split("-").map(Number);
    return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
  };
  const cadenceWeekday = (key) => {
    const parts = key.split("-").map(Number);
    return ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])).getUTCDay()];
  };
  const cadenceDaysInMonth = (year, monthIndex) => new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const cadenceNext = (record) => {
    const kind = record.getString("recurrence_kind");
    if (!kind || kind === "none") return null;
    const itemKind = record.getString("kind") || "task";
    const isEvent = itemKind === "event";
    const completedKey = cadenceKeyFromInstant(new Date());
    const sourceStartRaw = isEvent ? record.getString("starts_at") : record.getString("available_from");
    const sourceDeadlineRaw = isEvent ? record.getString("ends_at") : record.getString("due_at");
    const sourceStart = cadenceDateKey(sourceStartRaw);
    const sourceDeadline = cadenceDateKey(sourceDeadlineRaw);
    let baseKey = completedKey;
    if (isEvent) {
      if (sourceStart && sourceStart > completedKey) baseKey = sourceStart;
    } else if (sourceDeadline && sourceDeadline > completedKey) {
      baseKey = sourceDeadline;
    }
    let nextStart = "";
    if (kind === "after_completion") {
      const interval = record.getInt("recurrence_interval") > 0 ? record.getInt("recurrence_interval") : 1;
      nextStart = cadenceAddDays(completedKey, interval);
    } else if (kind === "weekdays") {
      const wanted = record.get("recurrence_weekdays") || [];
      for (let offset = 1; offset <= 7; offset += 1) {
        const candidate = cadenceAddDays(baseKey, offset);
        if (wanted.indexOf(cadenceWeekday(candidate)) >= 0) {
          nextStart = candidate;
          break;
        }
      }
      if (!nextStart) nextStart = cadenceAddDays(baseKey, 7);
    } else if (kind === "day_of_month") {
      const day = Math.min(31, record.getInt("recurrence_day") > 0 ? record.getInt("recurrence_day") : 1);
      const baseParts = baseKey.split("-").map(Number);
      let year = baseParts[0];
      let month = baseParts[1];
      for (let attempt = 0; attempt < 24; attempt += 1) {
        const monthIndex = month - 1;
        const candidate = year + "-" + cadencePad(month) + "-" + cadencePad(Math.min(day, cadenceDaysInMonth(year, monthIndex)));
        if (candidate > baseKey) {
          nextStart = candidate;
          break;
        }
        month += 1;
        if (month > 12) {
          month = 1;
          year += 1;
        }
      }
    } else if (kind === "yearly") {
      const rawAnchor = record.getString("recurrence_anchor") || "01-01";
      const match = /^(\d{2})-(\d{2})$/.exec(rawAnchor);
      let month = match ? Number(match[1]) : 1;
      let day = match ? Number(match[2]) : 1;
      if (month < 1 || month > 12) month = 1;
      if (day < 1 || day > 31) day = 1;
      let year = Number(baseKey.slice(0, 4));
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const monthIndex = month - 1;
        const candidate = year + "-" + cadencePad(month) + "-" + cadencePad(Math.min(day, cadenceDaysInMonth(year, monthIndex)));
        if (candidate > baseKey) {
          nextStart = candidate;
          break;
        }
        year += 1;
      }
    }
    if (!nextStart) return null;
    const localTimeOf = (value) => {
      const parsed = cadenceParse(value);
      if (!parsed) return "00:00";
      const parts = cadenceLocalParts(parsed);
      return cadencePad(parts.hour) + ":" + cadencePad(parts.minute);
    };
    if (isEvent) {
      const startTime = localTimeOf(sourceStartRaw);
      const endTime = localTimeOf(sourceDeadlineRaw);
      const nextStartsAt = cadenceLocalToUtc(nextStart, startTime).toISOString();
      let nextEndsAt = "";
      if (sourceDeadline && sourceStart) {
        const endKey = cadenceAddDays(nextStart, cadenceDaysBetween(sourceStart, sourceDeadline));
        nextEndsAt = cadenceLocalToUtc(endKey, endTime).toISOString();
      }
      const anchor = sourceStart || completedKey;
      let nextReminderAt = "";
      let nextRepeat = 0;
      const sourceReminder = cadenceParse(record.getString("reminder_at"));
      if (sourceReminder) {
        const reminderParts = cadenceLocalParts(sourceReminder);
        const reminderDateKey = reminderParts.year + "-" + cadencePad(reminderParts.month) + "-" + cadencePad(reminderParts.day);
        const reminderOffset = cadenceDaysBetween(anchor, reminderDateKey);
        const nextReminderDate = cadenceAddDays(nextStart, reminderOffset);
        nextReminderAt = cadenceLocalToUtc(
          nextReminderDate,
          cadencePad(reminderParts.hour) + ":" + cadencePad(reminderParts.minute),
        ).toISOString();
        nextRepeat = record.getInt("reminder_repeat_minutes") > 0 ? record.getInt("reminder_repeat_minutes") : 30;
      }
      return {
        availableFrom: "",
        dueAt: "",
        startsAt: nextStartsAt,
        endsAt: nextEndsAt,
        reminderAt: nextReminderAt,
        reminderRepeatMinutes: nextRepeat,
      };
    }
    const anchor = sourceStart || sourceDeadline || completedKey;
    let nextDeadlineKey = "";
    if (sourceDeadline) nextDeadlineKey = cadenceAddDays(nextStart, cadenceDaysBetween(anchor, sourceDeadline));
    let nextReminderAt = "";
    let nextRepeat = 0;
    const sourceReminder = cadenceParse(record.getString("reminder_at"));
    if (sourceReminder) {
      const reminderParts = cadenceLocalParts(sourceReminder);
      const reminderDateKey = reminderParts.year + "-" + cadencePad(reminderParts.month) + "-" + cadencePad(reminderParts.day);
      const reminderOffset = cadenceDaysBetween(anchor, reminderDateKey);
      const nextReminderDate = cadenceAddDays(nextStart, reminderOffset);
      nextReminderAt = cadenceLocalToUtc(
        nextReminderDate,
        cadencePad(reminderParts.hour) + ":" + cadencePad(reminderParts.minute),
      ).toISOString();
      nextRepeat = record.getInt("reminder_repeat_minutes") > 0 ? record.getInt("reminder_repeat_minutes") : 30;
    }
    return {
      availableFrom: cadenceLocalToUtc(nextStart, "00:00").toISOString(),
      dueAt: nextDeadlineKey ? cadenceLocalToUtc(nextDeadlineKey, "00:00").toISOString() : "",
      startsAt: "",
      endsAt: "",
      reminderAt: nextReminderAt,
      reminderRepeatMinutes: nextRepeat,
    };
  };

      let existingCadence = [];
      try {
        existingCadence = e.app.findRecordsByFilter(
          "events",
          'action = "cadence.created" && entity = "tasks" && entity_id = "' + record.id + '"',
          "",
          1,
          0,
        );
      } catch (err) { void err; existingCadence = []; }
      const schedule = existingCadence && existingCadence.length > 0 ? null : cadenceNext(record);
      if (schedule) {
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
        next.set("available_from", schedule.availableFrom);
        next.set("due_at", schedule.dueAt);
        next.set("planned_week", "");
        next.set("today_time", "");
        next.set("starts_at", schedule.startsAt);
        next.set("ends_at", schedule.endsAt);
        if (schedule.reminderAt) {
          next.set("reminder_at", schedule.reminderAt);
          next.set("reminder_repeat_minutes", schedule.reminderRepeatMinutes);
        }
        next.set("recurrence_kind", kind);
        next.set("recurrence_interval", record.getInt("recurrence_interval"));
        next.set("recurrence_weekdays", record.get("recurrence_weekdays") || []);
        next.set("recurrence_day", record.getInt("recurrence_day"));
        next.set("recurrence_anchor", record.getString("recurrence_anchor"));
        e.app.save(next);

        const relation = new Record(e.app.findCollectionByNameOrId("task_relations"));
        relation.set("workspace", record.getString("workspace"));
        relation.set("from_task", next.id);
        relation.set("to_task", record.id);
        relation.set("kind", "follows");
        e.app.save(relation);

        const writeCadenceEvent = (action, entity, entityId, after) => {
          const log = new Record(e.app.findCollectionByNameOrId("events"));
          log.set("workspace", record.getString("workspace"));
          log.set("actor_kind", "system");
          log.set("actor_id", "system");
          log.set("actor_name", "system");
          log.set("source", "system");
          log.set("action", action);
          log.set("entity", entity);
          log.set("entity_id", entityId);
          log.set("before_json", "");
          log.set("after_json", JSON.stringify(after));
          e.app.save(log);
        };
        writeCadenceEvent("cadence.created", "tasks", record.id, {
          next_task_id: next.id,
          title: next.getString("title"),
          kind: next.getString("kind") || "task",
          available_from: next.getString("available_from"),
          due_at: next.getString("due_at"),
          starts_at: next.getString("starts_at"),
          ends_at: next.getString("ends_at"),
          reminder_at: next.getString("reminder_at"),
          reminder_repeat_minutes: next.getInt("reminder_repeat_minutes"),
          recurrence_kind: kind,
        });
        writeCadenceEvent("tasks.create", "tasks", next.id, snapshot(next));
        writeCadenceEvent("task_relations.create", "task_relations", relation.id, {
          id: relation.id,
          workspace: relation.getString("workspace"),
          from_task: relation.getString("from_task"),
          to_task: relation.getString("to_task"),
          kind: relation.getString("kind"),
        });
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
        planned_week: r.getString("planned_week"),
        today_time: r.getString("today_time"),
        starts_at: r.getString("starts_at"),
        ends_at: r.getString("ends_at"),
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
        deleted_at: r.getString("deleted_at"),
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
