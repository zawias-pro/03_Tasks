/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const relations = app.findCollectionByNameOrId("task_relations");
  const kind = relations.fields.getByName("kind");
  kind.values = ["relates_to", "blocks", "follows"];
  app.save(relations);

  const blocked = app.findRecordsByFilter("task_relations", 'kind = "blocked"', "", 100000, 0);
  for (const relation of blocked) {
    const fromTask = relation.getString("from_task");
    relation.set("from_task", relation.getString("to_task"));
    relation.set("to_task", fromTask);
    relation.set("kind", "blocks");
    app.save(relation);
  }
}, (app) => {
  const relations = app.findCollectionByNameOrId("task_relations");
  const blocked = app.findRecordsByFilter("task_relations", 'kind = "blocks"', "", 100000, 0);
  for (const relation of blocked) {
    const fromTask = relation.getString("from_task");
    relation.set("from_task", relation.getString("to_task"));
    relation.set("to_task", fromTask);
    relation.set("kind", "blocked");
    app.save(relation);
  }

  const kind = relations.fields.getByName("kind");
  kind.values = ["relates_to", "follows", "blocked"];
  return app.save(relations);
});
