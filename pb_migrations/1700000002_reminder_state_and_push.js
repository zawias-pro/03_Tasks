/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const tasks = app.findCollectionByNameOrId("tasks");
  for (const field of [
    { id: "f_tasks_reminder_last_sent_at", name: "reminder_last_sent_at" },
    { id: "f_tasks_reminder_snoozed_until", name: "reminder_snoozed_until" },
  ]) {
    if (!tasks.fields.getByName(field.name)) {
      tasks.fields.add(new DateField({
        id: field.id,
        name: field.name,
        required: false,
        presentable: false,
        hidden: false,
      }));
    }
  }
  app.save(tasks);

  const subscriptions = new Collection({
      id: "push_subscriptions_col_1",
      name: "push_subscriptions",
      type: "base",
      system: false,
      fields: [
        {
          autogeneratePattern: "[a-z0-9]{15}",
          hidden: false,
          id: "f_push_subscriptions_id",
          name: "id",
          pattern: "^[a-z0-9]+$",
          presentable: false,
          primaryKey: true,
          required: true,
          system: true,
          type: "text",
        },
        {
          system: false,
          id: "f_push_subscriptions_user",
          name: "user",
          type: "relation",
          required: true,
          presentable: false,
          unique: false,
          collectionId: "_pb_users_auth_",
          cascadeDelete: true,
          maxSelect: 1,
        },
        {
          system: false,
          id: "f_push_subscriptions_workspace",
          name: "workspace",
          type: "relation",
          required: true,
          presentable: false,
          unique: false,
          collectionId: "workspaces_col_1",
          cascadeDelete: true,
          maxSelect: 1,
        },
        {
          system: false,
          id: "f_push_subscriptions_endpoint",
          name: "endpoint",
          type: "text",
          required: true,
          presentable: false,
          unique: false,
          hidden: false,
          min: 1,
          max: 1000,
        },
        {
          system: false,
          id: "f_push_subscriptions_p256dh",
          name: "p256dh",
          type: "text",
          required: true,
          presentable: false,
          unique: false,
          hidden: false,
          min: 1,
          max: 255,
        },
        {
          system: false,
          id: "f_push_subscriptions_auth",
          name: "auth",
          type: "text",
          required: true,
          presentable: false,
          unique: false,
          hidden: false,
          min: 1,
          max: 255,
        },
        {
          system: false,
          id: "f_push_subscriptions_disabled",
          name: "disabled",
          type: "bool",
          required: false,
          presentable: false,
          unique: false,
        },
        {
          system: false,
          id: "f_push_subscriptions_created",
          name: "created",
          type: "autodate",
          onCreate: true,
          onUpdate: false,
          presentable: false,
        },
        {
          system: false,
          id: "f_push_subscriptions_updated",
          name: "updated",
          type: "autodate",
          onCreate: true,
          onUpdate: true,
          presentable: false,
        },
      ],
      indexes: [
        "CREATE UNIQUE INDEX idx_push_subscriptions_endpoint ON push_subscriptions (endpoint)",
        "CREATE INDEX idx_push_subscriptions_workspace ON push_subscriptions (workspace)",
        "CREATE INDEX idx_push_subscriptions_user ON push_subscriptions (user)",
      ],
      listRule: "@request.auth.id != '' && user = @request.auth.id",
      viewRule: "@request.auth.id != '' && user = @request.auth.id",
      createRule: "@request.auth.id != '' && user = @request.auth.id",
      updateRule: "@request.auth.id != '' && user = @request.auth.id",
      deleteRule: "@request.auth.id != '' && user = @request.auth.id",
  });
  app.save(subscriptions);
}, (app) => {
  const subscribers = app.findCollectionByNameOrId("push_subscriptions");
  if (subscribers) app.delete(subscribers);
  const tasks = app.findCollectionByNameOrId("tasks");
  for (const name of ["reminder_snoozed_until", "reminder_last_sent_at"]) {
    if (tasks.fields.getByName(name)) tasks.fields.removeByName(name);
  }
  app.save(tasks);
});
