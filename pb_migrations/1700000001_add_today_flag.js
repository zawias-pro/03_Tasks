/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const tasks = app.findCollectionByNameOrId("tasks");
  tasks.fields.add(new BoolField({
    id: "f_tasks_in_today",
    name: "in_today",
    required: false,
    presentable: false,
    system: false,
  }));
  return app.save(tasks);
}, (app) => {
  const tasks = app.findCollectionByNameOrId("tasks");
  tasks.fields.removeByName("in_today");
  return app.save(tasks);
});
