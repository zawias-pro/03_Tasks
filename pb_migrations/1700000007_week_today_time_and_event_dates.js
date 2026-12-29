/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const tasks = app.findCollectionByNameOrId("tasks");
  if (!tasks.fields.getByName("planned_week")) {
    tasks.fields.add(new TextField({ id: "f_tasks_planned_week", name: "planned_week", max: 10 }));
  }
  if (!tasks.fields.getByName("today_time")) {
    tasks.fields.add(new TextField({ id: "f_tasks_today_time", name: "today_time", max: 5 }));
  }
  if (!tasks.fields.getByName("starts_at")) {
    tasks.fields.add(new DateField({ id: "f_tasks_starts_at", name: "starts_at" }));
  }
  if (!tasks.fields.getByName("ends_at")) {
    tasks.fields.add(new DateField({ id: "f_tasks_ends_at", name: "ends_at" }));
  }
  app.save(tasks);

  const events = app.findRecordsByFilter("tasks", 'kind = "event"', "", 100000, 0);
  for (const record of events) {
    const dueAt = record.getString("due_at");
    if (!record.getString("starts_at") && dueAt) record.set("starts_at", dueAt);
    record.set("due_at", "");
    record.set("available_from", "");
    record.set("in_today", false);
    record.set("today_time", "");
    record.set("planned_week", "");
    app.save(record);
  }
}, (app) => {
  const tasks = app.findCollectionByNameOrId("tasks");
  const events = app.findRecordsByFilter("tasks", 'kind = "event"', "", 100000, 0);
  for (const record of events) {
    const startsAt = record.getString("starts_at");
    if (!record.getString("due_at") && startsAt) record.set("due_at", startsAt);
    app.save(record);
  }
  for (const name of ["planned_week", "today_time", "starts_at", "ends_at"]) {
    if (tasks.fields.getByName(name)) tasks.fields.removeByName(name);
  }
  return app.save(tasks);
});
