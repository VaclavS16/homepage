---
title: Todo
description: Todo Widget Configuration
---

The Todo widget provides a small browser-local checklist for quick dashboard notes.

Items are stored in the current browser's `localStorage`. They are not synced between browsers, devices, or users, and they can be removed by clearing browser site data.

Click the `+` button next to the service title to show the new-item form. After an item is added, the form is hidden again.

```yaml
widget:
  type: todo
```

Use `storageKey` when you add more than one Todo widget and want each widget to keep its own list.

```yaml
widget:
  type: todo
  storageKey: personal
```

Items can be reordered by dragging them in desktop browsers. The widget also includes move up and move down controls for keyboard, mobile, and assistive technology users.
