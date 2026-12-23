/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const baseId = (coll) => ({
    autogeneratePattern: "[a-z0-9]{15}",
    hidden: false,
    id: "f_" + coll + "_id",
    name: "id",
    pattern: "^[a-z0-9]+$",
    presentable: false,
    primaryKey: true,
    required: true,
    system: true,
    type: "text",
  });

  const text = (coll, name, opts = {}) => ({
    system: false,
    id: "f_" + coll + "_" + name,
    name,
    type: "text",
    required: opts.required === true,
    presentable: opts.presentable === true,
    unique: false,
    hidden: opts.hidden === true,
    min: opts.min === undefined ? 0 : opts.min,
    max: opts.max === undefined ? 500 : opts.max,
  });

  const number = (coll, name, opts = {}) => ({
    system: false,
    id: "f_" + coll + "_" + name,
    name,
    type: "number",
    required: opts.required === true,
    presentable: false,
    unique: false,
    min: opts.min === undefined ? 0 : opts.min,
    max: opts.max === undefined ? 1000000 : opts.max,
  });

  const bool = (coll, name) => ({
    system: false,
    id: "f_" + coll + "_" + name,
    name,
    type: "bool",
    required: false,
    presentable: false,
    unique: false,
  });

  const select = (coll, name, values, opts = {}) => ({
    system: false,
    id: "f_" + coll + "_" + name,
    name,
    type: "select",
    required: opts.required === true,
    presentable: false,
    unique: false,
    values,
    maxSelect: opts.maxSelect === undefined ? 1 : opts.maxSelect,
  });

  const date = (coll, name) => ({
    system: false,
    id: "f_" + coll + "_" + name,
    name,
    type: "date",
    required: false,
    presentable: false,
    unique: false,
    min: "",
    max: "",
  });

  const relation = (coll, name, collectionId, opts = {}) => ({
    system: false,
    id: "f_" + coll + "_" + name,
    name,
    type: "relation",
    required: opts.required !== false,
    presentable: false,
    unique: false,
    collectionId,
    cascadeDelete: opts.cascadeDelete === true,
    maxSelect: opts.maxSelect === undefined ? 1 : opts.maxSelect,
  });

  const created = (coll) => ({
    system: false,
    id: "f_" + coll + "_created",
    name: "created",
    type: "autodate",
    onCreate: true,
    onUpdate: false,
    presentable: false,
  });

  const updated = (coll) => ({
    system: false,
    id: "f_" + coll + "_updated",
    name: "updated",
    type: "autodate",
    onCreate: true,
    onUpdate: true,
    presentable: false,
  });

  const ownerRule = "@request.auth.id != '' && owner = @request.auth.id";
  const workspaceOwnerRule = "@request.auth.id != '' && workspace.owner = @request.auth.id";

  const workspaces = new Collection({
    id: "workspaces_col_1",
    name: "workspaces",
    type: "base",
    system: false,
    fields: [
      baseId("workspaces"),
      text("workspaces", "name", { required: true, min: 1, max: 200, presentable: true }),
      relation("workspaces", "owner", "_pb_users_auth_", { cascadeDelete: true }),
      created("workspaces"),
      updated("workspaces"),
    ],
    indexes: [
      "CREATE UNIQUE INDEX idx_workspaces_owner_name ON workspaces (owner, name)",
      "CREATE INDEX idx_workspaces_owner ON workspaces (owner)",
    ],
    listRule: ownerRule,
    viewRule: ownerRule,
    createRule: ownerRule,
    updateRule: ownerRule,
    deleteRule: null,
  });

  const workspaceMembers = new Collection({
    id: "workspace_members_col_1",
    name: "workspace_members",
    type: "base",
    system: false,
    fields: [
      baseId("workspace_members"),
      relation("workspace_members", "workspace", "workspaces_col_1", { cascadeDelete: true }),
      relation("workspace_members", "user", "_pb_users_auth_", { cascadeDelete: true }),
      select("workspace_members", "role", ["owner", "member"], { required: true }),
      created("workspace_members"),
    ],
    indexes: [
      "CREATE UNIQUE INDEX idx_workspace_members_workspace_user ON workspace_members (workspace, user)",
      "CREATE INDEX idx_workspace_members_user ON workspace_members (user)",
    ],
    listRule: "@request.auth.id != '' && (workspace.owner = @request.auth.id || user = @request.auth.id)",
    viewRule: "@request.auth.id != '' && (workspace.owner = @request.auth.id || user = @request.auth.id)",
    createRule: workspaceOwnerRule,
    updateRule: workspaceOwnerRule,
    deleteRule: workspaceOwnerRule,
  });

  const bots = new Collection({
    id: "bots_col_1",
    name: "bots",
    type: "base",
    system: false,
    fields: [
      baseId("bots"),
      relation("bots", "owner", "_pb_users_auth_", { cascadeDelete: true }),
      text("bots", "name", { required: true, min: 1, max: 100, presentable: true }),
      select("bots", "permission", ["read", "full"], { required: true }),
      text("bots", "token_hash", { hidden: true, min: 0, max: 64 }),
      bool("bots", "disabled"),
      date("bots", "last_used_at"),
      created("bots"),
      updated("bots"),
    ],
    indexes: [
      "CREATE UNIQUE INDEX idx_bots_owner_name ON bots (owner, name)",
      "CREATE UNIQUE INDEX idx_bots_token_hash ON bots (token_hash) WHERE token_hash != ''",
      "CREATE INDEX idx_bots_owner ON bots (owner)",
    ],
    listRule: ownerRule,
    viewRule: ownerRule,
    createRule: ownerRule,
    updateRule: ownerRule,
    deleteRule: ownerRule,
  });

  const workspaceBots = new Collection({
    id: "workspace_bots_col_1",
    name: "workspace_bots",
    type: "base",
    system: false,
    fields: [
      baseId("workspace_bots"),
      relation("workspace_bots", "workspace", "workspaces_col_1", { cascadeDelete: true }),
      relation("workspace_bots", "bot", "bots_col_1", { cascadeDelete: true }),
      created("workspace_bots"),
    ],
    indexes: [
      "CREATE UNIQUE INDEX idx_workspace_bots_workspace_bot ON workspace_bots (workspace, bot)",
      "CREATE INDEX idx_workspace_bots_bot ON workspace_bots (bot)",
    ],
    listRule: workspaceOwnerRule,
    viewRule: workspaceOwnerRule,
    createRule: workspaceOwnerRule,
    updateRule: workspaceOwnerRule,
    deleteRule: workspaceOwnerRule,
  });

  const tags = new Collection({
    id: "tags_col_1",
    name: "tags",
    type: "base",
    system: false,
    fields: [
      baseId("tags"),
      relation("tags", "workspace", "workspaces_col_1", { cascadeDelete: true }),
      text("tags", "name", { required: true, min: 1, max: 100, presentable: true }),
      text("tags", "color", { min: 0, max: 20 }),
      created("tags"),
      updated("tags"),
    ],
    indexes: [
      "CREATE UNIQUE INDEX idx_tags_workspace_name ON tags (workspace, name)",
      "CREATE INDEX idx_tags_workspace ON tags (workspace)",
    ],
    listRule: workspaceOwnerRule,
    viewRule: workspaceOwnerRule,
    createRule: workspaceOwnerRule,
    updateRule: workspaceOwnerRule,
    deleteRule: workspaceOwnerRule,
  });

  const tasks = new Collection({
    id: "tasks_col_1",
    name: "tasks",
    type: "base",
    system: false,
    fields: [
      baseId("tasks"),
      relation("tasks", "workspace", "workspaces_col_1", { cascadeDelete: true }),
      text("tasks", "title", { required: true, min: 1, max: 500, presentable: true }),
      text("tasks", "description", { min: 0, max: 10000 }),
      select("tasks", "status", ["open", "in_progress", "done"], { required: true }),
      select("tasks", "resolution", ["completed", "won't_do", "duplicate"]),
      bool("tasks", "inbox"),
      select("tasks", "priority", ["normal", "high"]),
      relation("tasks", "tags", "tags_col_1", { required: false, maxSelect: 50, cascadeDelete: false }),
      date("tasks", "available_from"),
      date("tasks", "due_at"),
      date("tasks", "reminder_at"),
      number("tasks", "reminder_repeat_minutes", { min: 1, max: 1440 }),
      select("tasks", "recurrence_kind", ["none", "after_completion", "weekdays", "day_of_month", "yearly"], { required: true }),
      number("tasks", "recurrence_interval", { min: 1, max: 3650 }),
      select("tasks", "recurrence_weekdays", ["mon", "tue", "wed", "thu", "fri", "sat", "sun"], { maxSelect: 7 }),
      number("tasks", "recurrence_day", { min: 1, max: 31 }),
      text("tasks", "recurrence_anchor", { min: 0, max: 5 }),
      date("tasks", "deleted_at"),
      created("tasks"),
      updated("tasks"),
    ],
    indexes: [
      "CREATE INDEX idx_tasks_workspace_status ON tasks (workspace, status)",
      "CREATE INDEX idx_tasks_workspace_deleted ON tasks (workspace, deleted_at)",
      "CREATE INDEX idx_tasks_workspace_inbox ON tasks (workspace, inbox)",
    ],
    listRule: workspaceOwnerRule,
    viewRule: workspaceOwnerRule,
    createRule: workspaceOwnerRule,
    updateRule: workspaceOwnerRule,
    deleteRule: null,
  });

  const taskRelations = new Collection({
    id: "task_relations_col_1",
    name: "task_relations",
    type: "base",
    system: false,
    fields: [
      baseId("task_relations"),
      relation("task_relations", "workspace", "workspaces_col_1", { cascadeDelete: true }),
      relation("task_relations", "from_task", "tasks_col_1", { cascadeDelete: true }),
      relation("task_relations", "to_task", "tasks_col_1", { cascadeDelete: true }),
      select("task_relations", "kind", ["relates_to", "follows", "blocked"], { required: true }),
      created("task_relations"),
    ],
    indexes: [
      "CREATE UNIQUE INDEX idx_task_relations_unique ON task_relations (workspace, from_task, to_task, kind)",
      "CREATE INDEX idx_task_relations_from ON task_relations (from_task)",
      "CREATE INDEX idx_task_relations_to ON task_relations (to_task)",
    ],
    listRule: workspaceOwnerRule,
    viewRule: workspaceOwnerRule,
    createRule: "@request.auth.id != '' && from_task.workspace.owner = @request.auth.id",
    updateRule: null,
    deleteRule: workspaceOwnerRule,
  });

  const comments = new Collection({
    id: "comments_col_1",
    name: "comments",
    type: "base",
    system: false,
    fields: [
      baseId("comments"),
      relation("comments", "workspace", "workspaces_col_1", { cascadeDelete: true }),
      relation("comments", "task", "tasks_col_1", { cascadeDelete: true }),
      text("comments", "body", { required: true, min: 1, max: 10000 }),
      select("comments", "author_kind", ["user", "bot", "system"], { required: true }),
      text("comments", "author_id", { required: true, min: 1, max: 100 }),
      text("comments", "author_name", { min: 0, max: 200 }),
      created("comments"),
    ],
    indexes: [
      "CREATE INDEX idx_comments_task_created ON comments (task, created)",
      "CREATE INDEX idx_comments_workspace ON comments (workspace)",
    ],
    listRule: workspaceOwnerRule,
    viewRule: workspaceOwnerRule,
    createRule: "@request.auth.id != '' && task.workspace.owner = @request.auth.id",
    updateRule: null,
    deleteRule: null,
  });

  const events = new Collection({
    id: "events_col_1",
    name: "events",
    type: "base",
    system: false,
    fields: [
      baseId("events"),
      relation("events", "workspace", "workspaces_col_1", { cascadeDelete: true }),
      select("events", "actor_kind", ["user", "bot", "system"], { required: true }),
      text("events", "actor_id", { required: true, min: 1, max: 100 }),
      text("events", "actor_name", { min: 0, max: 200 }),
      select("events", "source", ["web", "api", "mcp", "system"], { required: true }),
      text("events", "action", { required: true, min: 1, max: 100, presentable: true }),
      text("events", "entity", { required: true, min: 1, max: 100 }),
      text("events", "entity_id", { required: true, min: 1, max: 100 }),
      text("events", "before_json", { min: 0, max: 50000 }),
      text("events", "after_json", { min: 0, max: 50000 }),
      text("events", "client_event_id", { min: 0, max: 100 }),
      created("events"),
    ],
    indexes: [
      "CREATE INDEX idx_events_workspace_created ON events (workspace, created)",
      "CREATE INDEX idx_events_entity ON events (entity, entity_id)",
      "CREATE INDEX idx_events_actor ON events (actor_kind, actor_id)",
    ],
    listRule: workspaceOwnerRule,
    viewRule: workspaceOwnerRule,
    createRule: null,
    updateRule: null,
    deleteRule: null,
  });

  for (const collection of [workspaces, workspaceMembers, bots, workspaceBots, tags, tasks, taskRelations, comments, events]) {
    app.save(collection);
  }

  const users = app.findCollectionByNameOrId("users");
  users.listRule = null;
  users.viewRule = "id = @request.auth.id";
  users.updateRule = "id = @request.auth.id";
  users.deleteRule = "id = @request.auth.id";
  users.createRule = null;
  app.save(users);
}, (app) => {
  for (const name of [
    "events",
    "comments",
    "task_relations",
    "tasks",
    "tags",
    "workspace_bots",
    "bots",
    "workspace_members",
    "workspaces",
  ]) {
    const collection = app.findCollectionByNameOrId(name);
    if (collection) app.delete(collection);
  }

  const users = app.findCollectionByNameOrId("users");
  users.listRule = "";
  users.viewRule = "";
  users.updateRule = "";
  users.deleteRule = "";
  users.createRule = "";
  app.save(users);
});
