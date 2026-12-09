# Simple drag and drop

A lightweight library for drag-and-drop of HTML elements within a list and between lists, with customizable dragged
and preview elements. No dependencies, works with vanilla JS as well as with frameworks (Vue, React, Angular...).

## 🧩 Features

- ✨ Simple and fast initialization
- 🏷️ Based on data-attributes
- 🧱 Works with frameworks - the DOM is changed only by you, see [Drop](#-drop)
- 🖱️ Mouse, touch and pen (Pointer Events), touch scrolling can be kept with `touchDelay`
- 🎬 Customizable animation duration
- 🎨 Stylable dragged and preview elements
- 🧲 Automatically scrolls the container when dragging items near the edges, making it easy to move them across long or overflowing lists.
- 🔷 Written in TypeScript, types included

> ℹ️ Vertical lists, horizontal lists and grids (CSS grid, `flex-wrap`) are supported without any extra configuration.
> Items can also be placed anywhere in a container by coordinates, see [Free placement](#-free-placement).

## ⚙️ Installation

The package is published to GitHub Packages, which requires an authentication token even for public packages
(a GitHub personal access token with the `read:packages` scope).

Step 1 — Configure .npmrc
Create a .npmrc file to specify the package registry and your authentication token:

```bash
# .npmrc
@marekorse:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=YOUR_TOKEN
```

Step 2 — Install the package

```bash
npm install @marekorse/simple-drag-and-drop
```


## 🚀 Usage

```html
<div id="board">
   <ul data-list="list1" data-list-shared="group">
      <li data-list-item data-list-id="list1">List Item 1</li>
      <li data-list-item data-list-id="list1">List Item 2</li>
      <li data-list-item data-list-id="list1">List Item 3</li>
   </ul>

   <ul data-list="list2" data-list-shared="group">
      <li data-list-item data-list-id="list2">List Item 1</li>
      <li data-list-item data-list-id="list2">List Item 2</li>
      <li data-list-item data-list-id="list2">List Item 3</li>
   </ul>
</div>
```

```js
import { SimpleDragAndDrop } from '@marekorse/simple-drag-and-drop';

const simpleDragAndDrop = new SimpleDragAndDrop({
   root: 'board', // Id of the element the instance is mounted on (required)
   animationDuration: 150, // Animation duration in milliseconds
   animation: 'slide', // How the list items move: 'slide', 'fade', 'scale', 'bounce', 'rotate', 'blur' or your own function
   draggedElementStyle: {
      opacity: '80%',
      border: '4px solid #FF0000'
   }, // Custom styles for the dragged element
   draggedElementClass: 'border-4', // Custom classes for the dragged element
   previewElementStyle: {
      opacity: '20%'
   }, // Style for the preview placeholder
   previewElementClass: 'border-4 border-blue-400', // Custom classes for the preview placeholder
   onDrop: ({ from, to }) => {
      // Handle
   }
});
```

## 🎯 Drop

While dragging, only a copy of the item moves. The copy is inserted right after the original item in its list
(`position: fixed`), so it inherits the styles of the list (CSS variables, ancestor selectors, fonts). A new drag cannot start until the copy reaches the drop position. The original stays in its place hidden (`display: none`).
When the copy reaches the drop position:

1. the copy and the preview are removed, the original is shown again in its original place,
2. `data-list-id` of the item is set to the target list,
3. `applyMove(payload)` moves the item - **only when the position changed**,
4. `onDrop(payload)` is called - **on every drop**, also when the position did not change,
5. `onDragEnd(item)` is called.

The default `applyMove` inserts the item in the DOM (`to.parent.insertBefore(item, to.before)`), so vanilla JS
works without any extra code. In a framework (Vue, React, Angular...) pass your own `applyMove`,
update your data there and let the framework move the element.

`applyMove` must always reflect the move, otherwise the item stays in its original list with a wrong `data-list-id`.

The drag is cancelled without a drop when `Escape` is pressed, when the browser takes over the pointer (`pointercancel`, e.g. a system gesture)
or when `destroy()` is called during the drag. The item stays in its original place, `applyMove`
is not called, `onDragCancel` is called instead of `onDrop`, then `onDragEnd`.

Payload of `applyMove` and `onDrop`:

```ts
{
  item: HTMLElement,                  // the original list item
  from: { list, listId, index, coordinates }, // where the item was dragged from
  to: {
    list, listId, index, coordinates, // where the item was dropped, index without the dragged item
                                      // coordinates: { x, y } in a free list, otherwise null
    parent: HTMLElement,              // element the item should be inserted into
    before: Node | null               // node the item should be inserted before, null = append
  }
}
```

#### Vue

In `applyMove` update the data only, never move elements rendered by Vue in the DOM.

```vue
<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { SimpleDragAndDrop } from '@marekorse/simple-drag-and-drop';

const lists = ref({
   todo: [{ id: 1, title: 'A' }, { id: 2, title: 'B' }],
   done: [{ id: 3, title: 'C' }]
});

let simpleDragAndDrop = null;

onMounted(() => {
   simpleDragAndDrop = new SimpleDragAndDrop({
      root: 'board',
      applyMove({ from, to }) {
         const [moved] = lists.value[from.listId].splice(from.index, 1);
         lists.value[to.listId].splice(to.index, 0, moved);
      }
   });
});

onBeforeUnmount(() => {
   simpleDragAndDrop?.destroy();
});
</script>

<template>
   <div id="board">
      <ul v-for="(items, listId) in lists" :key="listId" :data-list="listId" data-list-shared="group">
         <li v-for="item in items" :key="item.id" data-list-item :data-list-id="listId">
            {{ item.title }}
         </li>
      </ul>
   </div>
</template>
```

- `:key` must be a stable id (not an index), otherwise Vue does not move the element.
- The root id must be unique on the page, use a different id for every component instance.
- `:data-list-id` must be bound, Vue updates it when the item moves to another list.

#### React

In `applyMove` update the state only (immutably), never move elements rendered by React in the DOM.

```jsx
import { useEffect, useState } from 'react';
import { SimpleDragAndDrop } from '@marekorse/simple-drag-and-drop';

export function Board() {
   const [lists, setLists] = useState({
      todo: [{ id: 1, title: 'A' }, { id: 2, title: 'B' }],
      done: [{ id: 3, title: 'C' }]
   });

   useEffect(() => {
      const simpleDragAndDrop = new SimpleDragAndDrop({
         root: 'board',
         applyMove({ from, to }) {
            setLists((prev) => {
               const next = { ...prev, [from.listId]: [...prev[from.listId]] };
               const [moved] = next[from.listId].splice(from.index, 1);

               if (to.listId !== from.listId) {
                  next[to.listId] = [...prev[to.listId]];
               }

               next[to.listId].splice(to.index, 0, moved);
               return next;
            });
         }
      });

      return () => simpleDragAndDrop.destroy();
   }, []);

   return (
      <div id="board">
         {Object.entries(lists).map(([listId, items]) => (
            <ul key={listId} data-list={listId} data-list-shared="group">
               {items.map((item) => (
                  <li key={item.id} data-list-item data-list-id={listId}>
                     {item.title}
                  </li>
               ))}
            </ul>
         ))}
      </div>
   );
}
```

- `key` must be a stable id (not an index), otherwise React does not move the element.
- The root id must be unique on the page, use a different id for every component instance.
- Use the functional form of `setLists`, `applyMove` is created once and would see stale state otherwise.



## 📍 Free placement

A list with `data-list-free` is not ordered: an item is dropped exactly where its copy is, and other items do not move.

```html
<div data-list="board" data-list-free="20" style="position: relative; height: 400px">
   <div data-list-item data-list-id="board" style="position: absolute; left: 20px; top: 40px">Note</div>
</div>
```

- The list must be a positioned element (`position: relative`). Its items should be `position: absolute` and have a fixed width.
- `to.coordinates` are the `left` and `top` of the item in px, relative to the padding box of the list (its scroll included).
  The item stays inside the list.
- The value of `data-list-free` is an optional snap step in px, e.g. `data-list-free="20"`. Without a value there is no snapping.
- The dropped item is moved to the end of the list, so it is on top of the other items.
- The default `applyMove` sets `position: absolute`, `left` and `top`. When the item moves from a free list into an ordinary list, it removes these inline styles.
  Free lists can be combined with ordinary lists by `data-list-shared`.
- A drop only to other coordinates also counts as a change, so `applyMove` is called.
- `index` in a free list is the stacking order of the items (the last one is on top).
- `onDragEnter` is called when the preview enters a free list, moves inside it are reported only by `onDragOver`.
- Transforms of the list (e.g. `scale` for zoom) are not taken into account.

## 📦 Options

#### Instance options

| Parameter                | Type          | Description                                                                 |
|--------------------------|---------------|-----------------------------------------------------------------------------|
| `root`                   | `string`      | **Required.** Id of the element the instance is mounted on. Dragging starts only inside it and only lists inside it are used. Instances can be nested, lists and items belong to the instance with the nearest root (the root gets the `data-sdd-root` attribute). |
| `animationDuration`      | `number`      | Duration of the reorder animation in milliseconds. Default: `150`.          |
| `animation`              | `string` \| `function` | How the items move when the list changes: `'slide'`, `'fade'`, `'scale'`, `'bounce'`, `'rotate'`, `'blur'` or your own function, see [Animations](#-animations). Default: `'slide'`. |
| `dragStartTransition`    | `function`    | Animation of the dragged copy and the preview when dragging starts, see [Drag transitions](#-drag-transitions). |
| `dragEndTransition`      | `function`    | Animation of the dragged copy and the preview when the item is dropped, see [Drag transitions](#-drag-transitions). |
| `draggedElementStyle`    | `object`      | Inline CSS styles applied to the dragged element.                           |
| `draggedElementClass`    | `string`      | CSS class(es) applied to the dragged element.                               |
| `previewElementStyle`    | `object`      | Inline CSS styles applied to the preview placeholder.                       |
| `previewElementClass`    | `string`      | CSS class(es) applied to the preview placeholder element.                   |
| `dragThreshold`          | `number`      | Distance in pixels the pointer must move before dragging starts. Default: `5`. |
| `swapThreshold`          | `number`      | How far (`0`–`1`) the leading edge of the dragged item must cross a neighbouring item under the pointer before they swap. `0` = as soon as it touches, `0.5` = its center, `1` = its whole size. Default: `0.5`. |
| `touchDelay`             | `number`      | Touch only: time in ms the finger must be held on an item before it can be dragged. Moving the finger earlier scrolls the page. `0` = no delay, see the warning below. Default: `100`. |
| `mouseDelay`             | `number`      | Mouse and pen: time in ms the button must be held on an item before it can be dragged. Moving the pointer earlier cancels the drag. `0` = no delay. Default: `0`. |
| `autoScrollSpeed`        | `number`      | Auto scroll speed in pixels per second. Default: `500`.                     |
| `autoScrollThreshold`    | `number`      | Distance in pixels from the edge of the viewport or a scrollable container where auto scroll starts. Default: `50`. |
| `applyMove`              | `function`    | Moves the dropped item, called only when the position changed. Default: inserts the item in the DOM. See [Drop](#-drop). |
| `onDragStart` ... `onDragEnd` | `function` | Callbacks, see [Callbacks](#-callbacks).                                  |

> ⚠️ **Touch devices:** the default `touchDelay` is only `100` ms. With a short or no delay almost every finger movement
> that starts on an item drags it, so the page cannot be scrolled over the items and clicking inner elements
> (buttons, links, inputs) becomes unreliable - a tap with a slight finger movement starts dragging instead of a click.
> If the items cover a scrollable area, set `touchDelay` to e.g. `200`.



## 🎬 Animations

When the preview moves, the items whose position changed are animated (FLIP technique, Web Animations API).
Choose one with the `animation` option, `animationDuration` sets the duration, `0` turns animations off.

| Value     | Effect                                                      |
|-----------|-------------------------------------------------------------|
| `'slide'` | Items slide from the old position to the new one (default). |
| `'fade'`  | Items jump to the new position and fade in.                 |
| `'scale'` | Items slide to the new position and shrink slightly halfway.|
| `'bounce'`| Items slide to the new position and overshoot it slightly. |
| `'rotate'`| Items slide and tilt in the direction of the movement halfway. |
| `'blur'`  | Items slide blurred and semi-transparent.                   |

### Custom animation

Pass a function that returns [keyframes](https://developer.mozilla.org/en-US/docs/Web/API/Web_Animations_API/Keyframe_Formats)
for `element.animate()`. It is called for every item whose position changed, **after** the item was moved to the new position.
Return `null` to skip the item.

```js
new SimpleDragAndDrop({
   root: 'board',
   animationDuration: 300,
   animation: ({ deltaX, deltaY, transform }) => ({
      keyframes: [
         { transform: `translate(${deltaX}px, ${deltaY}px) rotate(3deg)`, opacity: 0.5 },
         { transform: transform === 'none' ? 'none' : transform, opacity: 1 }
      ],
      options: { easing: 'cubic-bezier(.2, .8, .2, 1)' } // optional, overrides { duration, easing: 'ease' }
   })
});
```

The function gets:

| Property            | Description                                                                         |
|---------------------|-------------------------------------------------------------------------------------|
| `element`           | The item (or the preview placeholder) whose position changed.                       |
| `from`, `to`        | Old and new position `{ x, y, w, h }` in viewport coordinates.                      |
| `deltaX`, `deltaY`  | Offset from the new position to the old one - translate by it to start at the old place. |
| `transform`         | Own computed `transform` of the element (`'none'` if it has none), compose it to keep it. |
| `duration`          | The `animationDuration` option.                                                     |

It can return an array of keyframes or `{ keyframes, options }`. The built-in animations are exported as
`listAnimations`, so you can wrap them:

```js
import { SimpleDragAndDrop, listAnimations } from '@marekorse/simple-drag-and-drop';

new SimpleDragAndDrop({
   root: 'board',
   // slide only vertically moved items, others just appear
   animation: (context) => context.deltaY !== 0 ? listAnimations.slide(context) : null
});
```

## ✨ Drag transitions

`dragStartTransition` and `dragEndTransition` animate the dragged copy and the preview, you decide what they do.
Use them e.g. to lift the copy when it is picked up and to return it to the look of the item when it is dropped,
so replacing the copy with the item at the end is not visible.

- `dragStartTransition` runs right after the copy and the preview are created.
- `dragEndTransition` runs when the item is dropped, at the same time as the copy flies to its place.
  The drop (`applyMove`, `onDrop`, `onDragEnd`) waits until the flight and these animations are finished.
  It does not run when the drag is cancelled.

```js
new SimpleDragAndDrop({
   root: 'board',
   animationDuration: 250,
   dragStartTransition: () => ({
      dragged: [
         { scale: 1, rotate: '0deg', boxShadow: '0 1px 2px rgba(0, 0, 0, .1)' },
         { scale: 1.05, rotate: '-2deg', boxShadow: '0 16px 32px rgba(0, 0, 0, .25)' }
      ],
      preview: [{ opacity: 0 }, { opacity: 1 }]
   }),
   dragEndTransition: () => ({
      // one keyframe = from the current value to this one
      dragged: [{ scale: 1, rotate: '0deg', boxShadow: '0 1px 2px rgba(0, 0, 0, .1)' }],
      preview: { keyframes: [{ opacity: 0 }], options: { duration: 150 } }
   })
});
```

The function gets `{ dragged, preview, item, duration }` (the copy, the preview, the original item and `animationDuration`)
and returns `{ dragged?, preview? }`, each an array of keyframes or `{ keyframes, options }`.
Default options are `{ duration: animationDuration, easing: 'ease', fill: 'forwards' }`, so the start look stays during the drag.
Return `null` to skip the transition.

- Do not animate the `translate` property of the copy, it holds its position. `transform`, `scale` and `rotate` are applied around the center of the copy.
- Do not animate the size of the preview (`scale`, `width`...), it is used to find the drop position.
- Inline styles and `!important` declarations in CSS win over the animations, keep the animated properties in normal CSS rules.

## 🏷️ Data attributes

#### List

| Parameter                   | Required  | Type     | Description                                                                                                            |
|-----------------------------|-----------|----------|------------------------------------------------------------------------------------------------------------------------|
| `data-list`                 | ✅ Yes   | `string` | Identifier of a draggable list container, must be unique on the page (also across instances).                         |
| `data-list-shared`          | ⚠️ No    | `string` | Group name. Items can be moved between lists with the same group, without it only within the list.                    |
| `data-list-has-action-btn`  | ⚠️ No    | —        | Items can be dragged only by their action button (drag handle). Must be used in combination with `data-list-item-action-btn`. |
| `data-list-drop-disabled`   | ⚠️ No    | —        | Disables dropping into the list.                                                                                       |
| `data-list-drag-disabled`   | ⚠️ No    | —        | Disables dragging items from the list.                                                                                 |
| `data-list-free`            | ⚠️ No    | `number` | Items are dropped by coordinates instead of by order, the optional value is a snap step in px. See [Free placement](#-free-placement). |



#### List item

| Parameter                   | Required  | Type     | Description                                                                                                           |
|-----------------------------|-----------|----------|-----------------------------------------------------------------------------------------------------------------------|
| `data-list-item`            | ✅ Yes   | —        | Marks a draggable list item.                                                                                          |
| `data-list-id`              | ✅ Yes   | `string` | Id of the list the item belongs to, must match `data-list` of that list.                                              |
| `data-list-item-action-btn` | ⚠️ No    | —        | Marks an element inside a list item as an action button (drag handle). Must be used in combination with `data-list-has-action-btn`. |

**Why `data-list-id` on every item?** An item is assigned to a list by this id, not by its position in the DOM.
Thanks to it lists can be nested (items of an inner list are not counted as items of the outer list) and an item
does not have to be a direct child of the list element. The id is updated automatically when the item is dropped into another list.


## 🛠️ Methods

| Method                     | Description                                                                 |
|----------------------------|-----------------------------------------------------------------------------|
| `init()`                   | Starts listening for drags on `root`, called by the constructor. After `destroy()` it enables dragging again. |
| `cancelDrag()`             | Cancels a running drag without a drop, `onDragCancel` and `onDragEnd` are called. |
| `destroy()`                | Stops listening for drags and cancels a running drag. Call it when the component is unmounted. |

> `clearEventListeners()` was renamed to `destroy()`.


## ⚡ Callbacks

Callbacks are passed in the options, all of them are optional.

| Callback        | Argument                     | Description                                                                 |
|-----------------|------------------------------|-----------------------------------------------------------------------------|
| `onDragStart`   | `ListItem`                   | Dragging started on a list item.                                            |
| `onDragEnter`   | `List`                       | The drop position changed (another index or another `List`).                  |
| `onDragOver`    | `ListItem`, `List` or `null` | Called on every pointer move while dragging. `null` when the pointer is not over a list. |
| `onDrop`        | `DropPayload`                | Dragging ended with a drop, called after `applyMove`, also when the position did not change. See [Drop](#-drop). |
| `onDragCancel`  | `ListItem`                   | Dragging ended without a drop (`Escape`, `pointercancel`, `cancelDrag()`, `destroy()`). The item stays in its original place. |
| `onDragEnd`     | `ListItem`                   | Dragging ended, called after `onDrop` as well as after `onDragCancel`. Use it for cleanup. |

```js
new SimpleDragAndDrop({
   root: 'board',
   onDragStart: () => document.body.classList.add('is-dragging'),
   onDragEnd: () => document.body.classList.remove('is-dragging'),
   onDrop: ({ item, to }) => saveOrder(item.dataset.id, to.listId, to.index)
});
```

An error thrown in a callback or in `applyMove` is reported (console, `window` `error` event) and does not interrupt the drag.

> Migration: `on(event, listener)` was removed, pass the callbacks in the options instead
> (`instance.on('drop', fn)` → `onDrop: fn`). `itemsUpdated` was removed, use `onDrop`.

## 📋 Requirements

- No dependencies.
- A browser with Pointer Events support (all current browsers).
- The dragged copy is moved by the CSS `translate` property (Chrome 104+, Safari 14.1+, Firefox 72+).
- Written in TypeScript, type definitions are included in the package.

## 📄 License

MIT
