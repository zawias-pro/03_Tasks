/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const tasks = app.findCollectionByNameOrId("tasks");
  if (!tasks.fields.getByName("completed_at")) {
    tasks.fields.add(new DateField({
      id: "f_tasks_completed_at",
      name: "completed_at",
      required: false,
      presentable: false,
      hidden: false,
    }));
  }
  return app.save(tasks);
}, (app) => {
  const tasks = app.findCollectionByNameOrId("tasks");
  if (tasks.fields.getByName("completed_at")) tasks.fields.removeByName("completed_at");
  return app.save(tasks);
});
