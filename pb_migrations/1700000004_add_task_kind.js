/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const tasks = app.findCollectionByNameOrId("tasks");
  if (!tasks.fields.getByName("kind")) {
    tasks.fields.add(new SelectField({
      id: "f_tasks_kind",
      name: "kind",
      values: ["task", "event"],
      maxSelect: 1,
      required: false,
      presentable: false,
    }));
  }
  return app.save(tasks);
}, (app) => {
  const tasks = app.findCollectionByNameOrId("tasks");
  if (tasks.fields.getByName("kind")) tasks.fields.removeByName("kind");
  return app.save(tasks);
});
