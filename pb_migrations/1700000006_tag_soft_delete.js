/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const tags = app.findCollectionByNameOrId("tags");
  if (!tags.fields.getByName("deleted_at")) {
    tags.fields.add(new DateField({
      id: "f_tags_deleted_at",
      name: "deleted_at",
    }));
  }
  tags.deleteRule = null;
  tags.indexes = [
    "CREATE INDEX idx_tags_workspace ON tags (workspace)",
    "CREATE INDEX idx_tags_workspace_deleted ON tags (workspace, deleted_at)",
    "CREATE UNIQUE INDEX idx_tags_workspace_active_name ON tags (workspace, name) WHERE deleted_at = ''",
  ];
  return app.save(tags);
}, (app) => {
  const tags = app.findCollectionByNameOrId("tags");
  if (tags.fields.getByName("deleted_at")) tags.fields.removeByName("deleted_at");
  tags.deleteRule = "@request.auth.id != '' && workspace.owner = @request.auth.id";
  tags.indexes = [
    "CREATE UNIQUE INDEX idx_tags_workspace_name ON tags (workspace, name)",
    "CREATE INDEX idx_tags_workspace ON tags (workspace)",
  ];
  return app.save(tags);
});
